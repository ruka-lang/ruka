/**
 * Builds the native `ruka` into `bin/` at the top of the repository, beside `std/`
 * and `runtime/`, which is where the tool looks for them.
 *
 * The interpreter runs the tool on the tool's own source, which gives a first
 * native program. That program then builds the same source again. The second
 * program is installed only when it is the first one byte for byte: a compiler
 * that does not reproduce itself has a mistake in it, and is not worth keeping.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-08
 */

import { spawnSync } from "node:child_process";
import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** The top of the repository, which holds `src/`, `std/`, `runtime/` and `bin/`. */
const repository = new URL("..", import.meta.url).pathname;

/** The file the tool is built from. */
const toolSource = join(repository, "src/main.ruka");

/** Where `ruka build` leaves the program it makes, under the folder it is run from. */
const builtProgram = ".ruka/build/main";

/**
 * Runs a command in a folder and gives how many seconds it took. What the command
 * prints is shown as it comes. A command that fails ends the build.
 */
function runIn(folder: string, command: string, commandArguments: string[]): number {
	const startedAt = performance.now();
	const result = spawnSync(command, commandArguments, { cwd: folder, stdio: "inherit" });

	if (result.status !== 0) {
		const ended = result.signal ?? `exit code ${result.status}`;

		throw new Error(`${command} ${commandArguments.join(" ")} failed: ${ended}`);
	}

	return (performance.now() - startedAt) / 1000;
}

/**
 * Builds the tool twice, compares the two programs, and installs the tool. Gives
 * the exit code: 0 when `bin/ruka` was written, 1 when it was left as it was.
 */
function build(): number {
	const work = mkdtempSync(join(tmpdir(), "ruka-build-"));

	try {
		const first = join(work, "first");
		const second = join(work, "second");
		const stage = join(work, "stage");

		mkdirSync(first);
		mkdirSync(second);
		mkdirSync(join(stage, "bin"), { recursive: true });

		const interpreter = join(repository, "bootstrap/main.ts");
		const interpreted = ["run", toolSource, "--", "build", toolSource];
		const firstSeconds = runIn(first, process.execPath, [interpreter, ...interpreted]);

		console.log(`the interpreter built ruka in ${firstSeconds.toFixed(1)} s`);

		// The first program is run from a toolchain folder of its own, so that a
		// tool that turns out wrong never takes the place of one that works.
		const staged = join(stage, "bin/ruka");

		copyFileSync(join(first, builtProgram), staged);
		symlinkSync(join(repository, "std"), join(stage, "std"));
		symlinkSync(join(repository, "runtime"), join(stage, "runtime"));

		const secondSeconds = runIn(second, staged, ["build", toolSource]);

		console.log(`ruka built itself in ${secondSeconds.toFixed(2)} s`);

		const firstBytes = readFileSync(join(first, builtProgram));
		const secondBytes = readFileSync(join(second, builtProgram));

		if (!firstBytes.equals(secondBytes)) {
			console.error(
				"the program ruka built of itself is not the program that built it, " +
					"so bin/ruka is left as it was"
			);

			return 1;
		}

		// The system keeps what it knows of a signed program with the file itself,
		// so the tool is written as a new file, never over the old one.
		const installed = join(repository, "bin/ruka");

		mkdirSync(join(repository, "bin"), { recursive: true });
		rmSync(installed, { force: true });
		copyFileSync(join(second, builtProgram), installed);

		console.log(`the two are the same, ${secondBytes.length} bytes: wrote ${installed}`);

		return 0;
	} finally {
		rmSync(work, { recursive: true });
	}
}

if (import.meta.main) {
	try {
		process.exit(build());
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exit(1);
	}
}
