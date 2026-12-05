// Surface-level syntax highlighter for Ruka code blocks. This is a lenient
// single-pass scanner, not a tokenizer: it must produce sensible output for
// partial or malformed snippets in the docs, so it never raises.
//
// Output is HTML: each recognised lexeme becomes a `<span class="ruka-hl-X">`
// where X is one of the TokenClass values. Plain text and unrecognised bytes
// are HTML-escaped and emitted bare. Colour is resolved by CSS custom
// properties (see themes.ts) so the scheme is fully data-driven.

import type { TokenClass } from "./themes";

const KEYWORDS = new Set([
	"and",
	"break",
	"catch",
	"const",
	"continue",
	"defer",
	"else",
	"errdefer",
	"false",
	"for",
	"if",
	"in",
	"interface",
	"let",
	"local",
	"match",
	"move",
	"not",
	"or",
	"override",
	"private",
	"record",
	"return",
	"self",
	"test",
	"true",
	"var",
	"variant",
	"while"
]);

// Word keywords that read as operators rather than statement keywords.
const WORD_OPERATORS = new Set(["and", "or", "not", "in"]);

// Longest operators first so `..=` wins over `..` and `=>` over `=`.
const OPERATORS = [
	"..=",
	"+%",
	"-%",
	"*%",
	"**",
	"==",
	"!=",
	"<=",
	">=",
	"=>",
	"->",
	"|>",
	"<<",
	">>",
	"..",
	"+",
	"-",
	"*",
	"/",
	"%",
	"<",
	">",
	"=",
	":",
	",",
	".",
	"|",
	"^",
	"&",
	"?",
	"!"
];

const STRUCTURES = new Set(["(", ")", "[", "]", "{", "}"]);

export function escapeHtml(text: string): string {
	return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function span(cls: TokenClass, text: string): string {
	return `<span class="ruka-hl-${cls}">${escapeHtml(text)}</span>`;
}

function isWordChar(ch: string | undefined): boolean {
	return ch !== undefined && /\w/.test(ch);
}

// Render the body of a string literal (quotes already stripped). `{ … }`
// holes are emitted as structure spans around the recursively highlighted
// inner expression; `\{` and `\}` stay part of the string text.
function highlightStringContent(raw: string): string {
	let out = "";
	let text = "";
	let i = 0;

	const flushText = () => {
		if (text.length > 0) out += span("str", text);
		text = "";
	};

	while (i < raw.length) {
		if (raw[i] === "\\" && i + 1 < raw.length) {
			text += raw.slice(i, i + 2);
			i += 2;
			continue;
		}

		if (raw[i] !== "{") {
			text += raw[i++];
			continue;
		}

		flushText();
		out += span("strc", "{");
		i++;

		let depth = 1;
		let inner = "";
		while (i < raw.length) {
			if (raw[i] === "{") depth++;
			if (raw[i] === "}") depth--;
			if (depth === 0) break;
			inner += raw[i++];
		}

		out += highlight(inner);
		if (i < raw.length) {
			out += span("strc", "}");
			i++;
		}
	}

	flushText();
	return out;
}

// Index just past a block comment starting at `start`, honouring nesting.
function blockCommentEnd(raw: string, start: number): number {
	let depth = 0;
	let i = start;

	while (i < raw.length) {
		if (raw[i] === "/" && raw[i + 1] === "*") {
			depth++;
			i += 2;
		} else if (raw[i] === "*" && raw[i + 1] === "/") {
			depth--;
			i += 2;
			if (depth === 0) return i;
		} else {
			i++;
		}
	}

	return raw.length;
}

// Index just past a number literal starting at `start`. A fractional `.` is
// only consumed when followed by a digit, so `0..10` stays a range.
function numberEnd(raw: string, start: number): number {
	let i = start;
	const prefix = raw.slice(start, start + 2);

	if (prefix === "0x" || prefix === "0o" || prefix === "0b") {
		i += 2;
		while (i < raw.length && /[\da-fA-F_]/.test(raw[i]!)) i++;
		return i;
	}

	const digits = () => {
		while (i < raw.length && /[\d_]/.test(raw[i]!)) i++;
	};

	digits();

	if (raw[i] === "." && /\d/.test(raw[i + 1] ?? "")) {
		i++;
		digits();
	}

	const hasExponent =
		(raw[i] === "e" || raw[i] === "E") &&
		(/\d/.test(raw[i + 1] ?? "") ||
			(/[+-]/.test(raw[i + 1] ?? "") && /\d/.test(raw[i + 2] ?? "")));
	if (hasExponent) {
		i += /[+-]/.test(raw[i + 1]!) ? 2 : 1;
		digits();
	}

	return i;
}

// Whether the identifier at `i` sits in a type position: directly after `:`
// or `->` (ignoring spaces).
function followsTypeMarker(raw: string, i: number): boolean {
	let k = i - 1;
	while (k >= 0 && /\s/.test(raw[k]!)) k--;

	if (k < 0) return false;
	if (raw[k] === ":") return true;
	return raw[k] === ">" && raw[k - 1] === "-";
}

export function highlight(raw: string): string {
	let out = "";
	let i = 0;

	while (i < raw.length) {
		const ch = raw[i]!;
		const next = raw[i + 1];

		// Line comment.
		if (ch === "/" && next === "/") {
			const newline = raw.indexOf("\n", i);
			const stop = newline === -1 ? raw.length : newline;
			out += span("cmt", raw.slice(i, stop));
			i = stop;
			continue;
		}

		// Block and doc comments, which nest.
		if (ch === "/" && next === "*") {
			const stop = blockCommentEnd(raw, i);
			out += span("cmt", raw.slice(i, stop));
			i = stop;
			continue;
		}

		// Multiline string `|" … |"`.
		if (ch === "|" && next === '"') {
			const close = raw.indexOf('|"', i + 2);
			const bodyEnd = close === -1 ? raw.length : close;
			out += span("str", '|"');
			out += highlightStringContent(raw.slice(i + 2, bodyEnd));
			if (close !== -1) out += span("str", '|"');
			i = close === -1 ? raw.length : close + 2;
			continue;
		}

		// Ordinary string literal.
		if (ch === '"') {
			let j = i + 1;
			while (j < raw.length && raw[j] !== '"' && raw[j] !== "\n") {
				j += raw[j] === "\\" ? 2 : 1;
			}
			out += span("str", '"');
			out += highlightStringContent(raw.slice(i + 1, Math.min(j, raw.length)));
			if (raw[j] === '"') {
				out += span("str", '"');
				j++;
			}
			i = j;
			continue;
		}

		// Character literal, including `'\n'` and `'\u{1F600}'`.
		if (ch === "'") {
			let j = i + 1;
			if (raw[j] === "\\") {
				j +=
					raw[j + 1] === "u" && raw[j + 2] === "{"
						? raw.indexOf("}", j) + 1 || raw.length
						: 2;
			} else {
				j++;
			}
			if (raw[j] === "'") j++;
			out += span("str", raw.slice(i, j));
			i = j;
			continue;
		}

		// Builtin `@name` and named-parameter label `~name`.
		if ((ch === "@" || ch === "~") && /[a-zA-Z_]/.test(next ?? "")) {
			let j = i + 1;
			while (isWordChar(raw[j])) j++;
			out += span("lbl", raw.slice(i, j));
			i = j;
			continue;
		}

		if (/\d/.test(ch)) {
			const stop = numberEnd(raw, i);
			out += span("num", raw.slice(i, stop));
			i = stop;
			continue;
		}

		// Data literal opener `.{`.
		if (ch === "." && next === "{") {
			out += span("strc", ".{");
			i += 2;
			continue;
		}

		const op = OPERATORS.find((candidate) => raw.startsWith(candidate, i));
		if (op) {
			out += span("op", op);
			i += op.length;
			continue;
		}

		if (STRUCTURES.has(ch)) {
			out += span("strc", ch);
			i++;
			continue;
		}

		if (/[a-zA-Z_]/.test(ch)) {
			let j = i;
			while (isWordChar(raw[j])) j++;
			const word = raw.slice(i, j);

			if (WORD_OPERATORS.has(word)) out += span("op", word);
			else if (KEYWORDS.has(word)) out += span("kw", word);
			else if (followsTypeMarker(raw, i)) out += span("tp", word);
			else out += escapeHtml(word);

			i = j;
			continue;
		}

		out += escapeHtml(raw[i++]!);
	}

	return out;
}
