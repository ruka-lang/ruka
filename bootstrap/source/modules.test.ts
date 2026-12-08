/**
 * Tests of methods, of declarations at file scope, and of programs made of several
 * files. The files are kept in memory, so nothing here reads the disk.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-07
 */

import { describe, expect, test } from "bun:test";
import { renderError } from "./diagnostic.ts";
import { evaluateBody, loadTests, runFile } from "./interpret.ts";
import { show } from "./values.ts";

const point =
	"const point = record {\n    x: float,\n    y: float\n}\n" +
	"const sum (self) = (): float {\n    self.x + self.y\n}\n" +
	"const scale (var self) = (factor: float) {\n    self.x = self.x * factor\n    self.y = self.y * factor\n}\n" +
	"const origin (point) = point {x = 0.0, y = 0.0}\n" +
	"const new (point) = (x: float, y: float): point {\n    {x, y}\n}\n";

/** The value of a block of statements, as text. */
function result(source: string): string {
	return show(evaluateBody(source));
}

/** The message of the error that stops a block of statements. */
function failure(source: string): string {
	try {
		evaluateBody(source);
	} catch (error) {
		return (error as Error).message;
	}

	return "no error";
}

/** Runs the program whose files are given by name, starting at `main.ruka`. */
function program(files: Record<string, string>) {
	const run = runFile(files["main.ruka"]!, {
		path: "main.ruka",
		read: (path) => files[path]
	});

	return {
		output: run.output,
		errors: run.errors.map((error) => error.message),
		rendered: run.errors.map((error) => {
			const file = error.file ?? "main.ruka";

			return renderError(file, run.sources.get(file)!, error, run.sources);
		})
	};
}

describe("methods", () => {
	test("a method is called on a value, which it reads as self", () => {
		expect(result(`${point}let p = point {x = 1.0, y = 2.0}\np.sum()`)).toBe("3.0");
	});

	test("a var self method changes the value it is called on", () => {
		expect(result(`${point}var p = point {x = 1.0, y = 2.0}\np.scale(2.0)\np`)).toBe(
			"point {x = 2.0, y = 4.0}"
		);
	});

	test("a var self method needs a value that can change", () => {
		expect(failure(`${point}let p = point {x = 1.0, y = 2.0}\np.scale(2.0)`)).toBe(
			"p cannot be changed, because it was not declared with var"
		);
	});

	test("a var self method reaches a field of a record", () => {
		expect(
			result(
				"const point = record {\n    x: float\n}\nconst line = record {\n    end: point\n}\nconst scale (var self: point) = (factor: float) {\n    self.x = self.x * factor\n}\nvar l = line {end = {x = 1.0}}\nl.end.scale(3.0)\nl.end.x"
			)
		).toBe("3.0");
	});

	test("an associated function and constant are reached through the type", () => {
		expect(result(`${point}point.new(3.0, 4.0)`)).toBe("point {x = 3.0, y = 4.0}");
		expect(result(`${point}point.origin`)).toBe("point {x = 0.0, y = 0.0}");
	});

	test("an associated function is not called on a value", () => {
		expect(failure(`${point}let p = point.origin\np.new(1.0, 2.0)`)).toBe(
			"new belongs to the type point, not to a value of it; write point.new"
		);
	});

	test("a method may call another, and may be called before it is declared", () => {
		expect(
			result(
				`const point = record {\n    x: float\n}\nconst twice (self) = (): float {\n    self.same() * 2\n}\nconst same (self) = (): float {\n    self.x\n}\nlet p = point {x = 4.0}\np.twice()`
			)
		).toBe("8.0");
	});

	test("the receiver is worked out once", () => {
		expect(
			result(
				`${point}var calls = 0\nlet make = (): point {\n    calls = calls + 1\n\n    point.origin\n}\nmake().sum()\ncalls`
			)
		).toBe("1");
	});

	test("a variant has methods too", () => {
		expect(
			result(
				"const shape = variant {\n    circle: float,\n    empty\n}\nconst area (self) = (): float {\n    match (self) {\n        circle(radius) => 3.0 * radius * radius,\n        empty => 0.0\n    }\n}\nlet round: shape = circle(2.0)\nround.area()"
			)
		).toBe("12.0");
	});

	test("a method value keeps its receiver", () => {
		expect(
			result(`${point}let p = point.new(1.0, 2.0)\nlet total = p.sum\ntotal()`)
		).toBe("3.0");
	});

	test("a method named through its type takes the receiver first", () => {
		expect(result(`${point}let p = point.new(1.0, 2.0)\npoint.sum(p)`)).toBe("3.0");
	});

	test("a field that holds a function is still called as a field", () => {
		expect(
			result(
				"const holder = record {\n    action: () -> int\n}\nlet h = holder {action = () { 7 }}\nh.action()"
			)
		).toBe("7");
	});

	test("with two types in scope, self says which it belongs to", () => {
		const two =
			"const first = record {\n    a: int\n}\nconst second = record {\n    b: int\n}\n";

		expect(failure(`${two}const get (self) = (): int {\n    self.a\n}`)).toBe(
			"this scope declares 2 types, so self needs its type written"
		);
		expect(
			result(
				`${two}const get (self: first) = (): int {\n    self.a\n}\nconst get (self: second) = (): int {\n    self.b * 10\n}\nlet one = first {a = 1}\nlet two = second {b = 2}\none.get() + two.get()`
			)
		).toBe("21");
	});

	test("a value with no method of that name says so", () => {
		expect(failure(`${point}let p = point.origin\np.area()`)).toBe(
			"a point has no method named area"
		);
	});

	test("a method is given the right number of arguments", () => {
		expect(failure(`${point}let p = point.origin\np.sum(1)`)).toBe(
			"sum takes 0 arguments, and was given 1"
		);
	});
});

describe("file scope", () => {
	test("declarations may come in any order", () => {
		const run = program({
			"main.ruka":
				"const total = first + second\nconst main = () {\n    @println(total)\n}\nconst first = 1\nconst second = first + 1\n"
		});

		expect(run.errors).toEqual([]);
		expect(run.output).toBe("3\n");
	});

	test("a definition that depends on itself is an error", () => {
		const run = program({
			"main.ruka": "const first = second\nconst second = first\nconst main = () {}\n"
		});

		expect(run.errors).toEqual(["first depends on itself"]);
	});

	test("methods at file scope belong to the type of the file", () => {
		const run = program({
			"main.ruka": `const start = point.new(1.0, 2.0).sum()\n${point}const main = () {\n    @println(start)\n}\n`
		});

		expect(run.errors).toEqual([]);
		expect(run.output).toBe("3.0\n");
	});
});

describe("imports", () => {
	const vector =
		"const t = record {\n    x: float,\n    y: float\n}\n" +
		"const new (t) = (x: float, y: float): t {\n    {x, y}\n}\n" +
		"const dot (self) = (other: t): float {\n    self.x * other.x + self.y * other.y\n}\n" +
		"const zero = 0.0\n";

	test("a file is the record of its declarations", () => {
		const run = program({
			"main.ruka":
				'const vector = @import("vector.ruka")\nconst main = () {\n    let v = vector.t.new(3.0, 4.0)\n\n    @println(v.dot(v) + vector.zero)\n}\n',
			"vector.ruka": vector
		});

		expect(run.errors).toEqual([]);
		expect(run.output).toBe("25.0\n");
	});

	test("a type of another file is written through the import", () => {
		const run = program({
			"main.ruka":
				'const vector = @import("vector.ruka")\nconst unit = (): vector.t {\n    {x = 1.0, y = 0.0}\n}\nconst main = () {\n    @println(unit().dot(unit()))\n}\n',
			"vector.ruka": vector
		});

		expect(run.errors).toEqual([]);
		expect(run.output).toBe("1.0\n");
	});

	test("an import can be taken apart", () => {
		const run = program({
			"main.ruka":
				'const {double, limit as most} = @import("math.ruka")\nconst main = () {\n    @println(double(most))\n}\n',
			"math.ruka": "const limit = 10\nconst double = (n: int): int {\n    n * 2\n}\n"
		});

		expect(run.errors).toEqual([]);
		expect(run.output).toBe("20\n");
	});

	test("a path is relative to the file that imports", () => {
		const run = program({
			"main.ruka":
				'const report = @import("text/report.ruka")\nconst main = () {\n    @println(report.line())\n}\n',
			"text/report.ruka":
				'const words = @import("words.ruka")\nconst shared = @import("../shared.ruka")\nconst line = (): string {\n    "{words.greeting} {shared.name}"\n}\n',
			"text/words.ruka": 'const greeting = "hello"\n',
			"shared.ruka": 'const name = "ruka"\n'
		});

		expect(run.errors).toEqual([]);
		expect(run.output).toBe("hello ruka\n");
	});

	test("a file imported twice is one file, with one set of types", () => {
		const run = program({
			"main.ruka":
				'const vector = @import("vector.ruka")\nconst maker = @import("maker.ruka")\nconst main = () {\n    let made: vector.t = maker.make()\n\n    @println(made == vector.t.new(1.0, 2.0))\n}\n',
			"maker.ruka":
				'const vector = @import("vector.ruka")\nconst make = (): vector.t {\n    vector.t.new(1.0, 2.0)\n}\n',
			"vector.ruka": vector
		});

		expect(run.errors).toEqual([]);
		expect(run.output).toBe("true\n");
	});

	test("files may import each other", () => {
		const run = program({
			"main.ruka":
				'const other = @import("other.ruka")\nconst base = 1\nconst main = () {\n    @println(other.next())\n}\n',
			"other.ruka":
				'const start = @import("main.ruka")\nconst next = (): int {\n    start.base + 1\n}\n'
		});

		expect(run.errors).toEqual([]);
		expect(run.output).toBe("2\n");
	});

	test("std is imported by name", () => {
		const run = program({
			"main.ruka":
				'const std = @import("std")\nconst main = () {\n    @println(std.check.equal(1, 1))\n}\n'
		});

		expect(run.output).toBe("ok(void)\n");
	});

	test("a file that is not there", () => {
		const run = program({
			"main.ruka": 'const lost = @import("lost.ruka")\nconst main = () {}\n'
		});

		expect(run.errors).toEqual(["there is no file at lost.ruka"]);
	});

	test("a name the file does not declare", () => {
		const run = program({
			"main.ruka":
				'const vector = @import("vector.ruka")\nconst main = () {\n    @println(vector.one)\n}\n',
			"vector.ruka": vector
		});

		expect(run.errors).toEqual(["vector.ruka declares nothing named one"]);
	});

	test("a mistake in an imported file is shown in that file", () => {
		const run = program({
			"main.ruka": 'const bad = @import("bad.ruka")\nconst main = () {}\n',
			"bad.ruka": "const limit = 1 +\n"
		});

		expect(run.rendered[0]).toStartWith(
			"error: expected an expression\n  --> bad.ruka:2:1\n"
		);
	});

	test("an error while running names the file of each call", () => {
		const run = program({
			"main.ruka":
				'const math = @import("math.ruka")\nconst main = () {\n    math.divide(1, 0)\n}\n',
			"math.ruka": "const divide = (a: int, b: int): int {\n    a / b\n}\n"
		});

		expect(run.rendered[0]).toBe(
			[
				"error: division by zero",
				"  --> math.ruka:2:5",
				"   |",
				" 2 |     a / b",
				"   |     ^^^^^",
				"   |",
				"   = in divide, called at main.ruka:3:5",
				"   = in main"
			].join("\n")
		);
	});
});

describe("tests in a file that imports", () => {
	test("run with the file's imports", () => {
		const files: Record<string, string> = {
			"math.ruka": "const double = (n: int): int {\n    n * 2\n}\n"
		};
		const loaded = loadTests(
			'const std = @import("std")\nconst math = @import("math.ruka")\ntest "doubles" {\n    std.check.equal(math.double(2), 4)?\n}\n',
			{ path: "main.ruka", read: (path) => files[path] }
		);

		expect(loaded.errors).toEqual([]);
		expect(loaded.tests.map((each) => each.run().failure)).toEqual([undefined]);
	});
});

describe("variables of a file", () => {
	const counter = "var hits = 0\n\nconst hit = () {\n    hits = hits + 1\n}\n";

	test("the functions of a file change its variable, which is one for the whole program", () => {
		const run = program({
			"main.ruka":
				'const counter = @import("counter.ruka")\n\n' +
				"const main = () {\n    counter.hit()\n    counter.hit()\n    @println(counter.hits)\n}",
			"counter.ruka": counter
		});

		expect(run.errors).toEqual([]);
		expect(run.output).toBe("2\n");
	});

	test("another file reads a variable and cannot assign to it", () => {
		const run = program({
			"main.ruka":
				'const counter = @import("counter.ruka")\n\n' +
				"const main = () {\n    counter.hits = 5\n}",
			"counter.ruka": counter
		});

		expect(run.errors).toEqual([
			"hits is a variable of counter.ruka, and only that file can change it"
		]);
	});

	test("each test starts with a variable as it was written", () => {
		const source =
			`${counter}\n` +
			'test "first" {\n    hit()\n\n    if (hits != 1) return err("first")\n}\n\n' +
			'test "second" {\n    hit()\n\n    if (hits != 1) return err("second")\n}\n';

		const loaded = loadTests(source);

		expect(loaded.errors).toEqual([]);
		expect(loaded.tests.map((found) => found.run().failure)).toEqual([
			undefined,
			undefined
		]);
	});
});
