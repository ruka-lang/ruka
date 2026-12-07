/**
 * Shows an error to a person: the source line it is about, a mark beneath the exact
 * place, and a suggestion when there is one. docs/toolchain.md describes the form.
 *
 * Author: dwclake
 * Created: 2026-12-06
 */

import type { SourceError } from "./syntax.ts";

/** How many columns a tab is shown as. */
const tabWidth = 4;

/** `text` with each tab replaced by spaces, so that columns can be counted. */
function expandTabs(text: string): string {
	return text.replaceAll("\t", " ".repeat(tabWidth));
}

/**
 * The text that shows `error`, which was found in `source`, the contents of the file
 * at `path`.
 */
export function renderError(path: string, source: string, error: SourceError): string {
	const lineStart = source.lastIndexOf("\n", error.start - 1) + 1;
	const nextBreak = source.indexOf("\n", error.start);
	const lineEnd = nextBreak === -1 ? source.length : nextBreak;

	const lineNumber = source.slice(0, lineStart).split("\n").length;
	const column = error.start - lineStart + 1;

	// The mark is measured on the line as it is shown, with its tabs spread out.
	const before = expandTabs(source.slice(lineStart, error.start));
	const markedEnd = Math.min(error.start + error.length, lineEnd);
	const marked = expandTabs(source.slice(error.start, markedEnd));
	const mark = "^".repeat(Math.max(marked.length, 1));

	const margin = " ".repeat(String(lineNumber).length + 1);
	const lines = [
		`error: ${error.message}`,
		`${margin}--> ${path}:${lineNumber}:${column}`,
		`${margin} |`,
		` ${lineNumber} | ${expandTabs(source.slice(lineStart, lineEnd))}`,
		`${margin} | ${" ".repeat(before.length)}${mark}`
	];

	if (error.help !== undefined) lines.push(`${margin} |`, `help: ${error.help}`);

	return lines.join("\n");
}
