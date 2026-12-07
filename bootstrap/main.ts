/**
 * The command line of the bootstrap interpreter, which runs the Ruka compiler until
 * the compiler can build itself.
 *
 * Author: dwclake
 * Created: 2026-12-06
 */

import { readFileSync } from "node:fs";
import { renderError } from "./source/diagnostic.ts";
import { runFile } from "./source/interpret.ts";

export const usage = `\
usage: bun main.ts <command>

commands:
    run <file> [-- <arguments>]    run a Ruka program
    test [section]                 run the tests under a folder
    help                           print this message`;

/**
 * Carries out one command and gives the exit code. What it prints goes through
 * `write`, a line at a time, so tests can read it.
 */
export function run(commandArguments: string[], write: (line: string) => void): number {
	const command = commandArguments[0];

	if (command === undefined) {
		write(usage);

		return 1;
	}

	if (command === "help") {
		write(usage);

		return 0;
	}

	if (command === "run") return runProgram(commandArguments[1], write);

	if (command === "test") {
		write("test is not built yet");

		return 1;
	}

	write(`unknown command: ${command}\n\n${usage}`);

	return 1;
}

/** Runs the program in the file at `path`, and shows what it prints and what goes wrong. */
function runProgram(path: string | undefined, write: (line: string) => void): number {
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

	const result = runFile(source);

	// `write` ends each thing it is given with a line break, so the program's own
	// last one is left off.
	if (result.output !== "") write(result.output.replace(/\n$/, ""));

	for (const error of result.errors) write(renderError(path, source, error));

	return result.errors.length === 0 ? 0 : 1;
}

if (import.meta.main) {
	process.exit(run(process.argv.slice(2), (line) => console.log(line)));
}
