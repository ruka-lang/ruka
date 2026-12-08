/**
 * Tests of errors in the interpreter: options and results, `?`, `!`, `or`, `catch`,
 * `defer` and `errdefer`, and panics with the trail of calls that led to them.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { describe, expect, test } from "bun:test";
import { renderError } from "./diagnostic.ts";
import { evaluateBody, runFile } from "./interpret.ts";
import { describe as describeValue, show } from "./values.ts";

const half =
	'let half = (n: int): int!string {\n    if (n % 2 != 0) return err("{n} is odd")\n\n    ok(n / 2)\n}\n';

/** The value of a block of statements, as text. */
function result(source: string): string {
	return show(evaluateBody(source));
}

/** The type of the value of a block of statements, as a message names it. */
function kind(source: string): string {
	return describeValue(evaluateBody(source));
}

/** The message of the error that stops a block of statements. */
function failure(source: string): string {
	try {
		evaluateBody(source);
	} catch (error) {
		return (error as Error).message;
	}

	return "no error";
}

/** What a whole program prints, and the messages of the errors that stop it. */
function program(source: string): { output: string; errors: string[] } {
	const run = runFile(source);

	return { output: run.output, errors: run.errors.map((error) => error.message) };
}

describe("results", () => {
	test("a result is ok with a value or err with an error", () => {
		expect(result(`${half}half(10)`)).toBe("ok(5)");
		expect(result(`${half}half(7)`)).toBe(`err("7 is odd")`);
		expect(kind(`${half}half(10)`)).toBe("a result");
	});

	test("what a result holds takes the type the function gives", () => {
		expect(kind("let small = (n: int): !u8 { ok(@cast(n)) }\nsmall(7)!")).toBe("a u8");
		expect(failure("let small = (): !u8 { ok(300) }\nsmall()")).toBe(
			"300 does not fit in a u8"
		);
		expect(result("let wide = (): int!u8 { err(7) }\nwide()")).toBe("err(7)");
	});

	test("a !void function that reaches its end gives ok", () => {
		expect(
			result("var count = 0\nlet bump = (): !void { count = count + 1 }\nbump()")
		).toBe("ok(void)");
		expect(
			result(`let fail = (): !void {\n    if (true) return err("no")\n}\nfail()`)
		).toBe(`err("no")`);
	});

	test("a plain value is ok or err by its type, and refused when it could be either", () => {
		expect(result("let good = (): int!string { 5 }\ngood()")).toBe("ok(5)");
		expect(result(`let bad = (): int!string { "no" }\nbad()`)).toBe(`err("no")`);
		expect(failure("let either = (): int!int { 5 }\neither()")).toBe(
			"an int could be the value or the error of this result; write ok(…) or err(…)"
		);
	});

	test("results compare", () => {
		expect(result(`${half}half(10) == ok(5)`)).toBe("true");
		expect(result(`${half}half(7) == ok(5)`)).toBe("false");
	});
});

describe("unwrapping with !", () => {
	test("gives what an option or a result holds", () => {
		expect(result(`${half}half(10)!`)).toBe("5");
		expect(result("var xs = {7}\nxs.pop()!")).toBe("7");
	});

	test("stops the program on none or err", () => {
		expect(failure("var xs: [..]int = {}\nxs.pop()!")).toBe(
			"unwrapped an option that is none"
		);
		expect(failure(`${half}half(7)!`)).toBe(
			`unwrapped a result that is an error: "7 is odd"`
		);
	});

	test("needs an option or a result", () => {
		expect(failure("let n = 5\nn!")).toBe("an int is not an option or a result");
	});
});

describe("passing on with ?", () => {
	const quarter = `${half}let quarter = (n: int): int!string {\n    let once = half(n)?\n    let twice = half(once)?\n\n    ok(twice)\n}\n`;

	test("gives the value when there is one", () => {
		expect(result(`${quarter}quarter(20)`)).toBe("ok(5)");
	});

	test("returns the error from the function when there is not", () => {
		expect(result(`${quarter}quarter(7)`)).toBe(`err("7 is odd")`);
		expect(result(`${quarter}quarter(10)`)).toBe(`err("5 is odd")`);
	});

	test("returns none from a function that gives an option", () => {
		const last =
			"let last_doubled = (var xs: [..]int): ?int {\n    let last = xs.pop()?\n\n    some(last * 2)\n}\n";

		expect(result(`${last}var xs = {4}\nlast_doubled(var xs)`)).toBe("some(8)");
		expect(result(`${last}var xs: [..]int = {}\nlast_doubled(var xs)`)).toBe("none");
	});

	test("chains", () => {
		expect(
			result(`${half}let twice = (n: int): int!string { ok(half(half(n)?)?) }\ntwice(12)`)
		).toBe("ok(3)");
	});

	test("needs an option or a result", () => {
		expect(failure("let bad = (n: int): !int { ok(n?) }\nbad(1)")).toBe(
			"an int is not an option or a result"
		);
	});
});

describe("fallbacks", () => {
	test("or gives a fallback for none", () => {
		expect(result("var xs = {7}\nxs.pop() or 0")).toBe("7");
		expect(result("var xs: [..]int = {}\nxs.pop() or 0")).toBe("0");
	});

	test("or works out its right side only on none", () => {
		expect(result("var xs = {7}\nxs.pop() or 1 / 0")).toBe("7");
	});

	test("catch gives a fallback for err", () => {
		expect(result(`${half}half(10) catch 0`)).toBe("5");
		expect(result(`${half}half(7) catch 0`)).toBe("0");
		expect(result(`${half}half(10) catch 1 / 0`)).toBe("5");
	});

	test("catch can name the error", () => {
		expect(result(`${half}half(7) catch (e) {\n    "failed: {e}"\n}`)).toBe(
			"failed: 7 is odd"
		);
		expect(result(`${half}half(7) catch (e) e.len()`)).toBe("8");
	});

	test("the name is only for the fallback", () => {
		expect(failure(`${half}let n = half(7) catch (e) 0\ne`)).toBe("there is no e here");
	});

	test("return, break and continue work as fallbacks", () => {
		expect(
			result(
				`${half}let safe = (n: int): int {\n    let value = half(n) catch return -1\n\n    value\n}\nsafe(7)`
			)
		).toBe("-1");
		expect(
			result(
				`${half}var total = 0\nfor (n in 1..=6) {\n    let value = half(n) catch continue\n\n    total = total + value\n}\ntotal`
			)
		).toBe("6");
		expect(
			result(
				"var stack = {1, 2, 3}\nvar total = 0\nwhile (true) {\n    let top = stack.pop() or break\n\n    total = total + top\n}\ntotal"
			)
		).toBe("6");
	});

	test("catch needs a result, and or an option or a bool", () => {
		expect(failure("5 catch 0")).toBe("catch needs a result, and this is an int");
		expect(failure("5 or 0")).toBe("or cannot be used on an int");
	});
});

describe("patterns on results", () => {
	test("match", () => {
		expect(
			result(`${half}match (half(10)) {\n    ok(n) => n,\n    err(e) => -1\n}`)
		).toBe("5");
		expect(
			result(`${half}match (half(7)) {\n    ok(n) => "fine",\n    err(e) => e\n}`)
		).toBe("7 is odd");
	});

	test("conditions and loops", () => {
		expect(result(`${half}if (ok(n) = half(10)) n else 0`)).toBe("5");
		expect(
			result(
				`${half}let tries = {half(2), half(3), half(4)}\nvar total = 0\nfor (ok(n) in tries) { total = total + n }\ntotal`
			)
		).toBe("3");
	});
});

describe("options from methods", () => {
	test("get gives an item, or none past the end", () => {
		expect(result("let xs = {10, 20}\nxs.get(1)")).toBe("some(20)");
		expect(result("let xs = {10, 20}\nxs.get(2)")).toBe("none");
		expect(result("let xs = {10, 20}\nxs.get(5) or 0")).toBe("0");
	});

	test("the checked methods give none on overflow", () => {
		expect(result("let a: u8 = 250\na.checked_add(5)")).toBe("some(255)");
		expect(result("let a: u8 = 250\na.checked_add(6)")).toBe("none");
		expect(result("let a: u8 = 5\na.checked_sub(6)")).toBe("none");
		expect(result("let a: i8 = 64\na.checked_mul(2)")).toBe("none");
		expect(kind("let a: u8 = 250\na.checked_add(5)!")).toBe("a u8");
	});
});

describe("defer", () => {
	const log = 'var log = ""\n';

	test("runs when its block ends", () => {
		expect(
			result(
				`${log}let work = () {\n    defer { log = log + "closed " }\n    log = log + "working "\n}\nwork()\nlog`
			)
		).toBe("working closed ");
	});

	test("several run last one first", () => {
		expect(
			result(
				`${log}let work = () {\n    defer { log = log + "1" }\n    defer { log = log + "2" }\n    defer { log = log + "3" }\n}\nwork()\nlog`
			)
		).toBe("321");
	});

	test("runs on return, break and continue", () => {
		expect(
			result(
				`${log}let work = (): int {\n    defer { log = log + "closed" }\n\n    return 5\n}\nwork()\nlog`
			)
		).toBe("closed");
		expect(
			result(
				`${log}for (n in 0..3) {\n    defer { log = log + "{n}" }\n\n    if (n == 1) continue\n    if (n == 2) break\n\n    log = log + "-"\n}\nlog`
			)
		).toBe("-012");
	});

	test("runs when ? passes an error on", () => {
		expect(
			result(
				`${half}${log}let work = (): int!string {\n    defer { log = log + "closed" }\n    let n = half(7)?\n\n    ok(n)\n}\nwork()\nlog`
			)
		).toBe("closed");
	});

	test("belongs to the block it is in, not the function", () => {
		expect(
			result(
				`${log}let work = () {\n    if (true) {\n        defer { log = log + "inner " }\n    }\n\n    log = log + "after "\n}\nwork()\nlog`
			)
		).toBe("inner after ");
	});

	test("sees variables as they are when the block ends", () => {
		expect(
			result(
				`${log}let work = () {\n    var n = 1\n    defer { log = "{n}" }\n    n = 2\n}\nwork()\nlog`
			)
		).toBe("2");
	});
});

describe("deferred code that leaves", () => {
	test("return, break and continue are refused", () => {
		const message =
			"defer runs while its block is being left, so it cannot leave it another way";

		expect(
			failure("let work = (): int {\n    defer { return 1 }\n\n    2\n}\nwork()")
		).toBe(message);
		expect(failure("for (n in 0..3) {\n    defer { break }\n}")).toBe(message);
	});

	test("a loop inside it may be left", () => {
		expect(
			result(
				`var log = ""\nlet work = () {\n    defer {\n        for (n in 0..5) {\n            if (n == 2) break\n\n            log = log + "{n}"\n        }\n    }\n}\nwork()\nlog`
			)
		).toBe("01");
	});
});

describe("deferred blocks", () => {
	test("a deferred block runs all of its statements", () => {
		expect(
			result(
				`var log = ""\nlet work = () {\n    defer {\n        log = log + "a"\n        log = log + "b"\n    }\n\n    log = log + "-"\n}\nwork()\nlog`
			)
		).toBe("-ab");
	});

	test("an errdefer block can name the error", () => {
		expect(
			result(
				`var log = ""\nlet fail = (): int!string {\n    errdefer (e) {\n        log = log + "undo "\n        log = log + e\n    }\n\n    err("no")\n}\nfail()\nlog`
			)
		).toBe("undo no");
	});
});

describe("errdefer", () => {
	const save =
		`${half}var log = ""\n` +
		'let save = (n: int): int!string {\n    defer { log = log + "close " }\n    errdefer { log = log + "undo " }\n' +
		"    let value = half(n)?\n\n    ok(value)\n}\n";

	test("runs only when the function is returning an error", () => {
		expect(result(`${save}save(10)\nlog`)).toBe("close ");
		expect(result(`${save}save(7)\nlog`)).toBe("undo close ");
	});

	test("runs when the function ends with an error as its value", () => {
		expect(
			result(
				`var log = ""\nlet fail = (): int!string {\n    errdefer { log = "undone" }\n\n    err("no")\n}\nfail()\nlog`
			)
		).toBe("undone");
	});

	test("can name the error", () => {
		expect(
			result(
				`var log = ""\nlet fail = (): int!string {\n    errdefer (e) { log = "failed: {e}" }\n\n    return err("no")\n}\nfail()\nlog`
			)
		).toBe("failed: no");
	});

	test("does not run for a plain return of none", () => {
		expect(
			result(
				`var log = "kept"\nlet find = (): ?int {\n    errdefer { log = "undone" }\n\n    return none\n}\nfind()\nlog`
			)
		).toBe("kept");
	});

	test("the plan's test: a function that fails halfway", () => {
		const source =
			`${half}var log = ""\n` +
			'let steps = (): int!string {\n    defer { log = log + "1 " }\n    errdefer { log = log + "2 " }\n' +
			'    let first = half(8)?\n    defer { log = log + "3 " }\n    let second = half(first + 1)?\n' +
			'    defer { log = log + "4 " }\n\n    ok(second)\n}\n';

		expect(result(`${source}let outcome = steps()\n"{log}| {outcome}"`)).toBe(
			`3 2 1 | err("5 is odd")`
		);
	});
});

describe("panics", () => {
	test("@panic stops the program with its message", () => {
		expect(failure(`@panic("out of ideas")`)).toBe("out of ideas");
		expect(failure('var xs: [..]int = {}\nlet top = xs.pop() or @panic("empty")')).toBe(
			"empty"
		);
	});

	test("a panic does not run defers", () => {
		const run = program(
			`const main = () {\n    defer @println("deferred")\n\n    @println("before")\n    @panic("stop")\n}`
		);

		expect(run).toEqual({ output: "before\n", errors: ["stop"] });
	});

	test("a panic cannot be caught", () => {
		expect(failure(`let risky = (): !int { ok(1 / 0) }\nrisky() catch 0`)).toBe(
			"division by zero"
		);
	});

	test("an error carries the calls that led to it, innermost first", () => {
		const source =
			"const divide = (a: int, b: int): int {\n    a / b\n}\n\n" +
			"const average = (total: int, count: int): int {\n    divide(total, count)\n}\n\n" +
			"const main = () {\n    @println(average(10, 0))\n}";
		const run = runFile(source);

		expect(run.errors[0]?.trace).toEqual([
			{ name: "divide", calledAt: source.indexOf("divide(total"), file: "main.ruka" },
			{ name: "average", calledAt: source.indexOf("average(10"), file: "main.ruka" },
			{ name: "main", calledAt: undefined }
		]);
	});

	test("the trail is shown under the error", () => {
		const source =
			"const divide = (a: int, b: int): int {\n    a / b\n}\n\n" +
			"const main = () {\n    @println(divide(10, 0))\n}";
		const [error] = runFile(source, { path: "math.ruka" }).errors;

		expect(renderError("math.ruka", source, error!)).toBe(
			[
				"error: division by zero",
				"  --> math.ruka:2:5",
				"   |",
				" 2 |     a / b",
				"   |     ^^^^^",
				"   |",
				"   = in divide, called at math.ruka:6:14",
				"   = in main"
			].join("\n")
		);
	});

	test("a long trail is cut short", () => {
		const source =
			"const down = (n: int): int {\n    down(n + 1)\n}\n\nconst main = () {\n    down(0)\n}";
		const [error] = runFile(source).errors;
		const lines = renderError("deep.ruka", source, error!).split("\n");

		expect(error?.message).toBe("calls are nested more than 1000 deep");
		expect(lines.at(-1)).toMatch(/^   = and 99\d more calls$/);
		expect(lines.filter((line) => line.startsWith("   = in ")).length).toBe(8);
	});
});

describe("a tag named like a type of the prelude", () => {
	test("is the type wherever it is written bare, which a variant place refuses", () => {
		expect(
			failure("const kind = variant {\n    float,\n    other\n}\nlet found: kind = float")
		).toBe("float is a type of the prelude here, not a tag of kind; write kind.float");
	});

	test("can still be named through its type", () => {
		expect(
			result(
				"const kind = variant {\n    float,\n    other\n}\nlet found: kind = kind.float\nfound == kind.float"
			)
		).toBe("true");
	});
});
