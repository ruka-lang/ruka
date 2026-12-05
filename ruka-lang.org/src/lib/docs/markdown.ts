// Converts the spec markdown in docs/ into Svelte markup for the reference
// and grammar routes. It handles only the subset of markdown those files use:
// headings, paragraphs, bullet lists, tables, fenced code, inline code,
// emphasis, and links. Run through scripts/generate-docs.ts.

export type TocSection = {
	id: string;
	title: string;
	children?: TocSection[];
};

export type ConvertedPage = {
	title: string;
	sections: TocSection[];
	body: string;
};

// GitHub-style anchor, so links written against the markdown keep working.
export function slugify(heading: string): string {
	return heading
		.toLowerCase()
		.replace(/[^\w\s-]/g, "")
		.trim()
		.replace(/\s/g, "-");
}

// Text placed in Svelte markup: HTML-escaped, and braces escaped so Svelte
// doesn't read them as expressions.
function escapeText(text: string): string {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/{/g, "&#123;")
		.replace(/}/g, "&#125;");
}

// Contents of a JS template literal.
function escapeTemplate(text: string): string {
	return text.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
}

function linkTarget(href: string): string {
	if (href === "./grammar.md") return "/grammar";
	if (href === "./reference.md") return "/reference";
	if (href.startsWith("./grammar.md#"))
		return "/grammar" + href.slice("./grammar.md".length);
	if (href.startsWith("./reference.md#"))
		return "/reference" + href.slice("./reference.md".length);
	return href;
}

// Inline code is cut out first so operators like `*` inside it are never
// mistaken for emphasis; the pieces are restored after the other rules run.
function convertInline(text: string): string {
	const codeSpans: string[] = [];
	const withPlaceholders = text.replace(/`([^`]+)`/g, (_, code: string) => {
		codeSpans.push(`<code>${escapeText(code.replace(/\\\|/g, "|"))}</code>`);
		return `\u0000${codeSpans.length - 1}\u0000`;
	});

	const converted = escapeText(withPlaceholders)
		.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label: string, href: string) => {
			return `<a href="${linkTarget(href)}">${label}</a>`;
		})
		.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
		.replace(/\*([^*\s][^*]*)\*/g, "<em>$1</em>");

	return converted.replace(
		/\u0000(\d+)\u0000/g,
		(_, index: string) => codeSpans[Number(index)]!
	);
}

// Split a table row on unescaped pipes.
function tableCells(row: string): string[] {
	const trimmed = row.trim().replace(/^\|/, "").replace(/\|$/, "");
	return trimmed.split(/(?<!\\)\|/).map((cell) => cell.trim());
}

function renderTable(rows: string[]): string {
	const header = tableCells(rows[0]!);
	const bodyRows = rows.slice(2).map(tableCells);

	const headHtml = header.map((cell) => `<th>${convertInline(cell)}</th>`).join("");
	const bodyHtml = bodyRows
		.map(
			(cells) =>
				`<tr>${cells.map((cell) => `<td>${convertInline(cell)}</td>`).join("")}</tr>`
		)
		.join("\n");

	return `<table>\n<thead><tr>${headHtml}</tr></thead>\n<tbody>\n${bodyHtml}\n</tbody>\n</table>`;
}

function renderCode(language: string, code: string): string {
	if (language === "ruka") return `<CodeBlock code={\`${escapeTemplate(code)}\`} />`;
	return `<pre class="${language || "plain"}"><code>{\`${escapeTemplate(code)}\`}</code></pre>`;
}

export function convertMarkdown(markdown: string): ConvertedPage {
	const lines = markdown.replace(/\r\n/g, "\n").split("\n");
	const out: string[] = [];
	const sections: TocSection[] = [];
	const usedIds = new Map<string, number>();
	let title = "";
	let sectionOpen = false;

	const uniqueId = (heading: string): string => {
		const base = slugify(heading);
		const seen = usedIds.get(base) ?? 0;
		usedIds.set(base, seen + 1);
		return seen === 0 ? base : `${base}-${seen}`;
	};

	let i = 0;
	while (i < lines.length) {
		const line = lines[i]!;

		if (line.trim() === "") {
			i++;
			continue;
		}

		const fence = line.match(/^```(\w*)\s*$/);
		if (fence) {
			const codeLines: string[] = [];
			i++;
			while (i < lines.length && !lines[i]!.startsWith("```"))
				codeLines.push(lines[i++]!);
			i++;
			out.push(renderCode(fence[1]!, codeLines.join("\n")));
			continue;
		}

		const heading = line.match(/^(#{1,4})\s+(.*)$/);
		if (heading) {
			const level = heading[1]!.length;
			const text = heading[2]!.trim();
			const plainTitle = text.replace(/`/g, "");
			i++;

			if (level === 1) {
				title = plainTitle;
				out.push(`<h1>${convertInline(text)}</h1>`);
				continue;
			}

			const id = uniqueId(text);

			if (level === 2) {
				if (sectionOpen) out.push("</section>");
				out.push(`<section id="${id}">`);
				sectionOpen = true;
				sections.push({ id, title: plainTitle });
			}

			if (level === 3) {
				const parent = sections[sections.length - 1];
				if (parent)
					parent.children = [...(parent.children ?? []), { id, title: plainTitle }];
			}

			out.push(`<h${level} id="${id}">${convertInline(text)}</h${level}>`);
			continue;
		}

		if (line.startsWith("|")) {
			const rows: string[] = [];
			while (i < lines.length && lines[i]!.startsWith("|")) rows.push(lines[i++]!);
			out.push(renderTable(rows));
			continue;
		}

		if (line.startsWith("- ")) {
			const items: string[] = [];
			while (i < lines.length && lines[i]!.trim() !== "") {
				const current = lines[i]!;
				if (current.startsWith("- ")) items.push(current.slice(2).trim());
				else items[items.length - 1] += " " + current.trim();
				i++;
			}
			out.push(
				`<ul>\n${items.map((item) => `<li>${convertInline(item)}</li>`).join("\n")}\n</ul>`
			);
			continue;
		}

		// Paragraph: consecutive lines until a blank line or another block.
		const paragraph: string[] = [];
		while (
			i < lines.length &&
			lines[i]!.trim() !== "" &&
			!/^(#{1,4}\s|```|\||- )/.test(lines[i]!)
		) {
			paragraph.push(lines[i++]!.trim());
		}
		out.push(`<p>${convertInline(paragraph.join(" "))}</p>`);
	}

	if (sectionOpen) out.push("</section>");

	return { title, sections, body: out.join("\n") };
}
