/**
 * Tests of variants and patterns in the interpreter: tags and how they find their type,
 * `match`, destructuring, pattern conditions, and equality of whole values.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { describe, expect, test } from "bun:test";
import { evaluateBody } from "./interpret.ts";
import { describe as describeValue, show } from "./values.ts";

const shape =
	"const shape = variant {\n    circle: f64,\n    rect: record {w: f64, h: f64},\n    empty\n}\n";
const point = "const point = record {x: float, y: float}\n";

/** The value of a block of statements, as text. */
function result(source: string): string {
	return show(evaluateBody(source));
}

/** The type of the value of a block of statements, as a message names it. */
function kind(source: string): string {
	return describeValue(evaluateBody(source));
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

describe("variants", () => {
	test("a tag takes its type from the place it goes to", () => {
		expect(result(`${shape}let s: shape = circle(2.0)\ns`)).toBe("circle(2.0)");
		expect(kind(`${shape}let s: shape = circle(2.0)\ns`)).toBe("a shape");
		expect(result(`${shape}let s: shape = empty\ns`)).toBe("empty");
		expect(result(`${shape}let s: shape = rect({w = 2.0, h = 3.0})\ns`)).toBe(
			"rect({w = 2.0, h = 3.0})"
		);
	});

	test("the type may be named in front of the tag", () => {
		expect(result(`${shape}shape.circle(2.0)`)).toBe("circle(2.0)");
		expect(result(`${shape}let s = shape.empty\ns`)).toBe("empty");
		expect(kind(`${shape}shape.rect({w = 1.0, h = 1.0})`)).toBe("a shape");
	});

	test("what a tag holds takes the type the tag gives it", () => {
		expect(result(`${shape}let s: shape = circle(2)\ns`)).toBe("circle(2.0)");
		expect(result(`${shape}shape.rect({w = 1, h = 2})`)).toBe("rect({w = 1.0, h = 2.0})");
	});

	test("a parameter, a return type, a field and an item all give the type", () => {
		expect(result(`${shape}let same = (s: shape) { s }\nsame(circle(1.0))`)).toBe(
			"circle(1.0)"
		);
		expect(result(`${shape}let make = (): shape { empty }\nmake()`)).toBe("empty");
		expect(
			result(
				`${shape}const drawing = record {outline: shape}\ndrawing {outline = circle(1.0)}`
			)
		).toBe("drawing {outline = circle(1.0)}");
		expect(result(`${shape}let shapes: [..]shape = {empty, circle(1.0)}\nshapes`)).toBe(
			"{empty, circle(1.0)}"
		);
		expect(result(`${shape}var shapes: [..]shape = {}\nshapes.push(empty)\nshapes`)).toBe(
			"{empty}"
		);
		expect(result(`${shape}let maybe: ?shape = some(empty)\nmaybe`)).toBe("some(empty)");
	});

	test("a tag the type does not have", () => {
		expect(failure(`${shape}let s: shape = square(1.0)`)).toBe(
			"shape has no tag named square"
		);
		expect(failure(`${shape}shape.square`)).toBe("shape has no tag named square");
	});

	test("a tag must be given what it holds, and nothing if it holds nothing", () => {
		expect(failure(`${shape}let s: shape = circle`)).toBe(
			"the tag circle of shape holds a value"
		);
		expect(failure(`${shape}let s: shape = empty(1)`)).toBe(
			"the tag empty of shape holds no value"
		);
	});

	test("a tag with no type to go to is only an unknown name", () => {
		expect(failure(`${shape}let s = circle(2.0)`)).toBe("there is no circle here");
		expect(failure(`${shape}let s = empty`)).toBe("there is no empty here");
		expect(failure(`${shape}empty + 1`)).toBe("there is no empty here");
		expect(failure(`${shape}let make = () { empty }\nmake()`)).toBe(
			"there is no empty here"
		);
		expect(failure(`${shape}@println(empty)`)).toBe("there is no empty here");
		expect(failure(`${shape}if (empty) 1`)).toBe("there is no empty here");
		expect(failure(`${shape}let n: int = empty`)).toBe("there is no empty here");
	});

	test("a variant of one type is not a variant of another", () => {
		expect(
			failure(
				`${shape}const other = variant {empty}\nlet o: other = empty\nlet s: shape = o`
			)
		).toBe("an other cannot be used as a shape");
	});
});

describe("tag values", () => {
	const opcode =
		"const opcode = variant(u8) {\n    load = 0x01,\n    store = 0x02,\n    halt = 0xFF\n}\n";

	test("a tag casts to its number", () => {
		expect(result(`${opcode}let byte: u8 = @cast(opcode.halt)\nbyte`)).toBe("255");
		expect(kind(`${opcode}@cast(u8, opcode.load)`)).toBe("a u8");
	});

	test("a number casts to its tag", () => {
		expect(result(`${opcode}@cast(opcode, 2)`)).toBe("store");
		expect(result(`${opcode}let byte: u8 = 1\nlet op: opcode = @cast(byte)\nop`)).toBe(
			"load"
		);
	});

	test("a number that is no tag's stops the program", () => {
		expect(failure(`${opcode}@cast(opcode, 3)`)).toBe("3 is not a value of opcode");
	});

	test("a variant without numbers does not cast", () => {
		expect(failure(`${shape}@cast(u8, shape.empty)`)).toBe(
			"a shape cannot be cast to a u8"
		);
	});
});

describe("equality", () => {
	test("variants are equal when their tags and what they hold are", () => {
		expect(result(`${shape}let s: shape = empty\ns == empty`)).toBe("true");
		expect(result(`${shape}let s: shape = circle(1.0)\ns == circle(1.0)`)).toBe("true");
		expect(result(`${shape}let s: shape = circle(1.0)\ns != circle(2.0)`)).toBe("true");
		expect(result(`${shape}let s: shape = circle(1.0)\ns == empty`)).toBe("false");
		expect(result(`${shape}let a: shape = empty\nlet b: shape = empty\na == b`)).toBe(
			"true"
		);
	});

	test("records compare field by field, and arrays item by item", () => {
		expect(result(`${point}point {x = 1.0, y = 2.0} == point {x = 1.0, y = 2.0}`)).toBe(
			"true"
		);
		expect(result(`${point}point {x = 1.0, y = 2.0} != point {x = 1.0, y = 3.0}`)).toBe(
			"true"
		);
		expect(result("let a = {1, 2, 3}\nlet b = {1, 2, 3}\na == b")).toBe("true");
		expect(result("let a = {1, 2, 3}\nlet b = {1, 2}\na == b")).toBe("false");
	});

	test("options compare", () => {
		expect(result("var xs = {1}\nxs.pop() == some(1)")).toBe("true");
		expect(result("var xs = {1}\nxs.pop() == none")).toBe("false");
		expect(result("var xs: [..]int = {}\nxs.pop() == none")).toBe("true");
	});

	test("a ref is equal only to itself", () => {
		expect(result("let a = ref(1)\nlet b = a\na == b")).toBe("true");
		expect(result("let a = ref(1)\nlet b = ref(1)\na == b")).toBe("false");
	});

	test("values of different kinds do not compare", () => {
		expect(failure(`${point}point {x = 1.0, y = 2.0} == 1`)).toBe(
			"== cannot be used on a point and an int"
		);
	});
});

describe("match", () => {
	const label =
		"let label = (c: rune): string {\n    match (c) {\n" +
		`        'a' or 'e' or 'i' or 'o' or 'u' => "vowel",\n` +
		`        'a'..='z' => "consonant",\n` +
		`        n if n == ' ' or n == '\\t' => "space",\n` +
		`        else => "other"\n    }\n}\n`;

	test("the reference's example of literals, ranges, guards and else", () => {
		expect(result(`${label}label('e')`)).toBe("vowel");
		expect(result(`${label}label('x')`)).toBe("consonant");
		expect(result(`${label}label(' ')`)).toBe("space");
		expect(result(`${label}label('!')`)).toBe("other");
	});

	test("ranges may be open at either end", () => {
		const size =
			"let size = (n: int): string {\n    match (n) {\n" +
			`        0 => "zero",\n        ..0 => "negative",\n        1..10 => "small",\n        100.. => "huge",\n        else => "big"\n    }\n}\n`;

		expect(result(`${size}size(0)`)).toBe("zero");
		expect(result(`${size}size(-5)`)).toBe("negative");
		expect(result(`${size}size(9)`)).toBe("small");
		expect(result(`${size}size(10)`)).toBe("big");
		expect(result(`${size}size(100)`)).toBe("huge");
	});

	test("on strings and bools", () => {
		expect(
			result(`match ("yes") {\n    "yes" => 1,\n    "no" => 0,\n    else => -1\n}`)
		).toBe("1");
		expect(result("match (1 > 2) {\n    true => 1,\n    false => 0\n}")).toBe("0");
	});

	test("the reference's example of variants", () => {
		const area =
			`${shape}let area = (s: shape): f64 {\n    match (s) {\n` +
			"        circle(r) => 3.0 * r * r,\n        rect({w, h}) => w * h,\n        empty => 0.0\n    }\n}\n";

		expect(result(`${area}area(circle(2.0))`)).toBe("12.0");
		expect(result(`${area}area(rect({w = 2.0, h = 3.0}))`)).toBe("6.0");
		expect(result(`${area}area(empty)`)).toBe("0.0");
	});

	test("a tag with no pattern for what it holds fits whatever it holds", () => {
		expect(
			result(
				`${shape}let s: shape = circle(2.0)\nmatch (s) {\n    circle => "round",\n    else => "not"\n}`
			)
		).toBe("round");
		expect(
			result(
				`${shape}let s: shape = empty\nmatch (s) {\n    shape.circle(r) => "round",\n    shape.empty => "nothing",\n    else => "not"\n}`
			)
		).toBe("nothing");
	});

	test("a name that is not a tag fits anything and holds it", () => {
		expect(result("match (5) {\n    0 => 0,\n    n => n * 2\n}")).toBe("10");
		expect(result("match (5) {\n    0 => 0,\n    _ => 1\n}")).toBe("1");
	});

	test("an arm may be a block or an assignment", () => {
		expect(
			result(
				"var total = 0\nmatch (3) {\n    3 => {\n        let double = 6\n\n        total = double\n    },\n    else => { total = 1 }\n}\ntotal"
			)
		).toBe("6");
		expect(
			result(
				"var total = 0\nmatch (4) {\n    3 => { total = 3 },\n    else => { total = 1 }\n}\ntotal"
			)
		).toBe("1");
	});

	test("as keeps the whole value as well as its parts", () => {
		expect(
			result(
				'var xs = {7}\nmatch (xs.pop()) {\n    some(n) as whole => "{n} {whole}",\n    none => "empty"\n}'
			)
		).toBe("7 some(7)");
	});

	test("options", () => {
		expect(
			result("var xs = {7}\nmatch (xs.pop()) {\n    some(n) => n,\n    none => 0\n}")
		).toBe("7");
		expect(
			result(
				"var xs: [..]int = {}\nmatch (xs.pop()) {\n    some(n) => n,\n    none => 0\n}"
			)
		).toBe("0");
	});

	test("names from one arm do not reach another", () => {
		expect(
			failure("match (5) {\n    0 => 0,\n    n if n > 9 => n,\n    else => n\n}")
		).toBe("there is no n here");
	});

	test("a value no arm fits stops the program", () => {
		expect(failure("match (5) {\n    0 => 0,\n    1 => 1\n}")).toBe(
			"no arm of this match fits 5"
		);
	});

	test("a tag pattern needs a value with tags", () => {
		expect(failure("match (5) {\n    some(n) => n,\n    else => 0\n}")).toBe(
			"an int has no tags to match"
		);
		expect(
			failure(
				`${shape}let s: shape = empty\nmatch (s) {\n    square(n) => 1,\n    else => 0\n}`
			)
		).toBe("shape has no tag named square");
	});

	test("a match gives a tag that finds its type afterwards", () => {
		expect(
			result(
				`${shape}let pick = (round: bool): shape {\n    match (round) {\n        true => circle(1.0),\n        false => empty\n    }\n}\npick(true)`
			)
		).toBe("circle(1.0)");
	});
});

describe("destructuring", () => {
	const p = `${point}let p = point {x = 1.0, y = 2.0}\n`;

	test("a record's fields by name", () => {
		expect(result(`${p}let {x, y} = p\n"{x} {y}"`)).toBe("1.0 2.0");
		expect(result(`${p}let {y} = p\ny`)).toBe("2.0");
	});

	test("a field may be given another name", () => {
		expect(result(`${p}let {y as py} = p\npy`)).toBe("2.0");
		expect(failure(`${p}let {y as py} = p\ny`)).toBe("there is no y here");
	});

	test("patterns nest", () => {
		const segment = `${point}const segment = record {origin: point, end: point}\nlet s = segment {origin = {x = 1, y = 2}, end = {x = 3, y = 4}}\n`;

		expect(result(`${segment}let {origin as {x, y}} = s\n"{x} {y}"`)).toBe("1.0 2.0");
	});

	test("a field the record does not have", () => {
		expect(failure(`${p}let {z} = p`)).toBe("a point has no field named z");
	});

	test("a fixed array's items in order", () => {
		expect(result('let rgb: [3]u8 = {255, 128, 0}\nlet {r, g} = rgb\n"{r} {g}"')).toBe(
			"255 128"
		);
		expect(failure("let pair: [2]u8 = {1, 2}\nlet {a, b, c} = pair")).toBe(
			"this pattern has 3 names, and the array has 2 items"
		);
	});

	test("a dynamic array's items as options", () => {
		expect(result('let xs = {1}\nlet {first, second} = xs\n"{first} {second}"')).toBe(
			"some(1) none"
		);
	});

	test("what a function gives back", () => {
		const divide =
			"let divide = (a: int, b: int): record {quotient: int, remainder: int} {\n" +
			"    let quotient = a / b\n    let remainder = a % b\n\n    {quotient, remainder}\n}\n";

		expect(
			result(
				`${divide}let {quotient, remainder} = divide(7, 2)\n"{quotient} {remainder}"`
			)
		).toBe("3 1");
	});

	test("an annotation goes on the whole declaration", () => {
		expect(result(`${point}let {x, y}: point = {x = 1, y = 2}\nx`)).toBe("1.0");
	});

	test("var makes the names changeable, all of them or one", () => {
		expect(result(`${p}var {x, y} = p\nx = 9.0\nx + y`)).toBe("11.0");
		expect(result(`${p}let {var x, y} = p\nx = 9.0\nx + y`)).toBe("11.0");
		expect(failure(`${p}let {var x, y} = p\ny = 9.0`)).toBe(
			"y cannot be assigned to, because it was not declared with var"
		);
	});

	test("the names hold copies", () => {
		const segment = `${point}const segment = record {origin: point, end: point}\nvar s = segment {origin = {x = 1, y = 2}, end = {x = 3, y = 4}}\n`;

		expect(result(`${segment}var {origin} = s\norigin.x = 9.0\ns.origin.x`)).toBe("1.0");
	});

	test("a wildcard throws a value away", () => {
		expect(result("let _ = 5\n1")).toBe("1");
	});
});

describe("pattern conditions", () => {
	test("if runs its branch when the pattern fits, with its names", () => {
		expect(result(`var xs = {7}\nif (some(n) = xs.pop()) "got {n}" else "nothing"`)).toBe(
			"got 7"
		);
		expect(
			result(`var xs: [..]int = {}\nif (some(n) = xs.pop()) "got {n}" else "nothing"`)
		).toBe("nothing");
	});

	test("the names do not reach the else branch or past the if", () => {
		expect(failure("var xs: [..]int = {}\nif (some(n) = xs.pop()) n else n")).toBe(
			"there is no n here"
		);
		expect(failure("var xs = {7}\nif (some(n) = xs.pop()) {\n    n\n}\nn")).toBe(
			"there is no n here"
		);
	});

	test("while goes on until the pattern stops fitting", () => {
		expect(
			result(
				"var stack = {1, 2, 3}\nvar total = 0\nwhile (some(n) = stack.pop()) { total = total + n }\ntotal"
			)
		).toBe("6");
	});

	test("for skips the items the pattern does not fit", () => {
		expect(
			result(
				"let found: [..]?int = {some(1), none, some(3)}\nvar total = 0\nfor (some(n) in found) { total = total + n }\ntotal"
			)
		).toBe("4");
	});

	test("for takes items apart", () => {
		expect(
			result(
				`${point}let points = [..]point {{x = 1, y = 2}, {x = 3, y = 4}}\nvar total = 0.0\nfor ({x, y} in points) { total = total + x * y }\ntotal`
			)
		).toBe("14.0");
	});

	test("a variant in a condition", () => {
		expect(
			result(`${shape}let s: shape = circle(2.0)\nif (circle(r) = s) r else 0.0`)
		).toBe("2.0");
	});
});

describe("a tree of expressions", () => {
	const tree =
		"const expression = variant {\n    number: int,\n" +
		"    add: record {left: expression, right: expression},\n" +
		"    multiply: record {left: expression, right: expression},\n    negate: expression\n}\n\n" +
		"const evaluate = (e: expression): int {\n    match (e) {\n        number(n) => n,\n" +
		"        add({left, right}) => evaluate(left) + evaluate(right),\n" +
		"        multiply({left, right}) => evaluate(left) * evaluate(right),\n" +
		"        negate(inner) => -evaluate(inner)\n    }\n}\n\n" +
		'const write = (e: expression): string {\n    match (e) {\n        number(n) => "{n}",\n' +
		'        add({left, right}) => "({write(left)} + {write(right)})",\n' +
		'        multiply({left, right}) => "({write(left)} * {write(right)})",\n' +
		'        negate(inner) => "-{write(inner)}"\n    }\n}\n\n' +
		"let sum: expression = add({\n    left = number(1),\n" +
		"    right = multiply({left = number(2), right = negate(number(3))})\n})\n";

	test("can be built, printed and evaluated", () => {
		expect(result(`${tree}sum`)).toBe(
			"add({left = number(1), right = multiply({left = number(2), right = negate(number(3))})})"
		);
		expect(result(`${tree}write(sum)`)).toBe("(1 + (2 * -3))");
		expect(result(`${tree}evaluate(sum)`)).toBe("-5");
	});
});
