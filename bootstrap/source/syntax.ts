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

/** An argument of a call: positional, named, or marked `var` or `move`. */
export type Argument = {
	name: string | undefined;
	mode: "var" | "move" | undefined;
	value: Node;
};

/** An item of a data literal: a record field when it has a name, otherwise a value. */
export type Item = {
	name: string | undefined;
	value: Node;
};

/** A parameter of a function expression. */
export type Parameter = {
	name: string;
	/** Whether it is written `~name`, and so must be passed by name. */
	isNamed: boolean;
	qualifiers: ("local" | "var" | "move" | "const")[];
};

/**
 * The array type written in front of a literal, as in `[..]u8 {1, 2}`. A fixed array
 * has a length; `[]` leaves the length to be counted from the literal.
 */
export type ArrayPrefix = {
	kind: "array_prefix";
	form: "dynamic" | "fixed" | "counted";
	length: Node | undefined;
	element: Node | ArrayPrefix | undefined;
	start: number;
	end: number;
};

/** What every node carries: the stretch of source text it was read from. */
type Span = { start: number; end: number };

/**
 * One node of the syntax tree. This interpreter keeps a plain linked tree, since it
 * only has to be easy to write; the real compiler keeps its nodes in one array.
 */
export type Node = Span &
	(
		| { kind: "integer"; text: string }
		| { kind: "float"; text: string }
		| { kind: "boolean"; value: boolean }
		| { kind: "rune"; value: string }
		| { kind: "string"; parts: (string | Node)[] }
		| { kind: "name"; name: string }
		| { kind: "self" }
		| { kind: "prelude_name"; name: string }
		| { kind: "unary"; operator: "-" | "not"; operand: Node }
		| { kind: "binary"; operator: string; left: Node; right: Node }
		| {
				kind: "range";
				from: Node | undefined;
				to: Node | undefined;
				isInclusive: boolean;
		  }
		| { kind: "catch"; operand: Node; binding: string | undefined; body: Node }
		| {
				kind: "call";
				callee: Node;
				arguments: Argument[];
				trailing: Node | undefined;
		  }
		| { kind: "field"; target: Node; name: string }
		| { kind: "index"; target: Node; index: Node }
		| { kind: "propagate"; operand: Node }
		| { kind: "unwrap"; operand: Node }
		| { kind: "literal"; type: Node | ArrayPrefix | undefined; items: Item[] }
		| { kind: "function"; parameters: Parameter[]; body: Node }
		| { kind: "block"; statements: Node[] }
		| { kind: "error" }
	);
