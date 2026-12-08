/**
 * Tests of the test runner: which tests it finds, how it runs them, and the report it
 * prints. Everything runs in this one process, on the small project under fixtures/.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-07
 */

import { describe, expect, test } from "bun:test";
import { runTests } from "./report.ts";

const project = new URL("../fixtures/project", import.meta.url).pathname;

/** Runs the tests of the fixture project and gathers the report. */
function report(filter?: string) {
	const lines: string[] = [];
	let time = 0;

	const summary = runTests({
		project,
		filter,
		write: (line) => lines.push(line),
		// A clock that moves half a millisecond each time it is read, so that the
		// times in the report are always the same.
		now: () => (time += 0.5),
		stepLimit: 10_000
	});

	return { ...summary, text: lines.join("\n") };
}

describe("the report", () => {
	test("lists every test under its folder and file, with totals", () => {
		expect(report().text).toBe(
			[
				"tool",
				"    helper",
				"        ok    doubles a number                          0.5 ms",
				"",
				"broken",
				"    unparsed",
				"        FAIL  the file does not parse",
				"              expected an expression",
				"              tests/broken/unparsed.ruka:10",
				"",
				"imports",
				"    uses",
				"        ok    uses an imported file                     0.5 ms",
				"        FAIL  fails inside an imported file             0.5 ms",
				"              division by zero",
				"              tests/imports/helper.ruka:15",
				"",
				"language",
				"    arithmetic",
				"        ok    adds                                      0.5 ms",
				"        ok    multiplies before it adds                 0.5 ms",
				"    failing",
				"        ok    passes                                    0.5 ms",
				"        FAIL  compares two numbers                      0.5 ms",
				"              expected 5, found 4",
				"              tests/language/failing.ruka:15",
				"        FAIL  divides by zero                           0.5 ms",
				"              division by zero",
				"              tests/language/failing.ruka:19",
				"        ok    prints while it runs                      0.5 ms",
				"              | checking",
				"        FAIL  never ends                                0.5 ms",
				"              the program was stopped after 10000 steps",
				"              tests/language/failing.ruka:27",
				"",
				"6 passed, 5 failed, 0.0 s"
			].join("\n")
		);
	});

	test("counts what passed and failed", () => {
		const summary = report();

		expect(summary.passed).toBe(6);
		expect(summary.failed).toBe(5);
	});

	test("a file without tests is passed over", () => {
		expect(report().text).not.toContain("plain");
	});
});

describe("choosing what to run", () => {
	test("a section is the folder under src or tests", () => {
		const summary = report("language");

		expect(summary.text).toStartWith("language\n    arithmetic");
		expect(summary.text).not.toContain("tool");
		expect(summary.passed + summary.failed).toBe(7);
	});

	test("a section and a file name choose one file", () => {
		const summary = report("language/arithmetic");

		expect(summary.text).toBe(
			[
				"language",
				"    arithmetic",
				"        ok    adds                                      0.5 ms",
				"        ok    multiplies before it adds                 0.5 ms",
				"",
				"2 passed, 0 failed, 0.0 s"
			].join("\n")
		);
	});

	test("a name that is only the start of a section does not choose it", () => {
		expect(report("lang").text).toBe("there are no tests under lang");
	});

	test("nothing found is said, and counts as a failure of the run", () => {
		const summary = report("missing");

		expect(summary.text).toBe("there are no tests under missing");
		expect(summary.passed + summary.failed).toBe(0);
	});
});

describe("limits", () => {
	test("each test has its own steps, so one that runs away does not use up the next one's", () => {
		const text = report("language/failing").text;

		expect(text).toContain("FAIL  never ends");
		expect(text).toContain("ok    prints while it runs");
	});
});

describe("the language tests", () => {
	test("all pass", () => {
		const lines: string[] = [];
		const summary = runTests({
			project: new URL("../..", import.meta.url).pathname,
			filter: "language",
			write: (line) => lines.push(line),
			now: () => performance.now()
		});

		expect(lines.filter((line) => line.includes("FAIL")).join("\n")).toBe("");
		expect(summary.failed).toBe(0);
		expect(summary.passed).toBeGreaterThan(50);
	});
});
