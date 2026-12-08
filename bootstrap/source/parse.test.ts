/**
 * Tests of the parser's expressions: each rule of the grammar in the bootstrap subset,
 * the rule about brackets at the start of a line, and the errors.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { describe, expect, test } from "bun:test";
import { parseExpression } from "./parse.ts";
import { print } from "./print.ts";

/** The printed tree of an expression that must parse without an error. */
function tree(source: string): string {
	const result = parseExpression(source);

	expect(result.errors).toEqual([]);

	return print(result.node);
}

/** The message of each error found in `source`. */
function errors(source: string): string[] {
	return parseExpression(source).errors.map((error) => error.message);
}

describe("literals and names", () => {
	test("numbers keep their text", () => {
		expect(tree("42")).toBe("42");
		expect(tree("1_000")).toBe("1_000");
		expect(tree("0xFF")).toBe("0xFF");
		expect(tree("1.5e3")).toBe("1.5e3");
	});

	test("booleans and runes", () => {
		expect(tree("true")).toBe("true");
		expect(tree("false")).toBe("false");
		expect(tree("'a'")).toBe("'a'");
		expect(tree(String.raw`'\n'`)).toBe("'\n'");
	});

	test("names", () => {
		expect(tree("total")).toBe("total");
		expect(tree("self")).toBe("self");
		expect(tree("@println")).toBe("@println");
	});

	test("a plain string is its text, with escapes worked out", () => {
		expect(tree(`"hello"`)).toBe(`"hello"`);
		expect(tree(`""`)).toBe(`""`);
		expect(tree(String.raw`"a\tb\u{41}\{\}"`)).toBe(JSON.stringify("a\tbA{}"));
	});

	test("a string with code in it is its parts in turn", () => {
		expect(tree(`"total: {count + 1}!"`)).toBe(`(string "total: " (+ count 1) "!")`);
		expect(tree(`"{a}{b}"`)).toBe("(string a b)");
	});

	test("a multiline string joins its lines", () => {
		expect(tree(`|"\n    | one\n    |   two\n    |"`)).toBe(JSON.stringify("one\n  two"));
	});
});

describe("operators", () => {
	test("multiplication binds tighter than addition", () => {
		expect(tree("1 + 2 * 3")).toBe("(+ 1 (* 2 3))");
		expect(tree("1 * 2 + 3")).toBe("(+ (* 1 2) 3)");
	});

	test("operators of one level group from the left", () => {
		expect(tree("1 - 2 - 3")).toBe("(- (- 1 2) 3)");
		expect(tree("8 / 4 % 3")).toBe("(% (/ 8 4) 3)");
	});

	test("powers group from the right", () => {
		expect(tree("2 ** 3 ** 2")).toBe("(** 2 (** 3 2))");
	});

	test("wrapping operators sit with their plain ones", () => {
		expect(tree("a +% b *% c -% d")).toBe("(-% (+% a (*% b c)) d)");
	});

	test("the bit operators, loosest first", () => {
		expect(tree("a | b ^ c & d << 1")).toBe("(| a (^ b (& c (<< d 1))))");
		expect(tree("a >> 1 + 2")).toBe("(>> a (+ 1 2))");
	});

	test("comparisons are looser than arithmetic", () => {
		expect(tree("a + 1 < b * 2")).toBe("(< (+ a 1) (* b 2))");
		expect(tree("a <= b")).toBe("(<= a b)");
		expect(tree("a >= b")).toBe("(>= a b)");
	});

	test("equality is looser than comparison", () => {
		expect(tree("a < b == c > d")).toBe("(== (< a b) (> c d))");
		expect(tree("a != b")).toBe("(!= a b)");
	});

	test("and binds tighter than or", () => {
		expect(tree("a or b and c")).toBe("(or a (and b c))");
		expect(tree("a == b and c != d")).toBe("(and (== a b) (!= c d))");
	});

	test("the pipe is loosest of all", () => {
		expect(tree("a |> f(b) |> g()")).toBe("(|> (|> a (call f b)) (call g))");
		expect(tree("a or b |> f()")).toBe("(|> (or a b) (call f))");
	});

	test("prefix operators bind tighter than any binary one", () => {
		expect(tree("-a * b")).toBe("(* (- a) b)");
		expect(tree("-a ** 2")).toBe("(** (- a) 2)");
		expect(tree("not a and b")).toBe("(and (not a) b)");
		expect(tree("not not a")).toBe("(not (not a))");
		expect(tree("a - -b")).toBe("(- a (- b))");
	});

	test("postfix operators bind tighter than prefix ones", () => {
		expect(tree("-a.b")).toBe("(- (. a b))");
		expect(tree("not f()")).toBe("(not (call f))");
	});

	test("parentheses group", () => {
		expect(tree("(1 + 2) * 3")).toBe("(* (+ 1 2) 3)");
		expect(tree("((a))")).toBe("a");
	});

	test("comparisons do not chain", () => {
		expect(errors("a == b == c")).toEqual(["comparisons do not chain"]);
		expect(errors("a < b <= c")).toEqual(["comparisons do not chain"]);
	});

	test("a binary operator at the start of a line continues the line above", () => {
		expect(tree("a\n    + b\n    * c")).toBe("(+ a (* b c))");
		expect(tree("a\n    and b")).toBe("(and a b)");
	});
});

describe("ranges", () => {
	test("a range has two ends", () => {
		expect(tree("0..10")).toBe("(.. 0 10)");
		expect(tree("0..=10")).toBe("(..= 0 10)");
	});

	test("a range is looser than arithmetic and tighter than comparison", () => {
		expect(tree("0..n + 1")).toBe("(.. 0 (+ n 1))");
		expect(tree("a..b == c..d")).toBe("(== (.. a b) (.. c d))");
	});

	test("either end may be left out", () => {
		expect(tree("xs[2..]")).toBe("(index xs (.. 2 _))");
		expect(tree("xs[..3]")).toBe("(index xs (.. _ 3))");
		expect(tree("xs[..]")).toBe("(index xs (.. _ _))");
	});

	test("ranges do not chain", () => {
		expect(errors("a..b..c")).toEqual(["ranges do not chain"]);
	});
});

describe("calls, fields and indexes", () => {
	test("a call with and without arguments", () => {
		expect(tree("f()")).toBe("(call f)");
		expect(tree("f(1, 2)")).toBe("(call f 1 2)");
		expect(tree("@println(total)")).toBe("(call @println total)");
	});

	test("arguments may be spread over lines, with a comma after the last", () => {
		expect(tree("f(\n    1,\n    2,\n)")).toBe("(call f 1 2)");
	});

	test("an argument given by name is reported, and its value is still read", () => {
		expect(errors(`greet(greeting = "hi", name)`)).toEqual([
			"an argument is passed by its place, not by a name"
		]);
	});

	test("an argument may be marked var or move", () => {
		expect(tree("bump(var counter)")).toBe("(call bump (var counter))");
		expect(tree("close(move file)")).toBe("(call close (move file))");
	});

	test("fields chain from the left", () => {
		expect(tree("a.b.c")).toBe("(. (. a b) c)");
	});

	test("a method call is a call of a field", () => {
		expect(tree("items.push(1)")).toBe("(call (. items push) 1)");
		expect(tree("f(1)(2)")).toBe("(call (call f 1) 2)");
	});

	test("indexes and slices", () => {
		expect(tree("items[0]")).toBe("(index items 0)");
		expect(tree("grid[row][column + 1]")).toBe("(index (index grid row) (+ column 1))");
		expect(tree("items[1..3]")).toBe("(index items (.. 1 3))");
	});

	test("propagate and unwrap", () => {
		expect(tree("open(path)?.read()!")).toBe("(! (call (. (? (call open path)) read)))");
	});

	test("a field at the start of a line continues the line above", () => {
		expect(tree("items\n    .filter()\n    .first")).toBe(
			"(. (call (. items filter)) first)"
		);
	});
});

describe("data literals", () => {
	test("an empty literal", () => {
		expect(tree("{}")).toBe("(literal)");
	});

	test("values", () => {
		expect(tree("{1, 2, 3}")).toBe("(literal 1 2 3)");
		expect(tree("{\n    1,\n    2,\n}")).toBe("(literal 1 2)");
	});

	test("fields", () => {
		expect(tree("{x = 1, y = 2}")).toBe("(literal x=1 y=2)");
	});

	test("a bare name is kept as a value, to be read as a field later", () => {
		expect(tree("{x, y}")).toBe("(literal x y)");
		expect(tree("{x, y = 2}")).toBe("(literal x y=2)");
	});

	test("literals nest", () => {
		expect(tree("{{1, 2}, {3, 4}}")).toBe("(literal (literal 1 2) (literal 3 4))");
		expect(tree("{origin = {x = 0, y = 0}}")).toBe("(literal origin=(literal x=0 y=0))");
	});

	test("a type in front of a literal", () => {
		expect(tree("point {x = 1}")).toBe("(literal<point> x=1)");
		expect(tree("point{x = 1}")).toBe("(literal<point> x=1)");
		expect(tree("shapes.circle {radius = 2}")).toBe(
			"(literal<(. shapes circle)> radius=2)"
		);
		expect(tree("list(int) {}")).toBe("(literal<(call list int)>)");
	});

	test("an array type in front of a literal", () => {
		expect(tree("[..]u8 {1, 2}")).toBe("(literal<[..]u8> 1 2)");
		expect(tree("[..] {1}")).toBe("(literal<[..]> 1)");
		expect(tree("[3]int {1, 2, 3}")).toBe("(literal<[3]int> 1 2 3)");
		expect(tree("[] {1, 2}")).toBe("(literal<[]> 1 2)");
		expect(tree("[]int {1}")).toBe("(literal<[]int> 1)");
		expect(tree("[count + 1]u8 {}")).toBe("(literal<[(+ count 1)]u8>)");
	});

	test("array types nest", () => {
		expect(tree("[4][4]f32 {}")).toBe("(literal<[4][4]f32>)");
		expect(tree("[..][2]shapes.point {}")).toBe("(literal<[..][2]shapes.point>)");
	});

	test("a typed literal is a value like any other", () => {
		expect(tree("point {x = 1}.x + 1")).toBe("(+ (. (literal<point> x=1) x) 1)");
	});
});

describe("functions", () => {
	test("a function with no parameters", () => {
		expect(tree("() { 1 }")).toBe("(fn () 1)");
		expect(tree("() {}")).toBe("(fn ())");
	});

	test("parameters", () => {
		expect(tree("(x) { x * 2 }")).toBe("(fn (x) (* x 2))");
		expect(tree("(a, b) { a + b }")).toBe("(fn (a, b) (+ a b))");
	});

	test("parameters may have qualifiers", () => {
		expect(tree("(var buffer, name) { buffer }")).toBe("(fn (var buffer, name) buffer)");
		expect(tree("(local var scratch) { scratch }")).toBe(
			"(fn (local var scratch) scratch)"
		);
	});

	test("a body holds a statement to a line", () => {
		expect(tree("(a) {\n    f(a)\n    g(a)\n}")).toBe("(fn (a) (call f a) (call g a))");
	});

	test("two statements on one line are an error", () => {
		expect(errors("() { a b }")).toEqual(["expected a new line before this"]);
	});

	test("a function may take ownership of what it captures", () => {
		expect(tree("move () { file.close() }")).toBe("(fn () (call (. file close)))");
		expect(errors("move file")).toEqual(["expected a function after move"]);
	});

	test("a function may be an argument", () => {
		expect(tree("apply((x) { x }, 1)")).toBe("(call apply (fn (x) x) 1)");
	});

	test("a parenthesised name is not a function", () => {
		expect(tree("(x)")).toBe("x");
		expect(tree("(x) + 1")).toBe("(+ x 1)");
	});

	test("a function after a call is its trailing function", () => {
		expect(tree("timed() () { work() }")).toBe("(call timed (fn () (call work)))");
		expect(tree("items.map() (x) { x * 2 }")).toBe(
			"(call (. items map) (fn (x) (* x 2)))"
		);
		expect(tree("fold(0) (sum, x) { sum + x }")).toBe(
			"(call fold 0 (fn (sum, x) (+ sum x)))"
		);
	});

	test("a call may follow a trailing function", () => {
		expect(tree("items.map() (x) { x }.len()")).toBe(
			"(call (. (call (. items map) (fn (x) x)) len))"
		);
	});
});

describe("brackets at the start of a line", () => {
	test("a parenthesis starts a new statement, not a call", () => {
		expect(tree("() {\n    first\n    (second).third\n}")).toBe(
			"(fn () first (. second third))"
		);
	});

	test("a square bracket starts a new statement, not an index", () => {
		expect(tree("() {\n    first\n    [] {1}\n}")).toBe("(fn () first (literal<[]> 1))");
	});

	test("a brace starts a new statement, not a typed literal", () => {
		expect(tree("() {\n    point\n    {x}\n}")).toBe("(fn () point (literal x))");
	});

	test("a minus attached to what follows it starts a new statement, as a negation", () => {
		expect(tree("() {\n    let total = 9.0\n    -1 * total\n}")).toBe(
			"(fn () (let total 9.0) (* (- 1) total))"
		);
		expect(tree("() {\n    first\n    -second\n}")).toBe("(fn () first (- second))");
	});

	test("a minus with a space after it continues the line above, as a subtraction", () => {
		expect(tree("price\n    + shipping\n    - discount")).toBe(
			"(- (+ price shipping) discount)"
		);
		expect(tree("price\n- discount")).toBe("(- price discount)");
	});

	test("a minus that is not first on its line subtracts, however it is spaced", () => {
		expect(tree("a -1")).toBe("(- a 1)");
		expect(tree("a - 1")).toBe("(- a 1)");
		expect(tree("a-1")).toBe("(- a 1)");
		expect(tree("a -\n1")).toBe("(- a 1)");
	});

	test("a function on the next line is not a trailing function", () => {
		expect(tree("() {\n    run()\n    () { 1 }\n}")).toBe("(fn () (call run) (fn () 1))");
	});
});

describe("catch", () => {
	test("a fallback value", () => {
		expect(tree("x catch 0")).toBe("(catch x 0)");
	});

	test("a fallback extends as far as an expression can", () => {
		expect(tree("x catch 0 + 1")).toBe("(catch x (+ 0 1))");
	});

	test("a block", () => {
		expect(tree("x catch { 0 }")).toBe("(catch x (block 0))");
	});

	test("a binding for the error", () => {
		expect(tree("x catch (problem) { log(problem) }")).toBe(
			"(catch x as problem (block (call log problem)))"
		);
		expect(tree("x catch (problem) wrap(problem)")).toBe(
			"(catch x as problem (call wrap problem))"
		);
	});

	test("a parenthesised name with nothing after it is a fallback", () => {
		expect(tree("x catch (fallback)")).toBe("(catch x fallback)");
	});

	test("catch sits with or", () => {
		expect(tree("a or b catch c")).toBe("(catch (or a b) c)");
		expect(tree("a and b catch c")).toBe("(catch (and a b) c)");
	});
});

describe("errors", () => {
	test("a missing operand", () => {
		expect(errors("1 +")).toEqual(["expected an expression"]);
		expect(errors("* 2")).toEqual(["expected an expression"]);
	});

	test("a bracket that is not closed", () => {
		expect(errors("f(1")).toEqual(["expected )"]);
		expect(errors("(1")).toEqual(["expected )"]);
		expect(errors("{1")).toEqual(["expected }"]);
		expect(errors("items[1")).toEqual(["expected ]"]);
	});

	test("text after the expression", () => {
		expect(errors("1 2")).toEqual(["expected the end of the expression"]);
	});

	test("an error says where it is", () => {
		expect(parseExpression("f(1 2)").errors).toEqual([
			{ message: "expected )", start: 4, length: 1 }
		]);
	});

	test("what the scanner found is reported too", () => {
		expect(errors("1 + $")).toEqual([
			"unexpected character: $",
			"expected an expression"
		]);
	});

	test("async is outside the bootstrap subset", () => {
		expect(errors("async fetch()")).toEqual([
			"async is not part of the bootstrap subset"
		]);
		expect(errors("task.await")).toEqual(["await is not part of the bootstrap subset"]);
	});

	test("comprehensions are outside the bootstrap subset", () => {
		expect(errors("{x * x for (x in items)}")).toEqual([
			"comprehensions are not part of the bootstrap subset"
		]);
	});
});
