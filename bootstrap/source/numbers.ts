/**
 * Numbers in the interpreter: the integer and float types, how a number takes the type
 * of the place it goes to, the operators and methods on numbers, and `@cast`.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import type { Node } from "./syntax.ts";
import {
	describe,
	describeType,
	float,
	intType,
	RuntimeError,
	show,
	type FloatValue,
	type IntegerType,
	type IntegerValue,
	type RuntimeType,
	type Value
} from "./values.ts";

/** The type a prelude name stands for, or nothing if it is not the name of one. */
export function preludeType(name: string): RuntimeType | undefined {
	switch (name) {
		case "int":
			return intType;

		case "uint":
			return { kind: "int", bits: 64, isSigned: false, name };

		case "float":
		case "f64":
			return { kind: "float", bits: 64 };

		case "f32":
			return { kind: "float", bits: 32 };

		case "bool":
		case "rune":
		case "string":
		case "void":
			return { kind: name };
	}

	const sized = /^([iu])([1-9][0-9]*)$/.exec(name);
	if (sized === null) return undefined;

	return integerType(Number(sized[2]), sized[1] === "i");
}

/** The integer type of `bits`, named as it is written: `u8`, `i17`. */
export function integerType(bits: number, isSigned: boolean): IntegerType {
	return { kind: "int", bits, isSigned, name: `${isSigned ? "i" : "u"}${bits}` };
}

/** The smallest value of an integer type. */
function minimum(type: IntegerType): bigint {
	return type.isSigned ? -(2n ** BigInt(type.bits - 1)) : 0n;
}

/** The largest value of an integer type. */
function maximum(type: IntegerType): bigint {
	return 2n ** BigInt(type.isSigned ? type.bits - 1 : type.bits) - 1n;
}

/** Whether `value` is one an integer type can hold. */
function fits(value: bigint, type: IntegerType): boolean {
	return value >= minimum(type) && value <= maximum(type);
}

/** `value` with only the bits an integer type has, which is how it wraps round. */
function wrap(value: bigint, type: IntegerType): bigint {
	return type.isSigned
		? BigInt.asIntN(type.bits, value)
		: BigInt.asUintN(type.bits, value);
}

/** An integer of `type`. */
function integer(value: bigint, type: IntegerType, isLiteral = false): IntegerValue {
	return { kind: "int", value, type, isLiteral };
}

/** An integer of `type`, or the overflow error when `value` does not fit in it. */
function checked(value: bigint, type: IntegerType, node: Node, isLiteral = false): Value {
	if (!fits(value, type)) throw new RuntimeError("integer overflow", node);

	return integer(value, type, isLiteral);
}

/** The error for a value that the type it is going to cannot hold. */
function doesNotFit(value: Value, type: RuntimeType, node: Node): RuntimeError {
	return new RuntimeError(`${show(value)} does not fit in ${describeType(type)}`, node);
}

/** Whether every value of `from` is a value of `to`, so that nothing is lost. */
function widens(from: IntegerType, to: IntegerType): boolean {
	if (from.isSigned === to.isSigned) return to.bits >= from.bits;

	return !from.isSigned && to.bits > from.bits;
}

/** Whether a float of `bits` holds every value of an integer type exactly. */
function holdsExactly(bits: 32 | 64, type: IntegerType): boolean {
	return type.bits <= (bits === 32 ? 24 : 53);
}

/** The error for `@cast(value)` that never reached a place with a type. */
function castWithoutType(node: Node): RuntimeError {
	return new RuntimeError(
		"@cast has no type to cast to here; write @cast(type, value)",
		node
	);
}

/**
 * Gives a number the type of the place it is going to: a declaration, a parameter or a
 * return with a type written on it. A literal takes the type if it fits; a value that
 * already has a type may only widen. With no type, the value is left as it is, apart
 * from a literal, which then becomes an `int` or a `float` if `settles` is set.
 */
export function enterNumber(
	value: Value,
	type: RuntimeType | undefined,
	node: Node,
	settles = false
): Value {
	if (value.kind === "cast") {
		if (type === undefined || type.kind === "unknown") throw castWithoutType(node);

		return cast(value.value, type, node);
	}

	if (type?.kind === "int" && value.kind === "rune" && value.isLiteral) {
		const whole = integer(BigInt(value.value), type);
		if (!fits(whole.value, type)) throw doesNotFit(whole, type, node);

		return whole;
	}

	if (type?.kind === "int") {
		if (value.kind === "float") throw cannotBeUsedAs(value, type, node);
		if (value.kind !== "int") return value;

		if (value.isLiteral) {
			if (!fits(value.value, type)) throw doesNotFit(value, type, node);
		} else if (!widens(value.type, type)) {
			throw cannotBeUsedAs(value, type, node);
		}

		return integer(value.value, type);
	}

	if (type?.kind === "float") {
		if (value.kind === "float") {
			if (!value.isLiteral && value.bits > type.bits)
				throw cannotBeUsedAs(value, type, node);

			return float(value.value, type.bits);
		}

		if (value.kind !== "int") return value;

		if (!value.isLiteral && !holdsExactly(type.bits, value.type)) {
			throw cannotBeUsedAs(value, type, node);
		}

		return float(Number(value.value), type.bits);
	}

	if (!settles) return value;

	if (value.kind === "int" && value.isLiteral) {
		if (!fits(value.value, intType)) throw doesNotFit(value, intType, node);

		return integer(value.value, intType);
	}

	if (value.kind === "float" && value.isLiteral) return float(value.value, value.bits);
	if (value.kind === "rune" && value.isLiteral) return { ...value, isLiteral: false };

	return value;
}

/** The error for a value going to a typed place that it does not widen to. */
function cannotBeUsedAs(value: Value, type: RuntimeType, node: Node): RuntimeError {
	return new RuntimeError(
		`${describe(value)} cannot be used as ${describeType(type)} without @cast`,
		node
	);
}

/** The type of a number, or nothing for a value that is not one. */
export function numberType(value: Value): RuntimeType | undefined {
	if (value.kind === "int") return value.type;
	if (value.kind === "float") return { kind: "float", bits: value.bits };

	return undefined;
}

/**
 * Converts `value` to `type`, as `@cast` does. A cast between numbers keeps the value
 * or stops the program; it never changes it quietly.
 */
export function cast(value: Value, type: RuntimeType, node: Node): Value {
	if (type.kind === "int") {
		if (value.kind === "int" || value.kind === "rune") {
			const whole = BigInt(value.value);
			if (!fits(whole, type)) throw doesNotFit(value, type, node);

			return integer(whole, type);
		}

		if (value.kind === "float") {
			if (!Number.isFinite(value.value)) throw doesNotFit(value, type, node);

			const whole = BigInt(Math.trunc(value.value));
			if (!fits(whole, type)) throw doesNotFit(value, type, node);

			return integer(whole, type);
		}
	}

	if (type.kind === "float") {
		if (value.kind === "int") return float(Number(value.value), type.bits);
		if (value.kind === "float") return float(value.value, type.bits);
	}

	if (type.kind === "rune" && value.kind === "int") {
		const isSurrogate = value.value >= 0xd800n && value.value <= 0xdfffn;

		if (value.value < 0n || value.value > 0x10ffffn || isSurrogate) {
			throw new RuntimeError(`${value.value} is not a character`, node);
		}

		return { kind: "rune", value: Number(value.value), isLiteral: false };
	}

	if (type.kind === "variant" && type.backing !== undefined && value.kind === "int") {
		const tag = type.tags.find((candidate) => candidate.value === value.value);

		if (tag === undefined) {
			throw new RuntimeError(`${value.value} is not a value of ${type.name}`, node);
		}

		return { kind: "variant", type, tag: tag.name, payload: undefined };
	}

	if (
		type.kind === "int" &&
		value.kind === "variant" &&
		value.type.backing !== undefined
	) {
		const tag = value.type.tags.find((candidate) => candidate.name === value.tag);
		const whole = integer(tag?.value ?? 0n, type);
		if (!fits(whole.value, type)) throw doesNotFit(whole, type, node);

		return whole;
	}

	const isSameVariant = value.kind === "variant" && value.type === type;
	const isSameKind = type.kind === value.kind && type.kind !== "variant";

	if (type.kind === "unknown" || isSameKind || isSameVariant) return value;

	throw new RuntimeError(
		`${describe(value)} cannot be cast to ${describeType(type)}`,
		node
	);
}

/**
 * Brings two numbers to one type so that an operator can work on them: a literal takes
 * the type of the other, and a value widens to the other's type when nothing is lost.
 * Gives nothing when the two do not go together.
 */
function unify(
	left: Value,
	right: Value,
	node: Node
): [IntegerValue, IntegerValue] | [FloatValue, FloatValue] | undefined {
	// A character literal beside an integer is that character's number.
	if (left.kind === "rune" && left.isLiteral && right.kind === "int") {
		return unify(integer(BigInt(left.value), intType, true), right, node);
	}

	if (right.kind === "rune" && right.isLiteral && left.kind === "int") {
		return unify(left, integer(BigInt(right.value), intType, true), node);
	}

	if (left.kind === "int" && right.kind === "int") {
		if (left.isLiteral !== right.isLiteral) {
			const [literal, typed] = left.isLiteral ? [left, right] : [right, left];
			if (!fits(literal.value, typed.type)) throw doesNotFit(literal, typed.type, node);

			const adapted = integer(literal.value, typed.type);

			return left.isLiteral ? [adapted, right] : [left, adapted];
		}

		if (widens(left.type, right.type)) {
			return [integer(left.value, right.type, left.isLiteral), right];
		}

		if (widens(right.type, left.type)) {
			return [left, integer(right.value, left.type, right.isLiteral)];
		}

		return undefined;
	}

	if (left.kind === "float" && right.kind === "float") {
		const bits = left.isLiteral ? right.bits : right.isLiteral ? left.bits : undefined;
		const widest = bits ?? (Math.max(left.bits, right.bits) as 32 | 64);
		const isLiteral = left.isLiteral && right.isLiteral;

		return [float(left.value, widest, isLiteral), float(right.value, widest, isLiteral)];
	}

	if (left.kind === "int" && right.kind === "float") {
		const canJoin = left.isLiteral || holdsExactly(right.bits, left.type);
		if (!canJoin) return undefined;

		const isLiteral = left.isLiteral && right.isLiteral;

		return [float(Number(left.value), right.bits, isLiteral), { ...right, isLiteral }];
	}

	if (left.kind === "float" && right.kind === "int") {
		const swapped = unify(right, left, node);

		return swapped && ([swapped[1], swapped[0]] as [FloatValue, FloatValue]);
	}

	return undefined;
}

/** A comparison of two values of one kind, or nothing if `operator` is not one. */
export function compare<Comparable extends bigint | number | string>(
	operator: string,
	left: Comparable,
	right: Comparable
): Value | undefined {
	switch (operator) {
		case "==":
			return { kind: "bool", value: left === right };

		case "!=":
			return { kind: "bool", value: left !== right };

		case "<":
			return { kind: "bool", value: left < right };

		case "<=":
			return { kind: "bool", value: left <= right };

		case ">":
			return { kind: "bool", value: left > right };

		case ">=":
			return { kind: "bool", value: left >= right };

		default:
			return undefined;
	}
}

/**
 * Works out a binary operator on two numbers. Gives nothing when the operator does
 * not work on them, and the caller reports that.
 */
export function numberOperation(
	operator: string,
	left: Value,
	right: Value,
	node: Node
): Value | undefined {
	if (
		(operator === "<<" || operator === ">>") &&
		left.kind === "int" &&
		right.kind === "int"
	) {
		return shift(operator, left, right, node);
	}

	const unified = unify(left, right, node);
	if (unified === undefined) return undefined;

	const [first, second] = unified;

	return first.kind === "int"
		? integerOperation(operator, first, second as IntegerValue, node)
		: floatOperation(operator, first, second as FloatValue);
}

/** Moves the bits of an integer. The result has the type of what is shifted. */
function shift(
	operator: string,
	left: IntegerValue,
	right: IntegerValue,
	node: Node
): Value {
	const { type } = left;

	if (right.value < 0n || right.value >= BigInt(type.bits)) {
		throw new RuntimeError(
			`${describeType(type)} cannot be shifted by ${right.value} bits`,
			node
		);
	}

	const isLiteral = left.isLiteral && right.isLiteral;

	// BigInt's right shift keeps the sign, and an unsigned value has none to keep.
	const shifted =
		operator === "<<" ? wrap(left.value << right.value, type) : left.value >> right.value;

	return integer(shifted, type, isLiteral);
}

/** Works out an operator on two integers of one type. */
function integerOperation(
	operator: string,
	left: IntegerValue,
	right: IntegerValue,
	node: Node
): Value | undefined {
	const { type } = left;
	const isLiteral = left.isLiteral && right.isLiteral;

	switch (operator) {
		case "+":
			return checked(left.value + right.value, type, node, isLiteral);

		case "-":
			return checked(left.value - right.value, type, node, isLiteral);

		case "*":
			return checked(left.value * right.value, type, node, isLiteral);

		case "+%":
			return integer(wrap(left.value + right.value, type), type, isLiteral);

		case "-%":
			return integer(wrap(left.value - right.value, type), type, isLiteral);

		case "*%":
			return integer(wrap(left.value * right.value, type), type, isLiteral);

		case "/":
		case "%": {
			if (right.value === 0n) throw new RuntimeError("division by zero", node);

			// BigInt division drops the fraction towards zero and its remainder takes
			// the sign of the number divided, which is what Ruka asks for.
			const value =
				operator === "/" ? left.value / right.value : left.value % right.value;

			return checked(value, type, node, isLiteral);
		}

		case "**": {
			if (right.value < 0n) {
				throw new RuntimeError("an integer cannot be raised to a negative power", node);
			}

			// Anything but 0, 1 and -1 overflows before the power reaches the width,
			// and working the power out first could take a very long time.
			const isSmallBase = left.value >= -1n && left.value <= 1n;

			if (right.value > BigInt(type.bits) && !isSmallBase) {
				throw new RuntimeError("integer overflow", node);
			}

			return checked(left.value ** right.value, type, node, isLiteral);
		}

		case "&":
			return integer(left.value & right.value, type, isLiteral);

		case "|":
			return integer(left.value | right.value, type, isLiteral);

		case "^":
			return integer(left.value ^ right.value, type, isLiteral);

		default:
			return compare(operator, left.value, right.value);
	}
}

/** Works out an operator on two floats of one size. */
function floatOperation(
	operator: string,
	left: FloatValue,
	right: FloatValue
): Value | undefined {
	const isLiteral = left.isLiteral && right.isLiteral;

	switch (operator) {
		case "+":
			return float(left.value + right.value, left.bits, isLiteral);

		case "-":
			return float(left.value - right.value, left.bits, isLiteral);

		case "*":
			return float(left.value * right.value, left.bits, isLiteral);

		case "/":
			return float(left.value / right.value, left.bits, isLiteral);

		case "%":
			return float(left.value % right.value, left.bits, isLiteral);

		case "**":
			return float(left.value ** right.value, left.bits, isLiteral);

		default:
			return compare(operator, left.value, right.value);
	}
}

/** Works out `-value` and `not value` on a number, or gives nothing for another value. */
export function numberUnary(
	operator: "-" | "not",
	operand: Value,
	node: Node
): Value | undefined {
	if (operand.kind === "float" && operator === "-") {
		return float(-operand.value, operand.bits, operand.isLiteral);
	}

	if (operand.kind !== "int") return undefined;

	if (operator === "-")
		return checked(-operand.value, operand.type, node, operand.isLiteral);

	// Every bit flipped: for a signed integer that is -value - 1, and for an
	// unsigned one it is the distance from the largest value.
	const flipped = operand.type.isSigned
		? ~operand.value
		: maximum(operand.type) - operand.value;

	return integer(flipped, operand.type, operand.isLiteral);
}

/** The methods of integers that take another integer, and what each works out. */
const integerMethods: Record<
	string,
	(left: bigint, right: bigint, type: IntegerType) => bigint
> = {
	wrapping_add: (left, right, type) => wrap(left + right, type),
	wrapping_sub: (left, right, type) => wrap(left - right, type),
	wrapping_mul: (left, right, type) => wrap(left * right, type),
	saturating_add: (left, right, type) => clamp(left + right, type),
	saturating_sub: (left, right, type) => clamp(left - right, type),
	saturating_mul: (left, right, type) => clamp(left * right, type)
};

/** The methods of integers that give `none` when the answer does not fit. */
const checkedMethods: Record<string, (left: bigint, right: bigint) => bigint> = {
	checked_add: (left, right) => left + right,
	checked_sub: (left, right) => left - right,
	checked_mul: (left, right) => left * right
};

/** `value`, or the edge of the type it went past. */
function clamp(value: bigint, type: IntegerType): bigint {
	if (value < minimum(type)) return minimum(type);
	if (value > maximum(type)) return maximum(type);

	return value;
}

/** Reports a method called with the wrong number of arguments. */
function expectArguments(
	name: string,
	callArguments: Value[],
	count: number,
	node: Node
) {
	if (callArguments.length === count) return;

	throw new RuntimeError(
		`${name} takes ${count} argument${count === 1 ? "" : "s"}, and was given ${callArguments.length}`,
		node
	);
}

/** Calls a method of an integer. */
export function callIntegerMethod(
	target: IntegerValue,
	name: string,
	callArguments: Value[],
	node: Node
): Value {
	if (name === "abs") {
		expectArguments(name, callArguments, 0, node);

		const value = target.value < 0n ? -target.value : target.value;

		return checked(value, target.type, node, target.isLiteral);
	}

	const argument = callArguments[0];
	const isKnown =
		name === "truncate" ||
		name === "mod" ||
		name in integerMethods ||
		name in checkedMethods;

	if (!isKnown) {
		throw new RuntimeError(`${describe(target)} has no method named ${name}`, node);
	}

	expectArguments(name, callArguments, 1, node);

	if (name === "truncate") {
		if (argument?.kind !== "type" || argument.type.kind !== "int") {
			throw new RuntimeError("truncate takes an integer type", node);
		}

		return integer(wrap(target.value, argument.type), argument.type);
	}

	const unified = argument && unify(target, argument, node);

	if (unified === undefined || unified[0].kind !== "int") {
		throw new RuntimeError(
			`${name} cannot be used on ${describe(target)} and ${describe(argument!)}`,
			node
		);
	}

	const [left, right] = unified as [IntegerValue, IntegerValue];
	const isLiteral = left.isLiteral && right.isLiteral;

	const checkedMethod = checkedMethods[name];

	if (checkedMethod !== undefined) {
		const value = checkedMethod(left.value, right.value);

		return {
			kind: "option",
			value: fits(value, left.type) ? integer(value, left.type) : undefined
		};
	}

	if (name === "mod") {
		if (right.value === 0n) throw new RuntimeError("division by zero", node);

		// The floored remainder takes the sign of the number divided by.
		const floored = ((left.value % right.value) + right.value) % right.value;

		return checked(floored, left.type, node, isLiteral);
	}

	return integer(
		integerMethods[name]!(left.value, right.value, left.type),
		left.type,
		isLiteral
	);
}
