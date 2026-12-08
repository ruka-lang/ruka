/**
 * What a Ruka value is while the interpreter runs a program, and how values and types
 * are shown and named in messages.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import type { Node, Parameter, TypeNode } from "./syntax.ts";

/** An error that stops a running program, and the code it happened in. */
export class RuntimeError extends Error {
	start: number;
	length: number;
	/** The calls the error passed through on its way out, innermost first. */
	trace: { name: string; calledAt: number | undefined; file?: string | undefined }[] = [];
	/** The file the error is in, once a call or a file it passed through has said. */
	file: string | undefined;

	constructor(message: string, node: { start: number; end: number }) {
		super(message);

		this.start = node.start;
		this.length = node.end - node.start;
	}
}

/** An integer type: its width, whether it has a sign, and the name it was written with. */
export type IntegerType = { kind: "int"; bits: number; isSigned: boolean; name: string };

/** A float type: `f32`, or `float`, which is also `f64`. */
export type FloatType = { kind: "float"; bits: 32 | 64 };

/**
 * A type as far as the interpreter follows it. Only number types change what a value
 * is; a type it does not follow is `unknown`, and values pass through it untouched.
 */
export type RuntimeType =
	| IntegerType
	| FloatType
	| ArrayType
	| RecordType
	| VariantType
	| { kind: "option"; inner: RuntimeType }
	| {
			/** `!T` leaves the type of the error to be worked out; `T!E` writes it. */
			kind: "result";
			value: RuntimeType;
			error: RuntimeType | undefined;
	  }
	| { kind: "bool" | "rune" | "string" | "void" | "unknown" };

/**
 * Something declared on a type with a receiver: a method, which takes `self`, or an
 * associated function or constant. Its value is worked out when first asked for.
 */
export type Member = { isMethod: boolean; value: () => Value };

/** A variant type. Two variant types are the same only if they are the same object. */
export type VariantType = {
	kind: "variant";
	/** The name it was declared under. */
	name: string | undefined;
	/** The integer type its tags are stored as, when its tags are given numbers. */
	backing: IntegerType | undefined;
	tags: {
		name: string;
		/** The type of what the tag holds, or nothing when it holds nothing. */
		type: () => RuntimeType | undefined;
		/** The number the tag is stored as, in a variant with a backing type. */
		value: bigint | undefined;
	}[];
	members: Map<string, Member>;
};

/** An array type. A fixed array whose length is left to its literal has none here. */
export type ArrayType = {
	kind: "array";
	form: "dynamic" | "fixed" | "view";
	length: number | undefined;
	element: RuntimeType;
};

/** A record type. Two record types are the same only if they are the same object. */
export type RecordType = {
	kind: "record";
	/** The name it was declared under. An inline record type has none. */
	name: string | undefined;
	fields: {
		name: string;
		/**
		 * The field's type, worked out when first asked for, because a record may
		 * name a type that is declared after it.
		 */
		type: () => RuntimeType;
		/** The value the field has when a literal leaves it out. */
		initial: Value | undefined;
	}[];
	members: Map<string, Member>;
};

/**
 * The names a piece of code can see, and the scope around it. A closure keeps the
 * scope it was made in, which is how it reaches the variables it captured.
 */
export type Scope = {
	bindings: Map<string, Binding>;
	parent: Scope | undefined;
	/**
	 * At file scope: the names whose declarations have not been worked out yet, each
	 * with what works it out. This is what lets a file's declarations come in any order.
	 */
	pending?: Map<string, () => void>;
	/** The statements of the file or block, to find the types it declares. */
	declarations?: Node[];
	/** At file scope: the path of the file. */
	file?: string;
};

/** The binding of `name` in `scope` itself, worked out first if it is still waiting. */
export function ownBinding(scope: Scope, name: string): Binding | undefined {
	scope.pending?.get(name)?.();

	return scope.bindings.get(name);
}

/** A name's value, whether it can be given another, and the type it was declared with. */
export type Binding = { value: Value; isMutable: boolean; type: RuntimeType | undefined };

/** A function written in Ruka, with the scope it was made in. */
export type FunctionValue = {
	kind: "function";
	/** The name it was declared under, for messages. */
	name: string | undefined;
	parameters: Parameter[];
	returnType: TypeNode | undefined;
	body: Node;
	scope: Scope;
};

/** An integer value. */
export type IntegerValue = {
	kind: "int";
	value: bigint;
	type: IntegerType;
	/**
	 * Whether this came from a literal, or from literals and constants alone. Such a
	 * value has no type of its own yet, and takes the type of the place it goes to.
	 */
	isLiteral: boolean;
};

/**
 * An array of any of the three kinds. A dynamic or fixed array owns its `store`. A view
 * looks at part of another array's store, from `offset` for `length` items.
 */
export type ArrayValue = {
	kind: "array";
	form: "dynamic" | "fixed" | "view";
	store: Value[];
	offset: number;
	/** How many items a view has. The others have as many as their store. */
	length: number;
	/** The type of the items, when it is known. */
	element: RuntimeType | undefined;
	/** Whether this is a literal that has not reached a place that gives it a type. */
	isLiteral: boolean;
	/**
	 * The names, when a literal held nothing but names: `{x, y}`. A record type turns
	 * such a literal into a record with those fields.
	 */
	shorthand: string[] | undefined;
};

/** A record. `isLiteral` means what it does for an array. */
export type RecordValue = {
	kind: "record";
	type: RecordType | undefined;
	fields: Map<string, Value>;
	isLiteral: boolean;
};

/** A value of a variant type: one of its tags, and what the tag holds. */
export type VariantValue = {
	kind: "variant";
	type: VariantType;
	tag: string;
	payload: Value | undefined;
};

/**
 * A name that nothing declares, which may be a tag: `empty`, or `circle(2.0)` once it
 * is called. It becomes a variant when it reaches a place with a variant type, and is
 * an unknown name if it never does.
 */
export type TagValue = {
	kind: "tag";
	name: string;
	payload: Value | undefined;
	/** Whether the tag was called, which is how it is given what it holds. */
	isCalled: boolean;
	/** Where the name was written, for the error if it turns out to be no tag. */
	node: Node;
};

/** A string. Its UTF-8 bytes are worked out the first time something asks for them. */
export type StringValue = { kind: "string"; value: string; bytes?: Uint8Array };

/** A float value. `isLiteral` means what it does for an integer. */
export type FloatValue = {
	kind: "float";
	value: number;
	bits: 32 | 64;
	isLiteral: boolean;
};

/** A value of a running program. */
export type Value =
	| IntegerValue
	| FloatValue
	| { kind: "bool"; value: boolean }
	| StringValue
	| {
			/** A rune holds the number of one Unicode character. */
			kind: "rune";
			value: number;
			isLiteral: boolean;
	  }
	| ArrayValue
	| RecordValue
	| {
			/** A handle to a value that every copy of the handle shares. */
			kind: "ref";
			cell: { value: Value };
	  }
	| {
			/** `some(value)`, or `none` when there is no value. */
			kind: "option";
			value: Value | undefined;
	  }
	| VariantValue
	| TagValue
	| {
			/** `ok(value)` or `err(error)`. */
			kind: "result";
			isOk: boolean;
			value: Value;
	  }
	| {
			/** `@fill(value)` before it reaches the fixed array type it fills. */
			kind: "fill";
			value: Value;
	  }
	| { kind: "void" }
	| {
			kind: "range";
			from: Value | undefined;
			to: Value | undefined;
			isInclusive: boolean;
	  }
	| FunctionValue
	| {
			/** A function of the prelude, written in TypeScript. */
			kind: "builtin";
			name: string;
			/**
			 * Whether an argument may be a tag that has not found its type, which
			 * the function then passes on to the place that gives it one.
			 */
			takesTags?: boolean;
			/** `node` is the call, for the place of an error. */
			call: (callArguments: Value[], node: Node) => Value;
	  }
	| { kind: "type"; type: RuntimeType }
	| {
			/** A file, as `@import` gives it: the record of its declarations. */
			kind: "file";
			path: string;
			scope: Scope;
	  }
	| {
			/**
			 * `@cast(value)` before it reaches a place with a type, which is what
			 * says what to cast to.
			 */
			kind: "cast";
			value: Value;
	  };

export const voidValue: Value = { kind: "void" };

export const intType: IntegerType = {
	kind: "int",
	bits: 64,
	isSigned: true,
	name: "int"
};

/** An `int`: 64 bits, signed. */
export function int(value: bigint): IntegerValue {
	return { kind: "int", value, type: intType, isLiteral: false };
}

/** A float of `bits`, holding `value` as closely as that many bits can. */
export function float(value: number, bits: 32 | 64 = 64, isLiteral = false): FloatValue {
	return {
		kind: "float",
		value: bits === 32 ? Math.fround(value) : value,
		bits,
		isLiteral
	};
}

/** How many items an array has. */
export function lengthOf(array: ArrayValue): number {
	return array.form === "view" ? array.length : array.store.length;
}

/** The items of an array, in order. */
export function itemsOf(array: ArrayValue): Value[] {
	return array.form === "view"
		? array.store.slice(array.offset, array.offset + array.length)
		: array.store;
}

/** The name of a type, as it is written in source. */
export function typeName(type: RuntimeType): string {
	if (type.kind === "int") return type.name;
	if (type.kind === "float") return type.bits === 32 ? "f32" : "float";
	if (type.kind === "record") return type.name ?? "record";
	if (type.kind === "variant") return type.name ?? "variant";
	if (type.kind === "option") return `?${typeName(type.inner)}`;

	if (type.kind === "result") {
		return type.error === undefined
			? `!${typeName(type.value)}`
			: `${typeName(type.value)}!${typeName(type.error)}`;
	}

	if (type.kind === "array") {
		const brackets =
			type.form === "dynamic"
				? "[..]"
				: type.form === "view"
					? "[]"
					: `[${type.length ?? ""}]`;

		return brackets + typeName(type.element);
	}

	return type.kind;
}

/** A type with its article, for a message: `an int`, `a u8`, `an f32`. */
export function describeType(type: RuntimeType): string {
	if (type.kind === "unknown") return "this type";

	const name = typeName(type);

	// The article follows how the name is said: "an eye-eight", "an eff-thirty-two".
	return `${/^(i|f\d|[aeo])/.test(name) ? "an" : "a"} ${name}`;
}

/** What kind of value this is, with its article, for a message: `an int`, `a string`. */
export function describe(value: Value): string {
	switch (value.kind) {
		case "int":
			return describeType(value.type);

		case "float":
			return describeType({ kind: "float", bits: value.bits });

		case "builtin":
			return "a function";

		case "array":
			return value.form === "view" ? "a view" : `a ${value.form} array`;

		case "record":
			return value.type === undefined ? "a record" : describeType(value.type);

		case "option":
			return "an option";

		case "fill":
			return "@fill";

		case "variant":
			return describeType(value.type);

		default:
			return `a ${value.kind}`;
	}
}

/** A value as it is shown inside an array or a record, where text is put in quotes. */
export function showInside(value: Value): string {
	if (value.kind === "string") return JSON.stringify(value.value);
	if (value.kind === "rune") return `'${String.fromCodePoint(value.value)}'`;

	return show(value);
}

/** A value as text, as `@println` and a string's braces show it. */
export function show(value: Value): string {
	switch (value.kind) {
		case "int":
			return value.value.toString();

		case "float": {
			if (Number.isNaN(value.value)) return "nan";
			if (!Number.isFinite(value.value)) return value.value > 0 ? "inf" : "-inf";

			const text = String(value.value);

			return /[.e]/.test(text) ? text : `${text}.0`;
		}

		case "bool":
			return String(value.value);

		case "string":
			return value.value;

		case "rune":
			return String.fromCodePoint(value.value);

		case "void":
			return "void";

		case "range": {
			const from = value.from === undefined ? "" : show(value.from);
			const to = value.to === undefined ? "" : show(value.to);

			return `${from}${value.isInclusive ? "..=" : ".."}${to}`;
		}

		case "function":
			return value.name === undefined ? "<function>" : `<function ${value.name}>`;

		case "builtin":
			return `<function @${value.name}>`;

		case "type":
			return typeName(value.type);

		case "file":
			return `<file ${value.path}>`;

		case "cast":
			return "<cast>";

		case "array":
			return `{${itemsOf(value).map(showInside).join(", ")}}`;

		case "record": {
			const fields = [...value.fields].map(
				([name, field]) => `${name} = ${showInside(field)}`
			);
			const prefix = value.type?.name === undefined ? "" : `${value.type.name} `;

			return `${prefix}{${fields.join(", ")}}`;
		}

		case "ref":
			return `ref(${showInside(value.cell.value)})`;

		case "option":
			return value.value === undefined ? "none" : `some(${showInside(value.value)})`;

		case "fill":
			return "<fill>";

		case "result":
			return `${value.isOk ? "ok" : "err"}(${showInside(value.value)})`;

		case "variant":
		case "tag": {
			const name = value.kind === "variant" ? value.tag : value.name;

			return value.payload === undefined ? name : `${name}(${showInside(value.payload)})`;
		}
	}
}
