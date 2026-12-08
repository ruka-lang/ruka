/**
 * Data in the interpreter: records, arrays, strings as bytes, and the rules for which
 * values copy and which share. Also how a value takes the type of the place it goes
 * to, which is where a literal learns whether it is a record, a fixed array or a
 * dynamic one.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { cast, compare, enterNumber, numberOperation, numberType } from "./numbers.ts";
import type { Node } from "./syntax.ts";
import {
	describe,
	describeType,
	int,
	itemsOf,
	lengthOf,
	RuntimeError,
	typeName,
	voidValue,
	type ArrayType,
	type ArrayValue,
	type IntegerType,
	type RecordType,
	type RecordValue,
	type RuntimeType,
	type StringValue,
	type TagValue,
	type Value,
	type VariantType
} from "./values.ts";

const u8Type: IntegerType = { kind: "int", bits: 8, isSigned: false, name: "u8" };

/** An array that owns its items. */
export function makeArray(
	form: "dynamic" | "fixed",
	store: Value[],
	element: RuntimeType | undefined
): ArrayValue {
	return {
		kind: "array",
		form,
		store,
		offset: 0,
		length: 0,
		element,
		isLiteral: false,
		shorthand: undefined
	};
}

/** Whether a value is a literal, or `@fill`, that nothing else can be holding yet. */
function isFresh(value: Value): boolean {
	const isLiteralData =
		(value.kind === "array" || value.kind === "record") && value.isLiteral;

	return isLiteralData || value.kind === "fill" || value.kind === "tag";
}

/**
 * A copy of a value, as assignment makes one. Records and fixed arrays are values and
 * are copied all the way down. Everything else is either a handle, which is shared,
 * or cannot change.
 */
export function copy(value: Value): Value {
	if (isFresh(value)) return value;

	if (value.kind === "record") {
		const fields = new Map<string, Value>();
		for (const [name, field] of value.fields) fields.set(name, copy(field));

		return { kind: "record", type: value.type, fields, isLiteral: false };
	}

	if (value.kind === "array" && value.form === "fixed") {
		return makeArray("fixed", value.store.map(copy), value.element);
	}

	if (value.kind === "variant" && value.payload !== undefined) {
		return { ...value, payload: copy(value.payload) };
	}

	if (value.kind === "option" && value.value !== undefined) {
		return { kind: "option", value: copy(value.value) };
	}

	if (value.kind === "result") return { ...value, value: copy(value.value) };

	return value;
}

/**
 * A value made ready to be kept in a place of `type`: a variable, a parameter, a field
 * or an item. It takes the type of the place, and is copied unless it is a literal
 * that nothing else holds.
 */
export function store(value: Value, type: RuntimeType | undefined, node: Node): Value {
	const entered = enter(value, type, node, true);

	return isFresh(value) ? entered : copy(entered);
}

/**
 * Gives a value the type of the place it is going to. A literal becomes what the type
 * says: a record, a fixed array or a dynamic one. A value that already has a type must
 * match. With `settles` set and no type to go by, a literal becomes what it is by
 * default.
 */
export function enter(
	value: Value,
	type: RuntimeType | undefined,
	node: Node,
	settles = false
): Value {
	if (value.kind === "fill") return enterFill(value.value, type, node);

	if (value.kind === "cast" && type !== undefined && type.kind !== "unknown") {
		return cast(value.value, type, node);
	}

	// A plain value given where an option is wanted is held under `some`. Only
	// one layer is added: what is under it is entered as the type under the option.
	if (type?.kind === "option" && value.kind !== "option") {
		return { kind: "option", value: store(value, type.inner, node) };
	}

	if (value.kind === "tag") {
		if (type?.kind === "variant") return buildVariant(type, value, node);

		// A type the interpreter does not follow may still be a variant, so the tag
		// is left to be looked at by name.
		const mayStillFindType = type === undefined ? !settles : type.kind === "unknown";
		if (mayStillFindType) return value;

		throw unknownName(value);
	}

	if (type?.kind === "variant") {
		if (value.kind === "variant" && value.type !== type)
			throw cannotBeUsedAs(value, type, node);

		// A tag that shares its name with a type of the prelude, such as `float`,
		// is that type when it is written bare.
		if (value.kind === "type") {
			const name = typeName(value.type);

			throw new RuntimeError(
				`${name} is a type of the prelude here, not a tag of ${typeName(type)}; write ${typeName(type)}.${name}`,
				node
			);
		}

		return value;
	}

	if (type?.kind === "result") {
		if (value.kind === "result") {
			const inner = value.isOk ? type.value : type.error;

			return { ...value, value: store(value.value, inner, node) };
		}

		// A function that gives `!void` and reaches its end gives `ok(void)`.
		if (value.kind === "void" && type.value.kind === "void") {
			return { kind: "result", isOk: true, value };
		}

		return wrapInResult(value, type, node);
	}

	if (value.kind === "result") {
		if (!settles) return value;

		const inner = type?.kind === "unknown" ? type : undefined;

		return { ...value, value: store(value.value, inner, node) };
	}

	if (value.kind === "option" && value.value !== undefined) {
		const inner =
			type?.kind === "option" ? type.inner : type?.kind === "unknown" ? type : undefined;
		if (inner === undefined && !settles) return value;

		return { kind: "option", value: store(value.value, inner, node) };
	}

	if (type?.kind === "array" && value.kind === "array")
		return enterArray(value, type, node);

	if (type?.kind === "record") {
		if (value.kind === "record") return enterRecord(value, type, node);
		if (value.kind !== "array") return value;

		// `{x, y}` and `{}` are read as arrays until a record type says otherwise.
		const names = value.isLiteral ? value.shorthand : undefined;
		const isEmptyLiteral = value.isLiteral && value.store.length === 0;

		if (names === undefined && !isEmptyLiteral) throw cannotBeUsedAs(value, type, node);

		const fields = new Map<string, Value>();
		(names ?? []).forEach((name, index) => fields.set(name, value.store[index]!));

		return buildRecord(type, fields, node);
	}

	if (settles) settle(value, node);

	return enterNumber(value, type, node, settles);
}

/**
 * Whether a value is of a type, as far as the interpreter can tell from the kind
 * of each. A type it does not follow takes anything, so of that it cannot say.
 */
function isOfType(value: Value, type: RuntimeType | undefined): boolean | undefined {
	if (type === undefined) return undefined;

	switch (type.kind) {
		case "unknown":
			return undefined;

		case "float":
			return value.kind === "int" || value.kind === "float";

		case "record":
			return value.kind === "record" || (value.kind === "array" && value.isLiteral);

		case "variant":
			return value.kind === "variant" || value.kind === "tag";

		default:
			return value.kind === type.kind;
	}
}

/**
 * A plain value given where a result is wanted: `ok` when it is a value of the
 * result, `err` when it is an error of it. One that could be either is refused.
 */
function wrapInResult(
	value: Value,
	type: Extract<RuntimeType, { kind: "result" }>,
	node: Node
): Value {
	const isValue = isOfType(value, type.value);
	const isError = isOfType(value, type.error);

	if (isValue === true && isError === true) {
		throw new RuntimeError(
			`${describe(value)} could be the value or the error of this result; write ok(…) or err(…)`,
			node
		);
	}

	if (isValue === false && isError === false) {
		throw new RuntimeError(
			`${describe(value)} cannot be used as a result; write ok(…) or err(…)`,
			node
		);
	}

	// Where neither side says no, the value is taken for the result's value.
	const isOk = isValue === true || (isError !== true && isValue !== false);
	const side = isOk ? type.value : type.error;

	return { kind: "result", isOk, value: store(value, side, node) };
}

/** The error for a name that nothing declares and that turned out to be no tag. */
export function unknownName(tag: TagValue): RuntimeError {
	return new RuntimeError(`there is no ${tag.name} here`, tag.node);
}

/** Makes the variant a tag stands for, once the variant type it belongs to is known. */
function buildVariant(type: VariantType, tag: TagValue, node: Node): Value {
	const name = typeName(type);
	const declared = type.tags.find((candidate) => candidate.name === tag.name);

	if (declared === undefined) {
		throw new RuntimeError(`${name} has no tag named ${tag.name}`, tag.node);
	}

	const payloadType = declared.type();

	if (payloadType === undefined) {
		if (!tag.isCalled)
			return { kind: "variant", type, tag: tag.name, payload: undefined };

		throw new RuntimeError(`the tag ${tag.name} of ${name} holds no value`, tag.node);
	}

	if (tag.payload === undefined) {
		throw new RuntimeError(`the tag ${tag.name} of ${name} holds a value`, tag.node);
	}

	const payload = store(tag.payload, payloadType, node);

	return { kind: "variant", type, tag: tag.name, payload };
}

/** A variant made by naming its type: `shape.circle`, which may then be called. */
export function tagOfType(type: VariantType, name: string, node: Node): Value {
	const declared = type.tags.find((candidate) => candidate.name === name);

	if (declared === undefined) {
		throw new RuntimeError(`${typeName(type)} has no tag named ${name}`, node);
	}

	if (declared.type() === undefined) {
		return { kind: "variant", type, tag: name, payload: undefined };
	}

	return {
		kind: "builtin",
		name,
		takesTags: true,
		call: (callArguments) => {
			const tag: TagValue = {
				kind: "tag",
				name,
				payload: callArguments[0],
				isCalled: true,
				node
			};

			return buildVariant(type, tag, node);
		}
	};
}

/** The error for an operator used on values it does not work on. */
export function operatorError(
	operator: string,
	operands: Value[],
	node: Node
): RuntimeError {
	const kinds = operands.map(describe).join(" and ");

	return new RuntimeError(`${operator} cannot be used on ${kinds}`, node);
}

/**
 * Whether two values are the same all the way down, as the `eq` the compiler derives
 * for a type says. Gives nothing for two values that cannot be compared.
 */
function isEqual(left: Value, right: Value): boolean | undefined {
	/** Whether every pair is equal; nothing if any pair cannot be compared. */
	const areAllEqual = (lefts: Value[], rights: Value[]): boolean | undefined => {
		if (lefts.length !== rights.length) return false;

		let result: boolean | undefined = true;

		for (let index = 0; index < lefts.length; index++) {
			const pair = isEqual(lefts[index]!, rights[index]!);
			if (pair === undefined) return undefined;

			result = result && pair;
		}

		return result;
	};

	if (left.kind === "int" && right.kind === "int") return left.value === right.value;
	if (left.kind === "float" && right.kind === "float") return left.value === right.value;
	if (left.kind === "bool" && right.kind === "bool") return left.value === right.value;
	if (left.kind === "string" && right.kind === "string")
		return left.value === right.value;
	if (left.kind === "rune" && right.kind === "rune") return left.value === right.value;
	if (left.kind === "void" && right.kind === "void") return true;
	if (left.kind === "ref" && right.kind === "ref") return left.cell === right.cell;
	if (left.kind === "type" && right.kind === "type") return left.type === right.type;

	if (left.kind === "array" && right.kind === "array") {
		return areAllEqual(itemsOf(left), itemsOf(right));
	}

	if (left.kind === "record" && right.kind === "record") {
		if (left.type !== right.type) return undefined;

		return areAllEqual([...left.fields.values()], [...right.fields.values()]);
	}

	if (left.kind === "option" && right.kind === "option") {
		if (left.value === undefined || right.value === undefined)
			return left.value === right.value;

		return isEqual(left.value, right.value);
	}

	if (left.kind === "result" && right.kind === "result") {
		return left.isOk === right.isOk ? isEqual(left.value, right.value) : false;
	}

	if (left.kind === "variant" && right.kind === "variant") {
		if (left.type !== right.type) return undefined;
		if (left.tag !== right.tag) return false;
		if (left.payload === undefined || right.payload === undefined) return true;

		return isEqual(left.payload, right.payload);
	}

	return undefined;
}

/**
 * Works out a binary operator on two values. `and` and `or` are not here, because
 * they do not always work out their right side.
 */
export function binaryOperation(
	operator: string,
	left: Value,
	right: Value,
	node: Node
): Value {
	// A tag beside a variant is a tag of that variant's type.
	if (left.kind === "variant" && right.kind === "tag")
		right = buildVariant(left.type, right, node);
	if (right.kind === "variant" && left.kind === "tag")
		left = buildVariant(right.type, left, node);

	if (left.kind === "tag") throw unknownName(left);
	if (right.kind === "tag") throw unknownName(right);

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

	if (operator === "==" || operator === "!=") {
		const areEqual = isEqual(left, right);

		if (areEqual !== undefined)
			return { kind: "bool", value: areEqual === (operator === "==") };
	}

	throw operatorError(operator, [left, right], node);
}

/** The error for a value going to a typed place it does not belong in. */
function cannotBeUsedAs(value: Value, type: RuntimeType, node: Node): RuntimeError {
	return new RuntimeError(
		`${describe(value)} cannot be used as ${describeType(type)}`,
		node
	);
}

/**
 * Makes a literal array or record that found no type into what it is by default, all
 * the way down: a dynamic array, or a record of its own.
 */
function settle(value: Value, node: Node): void {
	if (value.kind === "array" && value.isLiteral) {
		value.isLiteral = false;
		value.shorthand = undefined;
		value.store = value.store.map((item) => store(item, undefined, node));
		value.element = value.store[0] && numberType(value.store[0]);
	}

	if (value.kind === "record" && value.isLiteral) {
		value.isLiteral = false;

		for (const [name, field] of value.fields) {
			value.fields.set(name, store(field, undefined, node));
		}
	}
}

/** Makes the fixed array that `@fill(value)` stands for, once its type is known. */
function enterFill(value: Value, type: RuntimeType | undefined, node: Node): Value {
	if (type?.kind !== "array" || type.form !== "fixed" || type.length === undefined) {
		throw new RuntimeError("@fill has no fixed array type to fill here", node);
	}

	const items: Value[] = [];

	for (let index = 0; index < type.length; index++) {
		// Each item is its own copy, so changing one leaves the others alone.
		items.push(copy(enter(value, type.element, node, true)));
	}

	return makeArray("fixed", items, type.element);
}

/** Gives an array the array type of the place it is going to. */
function enterArray(value: ArrayValue, type: ArrayType, node: Node): Value {
	if (!value.isLiteral) {
		if (type.form === "view") return value.form === "view" ? value : viewOf(value);

		const hasLength = type.length === undefined || type.length === lengthOf(value);
		if (value.form !== type.form || !hasLength) throw cannotBeUsedAs(value, type, node);

		return value;
	}

	const count = value.store.length;

	if (type.form === "fixed" && type.length !== undefined && type.length !== count) {
		throw new RuntimeError(
			`${describeType(type)} needs ${type.length} items, and was given ${count}`,
			node
		);
	}

	const items = value.store.map((item) => store(item, type.element, node));

	// A prefix may leave the type of the items out: `[..] {1}`.
	const element =
		type.element.kind === "unknown" ? items[0] && numberType(items[0]) : type.element;
	const made = makeArray(type.form === "fixed" ? "fixed" : "dynamic", items, element);

	return type.form === "view" ? viewOf(made) : made;
}

/** A view of the whole of an array. */
function viewOf(array: ArrayValue): ArrayValue {
	return { ...array, form: "view", length: lengthOf(array) };
}

/** Gives a record the record type of the place it is going to. */
function enterRecord(value: RecordValue, type: RecordType, node: Node): Value {
	if (value.isLiteral) return buildRecord(type, value.fields, node);

	// Inline record types with the same fields are one type, so two records that
	// were not built from a named type go together.
	const areBothInline = value.type?.name === undefined && type.name === undefined;

	if (value.type !== type && !areBothInline) throw cannotBeUsedAs(value, type, node);

	return value;
}

/** Builds a record of `type` from the fields a literal gave. */
function buildRecord(type: RecordType, given: Map<string, Value>, node: Node): Value {
	const name = typeName(type);
	const fields = new Map<string, Value>();

	for (const field of type.fields) {
		const value = given.get(field.name) ?? field.initial;

		if (value === undefined) {
			throw new RuntimeError(`${name} needs a value for its field ${field.name}`, node);
		}

		fields.set(field.name, store(value, field.type(), node));
	}

	for (const givenName of given.keys()) {
		if (!fields.has(givenName)) {
			throw new RuntimeError(`${name} has no field named ${givenName}`, node);
		}
	}

	return { kind: "record", type, fields, isLiteral: false };
}

/**
 * The type a value has, as far as it carries one. A variable declared without a type
 * keeps the type of its first value, and this is how that type is found.
 */
export function typeOf(value: Value): RuntimeType | undefined {
	if (value.kind === "record") return value.type;

	if (value.kind === "array" && value.element !== undefined) {
		const length = value.form === "fixed" ? value.store.length : undefined;

		return { kind: "array", form: value.form, length, element: value.element };
	}

	return numberType(value);
}

/** The type of a field of a record, when the record's type is known. */
export function fieldType(record: RecordValue, name: string): RuntimeType | undefined {
	return record.type?.fields.find((field) => field.name === name)?.type();
}

/** The UTF-8 bytes of a string. */
function bytesOf(text: StringValue): Uint8Array {
	text.bytes ??= new TextEncoder().encode(text.value);

	return text.bytes;
}

/** Reads an index as a whole number, which it must be. */
function indexNumber(index: Value, node: Node): number {
	if (index.kind !== "int") {
		throw new RuntimeError(
			`an index must be an integer, and this is ${describe(index)}`,
			node
		);
	}

	return Number(index.value);
}

/** What an array or a string is called in a message about going out of bounds. */
function sizeOf(target: ArrayValue | StringValue): string {
	return target.kind === "array"
		? `an array of ${lengthOf(target)} items`
		: `a string of ${bytesOf(target).length} bytes`;
}

/**
 * Checks an index into an array or a string, and gives it as a number. An index
 * outside stops the program.
 */
export function checkIndex(
	target: ArrayValue | StringValue,
	index: Value,
	node: Node
): number {
	const position = indexNumber(index, node);
	const length = target.kind === "array" ? lengthOf(target) : bytesOf(target).length;

	if (position < 0 || position >= length) {
		throw new RuntimeError(
			`index ${position} is out of bounds for ${sizeOf(target)}`,
			node
		);
	}

	return position;
}

/** Works out `target[index]`: an item, a byte, or a slice when the index is a range. */
export function indexValue(target: Value, index: Value, node: Node): Value {
	if (target.kind !== "array" && target.kind !== "string") {
		throw new RuntimeError(`${describe(target)} cannot be indexed`, node);
	}

	if (index.kind === "range") return slice(target, index, node);

	const position = checkIndex(target, index, node);

	if (target.kind === "array") return target.store[target.offset + position]!;

	return {
		kind: "int",
		value: BigInt(bytesOf(target)[position]!),
		type: u8Type,
		isLiteral: false
	};
}

/** Cuts a view from an array, or a piece from a string. */
function slice(
	target: ArrayValue | StringValue,
	range: Extract<Value, { kind: "range" }>,
	node: Node
): Value {
	const length = target.kind === "array" ? lengthOf(target) : bytesOf(target).length;
	const start = range.from === undefined ? 0 : indexNumber(range.from, node);
	const last = range.to === undefined ? length : indexNumber(range.to, node);
	const end = range.isInclusive && range.to !== undefined ? last + 1 : last;

	if (start < 0 || end > length || start > end) {
		const from = range.from === undefined ? "" : start;
		const to = range.to === undefined ? "" : last;

		throw new RuntimeError(
			`slice ${from}${range.isInclusive ? "..=" : ".."}${to} is out of bounds for ${sizeOf(target)}`,
			node
		);
	}

	if (target.kind === "array") {
		return {
			...target,
			form: "view",
			offset: target.offset + start,
			length: end - start
		};
	}

	const bytes = bytesOf(target);

	// A byte that continues a character has the bits 10 at its top.
	const splits = (position: number) =>
		position < bytes.length && (bytes[position]! & 0xc0) === 0x80;

	if (splits(start) || splits(end)) {
		throw new RuntimeError("this slice would split a character", node);
	}

	return { kind: "string", value: new TextDecoder().decode(bytes.subarray(start, end)) };
}

/** The methods that change the array they are called on. */
export const changingMethods = new Set(["push", "pop", "clear"]);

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

/** Calls a method of an array. */
export function callArrayMethod(
	target: ArrayValue,
	name: string,
	callArguments: Value[],
	node: Node
): Value {
	const isDynamicOnly = changingMethods.has(name);
	const isKnown = ["len", "is_empty", "clone", "get"].includes(name) || isDynamicOnly;

	if (!isKnown || (isDynamicOnly && target.form !== "dynamic")) {
		throw new RuntimeError(`${describe(target)} has no method named ${name}`, node);
	}

	expectArguments(name, callArguments, name === "push" || name === "get" ? 1 : 0, node);

	switch (name) {
		case "len":
			return int(BigInt(lengthOf(target)));

		case "is_empty":
			return { kind: "bool", value: lengthOf(target) === 0 };

		case "get": {
			const position = indexNumber(callArguments[0]!, node);
			const isInside = position >= 0 && position < lengthOf(target);

			return {
				kind: "option",
				value: isInside ? target.store[target.offset + position] : undefined
			};
		}

		case "clone": {
			const form = target.form === "fixed" ? "fixed" : "dynamic";

			return makeArray(form, itemsOf(target).map(copy), target.element);
		}

		case "push": {
			const item = callArguments[0]!;

			// An array that began empty takes the type of the first number put in it.
			const stored = store(item, target.element, node);
			target.element ??= numberType(stored);
			target.store.push(stored);

			return voidValue;
		}

		case "pop":
			return { kind: "option", value: target.store.pop() };

		default:
			target.store.length = 0;

			return voidValue;
	}
}

/** Calls a method of a string. */
export function callStringMethod(
	target: StringValue,
	name: string,
	callArguments: Value[],
	node: Node
): Value {
	if (!["len", "is_empty", "rune_count", "runes", "trim"].includes(name)) {
		throw new RuntimeError(`a string has no method named ${name}`, node);
	}

	expectArguments(name, callArguments, 0, node);

	switch (name) {
		case "len":
			return int(BigInt(bytesOf(target).length));

		case "is_empty":
			return { kind: "bool", value: target.value === "" };

		case "rune_count":
			return int(BigInt([...target.value].length));

		case "runes": {
			const runes = [...target.value].map((character): Value => ({
				kind: "rune",
				value: character.codePointAt(0)!,
				isLiteral: false
			}));

			return makeArray("dynamic", runes, { kind: "rune" });
		}

		default:
			return { kind: "string", value: trimBlanks(target.value) };
	}
}

/** The runes Unicode gives the White_Space property, which are what `trim` takes off. */
const BLANKS =
	"\\t-\\r \\u0085\\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000";

/** The blank runes at the two ends of a string. */
const BLANK_ENDS = new RegExp(`^[${BLANKS}]+|[${BLANKS}]+$`, "g");

/**
 * A string without the blank runes at its two ends. JavaScript's own `trim` takes
 * a different set: it keeps U+0085 and takes U+FEFF.
 */
function trimBlanks(text: string): string {
	return text.replace(BLANK_ENDS, "");
}
