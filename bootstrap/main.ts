/**
 * The command line of the bootstrap interpreter, which runs the Ruka compiler until
 * the compiler can build itself.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { constants } from "node:os";
import { renderError } from "./source/diagnostic.ts";
import { runFile } from "./source/interpret.ts";
import type { FileFailure, FileSystem } from "./source/library.ts";
import { runTests } from "./source/report.ts";

export const usage = `\
usage: bun main.ts <command>

commands:
    run <file> [-- <arguments>]    run a Ruka program
    test [section[/file]]          run the tests of a section, or all of them
    help                           print this message`;

/**
 * Carries out one command and gives the exit code. What it prints goes through
 * `write`, a line at a time, so tests can read it, and what a program prints to
 * standard error goes through `writeError`.
 */
export function run(
	commandArguments: string[],
	write: (line: string) => void,
	writeError: (line: string) => void = write
): number {
	const command = commandArguments[0];

	if (command === undefined) {
		write(usage);

		return 1;
	}

	if (command === "help") {
		write(usage);

		return 0;
	}

	if (command === "run") {
		// What follows `--` is for the program, not for this command.
		const divider = commandArguments.indexOf("--");
		const programArguments = divider === -1 ? [] : commandArguments.slice(divider + 1);

		return runProgram(commandArguments[1], programArguments, write, writeError);
	}

	if (command === "test") return runProjectTests(commandArguments.slice(1), write);

	write(`unknown command: ${command}\n\n${usage}`);

	return 1;
}

/** Why the system refused a file operation, as `std.files` names it. */
function failureOf(error: unknown): FileFailure {
	const code = (error as { code?: string }).code;

	if (code === "ENOENT") return { failure: "not_found" };
	if (code === "EACCES" || code === "EPERM") return { failure: "permission_denied" };
	if (code === "EISDIR") return { failure: "is_directory" };

	return { failure: error instanceof Error ? error.message : String(error) };
}

/** The files of the machine the interpreter runs on. */
const diskFiles: FileSystem = {
	read: (path) => {
		try {
			return readFileSync(path);
		} catch (error) {
			return failureOf(error);
		}
	},
	write: (path, bytes) => {
		try {
			writeFileSync(path, bytes);

			return undefined;
		} catch (error) {
			return failureOf(error);
		}
	},
	writeProgram: (path, bytes) => {
		try {
			// The system keeps what it knows of a signed program with the file itself,
			// so a program is written as a new file, never over the old one.
			rmSync(path, { force: true });
			writeFileSync(path, bytes, { mode: 0o755 });

			return undefined;
		} catch (error) {
			return failureOf(error);
		}
	},
	makeFolder: (path) => {
		try {
			mkdirSync(path, { recursive: true });

			return undefined;
		} catch (error) {
			return failureOf(error);
		}
	},
	list: (path) => {
		try {
			return readdirSync(path, { withFileTypes: true }).map((found) =>
				found.isDirectory() ? `${found.name}/` : found.name
			);
		} catch (error) {
			return failureOf(error);
		}
	},
	runProgram: (path, programArguments) => {
		const ran = spawnSync(path, programArguments, { encoding: "utf8" });

		if (ran.error !== undefined) return failureOf(ran.error);

		// A program that a signal ended has no code of its own; the shell's is given.
		const signal = ran.signal === null ? 0 : (constants.signals[ran.signal] ?? 0);

		return {
			code: ran.status ?? 128 + signal,
			output: ran.stdout,
			errorOutput: ran.stderr
		};
	}
};

/** Runs the program in the file at `path`, and shows what it prints and what goes wrong. */
function runProgram(
	path: string | undefined,
	programArguments: string[],
	write: (line: string) => void,
	writeError: (line: string) => void
): number {
	if (path === undefined) {
		write(`run needs the file to run\n\n${usage}`);

		return 1;
	}

	let source: string;

	try {
		source = readFileSync(path, "utf8");
	} catch {
		write(`cannot read ${path}`);

		return 1;
	}

	const read = (importedPath: string): string | undefined => {
		try {
			return readFileSync(importedPath, "utf8");
		} catch {
			return undefined;
		}
	};
	const result = runFile(source, {
		path,
		read,
		files: diskFiles,
		arguments: programArguments
	});

	// `write` ends each thing it is given with a line break, so the program's own
	// last one is left off.
	if (result.output !== "") write(result.output.replace(/\n$/, ""));

	for (const error of result.errors) {
		const errorPath = error.file ?? path;
		const errorSource = result.sources.get(errorPath) ?? source;

		write(renderError(errorPath, errorSource, error, result.sources));
	}

	if (result.errorOutput !== "") writeError(result.errorOutput.replace(/\n$/, ""));

	return result.exitCode;
}

/**
 * Runs the tests of the project this interpreter belongs to, or of the one named
 * after `--project`, and gives 1 if any failed or none were found.
 */
function runProjectTests(testArguments: string[], write: (line: string) => void): number {
	const projectFlag = testArguments.indexOf("--project");
	const project =
		projectFlag === -1
			? new URL("..", import.meta.url).pathname
			: testArguments[projectFlag + 1];

	if (project === undefined) {
		write("--project needs the folder of the project");

		return 1;
	}

	const flagIndexes = projectFlag === -1 ? [] : [projectFlag, projectFlag + 1];
	const filter = testArguments.find((argument, index) => !flagIndexes.includes(index));
	const summary = runTests({ project, filter, write, now: () => performance.now() });

	return summary.failed === 0 && summary.passed > 0 ? 0 : 1;
}

if (import.meta.main) {
	const exitCode = run(
		process.argv.slice(2),
		(line) => console.log(line),
		(line) => console.error(line)
	);

	process.exit(exitCode);
}
