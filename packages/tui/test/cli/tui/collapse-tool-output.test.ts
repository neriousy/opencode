import { expect, test } from "bun:test"
import { collapseShellOutput, collapseToolOutput } from "../../../src/util/collapse-tool-output"

test("limits command input and output to the same line budget", () => {
  const command = Array.from({ length: 8 }, (_, index) => `command ${index + 1}`).join("\n")
  const output = Array.from({ length: 4 }, (_, index) => `output ${index + 1}`).join("\n")
  const collapsed = collapseToolOutput(`$ ${command}\n\n${output}`, 10, 1_000)

  expect(collapsed.overflow).toBe(true)
  expect(collapsed.output.split("\n")).toHaveLength(10)
  expect(collapsed.output).toContain("$ command 1")
  expect(collapsed.output).toContain("command 8\n\noutput 1…")
  expect(collapsed.output).not.toContain("output 2")
})

test("does not count an earlier line when the shell tail clips one long line", () => {
  const output = "a".repeat(1_300) + "END-OF-LINE"
  const collapsed = collapseShellOutput("", output, 10, 200)

  expect(collapsed.overflow).toBe(true)
  expect(collapsed.output).not.toContain("earlier line")
  expect(collapsed.output.startsWith("(earlier output omitted)\n")).toBe(true)
  expect(collapsed.output.endsWith("END-OF-LINE")).toBe(true)
})

test("does not count an earlier line when the clipped long line ends with a newline", () => {
  const output = "a".repeat(1_300) + "END-OF-LINE\n"
  const collapsed = collapseShellOutput("", output, 10, 200)

  expect(collapsed.overflow).toBe(true)
  expect(collapsed.output).not.toContain("earlier line")
  expect(collapsed.output.startsWith("(earlier output omitted)\n")).toBe(true)
  expect(collapsed.output.endsWith("END-OF-LINE")).toBe(true)
})

test("counts the earlier lines the shell tail drops", () => {
  const output = Array.from({ length: 12 }, (_, index) => `line ${index + 1}`).join("\n")
  const collapsed = collapseShellOutput("", output, 10, 1_000)

  expect(collapsed.output.split("\n")[0]).toBe("(3 earlier lines)")
  expect(collapsed.output.endsWith("line 12")).toBe(true)
})
