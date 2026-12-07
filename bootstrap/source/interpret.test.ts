/**
 * Tests of the interpreter's core: values, names, arithmetic, control flow, functions
 * and closures, and the limits that stop a program that will not end.
 *
 * Author: dwclake
 * Created: 2026-12-06
 */

import { describe, expect, test } from "bun:test";
import { evaluateBody, evaluateSource, runFile } from "./interpret.ts";
import { show } from "./values.ts";

/** The value of an expression, as text. */
function value(source: string): string {
	return show(evaluateSource(source));
}

/** The value of a block of statements, as text. */
function result(source: string): string {
	return show(evaluateBody(source));
}

/** What a whole program prints. It must run without an error. */
function output(source: string): string {
	const run = runFile(source);

	expect(run.errors).toEqual([]);

	return run.output;
}

/** The message of the error that stops a block of statements. */
function failure(source: string, stepLimit?: number): string {
	try {
		evaluateBody(source, { stepLimit });
	} catch (error) {
		return (error as Error).message;
	}

	return "no error";
}

describe("literals", () => {
	test("integers in each base", () => {
		expect(value("42")).toBe("42");
		expect(value("1_000_000")).toBe("1000000");
		expect(value("0xFF")).toBe("255");
		expect(value("0o17")).toBe("15");
		expect(value("0b1010")).toBe("10");
	});

	test("floats always show a fraction", () => {
		expect(value("1.5")).toBe("1.5");
		expect(value("2.0")).toBe("2.0");
		expect(value("1e3")).toBe("1000.0");
	});

	test("booleans, strings and runes", () => {
		expect(value("true")).toBe("true");
		expect(value(`"hello"`)).toBe("hello");
		expect(value("'a'")).toBe("a");
	});
});

describe("arithmetic", () => {
	test("on integers", () => {
		expect(value("1 + 2 * 3")).toBe("7");
		expect(value("10 - 4 - 3")).toBe("3");
		expect(value("2 ** 10")).toBe("1024");
		expect(value("-5 + 2")).toBe("-3");
	});

	test("integer division drops the fraction, towards zero", () => {
		expect(value("7 / 2")).toBe("3");
		expect(value("-7 / 2")).toBe("-3");
	});

	test("the remainder takes the sign of the number divided", () => {
		expect(value("7 % 3")).toBe("1");
		expect(value("-7 % 3")).toBe("-1");
	});

	test("on floats", () => {
		expect(value("1.5 + 2.25")).toBe("3.75");
		expect(value("7.0 / 2.0")).toBe("3.5");
		expect(value("2.0 ** 0.5 * 2.0 ** 0.5 > 1.99")).toBe("true");
		expect(value("-1.5")).toBe("-1.5");
	});

	test("a whole-number literal beside a float is a float", () => {
		expect(value("1.5 * 2")).toBe("3.0");
		expect(value("1 + 0.5")).toBe("1.5");
		expect(result("let total = 9.0\ntotal / 2")).toBe("4.5");
		expect(result("let total = 9.0\ntotal * -1")).toBe("-9.0");
	});

	test("an integer value and a float do not mix", () => {
		expect(failure("let count = 3\ncount * 0.5")).toBe(
			"* cannot be used on an int and a float"
		);
	});

	test("dividing by zero stops the program", () => {
		expect(failure("1 / 0")).toBe("division by zero");
		expect(failure("1 % 0")).toBe("division by zero");
	});

	test("an int that overflows stops the program", () => {
		expect(failure("9_223_372_036_854_775_807 + 1")).toBe("integer overflow");
		expect(failure("-9_223_372_036_854_775_807 - 2")).toBe("integer overflow");
		expect(failure("2 ** 64")).toBe("integer overflow");
	});

	test("strings join with +", () => {
		expect(value(`"ab" + "cd"`)).toBe("abcd");
	});

	test("an operator on the wrong kind of value", () => {
		expect(failure(`1 + "a"`)).toBe("+ cannot be used on an int and a string");
		expect(failure("-true")).toBe("- cannot be used on a bool");
		expect(failure("not 1.5")).toBe("not cannot be used on a float");
	});
});

describe("comparison and logic", () => {
	test("numbers compare", () => {
		expect(value("1 < 2")).toBe("true");
		expect(value("2 <= 2")).toBe("true");
		expect(value("3 > 4")).toBe("false");
		expect(value("1.5 >= 2")).toBe("false");
	});

	test("values of one kind are equal or not", () => {
		expect(value("1 == 1")).toBe("true");
		expect(value("1 != 1")).toBe("false");
		expect(value(`"a" == "a"`)).toBe("true");
		expect(value("true != false")).toBe("true");
		expect(value("'a' == 'a'")).toBe("true");
	});

	test("strings compare by their characters", () => {
		expect(value(`"apple" < "banana"`)).toBe("true");
	});

	test("values of different kinds cannot be compared", () => {
		expect(failure(`1 == "1"`)).toBe("== cannot be used on an int and a string");
	});

	test("and, or and not", () => {
		expect(value("true and false")).toBe("false");
		expect(value("true or false")).toBe("true");
		expect(value("not true")).toBe("false");
	});

	test("and and or stop as soon as the answer is known", () => {
		expect(value("false and 1 / 0 == 0")).toBe("false");
		expect(value("true or 1 / 0 == 0")).toBe("true");
	});
});

describe("strings", () => {
	test("code in braces is worked out and put in the text", () => {
		expect(value(`"total: {1 + 2}"`)).toBe("total: 3");
		expect(result(`let name = "ruka"\n"hello, {name}!"`)).toBe("hello, ruka!");
		expect(value(`"{1.0} {true} {'x'} {"in"}"`)).toBe("1.0 true x in");
	});
});

describe("names", () => {
	test("let, var and const give a value a name", () => {
		expect(result("let a = 1\nvar b = 2\nconst c = 3\na + b + c")).toBe("6");
	});

	test("a var can be given a new value", () => {
		expect(result("var count = 1\ncount = count + 1\ncount")).toBe("2");
	});

	test("a let cannot", () => {
		expect(failure("let count = 1\ncount = 2")).toBe(
			"count cannot be assigned to, because it was not declared with var"
		);
	});

	test("a name that was never declared", () => {
		expect(failure("total + 1")).toBe("there is no total here");
		expect(failure("total = 1")).toBe("there is no total here");
	});

	test("a name may be declared again, hiding the earlier one", () => {
		expect(result("let a = 1\nlet a = a + 1\na")).toBe("2");
	});

	test("a name declared in a block ends with the block", () => {
		expect(failure("if (true) {\n    let inner = 1\n}\ninner")).toBe(
			"there is no inner here"
		);
	});

	test("a block can reach and change the names around it", () => {
		expect(result("var total = 0\nif (true) {\n    total = 5\n}\ntotal")).toBe("5");
	});

	test("a block ends with a value only when its last statement is one", () => {
		expect(result("let a = 1")).toBe("void");
		expect(result("")).toBe("void");
	});
});

describe("if", () => {
	test("gives the value of the branch taken", () => {
		expect(value(`if (1 < 2) "yes" else "no"`)).toBe("yes");
		expect(value(`if (1 > 2) "yes" else "no"`)).toBe("no");
	});

	test("chains", () => {
		expect(
			result(`let n = 0\nif (n > 0) "more" else if (n < 0) "less" else "none"`)
		).toBe("none");
	});

	test("with blocks", () => {
		expect(
			result(
				"let n = 5\nif (n > 3) {\n    let double = n * 2\n\n    double + 1\n} else {\n    0\n}"
			)
		).toBe("11");
	});

	test("without else it has no value", () => {
		expect(value("if (false) 1")).toBe("void");
	});

	test("the condition must be a bool", () => {
		expect(failure("if (1) 2")).toBe("a condition must be a bool, and this is an int");
	});
});

describe("loops", () => {
	test("while runs as long as its condition holds", () => {
		expect(
			result(
				"var i = 0\nvar total = 0\nwhile (i < 5) {\n    total = total + i\n    i = i + 1\n}\ntotal"
			)
		).toBe("10");
	});

	test("for goes through a range, which leaves out its end", () => {
		expect(result("var total = 0\nfor (i in 0..5) { total = total + i }\ntotal")).toBe(
			"10"
		);
	});

	test("a range with ..= takes in its end", () => {
		expect(result("var total = 0\nfor (i in 1..=5) { total = total + i }\ntotal")).toBe(
			"15"
		);
	});

	test("a range that is empty runs nothing", () => {
		expect(result("var count = 0\nfor (i in 5..5) { count = count + 1 }\ncount")).toBe(
			"0"
		);
		expect(result("var count = 0\nfor (i in 5..0) { count = count + 1 }\ncount")).toBe(
			"0"
		);
	});

	test("for without a name only repeats", () => {
		expect(result("var count = 0\nfor (0..3) { count = count + 1 }\ncount")).toBe("3");
	});

	test("break leaves the loop", () => {
		expect(
			result("var i = 0\nwhile (true) {\n    if (i == 3) break\n\n    i = i + 1\n}\ni")
		).toBe("3");
	});

	test("continue goes to the next turn", () => {
		expect(
			result(
				"var total = 0\nfor (i in 0..6) {\n    if (i % 2 == 0) continue\n\n    total = total + i\n}\ntotal"
			)
		).toBe("9");
	});

	test("break and continue can name an outer loop", () => {
		expect(
			result(
				"var count = 0\nouter: for (a in 0..3) {\n    for (b in 0..3) {\n        if (b == 1) continue outer\n        if (a == 2) break outer\n\n        count = count + 1\n    }\n}\ncount"
			)
		).toBe("2");
	});

	test("the name of a for loop is new on each turn", () => {
		expect(failure("for (i in 0..2) i\ni")).toBe("there is no i here");
	});
});

describe("functions", () => {
	test("a function gives the value its block ends with", () => {
		expect(result("let double = (n) { n * 2 }\ndouble(21)")).toBe("42");
	});

	test("return leaves the function early", () => {
		expect(
			result("let sign = (n) {\n    if (n < 0) return -1\n\n    1\n}\nsign(-5) + sign(5)")
		).toBe("0");
	});

	test("return with no value gives void", () => {
		expect(result("let nothing = () { return }\nnothing()")).toBe("void");
	});

	test("a function may call itself", () => {
		expect(
			output(
				"const fibonacci = (n) {\n    if (n < 2) return n\n\n    fibonacci(n - 1) + fibonacci(n - 2)\n}\n\nconst main = () {\n    @println(fibonacci(20))\n}"
			)
		).toBe("6765\n");
	});

	test("functions at the top of a file may call each other in any order", () => {
		expect(
			output(
				"const main = () {\n    @println(is_even(10))\n}\n\nconst is_even = (n) {\n    if (n == 0) return true\n\n    is_odd(n - 1)\n}\n\nconst is_odd = (n) {\n    if (n == 0) return false\n\n    is_even(n - 1)\n}"
			)
		).toBe("true\n");
	});

	test("arguments may be given by name", () => {
		expect(
			result(
				`let greet = (greeting, name) { "{greeting}, {name}" }\ngreet(name = "ruka", greeting = "hi")`
			)
		).toBe("hi, ruka");
		expect(
			result(
				`let greet = (greeting, name) { "{greeting}, {name}" }\ngreet("hi", name = "ruka")`
			)
		).toBe("hi, ruka");
	});

	test("a function is a value", () => {
		expect(result("let apply = (f, x) { f(x) }\napply((n) { n + 1 }, 4)")).toBe("5");
	});

	test("a trailing function is the last argument", () => {
		expect(result("let twice = (f) { f() + f() }\ntwice() () { 4 }")).toBe("8");
	});

	test("the wrong number of arguments", () => {
		expect(failure("let add = (a, b) { a + b }\nadd(1)")).toBe(
			"add takes 2 arguments, and was given 1"
		);
		expect(failure("let one = (a) { a }\none(1, 2)")).toBe(
			"one takes 1 argument, and was given 2"
		);
	});

	test("an argument named for a parameter that is not there", () => {
		expect(failure("let add = (a, b) { a + b }\nadd(1, c = 2)")).toBe(
			"add has no parameter named c"
		);
	});

	test("calling what is not a function", () => {
		expect(failure("let n = 1\nn(2)")).toBe("an int cannot be called");
	});

	test("a parameter cannot be assigned to unless it is a var", () => {
		expect(failure("let bump = (n) { n = n + 1 }\nbump(1)")).toBe(
			"n cannot be assigned to, because it was not declared with var"
		);
	});
});

describe("closures", () => {
	test("a function keeps the names around it", () => {
		expect(
			result(
				"let make_adder = (amount) {\n    (n) { n + amount }\n}\nlet add_five = make_adder(5)\nadd_five(10)"
			)
		).toBe("15");
	});

	test("a closure changes the variable it captured, not a copy", () => {
		expect(
			result(
				"let make_counter = () {\n    var count = 0\n\n    () {\n        count = count + 1\n\n        count\n    }\n}\nlet counter = make_counter()\ncounter()\ncounter()\ncounter()"
			)
		).toBe("3");
	});

	test("each call makes its own variables", () => {
		expect(
			result(
				"let make_counter = () {\n    var count = 0\n\n    () {\n        count = count + 1\n\n        count\n    }\n}\nlet first = make_counter()\nlet second = make_counter()\nfirst()\nfirst()\nsecond()"
			)
		).toBe("1");
	});
});

describe("printing", () => {
	test("println ends the line and print does not", () => {
		expect(
			output(
				`const main = () {\n    @print("a")\n    @print(1)\n    @println("b")\n    @println(2.5)\n}`
			)
		).toBe("a1b\n2.5\n");
	});

	test("a prelude name that does not exist", () => {
		expect(failure("@shout(1)")).toBe("there is no @shout in the prelude");
	});
});

describe("limits", () => {
	test("a loop that never ends is stopped", () => {
		expect(failure("while (true) {}", 10_000)).toBe(
			"the program was stopped after 10000 steps"
		);
	});

	test("a function that calls itself for ever is stopped", () => {
		expect(failure("let down = (n) { down(n + 1) }\ndown(0)")).toBe(
			"calls are nested more than 1000 deep"
		);
	});

	test("a program within the limit is not stopped", () => {
		expect(result("var i = 0\nwhile (i < 100) { i = i + 1 }\ni")).toBe("100");
	});
});

describe("whole programs", () => {
	test("a program starts at main", () => {
		expect(output(`const main = () {\n    @println("started")\n}`)).toBe("started\n");
	});

	test("a file with no main is an error", () => {
		expect(runFile("const limit = 1").errors.map((error) => error.message)).toEqual([
			"this file has no main function to start at"
		]);
	});

	test("a file that does not parse is not run", () => {
		const run = runFile(`const main = () {\n    @println("before")\n    1 +\n}`);

		expect(run.output).toBe("");
		expect(run.errors.map((error) => error.message)).toEqual(["expected an expression"]);
	});

	test("an error while running says where it happened", () => {
		const source = `const main = () {\n    @println("before")\n    @println(1 / 0)\n}`;
		const run = runFile(source);

		expect(run.output).toBe("before\n");
		expect(run.errors).toEqual([
			{
				file: "main.ruka",
				message: "division by zero",
				start: source.indexOf("1 / 0"),
				length: 5,
				trace: [{ name: "main", calledAt: undefined }]
			}
		]);
	});

	test("constants at the top of a file are ready before main runs", () => {
		expect(
			output("const main = () {\n    @println(limit * 2)\n}\n\nconst limit = 21")
		).toBe("42\n");
	});
});
