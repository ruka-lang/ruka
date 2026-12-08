/**
 * The interpreter: runs a syntax tree. It does not check types; it follows the rules
 * in plan.md for the places where Ruka's behaviour depends on them.
 *
 * Every node it evaluates counts against a step limit and every call against a depth
 * limit, so a program that would never end stops with an error instead.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

import { parseExpression, parseFile } from "./parse.ts";
import {
	callIntegerMethod,
	cast,
	integerType,
	numberUnary,
	preludeType
} from "./numbers.ts";
import type {
	Argument,
	Condition,
	Node,
	Parameter,
	Pattern,
	SourceError,
	TypeNode
} from "./syntax.ts";
import {
	binaryOperation,
	callArrayMethod,
	callStringMethod,
	changingMethods,
	checkIndex,
	enter,
	fieldType,
	indexValue,
	makeArray,
	operatorError,
	store,
	tagOfType,
	typeOf,
	unknownName
} from "./data.ts";
import { posix } from "node:path";
import {
	hostLibrary,
	noFiles,
	readStandard,
	standardRoot,
	type FileSystem,
	type Host
} from "./library.ts";
import { matchPattern } from "./patterns.ts";
import {
	describe,
	float,
	int,
	lengthOf,
	ownBinding,
	RuntimeError,
	show,
	showInside,
	typeName,
	voidValue,
	type Binding,
	type FunctionValue,
	type RecordType,
	type RuntimeType,
	type Scope,
	type Value,
	type VariantType
} from "./values.ts";

/**
 * How many steps a program may take unless told otherwise. The tool takes hundreds
 * of millions to build a program of a few thousand lines, so the limit is well above
 * that; it is there to stop a program that would never end.
 */
const defaultStepLimit = 2_000_000_000;

/** How deeply calls may be nested. */
const depthLimit = 1000;

/** What can be set when running a program. */
export type Options = {
	/** How many nodes may be evaluated before the program is stopped. */
	stepLimit?: number | undefined;
	/** How many milliseconds the program may run before it is stopped. */
	timeLimit?: number | undefined;
	/** The path of the file that is run, which its imports are relative to. */
	path?: string | undefined;
	/** Gives the text of the file at a path, or nothing when there is none. */
	read?: ((path: string) => string | undefined) | undefined;
	/** The files the program can read and write through `std.files`. */
	files?: FileSystem | undefined;
	/** What the program was started with, for `std.process.arguments`. */
	arguments?: string[] | undefined;
};

/** What running a program gave: what it printed, and what went wrong. */
export type Run = {
	/** What the program printed to standard output, and to standard error. */
	output: string;
	errorOutput: string;
	/** 0 when the program ended by itself, 1 when an error stopped it, or what it gave `exit`. */
	exitCode: number;
	errors: SourceError[];
	/** The text of each file that was read, by path, for showing the errors. */
	sources: Map<string, string>;
};

/** Thrown by `std.process.exit`, and caught by whatever started the program. */
class ExitSignal {
	constructor(readonly code: number) {}
}

/** Thrown when a file does not parse, with the mistakes found in it. */
class FileErrors {
	constructor(readonly errors: SourceError[]) {}
}

/** The path a program has when it is not told its own. */
const defaultPath = "main.ruka";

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
	/** The time, as `performance.now()` gives it, after which the program is stopped. */
	deadline: number;
	timeLimit: number | undefined;
	depth: number;
	output: string;
	errorOutput: string;
	/**
	 * What is shared by a program and the tests of its files: the `host` package, and
	 * which interpreter is running now, since that is the one `host` prints through.
	 */
	session: {
		running: Interpreter | undefined;
		host: Value | undefined;
		/** What gives each variable of a file its first value again. */
		variables: (() => void)[];
	};
	files: FileSystem;
	arguments: string[];
	/** The `return` or `?` that a function last returned through, for test reports. */
	returnedAt: Node | undefined;
	/** The files loaded so far, by path. A file is loaded once however often it is imported. */
	loaded: Map<string, FileValue>;
	sources: Map<string, string>;
	read: (path: string) => string | undefined;
};

type FileValue = Extract<Value, { kind: "file" }>;

/** How many steps pass between looks at the clock, which is slow to read. */
const stepsBetweenClockChecks = 4096;

/** Starts a run with nothing printed and all of its steps left. */
function createInterpreter(
	options: Options | undefined,
	shared?: Interpreter | undefined
): Interpreter {
	const stepLimit = options?.stepLimit ?? defaultStepLimit;
	const timeLimit = options?.timeLimit;

	const interpreter: Interpreter = {
		stepsLeft: stepLimit,
		stepLimit,
		deadline: timeLimit === undefined ? Infinity : performance.now() + timeLimit,
		timeLimit,
		depth: 0,
		output: "",
		errorOutput: "",
		session: shared?.session ?? { running: undefined, host: undefined, variables: [] },
		files: options?.files ?? noFiles,
		arguments: options?.arguments ?? [],
		returnedAt: undefined,
		loaded: shared?.loaded ?? new Map(),
		sources: shared?.sources ?? new Map(),
		read: options?.read ?? (() => undefined)
	};

	interpreter.session.running = interpreter;

	return interpreter;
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
	const interpreter = createInterpreter(options);
	const { sources } = interpreter;
	const path = options?.path ?? defaultPath;

	/** What the run gave, as it stands when the program ends. */
	const finish = (exitCode: number, errors: SourceError[]): Run => {
		const { output, errorOutput } = interpreter;

		return { output, errorOutput, exitCode, errors, sources };
	};

	try {
		const file = loadFile(interpreter, path, source);
		const main = file.scope.bindings.get("main")?.value;

		if (main?.kind !== "function") {
			const error = new RuntimeError("this file has no main function to start at", {
				start: 0,
				end: 0
			});

			error.file = path;

			throw error;
		}

		const entry: Node = { kind: "file", declarations: [], start: 0, end: 0 };
		const result = callFunction(interpreter, main, [], entry, true);

		// An error that `main` gives back is printed, and ends the program with code 1.
		if (result.kind === "result" && !result.isOk) {
			interpreter.errorOutput += `error: ${show(result.value)}\n`;

			return finish(1, []);
		}
	} catch (error) {
		if (error instanceof ExitSignal) return finish(error.code, []);

		return finish(1, errorsOf(error));
	}

	return finish(0, []);
}

/** What was thrown, as the errors to report. Anything else is a fault of the interpreter. */
function errorsOf(thrown: unknown): SourceError[] {
	if (thrown instanceof FileErrors) return thrown.errors;
	if (!(thrown instanceof RuntimeError)) throw thrown;

	const { message, start, length, trace, file } = thrown;

	return [{ message, start, length, trace, file }];
}

/** Marks `error`, and the calls of its trace that have no file yet, as being in `file`. */
function tagError(error: RuntimeError, file: string | undefined): void {
	if (file === undefined) return;

	error.file ??= file;

	for (const call of error.trace) {
		if (call.calledAt !== undefined) call.file ??= file;
	}
}

/** The file that `scope` is part of, if it is part of one. */
function fileOf(scope: Scope): string | undefined {
	for (
		let current: Scope | undefined = scope;
		current !== undefined;
		current = current.parent
	) {
		if (current.file !== undefined) return current.file;
	}

	return undefined;
}

/** The names a pattern may give a value to. */
function namesOf(pattern: Pattern): string[] {
	switch (pattern.kind) {
		case "bind":
			return [pattern.name];

		case "collection":
			return pattern.items.flatMap(namesOf);

		case "as":
			return [...namesOf(pattern.left), ...namesOf(pattern.right)];

		case "tag":
			return pattern.payload === undefined ? [] : namesOf(pattern.payload);

		case "alternatives":
			return pattern.options.flatMap(namesOf);

		default:
			return [];
	}
}

/**
 * Loads the file at `path`, whose text is `source`: parses it and works out its
 * declarations. Each declaration waits until it is asked for or its turn comes, so
 * that one may use another that is written below it, and the file is known by its
 * path before any of them runs, so that files may import each other.
 */
function loadFile(interpreter: Interpreter, path: string, source: string): FileValue {
	interpreter.sources.set(path, source);

	const parsed = parseFile(source);

	if (parsed.errors.length > 0) {
		throw new FileErrors(parsed.errors.map((error) => ({ ...error, file: path })));
	}

	const declarations = parsed.node.kind === "file" ? parsed.node.declarations : [];
	const pending = new Map<string, () => void>();
	const scope: Scope = { ...createScope(undefined), pending, declarations, file: path };
	const file: FileValue = { kind: "file", path, scope };

	interpreter.loaded.set(path, file);

	/** Runs `work`, and says which file an error it meets is in. */
	const inThisFile = (work: () => void): void => {
		try {
			work();
		} catch (error) {
			if (error instanceof RuntimeError) tagError(error, path);

			throw error;
		}
	};

	for (const declaration of declarations) {
		if (declaration.kind !== "declaration" || declaration.receiver !== undefined)
			continue;

		const names = namesOf(declaration.pattern);
		let state: "waiting" | "running" | "done" = "waiting";

		const workOut = (): void => {
			if (state === "done") return;

			if (state === "running") {
				throw new RuntimeError(`${names[0]} depends on itself`, declaration);
			}

			state = "running";
			inThisFile(() => evaluate(interpreter, declaration, scope));
			state = "done";

			// A variable of the file is given its first value again before each test.
			if (declaration.keyword === "var") {
				interpreter.session.variables.push(() =>
					evaluate(interpreter, declaration, scope)
				);
			}

			for (const name of names) pending.delete(name);
		};

		for (const name of names) pending.set(name, workOut);
	}

	// Methods are put on their types before anything runs, so that a declaration
	// above them can call them.
	for (const declaration of declarations) {
		if (declaration.kind !== "declaration" || declaration.receiver === undefined)
			continue;

		inThisFile(() => attachMember(interpreter, declaration, scope));
	}

	for (const workOut of [...pending.values()]) workOut();

	return file;
}

/**
 * What the `host` package does its work through. It prints through whichever
 * interpreter is running, since a test runs on one of its own.
 */
function hostOf(interpreter: Interpreter): Host {
	const { session } = interpreter;

	return {
		arguments: interpreter.arguments,
		files: interpreter.files,
		write: (handle, text) => {
			const running = session.running ?? interpreter;

			if (handle === 2) running.errorOutput += text;
			else running.output += text;
		},
		exit: (code) => {
			throw new ExitSignal(code);
		}
	};
}

/** What `@import` gives for `path`, written in a file of `scope`. */
function importFile(
	interpreter: Interpreter,
	path: Value | undefined,
	scope: Scope,
	node: Node
): Value {
	if (path?.kind !== "string") {
		throw new RuntimeError("@import takes the path of a file, as a string", node);
	}

	const importer = fileOf(scope) ?? defaultPath;

	if (path.value === "host") {
		if (!importer.startsWith(standardRoot)) {
			throw new RuntimeError(
				"host is the layer under std, and only std imports it",
				node
			);
		}

		return (interpreter.session.host ??= hostLibrary(hostOf(interpreter)));
	}

	const isStandard = path.value === "std";

	if (!isStandard && !path.value.endsWith(".ruka")) {
		throw notBuilt("importing a package", node);
	}

	const resolved = isStandard
		? posix.join(standardRoot, "root.ruka")
		: posix.normalize(posix.join(posix.dirname(importer), path.value));

	const loaded = interpreter.loaded.get(resolved);
	if (loaded !== undefined) return loaded;

	// `std` ships with the interpreter, so it is found whatever the program can read.
	const source = resolved.startsWith(standardRoot)
		? readStandard(resolved)
		: interpreter.read(resolved);
	if (source === undefined)
		throw new RuntimeError(`there is no file at ${resolved}`, node);

	return loadFile(interpreter, resolved, source);
}

/** The names of the record and variant types that `statements` declare. */
function declaredTypes(statements: Node[]): string[] {
	return statements.flatMap((statement) => {
		if (statement.kind !== "declaration" || statement.receiver !== undefined) return [];
		if (statement.pattern.kind !== "bind" || statement.value.kind !== "type") return [];

		const { kind } = statement.value.type;

		return kind === "record" || kind === "variant" ? [statement.pattern.name] : [];
	});
}

/** The type that a declaration with a receiver belongs to. */
function receiverType(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "declaration" }>,
	scope: Scope
): RecordType | VariantType {
	let written = node.receiver?.type;

	if (written === undefined) {
		// This interpreter does not infer the type of `self` from how it is used: it
		// belongs to the one type its scope declares.
		const names = declaredTypes(scope.declarations ?? []);

		if (names.length !== 1) {
			throw new RuntimeError(
				names.length === 0
					? "this scope declares no type for self to belong to"
					: `this scope declares ${names.length} types, so self needs its type written`,
				node
			);
		}

		written = { kind: "named", path: [names[0]!] };
	}

	const type = resolveType(interpreter, written, scope, node);
	if (type.kind === "record" || type.kind === "variant") return type;

	throw notBuilt("a method on a type that is not a record or a variant", node);
}

/**
 * Puts a declaration with a receiver on its type: a method when the receiver is
 * `self`, and otherwise an associated function or constant.
 */
function attachMember(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "declaration" }>,
	scope: Scope
): void {
	const receiver = node.receiver!;

	if (node.pattern.kind !== "bind") {
		throw new RuntimeError("a declaration with a receiver has one name", node);
	}

	const { name } = node.pattern;
	const owner = receiverType(interpreter, node, scope);
	let made: Value | undefined;

	const make = (): Value => {
		const value = evaluate(interpreter, node.value, scope);

		if (receiver.kind === "type") {
			if (value.kind === "function") value.name ??= name;

			const type = node.type && resolveType(interpreter, node.type, scope, node);

			return store(value, type, node.value);
		}

		if (value.kind !== "function") {
			throw new RuntimeError("a method is a function: (self) = () { … }", node.value);
		}

		// A method is its function with `self` as the first parameter.
		const self: Parameter = {
			name: "self",
			type: receiver.type,
			qualifiers: receiver.qualifier === "var" ? ["var"] : []
		};

		return { ...value, name, parameters: [self, ...value.parameters] };
	};

	owner.members.set(name, {
		isMethod: receiver.kind === "self",
		value: () => (made ??= make())
	});
}

/** A test found in a file, ready to be run. */
export type LoadedTest = {
	name: string;
	/** Where the test is written. */
	start: number;
	run: () => TestOutcome;
};

/** How a test went. A failure says why, and where in the file. */
export type TestOutcome = {
	output: string;
	/** `file` is the path of the file the failure is in. */
	failure: { message: string; start: number; file: string | undefined } | undefined;
};

/**
 * Reads the file in `source` and gives its tests. The file's declarations are worked
 * out once, here; each test then runs as a function that gives `!void`, with limits
 * of its own, and passes when it gives `ok`.
 */
export function loadTests(
	source: string,
	options?: Options
): { errors: SourceError[]; tests: LoadedTest[]; sources: Map<string, string> } {
	const interpreter = createInterpreter(options);
	const { sources } = interpreter;
	let file: FileValue;

	try {
		file = loadFile(interpreter, options?.path ?? defaultPath, source);
	} catch (error) {
		return { errors: errorsOf(error), tests: [], sources };
	}

	const { scope } = file;
	const declarations = scope.declarations ?? [];
	const tests: LoadedTest[] = [];

	for (const declaration of declarations) {
		if (declaration.kind !== "test") continue;

		const body: FunctionValue = {
			kind: "function",
			name: declaration.name,
			parameters: [],
			returnType: {
				kind: "result",
				value: { kind: "named", path: ["void"] },
				error: undefined
			},
			body: declaration.body,
			scope
		};

		tests.push({
			name: declaration.name,
			start: declaration.start,
			run: () => runTest(body, declaration, options, interpreter)
		});
	}

	return { errors: [], tests, sources };
}

/** Runs one test with limits of its own, and says how it went. */
function runTest(
	body: FunctionValue,
	declaration: Node,
	options: Options | undefined,
	loader: Interpreter
): TestOutcome {
	// The test has limits of its own, and the files that its file loaded.
	const interpreter = createInterpreter(options, loader);
	const file = fileOf(body.scope);

	try {
		// One test does not see what another did to a variable of a file.
		for (const reset of loader.session.variables) reset();

		const result = callFunction(interpreter, body, [], declaration, true);
		const failed = result.kind === "result" && !result.isOk ? result.value : undefined;

		if (failed === undefined) return { output: interpreter.output, failure: undefined };

		// The check that failed is the one whose `?` or `return` passed the error on.
		const start = interpreter.returnedAt?.start ?? declaration.start;

		return {
			output: interpreter.output,
			failure: { message: show(failed), start, file }
		};
	} catch (error) {
		if (error instanceof ExitSignal) {
			const message = `the test ended the program, with exit code ${error.code}`;

			return {
				output: interpreter.output,
				failure: { message, start: declaration.start, file }
			};
		}

		if (!(error instanceof RuntimeError)) throw error;

		return {
			output: interpreter.output,
			failure: { message: error.message, start: error.start, file: error.file ?? file }
		};
	}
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
				takesTags: true,
				call: (callArguments) => castCall(callArguments, node)
			};

		case "fill":
			return {
				kind: "builtin",
				name,
				takesTags: true,
				call: (callArguments) => {
					const [value] = callArguments;

					if (value === undefined || callArguments.length !== 1) {
						throw new RuntimeError("@fill takes the value to fill with", node);
					}

					return { kind: "fill", value };
				}
			};

		case "panic":
			return {
				kind: "builtin",
				name,
				call: ([message]) => {
					throw new RuntimeError(message === undefined ? "panic" : show(message), node);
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
		const [name, ...members] = type.path;
		if (name === undefined) return unknown;

		let declared = findBinding(scope, name)?.value;

		if (declared === undefined) {
			return members.length === 0 ? (preludeType(name) ?? unknown) : unknown;
		}

		// A type of another file is named through the import: `vector.t`.
		for (const member of members) {
			if (declared?.kind !== "file") return unknown;

			declared = ownBinding(declared.scope, member)?.value;
		}

		return declared?.kind === "type" ? declared.type : unknown;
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
	if (type.kind === "variant") return variantType(interpreter, type, scope, node);

	if (type.kind === "option") {
		return { kind: "option", inner: resolveType(interpreter, type.inner, scope, node) };
	}

	if (type.kind === "result") {
		return {
			kind: "result",
			value: resolveType(interpreter, type.value, scope, node),
			error: type.error && resolveType(interpreter, type.error, scope, node)
		};
	}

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

	return { kind: "record", name: undefined, fields, members: new Map() };
}

/** Makes a variant type from its definition. */
function variantType(
	interpreter: Interpreter,
	type: Extract<TypeNode, { kind: "variant" }>,
	scope: Scope,
	node: Node
): VariantType {
	const backing = type.backing && resolveType(interpreter, type.backing, scope, node);

	if (backing !== undefined && backing.kind !== "int") {
		throw new RuntimeError(
			"the tags of a variant can only be stored as an integer type",
			node
		);
	}

	const tags = type.tags.map((tag) => {
		let resolved: RuntimeType | undefined;
		const value = tag.value && evaluate(interpreter, tag.value, scope);

		if (value !== undefined && value.kind !== "int") {
			throw new RuntimeError("the value of a tag must be an integer", tag.value!);
		}

		const held = tag.type;

		return {
			name: tag.name,
			type: () => held && (resolved ??= resolveType(interpreter, held, scope, node)),
			value: value?.value
		};
	});

	return { kind: "variant", name: undefined, backing, tags, members: new Map() };
}

/** The values and functions of the prelude that are written without an `@`. */
function preludeConstructor(name: string, node: Node): Value | undefined {
	switch (name) {
		case "none":
			return { kind: "option", value: undefined };

		case "ok":
		case "err":
			return {
				kind: "builtin",
				name,
				takesTags: true,
				call: ([value]) => ({
					kind: "result",
					isOk: name === "ok",
					value: value ?? voidValue
				})
			};

		case "some":
			return {
				kind: "builtin",
				name,
				takesTags: true,
				call: ([value]) => {
					if (value === undefined) throw new RuntimeError("some takes a value", node);

					// What it holds is kept as given, so that a tag or a literal inside
					// can still take its type from the place the option goes to.
					return { kind: "option", value };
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

/** The type that holds the methods of `value`, if it has one. */
function ownerOf(value: Value): RecordType | VariantType | undefined {
	return value.kind === "record" || value.kind === "variant" ? value.type : undefined;
}

/**
 * Reads what a dot names: a field of a record, through a `ref` if there is one, a
 * declaration of a file, a tag or a member of a type, or a method of a value, which is
 * given with the value it was read from.
 */
function readField(
	interpreter: Interpreter,
	target: Value,
	name: string,
	node: Node
): Value {
	if (target.kind === "file") {
		const binding = ownBinding(target.scope, name);

		if (binding === undefined) {
			throw new RuntimeError(`${target.path} declares nothing named ${name}`, node);
		}

		return binding.value;
	}

	if (target.kind === "type") {
		const { type } = target;
		const isTag = type.kind === "variant" && type.tags.some((tag) => tag.name === name);
		const member =
			type.kind === "record" || type.kind === "variant"
				? type.members.get(name)
				: undefined;

		if (member !== undefined && !isTag) return member.value();
		if (type.kind === "variant") return tagOfType(type, name, node);

		throw new RuntimeError(`${typeName(type)} has nothing named ${name}`, node);
	}

	const record = dereference(target);
	const field = record.kind === "record" ? record.fields.get(name) : undefined;
	if (field !== undefined) return field;

	const method = ownerOf(record)?.members.get(name);

	if (method === undefined || !method.isMethod) {
		throw new RuntimeError(`${describe(record)} has no field named ${name}`, node);
	}

	const called = method.value();

	if (called.kind !== "function" || called.parameters[0]?.qualifiers.includes("var")) {
		throw notBuilt("the value of a method that changes its receiver", node);
	}

	return {
		kind: "builtin",
		name,
		call: (values, call) => {
			const expected = called.parameters.length - 1;

			if (values.length !== expected) {
				throw new RuntimeError(
					`${name} takes ${expected} argument${expected === 1 ? "" : "s"}, and was given ${values.length}`,
					call
				);
			}

			const receiver = { binding: { value: target, isMutable: false, type: undefined } };
			const rest = values.map((value) => ({ value }));

			return callFunction(interpreter, called, [receiver, ...rest], call);
		}
	};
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
	/** The file the variable belongs to, when it is reached through an import. */
	owner?: string;
	/** The type a value must take to be kept here. */
	type: RuntimeType | undefined;
};

/** Finds the place an expression names, so that it can be assigned to or passed as `var`. */
function resolvePlace(interpreter: Interpreter, node: Node, scope: Scope): Place {
	if (node.kind === "name" || node.kind === "self") {
		const name = node.kind === "self" ? "self" : node.name;
		const binding = lookUp(scope, name, node);

		return {
			read: () => binding.value,
			write: (value) => {
				binding.value = value;
			},
			rootName: name,
			isMutable: binding.isMutable,
			type: binding.type ?? typeOf(binding.value)
		};
	}

	if (node.kind === "field") {
		const base = resolvePlace(interpreter, node.target, scope);
		const record = dereference(base.read());
		const current = readField(interpreter, record, node.name, node);

		// A variable of another file is read, and only its own file changes it.
		if (record.kind === "file") {
			return {
				read: () => readField(interpreter, record, node.name, node),
				write: () => {},
				rootName: node.name,
				isMutable: false,
				owner: record.path,
				type: typeOf(current)
			};
		}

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

	if (place.owner !== undefined) {
		throw new RuntimeError(
			`${place.rootName} is a variable of ${place.owner}, and only that file can change it`,
			node
		);
	}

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
		const binding = ownBinding(current, name);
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

	const isTimeToLook = interpreter.stepsLeft % stepsBetweenClockChecks === 0;

	if (isTimeToLook && performance.now() > interpreter.deadline) {
		throw new RuntimeError(
			`the program was stopped after ${interpreter.timeLimit} milliseconds`,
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
				typeof part === "string" ? part : show(evaluateKnown(interpreter, part, scope))
			);

			return { kind: "string", value: parts.join("") };
		}

		case "name": {
			const binding = findBinding(scope, node.name);
			if (binding !== undefined) return binding.value;

			// `void` is a type and also that type's only value. Where a value is
			// worked out, it is the value; a written type does not come this way.
			if (node.name === "void") return voidValue;

			// The names of the prelude's types are not declared anywhere.
			const type = preludeType(node.name);
			if (type !== undefined) return { kind: "type", type };

			const constructor = preludeConstructor(node.name, node);
			if (constructor !== undefined) return constructor;

			// A name that nothing declares may be a tag of a variant, which is known
			// only when the value reaches a place with a variant type.
			return { kind: "tag", name: node.name, payload: undefined, isCalled: false, node };
		}

		case "self": {
			const binding = findBinding(scope, "self");

			if (binding === undefined) {
				throw new RuntimeError("self is only there inside a method", node);
			}

			return binding.value;
		}

		case "prelude_name":
			if (node.name === "import") {
				// What a path is relative to depends on the file it is written in.
				return {
					kind: "builtin",
					name: "import",
					call: ([path], call) => importFile(interpreter, path, scope, call)
				};
			}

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
			return readField(
				interpreter,
				evaluateKnown(interpreter, node.target, scope),
				node.name,
				node
			);

		case "index":
			return indexValue(
				dereference(evaluateKnown(interpreter, node.target, scope)),
				evaluateKnown(interpreter, node.index, scope),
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
			const branchScope = evaluateCondition(interpreter, node.condition, scope);

			if (branchScope !== undefined) return evaluate(interpreter, node.then, branchScope);
			if (node.otherwise !== undefined)
				return evaluate(interpreter, node.otherwise, scope);

			return voidValue;
		}

		case "match":
			return evaluateMatch(interpreter, node, scope);

		case "catch":
			return evaluateCatch(interpreter, node, scope);

		case "propagate": {
			const operand = evaluateKnown(interpreter, node.operand, scope);
			const held = heldValue(operand, node);

			// With nothing to give, the function gives back the `none` or `err` itself.
			if (held === undefined) {
				interpreter.returnedAt = node;

				throw new ReturnSignal(operand);
			}

			return held;
		}

		case "unwrap": {
			const operand = evaluateKnown(interpreter, node.operand, scope);
			const held = heldValue(operand, node);
			if (held !== undefined) return held;

			throw new RuntimeError(
				operand.kind === "result"
					? `unwrapped a result that is an error: ${showInside(operand.value)}`
					: "unwrapped an option that is none",
				node
			);
		}

		case "while":
			return evaluateWhile(interpreter, node, scope);

		case "for":
			return evaluateFor(interpreter, node, scope);

		case "return": {
			const value =
				node.value === undefined ? voidValue : evaluate(interpreter, node.value, scope);

			interpreter.returnedAt = node;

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

/**
 * Works out the value of a node that has to be a value in its own right: not a tag
 * that is still waiting for its type, which here is only a name nothing declares.
 */
function evaluateKnown(interpreter: Interpreter, node: Node, scope: Scope): Value {
	const value = evaluate(interpreter, node, scope);

	if (value.kind === "tag") throw unknownName(value);
	if (value.kind === "cast") throw castWithoutType(node);

	return value;
}

/** The error for a part of the language that a later step of the plan adds. */
function notBuilt(what: string, node: Node): RuntimeError {
	return new RuntimeError(`${what} is not built into the interpreter yet`, node);
}

/** Works out `-value` and `not value`. */
function evaluateUnary(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "unary" }>,
	scope: Scope
): Value {
	const operand = evaluateKnown(interpreter, node.operand, scope);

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

	if (operator === "and" || operator === "or") {
		const left = evaluateKnown(interpreter, node.left, scope);

		// `or` after an option is its fallback, worked out only for `none`.
		if (operator === "or" && left.kind === "option") {
			return left.value ?? evaluate(interpreter, node.right, scope);
		}

		if (left.kind !== "bool") throw operatorError(operator, [left], node);

		const isDecided = left.value === (operator === "or");
		if (isDecided) return left;

		const right = evaluateKnown(interpreter, node.right, scope);
		if (right.kind !== "bool") throw operatorError(operator, [left, right], node);

		return right;
	}

	// A tag is let through, because beside a variant it takes the variant's type.
	const left = evaluate(interpreter, node.left, scope);
	if (left.kind === "cast") throw castWithoutType(node.left);

	const right = evaluate(interpreter, node.right, scope);
	if (right.kind === "cast") throw castWithoutType(node.right);

	return binaryOperation(operator, left, right, node);
}

/** The error a function is giving back, if what it gives back is `err`. */
function errorOf(value: Value): Value | undefined {
	return value.kind === "result" && !value.isOk ? value.value : undefined;
}

/**
 * Runs what a block deferred, last one first. An `errdefer` runs only when `error` is
 * given, which is when the function is giving back an error.
 */
function runDeferred(
	interpreter: Interpreter,
	deferred: Extract<Node, { kind: "defer" | "errdefer" }>[],
	scope: Scope,
	error: Value | undefined
): void {
	for (const statement of deferred.toReversed()) {
		if (statement.kind === "defer") {
			runDeferredBody(interpreter, statement, scope);

			continue;
		}

		if (error === undefined) continue;

		const errorScope = createScope(scope);

		if (statement.binding !== undefined) {
			errorScope.bindings.set(statement.binding, {
				value: error,
				isMutable: false,
				type: undefined
			});
		}

		runDeferredBody(interpreter, statement, errorScope);
	}
}

/**
 * Runs what one `defer` or `errdefer` put off. It runs while its block is already
 * being left, so it may not leave by `return`, `?`, `break` or `continue` itself.
 */
function runDeferredBody(
	interpreter: Interpreter,
	statement: Extract<Node, { kind: "defer" | "errdefer" }>,
	scope: Scope
): void {
	try {
		evaluate(interpreter, statement.body, scope);
	} catch (signal) {
		const isLeaving =
			signal instanceof ReturnSignal ||
			signal instanceof BreakSignal ||
			signal instanceof ContinueSignal;

		if (!isLeaving) throw signal;

		throw new RuntimeError(
			`${statement.kind} runs while its block is being left, so it cannot leave it another way`,
			statement
		);
	}
}

/**
 * Runs the statements of a block in `scope`. Its value is that of a last expression.
 * What the block deferred runs when it is left by its end, `return`, `break`,
 * `continue` or `?`, but not by a panic.
 */
function evaluateBlock(
	interpreter: Interpreter,
	node: Node,
	scope: Scope,
	isFunctionBody = false
): Value {
	if (node.kind !== "block") return evaluate(interpreter, node, scope);

	const deferred: Extract<Node, { kind: "defer" | "errdefer" }>[] = [];
	let last: Value = voidValue;

	scope.declarations = node.statements;

	try {
		for (const statement of node.statements) {
			if (statement.kind === "defer" || statement.kind === "errdefer") {
				deferred.push(statement);
				last = voidValue;

				continue;
			}

			const value = evaluate(interpreter, statement, scope);
			const hasNoValue =
				statement.kind === "declaration" || statement.kind === "assignment";

			last = hasNoValue ? voidValue : value;
		}
	} catch (signal) {
		const isLeaving =
			signal instanceof ReturnSignal ||
			signal instanceof BreakSignal ||
			signal instanceof ContinueSignal;

		if (isLeaving && deferred.length > 0) {
			const error = signal instanceof ReturnSignal ? errorOf(signal.value) : undefined;

			runDeferred(interpreter, deferred, scope, error);
		}

		throw signal;
	}

	if (deferred.length > 0) {
		runDeferred(interpreter, deferred, scope, isFunctionBody ? errorOf(last) : undefined);
	}

	return last;
}

/** Gives a value its name. A function or a record type takes the name it is first declared under. */
function evaluateDeclaration(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "declaration" }>,
	scope: Scope
): Value {
	if (node.receiver !== undefined) {
		attachMember(interpreter, node, scope);

		return voidValue;
	}

	const type = node.type && resolveType(interpreter, node.type, scope, node);
	const evaluated = evaluate(interpreter, node.value, scope);

	// A `const` made of number literals stays one, and adapts wherever it is used.
	const isNumber = ["int", "float", "rune"].includes(evaluated.kind);
	const staysLiteral = node.keyword === "const" && type === undefined && isNumber;

	const value = staysLiteral ? evaluated : store(evaluated, type, node.value);
	const isMutable = node.keyword === "var";

	if (node.pattern.kind !== "bind") {
		if (!bindPattern(interpreter, node.pattern, value, scope, isMutable, node.value)) {
			throw new RuntimeError(`this pattern does not fit ${show(value)}`, node.value);
		}

		return voidValue;
	}

	const { name } = node.pattern;

	if (value.kind === "function" && value.name === undefined) value.name = name;

	if (value.kind === "type") {
		const declared = value.type;
		const isNamedType = declared.kind === "record" || declared.kind === "variant";

		if (isNamedType) declared.name ??= name;
	}

	const isVar = isMutable || node.pattern.qualifiers.includes("var");
	scope.bindings.set(name, { value, isMutable: isVar, type });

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

/**
 * Works out the test of an `if` or a `while`. Gives the scope to run the branch in
 * when the test holds, which has the names of a pattern in it, and nothing otherwise.
 */
function evaluateCondition(
	interpreter: Interpreter,
	condition: Condition,
	scope: Scope
): Scope | undefined {
	const value = evaluateKnown(interpreter, condition.value, scope);

	if (condition.pattern !== undefined) {
		const branchScope = createScope(scope);
		const fits = bindPattern(
			interpreter,
			condition.pattern,
			value,
			branchScope,
			false,
			condition.value
		);

		return fits ? branchScope : undefined;
	}

	if (value.kind !== "bool") {
		throw new RuntimeError(
			`a condition must be a bool, and this is ${describe(value)}`,
			condition.value
		);
	}

	return value.value ? scope : undefined;
}

/** Matches a value against a pattern, putting the pattern's names in `scope`. */
function bindPattern(
	interpreter: Interpreter,
	pattern: Pattern,
	value: Value,
	scope: Scope,
	isMutable: boolean,
	node: Node
): boolean {
	return matchPattern(pattern, value, {
		evaluate: (inner) => evaluate(interpreter, inner, scope),
		bindings: scope.bindings,
		isMutable,
		node
	});
}

/**
 * What an option or an `ok` result holds, or nothing for `none` and `err`. Anything
 * else is an error, since `?` and `!` are only for those two.
 */
function heldValue(value: Value, node: Node): Value | undefined {
	if (value.kind === "option") return value.value;
	if (value.kind === "result") return value.isOk ? value.value : undefined;

	throw new RuntimeError(`${describe(value)} is not an option or a result`, node);
}

/** Works out `result catch fallback`: the fallback only when the result is an error. */
function evaluateCatch(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "catch" }>,
	scope: Scope
): Value {
	const operand = evaluateKnown(interpreter, node.operand, scope);

	if (operand.kind !== "result") {
		throw new RuntimeError(
			`catch needs a result, and this is ${describe(operand)}`,
			node.operand
		);
	}

	if (operand.isOk) return operand.value;

	const fallbackScope = createScope(scope);

	if (node.binding !== undefined) {
		fallbackScope.bindings.set(node.binding, {
			value: operand.value,
			isMutable: false,
			type: undefined
		});
	}

	return evaluate(interpreter, node.body, fallbackScope);
}

/** Runs the first arm of a `match` that the value fits. */
function evaluateMatch(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "match" }>,
	scope: Scope
): Value {
	const subject = evaluate(interpreter, node.subject, scope);
	if (subject.kind === "cast") throw castWithoutType(node.subject);

	for (const arm of node.arms) {
		const armScope = createScope(scope);

		if (arm.pattern !== undefined) {
			const fits = bindPattern(
				interpreter,
				arm.pattern,
				subject,
				armScope,
				false,
				node.subject
			);
			if (!fits) continue;
		}

		if (arm.guard !== undefined) {
			const guard = evaluateKnown(interpreter, arm.guard, armScope);

			if (guard.kind !== "bool") {
				throw new RuntimeError(
					`a guard must be a bool, and this is ${describe(guard)}`,
					arm.guard
				);
			}

			if (!guard.value) continue;
		}

		const value = evaluate(interpreter, arm.body, armScope);

		return arm.body.kind === "assignment" ? voidValue : value;
	}

	throw new RuntimeError(`no arm of this match fits ${show(subject)}`, node.subject);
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
	for (;;) {
		const turnScope = evaluateCondition(interpreter, node.condition, scope);
		if (turnScope === undefined) break;

		// An empty body evaluates nothing, so the turn itself has to count.
		interpreter.stepsLeft--;

		if (runLoopBody(interpreter, node.body, turnScope, node.label)) break;
	}

	return voidValue;
}

/** Runs a `for` loop over a range of integers or the items of an array. */
function evaluateFor(
	interpreter: Interpreter,
	node: Extract<Node, { kind: "for" }>,
	scope: Scope
): Value {
	const iterable = dereference(evaluateKnown(interpreter, node.iterable, scope));
	const { pattern } = node;

	/** Runs one turn with `value` under the loop's name, and says whether to stop. */
	const runTurn = (value: Value): boolean => {
		const turnScope = createScope(scope);

		// An item the pattern does not fit is skipped.
		const fits =
			pattern === undefined ||
			bindPattern(interpreter, pattern, value, turnScope, false, node.iterable);
		if (!fits) return false;

		interpreter.stepsLeft--;

		return runLoopBody(interpreter, node.body, turnScope, node.label);
	};

	if (iterable.kind === "array") {
		// The length is read on every turn, since the body may add to the array.
		for (let index = 0; index < lengthOf(iterable); index++) {
			const item = iterable.store[iterable.offset + index]!;

			if (runTurn(item)) break;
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
		callArguments.push({ mode: undefined, value: node.trailing });
	}

	if (node.callee.kind === "field") {
		return evaluateMethodCall(interpreter, node.callee, callArguments, scope, node);
	}

	const callee = evaluate(interpreter, node.callee, scope);

	return evaluateCallee(interpreter, callee, callArguments, scope, node);
}

/**
 * Works out a call written with a dot: a built-in method of a number, an array or a
 * string, a function kept in a field of a record, or a tag named through its type.
 */
function evaluateMethodCall(
	interpreter: Interpreter,
	callee: Extract<Node, { kind: "field" }>,
	callArguments: Argument[],
	scope: Scope,
	node: Node
): Value {
	const received = evaluateKnown(interpreter, callee.target, scope);
	const target = dereference(received);

	if (
		target.kind === "type" ||
		target.kind === "file" ||
		(target.kind === "record" && target.fields.has(callee.name))
	) {
		const called = readField(interpreter, target, callee.name, callee);

		return evaluateCallee(interpreter, called, callArguments, scope, node);
	}

	const owner = ownerOf(target);
	const member = owner?.members.get(callee.name);

	if (owner !== undefined && member !== undefined) {
		const method = member.value();

		if (!member.isMethod || method.kind !== "function") {
			const type = typeName(owner);

			throw new RuntimeError(
				`${callee.name} belongs to the type ${type}, not to a value of it; write ${type}.${callee.name}`,
				callee
			);
		}

		// A method that changes its receiver is given the caller's own variable. Any
		// other is given the value already worked out, and does not copy it, since
		// it cannot change it.
		const changesReceiver = method.parameters[0]?.qualifiers.includes("var") ?? false;
		const receiver: Passed = changesReceiver
			? passByReference(interpreter, callee.target, scope)
			: { binding: { value: received, isMutable: false, type: undefined } };

		const others = { ...method, parameters: method.parameters.slice(1) };
		const rest = arrangeArguments(interpreter, others, callArguments, scope, node);

		return callFunction(interpreter, method, [receiver, ...rest], node);
	}

	if (owner !== undefined) {
		throw new RuntimeError(
			`${describe(target)} has no method named ${callee.name}`,
			callee
		);
	}

	// What is pushed takes the type of the array's items, so a tag or a cast that is
	// still waiting for its type is let through to find it there.
	const findsTypeLater = target.kind === "array" && callee.name === "push";

	const values = callArguments.map((argument) =>
		findsTypeLater
			? evaluate(interpreter, argument.value, scope)
			: evaluateKnown(interpreter, argument.value, scope)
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
	// A tag is given what it holds as a call is given an argument, and what it
	// holds may itself be a tag. So may what `some` and a few others are given.
	const takesTags =
		callee.kind === "tag" || (callee.kind === "builtin" && callee.takesTags === true);

	if (callee.kind === "builtin" || callee.kind === "tag") {
		const values = callArguments.map((argument) =>
			takesTags
				? evaluate(interpreter, argument.value, scope)
				: evaluateKnown(interpreter, argument.value, scope)
		);

		if (callee.kind === "builtin") return callee.call(values, node);

		if (callee.isCalled || values.length !== 1) throw unknownName(callee);

		return { ...callee, payload: values[0], isCalled: true };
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
	if (node.kind === "self") return { binding: lookUp(scope, "self", node) };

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
 * Works out the arguments of a call, in the order written, which is the order of
 * the function's parameters. A function written after the call is the last.
 */
function arrangeArguments(
	interpreter: Interpreter,
	callee: FunctionValue,
	callArguments: Argument[],
	scope: Scope,
	node: Node
): Passed[] {
	const { parameters } = callee;

	if (callArguments.length !== parameters.length) {
		const count = parameters.length;

		throw new RuntimeError(
			`${functionName(callee)} takes ${count} argument${count === 1 ? "" : "s"}, and was given ${callArguments.length}`,
			node
		);
	}

	return callArguments.map((argument, index) => {
		const parameter = parameters[index]!;
		const isVarParameter = parameter.qualifiers.includes("var");

		if (isVarParameter !== (argument.mode === "var")) {
			throw new RuntimeError(
				isVarParameter
					? `the argument for ${parameter.name} must be marked var`
					: `${parameter.name} is not a var parameter, so its argument cannot be marked var`,
				argument.value
			);
		}

		return isVarParameter
			? passByReference(interpreter, argument.value, scope)
			: { value: evaluate(interpreter, argument.value, scope) };
	});
}

/** Calls a Ruka function with its arguments already worked out and in order. */
function callFunction(
	interpreter: Interpreter,
	callee: FunctionValue,
	callArguments: Passed[],
	node: Node,
	isEntry = false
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

	/** What the function gives back, in its return type if it has one. */
	const finish = (value: Value): Value => {
		// With no return type there is nothing to say what variant a tag is of.
		if (returnType === undefined && value.kind === "tag") throw unknownName(value);

		return enter(value, returnType, node);
	};

	let result: Value | undefined;

	interpreter.depth++;

	try {
		result = evaluateBlock(interpreter, callee.body, scope, true);
	} catch (signal) {
		if (signal instanceof ReturnSignal) result = signal.value;

		if (signal instanceof BreakSignal || signal instanceof ContinueSignal) {
			const word = signal instanceof BreakSignal ? "break" : "continue";

			throw new RuntimeError(`${word} is not inside a loop`, signal.node);
		}

		if (signal instanceof RuntimeError) {
			// The error and the calls so far were written in this function's file;
			// where this function was called from is for its caller to say.
			tagError(signal, fileOf(callee.scope));

			signal.trace.push({
				name: functionName(callee),
				calledAt: isEntry ? undefined : node.start
			});
		}

		if (result === undefined) throw signal;
	} finally {
		interpreter.depth--;
	}

	// What does not fit the return type is a mistake at the call, in the caller's file.
	return finish(result);
}
