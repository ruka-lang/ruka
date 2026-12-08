/**
 * Tests of `std` as a running program sees it: files, the two output streams,
 * command-line arguments and exit codes. The files are kept in memory.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-07
 */

import { describe, expect, test } from "bun:test";
import { runFile } from "./interpret.ts";
import { standardRoot, type FileSystem } from "./library.ts";
import { posix } from "node:path";

/** A file system held in memory. A path that ends in `/` is a folder. */
function memoryFiles(start: Record<string, string>): FileSystem & {
	held: Map<string, Uint8Array>;
	runnable: Set<string>;
	folders: Set<string>;
} {
	const held = new Map<string, Uint8Array>();

	const runnable = new Set<string>();
	const folders = new Set<string>();

	for (const [path, text] of Object.entries(start)) {
		held.set(path, new TextEncoder().encode(text));
	}

	return {
		held,
		runnable,
		folders,
		read: (path) => {
			if (held.has(`${path}/`)) return { failure: "is_directory" };

			return held.get(path) ?? { failure: "not_found" };
		},
		write: (path, bytes) => {
			if (path.startsWith("locked/")) return { failure: "permission_denied" };
			if (path.startsWith("full/")) return { failure: "no space left on device" };

			held.set(path, bytes);

			return undefined;
		},
		writeProgram: (path, bytes) => {
			if (path.startsWith("locked/")) return { failure: "permission_denied" };

			held.set(path, bytes);
			runnable.add(path);

			return undefined;
		},
		makeFolder: (path) => {
			if (path.startsWith("locked/")) return { failure: "permission_denied" };

			folders.add(path);

			return undefined;
		},
		list: (path) => {
			const names = new Set<string>();

			for (const heldPath of held.keys()) {
				if (!heldPath.startsWith(`${path}/`)) continue;

				const [first, ...rest] = heldPath.slice(path.length + 1).split("/");

				names.add(rest.length === 0 ? first! : `${first}/`);
			}

			// The order a system lists a folder in is its own, so this one is not sorted.
			return names.size === 0 ? { failure: "not_found" } : [...names].reverse();
		},
		runProgram: (path, programArguments) => {
			if (!runnable.has(path)) return { failure: "not_found" };

			return { code: programArguments.length, output: "ran\n", errorOutput: "" };
		}
	};
}

/** Runs the body of a `main` that has `std` imported, with files and arguments. */
function program(
	body: string,
	files: Record<string, string> = {},
	programArguments: string[] = []
) {
	const fileSystem = memoryFiles(files);
	const source = `const std = @import("std")\nconst main = (): !void {\n${body}\n}\n`;
	const run = runFile(source, { files: fileSystem, arguments: programArguments });

	return {
		output: run.output,
		errorOutput: run.errorOutput,
		exitCode: run.exitCode,
		errors: run.errors.map((error) => error.message),
		text: (path: string) => new TextDecoder().decode(fileSystem.held.get(path)),
		isRunnable: (path: string) => fileSystem.runnable.has(path),
		hasFolder: (path: string) => fileSystem.folders.has(path)
	};
}

describe("std.files", () => {
	test("list gives what a folder holds, by name, and says which are folders", () => {
		const run = program(
			'    @println(std.files.list("src")?)\n    @println(std.files.list("no"))',
			{
				"src/b.txt": "",
				"src/a.txt": "",
				"src/deep/c.txt": "",
				"other.txt": ""
			}
		);

		expect(run.errors).toEqual([]);
		expect(run.output).toBe(
			'{entry {name = "a.txt", is_folder = false}, entry {name = "b.txt", is_folder = false}, ' +
				'entry {name = "deep", is_folder = true}}\nerr(not_found)\n'
		);
	});

	test("std.process.run runs a program and gives its exit code", () => {
		const run = program(
			'    std.files.write_program("tool", {1})?\n' +
				'    @println(std.process.run("tool", {"a", "b"}))\n' +
				'    @println(std.process.run("missing", {}))'
		);

		expect(run.errors).toEqual([]);
		expect(run.output).toBe("ran\nok(2)\nerr(not_found)\n");
	});

	test("read gives the text of a file", () => {
		const run = program('    @println(std.files.read("notes.txt")?)', {
			"notes.txt": "héllo"
		});

		expect(run.errors).toEqual([]);
		expect(run.output).toBe("héllo\n");
	});

	test("write makes or replaces a file", () => {
		const run = program(
			'    std.files.write("out.txt", "one\\n")?\n    std.files.write("out.txt", "two\\n")?'
		);

		expect(run.errors).toEqual([]);
		expect(run.text("out.txt")).toBe("two\n");
	});

	test("read_bytes and write_bytes work in bytes", () => {
		const run = program(
			'    var bytes = std.files.read_bytes("in.bin")?\n\n    bytes.push(33)\n    @println(bytes.len())\n    std.files.write_bytes("out.bin", bytes)?\n    std.files.write_bytes("fixed.bin", [3]u8 {72, 105, 33})?',
			{ "in.bin": "hé" }
		);

		expect(run.errors).toEqual([]);
		expect(run.output).toBe("4\n");
		expect(run.text("out.bin")).toBe("hé!");
		expect(run.text("fixed.bin")).toBe("Hi!");
	});

	test("write_program writes bytes to a file that may be run", () => {
		const run = program(
			'    std.files.write_program("tool", [3]u8 {72, 105, 33})?\n    std.files.write_bytes("data", [1]u8 {72})?'
		);

		expect(run.errors).toEqual([]);
		expect(run.text("tool")).toBe("Hi!");
		expect(run.isRunnable("tool")).toBe(true);
		expect(run.isRunnable("data")).toBe(false);
	});

	test("make_folder makes a folder, and says why when it cannot", () => {
		const made = program('    std.files.make_folder(".ruka/build")?');

		const refused = program(
			'    match (std.files.make_folder("locked/in")) {\n        err(permission_denied) => @println("locked"),\n        else => @println("other")\n    }'
		);

		expect(made.errors).toEqual([]);
		expect(made.hasFolder(".ruka/build")).toBe(true);
		expect(refused.output).toBe("locked\n");
	});

	test("the bytes read are u8, so their arithmetic is checked at that width", () => {
		const run = program(
			'    let bytes = std.files.read_bytes("in.bin")?\n\n    @println(bytes[0] +% 200)',
			{
				"in.bin": "d"
			}
		);

		expect(run.output).toBe("44\n");
	});

	test("a failure says why, as a tag that can be matched", () => {
		const reason =
			'    let reason = match (std.files.read(path)) {\n        ok(text) => "read",\n        err(not_found) => "missing",\n        err(is_directory) => "folder",\n        err(permission_denied) => "locked",\n        err(other(message)) => message\n    }\n\n    @println(reason)';

		expect(program(`    let path = "lost.txt"\n${reason}`).output).toBe("missing\n");
		expect(program(`    let path = "folder"\n${reason}`, { "folder/": "" }).output).toBe(
			"folder\n"
		);
	});

	test("the failures of writing", () => {
		const body = (path: string) =>
			`    match (std.files.write("${path}", "text")) {\n        err(permission_denied) => @println("locked"),\n        err(other(message)) => @println(message),\n        else => @println("written")\n    }`;

		expect(program(body("locked/a.txt")).output).toBe("locked\n");
		expect(program(body("full/a.txt")).output).toBe("no space left on device\n");
	});

	test("text that is not UTF-8 is an error, not a wrong string", () => {
		const files = memoryFiles({});

		files.held.set("bad.txt", new Uint8Array([0xff, 0xfe]));

		const run = runFile(
			'const std = @import("std")\nconst main = () {\n    match (std.files.read("bad.txt")) {\n        err(other(message)) => @println(message),\n        else => @println("read")\n    }\n}\n',
			{ files }
		);

		expect(run.output).toBe("bad.txt is not UTF-8 text\n");
	});

	test("an error passed out of main ends the program with code 1", () => {
		const run = program('    std.files.read("lost.txt")?');

		expect(run.exitCode).toBe(1);
		expect(run.errorOutput).toBe("error: not_found\n");
	});

	test("without a file system, every file operation fails", () => {
		const run = runFile(
			'const std = @import("std")\nconst main = () {\n    match (std.files.read("a.txt")) {\n        err(other(message)) => @println(message),\n        else => @println("read")\n    }\n}\n'
		);

		expect(run.output).toBe("files cannot be reached here\n");
	});
});

describe("std.console", () => {
	test("out and error are streams with print and println", () => {
		const run = program(
			'    std.console.out.print("a")\n    std.console.out.println("b")\n    std.console.error.println("problem {1 + 1}")\n    @println("c")'
		);

		expect(run.errors).toEqual([]);
		expect(run.output).toBe("ab\nc\n");
		expect(run.errorOutput).toBe("problem 2\n");
	});

	test("a stream is a value that can be handed on", () => {
		const run = runFile(
			'const std = @import("std")\nconst report = (out: std.console.stream, count: int) {\n    out.println("{count} done")\n}\nconst main = () {\n    report(std.console.error, 3)\n}\n'
		);

		expect(run.errors).toEqual([]);
		expect(run.errorOutput).toBe("3 done\n");
	});
});

describe("std.console", () => {
	test("a stream prints a value of any type as @println does", () => {
		const run = program(
			'    std.console.out.println(42)\n    std.console.out.print(\{1, 2\})\n    std.console.out.println("")'
		);

		expect(run.output).toBe("42\n{1, 2}\n");
	});
});

describe("std.process", () => {
	test("path gives where the tool is, which has std beside its folder", () => {
		const run = program("    @println(std.process.path())");

		expect(run.output).toBe(`${posix.join(standardRoot, "../bin/ruka")}\n`);
	});

	test("arguments gives what the program was started with", () => {
		const run = program(
			"    let given = std.process.arguments()\n\n    @println(given.len())\n\n    for (each in given) {\n        @println(each)\n    }",
			{},
			["in.txt", "--loud"]
		);

		expect(run.output).toBe("2\nin.txt\n--loud\n");
	});

	test("exit ends the program there, with its code", () => {
		const run = program(
			'    @println("before")\n    std.process.exit(3)\n    @println("after")'
		);

		expect(run.output).toBe("before\n");
		expect(run.errors).toEqual([]);
		expect(run.exitCode).toBe(3);
	});

	test("a program that ends by itself has code 0, and one stopped by a panic has 1", () => {
		expect(program('    @println("fine")').exitCode).toBe(0);
		expect(program("    @println(1 / 0)").exitCode).toBe(1);
	});
});

describe("the host layer", () => {
	test("is only for std", () => {
		const run = runFile('const host = @import("host")\nconst main = () {}\n');

		expect(run.errors.map((error) => error.message)).toEqual([
			"host is the layer under std, and only std imports it"
		]);
	});
});
