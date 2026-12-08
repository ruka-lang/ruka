/**
 * The parser: turns tokens into a syntax tree, following docs/grammar.md.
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
	Arm,
	ArrayPrefix,
	Condition,
	Item,
	Node,
	Parameter,
	Pattern,
	Field,
	Receiver,
	SourceError,
	Tag,
	Token,
	TokenKind,
	TypeNode
} from "./syntax.ts";

/** Everything the parser changes as it goes. */
type Parser = {
	source: string;
	tokens: Token[];
	/** The index of the token being looked at. */
	index: number;
	errors: SourceError[];
	/** The labels of the loops around the code being parsed, in the current function. */
	labels: string[];
	/** How many more times a token may be looked at before the parser gives up. */
	looksLeft: number;
};

/**
 * How many times the parser may look at a token, for each token of the file. A parser
 * that reads a file properly needs a handful. One that has stopped moving forward runs
 * out and fails at once, where it would otherwise spin for ever.
 */
const looksPerToken = 500;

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
	"..=",
	"if",
	"match",
	"while",
	"for",
	"return",
	"break",
	"continue",
	"record",
	"variant",
	"interface",
	"move"
]);

/** The token kinds a literal in a pattern can start with. */
const literalStarts = new Set<TokenKind>([
	"integer",
	"float",
	"rune",
	"string_start",
	"multiline_start",
	"true",
	"false",
	"-"
]);

/** The token kinds a declaration at the top of a file can start with. */
const fileDeclarationStarts = new Set<TokenKind>([
	"const",
	"private",
	"override",
	"test"
]);

const parameterQualifiers = new Set<TokenKind>(["local", "var", "move", "const"]);

/**
 * Parses source text that holds one expression. Gives its tree, and the errors of both
 * the scanner and the parser.
 */
export function parseExpression(source: string): { node: Node; errors: SourceError[] } {
	const { parser, scanErrors } = createParser(source);
	const node = parseExpressionNode(parser);

	// Text left over is only worth reporting when nothing else went wrong, since an
	// earlier error is usually why it was left.
	if (current(parser).kind !== "end" && parser.errors.length === 0) {
		addError(parser, "expected the end of the expression");
	}

	return { node, errors: [...scanErrors, ...parser.errors] };
}

/**
 * Parses the source text of a whole file: its declarations and tests. Gives the tree,
 * and the errors of both the scanner and the parser.
 */
export function parseFile(source: string): { node: Node; errors: SourceError[] } {
	const { parser, scanErrors } = createParser(source);
	const declarations: Node[] = [];

	while (!at(parser, "end")) {
		const indexBefore = parser.index;
		const errorsBefore = parser.errors.length;

		declarations.push(parseFileDeclaration(parser));

		// What is not a declaration was reported and not read. Pass over it, or the
		// same token would be looked at again for ever.
		if (parser.index === indexBefore) {
			parser.index++;
			skipToFileDeclaration(parser);

			continue;
		}

		if (at(parser, "end") || current(parser).firstOnLine) continue;

		// What is left on the line of a declaration that already has an error is most
		// likely part of the same mistake, so it is passed over without another one.
		if (parser.errors.length === errorsBefore) {
			addError(
				parser,
				"expected a new line before this",
				"put each statement on its own line"
			);
		}

		skipToFileDeclaration(parser);
	}

	const node: Node = { kind: "file", declarations, start: 0, end: source.length };

	return { node, errors: [...scanErrors, ...parser.errors] };
}

/** Scans `source` and gives a parser at its first token. */
function createParser(source: string): { parser: Parser; scanErrors: SourceError[] } {
	const scanned = scan(source);
	const parser: Parser = {
		source,
		tokens: scanned.tokens,
		index: 0,
		errors: [],
		labels: [],
		looksLeft: looksPerToken * (scanned.tokens.length + 1)
	};

	return { parser, scanErrors: scanned.errors };
}

/** The token being looked at. Past the last token it stays on `end`. */
function current(parser: Parser): Token {
	if (parser.looksLeft-- <= 0) {
		throw new Error(`the parser stopped making progress at token ${parser.index}`);
	}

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

/** Whether the token after the one being looked at is of `kind` and on the same line. */
function atSameLineAfter(parser: Parser, kind: TokenKind): boolean {
	const next = peek(parser, 1);

	return next.kind === kind && !next.firstOnLine;
}

/** Moves past a token of `kind` if one is being looked at, and says whether it did. */
function accept(parser: Parser, kind: TokenKind): boolean {
	if (!at(parser, kind)) return false;

	parser.index++;

	return true;
}

/** Records an error about the token being looked at, with a suggestion if there is one. */
function addError(parser: Parser, message: string, help?: string) {
	const token = current(parser);
	const error: SourceError = { message, start: token.start, length: token.length };

	if (help !== undefined) error.help = help;

	parser.errors.push(error);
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
function errorNode(parser: Parser, message: string, help?: string): Node {
	const token = current(parser);

	addError(parser, message, help);

	return { kind: "error", start: token.start, end: token.start };
}

/** Parses an expression. */
function parseExpressionNode(parser: Parser): Node {
	return parsePipe(parser);
}

/**
 * Parses a statement that starts with an expression: the expression, or an assignment
 * when `=` follows it. An assignment is only ever a statement of a block.
 */
function parseExpressionOrAssignment(parser: Parser): Node {
	const target = parseExpressionNode(parser);
	if (!at(parser, "=")) return target;

	const isPlace =
		target.kind === "name" || target.kind === "field" || target.kind === "index";

	// An expression that failed to parse has been reported already.
	if (!isPlace && target.kind !== "error") {
		addError(
			parser,
			"this cannot be assigned to",
			"only a variable, a field or an item of an array can be assigned to"
		);
	}

	parser.index++;

	const value = parseExpressionNode(parser);

	return { kind: "assignment", target, value, start: target.start, end: value.end };
}

/**
 * Parses a body that is one expression. An assignment is not one, so an `=` after it
 * is reported, and the assignment is read all the same so that parsing can go on.
 */
function parseSingleExpression(parser: Parser): Node {
	const startIndex = parser.index;
	const expression = parseExpressionNode(parser);
	if (!at(parser, "=")) return expression;

	addError(
		parser,
		"an assignment needs a block",
		"put braces around it: { name = value }"
	);

	parser.index = startIndex;

	return parseExpressionOrAssignment(parser);
}

/**
 * Whether a `-` is being looked at that negates what follows it: one that is first on
 * its line and has no space after it. Such a `-` starts a new statement. With a space
 * after it, it subtracts from the line above.
 */
function atLineStartNegation(parser: Parser): boolean {
	const token = current(parser);
	const isAttached = peek(parser, 1).start === token.start + token.length;

	return token.kind === "-" && token.firstOnLine && isAttached;
}

/** Parses one level of binary operators that group from the left. */
function parseLevel(parser: Parser, level: Level): Node {
	let left = level.next(parser);

	while (level.operators.includes(current(parser).kind) && !atLineStartNegation(parser)) {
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
	const binding = acceptBinding(parser);
	const body = parseBranch(parser);

	return { kind: "catch", operand, binding, body, start: operand.start, end: body.end };
}

/**
 * Reads the `(name)` that names the error after `catch` or `errdefer`, if it is there.
 * It is a binding only when a branch follows it on the same line.
 */
function acceptBinding(parser: Parser): string | undefined {
	const afterBinding = peek(parser, 3);
	const hasBinding =
		at(parser, "(") &&
		peek(parser, 1).kind === "name" &&
		peek(parser, 2).kind === ")" &&
		!afterBinding.firstOnLine &&
		expressionStarts.has(afterBinding.kind);

	if (!hasBinding) return undefined;

	const name = textOf(parser, peek(parser, 1));
	parser.index += 3;

	return name;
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
		addError(
			parser,
			"comparisons do not chain",
			"join two comparisons with and, as in a < b and b < c"
		);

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
	const callArguments = parseArguments(parser);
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

/** Parses arguments in parentheses, starting at the opening one. */
function parseArguments(parser: Parser): Argument[] {
	const callArguments: Argument[] = [];

	parser.index++;

	while (!at(parser, ")") && !at(parser, "end")) {
		callArguments.push(parseArgument(parser));

		if (!accept(parser, ",")) break;
	}

	expectClose(parser, ")");

	return callArguments;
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
			if (startsLabelledLoop(parser)) return parseLabelledLoop(parser);

			parser.index++;

			return { kind: "name", name: textOf(parser, token), start, end };

		case "record":
		case "variant": {
			const type = parseTypePrimary(parser);

			return { kind: "type", type, start, end: previousEnd(parser) };
		}

		case "interface":
			return parseInterface(parser);

		case "move":
			// The interpreter collects garbage, so a closure that takes ownership
			// of its captures behaves as any other closure does.
			parser.index++;

			return (
				(at(parser, "(") ? tryParseFunction(parser) : undefined) ??
				errorNode(parser, "expected a function after move")
			);

		case "if":
			return parseIf(parser);

		case "match":
			return parseMatch(parser);

		case "while":
			return parseWhile(parser, undefined);

		case "for":
			return parseFor(parser, undefined);

		case "return":
			return parseReturn(parser);

		case "break":
			return parseBreak(parser);

		case "continue":
			return parseContinue(parser);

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

/**
 * Parses what starts with an array type: a literal such as `[..]u8 {1, 2}`, or the
 * type on its own, used as a value.
 */
function parseArrayLiteral(parser: Parser): Node {
	const prefix = parseArrayPrefix(parser);

	if (atSameLine(parser, "{")) return parseLiteral(parser, prefix);

	if (prefix.element === undefined) {
		return errorNode(parser, "expected { or the type of the items after an array type");
	}

	const type: TypeNode = {
		kind: "array",
		form: prefix.form === "counted" ? "view" : prefix.form,
		length: prefix.length,
		element: prefix.element
	};

	return { kind: "type", type, start: prefix.start, end: prefix.end };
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

	// In front of a literal the item type may be left out: `[..] {1, 2}`.
	const next = current(parser);
	const element =
		!next.firstOnLine && typeStarts.has(next.kind) ? parseTypePrefix(parser) : undefined;

	return { kind: "array_prefix", form, length, element, start, end: previousEnd(parser) };
}

/** The token kinds a type can start with. */
const typeStarts = new Set<TokenKind>([
	"name",
	"prelude_name",
	"?",
	"!",
	"[",
	"(",
	"record",
	"variant"
]);

/** Parses a type. */
function parseType(parser: Parser): TypeNode {
	const value = parseTypePrefix(parser);

	// `T!E` is a result whose error type is written.
	if (!atSameLine(parser, "!")) return value;

	parser.index++;

	return { kind: "result", value, error: parseTypePrefix(parser) };
}

/** Stands in for a type that is missing, after reporting that it is. */
function missingType(parser: Parser): TypeNode {
	addError(parser, "expected a type");

	return { kind: "named", path: [] };
}

/** Parses a type with the marks that go in front of one: `?`, `!` and array brackets. */
function parseTypePrefix(parser: Parser): TypeNode {
	if (accept(parser, "?")) return { kind: "option", inner: parseTypePrefix(parser) };

	if (accept(parser, "!")) {
		return { kind: "result", value: parseTypePrefix(parser), error: undefined };
	}

	if (!at(parser, "[")) return parseTypePrimary(parser);

	parser.index++;

	let form: "dynamic" | "fixed" | "view" = "view";
	let length: Node | undefined;

	if (accept(parser, "..")) {
		form = "dynamic";
	} else if (!at(parser, "]")) {
		form = "fixed";
		length = parseExpressionNode(parser);
	}

	expectClose(parser, "]");

	return { kind: "array", form, length, element: parseTypePrefix(parser) };
}

/** Parses a type with nothing in front of it, and the calls that build on it. */
function parseTypePrimary(parser: Parser): TypeNode {
	const token = current(parser);
	let type: TypeNode;

	if (token.kind === "name") {
		type = parseTypePath(parser);
	} else if (token.kind === "prelude_name") {
		parser.index++;

		if (!atSameLine(parser, "(")) return missingType(parser);

		type = {
			kind: "call",
			callee: { kind: "prelude_name", name: textOf(parser, token).slice(1) },
			arguments: parseArguments(parser)
		};
	} else if (token.kind === "record") {
		type = parseRecordType(parser);
	} else if (token.kind === "variant") {
		type = parseVariantType(parser);
	} else if (token.kind === "(") {
		type = parseParenthesisedType(parser);
	} else {
		return missingType(parser);
	}

	while (atSameLine(parser, "(")) {
		type = { kind: "call", callee: type, arguments: parseArguments(parser) };
	}

	return type;
}

/** Parses a type's name, and the names after dots. */
function parseTypePath(parser: Parser): TypeNode {
	const path = [textOf(parser, advance(parser))];

	while (at(parser, ".") && peek(parser, 1).kind === "name") {
		parser.index++;
		path.push(textOf(parser, advance(parser)));
	}

	return { kind: "named", path };
}

/**
 * Parses what starts with a parenthesis in a type: a function type when `->` follows
 * the closing parenthesis, and otherwise a type in parentheses.
 */
function parseParenthesisedType(parser: Parser): TypeNode {
	if (!closingParenthesisIsFollowedByArrow(parser)) {
		parser.index++;

		const inner = parseType(parser);
		expectClose(parser, ")");

		return inner;
	}

	const parameters: { name: string | undefined; type: TypeNode }[] = [];

	parser.index++;

	while (!at(parser, ")") && !at(parser, "end")) {
		let name: string | undefined;

		if (accept(parser, "~")) {
			name = at(parser, "name") ? textOf(parser, advance(parser)) : undefined;

			if (name === undefined || !accept(parser, ":")) {
				addError(parser, "expected a name and : after ~");
			}
		}

		parameters.push({ name, type: parseType(parser) });

		if (!accept(parser, ",")) break;
	}

	expectClose(parser, ")");
	accept(parser, "->");

	return { kind: "function", parameters, result: parseType(parser) };
}

/** Whether `->` comes after the parenthesis that closes the one being looked at. */
function closingParenthesisIsFollowedByArrow(parser: Parser): boolean {
	let depth = 0;

	for (let index = parser.index; index < parser.tokens.length; index++) {
		const kind = parser.tokens[index]!.kind;

		if (kind === "(") depth++;
		if (kind === ")") depth--;

		if (depth === 0) return parser.tokens[index + 1]?.kind === "->";
	}

	return false;
}

/** Parses the members of a type definition: `parseMember` for each, between braces. */
function parseMembers<Member>(
	parser: Parser,
	parseMember: (parser: Parser) => Member | undefined
): Member[] {
	const members: Member[] = [];

	if (!accept(parser, "{")) {
		addError(parser, "expected {");

		return members;
	}

	while (!at(parser, "}") && !at(parser, "end")) {
		const member = parseMember(parser);

		if (member === undefined) {
			skipToClosingBrace(parser);

			break;
		}

		members.push(member);

		if (!accept(parser, ",")) break;
	}

	expectClose(parser, "}");

	return members;
}

/** Parses a record type: `record`, then its fields between braces. */
function parseRecordType(parser: Parser): TypeNode {
	const keyword = advance(parser);
	const errorsBefore = parser.errors.length;
	const fields = parseMembers(parser, parseRecordField);

	if (fields.length === 0 && parser.errors.length === errorsBefore) {
		parser.errors.push({
			message: "a record needs at least one field",
			start: keyword.start,
			length: keyword.length
		});
	}

	return { kind: "record", fields };
}

/** Parses one field of a record type: `name: type`, perhaps private, perhaps with a value. */
function parseRecordField(parser: Parser): Field | undefined {
	const isPrivate = accept(parser, "private");

	if (!at(parser, "name")) {
		addError(parser, "expected the name of a field");

		return undefined;
	}

	const name = textOf(parser, advance(parser));

	if (!accept(parser, ":")) {
		addError(parser, "expected : and the type of the field");

		return undefined;
	}

	const type = parseType(parser);
	const initial = accept(parser, "=") ? parseExpressionNode(parser) : undefined;

	return { name, isPrivate, type, initial };
}

/** Parses a variant type: `variant`, a backing type if given, then its tags. */
function parseVariantType(parser: Parser): TypeNode {
	parser.index++;

	let backing: TypeNode | undefined;

	if (accept(parser, "(")) {
		backing = parseType(parser);
		expectClose(parser, ")");
	}

	return { kind: "variant", backing, tags: parseMembers(parser, parseVariantTag) };
}

/** Parses one tag of a variant type: a name, and the type of what it holds if anything. */
function parseVariantTag(parser: Parser): Tag | undefined {
	if (!at(parser, "name")) {
		addError(parser, "expected the name of a tag");

		return undefined;
	}

	const name = textOf(parser, advance(parser));
	const type = accept(parser, ":") ? parseType(parser) : undefined;
	const value = accept(parser, "=") ? parseExpressionNode(parser) : undefined;

	return { name, type, value };
}

/** Reports an interface, which the interpreter does not have, and passes over it. */
function parseInterface(parser: Parser): Node {
	const node = errorNode(parser, "interfaces are not part of the bootstrap subset");

	parser.index++;

	if (accept(parser, "{")) {
		skipToClosingBrace(parser);
		accept(parser, "}");
	}

	return node;
}

/**
 * Parses a function expression if one starts here, and otherwise leaves the parser
 * where it was. A function is a parameter list, perhaps the type it gives back, and
 * then a block, so `(x) { … }` is a function and `(x)` on its own is a value in
 * parentheses.
 */
function tryParseFunction(parser: Parser): Node | undefined {
	const startIndex = parser.index;
	const errorsBefore = parser.errors.length;
	const start = current(parser).start;

	const parameters = tryParseParameters(parser);
	const returnType =
		parameters !== undefined && accept(parser, ":") ? parseType(parser) : undefined;

	if (parameters === undefined || !atSameLine(parser, "{")) {
		// Parameters followed by `:` can only be a function, so what went wrong
		// with it is worth reporting. Anything else was only a guess.
		if (returnType !== undefined) {
			if (parser.errors.length > errorsBefore) {
				return { kind: "error", start, end: previousEnd(parser) };
			}

			return errorNode(parser, "expected { to start the function");
		}

		parser.index = startIndex;
		parser.errors.length = errorsBefore;

		return undefined;
	}

	// A label names a loop of the function it is in, so a function starts with none.
	const outerLabels = parser.labels;
	parser.labels = [];

	const body = parseBlock(parser);

	parser.labels = outerLabels;

	return { kind: "function", parameters, returnType, body, start, end: body.end };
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

		const name = textOf(parser, advance(parser));
		const type = accept(parser, ":") ? parseType(parser) : undefined;

		parameters.push({ name, type, isNamed, qualifiers });

		if (!accept(parser, ",")) break;
	}

	return accept(parser, ")") ? parameters : undefined;
}

/** Whether something can follow a statement here: a new line, or the end of its block. */
function atStatementEnd(parser: Parser): boolean {
	return at(parser, "}") || at(parser, "end") || current(parser).firstOnLine;
}

/** Parses a block: statements between braces, one to a line. */
function parseBlock(parser: Parser): Node {
	const start = advance(parser).start;
	const statements: Node[] = [];

	while (!at(parser, "}") && !at(parser, "end")) {
		const indexBefore = parser.index;
		const errorsBefore = parser.errors.length;

		statements.push(parseStatement(parser));

		// A statement that read nothing would be read again for ever.
		if (parser.index === indexBefore) parser.index++;

		if (atStatementEnd(parser)) continue;

		// What is left on the line of a statement that already has an error is most
		// likely part of the same mistake, so it is passed over without another one.
		if (parser.errors.length === errorsBefore) {
			addError(
				parser,
				"expected a new line before this",
				"put each statement on its own line"
			);
		}

		while (!atStatementEnd(parser)) parser.index++;
	}

	expectClose(parser, "}");

	return { kind: "block", statements, start, end: previousEnd(parser) };
}

/** Parses one statement of a block. */
function parseStatement(parser: Parser): Node {
	const token = current(parser);
	const next = peek(parser, 1).kind;

	if (token.kind === "const" && (next === "if" || next === "for")) {
		addError(parser, `const ${next} is not part of the bootstrap subset`);
		parser.index++;
	}

	switch (current(parser).kind) {
		case "local":
		case "const":
		case "let":
		case "var":
			return parseLocalDeclaration(parser);

		case "defer": {
			parser.index++;

			const body = parseBranch(parser);

			return { kind: "defer", body, start: token.start, end: body.end };
		}

		case "errdefer": {
			parser.index++;

			const binding = acceptBinding(parser);
			const body = parseBranch(parser);

			return { kind: "errdefer", binding, body, start: token.start, end: body.end };
		}

		default:
			return parseExpressionOrAssignment(parser);
	}
}

/**
 * Parses the body of an `if`, a loop, a `catch` or a `defer`: a block when it starts with a
 * brace, and otherwise one expression.
 */
function parseBranch(parser: Parser): Node {
	return at(parser, "{") ? parseBlock(parser) : parseSingleExpression(parser);
}

/** Parses `let`, `var` or `const` in a block, with `local` in front of it if given. */
function parseLocalDeclaration(parser: Parser): Node {
	const start = current(parser).start;
	const isLocal = accept(parser, "local");
	const keyword = current(parser).kind;

	if (keyword !== "const" && keyword !== "let" && keyword !== "var") {
		return errorNode(parser, "expected let, var or const after local");
	}

	parser.index++;

	// `const name (receiver) = …` declares a method, as at the top of a file. A
	// function that builds a type declares the type's methods this way.
	if (keyword === "const" && at(parser, "name") && atSameLineAfter(parser, "(")) {
		const pattern: Pattern = {
			kind: "bind",
			name: textOf(parser, advance(parser)),
			qualifiers: []
		};
		const receiver = parseReceiver(parser);

		return finishDeclaration(parser, { keyword, isLocal, pattern, receiver, start });
	}

	const pattern = tryParsePattern(parser);
	if (pattern === undefined) return errorNode(parser, "expected a name or a pattern");

	return finishDeclaration(parser, {
		keyword,
		isLocal,
		pattern,
		receiver: undefined,
		start
	});
}

/** Parses the `: type` and `= value` that end a declaration, and gives the declaration. */
function finishDeclaration(
	parser: Parser,
	head: {
		keyword: "const" | "let" | "var" | "private" | "override";
		isLocal: boolean;
		pattern: Pattern;
		receiver: Receiver | undefined;
		start: number;
	}
): Node {
	const errorsBefore = parser.errors.length;
	const type = accept(parser, ":") ? parseType(parser) : undefined;

	if (!accept(parser, "=")) {
		// A type that could not be read has already been reported.
		if (parser.errors.length > errorsBefore) {
			return { kind: "error", start: head.start, end: previousEnd(parser) };
		}

		return errorNode(parser, "expected =");
	}

	const value = parseExpressionNode(parser);

	return { kind: "declaration", ...head, type, value, end: value.end };
}

/** Parses a declaration or a test at the top of a file. */
function parseFileDeclaration(parser: Parser): Node {
	const token = current(parser);
	const start = token.start;

	if (token.kind === "test") return parseTest(parser);

	// A variable of the file is `var`, or `private var`, and one name.
	const isVariable =
		token.kind === "var" || (token.kind === "private" && peek(parser, 1).kind === "var");

	if (isVariable) {
		parser.index += token.kind === "private" ? 2 : 1;

		if (!at(parser, "name")) return errorNode(parser, "expected a name");

		const pattern: Pattern = {
			kind: "bind",
			name: textOf(parser, advance(parser)),
			qualifiers: []
		};

		return finishDeclaration(parser, {
			keyword: "var",
			isLocal: false,
			pattern,
			receiver: undefined,
			start
		});
	}

	if (token.kind !== "const" && token.kind !== "private" && token.kind !== "override") {
		return errorNode(
			parser,
			"expected a declaration or a test",
			"the top of a file holds only declarations and tests; code that runs goes inside a function"
		);
	}

	const keyword = token.kind;
	parser.index++;

	// `const name (receiver) = …` declares a method or an associated function.
	if (at(parser, "name") && peek(parser, 1).kind === "(") {
		const pattern: Pattern = {
			kind: "bind",
			name: textOf(parser, advance(parser)),
			qualifiers: []
		};
		const receiver = parseReceiver(parser);

		return finishDeclaration(parser, {
			keyword,
			isLocal: false,
			pattern,
			receiver,
			start
		});
	}

	const pattern = tryParsePattern(parser);
	if (pattern === undefined) return errorNode(parser, "expected a name or a pattern");

	return finishDeclaration(parser, {
		keyword,
		isLocal: false,
		pattern,
		receiver: undefined,
		start
	});
}

/** Parses what a method is declared on: `(self)`, `(var self)`, or `(type)`. */
function parseReceiver(parser: Parser): Receiver {
	parser.index++;

	const token = current(parser);
	const qualifier =
		token.kind === "var" || token.kind === "move" ? token.kind : undefined;
	if (qualifier !== undefined) parser.index++;

	let receiver: Receiver;

	if (accept(parser, "self")) {
		const type = accept(parser, ":") ? parseType(parser) : undefined;

		receiver = { kind: "self", qualifier, type };
	} else {
		receiver = { kind: "type", type: parseType(parser) };
	}

	expectClose(parser, ")");

	return receiver;
}

/** Parses a test: `test`, its description, and its block. */
function parseTest(parser: Parser): Node {
	const start = advance(parser).start;

	if (!at(parser, "string_start")) {
		return errorNode(parser, "expected the description of the test, in quotes");
	}

	const description = parseString(parser);
	const name =
		description.kind === "string"
			? description.parts.filter((part) => typeof part === "string").join("")
			: "";

	if (!at(parser, "{")) return errorNode(parser, "expected { to start the test");

	const body = parseBlock(parser);

	return { kind: "test", name, body, start, end: body.end };
}

/** Skips to the next line that starts a declaration or a test, or to the end. */
function skipToFileDeclaration(parser: Parser) {
	while (!at(parser, "end")) {
		const token = current(parser);
		if (token.firstOnLine && fileDeclarationStarts.has(token.kind)) return;

		parser.index++;
	}
}

/** Parses the test in the parentheses of an `if` or a `while`. */
function parseCondition(parser: Parser): Condition {
	if (!accept(parser, "(")) addError(parser, "expected (");

	// A pattern followed by `=` is a pattern condition; anything else is a value.
	const startIndex = parser.index;
	const pattern = tryParsePattern(parser);
	const isPatternCondition = pattern !== undefined && accept(parser, "=");

	if (!isPatternCondition) parser.index = startIndex;

	const value = parseExpressionNode(parser);
	expectClose(parser, ")");

	return { pattern: isPatternCondition ? pattern : undefined, value };
}

/** Parses an `if`, and the `else` that may follow it on the same or the next line. */
function parseIf(parser: Parser): Node {
	const start = advance(parser).start;
	const condition = parseCondition(parser);
	const then = parseBranch(parser);

	let otherwise: Node | undefined;

	if (accept(parser, "else")) {
		otherwise = at(parser, "if") ? parseIf(parser) : parseBranch(parser);
	}

	return { kind: "if", condition, then, otherwise, start, end: previousEnd(parser) };
}

/** Whether a loop with a label starts here: `name: while` or `name: for`. */
function startsLabelledLoop(parser: Parser): boolean {
	const loop = peek(parser, 2).kind;

	return peek(parser, 1).kind === ":" && (loop === "while" || loop === "for");
}

/** Parses a loop that has a label in front of it. */
function parseLabelledLoop(parser: Parser): Node {
	const label = textOf(parser, advance(parser));
	parser.index++;

	return at(parser, "while") ? parseWhile(parser, label) : parseFor(parser, label);
}

/** Parses the body of a loop, during which its label can be named by `break`. */
function parseLoopBody(parser: Parser, label: string | undefined): Node {
	if (label !== undefined) parser.labels.push(label);

	const body = parseBranch(parser);

	if (label !== undefined) parser.labels.pop();

	return body;
}

/** Parses a `while` loop. */
function parseWhile(parser: Parser, label: string | undefined): Node {
	const start = advance(parser).start;
	const condition = parseCondition(parser);
	const body = parseLoopBody(parser, label);

	return { kind: "while", label, condition, body, start, end: body.end };
}

/** Parses a `for` loop: `for (pattern in items)`, or `for (items)` to only repeat. */
function parseFor(parser: Parser, label: string | undefined): Node {
	const start = advance(parser).start;

	if (!accept(parser, "(")) addError(parser, "expected (");

	const startIndex = parser.index;
	let pattern = tryParsePattern(parser);

	if (pattern === undefined || !accept(parser, "in")) {
		parser.index = startIndex;
		pattern = undefined;
	}

	const iterable = parseExpressionNode(parser);
	expectClose(parser, ")");

	const body = parseLoopBody(parser, label);

	return { kind: "for", label, pattern, iterable, body, start, end: body.end };
}

/** Whether a value follows on the same line, as after `return` or `break`. */
function valueFollows(parser: Parser): boolean {
	const token = current(parser);

	return !token.firstOnLine && expressionStarts.has(token.kind);
}

/** Parses `return`, with its value if one follows on the same line. */
function parseReturn(parser: Parser): Node {
	const start = advance(parser).start;
	const value = valueFollows(parser) ? parseExpressionNode(parser) : undefined;

	return { kind: "return", value, start, end: previousEnd(parser) };
}

/** Reads the label after `break` or `continue`: a name that a loop around it has. */
function acceptLabel(parser: Parser): string | undefined {
	const token = current(parser);
	const isLabel =
		token.kind === "name" &&
		!token.firstOnLine &&
		parser.labels.includes(textOf(parser, token));

	if (!isLabel) return undefined;

	parser.index++;

	return textOf(parser, token);
}

/** Parses `break`, with the label and the value it may have. */
function parseBreak(parser: Parser): Node {
	const start = advance(parser).start;
	const label = acceptLabel(parser);
	const value = valueFollows(parser) ? parseExpressionNode(parser) : undefined;

	return { kind: "break", label, value, start, end: previousEnd(parser) };
}

/** Parses `continue`, with the label it may have. */
function parseContinue(parser: Parser): Node {
	const start = advance(parser).start;
	const label = acceptLabel(parser);

	return { kind: "continue", label, start, end: previousEnd(parser) };
}

/** Parses a `match`: the value in its parentheses, then its arms between braces. */
function parseMatch(parser: Parser): Node {
	const start = advance(parser).start;

	if (!accept(parser, "(")) addError(parser, "expected (");

	const subject = parseExpressionNode(parser);
	expectClose(parser, ")");

	if (!accept(parser, "{")) return errorNode(parser, "expected { to start the arms");

	const arms: Arm[] = [];

	while (!at(parser, "}") && !at(parser, "end")) {
		const arm = parseArm(parser);

		if (arm === undefined) {
			skipToClosingBrace(parser);

			break;
		}

		arms.push(arm);

		if (!accept(parser, ",")) break;
	}

	expectClose(parser, "}");

	return { kind: "match", subject, arms, start, end: previousEnd(parser) };
}

/** Parses one arm of a match, or reports what is wrong with it and gives nothing. */
function parseArm(parser: Parser): Arm | undefined {
	let pattern: Pattern | undefined;

	if (!accept(parser, "else")) {
		pattern = tryParsePattern(parser);

		if (pattern === undefined) {
			addError(parser, "expected a pattern");

			return undefined;
		}
	}

	const guard = accept(parser, "if") ? parseExpressionNode(parser) : undefined;

	if (!accept(parser, "=>")) {
		addError(parser, "expected =>");

		return undefined;
	}

	return { pattern, guard, body: parseArmBody(parser) };
}

/**
 * Parses what follows `=>`. Braces here are a data literal when they hold a comma at
 * their top level, and a block otherwise.
 */
function parseArmBody(parser: Parser): Node {
	if (!at(parser, "{")) return parseSingleExpression(parser);

	return bracesHoldComma(parser) ? parseLiteral(parser, undefined) : parseBlock(parser);
}

/** Whether the braces that start here have a comma directly inside them. */
function bracesHoldComma(parser: Parser): boolean {
	const opening = new Set<TokenKind>(["(", "[", "{", "interpolation_start"]);
	const closing = new Set<TokenKind>([")", "]", "}", "interpolation_end"]);
	let depth = 0;

	for (let index = parser.index; index < parser.tokens.length; index++) {
		const kind = parser.tokens[index]!.kind;

		if (opening.has(kind)) depth++;
		if (closing.has(kind)) depth--;

		if (depth === 0) return false;
		if (depth === 1 && kind === ",") return true;
	}

	return false;
}

/**
 * Parses a pattern if one starts here. It reports nothing: when what is here is not a
 * pattern it gives nothing, and the caller decides whether that is a mistake, since a
 * pattern is often tried first where a value may stand instead.
 */
function tryParsePattern(parser: Parser): Pattern | undefined {
	let left = tryParseAlternatives(parser);

	while (left !== undefined && accept(parser, "as")) {
		const right = tryParseAlternatives(parser);
		if (right === undefined) return undefined;

		left = { kind: "as", left, right };
	}

	return left;
}

/** Parses patterns joined by `or`. */
function tryParseAlternatives(parser: Parser): Pattern | undefined {
	const first = tryParseSimplePattern(parser);
	if (first === undefined || !at(parser, "or")) return first;

	const options = [first];

	while (accept(parser, "or")) {
		const option = tryParseSimplePattern(parser);
		if (option === undefined) return undefined;

		options.push(option);
	}

	return { kind: "alternatives", options };
}

/** Parses a pattern with no `or` or `as` outside it. */
function tryParseSimplePattern(parser: Parser): Pattern | undefined {
	const qualifiers: ("var" | "local")[] = [];

	while (at(parser, "var") || at(parser, "local")) {
		qualifiers.push(advance(parser).kind as "var" | "local");
	}

	const token = current(parser);

	if (token.kind === "{") {
		if (qualifiers.length > 1) return undefined;

		return tryParseCollectionPattern(parser, qualifiers[0]);
	}

	if (token.kind === "name") {
		const name = textOf(parser, advance(parser));

		if (name === "_") return qualifiers.length === 0 ? { kind: "wildcard" } : undefined;

		const isTag = at(parser, ".") || atSameLine(parser, "(");
		if (!isTag) return { kind: "bind", name, qualifiers };

		return qualifiers.length === 0 ? tryParseTagPattern(parser, name) : undefined;
	}

	if (qualifiers.length > 0) return undefined;

	if (token.kind === "(") {
		parser.index++;

		const inner = tryParsePattern(parser);

		return inner !== undefined && accept(parser, ")") ? inner : undefined;
	}

	return tryParseLiteralPattern(parser);
}

/** Parses the rest of a tag pattern: the names after dots, then what it holds. */
function tryParseTagPattern(parser: Parser, firstName: string): Pattern | undefined {
	const path = [firstName];

	while (accept(parser, ".")) {
		if (!at(parser, "name")) return undefined;

		path.push(textOf(parser, advance(parser)));
	}

	if (!atSameLine(parser, "(")) return { kind: "tag", path, payload: undefined };

	parser.index++;

	const payload = tryParsePattern(parser);
	if (payload === undefined || !accept(parser, ")")) return undefined;

	return { kind: "tag", path, payload };
}

/** Parses a record or array pattern: patterns between braces. */
function tryParseCollectionPattern(
	parser: Parser,
	qualifier: "var" | "local" | undefined
): Pattern | undefined {
	const items: Pattern[] = [];

	parser.index++;

	while (!at(parser, "}")) {
		const item = tryParsePattern(parser);
		if (item === undefined) return undefined;

		items.push(item);

		if (!accept(parser, ",")) break;
	}

	return accept(parser, "}") ? { kind: "collection", qualifier, items } : undefined;
}

/** Parses a literal used as a pattern, or a range of literals. */
function tryParseLiteralPattern(parser: Parser): Pattern | undefined {
	const from = atRangeOperator(parser) ? undefined : tryParsePatternLiteral(parser);
	if (from === undefined && !atRangeOperator(parser)) return undefined;

	if (!atRangeOperator(parser)) return { kind: "value", value: from! };

	const isInclusive = advance(parser).kind === "..=";
	const to = literalStarts.has(current(parser).kind)
		? tryParsePatternLiteral(parser)
		: undefined;

	return { kind: "range", from, to, isInclusive };
}

/** Parses one literal of a pattern: a number, perhaps negative, a rune, a string or a boolean. */
function tryParsePatternLiteral(parser: Parser): Node | undefined {
	const token = current(parser);
	if (!literalStarts.has(token.kind)) return undefined;

	if (token.kind !== "-") return parsePrimary(parser);

	const next = peek(parser, 1).kind;
	if (next !== "integer" && next !== "float") return undefined;

	parser.index++;

	const operand = parsePrimary(parser);

	return { kind: "unary", operator: "-", operand, start: token.start, end: operand.end };
}
