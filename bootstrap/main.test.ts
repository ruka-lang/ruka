/**
 * Tests of the command line: what it prints and the exit code it gives.
 *
 * Author: dwclake
 * Created: 2026-12-06
 */

import { expect, test } from "bun:test";
import { run, usage } from "./main.ts";

/** Runs the command line and gathers what it would have printed. */
function capture(commandArguments: string[]) {
	const lines: string[] = [];
	const exitCode = run(commandArguments, (line) => lines.push(line));

	return { exitCode, output: lines.join("\n") };
}

test("prints the usage and fails when no command is given", () => {
	const result = capture([]);

	expect(result.output).toBe(usage);
	expect(result.exitCode).toBe(1);
});

test("prints the usage and succeeds when asked for help", () => {
	const result = capture(["help"]);

	expect(result.output).toBe(usage);
	expect(result.exitCode).toBe(0);
});

test("names a command it does not know", () => {
	const result = capture(["launch"]);

	expect(result.output).toContain("unknown command: launch");
	expect(result.exitCode).toBe(1);
});
