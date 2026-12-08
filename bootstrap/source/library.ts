/**
 * The layer under `std`. The standard library is written in Ruka, in `std/`, on top of
 * a handful of functions that cannot be: reading and writing files, the two output
 * streams, the program's arguments and its exit. Those are here, as the package
 * `host`, which only the files of `std` may import. The runtime will provide the same
 * functions for compiled programs.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-07
 */

import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { binaryOperation, makeArray } from "./data.ts";
import { integerType } from "./numbers.ts";
import type { Node } from "./syntax.ts";
import {
	itemsOf,
	RuntimeError,
	intType,
	show,
	showInside,
	voidValue,
	type Value
} from "./values.ts";

/**
 * Why a file operation failed: `not_found`, `permission_denied` or `is_directory`,
 * which `std.files` has tags for, or else what the system said.
 */
export type FileFailure = { failure: string };

/** The files a program can reach. Tests give one that is held in memory. */
export type FileSystem = {
	read: (path: string) => Uint8Array | FileFailure;
	write: (path: string, bytes: Uint8Array) => FileFailure | undefined;
	/** Writes a file that may be run as a program. */
	writeProgram: (path: string, bytes: Uint8Array) => FileFailure | undefined;
	/** Makes a folder, and the folders above it that are missing. One that is there is left. */
	makeFolder: (path: string) => FileFailure | undefined;
	/** The names of what a folder holds, in any order. The name of a folder ends with `/`. */
	list: (path: string) => string[] | FileFailure;
	/**
	 * Runs a program with arguments, waits for it to end, and gives its exit code
	 * with what it printed, which is then printed as this program's own.
	 */
	runProgram: (path: string, programArguments: string[]) => ProgramRun | FileFailure;
};

/** How a program that was run ended, and what it printed to each of its outputs. */
export type ProgramRun = { code: number; output: string; errorOutput: string };

/** The file system of a program that is given none: every operation fails. */
export const noFiles: FileSystem = {
	read: () => ({ failure: "files cannot be reached here" }),
	write: () => ({ failure: "files cannot be reached here" }),
	writeProgram: () => ({ failure: "files cannot be reached here" }),
	makeFolder: () => ({ failure: "files cannot be reached here" }),
	list: () => ({ failure: "files cannot be reached here" }),
	runProgram: () => ({ failure: "files cannot be reached here" })
};

/** What the host functions need from the program that is running. */
export type Host = {
	arguments: string[];
	files: FileSystem;
	/** Prints to standard output when `handle` is 1, and to standard error when it is 2. */
	write: (handle: number, text: string) => void;
	exit: (code: number) => never;
};

/** The folder that holds `std`, which ships with the interpreter. */
export const standardRoot = new URL("../../std/", import.meta.url).pathname;

/**
 * Where a program run by the interpreter is told its own binary is. The `ruka` tool
 * finds `std` in the folder beside the folder its binary is in, so a binary that is
 * not there is given a place that makes the same search find `std` here.
 */
export const toolPath = posix.join(standardRoot, "../bin/ruka");

const standardSources = new Map<string, string | undefined>();

/** The text of a file of `std`, read from the disk once. */
export function readStandard(path: string): string | undefined {
	if (!standardSources.has(path)) {
		let source: string | undefined;

		try {
			source = readFileSync(path, "utf8");
		} catch {
			source = undefined;
		}

		standardSources.set(path, source);
	}

	return standardSources.get(path);
}

const byteType = integerType(8, false);

/** A record whose fields are the given values, as a file's declarations are. */
function namespace(fields: Record<string, Value>): Value {
	return {
		kind: "record",
		type: undefined,
		fields: new Map(Object.entries(fields)),
		isLiteral: false
	};
}

/** A string value. */
function text(value: string): Value {
	return { kind: "string", value };
}

/** The result of a host function that worked. */
function succeed(value: Value): Value {
	return { kind: "result", isOk: true, value };
}

/** The result of a host function that failed, holding the reason as a string. */
function fail(reason: string): Value {
	return { kind: "result", isOk: false, value: text(reason) };
}

/** A host function, which is given exactly the values in `shape`. */
function hostFunction(
	name: string,
	shape: Value["kind"][],
	call: (values: Value[], node: Node) => Value
): Value {
	return {
		kind: "builtin",
		name,
		call: (values, node) => {
			const fits =
				values.length === shape.length &&
				values.every((value, index) => value.kind === shape[index]);

			if (!fits) {
				throw new RuntimeError(`host.${name} was given the wrong arguments`, node);
			}

			return call(values, node);
		}
	};
}

/** The string in `value`, which `hostFunction` has checked is one. */
function stringOf(value: Value | undefined): string {
	return value?.kind === "string" ? value.value : "";
}

/**
 * `check_equal(actual, expected)`: `ok` when the two are equal, and otherwise an `err`
 * that says what was expected and what was found.
 */
const checkEqual: Value = {
	kind: "builtin",
	name: "check_equal",
	// A tag may be compared with a variant, which is what gives the tag its type.
	takesTags: true,
	call: (callArguments, node) => {
		const [actual, expected] = callArguments;

		if (actual === undefined || expected === undefined || callArguments.length !== 2) {
			return fail("std.check.equal takes the value found and the value expected");
		}

		const areEqual = binaryOperation("==", actual, expected, node);
		if (areEqual.kind === "bool" && areEqual.value) return succeed(voidValue);

		return fail(`expected ${showInside(expected)}, found ${showInside(actual)}`);
	}
};

/** The bytes of an array of `u8` that the host function called `name` was given. */
function bytesOf(written: Value | undefined, name: string, node: Node): Uint8Array {
	const items = written?.kind === "array" ? itemsOf(written) : [];
	const bytes = new Uint8Array(items.length);

	items.forEach((item, index) => {
		const isByte = item.kind === "int" && item.value >= 0n && item.value <= 255n;

		if (!isByte) {
			throw new RuntimeError(`${name} takes an array of u8`, node);
		}

		bytes[index] = Number(item.value);
	});

	return bytes;
}

/** What `@import("host")` gives the files of `std`. */
export function hostLibrary(host: Host): Value {
	return namespace({
		check_equal: checkEqual,

		read_text: hostFunction("read_text", ["string"], ([path]) => {
			const bytes = host.files.read(stringOf(path));
			if (!(bytes instanceof Uint8Array)) return fail(bytes.failure);

			try {
				return succeed(text(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
			} catch {
				return fail(`${stringOf(path)} is not UTF-8 text`);
			}
		}),

		read_bytes: hostFunction("read_bytes", ["string"], ([path]) => {
			const bytes = host.files.read(stringOf(path));
			if (!(bytes instanceof Uint8Array)) return fail(bytes.failure);

			const items = Array.from(bytes, (byte): Value => ({
				kind: "int",
				value: BigInt(byte),
				type: byteType,
				isLiteral: false
			}));

			return succeed(makeArray("dynamic", items, byteType));
		}),

		write_text: hostFunction("write_text", ["string", "string"], ([path, written]) => {
			const bytes = new TextEncoder().encode(stringOf(written));
			const failure = host.files.write(stringOf(path), bytes);

			return failure === undefined ? succeed(voidValue) : fail(failure.failure);
		}),

		write_bytes: hostFunction(
			"write_bytes",
			["string", "array"],
			([path, written], node) => {
				const bytes = bytesOf(written, "write_bytes", node);
				const failure = host.files.write(stringOf(path), bytes);

				return failure === undefined ? succeed(voidValue) : fail(failure.failure);
			}
		),

		write_program: hostFunction(
			"write_program",
			["string", "array"],
			([path, written], node) => {
				const bytes = bytesOf(written, "write_program", node);
				const failure = host.files.writeProgram(stringOf(path), bytes);

				return failure === undefined ? succeed(voidValue) : fail(failure.failure);
			}
		),

		make_folder: hostFunction("make_folder", ["string"], ([path]) => {
			const failure = host.files.makeFolder(stringOf(path));

			return failure === undefined ? succeed(voidValue) : fail(failure.failure);
		}),

		list_folder: hostFunction("list_folder", ["string"], ([path]) => {
			const names = host.files.list(stringOf(path));
			if (!Array.isArray(names)) return fail(names.failure);

			return succeed(makeArray("dynamic", names.map(text), { kind: "string" }));
		}),

		run_program: hostFunction("run_program", ["string", "array"], ([path, given]) => {
			const items = given?.kind === "array" ? itemsOf(given) : [];
			const ran = host.files.runProgram(stringOf(path), items.map(stringOf));
			if ("failure" in ran) return fail(ran.failure);

			if (ran.output !== "") host.write(1, ran.output);
			if (ran.errorOutput !== "") host.write(2, ran.errorOutput);

			return succeed({
				kind: "int",
				value: BigInt(ran.code),
				type: intType,
				isLiteral: false
			});
		}),

		write: {
			kind: "builtin",
			name: "write",
			call: (values, node) => {
				const [handle, written] = values;

				if (values.length !== 2 || handle?.kind !== "int" || written === undefined) {
					throw new RuntimeError("host.write was given the wrong arguments", node);
				}

				host.write(Number(handle.value), show(written));

				return voidValue;
			}
		},

		arguments: hostFunction("arguments", [], () =>
			makeArray("dynamic", host.arguments.map(text), { kind: "string" })
		),

		path: hostFunction("path", [], () => text(toolPath)),

		exit: hostFunction("exit", ["int"], ([code]) =>
			host.exit(code?.kind === "int" ? Number(code.value) : 1)
		)
	});
}
