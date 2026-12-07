/**
 * The interpreter: runs a syntax tree. It does not check types; it follows the rules
 * in plan.md for the places where Ruka's behaviour depends on them.
 *
 * Every node it evaluates counts against a step limit and every call against a depth
 * limit, so a program that would never end stops with an error instead.
 *
 * Author: dwclake
 * Created: 2026-12-06
 */

import { parseExpression, parseFile } from "./parse.ts";
import {
	callIntegerMethod,
	cast,
	compare,
	integerType,
	numberOperation,
	numberUnary,
	preludeType
} from "./numbers.ts";
import type { Argument, Condition, Node, SourceError, TypeNode } from "./syntax.ts";
import {
	callArrayMethod,
	callStringMethod,
	changingMethods,
	checkIndex,
	enter,
	fieldType,
	indexValue,
	makeArray,
	store,
	typeOf
} from "./data.ts";
import {
	describe,
	float,
	int,
	lengthOf,
	RuntimeError,
	show,
	voidValue,
	type Binding,
	type FunctionValue,
	type RecordType,
	type RuntimeType,
	type Scope,
	type Value
} from "./values.ts";

/** How many steps a program may take unless told otherwise. */
const defaultStepLimit = 50_000_000;

/** How deeply calls may be nested. */
const depthLimit = 1000;

/** What can be set when running a program. */
export type Options = {
	/** How many nodes may be evaluated before the program is stopped. */
	stepLimit?: number | undefined;
};

/** What running a program gave: what it printed, and what went wrong. */
export type Run = { output: string; errors: SourceError[] };

/** Thrown by `return` and caught by the call it returns from. */
class ReturnSignal {
	constructor(readonly value: Value) {}
}

/** Thrown by `break` and caught by the loop it leaves. */
class BreakSignal {
	constructor(
		readonly label: string | undefined,
		readonly node: Node
	) {}
}

/** Thrown by `continue` and caught by the loop it continues. */
class ContinueSignal {
	constructor(
		readonly label: string | undefined,
		readonly node: Node
	) {}
}

/** Everything a run changes as it goes. */
type Interpreter = {
	stepsLeft: number;
	stepLimit: number;
	depth: number;
	output: string;
};

/** Starts a run with nothing printed and all of its steps left. */
function createInterpreter(options: Options | undefined): Interpreter {
	const stepLimit = options?.stepLimit ?? defaultStepLimit;

	return { stepsLeft: stepLimit, stepLimit, depth: 0, output: "" };
}

/** A new scope inside `parent`. */
function createScope(parent: Scope | undefined): Scope {
	return { bindings: new Map(), parent };
}

/**
 * Runs the program in `source`: its declarations, then its `main`. Gives what it
 * printed, and the errors that stopped it from parsing or from finishing.
 */
export function runFile(source: string, options?: Options): Run {
	const parsed = parseFile(source);
	if (parsed.errors.length > 0) return { output: "", errors: parsed.errors };

	const interpreter = createInterpreter(options);
	const scope = createScope(undefined);

	try {
		evaluate(interpreter, parsed.node, scope);

		const main = scope.bindings.get("main")?.value;

		if (main?.kind !== "function") {
			throw new RuntimeError("this file has no main function to start at", {
				start: 0,
				end: 0
			});
		}

		callFunction(interpreter, main, [], parsed.node);
	} catch (error) {
		if (!(error instanceof RuntimeError)) throw error;

		const { message, start, length } = error;

		return { output: interpreter.output, errors: [{ message, start, length }] };
	}

	return { output: interpreter.output, errors: [] };
}

/**
 * Gives the value of the expression in `source`. Throws the first error, whether it
 * is found while parsing or while running.
 */
export function evaluateSource(source: string, options?: Options): Value {
	const parsed = parseExpression(source);
	const firstError = parsed.errors[0];

	if (firstError !== undefined) {
		throw new RuntimeError(firstError.message, {
			start: firstError.start,
			end: firstError.start + firstError.length
		});
	}

	return evaluate(createInterpreter(options), parsed.node, createScope(undefined));
}

/** Gives the value of the statements in `source`, run as the body of a function. */
export function evaluateBody(source: string, options?: Options): Value {
	const interpreter = createInterpreter(options);
	const parsed = parseExpression(`() {\n${source}\n}`);
	const firstError = parsed.errors[0];

	if (firstError !== undefined) {
		throw new RuntimeError(firstError.message, {
			start: firstError.start,
			end: firstError.start + firstError.length
		});
	}

	const body = evaluate(interpreter, parsed.node, createScope(undefined));

	return callFunction(interpreter, body as FunctionValue, [], parsed.node);
}

/** The error for `@cast(value)` used where no type says what to cast to. */
function castWithoutType(node: Node): RuntimeError {
	return new RuntimeError(
		"@cast has no type to cast to here; write @cast(type, value)",
		node
	);
}

/** The functions and values written with `@`. */
function prelude(interpreter: Interpreter, name: string, node: Node): Value {
	switch (name) {
		case "print":
		case "println": {
			const ending = name === "println" ? "\n" : "";

			return {
				kind: "builtin",
				name,
				call: (callArguments) => {
					interpreter.output += callArguments.map(show).join(" ") + ending;

					return voidValue;
				}
			};
		}

		case "cast":
			return {
				kind: "builtin",
				name,
				call: (callArguments) => castCall(callArguments, node)
			};

		case "fill":
			return {
				kind: "builtin",
				name,
				call: (callArguments) => {
					const [value] = callArguments;

					if (value === undefined || callArguments.length !== 1) {
						throw new RuntimeError("@fill takes the value to fill with", node);
					}

					return { kind: "fill", value };
				}
			};

		case "uint":
		case "int":
			return {
				kind: "builtin",
				name,
				call: ([width]) => {
					if (width?.kind !== "int" || width.value < 1n) {
						throw new RuntimeError(`@${name} takes the width of the type, in bits`, node);
					}

					return { kind: "type", type: integerType(Number(width.value), name === "int") };
				}
			};

		default:
			throw new RuntimeError(`there is no @${name} in the prelude`, node);
	}
}

/**
 * Carries out `@cast(type, value)`. `@cast(value)` has to wait for the place the value
 * goes to, which says what to cast to.
 */
function castCall(callArguments: Value[], node: Node): Value {
	const [first, second] = callArguments;

	if (first === undefined || callArguments.length > 2) {
		throw new RuntimeError("@cast takes a value, or a type and a value", node);
	}

	if (second === undefined) return { kind: "cast", value: first };

	if (first.kind !== "type") {
		throw new RuntimeError("the first argument of @cast must be a type", node);
	}

	return cast(second, first.type, node);
}

/**
 * Works out a written type as far as the interpreter follows types: the number types,
 * and names given to them.
 */
function resolveType(
	interpreter: Interpreter,
	type: TypeNode,
	scope: Scope,
	node: Node
): RuntimeType {
	const unknown: RuntimeType = { kind: "unknown" };

	if (type.kind === "named") {
		const name = type.path[0];
		if (type.path.length !== 1 || name === undefined) return unknown;

		const declared = findBinding(scope, name)?.value;
		if (declared !== undefined) return declared.kind === "type" ? declared.type : unknown;

		return preludeType(name) ?? unknown;
	}

	if (type.kind === "call" && type.callee.kind === "prelude_name") {
		const { name } = type.callee;
		if (name !== "uint" && name !== "int") return unknown;

		const built = evaluateCallee(
			interpreter,
			prelude(interpreter, name, node),
			type.arguments,
			scope,
			node
		);

		return built.kind === "type" ? built.type : unknown;
	}

	if (type.kind === "array") {
		const element = resolveType(interpreter, type.element, scope, node);
		if (type.length === undefined)
			return { kind: "array", form: type.form, length: undefined, element };

		const length = evaluate(interpreter, type.length, scope);

		if (length.kind !== "int" || length.value < 0n) {
			throw new RuntimeError(
				"the length of an array must be a whole number",
				type.length
			);
		}

		return { kind: "array", form: "fixed", length: Number(length.value), element };
	}

	if (type.kind === "record") return recordType(interpreter, type, scope, node);

	return unknown;
}

/** Makes a record type from its definition. */
function recordType(
	interpreter: Interpreter,
	type: Extract<TypeNode, { kind: "record" }>,
	scope: Scope,
	node: Node
): RecordType {
	const fields = type.fields.map((field) => {
		let resolved: RuntimeType | undefined;

		return {
			name: field.name,
			type: () => (resolved ??= resolveType(interpreter, field.type, scope, node)),
			initial: field.initial && evaluate(interpreter, field.initial, scope)
		};
	});

	return { kind: "record", name: undefined, fields };
}

/** The values and functions of the prelude that are written without an `@`. */
function preludeConstructor(name: string, node: Node): Value | undefined {
	switch (name) {
		case "none":
			return { kind: "option", value: undefined };

		case "some":
			return {
				kind: "builtin",
				name,
				call: ([value]) => {
					if (value === undefined) throw new RuntimeError("some takes a value", node);

					return { kind: "option", value: store(value, undefined, node) };
				}
			};

		case "ref":
			return {
				kind: "builtin",
				name,
				call: ([value]) => {
					if (value === undefined) throw new RuntimeError("ref takes a value", node);

					return { kind: "ref", cell: { value: store(value, undefined, node) } };
				}
			};

		default:
			return undefined;
	}
}

/** The value a `ref` holds, or the value itself when it is not a `ref`. */
function dereference(value: Value): Value {
	return value.kind === "ref" ? dereference(value.cell.value) : value;
}

/** Reads a field of a record, through a `ref` if there is one. */
function readField(target: Value, name: string, node: Node): Value {
	const record = dereference(target);
	const field = record.kind === "record" ? record.fields.get(name) : undefined;

	if (field === undefined) {
		throw new RuntimeError(`${describe(record)} has no field named ${name}`, node);
	}

	return field;
}

/**
 * Works out a literal in braces. Without a type in front it is left as a literal, and
 * the place it goes to says what it becomes.
 */
function evaluateLiteral(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "literal" }>,
	scope: Scope
): Value {
	const isRecord = node.items.some((item) => item.name !== undefined);
	let literal: Value;

	if (isRecord) {
		const fields = new Map<string, Value>();

		for (const item of node.items) {
			const name =
				item.name ?? (item.value.kind === "name" ? item.value.name : undefined);

			if (name === undefined) {
				throw new RuntimeError(
					"every value in a record literal needs a name",
					item.value
				);
			}

			fields.set(name, evaluate(interpreter, item.value, scope));
		}

		literal = { kind: "record", type: undefined, fields, isLiteral: true };
	} else {
		const items = node.items.map((item) => evaluate(interpreter, item.value, scope));
		const names = node.items.map((item) =>
			item.value.kind === "name" ? item.value.name : undefined
		);
		const isShorthand = names.length > 0 && !names.includes(undefined);

		literal = {
			...makeArray("dynamic", items, undefined),
			isLiteral: true,
			shorthand: isShorthand ? (names as string[]) : undefined
		};
	}

	const prefix = node.type;
	if (prefix === undefined) return literal;

	if (prefix.kind !== "array_prefix") {
		const type = evaluate(interpreter, prefix, scope);

		if (type.kind !== "type") {
			throw new RuntimeError(`${describe(type)} cannot give a literal its type`, prefix);
		}

		return enter(literal, type.type, node);
	}

	if (isRecord) throw new RuntimeError("the items of an array have no names", node);

	const element: RuntimeType =
		prefix.element === undefined
			? { kind: "unknown" }
			: resolveType(interpreter, prefix.element, scope, node);
	const length = prefix.length && evaluate(interpreter, prefix.length, scope);

	if (length !== undefined && length.kind !== "int") {
		throw new RuntimeError(
			"the length of an array must be a whole number",
			prefix.length!
		);
	}

	return enter(
		literal,
		{
			kind: "array",
			form: prefix.form === "dynamic" ? "dynamic" : "fixed",
			length: length && Number(length.value),
			element
		},
		node
	);
}

/** Somewhere a value is kept and can be changed: a variable, a field or an item. */
type Place = {
	read: () => Value;
	write: (value: Value) => void;
	/** The variable the place is reached through, if it is reached through one. */
	rootName: string | undefined;
	/** Whether that variable was declared with `var`, which is what allows a change. */
	isMutable: boolean;
	/** The type a value must take to be kept here. */
	type: RuntimeType | undefined;
};

/** Finds the place an expression names, so that it can be assigned to or passed as `var`. */
function resolvePlace(interpreter: Interpreter, node: Node, scope: Scope): Place {
	if (node.kind === "name") {
		const binding = lookUp(scope, node.name, node);

		return {
			read: () => binding.value,
			write: (value) => {
				binding.value = value;
			},
			rootName: node.name,
			isMutable: binding.isMutable,
			type: binding.type ?? typeOf(binding.value)
		};
	}

	if (node.kind === "field") {
		const base = resolvePlace(interpreter, node.target, scope);
		const record = dereference(base.read());
		const current = readField(record, node.name, node);

		if (record.kind !== "record") throw notBuilt("this", node);

		return {
			...base,
			read: () => record.fields.get(node.name)!,
			write: (value) => {
				record.fields.set(node.name, value);
			},
			type: fieldType(record, node.name) ?? typeOf(current)
		};
	}

	if (node.kind === "index") {
		const base = resolvePlace(interpreter, node.target, scope);
		const array = dereference(base.read());
		const index = evaluate(interpreter, node.index, scope);

		// A slice, or an index into a string, is a value and not a place of its own.
		if (array.kind !== "array" || index.kind === "range") {
			const value = indexValue(array, index, node);

			return { ...base, read: () => value, write: () => {}, type: undefined };
		}

		const slot = array.offset + checkIndex(array, index, node);

		return {
			...base,
			read: () => array.store[slot]!,
			write: (value) => {
				array.store[slot] = value;
			},
			type: array.element ?? typeOf(array.store[slot]!)
		};
	}

	const value = evaluate(interpreter, node, scope);

	return {
		read: () => value,
		write: () => {},
		rootName: undefined,
		isMutable: true,
		type: undefined
	};
}

/** Reports a change to something reached through a name that was not declared with `var`. */
function expectMutable(place: Place, node: Node): void {
	if (place.isMutable) return;

	throw new RuntimeError(
		`${place.rootName} cannot be changed, because it was not declared with var`,
		node
	);
}

/** Finds the binding of `name` in `scope` or one of the scopes around it, if there is one. */
function findBinding(scope: Scope, name: string): Binding | undefined {
	for (
		let current: Scope | undefined = scope;
		current !== undefined;
		current = current.parent
	) {
		const binding = current.bindings.get(name);
		if (binding !== undefined) return binding;
	}

	return undefined;
}

/** Finds the binding of `name`, which must have one. */
function lookUp(scope: Scope, name: string, node: Node): Binding {
	const binding = findBinding(scope, name);
	if (binding === undefined) throw new RuntimeError(`there is no ${name} here`, node);

	return binding;
}

/** Works out the value of a node. */
function evaluate(interpreter: Interpreter, node: Node, scope: Scope): Value {
	if (interpreter.stepsLeft-- <= 0) {
		throw new RuntimeError(
			`the program was stopped after ${interpreter.stepLimit} steps`,
			node
		);
	}

	switch (node.kind) {
		case "integer":
			return { ...int(BigInt(node.text.replaceAll("_", ""))), isLiteral: true };

		case "float":
			return float(Number(node.text.replaceAll("_", "")), 64, true);

		case "boolean":
			return { kind: "bool", value: node.value };

		case "rune":
			return { kind: "rune", value: node.value.codePointAt(0) ?? 0, isLiteral: true };

		case "string": {
			const parts = node.parts.map((part) =>
				typeof part === "string" ? part : show(evaluate(interpreter, part, scope))
			);

			return { kind: "string", value: parts.join("") };
		}

		case "name": {
			const binding = findBinding(scope, node.name);
			if (binding !== undefined) return binding.value;

			// The names of the prelude's types are not declared anywhere.
			const type = preludeType(node.name);
			if (type !== undefined) return { kind: "type", type };

			const constructor = preludeConstructor(node.name, node);
			if (constructor !== undefined) return constructor;

			throw new RuntimeError(`there is no ${node.name} here`, node);
		}

		case "prelude_name":
			return prelude(interpreter, node.name, node);

		case "unary":
			return evaluateUnary(interpreter, node, scope);

		case "binary":
			return evaluateBinary(interpreter, node, scope);

		case "range":
			return {
				kind: "range",
				from: node.from && evaluate(interpreter, node.from, scope),
				to: node.to && evaluate(interpreter, node.to, scope),
				isInclusive: node.isInclusive
			};

		case "function":
			return {
				kind: "function",
				name: undefined,
				parameters: node.parameters,
				returnType: node.returnType,
				body: node.body,
				scope
			};

		case "call":
			return evaluateCall(interpreter, node, scope);

		case "field":
			return readField(evaluate(interpreter, node.target, scope), node.name, node);

		case "index":
			return indexValue(
				dereference(evaluate(interpreter, node.target, scope)),
				evaluate(interpreter, node.index, scope),
				node
			);

		case "literal":
			return evaluateLiteral(interpreter, node, scope);

		case "type":
			return { kind: "type", type: resolveType(interpreter, node.type, scope, node) };

		case "block":
			return evaluateBlock(interpreter, node, createScope(scope));

		case "declaration":
			return evaluateDeclaration(interpreter, node, scope);

		case "assignment":
			return evaluateAssignment(interpreter, node, scope);

		case "if": {
			const isTrue = evaluateCondition(interpreter, node.condition, scope);

			if (isTrue) return evaluate(interpreter, node.then, scope);
			if (node.otherwise !== undefined)
				return evaluate(interpreter, node.otherwise, scope);

			return voidValue;
		}

		case "while":
			return evaluateWhile(interpreter, node, scope);

		case "for":
			return evaluateFor(interpreter, node, scope);

		case "return": {
			const value =
				node.value === undefined ? voidValue : evaluate(interpreter, node.value, scope);

			throw new ReturnSignal(value);
		}

		case "break":
			if (node.value !== undefined) throw notBuilt("break with a value", node);

			throw new BreakSignal(node.label, node);

		case "continue":
			throw new ContinueSignal(node.label, node);

		case "file":
			for (const declaration of node.declarations) {
				if (declaration.kind === "declaration") {
					evaluate(interpreter, declaration, scope);
				}
			}

			return voidValue;

		default:
			throw notBuilt(`this (${node.kind})`, node);
	}
}

/** The error for a part of the language that a later step of the plan adds. */
function notBuilt(what: string, node: Node): RuntimeError {
	return new RuntimeError(`${what} is not built into the interpreter yet`, node);
}

/** The error for an operator used on values it does not work on. */
function operatorError(operator: string, operands: Value[], node: Node): RuntimeError {
	const kinds = operands.map(describe).join(" and ");

	return new RuntimeError(`${operator} cannot be used on ${kinds}`, node);
}

/** Works out `-value` and `not value`. */
function evaluateUnary(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "unary" }>,
	scope: Scope
): Value {
	const operand = evaluate(interpreter, node.operand, scope);
	if (operand.kind === "cast") throw castWithoutType(node.operand);

	if (node.operator === "not" && operand.kind === "bool") {
		return { kind: "bool", value: !operand.value };
	}

	const value = numberUnary(node.operator, operand, node);
	if (value === undefined) throw operatorError(node.operator, [operand], node);

	return value;
}

/** Works out a binary operator. `and` and `or` stop as soon as the answer is known. */
function evaluateBinary(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "binary" }>,
	scope: Scope
): Value {
	const { operator } = node;
	const left = evaluate(interpreter, node.left, scope);
	if (left.kind === "cast") throw castWithoutType(node.left);

	if (operator === "and" || operator === "or") {
		if (left.kind !== "bool") throw operatorError(operator, [left], node);

		const isDecided = left.value === (operator === "or");
		if (isDecided) return left;

		const right = evaluate(interpreter, node.right, scope);
		if (right.kind !== "bool") throw operatorError(operator, [left, right], node);

		return right;
	}

	const right = evaluate(interpreter, node.right, scope);
	if (right.kind === "cast") throw castWithoutType(node.right);

	const number = numberOperation(operator, left, right, node);
	if (number !== undefined) return number;

	if (left.kind === "string" && right.kind === "string") {
		if (operator === "+") return { kind: "string", value: left.value + right.value };

		const compared = compare(operator, left.value, right.value);
		if (compared !== undefined) return compared;
	}

	if (left.kind === "rune" && right.kind === "rune") {
		const compared = compare(operator, left.value, right.value);
		if (compared !== undefined) return compared;
	}

	const areBools = left.kind === "bool" && right.kind === "bool";

	if (areBools && (operator === "==" || operator === "!=")) {
		return { kind: "bool", value: (left.value === right.value) === (operator === "==") };
	}

	throw operatorError(operator, [left, right], node);
}

/** Runs the statements of a block in `scope`. Its value is that of a last expression. */
function evaluateBlock(interpreter: Interpreter, node: Node, scope: Scope): Value {
	if (node.kind !== "block") return evaluate(interpreter, node, scope);

	let last: Value = voidValue;

	for (const statement of node.statements) {
		const value = evaluate(interpreter, statement, scope);
		const hasNoValue =
			statement.kind === "declaration" || statement.kind === "assignment";

		last = hasNoValue ? voidValue : value;
	}

	return last;
}

/** Gives a value its name. A function or a record type takes the name it is first declared under. */
function evaluateDeclaration(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "declaration" }>,
	scope: Scope
): Value {
	if (node.receiver !== undefined) throw notBuilt("a method", node);
	if (node.pattern.kind !== "bind") throw notBuilt("a pattern in a declaration", node);

	const type = node.type && resolveType(interpreter, node.type, scope, node);
	const evaluated = evaluate(interpreter, node.value, scope);

	// A `const` made of number literals stays one, and adapts wherever it is used.
	const isNumber = ["int", "float", "rune"].includes(evaluated.kind);
	const staysLiteral = node.keyword === "const" && type === undefined && isNumber;

	const value = staysLiteral ? evaluated : store(evaluated, type, node.value);
	const { name } = node.pattern;

	if (value.kind === "function" && value.name === undefined) value.name = name;

	if (value.kind === "type" && value.type.kind === "record") value.type.name ??= name;

	scope.bindings.set(name, { value, isMutable: node.keyword === "var", type });

	return voidValue;
}

/** Gives a variable, a field or an item a new value. */
function evaluateAssignment(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "assignment" }>,
	scope: Scope
): Value {
	const place = resolvePlace(interpreter, node.target, scope);

	if (node.target.kind === "name" && !place.isMutable) {
		throw new RuntimeError(
			`${node.target.name} cannot be assigned to, because it was not declared with var`,
			node.target
		);
	}

	expectMutable(place, node.target);

	// A place keeps the type it started with, written or not.
	place.write(store(evaluate(interpreter, node.value, scope), place.type, node.value));

	return voidValue;
}

/** Works out the test of an `if` or a `while`. */
function evaluateCondition(interpreter: Interpreter, condition: Condition, scope: Scope) {
	if (condition.pattern !== undefined)
		throw notBuilt("a pattern condition", condition.value);

	const value = evaluate(interpreter, condition.value, scope);

	if (value.kind !== "bool") {
		throw new RuntimeError(
			`a condition must be a bool, and this is ${describe(value)}`,
			condition.value
		);
	}

	return value.value;
}

/**
 * Runs one turn of a loop. Gives whether the loop should stop, which it should when
 * the turn ended with a `break` that is meant for it.
 */
function runLoopBody(
	interpreter: Interpreter,
	body: Node,
	scope: Scope,
	label: string | undefined
): boolean {
	try {
		evaluate(interpreter, body, scope);
	} catch (signal) {
		const isLoopSignal =
			signal instanceof BreakSignal || signal instanceof ContinueSignal;
		const isForThisLoop =
			isLoopSignal && (signal.label === undefined || signal.label === label);

		if (!isForThisLoop) throw signal;

		return signal instanceof BreakSignal;
	}

	return false;
}

/** Runs a `while` loop. */
function evaluateWhile(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "while" }>,
	scope: Scope
): Value {
	while (evaluateCondition(interpreter, node.condition, scope)) {
		// An empty body evaluates nothing, so the turn itself has to count.
		interpreter.stepsLeft--;

		if (runLoopBody(interpreter, node.body, scope, node.label)) break;
	}

	return voidValue;
}

/** Runs a `for` loop over a range of integers or the items of an array. */
function evaluateFor(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "for" }>,
	scope: Scope
): Value {
	const iterable = dereference(evaluate(interpreter, node.iterable, scope));

	if (node.pattern !== undefined && node.pattern.kind !== "bind") {
		throw notBuilt("a pattern in a for loop", node);
	}

	const name = node.pattern?.name;

	/** Runs one turn with `value` under the loop's name, and says whether to stop. */
	const runTurn = (value: Value): boolean => {
		const turnScope = createScope(scope);

		if (name !== undefined) {
			turnScope.bindings.set(name, { value, isMutable: false, type: undefined });
		}

		interpreter.stepsLeft--;

		return runLoopBody(interpreter, node.body, turnScope, node.label);
	};

	if (iterable.kind === "array") {
		// The length is read on every turn, since the body may add to the array.
		for (let index = 0; index < lengthOf(iterable); index++) {
			const item = iterable.store[iterable.offset + index]!;

			if (runTurn(store(item, undefined, node))) break;
		}

		return voidValue;
	}

	if (
		iterable.kind !== "range" ||
		iterable.from?.kind !== "int" ||
		iterable.to?.kind !== "int"
	) {
		throw new RuntimeError(`for cannot go through ${describe(iterable)}`, node.iterable);
	}

	// The loop's name has the type of whichever end of the range has one.
	const { from, to } = iterable;
	const type = from.isLiteral ? to.type : from.type;
	const end = to.value + (iterable.isInclusive ? 1n : 0n);

	for (let index = from.value; index < end; index++) {
		if (runTurn({ kind: "int", value: index, type, isLiteral: false })) break;
	}

	return voidValue;
}

/** Works out a call: the callee, its arguments, and then the call itself. */
function evaluateCall(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "call" }>,
	scope: Scope
): Value {
	const callArguments = [...node.arguments];

	if (node.trailing !== undefined) {
		callArguments.push({ name: undefined, mode: undefined, value: node.trailing });
	}

	if (node.callee.kind === "field") {
		const method = evaluateMethodCall(
			interpreter,
			node.callee,
			callArguments,
			scope,
			node
		);
		if (method !== undefined) return method;
	}

	const callee = evaluate(interpreter, node.callee, scope);

	return evaluateCallee(interpreter, callee, callArguments, scope, node);
}

/**
 * Calls a built-in method of a number, an array or a string. Gives nothing when what
 * is called is a function kept in a field of a record, which is an ordinary call.
 */
function evaluateMethodCall(
	interpreter: Interpreter,
	callee: Extract<Node, { kind: "field" }>,
	callArguments: Argument[],
	scope: Scope,
	node: Node
): Value | undefined {
	const target = dereference(evaluate(interpreter, callee.target, scope));

	if (target.kind === "record") {
		if (target.fields.has(callee.name)) return undefined;

		throw notBuilt(`a method of ${describe(target)}`, node);
	}

	const values = callArguments.map((argument) =>
		evaluate(interpreter, argument.value, scope)
	);

	switch (target.kind) {
		case "int":
			return callIntegerMethod(target, callee.name, values, node);

		case "string":
			return callStringMethod(target, callee.name, values, node);

		case "array":
			if (changingMethods.has(callee.name) && target.form === "dynamic") {
				expectMutable(resolvePlace(interpreter, callee.target, scope), callee.target);
			}

			return callArrayMethod(target, callee.name, values, node);

		default:
			throw notBuilt(`a method of ${describe(target)}`, node);
	}
}

/** Calls a value that has been worked out, with arguments that have not. */
function evaluateCallee(
	interpreter: Interpreter,
	callee: Value,
	callArguments: Argument[],
	scope: Scope,
	node: Node
): Value {
	if (callee.kind === "builtin") {
		return callee.call(
			callArguments.map((argument) => evaluate(interpreter, argument.value, scope))
		);
	}

	if (callee.kind !== "function") {
		throw new RuntimeError(`${describe(callee)} cannot be called`, node);
	}

	const values = arrangeArguments(interpreter, callee, callArguments, scope, node);

	return callFunction(interpreter, callee, values, node);
}

/** How a function is named in a message. */
function functionName(callee: FunctionValue): string {
	return callee.name ?? "this function";
}

/**
 * What a parameter is given: a value, or for a `var` parameter the caller's own
 * variable, so that the function changes it and not a copy.
 */
type Passed = { value: Value } | { binding: Binding };

/** The caller's variable, field or item that a `var` argument names. */
function passByReference(interpreter: Interpreter, node: Node, scope: Scope): Passed {
	const place = resolvePlace(interpreter, node, scope);
	expectMutable(place, node);

	if (node.kind === "name") return { binding: lookUp(scope, node.name, node) };

	return {
		binding: {
			get value() {
				return place.read();
			},
			set value(value: Value) {
				place.write(value);
			},
			isMutable: true,
			type: place.type
		}
	};
}

/**
 * Works out the arguments of a call and puts them in the order of the function's
 * parameters: those given by position first, then those given by name.
 */
function arrangeArguments(
	interpreter: Interpreter,
	callee: FunctionValue,
	callArguments: Argument[],
	scope: Scope,
	node: Node
): Passed[] {
	const { parameters } = callee;
	const passed: (Passed | undefined)[] = parameters.map(() => undefined);
	let position = 0;

	for (const argument of callArguments) {
		const index =
			argument.name === undefined
				? position++
				: parameters.findIndex((parameter) => parameter.name === argument.name);

		if (index === -1) {
			throw new RuntimeError(
				`${functionName(callee)} has no parameter named ${argument.name}`,
				argument.value
			);
		}

		const parameter = parameters[index];
		const isVarParameter = parameter?.qualifiers.includes("var") ?? false;

		if (parameter !== undefined && isVarParameter !== (argument.mode === "var")) {
			throw new RuntimeError(
				isVarParameter
					? `the argument for ${parameter.name} must be marked var`
					: `${parameter.name} is not a var parameter, so its argument cannot be marked var`,
				argument.value
			);
		}

		passed[index] = isVarParameter
			? passByReference(interpreter, argument.value, scope)
			: { value: evaluate(interpreter, argument.value, scope) };
	}

	const given = passed.filter((argument) => argument !== undefined);

	if (given.length !== parameters.length || position > parameters.length) {
		const count = parameters.length;

		throw new RuntimeError(
			`${functionName(callee)} takes ${count} argument${count === 1 ? "" : "s"}, and was given ${callArguments.length}`,
			node
		);
	}

	return given;
}

/** Calls a Ruka function with its arguments already worked out and in order. */
function callFunction(
	interpreter: Interpreter,
	callee: FunctionValue,
	callArguments: Passed[],
	node: Node
): Value {
	if (interpreter.depth >= depthLimit) {
		throw new RuntimeError(`calls are nested more than ${depthLimit} deep`, node);
	}

	const scope = createScope(callee.scope);

	callee.parameters.forEach((parameter, index) => {
		const argument = callArguments[index]!;

		if ("binding" in argument) {
			scope.bindings.set(parameter.name, argument.binding);

			return;
		}

		const type =
			parameter.type && resolveType(interpreter, parameter.type, callee.scope, node);

		scope.bindings.set(parameter.name, {
			value: store(argument.value, type, node),
			isMutable: false,
			type
		});
	});

	const returnType =
		callee.returnType && resolveType(interpreter, callee.returnType, callee.scope, node);

	interpreter.depth++;

	try {
		return enter(evaluateBlock(interpreter, callee.body, scope), returnType, node);
	} catch (signal) {
		if (signal instanceof ReturnSignal) return enter(signal.value, returnType, node);

		if (signal instanceof BreakSignal || signal instanceof ContinueSignal) {
			const word = signal instanceof BreakSignal ? "break" : "continue";

			throw new RuntimeError(`${word} is not inside a loop`, signal.node);
		}

		throw signal;
	} finally {
		interpreter.depth--;
	}
}
