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

test("runs a program and prints what it prints", () => {
	const path = new URL("./fixtures/hello.ruka", import.meta.url).pathname;
	const result = capture(["run", path]);

	expect(result.output).toBe("hello, ruka");
	expect(result.exitCode).toBe(0);
});

test("shows a mistake in a program with the line it is on", () => {
	const path = new URL("./fixtures/broken.ruka", import.meta.url).pathname;
	const result = capture(["run", path]);

	expect(result.output).toContain("error: expected an expression");
	expect(result.output).toContain(`9 |     @println("total: {1 +}")`);
	expect(result.exitCode).toBe(1);
});

test("says so when the file is not there", () => {
	const result = capture(["run", "no/such/file.ruka"]);

	expect(result.output).toBe("cannot read no/such/file.ruka");
	expect(result.exitCode).toBe(1);
});

test("run needs a file", () => {
	const result = capture(["run"]);

	expect(result.output).toContain("run needs the file to run");
	expect(result.exitCode).toBe(1);
});
