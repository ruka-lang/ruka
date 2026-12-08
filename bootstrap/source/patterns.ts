/**
 * Patterns in the interpreter: whether a value fits a pattern, and the names the
 * pattern gives to the parts of it.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { binaryOperation, store } from "./data.ts";
import type { Node, Pattern } from "./syntax.ts";
import {
	describe,
	lengthOf,
	ownBinding,
	RuntimeError,
	typeName,
	type Binding,
	type Value
} from "./values.ts";

/** What matching needs from the code around the pattern. */
export type Matching = {
	/** Works out a value written inside a pattern, such as a literal or the end of a range. */
	evaluate: (node: Node) => Value;
	/** Where the names of the pattern go. */
	bindings: Map<string, Binding>;
	/** Whether the names can be assigned to, as they can under `var`. */
	isMutable: boolean;
	/** The code the pattern belongs to, for errors. */
	node: Node;
};

/**
 * Says whether `value` fits `pattern`, and gives the pattern's names their values.
 * Names bound before a mismatch is found are left behind, so each attempt needs
 * bindings of its own.
 */
export function matchPattern(
	pattern: Pattern,
	value: Value,
	matching: Matching
): boolean {
	const { node } = matching;

	switch (pattern.kind) {
		case "wildcard":
			return true;

		case "bind": {
			// A bare name is a tag when the value has a tag of that name.
			const asTag =
				pattern.qualifiers.length === 0 ? fitsBareTag(pattern.name, value) : undefined;
			if (asTag !== undefined) return asTag;

			matching.bindings.set(pattern.name, {
				value: store(value, undefined, node),
				isMutable: matching.isMutable || pattern.qualifiers.includes("var"),
				type: undefined
			});

			return true;
		}

		case "value":
			return isTrue(binaryOperation("==", value, matching.evaluate(pattern.value), node));

		case "range": {
			const from = pattern.from && matching.evaluate(pattern.from);
			const to = pattern.to && matching.evaluate(pattern.to);

			const isAfterStart =
				from === undefined || isTrue(binaryOperation(">=", value, from, node));
			if (!isAfterStart) return false;

			const endOperator = pattern.isInclusive ? "<=" : "<";

			return to === undefined || isTrue(binaryOperation(endOperator, value, to, node));
		}

		case "tag":
			return fitsTag(pattern.path.at(-1)!, pattern.payload, value, matching);

		case "as": {
			// A bare name on the left of `as` is not bound itself, unless it is a tag.
			const leftFits =
				pattern.left.kind === "bind"
					? (fitsBareTag(pattern.left.name, value) ?? true)
					: matchPattern(pattern.left, value, matching);

			return leftFits && matchPattern(pattern.right, value, matching);
		}

		case "alternatives":
			return pattern.options.some((option) => matchPattern(option, value, matching));

		case "collection": {
			const inside: Matching =
				pattern.qualifier === "var" ? { ...matching, isMutable: true } : matching;

			return matchCollection(pattern.items, value, inside);
		}
	}
}

/** Whether a value that an operator gave is `true`. */
function isTrue(value: Value): boolean {
	return value.kind === "bool" && value.value;
}

/**
 * Whether a value has the tag a bare name stands for. Gives nothing when the name is
 * not a tag of the value, in which case the name is one to bind.
 */
function fitsBareTag(name: string, value: Value): boolean | undefined {
	if (value.kind === "option" && name === "none") return value.value === undefined;

	if (value.kind === "variant" && value.type.tags.some((tag) => tag.name === name)) {
		return value.tag === name;
	}

	// A tag that never found its type can only be told apart by its name.
	if (value.kind === "tag" && value.name === name) return true;

	return undefined;
}

/** Whether a value has a tag, and what the tag holds fits the pattern given for it. */
function fitsTag(
	name: string,
	payload: Pattern | undefined,
	value: Value,
	matching: Matching
): boolean {
	let held: Value | undefined;

	if (value.kind === "option" && (name === "some" || name === "none")) {
		if ((name === "some") !== (value.value !== undefined)) return false;

		held = value.value;
	} else if (value.kind === "result" && (name === "ok" || name === "err")) {
		if ((name === "ok") !== value.isOk) return false;

		held = value.value;
	} else if (value.kind === "variant") {
		if (!value.type.tags.some((tag) => tag.name === name)) {
			throw new RuntimeError(
				`${typeName(value.type)} has no tag named ${name}`,
				matching.node
			);
		}

		if (value.tag !== name) return false;

		held = value.payload;
	} else if (value.kind === "tag") {
		if (value.name !== name) return false;

		held = value.payload;
	} else {
		throw new RuntimeError(`${describe(value)} has no tags to match`, matching.node);
	}

	if (payload === undefined) return true;

	return held !== undefined && matchPattern(payload, held, matching);
}

/** Takes a record or an array apart. */
function matchCollection(items: Pattern[], value: Value, matching: Matching): boolean {
	const target = value.kind === "ref" ? value.cell.value : value;

	if (target.kind === "record" || target.kind === "file") {
		return items.every((item) => {
			// `{x}` takes the field `x`, and `{x as inner}` matches it against `inner`.
			const isRenamed = item.kind === "as" && item.left.kind === "bind";
			const selector = isRenamed ? item.left : item;

			if (selector.kind !== "bind") {
				throw new RuntimeError(
					"a record pattern takes fields by their names",
					matching.node
				);
			}

			// An imported file is taken apart by the names it declares.
			const field =
				target.kind === "record"
					? target.fields.get(selector.name)
					: ownBinding(target.scope, selector.name)?.value;

			if (field === undefined) {
				throw new RuntimeError(
					target.kind === "record"
						? `${describe(target)} has no field named ${selector.name}`
						: `${target.path} declares nothing named ${selector.name}`,
					matching.node
				);
			}

			if (isRenamed) return matchPattern(item.right, field, matching);

			matching.bindings.set(selector.name, {
				value: store(field, undefined, matching.node),
				isMutable: matching.isMutable || selector.qualifiers.includes("var"),
				type: undefined
			});

			return true;
		});
	}

	if (target.kind !== "array") {
		throw new RuntimeError(`${describe(target)} cannot be taken apart`, matching.node);
	}

	const length = lengthOf(target);

	if (target.form === "fixed" && items.length > length) {
		throw new RuntimeError(
			`this pattern has ${items.length} names, and the array has ${length} items`,
			matching.node
		);
	}

	return items.every((item, index) => {
		const element = index < length ? target.store[target.offset + index] : undefined;

		// The length of a dynamic array or a view is not known ahead, so each name
		// is an option.
		const given: Value =
			target.form === "fixed" ? element! : { kind: "option", value: element };

		return matchPattern(item, given, matching);
	});
}
