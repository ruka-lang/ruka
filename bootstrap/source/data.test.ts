/**
 * Tests of data in the interpreter: records, the three kinds of array, strings as
 * bytes, `ref`, `@fill`, `var` parameters, and which values copy and which share.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { describe, expect, test } from "bun:test";
import { evaluateBody } from "./interpret.ts";
import { describe as describeValue, show } from "./values.ts";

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

describe("records", () => {
	test("a literal with a prefix builds a record of that type", () => {
		expect(result(`${point}point {x = 1.0, y = 2.0}`)).toBe("point {x = 1.0, y = 2.0}");
		expect(kind(`${point}point {x = 1.0, y = 2.0}`)).toBe("a point");
	});

	test("an annotation gives the type too, and fields may come in any order", () => {
		expect(result(`${point}let p: point = {y = 2.0, x = 1.0}\np`)).toBe(
			"point {x = 1.0, y = 2.0}"
		);
	});

	test("a field is read with a dot", () => {
		expect(result(`${point}let p = point {x = 1.0, y = 2.0}\np.y`)).toBe("2.0");
		expect(failure(`${point}let p = point {x = 1.0, y = 2.0}\np.z`)).toBe(
			"a point has no field named z"
		);
		expect(failure("let n = 1\nn.x")).toBe("an int has no field named x");
	});

	test("a value takes the type of the field it goes to", () => {
		expect(result(`${point}point {x = 1, y = 2}`)).toBe("point {x = 1.0, y = 2.0}");
		expect(failure("const pixel = record {red: u8}\npixel {red = 256}")).toBe(
			"256 does not fit in a u8"
		);
	});

	test("a field with a default may be left out", () => {
		const config = "const config = record {width: u32 = 800, title: string}\n";

		expect(result(`${config}config {title = "app"}`)).toBe(
			`config {width = 800, title = "app"}`
		);
		expect(failure(`${config}config {width = 1}`)).toBe(
			"config needs a value for its field title"
		);
	});

	test("a field the type does not have", () => {
		expect(failure(`${point}point {x = 1.0, y = 2.0, z = 3.0}`)).toBe(
			"point has no field named z"
		);
	});

	test("shorthand takes fields from names in scope", () => {
		expect(result(`${point}let x = 1.0\nlet y = 2.0\nlet p: point = {x, y}\np`)).toBe(
			"point {x = 1.0, y = 2.0}"
		);
		expect(result(`${point}let x = 1.0\nlet p: point = {x, y = 0.0}\np`)).toBe(
			"point {x = 1.0, y = 0.0}"
		);
		expect(
			result(`${point}let make = (x: float, y: float): point { {x, y} }\nmake(1, 2)`)
		).toBe("point {x = 1.0, y = 2.0}");
	});

	test("a literal with names and no type is a record of its own", () => {
		expect(result("let pair = {left = 1, right = 2}\npair.right")).toBe("2");
		expect(result("{left = 1, right = 2}")).toBe("{left = 1, right = 2}");
		expect(kind("{left = 1, right = 2}")).toBe("a record");
		expect(failure("{left = 1, 2}")).toBe("every value in a record literal needs a name");
	});

	test("an inline record type groups what a function gives back", () => {
		const divide =
			"let divide = (a: int, b: int): record {quotient: int, remainder: int} {\n" +
			"    let quotient = a / b\n    let remainder = a % b\n\n    {quotient, remainder}\n}\n";

		expect(result(`${divide}divide(7, 2).remainder`)).toBe("1");
	});

	test("records nest", () => {
		const line = `${point}const line = record {start: point, end: point}\n`;

		expect(result(`${line}line {start = {x = 0, y = 0}, end = {x = 3, y = 4}}`)).toBe(
			"line {start = point {x = 0.0, y = 0.0}, end = point {x = 3.0, y = 4.0}}"
		);
		expect(
			result(
				`${line}var l = line {start = {x = 0, y = 0}, end = {x = 3, y = 4}}\nl.end.x = 9\nl.end`
			)
		).toBe("point {x = 9.0, y = 4.0}");
	});

	test("a record of one type is not a record of another", () => {
		expect(
			failure(
				`${point}const size = record {x: float, y: float}\nlet s = size {x = 1, y = 2}\nlet p: point = s`
			)
		).toBe("a size cannot be used as a point");
	});
});

describe("records are values", () => {
	test("assigning a record copies it", () => {
		expect(
			result(`${point}var a = point {x = 1.0, y = 2.0}\nvar b = a\nb.x = 9.0\na.x`)
		).toBe("1.0");
	});

	test("a copy reaches all the way down", () => {
		const line = `${point}const line = record {start: point, end: point}\n`;

		expect(
			result(
				`${line}var a = line {start = {x = 0, y = 0}, end = {x = 3, y = 4}}\nvar b = a\nb.end.x = 9\na.end.x`
			)
		).toBe("3.0");
	});

	test("a field can be changed only through a var", () => {
		expect(failure(`${point}let p = point {x = 1.0, y = 2.0}\np.x = 5.0`)).toBe(
			"p cannot be changed, because it was not declared with var"
		);
	});

	test("a parameter gets a copy, and cannot be changed", () => {
		const shift = `${point}let shift = (p: point) {\n    var copy = p\n    copy.x = 9.0\n\n    copy\n}\n`;

		expect(result(`${shift}var q = point {x = 1.0, y = 2.0}\nshift(q)\nq.x`)).toBe("1.0");
		expect(
			failure(`${point}let bad = (p: point) { p.x = 9.0 }\nbad(point {x = 1.0, y = 2.0})`)
		).toBe("p cannot be changed, because it was not declared with var");
	});
});

describe("var parameters", () => {
	const bump = `${point}let bump = (var p: point) { p.x = p.x + 1 }\n`;

	test("change the caller's variable", () => {
		expect(result(`${bump}var q = point {x = 0.0, y = 0.0}\nbump(var q)\nq.x`)).toBe(
			"1.0"
		);
	});

	test("may replace the whole value", () => {
		expect(
			result("let reset = (var n: int) { n = 0 }\nvar count = 5\nreset(var count)\ncount")
		).toBe("0");
	});

	test("reach into a field or an item", () => {
		const line = `${bump}const line = record {start: point, end: point}\n`;

		expect(
			result(
				`${line}var l = line {start = {x = 0, y = 0}, end = {x = 3, y = 4}}\nbump(var l.end)\nl.end.x`
			)
		).toBe("4.0");
		expect(
			result(
				"let double = (var n: int) { n = n * 2 }\nvar xs = {1, 2, 3}\ndouble(var xs[1])\nxs"
			)
		).toBe("{1, 4, 3}");
	});

	test("need var at the call, and a variable that can change", () => {
		expect(failure(`${bump}var q = point {x = 0.0, y = 0.0}\nbump(q)`)).toBe(
			"the argument for p must be marked var"
		);
		expect(failure(`${bump}let q = point {x = 0.0, y = 0.0}\nbump(var q)`)).toBe(
			"q cannot be changed, because it was not declared with var"
		);
		expect(failure("let show = (n) { n }\nvar count = 1\nshow(var count)")).toBe(
			"n is not a var parameter, so its argument cannot be marked var"
		);
	});
});

describe("dynamic arrays", () => {
	test("a literal with no type is a dynamic array", () => {
		expect(result("{1, 2, 3}")).toBe("{1, 2, 3}");
		expect(kind("{1, 2, 3}")).toBe("a dynamic array");
		expect(result("{}")).toBe("{}");
		expect(result(`{"a", "b"}`)).toBe(`{"a", "b"}`);
		expect(result("let a = 1\nlet b = 2\n{a, b}")).toBe("{1, 2}");
	});

	test("items are read by index, from zero", () => {
		expect(result("let xs = {10, 20, 30}\nxs[0] + xs[2]")).toBe("40");
		expect(result("let xs = {10, 20, 30}\nlet i: u8 = 1\nxs[i]")).toBe("20");
	});

	test("an index past the end stops the program", () => {
		expect(failure("let xs = {10, 20, 30}\nxs[3]")).toBe(
			"index 3 is out of bounds for an array of 3 items"
		);
		expect(failure("let xs = {10, 20, 30}\nlet i = -1\nxs[i]")).toBe(
			"index -1 is out of bounds for an array of 3 items"
		);
		expect(failure(`let xs = {10}\nxs["a"]`)).toBe(
			"an index must be an integer, and this is a string"
		);
		expect(failure("let n = 1\nn[0]")).toBe("an int cannot be indexed");
	});

	test("len is an int", () => {
		expect(result("let xs = {10, 20, 30}\nxs.len()")).toBe("3");
		expect(kind("let xs = {10, 20, 30}\nxs.len()")).toBe("an int");
		expect(result("let xs: [..]int = {}\nxs.is_empty()")).toBe("true");
	});

	test("push adds to the end and pop takes from it, as an option", () => {
		expect(result("var xs = {1, 2}\nxs.push(3)\nxs")).toBe("{1, 2, 3}");
		expect(result("var xs = {1, 2}\nxs.pop()")).toBe("some(2)");
		expect(result("var xs = {1, 2}\nxs.pop()\nxs")).toBe("{1}");
		expect(result("var xs: [..]int = {}\nxs.pop()")).toBe("none");
	});

	test("an item can be given a new value", () => {
		expect(result("var xs = {1, 2, 3}\nxs[1] = 9\nxs")).toBe("{1, 9, 3}");
		expect(failure("var xs = {1, 2, 3}\nxs[3] = 9")).toBe(
			"index 3 is out of bounds for an array of 3 items"
		);
	});

	test("assigning a dynamic array shares it", () => {
		expect(result("var xs = {1, 2}\nvar ys = xs\nys.push(3)\nxs")).toBe("{1, 2, 3}");
		expect(
			result(
				"let add = (var items: [..]int) { items.push(9) }\nvar xs = {1}\nadd(var xs)\nxs"
			)
		).toBe("{1, 9}");
	});

	test("clone makes a separate copy, and clear empties", () => {
		expect(result("var xs = {1, 2}\nvar ys = xs.clone()\nys.push(3)\nxs")).toBe("{1, 2}");
		expect(result("var xs = {1, 2}\nxs.clear()\nxs")).toBe("{}");
	});

	test("nothing can be changed through a let or a plain parameter", () => {
		expect(failure("let xs = {1, 2, 3}\nxs.push(4)")).toBe(
			"xs cannot be changed, because it was not declared with var"
		);
		expect(failure("let xs = {1, 2, 3}\nxs[0] = 4")).toBe(
			"xs cannot be changed, because it was not declared with var"
		);
		expect(
			failure("let add = (items: [..]int) { items.push(9) }\nvar xs = {1}\nadd(xs)")
		).toBe("items cannot be changed, because it was not declared with var");
	});

	test("a prefix gives the type of the items", () => {
		expect(kind("let bytes = [..]u8 {1, 2}\nbytes[0]")).toBe("a u8");
		expect(kind("let bytes: [..]u8 = {1, 2}\nbytes[0]")).toBe("a u8");
		expect(failure("var bytes = [..]u8 {1, 2}\nbytes.push(300)")).toBe(
			"300 does not fit in a u8"
		);
		expect(kind("var bytes: [..]u8 = {}\nbytes.push(7)\nbytes[0]")).toBe("a u8");
		expect(failure("var bytes = [..]u8 {1, 2}\nbytes[0] = 300")).toBe(
			"300 does not fit in a u8"
		);
		expect(result("[..] {1}")).toBe("{1}");
	});

	test("an array of records can be changed in place", () => {
		expect(
			result(
				`${point}var points = [..]point {{x = 1, y = 2}}\npoints[0].x = 9\npoints[0]`
			)
		).toBe("point {x = 9.0, y = 2.0}");
	});

	test("a record put in an array is a copy", () => {
		expect(
			result(
				`${point}var p = point {x = 1.0, y = 2.0}\nvar points = {p}\npoints[0].x = 9\np.x`
			)
		).toBe("1.0");
	});

	test("a method an array does not have", () => {
		expect(failure("var xs = {1}\nxs.shout()")).toBe(
			"a dynamic array has no method named shout"
		);
	});
});

describe("fixed arrays", () => {
	test("a type makes a literal fixed", () => {
		expect(kind("let rgb: [3]u8 = {255, 128, 0}\nrgb")).toBe("a fixed array");
		expect(kind("let rgb: [3]u8 = {255, 128, 0}\nrgb[1]")).toBe("a u8");
		expect(kind("[] {1, 2}")).toBe("a fixed array");
		expect(result("[]int {1, 2, 3}")).toBe("{1, 2, 3}");
		expect(
			result("let size = 2\nlet pair: [size * 2]int = {1, 2, 3, 4}\npair.len()")
		).toBe("4");
	});

	test("the number of items must match", () => {
		expect(failure("let rgb: [3]u8 = {255, 128}")).toBe(
			"a [3]u8 needs 3 items, and was given 2"
		);
	});

	test("assigning a fixed array copies it", () => {
		expect(result("var a: [3]int = {1, 2, 3}\nvar b = a\nb[0] = 9\na")).toBe("{1, 2, 3}");
		expect(result("var a: [3]int = {1, 2, 3}\nvar b = a\nb[0] = 9\nb")).toBe("{9, 2, 3}");
	});

	test("it cannot grow", () => {
		expect(failure("var a: [3]int = {1, 2, 3}\na.push(4)")).toBe(
			"a fixed array has no method named push"
		);
	});

	test("fixed arrays nest, and copy all the way down", () => {
		expect(result("var grid: [2][2]int = {{1, 2}, {3, 4}}\ngrid[1][0] = 9\ngrid")).toBe(
			"{{1, 2}, {9, 4}}"
		);
		expect(
			result(
				"var grid: [2][2]int = {{1, 2}, {3, 4}}\nvar other = grid\nother[1][0] = 9\ngrid[1][0]"
			)
		).toBe("3");
	});

	test("a dynamic array is not a fixed one", () => {
		expect(failure("let xs = {1, 2, 3}\nlet a: [3]int = xs")).toBe(
			"a dynamic array cannot be used as a [3]int"
		);
	});

	test("@fill gives every item one value", () => {
		expect(result("let buffer: [4]u8 = @fill(0)\nbuffer")).toBe("{0, 0, 0, 0}");
		expect(kind("let buffer: [4]u8 = @fill(0)\nbuffer[0]")).toBe("a u8");
		expect(result("var grid: [2][3]f32 = @fill(@fill(0.0))\ngrid")).toBe(
			"{{0.0, 0.0, 0.0}, {0.0, 0.0, 0.0}}"
		);
		expect(failure("let buffer = @fill(0)")).toBe(
			"@fill has no fixed array type to fill here"
		);
	});

	test("the items @fill makes are separate", () => {
		expect(
			result(
				`${point}var points: [2]point = @fill(point {x = 0.0, y = 0.0})\npoints[0].x = 5\npoints[1].x`
			)
		).toBe("0.0");
		expect(
			result("var grid: [2][2]int = @fill(@fill(0))\ngrid[0][0] = 5\ngrid[1][0]")
		).toBe("0");
	});
});

describe("views", () => {
	test("a slice is a window on an array", () => {
		expect(result("let xs = {1, 2, 3, 4}\nxs[1..3]")).toBe("{2, 3}");
		expect(kind("let xs = {1, 2, 3, 4}\nxs[1..3]")).toBe("a view");
		expect(result("let xs = {1, 2, 3, 4}\nxs[1..=2]")).toBe("{2, 3}");
		expect(result("let xs = {1, 2, 3, 4}\nxs[..2]")).toBe("{1, 2}");
		expect(result("let xs = {1, 2, 3, 4}\nxs[2..]")).toBe("{3, 4}");
		expect(result("let xs = {1, 2, 3, 4}\nxs[1..3].len()")).toBe("2");
		expect(result("let xs = {1, 2, 3, 4}\nxs[1..][1..]")).toBe("{3, 4}");
	});

	test("it shares the memory of what it was cut from", () => {
		expect(
			result("var xs = {1, 2, 3, 4}\nvar middle = xs[1..3]\nmiddle[0] = 9\nxs")
		).toBe("{1, 9, 3, 4}");
		expect(result("var a: [3]int = {1, 2, 3}\nvar tail = a[1..]\ntail[1] = 9\na")).toBe(
			"{1, 2, 9}"
		);
	});

	test("its ends must be inside the array", () => {
		expect(failure("let xs = {1, 2, 3}\nxs[1..5]")).toBe(
			"slice 1..5 is out of bounds for an array of 3 items"
		);
		expect(failure("let xs = {1, 2, 3}\nxs[2..1]")).toBe(
			"slice 2..1 is out of bounds for an array of 3 items"
		);
		expect(failure("let xs = {1, 2, 3}\nxs[1..3][2]")).toBe(
			"index 2 is out of bounds for an array of 2 items"
		);
	});

	test("it cannot grow", () => {
		expect(failure("var xs = {1, 2, 3}\nvar part = xs[0..2]\npart.push(4)")).toBe(
			"a view has no method named push"
		);
	});

	test("a fixed or dynamic array becomes a view when a view is asked for", () => {
		const sum =
			"let sum = (values: []int): int {\n    var total = 0\n\n" +
			"    for (value in values) { total = total + value }\n\n    total\n}\n";

		expect(result(`${sum}let xs = {1, 2, 3}\nsum(xs)`)).toBe("6");
		expect(result(`${sum}let rgb: [3]int = {255, 128, 0}\nsum(rgb)`)).toBe("383");
		expect(result(`${sum}let xs = {1, 2, 3}\nsum(xs[1..3])`)).toBe("5");
		expect(
			kind("let whole = (values: []int) { values }\nlet xs = {1, 2}\nwhole(xs)")
		).toBe("a view");
	});

	test("a var view parameter writes into the caller's array", () => {
		expect(
			result(
				"let zero = (var values: []int) { values[0] = 0 }\nvar a: [3]int = {1, 2, 3}\nzero(var a)\na"
			)
		).toBe("{0, 2, 3}");
	});
});

describe("going through arrays", () => {
	test("for visits each item in order", () => {
		expect(
			result(`var text = ""\nfor (word in {"a", "b", "c"}) { text = text + word }\ntext`)
		).toBe("abc");
		expect(
			result(
				"let a: [3]int = {1, 2, 3}\nvar total = 0\nfor (n in a) { total = total + n }\ntotal"
			)
		).toBe("6");
		expect(
			result(
				"let xs = {1, 2, 3, 4}\nvar total = 0\nfor (n in xs[1..3]) { total = total + n }\ntotal"
			)
		).toBe("5");
	});

	test("a range kept in a name can be gone through", () => {
		expect(
			result(
				"let span = 1..=3\nvar total = 0\nfor (n in span) { total = total + n }\ntotal"
			)
		).toBe("6");
		expect(result("1..=3")).toBe("1..=3");
	});

	test("break and continue work as in any loop", () => {
		expect(
			result(
				"var total = 0\nfor (n in {1, 2, 3, 4}) {\n    if (n == 2) continue\n    if (n == 4) break\n\n    total = total + n\n}\ntotal"
			)
		).toBe("4");
	});
});

describe("strings", () => {
	test("len counts bytes, not characters", () => {
		expect(result(`"hello".len()`)).toBe("5");
		expect(result(`"héllo".len()`)).toBe("6");
		expect(kind(`"hello".len()`)).toBe("an int");
		expect(result(`"héllo".rune_count()`)).toBe("5");
		expect(result(`"".is_empty()`)).toBe("true");
	});

	test("an index gives a byte", () => {
		expect(result(`let text = "hello"\ntext[1]`)).toBe("101");
		expect(kind(`let text = "hello"\ntext[1]`)).toBe("a u8");
		expect(failure(`let text = "hello"\ntext[5]`)).toBe(
			"index 5 is out of bounds for a string of 5 bytes"
		);
	});

	test("a byte compares with a character literal", () => {
		expect(result(`let text = "hello"\ntext[0] == 'h'`)).toBe("true");
		expect(result(`let text = "hello"\ntext[0] >= 'a' and text[0] <= 'z'`)).toBe("true");
		expect(failure(`let text = "hello"\ntext[0] == '\\u{1F600}'`)).toBe(
			"128512 does not fit in a u8"
		);
	});

	test("a character literal takes an integer type it fits in", () => {
		expect(kind("let byte: u8 = 'a'\nbyte")).toBe("a u8");
		expect(result("let byte: u8 = 'a'\nbyte")).toBe("97");
		expect(kind("let letter = 'a'\nletter")).toBe("a rune");
		expect(failure("let byte: u8 = '\\u{1F600}'")).toBe("128512 does not fit in a u8");
	});

	test("runes compare with each other", () => {
		expect(result("let letter = 'q'\nletter >= 'a' and letter <= 'z'")).toBe("true");
		expect(result("'a' < 'b'")).toBe("true");
	});

	test("a slice is a piece of the string", () => {
		expect(result(`let text = "hello"\ntext[1..3]`)).toBe("el");
		expect(result(`let text = "hello"\ntext[3..]`)).toBe("lo");
		expect(result(`let text = "héllo"\ntext[3..]`)).toBe("llo");
		expect(kind(`let text = "hello"\ntext[1..3]`)).toBe("a string");
	});

	test("a slice may not split a character", () => {
		expect(failure(`let text = "héllo"\ntext[2..]`)).toBe(
			"this slice would split a character"
		);
		expect(failure(`let text = "hello"\ntext[2..9]`)).toBe(
			"slice 2..9 is out of bounds for a string of 5 bytes"
		);
	});

	test("runes gives the characters", () => {
		expect(result(`"hé!".runes()`)).toBe("{'h', 'é', '!'}");
		expect(
			result(
				`var count = 0\nfor (letter in "héllo".runes()) { count = count + 1 }\ncount`
			)
		).toBe("5");
	});

	test("trim takes the space off both ends", () => {
		expect(result(`"  hello \\n".trim()`)).toBe("hello");
	});

	test("a method a string does not have", () => {
		expect(failure(`"hello".shout()`)).toBe("a string has no method named shout");
	});
});

describe("ref", () => {
	test("two names for a ref see the same value", () => {
		expect(
			result(
				`${point}var shared = ref(point {x = 0.0, y = 0.0})\nvar alias = shared\nalias.x = 5.0\nshared.x`
			)
		).toBe("5.0");
	});

	test("fields are read through it", () => {
		expect(result(`${point}let shared = ref(point {x = 1.0, y = 2.0})\nshared.y`)).toBe(
			"2.0"
		);
		expect(result(`${point}ref(point {x = 1.0, y = 2.0})`)).toBe(
			"ref(point {x = 1.0, y = 2.0})"
		);
	});

	test("what it holds is a copy of what it was given", () => {
		expect(
			result(
				`${point}var p = point {x = 1.0, y = 2.0}\nvar shared = ref(p)\nshared.x = 9.0\np.x`
			)
		).toBe("1.0");
	});

	test("nothing can be changed through a let", () => {
		expect(
			failure(`${point}let shared = ref(point {x = 0.0, y = 0.0})\nshared.x = 5.0`)
		).toBe("shared cannot be changed, because it was not declared with var");
	});
});

describe("the reference's memory model examples", () => {
	test("values and handles", () => {
		expect(
			result(
				`${point}var a = point {x = 1.0, y = 2.0}\nvar b = a\nb.x = 9.0\n\nvar xs = {1, 2}\nvar ys = xs\nys.push(3)\n\n"{a.x} {xs.len()}"`
			)
		).toBe("1.0 3");
	});

	test("closures capture a record variable, not a copy of it", () => {
		expect(
			result(
				`${point}var p = point {x = 1.0, y = 2.0}\nlet read = () { p.x }\np.x = 7.0\nread()`
			)
		).toBe("7.0");
	});
});
