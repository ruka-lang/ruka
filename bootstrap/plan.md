# Bootstrap interpreter: build plan

The interpreter in this folder runs the compiler in `src/compiler/` until the compiler can build itself. `docs/toolchain.md` says why it exists and what it must cover; this file is the order it is built in.

It is throwaway code. It has to be correct and easy to change, not fast, and it implements only the bootstrap subset.

## Ground rules

- **TypeScript, run with Bun.** No build step and no dependencies beyond Bun and Prettier.
- **Tests first.** Each step starts with its tests. TypeScript tests sit beside the file they cover (`scan.ts`, `scan.test.ts`) and run with `bun test`, in one process.
- **Light test runs.** No test starts a process. Everything that runs Ruka code takes a step limit, so a wrong program ends. The parser has the same kind of limit: it counts how often it looks at a token and fails at once if it stops moving forward.
- **`docs/styling-guide.md` applies:** file headers, doc comments, whole-word names, blank lines between steps, no trailing comments or commas.
- **The spec decides.** `docs/reference.md` and `docs/grammar.md` say what Ruka code means. Where the interpreter cannot follow them without types, the rule is written under *Where types change behaviour* below.

## Layout

```
bootstrap/
    plan.md
    package.json
    main.ts             the command line: run a file, or run tests
    source/
        scan.ts         text to tokens
        syntax.ts       the token and node definitions
        parse.ts        tokens to a syntax tree
        print.ts        a syntax tree as text, for tests and debugging
        diagnostic.ts   an error shown with its source line and a suggestion
        values.ts       what a Ruka value is at run time
        interpret.ts    runs a syntax tree
        numbers.ts      number types, their operators and methods, and `@cast`
        data.ts         records, arrays and strings, and which values copy or share
        patterns.ts     whether a value fits a pattern, and the names it binds
        prelude.ts      the `@` functions and built-in methods
        library.ts      the `host` package under `std`: files, streams, arguments, exit
        report.ts       the test report
```

## Where types change behaviour

The interpreter does not check or infer types, but some of Ruka's behaviour depends on them. It handles those cases by reading the types that are written down. A value takes its type from an annotation it passes through: a declaration (`let p: point = …`), a parameter, a field, a return type, or a literal's prefix (`point {…}`).

The compiler's source keeps to these rules so that running without inference gives the right answer:

| Case | What the interpreter does | Rule for the compiler's source |
| --- | --- | --- |
| Integer width | An unannotated integer is an `int`. A value entering an annotated place is checked against that width, and arithmetic on it wraps, traps or saturates at that width. | Annotate every integer that is not an `int`. |
| `{a, b}` | An array of `a` and `b`, unless a written type says record. | Use field shorthand only under a prefix or a direct annotation. |
| `{}` | An empty dynamic array, unless a written type says otherwise. | Annotate or prefix an empty record or fixed array. |
| Fixed or dynamic array | A literal is dynamic unless a written type says fixed. This decides whether assignment copies or shares. | Annotate or prefix every fixed array. |
| Variant tags | A tag written without its type (`empty`, `circle(2.0)`) becomes a variant when it reaches a place with a written variant type, or meets a variant in `==`. Until then it is only a name, and an unknown one if it never gets there. | Build a variant under an annotation, a typed parameter, field, item or return type, or name the type: `shape.circle(2.0)`. |
| Names in patterns | A bare name in a pattern is a tag when the value matched has a tag of that name, and a new name otherwise. | Do not give a pattern's name the name of a tag of the value it matches. |
| Methods | Looked up on the type the value carries. A record that passed through no annotation has none. | A record that has methods called on it is made under a prefix or an annotation. |
| The type of `self` | Not inferred from the method's body. A bare `(self)` belongs to the one record or variant type its scope declares. | In a file or function that declares more than one type, write `(self: point)`. |
| Mutability, visibility, unused results | Not checked. | The compiler checks its own source once it runs. |

## Steps

Each step ends with its tests passing and nothing from an earlier step broken. A step is done when the *Done when* line holds.

### 1. Setup (done)

`package.json`, the TypeScript and Prettier settings, an empty `main.ts`, and one passing test.

**Done when:** `bun test` runs in this folder and `bun main.ts` prints its usage.

### 2. Scanner (done)

Text to tokens: names, keywords, numbers in every base with `_` separators, runes, strings with escapes and `{…}` interpolation, multiline strings, operators and punctuation, line comments, and block comments that nest. Each token records whether it is the first on its line. Errors are collected, not thrown.

**Done when:** every `ruka` example in `docs/reference.md` scans without an error, and each kind of token and each scan error has a test.

Not handled: the markup and CSS of the Bloom extension, which are outside the subset.

### 3. Parser: expressions (done)

Literals, names, the operators with their precedence, calls with named arguments and trailing functions, field access, indexing and slicing, `?` and `!`, data literals with and without a prefix, and function expressions. The rule that a `(`, `[` or `{` at the start of a line begins a new statement lives here. Tests compare a printed tree with expected text.

**Done when:** each expression rule of `docs/grammar.md` in the subset has a test, including the line-start cases.

Left for later steps: `if`, `match`, loops, `return` and `break` as expressions (step 4), and type annotations on parameters, return types and the item types of array prefixes other than names (step 5).

### 4. Parser: statements and declarations (done)

`const`, `let`, `var` and their patterns, blocks, `if`, `while`, `for`, labels, `break`, `continue`, `return`, `defer`, `errdefer`, assignment, `match` with its arms, patterns, `test` blocks, and a whole file. After an error the parser skips to the next statement and carries on.

**Done when:** each statement and declaration form has a test, and a file with several mistakes reports each of them.

Also here: `source/diagnostic.ts`, which shows an error with its source line, a mark under the exact place, and a suggestion, in the form `docs/toolchain.md` describes.

### 5. Parser: types (done)

Type annotations, array, option, result and function types, and `record` and `variant` definitions. The interpreter only reads these where the table above says so, but it must parse them all.

**Done when:** every type form in the subset has a test, and every subset example in `docs/reference.md` parses.

### 6. Interpreter: core (done)

Values and scopes, declarations, arithmetic and comparison on `int`, `float` and `bool`, strings and interpolation, `if`, `while`, `for` over ranges, functions, closures, and `@println`. Every evaluation counts against a step limit.

**Done when:** a recursive function and a closure that captures a variable both give the right answer, and an endless loop stops at the limit with an error.

### 7. Interpreter: numbers (done)

Integer widths from annotations, the checked, wrapping and saturating operators, overflow and division by zero as panics, shifts and bit operators, floats, and `@cast`.

Left for step 10: the `checked_` methods, which give an option.

**Done when:** each operator has tests at the edges of `u8`, `i8`, `int` and `u64`.

### 8. Interpreter: data (done)

Records, fixed arrays as values that copy, dynamic arrays as handles that share, strings and runes, ranges, slices, `ref`, `@fill`, `var` parameters, and the built-in methods of arrays and strings that the compiler needs.

**Done when:** the copying and sharing examples in the reference's *Memory model* section behave as it says.

### 9. Interpreter: variants, patterns and match (done)

Variant values and tags, destructuring in declarations and parameters, `match` with alternatives and guards, pattern conditions in `if` and `while`, and refutable patterns in `for`.

**Done when:** a small expression tree, written as a recursive variant, can be built, printed and evaluated.

Left out: patterns in parameters, which the parser does not read yet, and `break` with a value.

### 10. Interpreter: errors (done)

Options and results, `?`, `!`, `or`, `catch` with and without a binding, `defer` and `errdefer` on every way out of a block, and panics with a message and a trace of Ruka calls.

**Done when:** a function that fails halfway runs its `defer`s in the right order and its caller receives the error.

### 11. Test runner (done)

`bun main.ts test [section]` finds the `test` blocks under a folder, runs each as a function returning `!void`, and prints the report from `docs/toolchain.md`: sections by folder, each test with its result and time, the error of each failure, and totals. `std.check` arrives here.

From this step on, each feature also gets tests written in Ruka under `tests/language/`, and steps 6 to 10 are covered there before moving on.

**Done when:** `tests/language/` has a file for each of steps 6 to 10 and the report shows them all passing, in one process.

### 12. Methods, files and imports (done)

Methods and associated functions with receivers, method values, a file as a record of its declarations, `@import` of a relative path and of `std`, and declarations at file scope in any order.

**Done when:** a program split over three files, one of them used as a type with methods, runs.

Left out: extending a type of another file or of the prelude (`const meters = f64` with methods), `override`, importing a package by name, and checking `private`. A method value of a `var self` method is not built.

### 13. The bottom of `std` (done)

What the compiler needs from outside itself: reading and writing files, command-line arguments, exit codes, standard output and error, and whatever of `std`'s string and array helpers is written in Ruka on top of them.

**Done when:** a Ruka program can read a file named on the command line and write a changed copy of it.

`std` is written in Ruka, in `std/`, on the `host` package that `source/library.ts` provides. Tests give the interpreter a file system held in memory; `bun main.ts run` gives it the disk. The test runner also runs the tests in `std/`, under the heading `std`.

Left out: string and array helpers in `std`, since nothing needs one yet, and file handles.

### 14. Ready for the compiler (done)

`bun main.ts run src/main.ruka -- <arguments>` runs the tool's own entry point with arguments. The plan for `src/compiler/` starts here, with its scanner written in Ruka and tested through step 11's runner.

**Done when:** a first `src/compiler/scan.ruka` with tests runs under `bun main.ts test compiler`.

`src/main.ruka` has the first of the tool's commands: `check <file>` prints the errors in a file and in the files it imports, with `std` found beside the tool as `docs/toolchain.md` describes, and `build <file>` runs every stage and writes a signed aarch64 macOS program to `.ruka/build/`, for the small part of the language Emit handles so far. Two more show what the first stages make of a file: `tokens <file>` prints its tokens and `tree <file>` its syntax tree. `src/compiler/` has `error.ruka`, `token.ruka`, `scan.ruka`, `tree.ruka`, `parse.ruka`, the tables `names.ruka` and `types.ruka`, `load.ruka`, which finds the files of a program, `check.ruka`, which checks everything the tool's own source uses, `linear.ruka`, the form the backend reads, and the first part of `lower.ruka`. Bun tests run the scanner and the parser on Ruka files and compare what they find with what `source/scan.ts` and `source/parse.ts` find.

## Not in the interpreter

Generics written in Ruka, interfaces, `async`, `local`, `move`, reflection, comprehensions, the `raw` package, and the Bloom and Root extensions. If the compiler's source turns out to need one of these before it can build itself, that is a change to the bootstrap subset in `docs/toolchain.md` first.
