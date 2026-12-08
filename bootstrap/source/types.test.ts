/**
 * Tests of the parser's types: annotations, the forms a type can take, and the
 * definitions of records and variants.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseExpression, parseFile } from "./parse.ts";
import { print } from "./print.ts";

/** The printed tree of a file that must parse without an error. */
function file(source: string): string {
	const result = parseFile(source);

	expect(result.errors).toEqual([]);

	return print(result.node);
}

/** The printed type of `const value: <type> = 0`. */
function type(source: string): string {
	const printed = file(`const value: ${source} = 0`);

	return printed.slice("(const value: ".length, -" 0)".length);
}

/** The message of each error found in the file `source`. */
function errors(source: string): string[] {
	return parseFile(source).errors.map((error) => error.message);
}

describe("the forms of a type", () => {
	test("a name, which may be reached through another", () => {
		expect(type("int")).toBe("int");
		expect(type("shapes.point")).toBe("shapes.point");
	});

	test("an option", () => {
		expect(type("?int")).toBe("?int");
		expect(type("??int")).toBe("??int");
	});

	test("a result, with its error type worked out or written", () => {
		expect(type("!int")).toBe("!int");
		expect(type("int!parse_error")).toBe("int!parse_error");
		expect(type("?int!string")).toBe("?int!string");
	});

	test("arrays", () => {
		expect(type("[..]int")).toBe("[..]int");
		expect(type("[3]u8")).toBe("[3]u8");
		expect(type("[]u8")).toBe("[]u8");
		expect(type("[size * 2]u8")).toBe("[(* size 2)]u8");
	});

	test("arrays nest, and hold options", () => {
		expect(type("[4][4]f32")).toBe("[4][4]f32");
		expect(type("[..]?string")).toBe("[..]?string");
		expect(type("?[..]string")).toBe("?[..]string");
	});

	test("a call that builds a type", () => {
		expect(type("list(int)")).toBe("list(int)");
		expect(type("std.map(string, int)")).toBe("std.map(string, int)");
		expect(type("ref(point)")).toBe("ref(point)");
		expect(type("@uint(12)")).toBe("@uint(12)");
		expect(type("raw.ptr([4096]u8)")).toBe("raw.ptr([4096]u8)");
	});

	test("a function type", () => {
		expect(type("() -> void")).toBe("() -> void");
		expect(type("(int, int) -> int")).toBe("(int, int) -> int");
		expect(type("(i32, raw.ptr(u8), uint) -> int")).toBe(
			"(i32, raw.ptr(u8), uint) -> int"
		);
		expect(type("(int, string) -> ?int")).toBe("(int, string) -> ?int");
		expect(type("(int) -> (int) -> int")).toBe("(int) -> (int) -> int");
	});

	test("parentheses group", () => {
		expect(type("?(int!string)")).toBe("?int!string");
		expect(type("[..](() -> void)")).toBe("[..]() -> void");
	});

	test("a record written in place", () => {
		expect(type("record { quotient: int, remainder: int }")).toBe(
			"record {quotient: int, remainder: int}"
		);
	});
});

describe("where a type is written", () => {
	test("on a declaration", () => {
		expect(file("const limit: u8 = 64")).toBe("(const limit: u8 64)");
		expect(
			print(
				parseExpression("() {\n    let level: u8 = 3\n    var names: [..]string = {}\n}")
					.node
			)
		).toBe("(fn () (let level: u8 3) (var names: [..]string (literal)))");
	});

	test("on a parameter", () => {
		expect(file("const add = (a: int, b: int) { a + b }")).toBe(
			"(const add (fn (a: int, b: int) (+ a b)))"
		);
		expect(file("const fill = (var buffer: [..]u8, byte: u8) { 1 }")).toBe(
			"(const fill (fn (var buffer: [..]u8, byte: u8) 1))"
		);
	});

	test("some parameters may have a type and others not", () => {
		expect(file("const scale = (value, factor: float) { value * factor }")).toBe(
			"(const scale (fn (value, factor: float) (* value factor)))"
		);
	});

	test("on what a function gives back", () => {
		expect(file("const main = (): !void { 1 }")).toBe("(const main (fn (): !void 1))");
		expect(file("const parse = (text: string): int!string { 1 }")).toBe(
			"(const parse (fn (text: string): int!string 1))"
		);
		expect(
			file(
				"const divide = (a: int, b: int): record { quotient: int, remainder: int } { 1 }"
			)
		).toBe(
			"(const divide (fn (a: int, b: int): record {quotient: int, remainder: int} 1))"
		);
	});

	test("a returned type name is not the start of a typed literal", () => {
		expect(file("const origin = (): point { make() }")).toBe(
			"(const origin (fn (): point (call make)))"
		);
	});

	test("on the receiver of a method", () => {
		expect(file("const length (self: point) = () { 1 }")).toBe(
			"(const length[self: point] (fn () 1))"
		);
		expect(file("const first (list(int)) = () { 1 }")).toBe(
			"(const first[list(int)] (fn () 1))"
		);
	});

	test("in front of a literal", () => {
		expect(file("const items = [..]?shapes.point {}")).toBe(
			"(const items (literal<[..]?shapes.point>))"
		);
	});

	test("an array type on its own is a value", () => {
		expect(file("const bytes = list([..]u8)")).toBe("(const bytes (call list [..]u8))");
		expect(file("const block = [4096]u8")).toBe("(const block [4096]u8)");
	});
});

describe("records", () => {
	test("fields", () => {
		expect(file("const point = record { x: float, y: float }")).toBe(
			"(const point record {x: float, y: float})"
		);
	});

	test("fields over several lines, with a comma after the last", () => {
		expect(file("const point = record {\n    x: float,\n    y: float,\n}")).toBe(
			"(const point record {x: float, y: float})"
		);
	});

	test("a field may be private and may have a value to start with", () => {
		expect(file("const counter = record { private count: int = 0, step: int = 1 }")).toBe(
			"(const counter record {private count: int = 0, step: int = 1})"
		);
	});

	test("a field may hold another record or a function", () => {
		expect(
			file("const line = record { from: record { x: int, y: int }, draw: (int) -> void }")
		).toBe("(const line record {from: record {x: int, y: int}, draw: (int) -> void})");
	});

	test("a record needs a field", () => {
		expect(errors("const empty = record {}")).toEqual([
			"a record needs at least one field"
		]);
	});

	test("a field needs a type", () => {
		expect(errors("const point = record { x, y: int }")).toEqual([
			"expected : and the type of the field"
		]);
	});
});

describe("variants", () => {
	test("tags with nothing inside", () => {
		expect(file("const colour = variant { red, green, blue }")).toBe(
			"(const colour variant {red, green, blue})"
		);
	});

	test("tags that hold something", () => {
		expect(
			file(
				"const shape = variant {\n    circle: float,\n    rectangle: record { width: float, height: float },\n    empty\n}"
			)
		).toBe(
			"(const shape variant {circle: float, rectangle: record {width: float, height: float}, empty})"
		);
	});

	test("a variant may hold itself", () => {
		expect(
			file(
				"const tree = variant { leaf: int, branch: record { left: tree, right: tree } }"
			)
		).toBe("(const tree variant {leaf: int, branch: record {left: tree, right: tree}})");
	});

	test("a backing type and the value of each tag", () => {
		expect(file("const level = variant(u8) { low = 1, high = 10 }")).toBe(
			"(const level variant(u8) {low = 1, high = 10})"
		);
	});
});

describe("errors", () => {
	test("a missing type", () => {
		expect(errors("const limit: = 64")).toEqual(["expected a type"]);
		expect(errors("const add = (a: int): { a }")).toEqual(["expected a type"]);
	});

	test("an array type with no item type", () => {
		expect(errors("const limit: [..] = 64")).toEqual(["expected a type"]);
	});

	test("a function type that is not closed", () => {
		expect(errors("const handler: (int -> void = 0")).toEqual(["expected )"]);
	});

	test("interfaces are outside the bootstrap subset", () => {
		expect(
			errors(
				"const shape = interface {\n    area(self): () -> float\n}\n\nconst next = 1"
			)
		).toEqual(["interfaces are not part of the bootstrap subset"]);
	});
});

describe("the language reference", () => {
	test("every example parses, apart from what is outside the subset", () => {
		const reference = readFileSync(
			new URL("../../docs/reference.md", import.meta.url),
			"utf8"
		);
		const examples = [...reference.matchAll(/```ruka\n(.*?)```/gs)].map(
			(match) => match[1]!
		);
		const isOutside = (message: string) => message.endsWith("the bootstrap subset");

		expect(examples.length).toBeGreaterThan(70);

		for (const example of examples) {
			// An example is a file, or statements that would sit inside a function.
			// `...` stands for code left out.
			const source = example.replaceAll("...", "0");
			const asFile = parseFile(source).errors.filter(
				(error) => !isOutside(error.message)
			);
			const asBody = parseExpression(`() {\n${source}\n}`).errors.filter(
				(error) => !isOutside(error.message)
			);
			const fewest = asFile.length <= asBody.length ? asFile : asBody;

			expect({ example, errors: fewest }).toEqual({ example, errors: [] });
		}
	});
});
