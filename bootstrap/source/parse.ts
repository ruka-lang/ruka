/**
 * The parser: turns tokens into a syntax tree, following docs/grammar.md. So far it
 * reads expressions; statements, declarations and types come in later steps.
 *
 * Each level of operator precedence is one function that calls the next tighter one,
 * in the order the grammar lists them. Like the scanner, the parser records a mistake
 * and carries on.
 *
 * Author: dwclake
 * Created: 2026-12-06
 */

import { readEscape, scan } from "./scan.ts";
import type {
	Argument,
	ArrayPrefix,
	Item,
	Node,
	Parameter,
	SourceError,
	Token,
	TokenKind
} from "./syntax.ts";

/** Everything the parser changes as it goes. */
type Parser = {
	source: string;
	tokens: Token[];
	/** The index of the token being looked at. */
	index: number;
	errors: SourceError[];
};

/** One level of left-grouping binary operators, and the level that binds tighter. */
type Level = { operators: TokenKind[]; next: (parser: Parser) => Node };

/** The token kinds an expression can start with. */
const expressionStarts = new Set<TokenKind>([
	"integer",
	"float",
	"rune",
	"string_start",
	"multiline_start",
	"name",
	"self",
	"prelude_name",
	"true",
	"false",
	"(",
	"[",
	"{",
	"-",
	"not",
	"async",
	"..",
	"..="
]);

const parameterQualifiers = new Set<TokenKind>(["local", "var", "move", "const"]);

/**
 * Parses source text that holds one expression. Gives its tree, and the errors of both
 * the scanner and the parser.
 */
export function parseExpression(source: string): { node: Node; errors: SourceError[] } {
	const scanned = scan(source);
	const parser: Parser = { source, tokens: scanned.tokens, index: 0, errors: [] };

	const node = parseExpressionNode(parser);

	// Text left over is only worth reporting when nothing else went wrong, since an
	// earlier error is usually why it was left.
	if (current(parser).kind !== "end" && parser.errors.length === 0) {
		addError(parser, "expected the end of the expression");
	}

	return { node, errors: [...scanned.errors, ...parser.errors] };
}

/** The token being looked at. Past the last token it stays on `end`. */
function current(parser: Parser): Token {
	return parser.tokens[Math.min(parser.index, parser.tokens.length - 1)]!;
}

/** The token `distance` tokens after the one being looked at. */
function peek(parser: Parser, distance: number): Token {
	return parser.tokens[Math.min(parser.index + distance, parser.tokens.length - 1)]!;
}

/** The source text of a token. */
function textOf(parser: Parser, token: Token): string {
	return parser.source.slice(token.start, token.start + token.length);
}

/** Moves to the next token and gives the one that was being looked at. */
function advance(parser: Parser): Token {
	const token = current(parser);
	if (token.kind !== "end") parser.index++;

	return token;
}

/** Whether the token being looked at is of `kind`. */
function at(parser: Parser, kind: TokenKind): boolean {
	return current(parser).kind === kind;
}

/**
 * Whether a postfix bracket of `kind` follows on the same line. A bracket at the start
 * of a line begins a new statement instead.
 */
function atSameLine(parser: Parser, kind: TokenKind): boolean {
	const token = current(parser);

	return token.kind === kind && !token.firstOnLine;
}

/** Moves past a token of `kind` if one is being looked at, and says whether it did. */
function accept(parser: Parser, kind: TokenKind): boolean {
	if (!at(parser, kind)) return false;

	parser.index++;

	return true;
}

/** Records an error about the token being looked at. */
function addError(parser: Parser, message: string) {
	const token = current(parser);

	parser.errors.push({ message, start: token.start, length: token.length });
}

/** Where the source text of the last token read ends. */
function previousEnd(parser: Parser): number {
	const token = parser.tokens[parser.index - 1];

	return token === undefined ? 0 : token.start + token.length;
}

/**
 * Moves past the bracket that closes a list. When it is missing, reports that and
 * skips what is left of the line up to the bracket, so one mistake gives one error.
 */
function expectClose(parser: Parser, kind: ")" | "]" | "}") {
	if (accept(parser, kind)) return;

	addError(parser, `expected ${kind}`);

	while (!at(parser, "end") && !at(parser, kind)) {
		parser.index++;

		if (current(parser).firstOnLine) return;
	}

	accept(parser, kind);
}

/** Reports that something is missing and gives a node to stand in for it. */
function errorNode(parser: Parser, message: string): Node {
	const token = current(parser);

	addError(parser, message);

	return { kind: "error", start: token.start, end: token.start };
}

/** Parses an expression, from the loosest operator down. */
function parseExpressionNode(parser: Parser): Node {
	return parsePipe(parser);
}

/** Parses one level of binary operators that group from the left. */
function parseLevel(parser: Parser, level: Level): Node {
	let left = level.next(parser);

	while (level.operators.includes(current(parser).kind)) {
		const operator = advance(parser).kind;
		const right = level.next(parser);

		left = { kind: "binary", operator, left, right, start: left.start, end: right.end };
	}

	return left;
}

const multiplyLevel: Level = { operators: ["*", "/", "%", "*%"], next: parsePower };
const addLevel: Level = {
	operators: ["+", "-", "+%", "-%"],
	next: (parser) => parseLevel(parser, multiplyLevel)
};
const shiftLevel: Level = {
	operators: ["<<", ">>"],
	next: (parser) => parseLevel(parser, addLevel)
};
const bitAndLevel: Level = {
	operators: ["&"],
	next: (parser) => parseLevel(parser, shiftLevel)
};
const bitXorLevel: Level = {
	operators: ["^"],
	next: (parser) => parseLevel(parser, bitAndLevel)
};
const bitOrLevel: Level = {
	operators: ["|"],
	next: (parser) => parseLevel(parser, bitXorLevel)
};
const andLevel: Level = { operators: ["and"], next: parseEquality };
const pipeLevel: Level = { operators: ["|>"], next: parseOr };

/** `x |> f(y)`: the loosest level. */
function parsePipe(parser: Parser): Node {
	return parseLevel(parser, pipeLevel);
}

/** `or` and `catch`, which share a level and group from the left. */
function parseOr(parser: Parser): Node {
	let left = parseLevel(parser, andLevel);

	while (at(parser, "or") || at(parser, "catch")) {
		if (advance(parser).kind === "catch") {
			left = parseCatch(parser, left);

			continue;
		}

		const right = parseLevel(parser, andLevel);

		left = {
			kind: "binary",
			operator: "or",
			left,
			right,
			start: left.start,
			end: right.end
		};
	}

	return left;
}

/**
 * Parses what follows `catch`: an optional name for the error, then a block or an
 * expression. `(name)` is the binding only when a branch follows it on the same line;
 * otherwise it is a fallback value in parentheses.
 */
function parseCatch(parser: Parser, operand: Node): Node {
	let binding: string | undefined;

	const afterBinding = peek(parser, 3);
	const hasBinding =
		at(parser, "(") &&
		peek(parser, 1).kind === "name" &&
		peek(parser, 2).kind === ")" &&
		!afterBinding.firstOnLine &&
		expressionStarts.has(afterBinding.kind);

	if (hasBinding) {
		binding = textOf(parser, peek(parser, 1));
		parser.index += 3;
	}

	const body = at(parser, "{") ? parseBlock(parser) : parseExpressionNode(parser);

	return { kind: "catch", operand, binding, body, start: operand.start, end: body.end };
}

/** `==` and `!=`, which do not chain. */
function parseEquality(parser: Parser): Node {
	return parseUnchained(parser, ["==", "!="], parseComparison);
}

/** `<`, `<=`, `>` and `>=`, which do not chain. */
function parseComparison(parser: Parser): Node {
	return parseUnchained(parser, ["<", "<=", ">", ">="], parseRange);
}

/** Parses a level whose operators may be used once: `a < b < c` is an error. */
function parseUnchained(
	parser: Parser,
	operators: TokenKind[],
	next: (parser: Parser) => Node
): Node {
	const left = next(parser);
	if (!operators.includes(current(parser).kind)) return left;

	const operator = advance(parser).kind;
	const right = next(parser);

	if (operators.includes(current(parser).kind)) {
		addError(parser, "comparisons do not chain");

		// Read the rest of the chain so that it does not give errors of its own.
		while (operators.includes(current(parser).kind)) {
			parser.index++;
			next(parser);
		}
	}

	return { kind: "binary", operator, left, right, start: left.start, end: right.end };
}

/** Whether the token being looked at is `..` or `..=`. */
function atRangeOperator(parser: Parser): boolean {
	return at(parser, "..") || at(parser, "..=");
}

/** A range, either end of which may be left out, as in `items[2..]`. */
function parseRange(parser: Parser): Node {
	const start = current(parser).start;
	const parseEnd = (inner: Parser) => parseLevel(inner, bitOrLevel);

	const from = atRangeOperator(parser) ? undefined : parseEnd(parser);
	if (!atRangeOperator(parser)) return from!;

	const isInclusive = advance(parser).kind === "..=";

	// The far end has to start on the same line, or the range has none.
	const next = current(parser);
	const hasEnd =
		!next.firstOnLine && !atRangeOperator(parser) && expressionStarts.has(next.kind);
	const to = hasEnd ? parseEnd(parser) : undefined;

	if (atRangeOperator(parser)) {
		addError(parser, "ranges do not chain");

		while (atRangeOperator(parser)) {
			parser.index++;

			if (expressionStarts.has(current(parser).kind)) parseEnd(parser);
		}
	}

	return { kind: "range", from, to, isInclusive, start, end: previousEnd(parser) };
}

/** `**`, which groups from the right. */
function parsePower(parser: Parser): Node {
	const left = parseUnary(parser);
	if (!accept(parser, "**")) return left;

	const right = parsePower(parser);

	return {
		kind: "binary",
		operator: "**",
		left,
		right,
		start: left.start,
		end: right.end
	};
}

/** The prefix operators `-` and `not`. */
function parseUnary(parser: Parser): Node {
	const token = current(parser);

	if (token.kind === "-" || token.kind === "not") {
		parser.index++;

		const operand = parseUnary(parser);

		return {
			kind: "unary",
			operator: token.kind,
			operand,
			start: token.start,
			end: operand.end
		};
	}

	if (token.kind === "async") {
		addError(parser, "async is not part of the bootstrap subset");
		parser.index++;
	}

	return parsePostfix(parser);
}

/** A primary expression and everything that follows it directly: calls, fields, and so on. */
function parsePostfix(parser: Parser): Node {
	let node = parsePrimary(parser);

	while (true) {
		const start = node.start;

		if (atSameLine(parser, "(")) {
			node = parseCall(parser, node);
		} else if (at(parser, ".")) {
			parser.index++;
			node = parseField(parser, node);
		} else if (atSameLine(parser, "[")) {
			parser.index++;

			const index = parseExpressionNode(parser);
			expectClose(parser, "]");

			node = { kind: "index", target: node, index, start, end: previousEnd(parser) };
		} else if (atSameLine(parser, "{") && canPrefixLiteral(node)) {
			node = parseLiteral(parser, node);
		} else if (accept(parser, "?")) {
			node = { kind: "propagate", operand: node, start, end: previousEnd(parser) };
		} else if (accept(parser, "!")) {
			node = { kind: "unwrap", operand: node, start, end: previousEnd(parser) };
		} else {
			return node;
		}
	}
}

/** Whether a `{` after `node` makes a typed literal: only something that can name a type. */
function canPrefixLiteral(node: Node): boolean {
	return node.kind === "name" || node.kind === "field" || node.kind === "call";
}

/** Parses the name after a dot. */
function parseField(parser: Parser, target: Node): Node {
	if (at(parser, "await")) {
		addError(parser, "await is not part of the bootstrap subset");
		parser.index++;

		return target;
	}

	if (!at(parser, "name")) return errorNode(parser, "expected a name after .");

	const name = textOf(parser, advance(parser));

	return { kind: "field", target, name, start: target.start, end: previousEnd(parser) };
}

/** Parses the arguments of a call, and the function that may trail it. */
function parseCall(parser: Parser, callee: Node): Node {
	const callArguments: Argument[] = [];

	parser.index++;

	while (!at(parser, ")") && !at(parser, "end")) {
		callArguments.push(parseArgument(parser));

		if (!accept(parser, ",")) break;
	}

	expectClose(parser, ")");

	const trailing = atSameLine(parser, "(") ? tryParseFunction(parser) : undefined;

	return {
		kind: "call",
		callee,
		arguments: callArguments,
		trailing,
		start: callee.start,
		end: previousEnd(parser)
	};
}

/** Parses one argument: `name = value`, `var value`, `move value`, or a value. */
function parseArgument(parser: Parser): Argument {
	if (at(parser, "name") && peek(parser, 1).kind === "=") {
		const name = textOf(parser, advance(parser));
		parser.index++;

		return { name, mode: undefined, value: parseExpressionNode(parser) };
	}

	const token = current(parser);
	const mode = token.kind === "var" || token.kind === "move" ? token.kind : undefined;
	if (mode !== undefined) parser.index++;

	return { name: undefined, mode, value: parseExpressionNode(parser) };
}

/** Parses an expression that has no operator outside it. */
function parsePrimary(parser: Parser): Node {
	const token = current(parser);
	const start = token.start;
	const end = token.start + token.length;

	switch (token.kind) {
		case "integer":
		case "float":
			parser.index++;

			return { kind: token.kind, text: textOf(parser, token), start, end };

		case "true":
		case "false":
			parser.index++;

			return { kind: "boolean", value: token.kind === "true", start, end };

		case "rune":
			parser.index++;

			return {
				kind: "rune",
				value: unescape(parser.source.slice(start + 1, end - 1), false),
				start,
				end
			};

		case "name":
			parser.index++;

			return { kind: "name", name: textOf(parser, token), start, end };

		case "self":
			parser.index++;

			return { kind: "self", start, end };

		case "prelude_name":
			parser.index++;

			return { kind: "prelude_name", name: textOf(parser, token).slice(1), start, end };

		case "string_start":
		case "multiline_start":
			return parseString(parser);

		case "{":
			return parseLiteral(parser, undefined);

		case "[":
			return parseArrayLiteral(parser);

		case "(":
			return tryParseFunction(parser) ?? parseParenthesised(parser);

		default:
			return errorNode(parser, "expected an expression");
	}
}

/** Parses an expression in parentheses. The parentheses leave no node of their own. */
function parseParenthesised(parser: Parser): Node {
	parser.index++;

	const node = parseExpressionNode(parser);
	expectClose(parser, ")");

	return node;
}

/** Works out the escapes in a piece of string or rune text. */
function unescape(text: string, insideString: boolean): string {
	let result = "";
	let position = 0;

	while (position < text.length) {
		const escape =
			text[position] === "\\" ? readEscape(text, position, insideString) : undefined;

		// The scanner has already reported an escape that is not one; keep its text.
		result += escape?.value ?? text[position];
		position += escape?.length ?? 1;
	}

	return result;
}

/** Parses a string: its text and the code in its braces, in turn. */
function parseString(parser: Parser): Node {
	const start = advance(parser).start;
	const parts: (string | Node)[] = [];

	while (true) {
		const token = current(parser);

		if (token.kind === "string_text") {
			parser.index++;
			parts.push(unescape(textOf(parser, token), true));
		} else if (token.kind === "interpolation_start") {
			parser.index++;
			parts.push(parseExpressionNode(parser));

			if (!accept(parser, "interpolation_end")) addError(parser, "expected }");
		} else {
			break;
		}
	}

	// A string the scanner found to be unclosed has no end token, and is already reported.
	if (!accept(parser, "string_end")) accept(parser, "multiline_end");

	return { kind: "string", parts: joinText(parts), start, end: previousEnd(parser) };
}

/** Joins neighbouring pieces of text, which a multiline string gives one line at a time. */
function joinText(parts: (string | Node)[]): (string | Node)[] {
	const joined: (string | Node)[] = [];

	for (const part of parts) {
		const last = joined.at(-1);

		if (typeof part === "string" && typeof last === "string") {
			joined[joined.length - 1] = last + part;
		} else {
			joined.push(part);
		}
	}

	return joined;
}

/** Parses the braces of a data literal, with the type written in front of it if any. */
function parseLiteral(parser: Parser, type: Node | ArrayPrefix | undefined): Node {
	const start = type?.start ?? current(parser).start;
	const items: Item[] = [];

	parser.index++;

	while (!at(parser, "}") && !at(parser, "end")) {
		items.push(parseItem(parser));

		if (at(parser, "for")) {
			addError(parser, "comprehensions are not part of the bootstrap subset");
			skipToClosingBrace(parser);

			break;
		}

		if (!accept(parser, ",")) break;
	}

	expectClose(parser, "}");

	return { kind: "literal", type, items, start, end: previousEnd(parser) };
}

/** Parses one item of a literal: `name = value`, or a value. */
function parseItem(parser: Parser): Item {
	if (at(parser, "name") && peek(parser, 1).kind === "=") {
		const name = textOf(parser, advance(parser));
		parser.index++;

		return { name, value: parseExpressionNode(parser) };
	}

	return { name: undefined, value: parseExpressionNode(parser) };
}

/** Skips to the `}` that closes the braces the parser is inside, without passing it. */
function skipToClosingBrace(parser: Parser) {
	let depth = 0;

	while (!at(parser, "end")) {
		if (at(parser, "{")) depth++;

		if (at(parser, "}")) {
			if (depth === 0) return;

			depth--;
		}

		parser.index++;
	}
}

/** Parses a literal with an array type in front of it, such as `[..]u8 {1, 2}`. */
function parseArrayLiteral(parser: Parser): Node {
	const prefix = parseArrayPrefix(parser);

	if (!atSameLine(parser, "{")) {
		return errorNode(parser, "expected { after an array type");
	}

	return parseLiteral(parser, prefix);
}

/** Parses an array type: `[..]`, `[]` or `[length]`, then the type of its items if given. */
function parseArrayPrefix(parser: Parser): ArrayPrefix {
	const start = advance(parser).start;

	let form: ArrayPrefix["form"] = "counted";
	let length: Node | undefined;

	if (accept(parser, "..")) {
		form = "dynamic";
	} else if (!at(parser, "]")) {
		form = "fixed";
		length = parseExpressionNode(parser);
	}

	expectClose(parser, "]");

	let element: Node | ArrayPrefix | undefined;

	if (at(parser, "[")) {
		element = parseArrayPrefix(parser);
	} else if (at(parser, "name")) {
		element = parseTypeName(parser);
	}

	return { kind: "array_prefix", form, length, element, start, end: previousEnd(parser) };
}

/**
 * Parses the type of an array's items: a name, the fields after it, and the arguments
 * of a type-building call. This stands in for the type parser until that is written.
 */
function parseTypeName(parser: Parser): Node {
	let node = parsePrimary(parser);

	while (true) {
		if (atSameLine(parser, "(")) {
			node = parseCall(parser, node);
		} else if (accept(parser, ".")) {
			node = parseField(parser, node);
		} else {
			return node;
		}
	}
}

/**
 * Parses a function expression if one starts here, and otherwise leaves the parser
 * where it was. A function is a parameter list directly followed by a block, so
 * `(x) { … }` is a function and `(x)` on its own is a value in parentheses.
 */
function tryParseFunction(parser: Parser): Node | undefined {
	const startIndex = parser.index;
	const start = current(parser).start;
	const parameters = tryParseParameters(parser);

	if (parameters === undefined || !atSameLine(parser, "{")) {
		parser.index = startIndex;

		return undefined;
	}

	const body = parseBlock(parser);

	return { kind: "function", parameters, body, start, end: body.end };
}

/** Reads a parameter list, or gives nothing if what is here is not one. */
function tryParseParameters(parser: Parser): Parameter[] | undefined {
	const parameters: Parameter[] = [];

	parser.index++;

	while (!at(parser, ")")) {
		const isNamed = accept(parser, "~");
		const qualifiers: Parameter["qualifiers"] = [];

		while (parameterQualifiers.has(current(parser).kind)) {
			qualifiers.push(advance(parser).kind as Parameter["qualifiers"][number]);
		}

		if (!at(parser, "name")) return undefined;

		parameters.push({ name: textOf(parser, advance(parser)), isNamed, qualifiers });

		if (!accept(parser, ",")) break;
	}

	return accept(parser, ")") ? parameters : undefined;
}

/**
 * Parses a block: statements between braces, one to a line. Until statements are
 * written, a statement is an expression.
 */
function parseBlock(parser: Parser): Node {
	const start = advance(parser).start;
	const statements: Node[] = [];

	while (!at(parser, "}") && !at(parser, "end")) {
		const indexBefore = parser.index;

		statements.push(parseExpressionNode(parser));

		// A statement that read nothing would be read again for ever.
		if (parser.index === indexBefore) parser.index++;

		if (at(parser, "}") || at(parser, "end") || current(parser).firstOnLine) continue;

		addError(parser, "expected a new line before this");

		while (!at(parser, "}") && !at(parser, "end") && !current(parser).firstOnLine) {
			parser.index++;
		}
	}

	expectClose(parser, "}");

	return { kind: "block", statements, start, end: previousEnd(parser) };
}
