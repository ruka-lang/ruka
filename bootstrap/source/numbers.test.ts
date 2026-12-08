/**
 * Tests of numbers in the interpreter: integer widths taken from annotations, overflow,
 * the wrapping operators and saturating methods, shifts and bit operators, floats of
 * both sizes, and `@cast`.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { describe, expect, test } from "bun:test";
import { evaluateBody } from "./interpret.ts";
import { describe as describeValue, show } from "./values.ts";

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

describe("integer types", () => {
	test("an annotation gives a value its type", () => {
		expect(kind("let byte: u8 = 200\nbyte")).toBe("a u8");
		expect(kind("let small: i8 = -128\nsmall")).toBe("an i8");
		expect(kind("let size: uint = 5\nsize")).toBe("a uint");
		expect(kind("let odd: u3 = 7\nodd")).toBe("a u3");
		expect(kind("let wide: u128 = 5\nwide")).toBe("a u128");
		expect(kind("let plain = 5\nplain")).toBe("an int");
	});

	test("a width may be worked out", () => {
		expect(kind("let bits = 4\nlet nibble: @uint(bits * 2) = 255\nnibble")).toBe("a u8");
		expect(kind("let value: @int(16) = -5\nvalue")).toBe("an i16");
	});

	test("a literal must fit the type it is given", () => {
		expect(failure("let byte: u8 = 256")).toBe("256 does not fit in a u8");
		expect(failure("let byte: u8 = -1")).toBe("-1 does not fit in a u8");
		expect(failure("let small: i8 = 128")).toBe("128 does not fit in an i8");
		expect(failure("let odd: u3 = 8")).toBe("8 does not fit in a u3");
		expect(result("let most: u64 = 18_446_744_073_709_551_615\nmost")).toBe(
			"18446744073709551615"
		);
	});

	test("a literal beside a typed value takes its type", () => {
		expect(kind("let byte: u8 = 200\nbyte + 1")).toBe("a u8");
		expect(kind("let byte: u8 = 200\n1 + byte")).toBe("a u8");
		expect(failure("let byte: u8 = 200\nbyte + 300")).toBe("300 does not fit in a u8");
	});

	test("a const made of literals adapts as a literal does", () => {
		expect(kind("const step = 2 * 3\nlet byte: u8 = 1\nbyte + step")).toBe("a u8");
		expect(result("const half = 2\nlet total = 9.0\ntotal / half")).toBe("4.5");
	});

	test("a value widens when nothing can be lost", () => {
		expect(kind("let a: u8 = 1\nlet b: u16 = 2\na + b")).toBe("a u16");
		expect(kind("let a: u8 = 1\nlet b: i16 = 2\na + b")).toBe("an i16");
		expect(kind("let a: u8 = 1\nlet b = 2\na + b")).toBe("an int");
		expect(kind("let a: u8 = 1\nlet wide: u32 = a\nwide")).toBe("a u32");
	});

	test("types that cannot widen to one another do not mix", () => {
		expect(failure("let a: u8 = 1\nlet b: i8 = 2\na + b")).toBe(
			"+ cannot be used on a u8 and an i8"
		);
		expect(failure("let a: u64 = 1\nlet b = 2\na < b")).toBe(
			"< cannot be used on a u64 and an int"
		);
	});

	test("a value does not narrow without a cast", () => {
		expect(failure("let wide = 5\nlet byte: u8 = wide")).toBe(
			"an int cannot be used as a u8 without @cast"
		);
		expect(failure("let a: u8 = 5\nlet b: i8 = a")).toBe(
			"a u8 cannot be used as an i8 without @cast"
		);
		expect(failure("let byte: u8 = 1.5")).toBe(
			"a float cannot be used as a u8 without @cast"
		);
	});

	test("parameters and return types give types too", () => {
		expect(kind("let widen = (n: u8): u16 { n }\nwiden(5)")).toBe("a u16");
		expect(failure("let take = (n: u8) { n }\ntake(256)")).toBe(
			"256 does not fit in a u8"
		);
		expect(failure("let give = (): u8 { 256 }\ngive()")).toBe("256 does not fit in a u8");
		expect(failure("let give = (): u8 { return 256 }\ngive()")).toBe(
			"256 does not fit in a u8"
		);
	});

	test("a var keeps its type when it is assigned to", () => {
		expect(kind("var byte: u8 = 1\nbyte = 2\nbyte")).toBe("a u8");
		expect(failure("var byte: u8 = 1\nbyte = 256")).toBe("256 does not fit in a u8");
		expect(kind("let start: u8 = 1\nvar byte = start\nbyte = 2\nbyte")).toBe("a u8");
	});

	test("a type can be given another name", () => {
		expect(kind("const byte = u8\nlet value: byte = 5\nvalue")).toBe("a u8");
	});
});

describe("overflow", () => {
	test("stops the program at the width of the type", () => {
		expect(failure("let a: u8 = 255\na + 1")).toBe("integer overflow");
		expect(failure("let a: u8 = 0\na - 1")).toBe("integer overflow");
		expect(failure("let a: i8 = 127\na + 1")).toBe("integer overflow");
		expect(failure("let a: i8 = -128\na - 1")).toBe("integer overflow");
		expect(failure("let a: i8 = -128\n-a")).toBe("integer overflow");
		expect(failure("let a: i8 = -128\na / -1")).toBe("integer overflow");
		expect(failure("let a: u8 = 16\na * 16")).toBe("integer overflow");
		expect(failure("let a: u64 = 18_446_744_073_709_551_615\na + 1")).toBe(
			"integer overflow"
		);
	});

	test("does not happen at the edge itself", () => {
		expect(result("let a: u8 = 254\na + 1")).toBe("255");
		expect(result("let a: i8 = -127\na - 1")).toBe("-128");
		expect(result("let a: u64 = 18_446_744_073_709_551_614\na + 1")).toBe(
			"18446744073709551615"
		);
		expect(result("9_223_372_036_854_775_806 + 1")).toBe("9223372036854775807");
	});
});

describe("wrapping operators", () => {
	test("go round at the width of the type", () => {
		expect(result("let a: u8 = 255\na +% 1")).toBe("0");
		expect(result("let a: u8 = 0\na -% 1")).toBe("255");
		expect(result("let a: u8 = 16\na *% 17")).toBe("16");
		expect(result("let a: i8 = 127\na +% 1")).toBe("-128");
		expect(result("let a: i8 = -128\na -% 1")).toBe("127");
		expect(result("9_223_372_036_854_775_807 +% 1")).toBe("-9223372036854775808");
		expect(result("let a: u64 = 0\na -% 1")).toBe("18446744073709551615");
	});

	test("are also methods", () => {
		expect(result("let a: u8 = 255\na.wrapping_add(1)")).toBe("0");
		expect(result("let a: u8 = 0\na.wrapping_sub(1)")).toBe("255");
		expect(result("let a: u8 = 16\na.wrapping_mul(17)")).toBe("16");
	});

	test("do not work on floats", () => {
		expect(failure("1.5 +% 1.0")).toBe("+% cannot be used on a float and a float");
	});
});

describe("saturating methods", () => {
	test("stop at the edge of the type", () => {
		expect(result("let a: u8 = 250\na.saturating_add(10)")).toBe("255");
		expect(result("let a: u8 = 5\na.saturating_sub(10)")).toBe("0");
		expect(result("let a: i8 = -100\na.saturating_sub(100)")).toBe("-128");
		expect(result("let a: i8 = 100\na.saturating_mul(2)")).toBe("127");
		expect(result("let a: i8 = -100\na.saturating_mul(2)")).toBe("-128");
		expect(result("let a = 9_223_372_036_854_775_807\na.saturating_add(1)")).toBe(
			"9223372036854775807"
		);
	});

	test("give the plain answer when it fits", () => {
		expect(result("let a: u8 = 5\na.saturating_add(10)")).toBe("15");
	});
});

describe("other integer methods", () => {
	test("mod takes the sign of the number divided by", () => {
		expect(result("let a = -7\na.mod(3)")).toBe("2");
		expect(result("let a = 7\na.mod(-3)")).toBe("-2");
		expect(result("let a = 7\na.mod(3)")).toBe("1");
		expect(failure("let a = 7\na.mod(0)")).toBe("division by zero");
	});

	test("abs", () => {
		expect(result("let a = -7\na.abs()")).toBe("7");
		expect(failure("let a: i8 = -128\na.abs()")).toBe("integer overflow");
	});

	test("truncate keeps the low bits", () => {
		expect(result("let big = 300\nbig.truncate(u8)")).toBe("44");
		expect(kind("let big = 300\nbig.truncate(u8)")).toBe("a u8");
		expect(result("let big = 255\nbig.truncate(i8)")).toBe("-1");
		expect(result("let negative = -1\nnegative.truncate(u16)")).toBe("65535");
	});

	test("a method an integer does not have", () => {
		expect(failure("let a = 1\na.shout()")).toBe("an int has no method named shout");
	});

	test("a method given the wrong number of arguments", () => {
		expect(failure("let a = 1\na.mod()")).toBe("mod takes 1 argument, and was given 0");
	});
});

describe("shifts", () => {
	test("move bits left and right", () => {
		expect(result("1 << 4")).toBe("16");
		expect(result("256 >> 4")).toBe("16");
		expect(result("let a: u8 = 0b0000_0011\na << 2")).toBe("12");
	});

	test("bits moved off the end are lost", () => {
		expect(result("let a: u8 = 0b1100_0000\na << 1")).toBe("128");
		expect(result("let a: i8 = 0b0100_0000\na << 1")).toBe("-128");
	});

	test("a right shift keeps the sign of a signed integer", () => {
		expect(result("let a: i8 = -128\na >> 7")).toBe("-1");
		expect(result("let a: u8 = 128\na >> 7")).toBe("1");
		expect(result("-9 >> 1")).toBe("-5");
	});

	test("the result has the type of what is shifted", () => {
		expect(kind("let a: u8 = 1\nlet by: u32 = 3\na << by")).toBe("a u8");
	});

	test("shifting by the width or more stops the program", () => {
		expect(failure("let a: u8 = 1\na << 8")).toBe("a u8 cannot be shifted by 8 bits");
		expect(failure("1 >> 64")).toBe("an int cannot be shifted by 64 bits");
		expect(failure("let by = -1\n1 << by")).toBe("an int cannot be shifted by -1 bits");
		expect(result("1 << 63")).toBe("-9223372036854775808");
	});
});

describe("bit operators", () => {
	test("and, or and exclusive or", () => {
		expect(result("0b1100 & 0b1010")).toBe("8");
		expect(result("0b1100 | 0b1010")).toBe("14");
		expect(result("0b1100 ^ 0b1010")).toBe("6");
		expect(result("-1 & 0xFF")).toBe("255");
	});

	test("bind tighter than comparison, and looser than shifts", () => {
		expect(result("1 << 2 | 1 << 0")).toBe("5");
		expect(result("6 & 3 == 2")).toBe("true");
	});

	test("not flips every bit of an integer", () => {
		expect(result("let a: u8 = 0b0000_1111\nnot a")).toBe("240");
		expect(result("let a: i8 = 0\nnot a")).toBe("-1");
		expect(result("not 0")).toBe("-1");
	});

	test("keep the type of their operands", () => {
		expect(kind("let a: u8 = 12\na & 10")).toBe("a u8");
		expect(failure("let a: u8 = 12\nlet b: i8 = 10\na | b")).toBe(
			"| cannot be used on a u8 and an i8"
		);
	});

	test("do not work on floats or bools", () => {
		expect(failure("1.5 & 1.0")).toBe("& cannot be used on a float and a float");
		expect(failure("true | false")).toBe("| cannot be used on a bool and a bool");
	});
});

describe("floats", () => {
	test("float is 64 bits wide, and f32 is half that", () => {
		expect(kind("let a = 1.5\na")).toBe("a float");
		expect(kind("let a: f64 = 1.5\na")).toBe("a float");
		expect(kind("let a: f32 = 1.5\na")).toBe("an f32");
	});

	test("an f32 keeps only what fits in it", () => {
		expect(result("let a: f32 = 0.1\na + 0.2 == 0.3")).toBe("true");
		expect(result("let a = 0.1\na + 0.2 == 0.3")).toBe("false");
		expect(result("let a: f32 = 16_777_216.0\na + 1.0")).toBe("16777216.0");
		expect(result("let a: f64 = 16_777_216.0\na + 1.0")).toBe("16777217.0");
	});

	test("a literal beside an f32 is an f32, and an f32 widens to a float", () => {
		expect(kind("let a: f32 = 1.5\na * 2.0")).toBe("an f32");
		expect(kind("let a: f32 = 1.5\na * 2")).toBe("an f32");
		expect(kind("let a: f32 = 1.5\nlet b = 2.0\na * b")).toBe("a float");
		expect(failure("let a = 1.5\nlet b: f32 = a")).toBe(
			"a float cannot be used as an f32 without @cast"
		);
	});

	test("an integer becomes a float only when every value of its type fits", () => {
		expect(result("let a: i32 = 7\nlet b: float = a\nb")).toBe("7.0");
		expect(result("let a: i16 = 7\nlet b: f32 = a\nb")).toBe("7.0");
		expect(failure("let a = 7\nlet b: float = a")).toBe(
			"an int cannot be used as a float without @cast"
		);
		expect(result("let b: float = 7\nb")).toBe("7.0");
	});

	test("dividing a float by zero does not stop the program", () => {
		expect(result("1.0 / 0.0")).toBe("inf");
		expect(result("-1.0 / 0.0")).toBe("-inf");
		expect(result("0.0 / 0.0")).toBe("nan");
	});
});

describe("@cast", () => {
	test("changes an integer to another integer type", () => {
		expect(kind("let wide = 200\n@cast(u8, wide)")).toBe("a u8");
		expect(result("let a: u8 = 200\n@cast(int, a) + 100")).toBe("300");
	});

	test("takes its type from where the value is going", () => {
		expect(kind("let wide = 200\nlet byte: u8 = @cast(wide)\nbyte")).toBe("a u8");
		expect(kind("let narrow = (n): u8 { @cast(n) }\nnarrow(7)")).toBe("a u8");
		expect(kind("let take = (n: u8) { n }\nlet wide = 7\ntake(@cast(wide))")).toBe(
			"a u8"
		);
		expect(kind("let wide = 7\nvar byte: u8 = 0\nbyte = @cast(wide)\nbyte")).toBe("a u8");
	});

	test("needs a type from somewhere", () => {
		expect(failure("let wide = 200\nlet byte = @cast(wide)")).toBe(
			"@cast has no type to cast to here; write @cast(type, value)"
		);
		expect(failure("let wide = 200\n@cast(wide) + 1")).toBe(
			"@cast has no type to cast to here; write @cast(type, value)"
		);
	});

	test("stops the program when an integer does not fit", () => {
		expect(failure("let big = 300\n@cast(u8, big)")).toBe("300 does not fit in a u8");
		expect(failure("let negative = -1\n@cast(u64, negative)")).toBe(
			"-1 does not fit in a u64"
		);
		expect(failure("let big: u64 = 18_446_744_073_709_551_615\n@cast(int, big)")).toBe(
			"18446744073709551615 does not fit in an int"
		);
	});

	test("between integers and floats", () => {
		expect(result("let count = 7\n@cast(float, count) / 2")).toBe("3.5");
		expect(result("@cast(int, 3.99)")).toBe("3");
		expect(result("@cast(int, -3.99)")).toBe("-3");
		expect(kind("@cast(f32, 1.5)")).toBe("an f32");
		expect(kind("let a: f32 = 1.5\n@cast(float, a)")).toBe("a float");
	});

	test("stops the program when a float does not fit in the integer", () => {
		expect(failure("@cast(u8, 300.5)")).toBe("300.5 does not fit in a u8");
		expect(failure("@cast(u8, -1.0)")).toBe("-1.0 does not fit in a u8");
		expect(failure("@cast(int, 0.0 / 0.0)")).toBe("nan does not fit in an int");
		expect(failure("@cast(int, 1e30)")).toBe("1e+30 does not fit in an int");
	});

	test("between runes and integers", () => {
		expect(result("@cast(u32, 'a')")).toBe("97");
		expect(result("@cast(rune, 97)")).toBe("a");
		expect(failure("@cast(rune, 0x11_0000)")).toBe("1114112 is not a character");
		expect(failure("@cast(rune, 0xD800)")).toBe("55296 is not a character");
	});

	test("refuses what it cannot change", () => {
		expect(failure(`@cast(u8, "12")`)).toBe("a string cannot be cast to a u8");
		expect(failure("@cast(bool, 1)")).toBe("an int cannot be cast to a bool");
		expect(failure("@cast(1, 2)")).toBe("the first argument of @cast must be a type");
		expect(failure("@cast()")).toBe("@cast takes a value, or a type and a value");
	});
});
