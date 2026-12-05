import { describe, expect, it } from "vitest";
import { convertMarkdown, slugify } from "./markdown";

describe("slugify", () => {
	it("follows GitHub's heading anchors", () => {
		expect(slugify("Methods and associated functions")).toBe(
			"methods-and-associated-functions"
		);
		expect(slugify("`const if` and `const for`")).toBe("const-if-and-const-for");
		expect(slugify("Files, imports, and packages")).toBe("files-imports-and-packages");
	});
});

describe("convertMarkdown", () => {
	it("takes the title from the h1", () => {
		const page = convertMarkdown("# Reference\n\nIntro.");

		expect(page.title).toBe("Reference");
		expect(page.body).toContain("<h1>Reference</h1>");
		expect(page.body).toContain("<p>Intro.</p>");
	});

	it("wraps each h2 in a section and builds a two-level table of contents", () => {
		const page = convertMarkdown(
			"# T\n\n## Comments\n\ntext\n\n### Doc comments\n\nmore\n\n## Names\n"
		);

		expect(page.sections).toEqual([
			{
				id: "comments",
				title: "Comments",
				children: [{ id: "doc-comments", title: "Doc comments" }]
			},
			{ id: "names", title: "Names" }
		]);
		expect(page.body).toContain('<section id="comments">');
		expect(page.body).toContain('<h3 id="doc-comments">Doc comments</h3>');
		expect(page.body.match(/<\/section>/g)?.length).toBe(2);
	});

	it("gives repeated headings unique ids", () => {
		const page = convertMarkdown(
			"# T\n\n## Literals\n\n### Strings\n\n## Types\n\n### Strings\n"
		);

		expect(page.body).toContain('<h3 id="strings">');
		expect(page.body).toContain('<h3 id="strings-1">');
	});

	it("renders ruka code blocks with the highlighter component", () => {
		const page = convertMarkdown("# T\n\n```ruka\nlet s = `{x}` \\n ${y}\n```\n");

		expect(page.body).toContain("<CodeBlock code={`let s = \\`{x}\\` \\\\n \\${y}`} />");
	});

	it("renders ebnf blocks as preformatted grammar", () => {
		const page = convertMarkdown('# T\n\n```ebnf\nblock ::= "{" stmt* "}"\n```\n');

		expect(page.body).toContain(
			'<pre class="ebnf"><code>{`block ::= "{" stmt* "}"`}</code></pre>'
		);
	});

	it("escapes braces and html in prose", () => {
		const page = convertMarkdown("# T\n\nA `{ … }` block & <b>.");

		expect(page.body).toContain(
			"<p>A <code>&#123; … &#125;</code> block &amp; &lt;b&gt;.</p>"
		);
	});

	it("converts emphasis and links, mapping doc files to routes", () => {
		const page = convertMarkdown(
			"# T\n\n**Bold** and *italic*, see [grammar](./grammar.md) and [errors](#errors)."
		);

		expect(page.body).toContain(
			'<strong>Bold</strong> and <em>italic</em>, see <a href="/grammar">grammar</a> and <a href="#errors">errors</a>.'
		);
	});

	it("does not treat operators inside inline code as emphasis", () => {
		const page = convertMarkdown("# T\n\nUse `a * b` and `**`.");

		expect(page.body).toContain("<code>a * b</code> and <code>**</code>");
	});

	it("renders bullet lists", () => {
		const page = convertMarkdown("# T\n\n- one\n- two\n  continued\n");

		expect(page.body).toContain("<ul>\n<li>one</li>\n<li>two continued</li>\n</ul>");
	});

	it("renders tables with escaped pipes", () => {
		const page = convertMarkdown(
			"# T\n\n| Op | Meaning |\n| --- | --- |\n| `\\|>` | pipe |\n"
		);

		expect(page.body).toContain("<thead><tr><th>Op</th><th>Meaning</th></tr></thead>");
		expect(page.body).toContain(
			"<tbody>\n<tr><td><code>|&gt;</code></td><td>pipe</td></tr>\n</tbody>"
		);
	});
});
