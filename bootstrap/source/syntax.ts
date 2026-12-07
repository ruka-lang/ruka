/**
 * The definitions the scanner and the parser share: what a token is, and the errors
 * found in source text.
 *
 * Author: dwclake
 * Created: 2026-12-06
 */

/** The words that cannot be used as names. A keyword's token kind is the word itself. */
export const keywords = [
	"and",
	"as",
	"async",
	"await",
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
] as const;

/**
 * Operators and punctuation, longest first so that the first one that matches is the
 * longest. An operator's token kind is its own text.
 */
export const operators = [
	"..=",
	"|>",
	"==",
	"!=",
	"<=",
	">=",
	"..",
	"<<",
	">>",
	"+%",
	"-%",
	"*%",
	"**",
	"->",
	"=>",
	"+",
	"-",
	"*",
	"/",
	"%",
	"=",
	"<",
	">",
	"!",
	"?",
	".",
	",",
	":",
	"(",
	")",
	"[",
	"]",
	"{",
	"}",
	"&",
	"|",
	"^",
	"~"
] as const;

/**
 * What a token is. A string is several tokens: its start, then text and interpolated
 * code in turn, then its end.
 */
export type TokenKind =
	| (typeof keywords)[number]
	| (typeof operators)[number]
	| "name"
	| "prelude_name"
	| "integer"
	| "float"
	| "rune"
	| "string_start"
	| "string_text"
	| "string_end"
	| "multiline_start"
	| "multiline_end"
	| "interpolation_start"
	| "interpolation_end"
	| "end";

/**
 * One token. `start` and `length` are positions in the source string, so the text of
 * a token is read from the source and not stored again.
 */
export type Token = {
	kind: TokenKind;
	start: number;
	length: number;
	/** Whether no other token comes before it on its line. */
	firstOnLine: boolean;
};

/** A mistake in the source text, and the stretch of text it is about. */
export type SourceError = {
	message: string;
	start: number;
	length: number;
};
