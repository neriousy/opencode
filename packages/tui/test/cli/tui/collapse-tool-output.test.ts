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

test("does not count an earlier line when only characters of one line are clipped", () => {
  const collapsed = collapseShellOutput("$ print", "a".repeat(1_300) + "END-OF-LINE", 10, 920)

  expect(collapsed.overflow).toBe(true)
  expect(collapsed.output).not.toContain("earlier line")
  expect(collapsed.output.startsWith("(earlier output omitted)\n")).toBe(true)
  expect(collapsed.output.endsWith("END-OF-LINE")).toBe(true)
})

test("counts the earlier lines dropped from the tail", () => {
  const output = Array.from({ length: 20 }, (_, index) => `line ${index + 1}`).join("\n")
  const collapsed = collapseShellOutput("$ print", output, 10, 1_000)

  expect(collapsed.overflow).toBe(true)
  expect(collapsed.output.startsWith("(13 earlier lines)\n")).toBe(true)
  expect(collapsed.output.endsWith("line 20")).toBe(true)
})
