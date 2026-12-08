/**
 * The test runner: finds the `test` blocks of a project, runs each one in this
 * process, and prints the report that docs/toolchain.md describes.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-07
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { loadTests } from "./interpret.ts";

/** The folders of a project that hold code with tests, in the order they are reported. */
const roots = [
	{ folder: "src", sections: [] },
	{ folder: "tests", sections: [] },
	// The tests of `std` are set apart from those of the tool, under their own heading.
	{ folder: "std", sections: ["std"] }
];

/** How many steps and milliseconds one test may take, unless told otherwise. */
const testStepLimit = 5_000_000;
const testTimeLimit = 10_000;

/** How wide the column of test names is, unless a file has a longer name. */
const nameWidth = 40;

/** What a run of tests needs to be told. */
export type TestRun = {
	/** The folder that holds `src` and `tests`. */
	project: string;
	/** A section, or a section and a file, such as `compiler` or `compiler/scan`. */
	filter?: string | undefined;
	/** Prints one line of the report. */
	write: (line: string) => void;
	/** The time in milliseconds, as `performance.now` gives it. */
	now: () => number;
	stepLimit?: number | undefined;
};

/** How many tests of a run passed and failed. */
export type Summary = { passed: number; failed: number };

/** Every `.ruka` file under `folder`, in name order, as paths from `folder`. */
function findFiles(folder: string, inside = ""): string[] {
	let names: string[];

	try {
		names = readdirSync(join(folder, inside)).sort();
	} catch {
		return [];
	}

	return names.flatMap((name) => {
		const path = inside === "" ? name : `${inside}/${name}`;

		if (statSync(join(folder, path)).isDirectory()) return findFiles(folder, path);

		return name.endsWith(".ruka") ? [path] : [];
	});
}

/** The text of the file at `path`, or nothing when it cannot be read. */
function readSource(path: string): string | undefined {
	try {
		return readFileSync(path, "utf8");
	} catch {
		return undefined;
	}
}

/** The line of `source` that `offset` is on, counted from one. */
function lineOf(source: string, offset: number): number {
	return source.slice(0, offset).split("\n").length;
}

/**
 * Runs the tests of a project, or of the part of it that `filter` names, and prints
 * the report. A test belongs to the folders its file is in: `src/compiler/scan.ruka`
 * is reported as `compiler`, then `scan`.
 */
export function runTests(run: TestRun): Summary {
	const { write, now } = run;
	const wanted = run.filter === undefined ? [] : run.filter.split("/");
	const limits = { stepLimit: run.stepLimit ?? testStepLimit, timeLimit: testTimeLimit };

	const summary: Summary = { passed: 0, failed: 0 };
	const started = now();
	let shown: string[] = [];

	/** Prints the headings of a file that the file before it did not share. */
	const writeHeadings = (sections: string[]): void => {
		const firstNew = sections.findIndex((section, depth) => shown[depth] !== section);

		// A blank line sets each top-level section apart from the one before.
		if (firstNew === 0 && shown.length > 0) write("");

		sections.slice(firstNew).forEach((section, index) => {
			write(`${"    ".repeat(firstNew + index)}${section}`);
		});

		shown = sections;
	};

	for (const root of roots) {
		for (const file of findFiles(join(run.project, root.folder))) {
			const sections = [...root.sections, ...file.slice(0, -".ruka".length).split("/")];
			const isWanted = wanted.every((section, depth) => sections[depth] === section);
			if (!isWanted) continue;

			const absolute = join(run.project, root.folder, file);
			const source = readFileSync(absolute, "utf8");
			const loaded = loadTests(source, { ...limits, path: absolute, read: readSource });
			const [fileError] = loaded.errors;

			/** Where a mistake is, as the path from the project and the line. */
			const placeOf = (start: number, inFile: string | undefined): string => {
				const errorPath = inFile ?? absolute;
				const text = loaded.sources.get(errorPath) ?? source;

				return `${relative(run.project, errorPath)}:${lineOf(text, start)}`;
			};

			if (fileError === undefined && loaded.tests.length === 0) continue;

			writeHeadings(sections);

			const indent = "    ".repeat(sections.length);
			const detail = `${indent}      `;

			if (fileError !== undefined) {
				const isParseError = fileError.trace === undefined;

				write(`${indent}FAIL  the file does not ${isParseError ? "parse" : "load"}`);
				write(`${detail}${fileError.message}`);
				write(`${detail}${placeOf(fileError.start, fileError.file)}`);
				summary.failed++;

				continue;
			}

			// The times of a file line up, however long its longest name is.
			const width = Math.max(nameWidth, ...loaded.tests.map((test) => test.name.length));

			for (const test of loaded.tests) {
				const before = now();
				const outcome = test.run();
				const time = `${(now() - before).toFixed(1)} ms`;
				const mark = outcome.failure === undefined ? "ok  " : "FAIL";

				write(`${indent}${mark}  ${test.name.padEnd(width)}  ${time}`);

				if (outcome.failure !== undefined) {
					write(`${detail}${outcome.failure.message}`);
					write(`${detail}${placeOf(outcome.failure.start, outcome.failure.file)}`);
				}

				// What the test printed, a line at a time, set apart with a bar.
				const printed = outcome.output.replace(/\n$/, "");

				if (printed !== "") {
					for (const line of printed.split("\n")) write(`${detail}| ${line}`);
				}

				if (outcome.failure === undefined) summary.passed++;
				else summary.failed++;
			}
		}
	}

	if (summary.passed + summary.failed === 0) {
		write(`there are no tests under ${run.filter ?? run.project}`);

		return summary;
	}

	const seconds = ((now() - started) / 1000).toFixed(1);

	write("");
	write(`${summary.passed} passed, ${summary.failed} failed, ${seconds} s`);

	return summary;
}
