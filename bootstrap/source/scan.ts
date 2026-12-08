/**
 * The scanner: turns the text of a Ruka file into tokens, following the lexical
 * grammar in docs/grammar.md.
 *
 * It never stops at a mistake. It records the error and carries on, so one run reports
 * every scan error in a file. Positions count the units of a JavaScript string, which
 * is enough for this interpreter; the real compiler counts bytes.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import {
	keywords,
	operators,
	type SourceError,
	type Token,
	type TokenKind
} from "./syntax.ts";

/**
 * Where the scanner is, apart from its position. Text inside a string is read by
 * different rules from code, and code inside a string's braces ends at the brace that
 * closes it, so the scanner keeps a stack of what it is inside.
 */
type Context =
	| { kind: "string" }
	| {
			kind: "multiline";
			/** Whether the scanner is partway through a line of the string. */
			insideLine: boolean;
			/** Whether a line of text has been read, so the next is joined by a break. */
			hasLine: boolean;
	  }
	| {
			kind: "interpolation";
			/** How many braces the code has opened and not closed. */
			openBraces: number;
	  };

/** Everything the scanner changes as it goes. */
type Scanner = {
	source: string;
	position: number;
	tokens: Token[];
	errors: SourceError[];
	contexts: Context[];
	/** Whether a token has yet to be found on the current line. */
	lineIsEmpty: boolean;
};

const keywordSet = new Set<string>(keywords);

/** The escapes of one character: the letter after the backslash, and what it stands for. */
const simpleEscapes = new Map([
	["n", "\n"],
	["t", "\t"],
	["r", "\r"],
	["\\", "\\"],
	["'", "'"],
	['"', '"'],
	["0", "\0"]
]);

/** Turns source text into tokens, the last of which is always `end`. */
export function scan(source: string): { tokens: Token[]; errors: SourceError[] } {
	const scanner: Scanner = {
		source,
		position: 0,
		tokens: [],
		errors: [],
		contexts: [],
		lineIsEmpty: true
	};

	while (scanner.position < source.length) {
		const context = scanner.contexts.at(-1);

		if (context?.kind === "string") {
			scanStringText(scanner);
		} else if (context?.kind === "multiline") {
			scanMultilineText(scanner, context);
		} else {
			scanCode(scanner);
		}
	}

	reportUnclosed(scanner);
	addToken(scanner, "end", scanner.position);

	return { tokens: scanner.tokens, errors: scanner.errors };
}

/**
 * Reads the escape that starts at `position`, which holds a backslash. Gives how long
 * it is and the text it stands for, or nothing when it is not an escape. `\{` and `\}`
 * are escapes only inside a string.
 */
export function readEscape(
	source: string,
	position: number,
	insideString: boolean
): { length: number; value: string } | undefined {
	const letter = source[position + 1];
	if (letter === undefined) return undefined;

	const simple = simpleEscapes.get(letter);
	if (simple !== undefined) return { length: 2, value: simple };

	if (insideString && (letter === "{" || letter === "}")) {
		return { length: 2, value: letter };
	}

	const unicode = /^\\u\{([0-9a-fA-F]{1,6})\}/.exec(
		source.slice(position, position + 10)
	);
	if (unicode === null) return undefined;

	const codePoint = parseInt(unicode[1]!, 16);
	const isSurrogate = codePoint >= 0xd800 && codePoint <= 0xdfff;
	if (codePoint > 0x10ffff || isSurrogate) return undefined;

	return { length: unicode[0].length, value: String.fromCodePoint(codePoint) };
}

/** Adds a token that runs from `start` to the scanner's position. */
function addToken(scanner: Scanner, kind: TokenKind, start: number) {
	scanner.tokens.push({
		kind,
		start,
		length: scanner.position - start,
		firstOnLine: scanner.lineIsEmpty
	});

	scanner.lineIsEmpty = false;
}

/** Records an error about the text from `start` to `end`. */
function addError(scanner: Scanner, message: string, start: number, end: number) {
	scanner.errors.push({ message, start, length: end - start });
}

/** Whether `character` can start a name. */
function isLetter(character: string | undefined): boolean {
	return character !== undefined && /[a-zA-Z_]/.test(character);
}

/** Whether `character` is a decimal digit. */
function isDigit(character: string | undefined): boolean {
	return character !== undefined && character >= "0" && character <= "9";
}

/** Reads one token of code, or skips the space or comment in front of it. */
function scanCode(scanner: Scanner) {
	const { source } = scanner;
	const start = scanner.position;
	const character = source[start]!;

	if (character === "\n") {
		scanLineBreak(scanner);

		return;
	}

	if (character === " " || character === "\t" || character === "\r") {
		scanner.position++;

		return;
	}

	if (source.startsWith("//", start)) {
		const lineEnd = source.indexOf("\n", start);
		scanner.position = lineEnd === -1 ? source.length : lineEnd;

		return;
	}

	if (source.startsWith("/*", start)) {
		scanBlockComment(scanner);

		return;
	}

	if (isLetter(character)) {
		scanName(scanner);

		return;
	}

	if (isDigit(character)) {
		scanNumber(scanner);

		return;
	}

	if (character === "@") {
		scanPreludeName(scanner);

		return;
	}

	if (character === "'") {
		scanRune(scanner);

		return;
	}

	if (character === '"') {
		scanner.position++;
		addToken(scanner, "string_start", start);
		scanner.contexts.push({ kind: "string" });

		return;
	}

	if (source.startsWith('|"', start)) {
		scanMultilineStart(scanner);

		return;
	}

	scanOperator(scanner);
}

/**
 * Passes a line break in code. Code inside a string's braces has to close on the line
 * it opened on, so a line break there ends the string with an error.
 */
function scanLineBreak(scanner: Scanner) {
	if (scanner.contexts.at(-1)?.kind === "interpolation") {
		addError(scanner, "this string is not closed", scanner.position, scanner.position);
		scanner.contexts.length = 0;
	}

	scanner.position++;
	scanner.lineIsEmpty = true;
}

/** Skips a block comment, and the block comments inside it. */
function scanBlockComment(scanner: Scanner) {
	const { source } = scanner;
	const start = scanner.position;
	let depth = 0;

	while (scanner.position < source.length) {
		if (source.startsWith("/*", scanner.position)) {
			depth++;
			scanner.position += 2;
		} else if (source.startsWith("*/", scanner.position)) {
			depth--;
			scanner.position += 2;

			if (depth === 0) return;
		} else {
			if (source[scanner.position] === "\n") scanner.lineIsEmpty = true;

			scanner.position++;
		}
	}

	addError(scanner, "this comment is not closed", start, start + 2);
}

/** Reads a name or a keyword. */
function scanName(scanner: Scanner) {
	const { source } = scanner;
	const start = scanner.position;

	while (isLetter(source[scanner.position]) || isDigit(source[scanner.position])) {
		scanner.position++;
	}

	const text = source.slice(start, scanner.position);
	const kind = keywordSet.has(text) ? (text as TokenKind) : "name";

	addToken(scanner, kind, start);
}

/** Reads a prelude name: `@` and the name directly after it. */
function scanPreludeName(scanner: Scanner) {
	const { source } = scanner;
	const start = scanner.position;

	scanner.position++;

	if (!isLetter(source[scanner.position])) {
		addError(scanner, "expected a name after @", start, scanner.position);

		return;
	}

	while (isLetter(source[scanner.position]) || isDigit(source[scanner.position])) {
		scanner.position++;
	}

	addToken(scanner, "prelude_name", start);
}

/**
 * Passes a run of digits in which single underscores may sit between two digits.
 * Gives whether there was at least one digit.
 */
function scanDigits(scanner: Scanner, isDigitOfBase: (character: string) => boolean) {
	const { source } = scanner;
	const start = scanner.position;

	while (scanner.position < source.length) {
		const character = source[scanner.position]!;
		const next = source[scanner.position + 1];
		const isSeparator =
			character === "_" &&
			scanner.position > start &&
			next !== undefined &&
			isDigitOfBase(next);

		if (!isDigitOfBase(character) && !isSeparator) break;

		scanner.position++;
	}

	return scanner.position > start;
}

/** Reads an integer or a float. */
function scanNumber(scanner: Scanner) {
	const { source } = scanner;
	const start = scanner.position;
	const prefix = source.slice(start, start + 2);

	let kind: TokenKind = "integer";
	let isValid = true;

	if (prefix === "0x") {
		scanner.position += 2;
		isValid = scanDigits(scanner, (character) => /[0-9a-fA-F]/.test(character));
	} else if (prefix === "0o") {
		scanner.position += 2;
		isValid = scanDigits(scanner, (character) => /[0-7]/.test(character));
	} else if (prefix === "0b") {
		scanner.position += 2;
		isValid = scanDigits(scanner, (character) => character === "0" || character === "1");
	} else {
		scanDigits(scanner, isDigit);

		// A dot is a fraction only with a digit after it: `0..10` is a range and
		// `1.max` is a method.
		if (source[scanner.position] === "." && isDigit(source[scanner.position + 1])) {
			kind = "float";
			scanner.position++;
			scanDigits(scanner, isDigit);
		}

		if (startsExponent(source, scanner.position)) {
			kind = "float";
			scanner.position++;

			if (source[scanner.position] === "+" || source[scanner.position] === "-") {
				scanner.position++;
			}

			scanDigits(scanner, isDigit);
		}
	}

	// Anything that could continue a name or number here is part of a malformed one.
	const end = scanner.position;

	while (isLetter(source[scanner.position]) || isDigit(source[scanner.position])) {
		scanner.position++;
	}

	if (!isValid || scanner.position > end) {
		addError(scanner, "this is not a number", start, scanner.position);
	}

	addToken(scanner, kind, start);
}

/** Whether an exponent starts at `position`: `e`, an optional sign, and a digit. */
function startsExponent(source: string, position: number): boolean {
	const letter = source[position];
	if (letter !== "e" && letter !== "E") return false;

	const sign = source[position + 1];
	const hasSign = sign === "+" || sign === "-";

	return isDigit(source[position + (hasSign ? 2 : 1)]);
}

/** Reads a rune: one character or one escape between single quotes. */
function scanRune(scanner: Scanner) {
	const { source } = scanner;
	const start = scanner.position;

	scanner.position++;

	let characterCount = 0;
	let hasBadEscape = false;

	while (scanner.position < source.length) {
		const character = source[scanner.position]!;
		if (character === "'" || character === "\n") break;

		if (character === "\\") {
			const escape = readEscape(source, scanner.position, false);
			if (escape === undefined) hasBadEscape = true;

			// A bad escape is passed as the backslash and the character after it,
			// so that `'\''` style text does not end the rune early.
			scanner.position += escape?.length ?? 2;
		} else {
			scanner.position += String.fromCodePoint(
				source.codePointAt(scanner.position)!
			).length;
		}

		characterCount++;
	}

	if (source[scanner.position] !== "'") {
		addError(scanner, "this rune is not closed", start, scanner.position);
		addToken(scanner, "rune", start);

		return;
	}

	scanner.position++;

	if (hasBadEscape) {
		addError(scanner, "this is not an escape", start, scanner.position);
	} else if (characterCount !== 1) {
		addError(scanner, "a rune holds exactly one character", start, scanner.position);
	}

	addToken(scanner, "rune", start);
}

/** Reads an operator or a piece of punctuation, keeping count of a string's braces. */
function scanOperator(scanner: Scanner) {
	const { source } = scanner;
	const start = scanner.position;
	const operator = operators.find((candidate) => source.startsWith(candidate, start));

	if (operator === undefined) {
		const character = String.fromCodePoint(source.codePointAt(start)!);

		scanner.position += character.length;
		addError(scanner, `unexpected character: ${character}`, start, scanner.position);

		return;
	}

	scanner.position += operator.length;

	const context = scanner.contexts.at(-1);

	if (context?.kind === "interpolation") {
		if (operator === "}" && context.openBraces === 0) {
			addToken(scanner, "interpolation_end", start);
			scanner.contexts.pop();

			return;
		}

		if (operator === "{") context.openBraces++;
		if (operator === "}") context.openBraces--;
	}

	addToken(scanner, operator, start);
}

/**
 * Reads text inside a string up to something that is not text: the end of the string,
 * the start of interpolated code, or the end of the line. Gives the token for the text
 * if there was any.
 */
function scanText(scanner: Scanner, endsAtQuote: boolean) {
	const { source } = scanner;
	const start = scanner.position;

	while (scanner.position < source.length) {
		const character = source[scanner.position]!;

		if (character === "\n" || character === "{") break;
		if (character === '"' && endsAtQuote) break;

		// A file saved with Windows line endings has a carriage return before each
		// line break, which is part of the break and not of the text.
		if (character === "\r" && source[scanner.position + 1] === "\n") break;

		if (character === "\\") {
			const escape = readEscape(source, scanner.position, true);

			if (escape === undefined) {
				addError(
					scanner,
					"this is not an escape",
					scanner.position,
					scanner.position + 2
				);
			}

			scanner.position += escape?.length ?? 2;

			continue;
		}

		if (character === "}") {
			addError(
				scanner,
				"write \\} for a brace in a string",
				scanner.position,
				scanner.position + 1
			);
		}

		scanner.position++;
	}

	scanner.position = Math.min(scanner.position, source.length);

	if (scanner.position > start) addToken(scanner, "string_text", start);
}

/** Starts the code inside a string's braces. */
function scanInterpolationStart(scanner: Scanner) {
	const start = scanner.position;

	scanner.position++;
	addToken(scanner, "interpolation_start", start);
	scanner.contexts.push({ kind: "interpolation", openBraces: 0 });
}

/** Reads the next part of an ordinary string. */
function scanStringText(scanner: Scanner) {
	const { source } = scanner;

	scanText(scanner, true);

	const start = scanner.position;
	const character = source[start];

	if (character === '"') {
		scanner.position++;
		addToken(scanner, "string_end", start);
		scanner.contexts.pop();
	} else if (character === "{") {
		scanInterpolationStart(scanner);
	} else {
		addError(scanner, "this string is not closed", start, start);
		scanner.contexts.pop();
	}
}

/** Reads the `|"` that opens a multiline string. Its text starts on the next line. */
function scanMultilineStart(scanner: Scanner) {
	const { source } = scanner;
	const start = scanner.position;

	scanner.position += 2;
	addToken(scanner, "multiline_start", start);

	const lineEnd = source.indexOf("\n", scanner.position);
	const restEnd = lineEnd === -1 ? source.length : lineEnd;

	if (source.slice(scanner.position, restEnd).trim() !== "") {
		addError(
			scanner,
			"the text of a multiline string starts on the next line",
			scanner.position,
			restEnd
		);
	}

	scanner.position = restEnd;
	scanner.contexts.push({
		kind: "multiline",
		insideLine: false,
		hasLine: false
	});
}

/**
 * Reads the next part of a multiline string. Each of its lines starts with a bar, and
 * a line that starts with `|"` closes it. The line break between two lines of text is
 * given as text of its own, once the second line is known to exist.
 */
function scanMultilineText(
	scanner: Scanner,
	context: Extract<Context, { kind: "multiline" }>
) {
	const { source } = scanner;

	if (context.insideLine) {
		scanText(scanner, false);

		if (source[scanner.position] === "{") {
			scanInterpolationStart(scanner);
		} else {
			context.insideLine = false;
		}

		return;
	}

	// At the end of a line: step over the line break and the next line's indentation.
	if (source[scanner.position] === "\r") scanner.position++;

	const lineBreak = scanner.position;

	if (source[scanner.position] === "\n") {
		scanner.position++;
		scanner.lineIsEmpty = true;
	}

	while (source[scanner.position] === " " || source[scanner.position] === "\t") {
		scanner.position++;
	}

	const start = scanner.position;

	if (source.startsWith('|"', start)) {
		scanner.position += 2;
		addToken(scanner, "multiline_end", start);
		scanner.contexts.pop();

		return;
	}

	if (source[start] !== "|") {
		addError(scanner, "this multiline string is not closed", start, start);
		scanner.contexts.pop();

		return;
	}

	if (context.hasLine) {
		scanner.tokens.push({
			kind: "string_text",
			start: lineBreak,
			length: 1,
			firstOnLine: false
		});
	}

	scanner.position++;

	// One space after the bar belongs to the bar, not to the text.
	if (source[scanner.position] === " ") scanner.position++;

	context.insideLine = true;
	context.hasLine = true;
}

/** Reports whatever was still open when the text ran out. */
function reportUnclosed(scanner: Scanner) {
	const context = scanner.contexts.at(-1);
	if (context === undefined) return;

	const message =
		context.kind === "multiline"
			? "this multiline string is not closed"
			: "this string is not closed";

	addError(scanner, message, scanner.position, scanner.position);
	scanner.contexts.length = 0;
}
