// Regenerates the reference and grammar routes from the spec in ../docs.
// docs/ is the source of truth; edit it, then run `bun run docs`.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { convertMarkdown } from "../src/lib/docs/markdown";

const siteRoot = fileURLToPath(new URL("..", import.meta.url));
const docsRoot = fileURLToPath(new URL("../../docs/", import.meta.url));

const pages = [
	{ source: "reference.md", route: "src/routes/reference/+page.svelte" },
	{ source: "grammar.md", route: "src/routes/grammar/+page.svelte" }
];

// Each rule is emitted only when the page uses its elements, since Svelte
// warns about unused scoped selectors.
const styleRules = [
	{
		uses: "<table>",
		css: `table {
		border-collapse: collapse;
		width: 100%;
		margin: 16px 0;
		font-size: var(--fs-sm);
	}

	th,
	td {
		text-align: left;
		padding: 8px 12px;
		border-bottom: 1px solid var(--border);
		vertical-align: top;
	}

	th {
		font-weight: 600;
		color: var(--fg-muted);
		font-size: var(--fs-xs);
		text-transform: uppercase;
	}

	tbody tr:last-child td {
		border-bottom: 0;
	}`
	},
	{
		uses: "<h4",
		css: `h4 {
		font-size: var(--fs-sm);
		font-weight: 600;
		margin-top: 20px;
		margin-bottom: 8px;
	}`
	},
	{
		uses: "<ul>",
		css: `ul {
		margin: 0 0 16px 24px;
		color: var(--fg);
		max-width: 70ch;
	}

	li + li {
		margin-top: 4px;
	}`
	},
	{
		uses: '<pre class="ebnf">',
		css: `/* Grammar productions share the default <pre> shell; the accent bar marks
	   them as EBNF rather than Ruka source. */
	pre.ebnf {
		border-left: 3px solid var(--accent);
	}`
	}
];

function renderStyles(body: string): string {
	const rules = styleRules
		.filter((rule) => body.includes(rule.uses))
		.map((rule) => "\t" + rule.css);
	return `<style>\n${rules.join("\n\n")}\n</style>`;
}

function renderPage(markdown: string, source: string): string {
	// The body is not indented: code blocks are template literals, so any added
	// indentation would end up in the rendered code.
	const page = convertMarkdown(markdown);
	const sections = JSON.stringify(page.sections, null, "\t").replace(/\n/g, "\n\t");

	return `<!-- Generated from docs/${source} by scripts/generate-docs.ts. Do not edit by hand. -->
<script lang="ts">
	import DocsShell, { type TocSection } from "$lib/components/DocsShell.svelte";
	import CodeBlock from "$lib/components/ui/codeBlock.svelte";

	const sections: TocSection[] = ${sections};
</script>

<svelte:head><title>${page.title} 💐 Ruka Programming Language</title></svelte:head>

<DocsShell title="${page.title}" {sections}>
${page.body}
</DocsShell>

${renderStyles(page.body)}
`;
}

for (const { source, route } of pages) {
	const markdown = readFileSync(docsRoot + source, "utf8");
	writeFileSync(siteRoot + route, renderPage(markdown, source));
	console.log(`docs/${source} -> ${route}`);
}
