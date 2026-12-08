/**
 * Tests of the scanner: every kind of token, every scan error, and the examples of
 * the language reference.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { scan } from "./scan.ts";

/** The kinds of the tokens of `source`, without the final `end`. */
function kinds(source: string): string {
	return scan(source)
		.tokens.slice(0, -1)
		.map((token) => token.kind)
		.join(" ");
}

/** The text of each token of `source`, without the final `end`. */
function texts(source: string): string[] {
	return scan(source)
		.tokens.slice(0, -1)
		.map((token) => source.slice(token.start, token.start + token.length));
}

/** The message of each error found in `source`. */
function errors(source: string): string[] {
	return scan(source).errors.map((error) => error.message);
}

describe("names and keywords", () => {
	test("a name is letters, digits and underscores", () => {
		expect(kinds("total _unused item_2 _")).toBe("name name name name");
		expect(texts("total item_2")).toEqual(["total", "item_2"]);
	});

	test("a keyword is its own kind", () => {
		expect(kinds("const let var if else match")).toBe("const let var if else match");
		expect(kinds("and or not in as")).toBe("and or not in as");
	});

	test("a name that starts with a keyword is a name", () => {
		expect(kinds("iffy letter format")).toBe("name name name");
	});

	test("reserved names are names", () => {
		expect(kinds("int u8 string some none ok err")).toBe(
			"name name name name name name name"
		);
	});

	test("a prelude name starts with @", () => {
		expect(kinds("@println @import")).toBe("prelude_name prelude_name");
		expect(texts("@println")).toEqual(["@println"]);
	});

	test("@ needs a name directly after it", () => {
		expect(errors("@ println")).toEqual(["expected a name after @"]);
	});
});

describe("numbers", () => {
	test("integers in each base", () => {
		expect(kinds("0 42 0xFF 0o17 0b1010")).toBe(
			"integer integer integer integer integer"
		);
		expect(errors("0 42 0xFF 0o17 0b1010")).toEqual([]);
	});

	test("underscores separate digits", () => {
		expect(texts("1_000_000 0xFF_FF")).toEqual(["1_000_000", "0xFF_FF"]);
		expect(errors("1_000_000 0xFF_FF")).toEqual([]);
	});

	test("floats have a fraction or an exponent", () => {
		expect(kinds("1.5 2e10 3.25e-2 6E+3")).toBe("float float float float");
		expect(errors("1.5 2e10 3.25e-2 6E+3")).toEqual([]);
	});

	test("a range between integers is not a float", () => {
		expect(kinds("0..10")).toBe("integer .. integer");
		expect(kinds("0..=10")).toBe("integer ..= integer");
	});

	test("a method on an integer is not a float", () => {
		expect(kinds("1.max")).toBe("integer . name");
	});

	test("a misplaced underscore is an error", () => {
		expect(errors("1__0")).toEqual(["this is not a number"]);
		expect(errors("1_")).toEqual(["this is not a number"]);
		expect(errors("0x_1")).toEqual(["this is not a number"]);
	});

	test("a digit outside the base is an error", () => {
		expect(errors("0b12")).toEqual(["this is not a number"]);
		expect(errors("0o8")).toEqual(["this is not a number"]);
		expect(errors("0x")).toEqual(["this is not a number"]);
	});

	test("letters directly after a number are an error", () => {
		expect(errors("12abc")).toEqual(["this is not a number"]);
		expect(kinds("12abc")).toBe("integer");
	});
});

describe("runes", () => {
	test("a rune is one character in single quotes", () => {
		expect(kinds("'a' 'é' '😀'")).toBe("rune rune rune");
		expect(errors("'a' 'é' '😀'")).toEqual([]);
	});

	test("a rune may be an escape", () => {
		expect(kinds(String.raw`'\n' '\'' '\\' '\0' '\u{1F600}'`)).toBe(
			"rune rune rune rune rune"
		);
		expect(errors(String.raw`'\n' '\'' '\\' '\0' '\u{1F600}'`)).toEqual([]);
	});

	test("an empty rune is an error", () => {
		expect(errors("''")).toEqual(["a rune holds exactly one character"]);
	});

	test("a rune of several characters is an error", () => {
		expect(errors("'ab'")).toEqual(["a rune holds exactly one character"]);
	});

	test("a rune that is not closed is an error", () => {
		expect(errors("'a")).toEqual(["this rune is not closed"]);
		expect(errors("'a\nlet")).toEqual(["this rune is not closed"]);
	});

	test("an unknown escape is an error", () => {
		expect(errors(String.raw`'\q'`)).toEqual(["this is not an escape"]);
	});

	test("a unicode escape must name a character", () => {
		expect(errors(String.raw`'\u{110000}'`)).toEqual(["this is not an escape"]);
		expect(errors(String.raw`'\u{D800}'`)).toEqual(["this is not an escape"]);
		expect(errors(String.raw`'\u{}'`)).toEqual(["this is not an escape"]);
	});
});

describe("strings", () => {
	test("a string is a start, its text and an end", () => {
		expect(kinds(`"hello"`)).toBe("string_start string_text string_end");
		expect(texts(`"hello"`)).toEqual([`"`, "hello", `"`]);
	});

	test("an empty string has no text", () => {
		expect(kinds(`""`)).toBe("string_start string_end");
	});

	test("escapes are part of the text", () => {
		expect(texts(String.raw`"a\n\"b\{c\}"`)).toEqual([`"`, String.raw`a\n\"b\{c\}`, `"`]);
		expect(errors(String.raw`"a\n\"b\{c\}"`)).toEqual([]);
	});

	test("braces hold code", () => {
		expect(kinds(`"total: {count + 1}!"`)).toBe(
			"string_start string_text interpolation_start name + integer interpolation_end string_text string_end"
		);
	});

	test("braces inside the code belong to the code", () => {
		expect(kinds(`"{point {x = 1}.x}"`)).toBe(
			"string_start interpolation_start name { name = integer } . name interpolation_end string_end"
		);
	});

	test("a string may sit inside the code of another", () => {
		expect(kinds(`"a{"b{c}"}d"`)).toBe(
			"string_start string_text interpolation_start string_start string_text interpolation_start name interpolation_end string_end interpolation_end string_text string_end"
		);
	});

	test("a string that is not closed is an error", () => {
		expect(errors(`"hello`)).toEqual(["this string is not closed"]);
		expect(errors(`"hello\nlet`)).toEqual(["this string is not closed"]);
		expect(kinds(`"hello\nlet`)).toBe("string_start string_text let");
	});

	test("code in a string must close on the same line", () => {
		expect(errors(`"a{b\n`)).toEqual(["this string is not closed"]);
	});

	test("a closing brace on its own is an error", () => {
		expect(errors(`"a}b"`)).toEqual([String.raw`write \} for a brace in a string`]);
	});

	test("an unknown escape is an error", () => {
		expect(errors(String.raw`"a\qb"`)).toEqual(["this is not an escape"]);
	});
});

describe("multiline strings", () => {
	test("each line is text, with the line breaks between", () => {
		const source = `|"\n    | one\n    | two\n    |"`;

		expect(kinds(source)).toBe(
			"multiline_start string_text string_text string_text multiline_end"
		);
		expect(texts(source)).toEqual([`|"`, "one", "\n", "two", `|"`]);
	});

	test("only one space after the bar is dropped", () => {
		expect(texts(`|"\n|   indented\n|"`)).toEqual([`|"`, "  indented", `|"`]);
	});

	test("an empty line is kept", () => {
		expect(texts(`|"\n| one\n|\n| two\n|"`)).toEqual([
			`|"`,
			"one",
			"\n",
			"\n",
			"two",
			`|"`
		]);
	});

	test("the text is exactly what is typed after the bar and its space", () => {
		const source = `|"\n    | first  \n    |   second\n    |\n    | "third"\n    |"`;

		expect(texts(source).slice(1, -1).join("")).toBe(`first  \n  second\n\n"third"`);
	});

	test("the end of the last line is not part of the text", () => {
		expect(texts(`|"\n| only\n|"`)).toEqual([`|"`, "only", `|"`]);
	});

	test("a carriage return before a line break is not part of the text", () => {
		expect(texts(`|"\r\n| one\r\n| two\r\n|"`)).toEqual([`|"`, "one", "\n", "two", `|"`]);
		expect(errors(`|"\r\n| one\r\n| two\r\n|"`)).toEqual([]);
	});

	test("braces hold code and quotes are plain text", () => {
		expect(kinds(`|"\n| say "{word}" twice\n|"`)).toBe(
			"multiline_start string_text interpolation_start name interpolation_end string_text multiline_end"
		);
	});

	test("code follows the string", () => {
		expect(kinds(`let text =\n    |"\n    | one\n    |"\nlet`)).toBe(
			"let name = multiline_start string_text multiline_end let"
		);
	});

	test("a line without a bar is an error", () => {
		expect(errors(`|"\n| one\nlet`)).toEqual(["this multiline string is not closed"]);
		expect(errors(`|"\n| one`)).toEqual(["this multiline string is not closed"]);
	});

	test("text after the opening is an error", () => {
		expect(errors(`|" one\n|"`)).toEqual([
			"the text of a multiline string starts on the next line"
		]);
	});
});

describe("operators and punctuation", () => {
	test("each operator is its own kind", () => {
		const operators =
			"+ - * / % ** +% -% *% == != < <= > >= = .. ..= | ^ & << >> |> -> => ? ! . , :";

		expect(kinds(operators)).toBe(operators);
	});

	test("brackets", () => {
		expect(kinds("( ) [ ] { }")).toBe("( ) [ ] { }");
	});

	test("the longest operator wins", () => {
		expect(kinds("a..=b")).toBe("name ..= name");
		expect(kinds("a|>b")).toBe("name |> name");
		expect(kinds("a**b")).toBe("name ** name");
		expect(kinds("a=>b")).toBe("name => name");
	});

	test("a character that means nothing is an error", () => {
		expect(errors("let $ = 1")).toEqual(["unexpected character: $"]);
		expect(kinds("let $ = 1")).toBe("let = integer");
	});
});

describe("comments", () => {
	test("a line comment runs to the end of the line", () => {
		expect(kinds("let // note\nvar")).toBe("let var");
	});

	test("a block comment may span lines", () => {
		expect(kinds("let /*\n * note\n */ var")).toBe("let var");
	});

	test("block comments nest", () => {
		expect(kinds("let /* outer /* inner */ still outer */ var")).toBe("let var");
	});

	test("doc comments are skipped", () => {
		expect(kinds("/*! file */ /** declaration */ const")).toBe("const");
	});

	test("a block comment that is not closed is an error", () => {
		expect(errors("let /* note")).toEqual(["this comment is not closed"]);
		expect(errors("/* outer /* inner */")).toEqual(["this comment is not closed"]);
	});
});

describe("positions", () => {
	test("a token knows where it starts and how long it is", () => {
		const { tokens } = scan("let total");

		expect(tokens[1]).toMatchObject({ kind: "name", start: 4, length: 5 });
	});

	test("the last token is the end of the file", () => {
		const { tokens } = scan("let");

		expect(tokens.at(-1)).toMatchObject({ kind: "end", start: 3, length: 0 });
	});

	test("an empty file is only its end", () => {
		expect(scan("").tokens.map((token) => token.kind)).toEqual(["end"]);
	});

	test("a token knows whether it is the first on its line", () => {
		const { tokens } = scan("first second\n    (third)\n// note\n[fourth");
		const first = tokens.filter((token) => token.firstOnLine);

		expect(first.map((token) => token.kind)).toEqual(["name", "(", "["]);
	});

	test("a token after a comment that ends on its line is still first", () => {
		const { tokens } = scan("first /* note\n */ second");

		expect(tokens.map((token) => token.firstOnLine)).toEqual([true, true, false]);
	});

	test("an error knows where it is", () => {
		const { errors: found } = scan("let $");

		expect(found[0]).toEqual({ message: "unexpected character: $", start: 4, length: 1 });
	});
});

describe("the language reference", () => {
	test("every example scans without an error", () => {
		const reference = readFileSync(
			new URL("../../docs/reference.md", import.meta.url),
			"utf8"
		);
		const examples = [...reference.matchAll(/```ruka\n(.*?)```/gs)].map(
			(match) => match[1]!
		);

		expect(examples.length).toBeGreaterThan(70);

		for (const example of examples) {
			expect({ example, errors: errors(example) }).toEqual({ example, errors: [] });
		}
	});
});
