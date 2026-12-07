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
	/** A suggested fix, when there is an obvious one. */
	help?: string;
	/**
	 * For an error found while running: the calls that led to it, innermost first.
	 * `calledAt` is where the call was written; the program's entry has none.
	 */
	trace?: { name: string; calledAt: number | undefined; file?: string | undefined }[];
	/**
	 * The file the error is in, when the program is made of several. Each call of the
	 * trace has the file its call was written in.
	 */
	file?: string | undefined;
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

/** A type as it is written. */
export type TypeNode =
	| { kind: "named"; path: string[] }
	| {
			/** A call that builds a type, such as `list(int)` or `@uint(8)`. */
			kind: "call";
			callee: TypeNode | { kind: "prelude_name"; name: string };
			arguments: Argument[];
	  }
	| { kind: "option"; inner: TypeNode }
	| {
			/** `!T` leaves the error type to be worked out; `T!E` writes it. */
			kind: "result";
			value: TypeNode;
			error: TypeNode | undefined;
	  }
	| {
			kind: "array";
			form: "dynamic" | "fixed" | "view";
			length: Node | undefined;
			element: TypeNode;
	  }
	| {
			kind: "function";
			parameters: { name: string | undefined; type: TypeNode }[];
			result: TypeNode;
	  }
	| { kind: "record"; fields: Field[] }
	| { kind: "variant"; backing: TypeNode | undefined; tags: Tag[] };

/** A field of a record type. */
export type Field = {
	name: string;
	isPrivate: boolean;
	type: TypeNode;
	/** The value the field has when a literal leaves it out. */
	initial: Node | undefined;
};

/** A tag of a variant type. */
export type Tag = {
	name: string;
	/** The type of what the tag holds, if it holds anything. */
	type: TypeNode | undefined;
	/** The number the tag is stored as, in a variant with a backing type. */
	value: Node | undefined;
};

/** A parameter of a function expression. */
export type Parameter = {
	name: string;
	type: TypeNode | undefined;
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
	element: TypeNode | undefined;
	start: number;
	end: number;
};

/** A pattern: what a value is matched against, and the names it gives to its parts. */
export type Pattern =
	| { kind: "bind"; name: string; qualifiers: ("var" | "local")[] }
	| { kind: "wildcard" }
	| { kind: "value"; value: Node }
	| {
			kind: "range";
			from: Node | undefined;
			to: Node | undefined;
			isInclusive: boolean;
	  }
	| {
			/** A record or an array, told apart by the value it meets. */
			kind: "collection";
			qualifier: "var" | "local" | undefined;
			items: Pattern[];
	  }
	| { kind: "tag"; path: string[]; payload: Pattern | undefined }
	| { kind: "as"; left: Pattern; right: Pattern }
	| { kind: "alternatives"; options: Pattern[] };

/** The test of an `if` or `while`: a value, or a value matched against a pattern. */
export type Condition = { pattern: Pattern | undefined; value: Node };

/** One arm of a `match`. The `else` arm has no pattern. */
export type Arm = { pattern: Pattern | undefined; guard: Node | undefined; body: Node };

/** What a method or an associated function is declared on. */
export type Receiver =
	| { kind: "self"; qualifier: "var" | "move" | undefined; type: TypeNode | undefined }
	| { kind: "type"; type: TypeNode };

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
		| {
				kind: "function";
				parameters: Parameter[];
				returnType: TypeNode | undefined;
				body: Node;
		  }
		| {
				/** A type used as a value, as in `const point = record { … }`. */
				kind: "type";
				type: TypeNode;
		  }
		| { kind: "block"; statements: Node[] }
		| {
				kind: "declaration";
				keyword: "const" | "let" | "var" | "private" | "override";
				isLocal: boolean;
				pattern: Pattern;
				type: TypeNode | undefined;
				receiver: Receiver | undefined;
				value: Node;
		  }
		| { kind: "assignment"; target: Node; value: Node }
		| { kind: "defer"; body: Node }
		| { kind: "errdefer"; binding: string | undefined; body: Node }
		| { kind: "if"; condition: Condition; then: Node; otherwise: Node | undefined }
		| { kind: "while"; label: string | undefined; condition: Condition; body: Node }
		| {
				kind: "for";
				label: string | undefined;
				pattern: Pattern | undefined;
				iterable: Node;
				body: Node;
		  }
		| { kind: "return"; value: Node | undefined }
		| { kind: "break"; label: string | undefined; value: Node | undefined }
		| { kind: "continue"; label: string | undefined }
		| { kind: "match"; subject: Node; arms: Arm[] }
		| { kind: "test"; name: string; body: Node }
		| { kind: "file"; declarations: Node[] }
		| { kind: "error" }
	);
