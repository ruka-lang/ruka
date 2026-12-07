/**
 * Prints a syntax tree as short text, one pair of parentheses to a node. The parser's
 * tests compare this text with what they expect, and it is what to read when a
 * program is parsed differently from how it looks.
 *
 * Author: dwclake
 * Created: 2026-12-06
 */

import type { Argument, ArrayPrefix, Item, Node, Parameter } from "./syntax.ts";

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

			return `(fn (${parameters})${printStatements(node.body)})`;
		}

		case "block":
			return `(block${printStatements(node)})`;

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

/** A parameter as it is written: its qualifiers, then its name. */
function printParameter(parameter: Parameter): string {
	const name = parameter.isNamed ? `~${parameter.name}` : parameter.name;

	return [...parameter.qualifiers, name].join(" ");
}

/** The type in front of a literal. */
function printLiteralType(type: Node | ArrayPrefix): string {
	if (type.kind !== "array_prefix") return print(type);

	const element = type.element === undefined ? "" : printLiteralType(type.element);

	if (type.form === "dynamic") return `[..]${element}`;
	if (type.length === undefined) return `[]${element}`;

	return `[${print(type.length)}]${element}`;
}
