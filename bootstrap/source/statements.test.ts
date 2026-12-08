/**
 * Tests of the parser's statements, declarations, control flow and patterns, and of
 * how it carries on after a mistake.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseExpression, parseFile } from "./parse.ts";
import { print } from "./print.ts";

/** The printed tree of an expression that must parse without an error. */
function tree(source: string): string {
	const result = parseExpression(source);

	expect(result.errors).toEqual([]);

	return print(result.node);
}

/** The printed statements of a block that must parse without an error. */
function body(source: string): string {
	const printed = tree(`() {\n${source}\n}`);

	return printed.slice("(fn () ".length, -1);
}

/** The printed tree of a file that must parse without an error. */
function file(source: string): string {
	const result = parseFile(source);

	expect(result.errors).toEqual([]);

	return print(result.node);
}

/** The message of each error found in the file `source`. */
function fileErrors(source: string): string[] {
	return parseFile(source).errors.map((error) => error.message);
}

/** The message of each error found in the block `source`. */
function bodyErrors(source: string): string[] {
	return parseExpression(`() {\n${source}\n}`).errors.map((error) => error.message);
}

describe("local declarations", () => {
	test("let, var and const", () => {
		expect(body("let total = 1")).toBe("(let total 1)");
		expect(body("var count = 0")).toBe("(var count 0)");
		expect(body("const limit = 64")).toBe("(const limit 64)");
	});

	test("local comes first", () => {
		expect(body("local var scratch = make()")).toBe("(local var scratch (call make))");
	});

	test("the value may start on the next line", () => {
		expect(body("let total =\n    first + second")).toBe("(let total (+ first second))");
	});

	test("a declaration may take a record or an array apart", () => {
		expect(body("let {x, y} = point")).toBe("(let {x y} point)");
		expect(body("let {quotient, remainder} = divide(7, 2)")).toBe(
			"(let {quotient remainder} (call divide 7 2))"
		);
	});

	test("a const in a block may declare a method, as a function that builds a type does", () => {
		expect(body("const push (var self) = (item) { 1 }")).toBe(
			"(const push[var self] (fn (item) 1))"
		);
		expect(body("const empty (stack) = () { 1 }")).toBe("(const empty[stack] (fn () 1))");
	});

	test("a declaration needs a pattern and a value", () => {
		expect(bodyErrors("let = 1")).toEqual(["expected a name or a pattern"]);
		expect(bodyErrors("let total")).toEqual(["expected ="]);
	});
});

describe("assignment", () => {
	test("to a name, a field and an item", () => {
		expect(body("total = total + 1")).toBe("(= total (+ total 1))");
		expect(body("point.x = 3")).toBe("(= (. point x) 3)");
		expect(body("items[0] = first")).toBe("(= (index items 0) first)");
		expect(body("grid[row].cells[0] = 1")).toBe(
			"(= (index (. (index grid row) cells) 0) 1)"
		);
	});

	test("only a place can be assigned to", () => {
		expect(bodyErrors("f() = 1")).toEqual(["this cannot be assigned to"]);
		expect(bodyErrors("1 + 2 = 3")).toEqual(["this cannot be assigned to"]);
	});
});

describe("defer", () => {
	test("defer takes an expression", () => {
		expect(body("defer file.close()")).toBe("(defer (call (. file close)))");
	});

	test("defer and errdefer take a block too", () => {
		expect(body("defer {\n    flush()\n    close()\n}")).toBe(
			"(defer (block (call flush) (call close)))"
		);
		expect(body("errdefer (problem) {\n    log(problem)\n}")).toBe(
			"(errdefer as problem (block (call log problem)))"
		);
	});

	test("an assignment is a statement of a block, and never a body on its own", () => {
		expect(body("defer { total = 0 }")).toBe("(defer (block (= total 0)))");
		expect(tree("(n) { total = n }")).toBe("(fn (n) (= total n))");

		for (const source of [
			"defer total = 0",
			"errdefer (problem) total = 0",
			"if (found) total = total + 1",
			"if (found) { 1 } else total = 0",
			"for (n in numbers) total = total + n",
			"while (running) count = count + 1",
			"let n = parse(text) catch failures = 1",
			"match (key) {\n    up => y = y - 1,\n    else => 0\n}"
		]) {
			expect(bodyErrors(source)).toEqual(["an assignment needs a block"]);
		}
	});

	test("an assignment is not an expression", () => {
		expect(bodyErrors("f(xs[0] = 1)")).toEqual(["expected )"]);
		expect(bodyErrors("let a = b = 0")).toEqual(["expected a new line before this"]);
	});

	test("a name and = in a literal still names a field", () => {
		expect(tree("f({limit = 1})")).toBe("(call f (literal limit=1))");
		expect(tree("point {x = 1}")).toBe("(literal<point> x=1)");
	});

	test("errdefer may name the error", () => {
		expect(body("errdefer cleanup()")).toBe("(errdefer (call cleanup))");
		expect(body("errdefer (problem) log(problem)")).toBe(
			"(errdefer as problem (call log problem))"
		);
	});
});

describe("if", () => {
	test("with single expressions", () => {
		expect(tree("if (ready) start()")).toBe("(if ready (call start))");
		expect(tree("if (n > 0) 1 else -1")).toBe("(if (> n 0) 1 (- 1))");
	});

	test("with blocks", () => {
		expect(tree("if (ready) {\n    start()\n} else {\n    stop()\n}")).toBe(
			"(if ready (block (call start)) (block (call stop)))"
		);
	});

	test("else if chains", () => {
		expect(tree("if (n > 0) 1 else if (n < 0) -1 else 0")).toBe(
			"(if (> n 0) 1 (if (< n 0) (- 1) 0))"
		);
	});

	test("the branches of one chain may differ", () => {
		expect(tree("if (empty) refill() else {\n    take()\n}")).toBe(
			"(if empty (call refill) (block (call take)))"
		);
	});

	test("else may start a line", () => {
		expect(body("if (ready) {\n    start()\n}\nelse {\n    stop()\n}")).toBe(
			"(if ready (block (call start)) (block (call stop)))"
		);
	});

	test("a single-expression branch extends as far as it can", () => {
		expect(tree("if (a) b else c + 1")).toBe("(if a b (+ c 1))");
	});

	test("a branch that assigns is a block", () => {
		expect(body("if (found) { total = total + 1 }")).toBe(
			"(if found (block (= total (+ total 1))))"
		);
	});

	test("the head ends at its parenthesis", () => {
		expect(tree("if (a) (b)")).toBe("(if a b)");
	});

	test("as a value", () => {
		expect(body(`let label = if (score >= 60) "pass" else "fail"`)).toBe(
			`(let label (if (>= score 60) "pass" "fail"))`
		);
	});

	test("a pattern condition", () => {
		expect(tree("if (some(name) = lookup(id)) greet(name)")).toBe(
			"(if (is some(name) (call lookup id)) (call greet name))"
		);
		expect(tree("if (ok({x, y}) = read()) x else 0")).toBe(
			"(if (is ok({x y}) (call read)) x 0)"
		);
	});

	test("a comparison is not a pattern condition", () => {
		expect(tree("if (a == b) c")).toBe("(if (== a b) c)");
	});
});

describe("loops", () => {
	test("while", () => {
		expect(tree("while (running) step()")).toBe("(while running (call step))");
		expect(tree("while (i < 10) {\n    i = i + 1\n}")).toBe(
			"(while (< i 10) (block (= i (+ i 1))))"
		);
	});

	test("while with a pattern condition", () => {
		expect(tree("while (some(item) = queue.pop()) handle(item)")).toBe(
			"(while (is some(item) (call (. queue pop))) (call handle item))"
		);
	});

	test("for over something", () => {
		expect(tree("for (name in names) greet(name)")).toBe(
			"(for (in name names) (call greet name))"
		);
		expect(tree("for (i in 0..10) {\n    total = total + i\n}")).toBe(
			"(for (in i (.. 0 10)) (block (= total (+ total i))))"
		);
	});

	test("for with a pattern", () => {
		expect(tree("for (ok(row) in rows) handle(row)")).toBe(
			"(for (in ok(row) rows) (call handle row))"
		);
		expect(tree("for ({key, value} in entries) show(key)")).toBe(
			"(for (in {key value} entries) (call show key))"
		);
		expect(tree("for (var item in items) item.reset()")).toBe(
			"(for (in var item items) (call (. item reset)))"
		);
	});

	test("for with no pattern repeats", () => {
		expect(tree("for (0..3) tick()")).toBe("(for (in (.. 0 3)) (call tick))");
	});

	test("a loop may have a label", () => {
		expect(tree("outer: for (row in grid) scan(row)")).toBe(
			"(for:outer (in row grid) (call scan row))"
		);
		expect(tree("retry: while (true) attempt()")).toBe(
			"(while:retry true (call attempt))"
		);
	});
});

describe("leaving", () => {
	test("return with and without a value", () => {
		expect(body("return")).toBe("(return)");
		expect(body("return total + 1")).toBe("(return (+ total 1))");
	});

	test("the value of a return is on its line", () => {
		expect(body("return\ntotal")).toBe("(return) total");
	});

	test("break and continue", () => {
		expect(tree("while (true) break")).toBe("(while true (break))");
		expect(tree("while (true) continue")).toBe("(while true (continue))");
	});

	test("break with a value", () => {
		expect(tree("for (x in row) if (x < 0) break x")).toBe(
			"(for (in x row) (if (< x 0) (break x)))"
		);
	});

	test("a name after break is the label when a loop has that label", () => {
		expect(tree("outer: for (row in grid) for (x in row) break outer")).toBe(
			"(for:outer (in row grid) (for (in x row) (break :outer)))"
		);
		expect(tree("outer: for (row in grid) for (x in row) break outer x")).toBe(
			"(for:outer (in row grid) (for (in x row) (break :outer x)))"
		);
		expect(tree("outer: for (row in grid) for (x in row) continue outer")).toBe(
			"(for:outer (in row grid) (for (in x row) (continue :outer)))"
		);
	});

	test("a label does not reach into a function", () => {
		expect(tree("outer: for (row in grid) each() (outer) { break outer }")).toBe(
			"(for:outer (in row grid) (call each (fn (outer) (break outer))))"
		);
	});

	test("an early exit as a fallback", () => {
		expect(body("let value = parse(line) catch continue")).toBe(
			"(let value (catch (call parse line) (continue)))"
		);
		expect(body("let value = parse(line) catch {\n    return none\n}")).toBe(
			"(let value (catch (call parse line) (block (return none))))"
		);
	});
});

describe("match", () => {
	test("arms of values", () => {
		expect(
			tree(`match (n) {\n    0 => "none",\n    1 => "one",\n    else => "many"\n}`)
		).toBe(`(match n (0 => "none") (1 => "one") (else => "many"))`);
	});

	test("a comma may follow the last arm", () => {
		expect(tree("match (n) { 0 => a, else => b, }")).toBe(
			"(match n (0 => a) (else => b))"
		);
	});

	test("ranges and alternatives", () => {
		expect(
			tree("match (score) { 90..=100 => a, 0..60 or 61 => b, ..0 => c, else => d }")
		).toBe(
			"(match score ((..= 90 100) => a) ((or (.. 0 60) 61) => b) ((.. _ 0) => c) (else => d))"
		);
	});

	test("tags with and without something inside", () => {
		expect(
			tree(
				"match (shape) { circle(radius) => radius, shapes.square(side) => side, empty => 0 }"
			)
		).toBe(
			"(match shape (circle(radius) => radius) (shapes.square(side) => side) (empty => 0))"
		);
	});

	test("nested patterns", () => {
		expect(
			tree("match (result) { ok(some({x, y})) => x, ok(none) => 0, err(_) => -1 }")
		).toBe("(match result (ok(some({x y})) => x) (ok(none) => 0) (err(_) => (- 1)))");
	});

	test("a guard", () => {
		expect(tree("match (n) { x if x > 0 => x, else => 0 }")).toBe(
			"(match n (x if (> x 0) => x) (else => 0))"
		);
	});

	test("as names the whole of what matched", () => {
		expect(
			tree("match (shape) { circle(radius) as whole => whole, else => shape }")
		).toBe("(match shape ((as circle(radius) whole) => whole) (else => shape))");
	});

	test("literals of each kind", () => {
		expect(
			tree(
				`match (value) { "yes" => 1, 'y' => 2, true => 3, -1 => 4, 1.5 => 5, else => 0 }`
			)
		).toBe(
			`(match value ("yes" => 1) ('y' => 2) (true => 3) ((- 1) => 4) (1.5 => 5) (else => 0))`
		);
	});

	test("an arm may be a block", () => {
		expect(
			tree("match (n) {\n    0 => {\n        log()\n        a\n    },\n    else => b\n}")
		).toBe("(match n (0 => (block (call log) a)) (else => b))");
	});

	test("braces with a comma at their top level are a literal", () => {
		expect(tree("match (n) { 0 => {x, y}, 1 => {x,}, else => {x} }")).toBe(
			"(match n (0 => (literal x y)) (1 => (literal x)) (else => (block x)))"
		);
		expect(tree("match (n) { 0 => {f(a, b)}, else => {} }")).toBe(
			"(match n (0 => (block (call f a b))) (else => (block)))"
		);
	});

	test("an arm that assigns is a block", () => {
		expect(
			tree("match (key) {\n    up => { y = y - 1 },\n    else => { x = 0 }\n}")
		).toBe("(match key (up => (block (= y (- y 1)))) (else => (block (= x 0))))");
	});

	test("patterns in parentheses", () => {
		expect(tree("match (n) { (1 or 2) as small => small, else => 0 }")).toBe(
			"(match n ((as (or 1 2) small) => small) (else => 0))"
		);
	});

	test("a missing arrow", () => {
		expect(
			parseExpression("match (n) { 0 a }").errors.map((error) => error.message)
		).toEqual(["expected =>"]);
	});
});

describe("patterns in declarations", () => {
	test("renaming a field", () => {
		expect(body("let {x as left} = position")).toBe("(let {(as x left)} position)");
	});

	test("nested", () => {
		expect(body("let {origin as {x, y}} = segment")).toBe(
			"(let {(as origin {x y})} segment)"
		);
	});

	test("ignoring an item", () => {
		expect(body("let {first, _} = pair")).toBe("(let {first _} pair)");
	});

	test("mutable names", () => {
		expect(body("let {var x, y} = point")).toBe("(let {var x y} point)");
		expect(body("let var {x, y} = point")).toBe("(let var {x y} point)");
	});
});

describe("files", () => {
	test("a file is declarations", () => {
		expect(file(`const limit = 64\n\nconst double = (n) {\n    n * 2\n}`)).toBe(
			"(const limit 64)\n(const double (fn (n) (* n 2)))"
		);
	});

	test("private and override stand in for const", () => {
		expect(file("private cache_size = 256")).toBe("(private cache_size 256)");
		expect(file("override show (self) = () { 1 }")).toBe(
			"(override show[self] (fn () 1))"
		);
	});

	test("an import taken apart", () => {
		expect(file(`const {clamp, lerp} = @import("math.ruka")`)).toBe(
			`(const {clamp lerp} (call @import "math.ruka"))`
		);
	});

	test("a method names its receiver", () => {
		expect(file("const length (self) = () { 1 }")).toBe("(const length[self] (fn () 1))");
		expect(file("const push (var self) = (item) { 1 }")).toBe(
			"(const push[var self] (fn (item) 1))"
		);
		expect(file("const close (move self) = () { 1 }")).toBe(
			"(const close[move self] (fn () 1))"
		);
	});

	test("an associated function names its type", () => {
		expect(file("const origin (point) = () { 1 }")).toBe(
			"(const origin[point] (fn () 1))"
		);
		expect(file("const zero (shapes.point) = 0")).toBe("(const zero[shapes.point] 0)");
	});

	test("a test is a description and a block", () => {
		expect(file(`test "adds" {\n    let sum = add(1, 2)\n\n    expect(sum)?\n}`)).toBe(
			`(test "adds" (let sum (call add 1 2)) (? (call expect sum)))`
		);
	});

	test("comments and doc comments are skipped", () => {
		expect(
			file("/*!\n * A file.\n */\n\n/** A limit. */\nconst limit = 64 // note")
		).toBe("(const limit 64)");
	});

	test("an empty file", () => {
		expect(file("")).toBe("");
	});

	test("a variable of a file is var or private var, and one name", () => {
		expect(file("var hits = 0")).toBe("(var hits 0)");
		expect(file("private var names: [..]string = {}")).toBe(
			"(var names: [..]string (literal))"
		);
		expect(fileErrors("var {a, b} = pair")).toEqual(["expected a name"]);
	});

	test("only declarations and tests may be at the top of a file", () => {
		expect(fileErrors("let x = 1")).toEqual(["expected a declaration or a test"]);
		expect(fileErrors("run()")).toEqual(["expected a declaration or a test"]);
	});
});

describe("carrying on after a mistake", () => {
	test("each wrong declaration in a file is reported once", () => {
		const source = [
			"const first = 1 +",
			"const = 2",
			"const third = (a) { a }",
			"oops",
			"const fifth = f(1 2)",
			"const sixth = 6"
		].join("\n");

		expect(fileErrors(source)).toEqual([
			"expected an expression",
			"expected a name or a pattern",
			"expected a declaration or a test",
			"expected )"
		]);
	});

	test("a mistake inside a declaration does not hide the lines after it", () => {
		const source = "const check = () {\n    a < b < c\n}\n\nstart()\n\nconst last = 1";

		expect(fileErrors(source)).toEqual([
			"comparisons do not chain",
			"expected a declaration or a test"
		]);
	});

	test("the declarations around a mistake are still parsed", () => {
		const result = parseFile("const first = 1\nconst = 2\nconst third = 3");

		expect(print(result.node)).toBe("(const first 1)\n<error>\n(const third 3)");
	});

	test("each wrong statement in a block is reported once", () => {
		expect(bodyErrors("let a = )\nlet b = 2\nb = = 3\nlet c = 4 5")).toEqual([
			"expected an expression",
			"expected an expression",
			"expected a new line before this"
		]);
	});

	test("an error after a mistake on the same line is not reported", () => {
		expect(bodyErrors("let a = ) junk more")).toEqual(["expected an expression"]);
	});

	test("an unclosed block is reported at the end of the file", () => {
		expect(fileErrors("const run = () {\n    start()")).toEqual(["expected }"]);
	});
});

describe("outside the bootstrap subset", () => {
	test("const if and const for", () => {
		expect(bodyErrors("const if (flag) a else b")).toEqual([
			"const if is not part of the bootstrap subset"
		]);
		expect(bodyErrors("const for (field in fields) show(field)")).toEqual([
			"const for is not part of the bootstrap subset"
		]);
	});
});

describe("never getting stuck", () => {
	test("every cut-off piece of every reference example is parsed to its end", () => {
		const reference = readFileSync(
			new URL("../../docs/reference.md", import.meta.url),
			"utf8"
		);
		const examples = [...reference.matchAll(/```ruka\n(.*?)```/gs)].map(
			(match) => match[1]!
		);

		// The parser throws when it stops moving forward, so getting through every
		// piece without a throw is the whole test.
		for (const example of examples) {
			for (let length = 0; length <= example.length; length += 3) {
				const piece = example.slice(0, length);

				parseFile(piece);
				parseExpression(`() {\n${piece}`);
			}
		}

		expect(examples.length).toBeGreaterThan(70);
	});

	test("a file of things that are not declarations is parsed to its end", () => {
		expect(fileErrors("start()\nstop()\n}\n)\n= 1")).toEqual([
			"expected a declaration or a test"
		]);
	});
});
