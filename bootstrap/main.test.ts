/**
 * Tests of the command line: what it prints and the exit code it gives.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run, usage } from "./main.ts";
import { parseFile } from "./source/parse.ts";
import { print } from "./source/print.ts";
import { scan } from "./source/scan.ts";

/** Runs the command line and gathers what it would have printed. */
function capture(commandArguments: string[]) {
	const lines: string[] = [];
	const errorLines: string[] = [];
	const exitCode = run(
		commandArguments,
		(line) => lines.push(line),
		(line) => errorLines.push(line)
	);

	return { exitCode, output: lines.join("\n"), errors: errorLines.join("\n") };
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

test("runs the tests of a section and fails when one of them does", () => {
	const project = new URL("./fixtures/project", import.meta.url).pathname;
	const passing = capture(["test", "language/arithmetic", "--project", project]);
	const failing = capture(["test", "language", "--project", project]);

	expect(passing.output).toContain("2 passed, 0 failed");
	expect(passing.exitCode).toBe(0);
	expect(failing.output).toContain("FAIL  compares two numbers");
	expect(failing.exitCode).toBe(1);
});

test("fails when there are no tests where it was told to look", () => {
	const project = new URL("./fixtures/project", import.meta.url).pathname;
	const result = capture(["test", "nowhere", "--project", project]);

	expect(result.output).toBe("there are no tests under nowhere");
	expect(result.exitCode).toBe(1);
});

test("without --project, runs the chosen section of this project", () => {
	const result = capture(["test", "language/basics"]);

	expect(result.output).toStartWith("language\n    basics");
	expect(result.output).not.toContain("numbers");
	expect(result.exitCode).toBe(0);
});

test("runs a program made of several files", () => {
	const main = new URL("./fixtures/shapes/main.ruka", import.meta.url).pathname;
	const result = capture(["run", main]);

	expect(result.output).toBe("(6.0, 8.0)\n100.0");
	expect(result.exitCode).toBe(0);
});

test("a program reads the file it is given and writes a changed copy", () => {
	const folder = mkdtempSync(join(tmpdir(), "ruka-"));
	const input = join(folder, "notes.txt");
	const program = new URL("./fixtures/shout/main.ruka", import.meta.url).pathname;

	try {
		writeFileSync(input, "hello, ruka\n");

		const result = capture(["run", program, "--", input]);

		expect(result.output).toBe(`wrote ${input}.loud`);
		expect(result.exitCode).toBe(0);
		expect(readFileSync(`${input}.loud`, "utf8")).toBe("HELLO, RUKA\n");
	} finally {
		rmSync(folder, { recursive: true });
	}
});

test("a program's exit code and what it writes to standard error come through", () => {
	const program = new URL("./fixtures/shout/main.ruka", import.meta.url).pathname;
	const result = capture(["run", program]);

	expect(result.errors).toBe("usage: shout <file>");
	expect(result.output).toBe("");
	expect(result.exitCode).toBe(2);
});

test("the tool's own scanner finds the tokens this interpreter's scanner finds", () => {
	const tool = new URL("../src/main.ruka", import.meta.url).pathname;

	for (const file of ["../src/compiler/scan.ruka", "./fixtures/strings.ruka"]) {
		const scanned = new URL(file, import.meta.url).pathname;
		const result = capture(["run", tool, "--", "tokens", scanned]);
		const source = readFileSync(scanned, "utf8");

		// The tool counts in bytes, and this interpreter's scanner in the units of a
		// JavaScript string, so each of its positions is turned into a byte offset.
		const byteOffsets: number[] = [];
		let bytes = 0;

		for (const character of source) {
			// A character outside the basic plane takes two units of the string.
			for (let unit = 0; unit < character.length; unit++) byteOffsets.push(bytes);

			bytes += Buffer.byteLength(character);
		}

		byteOffsets.push(bytes);

		const found = result.output.split("\n").map((line) => Number(line.split(" ")[0]));
		const expected = scan(source).tokens.map((token) => byteOffsets[token.start]!);

		expect(result.exitCode).toBe(0);
		expect(found).toEqual(expected);
	}
});

test("the tool says how it is used when it is given no file", () => {
	const tool = new URL("../src/main.ruka", import.meta.url).pathname;
	const result = capture(["run", tool]);

	expect(result.errors).toBe(
		"usage: ruka tokens <file>\n       ruka tree <file>\n       ruka check <file>\n" +
			"       ruka build <file>\n       ruka test [section[/file]]"
	);
	expect(result.exitCode).toBe(2);
});

test("the tool checks a file and the files it imports", () => {
	const tool = new URL("../src/main.ruka", import.meta.url).pathname;
	const checked = new URL("fixtures/check/main.ruka", import.meta.url).pathname;
	const result = capture(["run", tool, "--", "check", checked]);

	expect(result.errors).toBe(`${checked}: expected a string, found an int, at byte 85`);
	expect(result.exitCode).toBe(1);
});

test("the tool builds a file into a program in .ruka/build", () => {
	const tool = new URL("../src/main.ruka", import.meta.url).pathname;
	const built = new URL("fixtures/build/answer.ruka", import.meta.url).pathname;
	const folder = mkdtempSync(join(tmpdir(), "ruka-"));
	const startedIn = process.cwd();

	try {
		// The program is written in the folder the tool is run from.
		process.chdir(folder);

		const result = capture(["run", tool, "--", "build", built]);
		const program = join(folder, ".ruka/build/answer");
		const bytes = readFileSync(program);

		expect(result.errors).toBe("");
		expect(result.exitCode).toBe(0);

		// A Mach-O file for arm64, which its owner may run.
		expect(bytes.readUInt32LE(0)).toBe(0xfeedfacf);
		expect(statSync(program).mode & 0o100).toBe(0o100);

		// Where the program can run, it is run once: it prints through the runtime
		// it carries, and ends with what its `main` gave.
		if (process.platform === "darwin" && process.arch === "arm64") {
			const ran = spawnSync(program, [], { encoding: "utf8", timeout: 10_000 });

			expect(ran.stdout).toBe(
				'the answer is 42\nhalves {first = 20, second = some("twenty")}\n' +
					"0.30000000000000004 0.3333333432674408 5.25 109 1e+21 -1.5e-7\n" +
					"doubled 2 times\n"
			);
			expect(ran.status).toBe(42);
		}
	} finally {
		process.chdir(startedIn);
		rmSync(folder, { recursive: true });
	}
});

test("the tool builds the tests of a folder into a program that reports them", () => {
	const tool = new URL("../src/main.ruka", import.meta.url).pathname;
	const folder = mkdtempSync(join(tmpdir(), "ruka-"));
	const startedIn = process.cwd();

	// One file under `tests`, with a test that passes, one that fails a check, one
	// that cannot be built yet, and one that panics, after which the rest still run.
	const source = [
		'const std = @import("std")',
		"",
		'test "one and one" {',
		"    std.check.equal(1 + 1, 2)?",
		"}",
		"",
		'test "a wrong sum" {',
		'    std.check.equal("three", "four")?',
		"}",
		"",
		'test "a long number" {',
		"    let long: u128 = 1",
		"}",
		"",
		'test "past the end" {',
		"    let items: [..]int = {}",
		"",
		"    std.check.equal(items[3], 1)?",
		"}",
		"",
		'test "still run" {',
		"    std.check.equal(2, 2)?",
		"}",
		""
	].join("\n");

	try {
		mkdirSync(join(folder, "tests"));
		writeFileSync(join(folder, "tests/sums.ruka"), source);
		process.chdir(folder);

		// The tool builds the program and runs it, which only this machine can do.
		if (process.platform === "darwin" && process.arch === "arm64") {
			const result = capture(["run", tool, "--", "test", "sums"]);

			expect(result.errors).toBe("");

			// Every time is its own, so each is made the same before comparing.
			expect(result.output.replace(/\d+\.\d (ms|s)/g, "0.0 $1")).toBe(
				[
					"sums",
					`    ok    ${"one and one".padEnd(40)}  0.0 ms`,
					`    FAIL  ${"a wrong sum".padEnd(40)}  0.0 ms`,
					'          expected "four", found "three"',
					"          tests/sums.ruka:8",
					"    FAIL  a long number",
					"          not built: it uses a value of type u128, which is not handled yet",
					"          tests/sums.ruka:11",
					`    FAIL  ${"past the end".padEnd(40)}  0.0 ms`,
					"          panic: an index is outside the array or string it is used on",
					"          tests/sums.ruka:15",
					`    ok    ${"still run".padEnd(40)}  0.0 ms`,
					"",
					"2 passed, 3 failed, 0.0 s"
				].join("\n")
			);
			expect(result.exitCode).toBe(1);
		}
	} finally {
		process.chdir(startedIn);
		rmSync(folder, { recursive: true });
	}
});

test("the tool says what it cannot build yet", () => {
	const tool = new URL("../src/main.ruka", import.meta.url).pathname;
	const built = new URL("fixtures/build/words.ruka", import.meta.url).pathname;
	const result = capture(["run", tool, "--", "build", built]);

	expect(result.errors).toBe(
		`${built}: main is not built: it uses a value of type u128, which is not handled yet`
	);
	expect(result.exitCode).toBe(1);
});

test("the tool finds std in the folder beside its own", () => {
	const tool = new URL("../src/main.ruka", import.meta.url).pathname;
	const checked = new URL("fixtures/check/library.ruka", import.meta.url).pathname;
	const result = capture(["run", tool, "--", "check", checked]);

	expect(result.errors).toContain(
		`${checked}: std:root.ruka declares nothing named missing, at byte 41`
	);
	expect(result.exitCode).toBe(1);
});

test("the runtime that every built program carries has no errors", () => {
	const tool = new URL("../src/main.ruka", import.meta.url).pathname;
	const runtime = new URL("../runtime/root.ruka", import.meta.url).pathname;
	const result = capture(["run", tool, "--", "check", runtime]);

	expect(result.errors).toBe("");
	expect(result.exitCode).toBe(0);
});

test("the tool's own parser makes the tree this interpreter's parser makes", () => {
	const tool = new URL("../src/main.ruka", import.meta.url).pathname;

	// A few small files that between them use most of the language. Larger files
	// agree too, but the tool's parser is itself run by this interpreter, and is slow.
	const files = [
		"../src/compiler/token.ruka",
		"../std/files.ruka",
		"../tests/language/methods.ruka",
		"../tests/language/patterns.ruka",
		"./fixtures/strings.ruka"
	];

	for (const file of files) {
		const parsed = new URL(file, import.meta.url).pathname;
		const result = capture(["run", tool, "--", "tree", parsed]);
		const expected = parseFile(readFileSync(parsed, "utf8"));

		expect(expected.errors).toEqual([]);
		expect(result.errors).toBe("");
		expect(result.output).toBe(print(expected.node));
	}
});
