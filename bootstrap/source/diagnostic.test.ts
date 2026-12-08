/**
 * Tests of how an error is shown: the source line it is about, the mark beneath the
 * exact place, and the suggestion.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { expect, test } from "bun:test";
import { renderError } from "./diagnostic.ts";
import { parseFile } from "./parse.ts";

test("shows the line and marks the place", () => {
	const source = "const first = 1\nconst second = f(1 2)\n";
	const error = { message: "expected )", start: source.indexOf("2)"), length: 1 };

	expect(renderError("main.ruka", source, error)).toBe(
		[
			"error: expected )",
			"  --> main.ruka:2:20",
			"   |",
			" 2 | const second = f(1 2)",
			"   |                    ^"
		].join("\n")
	);
});

test("marks the whole stretch the error is about", () => {
	const source = "let level = 12abc";
	const error = { message: "this is not a number", start: 12, length: 5 };

	expect(renderError("main.ruka", source, error)).toBe(
		[
			"error: this is not a number",
			"  --> main.ruka:1:13",
			"   |",
			" 1 | let level = 12abc",
			"   |             ^^^^^"
		].join("\n")
	);
});

test("adds the suggestion when there is one", () => {
	const source = "run()";
	const error = {
		message: "expected a declaration or a test",
		start: 0,
		length: 3,
		help: "code that runs goes inside a function"
	};

	expect(renderError("main.ruka", source, error)).toBe(
		[
			"error: expected a declaration or a test",
			"  --> main.ruka:1:1",
			"   |",
			" 1 | run()",
			"   | ^^^",
			"   |",
			"help: code that runs goes inside a function"
		].join("\n")
	);
});

test("the margin is as wide as the line number", () => {
	const source = "\n".repeat(99) + "let $ = 1";
	const error = { message: "unexpected character: $", start: 99 + 4, length: 1 };

	expect(renderError("main.ruka", source, error)).toBe(
		[
			"error: unexpected character: $",
			"    --> main.ruka:100:5",
			"     |",
			" 100 | let $ = 1",
			"     |     ^"
		].join("\n")
	);
});

test("a place at the end of the file is marked after the last character", () => {
	const source = "const total = 1 +";
	const error = { message: "expected an expression", start: source.length, length: 0 };

	expect(renderError("main.ruka", source, error)).toBe(
		[
			"error: expected an expression",
			"  --> main.ruka:1:18",
			"   |",
			" 1 | const total = 1 +",
			"   |                  ^"
		].join("\n")
	);
});

test("a tab takes four columns, in the line and in the mark", () => {
	const source = "\tlet $ = 1";
	const error = { message: "unexpected character: $", start: 5, length: 1 };

	expect(renderError("main.ruka", source, error)).toBe(
		[
			"error: unexpected character: $",
			"  --> main.ruka:1:6",
			"   |",
			" 1 |     let $ = 1",
			"   |         ^"
		].join("\n")
	);
});

test("a mark stops at the end of its line", () => {
	const source = 'let text = "open\nlet next = 1';
	const error = { message: "this string is not closed", start: 11, length: 20 };

	expect(renderError("main.ruka", source, error).split("\n").at(-1)).toBe(
		"   |            ^^^^^"
	);
});

test("the parser's mistakes carry suggestions", () => {
	const helps = (source: string) => parseFile(source).errors.map((error) => error.help);

	expect(helps("run()")).toEqual([
		"the top of a file holds only declarations and tests; code that runs goes inside a function"
	]);
	expect(helps("const f = () { a b }")).toEqual(["put each statement on its own line"]);
	expect(helps("const f = () { a < b < c }")).toEqual([
		"join two comparisons with and, as in a < b and b < c"
	]);
	expect(helps("const f = () { g() = 1 }")).toEqual([
		"only a variable, a field or an item of an array can be assigned to"
	]);
});
