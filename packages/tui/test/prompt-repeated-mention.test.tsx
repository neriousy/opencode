import { expect, test } from "bun:test"
import { takeDraft } from "../src/component/prompt/draft-stash"
import type { PromptFile } from "../src/prompt/history"
import { createAppFixture } from "./fixture/app"
import { agent, model, session } from "./fixture/local"
import { directory, json } from "./fixture/tui-client"

const entries = [
  { path: "fixture-notes.md", type: "file" },
  { path: "summary.md", type: "file" },
]

async function promptApp() {
  const sessionID = `ses_mention_${crypto.randomUUID()}`
  takeDraft(sessionID)
  const prompted = Promise.withResolvers<any>()
  const setup = await createAppFixture({
    args: { sessionID },
    fetch: async (url, request) => {
      const location = { directory, project: { id: "proj_test", directory, canonical: directory } }
      if (url.pathname === "/api/agent") return json({ location, data: [agent("build")] })
      if (url.pathname === "/api/model") return json({ location, data: [model("Mention Model")] })
      if (url.pathname === `/api/session/${sessionID}`) return json({ data: session(sessionID) })
      if (url.pathname.endsWith("/message") || url.pathname.endsWith("/inbox")) return json({ data: [], cursor: {} })
      if (url.pathname === "/api/fs/find") {
        const query = url.searchParams.get("query") ?? ""
        return json({ location, data: entries.filter((entry) => entry.path.startsWith(query)) })
      }
      if (url.pathname.endsWith("/prompt")) {
        prompted.resolve(await request.json())
        return json({ data: {} })
      }
    },
  })
  await setup.ready
  await setup.waitForFrame((frame) => frame.includes("Mention Model"))
  return { setup, prompted: prompted.promise, text: () => setup.renderer.currentFocusedEditor?.plainText }
}

// Two chips for the same file share one part; deleting the first must leave that part to the second chip.
test.each([
  ["right after the deletion", ""],
  ["after more edits", "xyz"],
])("deleting the first of two chips for one file submits one part per file %s", async (_, typed) => {
  const { setup, prompted, text } = await promptApp()
  await using _setup = setup
  const pick = async (query: string, expected: string) => {
    const before = text() ?? ""
    await setup.mockInput.typeText(`@${query}`)
    // The picker shows the file once more than the chips already in the draft.
    const chips = before.split(expected).length - 1
    await setup.waitForFrame((frame) => frame.split(expected).length - 1 > chips)
    setup.mockInput.pressEnter()
    await setup.waitFor(() => text() === `${before}@${expected} `)
  }
  await pick("fixture", "fixture-notes.md")
  await pick("fixture", "fixture-notes.md")
  await pick("summary", "summary.md")
  expect(text()).toBe("@fixture-notes.md @fixture-notes.md @summary.md ")

  setup.mockInput.pressKey("a", { ctrl: true })
  setup.mockInput.pressKey("DELETE")
  await setup.waitFor(() => text() === " @fixture-notes.md @summary.md ")
  if (typed) {
    setup.mockInput.pressKey("e", { ctrl: true })
    for (const char of typed) await setup.mockInput.typeText(char)
    await setup.waitFor(() => text() === ` @fixture-notes.md @summary.md ${typed}`)
  }
  setup.mockInput.pressEnter()

  const files: PromptFile[] = (await prompted).files
  expect(files.map((file) => [file.uri.split("/").at(-1), file.mention])).toEqual([
    ["fixture-notes.md", { start: 1, end: 18, text: "@fixture-notes.md" }],
    ["summary.md", { start: 19, end: 30, text: "@summary.md" }],
  ])
})
