/**
 * The part of `std` that the interpreter provides itself, because it cannot be written
 * in Ruka yet. For now that is `std.testing`.
 *
 * Author: dwclake
 * Created: 2026-12-07
 */

import { binaryOperation } from "./data.ts";
import { showInside, voidValue, type Value } from "./values.ts";

/** A record whose fields are the given values, as a file's declarations are. */
function namespace(fields: Record<string, Value>): Value {
	return {
		kind: "record",
		type: undefined,
		fields: new Map(Object.entries(fields)),
		isLiteral: false
	};
}

/**
 * `std.testing.expect_eq(actual, expected)`: `ok` when the two are equal, and otherwise
 * an `err` that says what was expected and what was found.
 */
const expectEqual: Value = {
	kind: "builtin",
	name: "expect_eq",
	// A tag may be compared with a variant, which is what gives the tag its type.
	takesTags: true,
	call: (callArguments, node) => {
		const [actual, expected] = callArguments;

		if (actual === undefined || expected === undefined || callArguments.length !== 2) {
			return {
				kind: "result",
				isOk: false,
				value: {
					kind: "string",
					value: "expect_eq takes the value found and the value expected"
				}
			};
		}

		const areEqual = binaryOperation("==", actual, expected, node);
		if (areEqual.kind === "bool" && areEqual.value)
			return { kind: "result", isOk: true, value: voidValue };

		const message = `expected ${showInside(expected)}, found ${showInside(actual)}`;

		return { kind: "result", isOk: false, value: { kind: "string", value: message } };
	}
};

/** What `@import("std")` gives. */
export const standardLibrary: Value = namespace({
	testing: namespace({ expect_eq: expectEqual })
});
