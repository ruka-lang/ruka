/**
 * The command line of the bootstrap interpreter, which runs the Ruka compiler until
 * the compiler can build itself.
 *
 * Author: dwclake
 * Created: 2026-12-06
 */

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

	if (command === "run" || command === "test") {
		write(`${command} is not built yet`);

		return 1;
	}

	write(`unknown command: ${command}\n\n${usage}`);

	return 1;
}

if (import.meta.main) {
	process.exit(run(process.argv.slice(2), (line) => console.log(line)));
}
