# Roadmap

This document plans the releases from 0.1.0 to 1.0.0: what each one holds, and the order they come in. It is a guide: there will likely be more minor releases before 1.0.0 than the table lists, as work is split or added. The [reference](./reference.md) says what the language is and the [toolchain](./toolchain.md) how the tool is built; this says when each part of them arrives.

## What 1.0.0 means

1.0.0 is the release in which every feature of the reference is implemented, on two targets: aarch64 macOS and x86-64 Linux. The extensions (Bloom and Root) come after it, as do the larger optimisations of the code the compiler makes; some simpler ones may come before.

## How a release is made

- **Each milestone is a minor release.** 0.2.0, 0.3.0 and so on, each named for the one thing it adds. Fixes between them are patch releases, as is a release that brings the tool's own source up to date with the one before it, as 0.2.1 does.
- **A milestone is planned before work starts,** on the branch the work is done on. The plan says what the milestone changes in the reference and the toolchain, and the order of its steps.
- **Tests come first.** A feature starts as language tests in `tests/language/` that fail, and is done when they pass.
- **A milestone is done when its tests pass and its documents say so:** the "built so far" notes in the toolchain, and the site's reference and tools page.
- **The seed is raised after each release.** A feature the compiler has just learned cannot be used in the tool's own source until a release that has it is the seed (see [Building the tool](./toolchain.md#building-the-tool)). So the first work after a release is to raise the seed in `scripts/build.sh`, and then to use what the release added in the tool's own source. A change that breaks the tool's own source does not wait for a release: the compiler first accepts the old form and the new, that build is published as a seed between releases, `seed-N`, and once the seed is raised to it, the source moves to the new form and the old one goes.
- **The order can change.** A milestone may be moved, split or added when the work shows a better way; this document is changed when it is.
- **Work set aside goes to the [backlog](#backlog)** until it is settled enough to be given a milestone.

## The releases

| Release | Adds |
| --- | --- |
| 0.1.0 | The first release: a basic but usable language, the basic language server and `rukaup` |
| 0.2.0 | Compile-time evaluation and generics |
| 0.2.1 | The tool's source in 0.2.0's Ruka |
| 0.3.0 | Linux on aarch64 and x86-64 |
| 0.3.1 | The tool's output and hovers |
| 0.4.0 | The garbage collector, `local` and `move` |
| 0.5.0 | Interfaces as constraints, copies and comprehensions |
| 0.6.0 | Packages, type inference, and the rest of the language server |
| 0.7.0 | Asynchronous code |
| 0.8.0 | The remaining gaps |
| 0.9.0 | Optimisations: of the tool, its language server and the programs it builds |
| 0.10.0 | A release to check that everything is there |
| 1.0.0 | Every feature of the reference, on both targets |

### 0.1.0: the first release

Released on 2026-12-08. The tool builds itself from a seed, the basic language server gives errors, go to definition and hover, and `rukaup` installs toolchains. Built on aarch64 macOS only.

### 0.2.0: compile-time evaluation and generics

The rest of the language is built on this, so it comes first. The reference's [Compile-time evaluation](./reference.md#compile-time-evaluation) section, all of it:

- **A compile-time interpreter**, which runs the linear form, as the toolchain plans. A `const` initialiser runs any code it reaches, with a step limit, and may read files of its package with `$read_file`, `$list_dir` and `$embed`.
- **Generics.** A `const` parameter makes a function generic, and is inferred where its use decides it. Each distinct set of compile-time arguments is compiled once, and calls are cached by their arguments.
- **Building types.** A function that returns `type` declares a type and its methods. A shared reference is made with `$ref(value)`.
- **`const if` and `const for`.**
- **Reflection:** `$type_of`, `$type_info`, `$type` and `$field`.
- **`$error`** for compile errors from compile-time code, with the errors that help that the toolchain's goals ask for.
- **`$target()`**, which the next milestone needs.
- **`std.map` and `std.set`.**
- **The new spellings,** beside the old ones: `$` for the prelude, `&T` for a shared reference, `async T` for a task, `[&]T` for a view and `[_]` for a fixed array whose length is inferred.

After the release, 0.2.1 raises the seed and uses what 0.2.0 added in the tool's own source.

### 0.2.1: the tool's source in 0.2.0's Ruka

0.2.0 becomes the seed, and the tool's own source, `std` and the runtime use what it added. The [plan](./plans/0.2.1.md) has the details.

- **The spellings 0.2.0 began,** in the source: `$`, `&T`, `[&]T` and `[_]`. The compiler no longer takes `@` or `ref(T)`, and reads `[]T` as a dynamic array. `[..]T` keeps meaning one too until 0.3.0, since a spelling that changes meaning takes two releases.
- **The tables the compiler writes by hand** become `std.map` and `std.set`, repeated match arms become patterns with alternatives, and `std.check.equal` and `host.write` become generic.
- **Types are written where a value goes,** as they are anywhere else: `?T`, `&T`, `T!E`, `(A) -> B` and `async T`.
- **`$caller()`,** which gives the place a function was called from. `std.check.equal` says where a failed check is with it.

### 0.3.0: Linux

Linux, while the backend is still small, so that the collector and tasks are built for every target from the start. The [plan](./plans/0.3.0.md) has the details.

- **The last spellings.** With 0.2.1 as the seed, the source writes `[]T` for every dynamic array, and `[..]T` becomes the range.
- **Targets:** `ruka build --target`, for `aarch64-macos`, `aarch64-linux` and `x86_64-linux`.
- **An ELF writer** beside the Mach-O one. A Linux program links glibc, as a macOS one links libSystem.
- **A Linux layer** under `std.host` and the runtime, picked with `const if` on `$target()`, so that code above them does not know which system it is on.
- **aarch64 Linux** with the aarch64 emitter, then **x86-64 Linux.** One emitter writes simple steps, which each processor's own part turns into instructions.
- **Releases for the three targets.** A release holds an archive for each target, `rukaup` and `install.sh` pick the machine's own, and the pull request check runs the tests on each. The first Linux toolchains are built by the macOS one, since there is no Linux seed before them.

### 0.3.1: the tool's output and hovers

What the tool shows while it works, and what the editors show of a program, before the next large part. The [plan](./plans/0.3.1.md) has the details.

- **Output as it happens.** `ruka build` and `ruka test` print as they go, not when they are done, and show how far they have got, so that a long build can be seen to be working. `ruka test` shows the test that is running until it ends.
- **The report of tests,** tidied: a file on one line, as `compiler/check`, with each test's status, name and time on one line under it, and the status in colour.
- **Hovers:** a type shows its definition, cut short when it is long, in place of `: type`, and a receiver, a name inside a record or a variant, and the prelude's functions, types and methods, as a string's `len`, show what they are, where they show nothing.
- **`raw.extern` for a function with a varying number of arguments,** which asking the terminal's width needs.

### 0.4.0: the garbage collector, `local` and `move`

The [memory model](./reference.md#memory-model) as the reference has it, with the changes decided on 2026-12-11. The [plan](./plans/0.4.0.md) has the details.

- **Assignment always copies,** for every type, and sharing is always written: a `var` parameter, a `&T`, or a closure's use of a `var`. Dynamic arrays, maps and sets change, and a mark on the block puts the copy off until one of the two is written to. `.clone()` goes; `.to_array()` and `.to_string()` copy a view and a strand.
- **Strings that grow,** with `append`, `push` and `clear`, and **`strand`,** a read-only view of a string's bytes, which a part of a string is.
- **`var` in a loop or a pattern binds the item itself.**
- **The collector,** which never moves a block, with the stack maps both emitters write for it.
- **Values in registers** in the code Emit gives, in place of every temporary in a slot of its frame.
- **`local`**, and the check that a local value does not escape.
- **`move`**, and the checks on what has been moved.
- **The language server keeps what it checked in memory,** and checks again only the declarations an edit changes, in place of handling each message in a copy of itself.
- **Inlay hints** for the types of names, of a closure's parameters and of what a pattern binds, and the names of parameters at a call, each switched on or off in the editor.
- **Seeds between releases,** so that a change that breaks the tool's own source lands within the release.

### 0.5.0: interfaces as constraints, copies and comprehensions

The reference's [Interfaces](./reference.md#interfaces) used as constraints on generic code, so that it says what it needs of a type without reflection. The [plan](./plans/0.5.0.md) has the details; interfaces as hooks and as values are in the [backlog](#backlog).

- **Interfaces** with methods, associated functions and embedded interfaces, and constraints joined with `and`.
- **Interfaces as constraints,** `(const t: shape, x: t)`: a call checks that its type satisfies the interface, and the body is checked once against it.
- **`$satisfies`,** and `interface_info` in `$type_info`.
- **Extending types:** the copies a file makes of a type, `override`, and casts between a type and its copies.
- **Casts between records** with the same public fields.
- **Comprehensions,** over arrays, views and ranges.
- **Emit adds or subtracts a small number in one instruction.**
- **`ruka run <file>`,** which builds a file's program and runs it.

### 0.6.0: packages, type inference, and the rest of the language server

The [packages](./toolchain.md#packages) of the toolchain, the server working on them, and types that need not be written. The [plan](./plans/0.6.0.md) has the details.

- **The manifest,** `package.ruka`, with its programs, library and dependencies.
- **`ruka new`, `ruka add` and `ruka remove`,** and a command with no file working on the package the folder is in, `ruka run` with a program's name among them.
- **The lock file,** and fetched packages kept in the project's `.ruka` folder.
- **Types are inferred from use and from scope,** so that one is written only where there is a choice to settle, for style, or to pick an array or a number that is not the default. A record literal takes the one record in scope with exactly its fields, all of them public; a bare tag takes its variant; and a parameter takes its type from the fields, methods and tags its function uses on it, and from what is done with it, as `x + 2` makes `x` an `int`. A bare `self` stays the one type declared in its scope. A choice left open is an error that asks for an annotation. The type of a `const` parameter, and of a parameter that uses one, is always written, as in `(const t: type, x: t)`.
- **A space inside braces on one line,** in the code, the documents and what a program prints.
- **The names of functions in every program,** for debuggers and profilers, and two [build modes](./toolchain.md#build-modes): debug, and a release with `--release`, which a project may strip of its names.
- **The language server works on a package,** and has the rows the first release left out: find references, rename and completion, of fields and methods among the rest. It also answers only the last of several changes that arrive together.
- **A panic that says the stack ran out,** and a stack as large as a package asks for in its manifest.
- **Emit saves and restores the registers a function keeps values in two at a time.**

### 0.7.0: asynchronous code

The reference's [Asynchronous code](./reference.md#asynchronous-code) section. The [plan](./plans/0.7.0.md) has the details.

- **`async`, `async T` and `.await`.**
- **The scheduler** in the runtime, with `main` as the first task.
- **Lifetime and cancellation,** and awaiting several tasks.
- **Waiting without blocking:** connections, pipes, the terminal and timers hand the thread to another task, through each system's own way of waiting (`kqueue` on macOS, `epoll` on Linux). Files on a disk block.
- **`std.network`, `std.http` and `std.terminal`,** and programs read while they run. There is no TLS.
- **Emit does not load a value again just after it stored it** in its slot.
- **Temporaries share slots** when they are not needed at the same time, so that frames are smaller: that of the tool's `check_binary` is 20 KB at 0.6.0. It comes with tasks, each of which needs a stack.

### 0.8.0: the remaining gaps

What is left between the reference and the compiler once the large parts are in. Any of these may land earlier in a patch release. The [plan](./plans/0.8.0.md) has the details.

- **Everything declared in Ruka source,** first, as the gaps below are then written once. Decided on 2026-12-17:
  - **Every type the compiler provides is declared in a prelude file,** and is a record or a variant to the checker, so that methods and doc comments are given to all of them in one way and the checker has no list of them, nor the language server tables of its own. The syntax of a type is short for its declaration: `?t` is `option(t)`. One whose storage is the compiler's, as `int`, `&t` and `[n]t`, is declared with `$builtin`. How each is laid out does not change.
  - **No function has its body from the compiler.** `raw` gets the address of a function, the address of a table the tool lays out, and machine instructions written in place, for each processor. With them the seven functions of the runtime that Emit fills in are written out.
  - **A small function's code is put where it is called,** before any type moves, so that a method in source costs what the compiler's own did.
  - **`host` goes.** `std` imports the runtime as source, and no other package may. `raw` stays, as what is not safe in the language, with only its innermost operations the compiler's.
- **The language:** the pipe `|>`, a `break` with a value, a function written where a value goes that uses a local around it, a method value with `var self`, integers wider than 64 bits, comparing records and variants in every place, and a function called straight out of an array literal, as `[f, g][1](5)`.
- **The prelude:** the methods of floats and the remaining methods of its types, and `$fill` of an array that grows.
- **Errors and panics:** the notes and the trail of an error, the warning for a private declaration nothing uses, and the stack trace of a panic, with functions and source lines in debug builds and releases alike.
- **A file of symbols beside a stripped program,** in the system's own format and matched by an ID of the build, with which `ruka` reads the addresses of its panics back.
- **Tests:** a limit on a test's steps and time, and what a test prints shown after its line.
- **`ruka coverage`,** which runs the tests and reports how much of the package's own source they ran. What it counts is every function and branch of the package's files as they were checked, whether a test reaches it or not, and not what was built into the program of tests, which holds only what the tests reach: a function no test calls is counted as not run, where counting the program would leave it out and report too much. It reports a share for each file and the whole; fuller reports come after 1.0.0.

### 0.9.0: optimisations

The tool made faster, and the programs it builds, once every part that has to be fast is there. What is done is chosen by measuring what it gains, when the milestone is planned.

- **The tool's build of itself.** It took 1.6 s at 0.2.1 and takes 3.8 s at 0.7.0's step 3, for twice the source: 98,000 lines from 49,000. About 30 percent of it is the collector, and about as much is working out how types are laid out, which is done again for types already worked out.
- **A faster language server.** At 0.6.0, in the tool's own source, an edit is checked in 0.12 to 0.32 seconds, the longest in its largest file, and about one in fifty takes a second. That is likely the whole program being checked again, once what earlier edits left behind has grown as large as the program. An edit should take less, and none should stop for a whole check.
- **A collection that does not take as long as there are tasks.** Every collection walks the stack of every task, 0.6 µs each at 0.7.0, and nothing else runs meanwhile: 6 ms with 10,000 tasks that wait, and 57 ms with 100,000. A stack that has not run since the last collection holds what it held then.
- **A task that gives way without the clock being read.** Of the 74 ns that `std.time.sleep(0)` takes at 0.7.0, two fifths are reading the clock, twice.
- **The search for tasks only where there are tasks.** One `async` anywhere in a program, also in a part of `std` it does not use, has every method of every type that may hold a function looked through. Since `std.http` that is every program that imports `std`, and 8% of checking the tool.
- **The tests of `std` left out of other programs.** Whatever imports `std` has the `test` blocks of its files checked too. At 0.7.0 that is about a tenth of checking a small program, and a single test that used `async` made checking the tool 7% slower, as the whole program is then looked through for tasks.
- **Simpler optimisations for releases,** such as leaving out work whose result nothing uses. Putting a small function's code where it is called is in 0.8.0, which needs it. Only a release runs those that make building slower or code harder to debug.
- **A function that calls nothing keeps its values in registers a call does not keep,** and so saves none.
- **Whether a pointer may stay in a register through a call,** with stack maps that name registers, measured again against the code Emit makes by then. At 0.4.0 it would have saved at most 6 percent of the tool's build.

### 0.10.0: checking that everything is there

No new parts. Every section of the reference is checked against the language tests, a test is added for whatever has none, and every test passes on both targets. The site, the tree-sitter grammar and the editor plugins are brought up to date. What this finds is fixed in 0.10 patch releases.

### 1.0.0

The release after 0.10.0 has nothing left to fix. From then on the language follows semantic versioning: a change that breaks a program waits for 2.0.0.

## Backlog

Work set aside, to be thought about and given a milestone once settled. What the reference has must land before 1.0.0.

- **Interfaces as hooks:** printing and a string's braces through `format`, `==` through `eq`, comparing through `compare`, `$cast` through `cast`, indexing through `index`, and `for` over any type through `iter` and `next`, with derived `eq` and `format` written in Ruka in place of the runtime's boxes and type descriptions. Set aside on 2026-12-14: since assignment always copies, they are less pressing.
- **Interface values,** an interface used as an ordinary type so that values of different types can be mixed, as in `[]shape`. Set aside on 2026-12-14, to be considered.
- **A way to pass a value by reference,** beside copying, which a `var` loop over a type of the program's own, `for (var x in c)`, needs: an iterator cannot hold a writable link into what it walks.
- **Operators other than indexing and comparing through interfaces,** `+` and the rest, which the reference has but are not wanted for now.
- **Scanning exactly the words that are pointers under some tags only,** which the collector checks against the heap, so that a number that happens to equal a heap address keeps a block alive.
- **Reading one item of an array that is a variable of a file** where it is, rather than copying the whole array to the stack first.

## After 1.0.0

Not planned yet, in no order: a register allocator and the larger optimisations the toolchain puts off, running tasks on several threads, more targets, a registry of packages, and the Bloom and Root extensions.

- **Incremental compilation, possibly.** The checker the language server keeps since 0.4.0 already knows what an edit changes: what each declaration, instance and test owns, what each used, and whether what was found for one changed, so that what used it needs nothing done again. A build could use the same knowledge, by a process that keeps the checked program in memory between builds, as the server does, or by keeping it on disk between runs of `ruka build`. Either needs Lower, Emit and the writers to work per function: lowered and emitted code kept for each function by what it depends on, and a binary changed in place or linked again. Reading, parsing and checking are about a sixth of the tool's own build, so the gain is in the back end.
