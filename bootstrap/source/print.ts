/**
 * Prints a syntax tree as short text, one pair of parentheses to a node. The parser's
 * tests compare this text with what they expect, and it is what to read when a
 * program is parsed differently from how it looks.
 *
 * Author: dwclake
 * Created: 2026-12-06
 */

import type {
	Argument,
	Arm,
	ArrayPrefix,
	Condition,
	Item,
	Node,
	Parameter,
	Pattern,
	Receiver,
	TypeNode
} from "./syntax.ts";

/** The text of a node and everything beneath it. */
export function print(node: Node): string {
	switch (node.kind) {
		case "integer":
		case "float":
			return node.text;

		case "boolean":
			return String(node.value);

		case "rune":
			return `'${node.value}'`;

		case "string":
			return printString(node.parts);

		case "name":
			return node.name;

		case "self":
			return "self";

		case "prelude_name":
			return `@${node.name}`;

		case "unary":
			return `(${node.operator} ${print(node.operand)})`;

		case "binary":
			return `(${node.operator} ${print(node.left)} ${print(node.right)})`;

		case "range": {
			const operator = node.isInclusive ? "..=" : "..";
			const from = node.from === undefined ? "_" : print(node.from);
			const to = node.to === undefined ? "_" : print(node.to);

			return `(${operator} ${from} ${to})`;
		}

		case "catch": {
			const binding = node.binding === undefined ? "" : ` as ${node.binding}`;

			return `(catch ${print(node.operand)}${binding} ${print(node.body)})`;
		}

		case "call": {
			const parts = [print(node.callee), ...node.arguments.map(printArgument)];
			if (node.trailing !== undefined) parts.push(print(node.trailing));

			return `(call ${parts.join(" ")})`;
		}

		case "field":
			return `(. ${print(node.target)} ${node.name})`;

		case "index":
			return `(index ${print(node.target)} ${print(node.index)})`;

		case "propagate":
			return `(? ${print(node.operand)})`;

		case "unwrap":
			return `(! ${print(node.operand)})`;

		case "literal": {
			const type = node.type === undefined ? "" : `<${printLiteralType(node.type)}>`;
			const items = node.items.map((item) => ` ${printItem(item)}`).join("");

			return `(literal${type}${items})`;
		}

		case "function": {
			const parameters = node.parameters.map(printParameter).join(", ");
			const returnType =
				node.returnType === undefined ? "" : `: ${printType(node.returnType)}`;

			return `(fn (${parameters})${returnType}${printStatements(node.body)})`;
		}

		case "type":
			return printType(node.type);

		case "block":
			return `(block${printStatements(node)})`;

		case "declaration": {
			const local = node.isLocal ? "local " : "";
			const receiver =
				node.receiver === undefined ? "" : `[${printReceiver(node.receiver)}]`;
			const pattern = printPattern(node.pattern);
			const type = node.type === undefined ? "" : `: ${printType(node.type)}`;

			return `(${local}${node.keyword} ${pattern}${receiver}${type} ${print(node.value)})`;
		}

		case "assignment":
			return `(= ${print(node.target)} ${print(node.value)})`;

		case "defer":
			return `(defer ${print(node.body)})`;

		case "errdefer": {
			const binding = node.binding === undefined ? "" : ` as ${node.binding}`;

			return `(errdefer${binding} ${print(node.body)})`;
		}

		case "if": {
			const otherwise = node.otherwise === undefined ? "" : ` ${print(node.otherwise)}`;

			return `(if ${printCondition(node.condition)} ${print(node.then)}${otherwise})`;
		}

		case "while":
			return `(while${printLabel(node.label, "")} ${printCondition(node.condition)} ${print(node.body)})`;

		case "for": {
			const pattern = node.pattern === undefined ? "" : `${printPattern(node.pattern)} `;
			const head = `(in ${pattern}${print(node.iterable)})`;

			return `(for${printLabel(node.label, "")} ${head} ${print(node.body)})`;
		}

		case "return":
			return node.value === undefined ? "(return)" : `(return ${print(node.value)})`;

		case "break": {
			const value = node.value === undefined ? "" : ` ${print(node.value)}`;

			return `(break${printLabel(node.label, " ")}${value})`;
		}

		case "continue":
			return `(continue${printLabel(node.label, " ")})`;

		case "match":
			return `(match ${print(node.subject)}${node.arms.map(printArm).join("")})`;

		case "test":
			return `(test ${JSON.stringify(node.name)}${printStatements(node.body)})`;

		case "file":
			return node.declarations.map(print).join("\n");

		case "error":
			return "<error>";
	}
}

/** The statements of a block, each with a space in front, or nothing for another node. */
function printStatements(node: Node): string {
	if (node.kind !== "block") return ` ${print(node)}`;

	return node.statements.map((statement) => ` ${print(statement)}`).join("");
}

/** A string: just its text when it is plain, otherwise its parts in turn. */
function printString(parts: (string | Node)[]): string {
	const isPlain = parts.every((part) => typeof part === "string");
	if (isPlain) return JSON.stringify(parts.join(""));

	const printed = parts.map((part) =>
		typeof part === "string" ? JSON.stringify(part) : print(part)
	);

	return `(string ${printed.join(" ")})`;
}

/** An argument, with its name or its mode when it has one. */
function printArgument(argument: Argument): string {
	const value = print(argument.value);

	if (argument.name !== undefined) return `${argument.name}=${value}`;
	if (argument.mode !== undefined) return `(${argument.mode} ${value})`;

	return value;
}

/** An item of a literal, with its field name when it has one. */
function printItem(item: Item): string {
	const value = print(item.value);

	return item.name === undefined ? value : `${item.name}=${value}`;
}

/** A parameter as it is written: its qualifiers, its name, and its type if it has one. */
function printParameter(parameter: Parameter): string {
	const name = parameter.isNamed ? `~${parameter.name}` : parameter.name;
	const type = parameter.type === undefined ? "" : `: ${printType(parameter.type)}`;

	return [...parameter.qualifiers, name].join(" ") + type;
}

/** The type in front of a literal. */
function printLiteralType(type: Node | ArrayPrefix): string {
	if (type.kind !== "array_prefix") return print(type);

	const element = type.element === undefined ? "" : printType(type.element);

	if (type.form === "dynamic") return `[..]${element}`;
	if (type.length === undefined) return `[]${element}`;

	return `[${print(type.length)}]${element}`;
}

/** A type, written much as it is in source. */
export function printType(type: TypeNode): string {
	switch (type.kind) {
		case "named":
			return type.path.join(".");

		case "call": {
			const callee =
				type.callee.kind === "prelude_name"
					? `@${type.callee.name}`
					: printType(type.callee);

			return `${callee}(${type.arguments.map(printArgument).join(", ")})`;
		}

		case "option":
			return `?${printType(type.inner)}`;

		case "result":
			return type.error === undefined
				? `!${printType(type.value)}`
				: `${printType(type.value)}!${printType(type.error)}`;

		case "array": {
			const element = printType(type.element);

			if (type.form === "dynamic") return `[..]${element}`;
			if (type.length === undefined) return `[]${element}`;

			return `[${print(type.length)}]${element}`;
		}

		case "function": {
			const parameters = type.parameters.map((parameter) =>
				parameter.name === undefined
					? printType(parameter.type)
					: `~${parameter.name}: ${printType(parameter.type)}`
			);

			return `(${parameters.join(", ")}) -> ${printType(type.result)}`;
		}

		case "record": {
			const fields = type.fields.map((field) => {
				const visibility = field.isPrivate ? "private " : "";
				const initial = field.initial === undefined ? "" : ` = ${print(field.initial)}`;

				return `${visibility}${field.name}: ${printType(field.type)}${initial}`;
			});

			return `record {${fields.join(", ")}}`;
		}

		case "variant": {
			const backing = type.backing === undefined ? "" : `(${printType(type.backing)})`;
			const tags = type.tags.map((tag) => {
				const held = tag.type === undefined ? "" : `: ${printType(tag.type)}`;
				const value = tag.value === undefined ? "" : ` = ${print(tag.value)}`;

				return `${tag.name}${held}${value}`;
			});

			return `variant${backing} {${tags.join(", ")}}`;
		}
	}
}

/** A label as `:name`, with `before` in front of it, or nothing when there is none. */
function printLabel(label: string | undefined, before: string): string {
	return label === undefined ? "" : `${before}:${label}`;
}

/** A condition: its value, or `(is pattern value)` when it matches a pattern. */
function printCondition(condition: Condition): string {
	const value = print(condition.value);

	return condition.pattern === undefined
		? value
		: `(is ${printPattern(condition.pattern)} ${value})`;
}

/** One arm of a match, with a space in front. */
function printArm(arm: Arm): string {
	const pattern = arm.pattern === undefined ? "else" : printPattern(arm.pattern);
	const guard = arm.guard === undefined ? "" : ` if ${print(arm.guard)}`;

	return ` (${pattern}${guard} => ${print(arm.body)})`;
}

/** What a method or associated function is declared on. */
function printReceiver(receiver: Receiver): string {
	if (receiver.kind === "type") return printType(receiver.type);

	const qualifier = receiver.qualifier === undefined ? "" : `${receiver.qualifier} `;
	const type = receiver.type === undefined ? "" : `: ${printType(receiver.type)}`;

	return `${qualifier}self${type}`;
}

/** A pattern, written much as it is in source. */
export function printPattern(pattern: Pattern): string {
	switch (pattern.kind) {
		case "bind":
			return [...pattern.qualifiers, pattern.name].join(" ");

		case "wildcard":
			return "_";

		case "value":
			return print(pattern.value);

		case "range": {
			const operator = pattern.isInclusive ? "..=" : "..";
			const from = pattern.from === undefined ? "_" : print(pattern.from);
			const to = pattern.to === undefined ? "_" : print(pattern.to);

			return `(${operator} ${from} ${to})`;
		}

		case "collection": {
			const qualifier = pattern.qualifier === undefined ? "" : `${pattern.qualifier} `;

			return `${qualifier}{${pattern.items.map(printPattern).join(" ")}}`;
		}

		case "tag": {
			const payload =
				pattern.payload === undefined ? "" : `(${printPattern(pattern.payload)})`;

			return `${pattern.path.join(".")}${payload}`;
		}

		case "as":
			return `(as ${printPattern(pattern.left)} ${printPattern(pattern.right)})`;

		case "alternatives":
			return `(or ${pattern.options.map(printPattern).join(" ")})`;
	}
}
