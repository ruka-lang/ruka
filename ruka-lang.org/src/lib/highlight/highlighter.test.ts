import { describe, expect, it } from "vitest";
import { highlight } from "./highlighter";

// Extract `[class, text]` pairs for every highlighted span so assertions read
// as "this lexeme got this colour" rather than comparing raw HTML.
function spans(html: string): [string, string][] {
	const out: [string, string][] = [];
	const pattern = /<span class="ruka-hl-(\w+)">([^<]*)<\/span>/g;

	for (const match of html.matchAll(pattern)) {
		const text = match[2]!
			.replace(/&lt;/g, "<")
			.replace(/&gt;/g, ">")
			.replace(/&amp;/g, "&");

		out.push([match[1]!, text]);
	}

	return out;
}

describe("keywords", () => {
	it("highlights the redesigned declaration and control keywords", () => {
		const source =
			"const let var local move private override match catch errdefer interface";
		const keywords = spans(highlight(source)).filter(([cls]) => cls === "kw");

		expect(keywords.map(([, text]) => text)).toEqual(source.split(" "));
	});

	it("no longer treats do, end, with, or behaviour as keywords", () => {
		const highlighted = spans(highlight("do end with behaviour"));

		expect(highlighted).toEqual([]);
	});
});

describe("strings", () => {
	it("highlights {expr} interpolation boundaries and the inner expression", () => {
		const highlighted = spans(highlight('"hi {name.len()}"'));

		expect(highlighted).toContainEqual(["strc", "{"]);
		expect(highlighted).toContainEqual(["strc", "}"]);
		expect(highlighted).toContainEqual(["str", "hi "]);
	});

	it("keeps escaped braces inside the string", () => {
		const highlighted = spans(highlight('"\\{literal\\}"'));

		expect(highlighted.some(([cls]) => cls === "strc")).toBe(false);
	});

	it("treats $ as an ordinary character", () => {
		const highlighted = spans(highlight('"cost: $5"'));

		expect(highlighted).toContainEqual(["str", "cost: $5"]);
	});

	it("highlights a unicode char literal as one token", () => {
		expect(spans(highlight("'\\u{1F600}'"))).toEqual([["str", "'\\u{1F600}'"]]);
	});
});

describe("comments", () => {
	it("highlights nested block comments as one comment", () => {
		const source = "/* outer /* inner */ still */ x";
		const comments = spans(highlight(source)).filter(([cls]) => cls === "cmt");

		expect(comments).toEqual([["cmt", "/* outer /* inner */ still */"]]);
	});

	it("highlights doc comments", () => {
		expect(spans(highlight("/** docs */"))).toEqual([["cmt", "/** docs */"]]);
	});
});

describe("numbers", () => {
	it.each(["1_000_000", "0o755", "0b1111_0000", "0xff_80", "6.022e23", "1e-9", "2.5E3"])(
		"highlights %s as a single number",
		(literal) => {
			expect(spans(highlight(literal))).toEqual([["num", literal]]);
		}
	);

	it("does not swallow a range operator", () => {
		const highlighted = spans(highlight("0..10"));

		expect(highlighted).toEqual([
			["num", "0"],
			["op", ".."],
			["num", "10"]
		]);
	});
});

describe("builtins and literals", () => {
	it("highlights @builtin names", () => {
		expect(spans(highlight("@import"))).toEqual([["lbl", "@import"]]);
	});

	it("highlights the .{ data literal opener as structure", () => {
		const highlighted = spans(highlight(".{1, 2}"));

		expect(highlighted[0]).toEqual(["strc", ".{"]);
	});

	it("highlights a type after a colon", () => {
		expect(spans(highlight("x: point"))).toContainEqual(["tp", "point"]);
	});

	it("highlights fat arrows as operators", () => {
		expect(spans(highlight("=>"))).toEqual([["op", "=>"]]);
	});
});
