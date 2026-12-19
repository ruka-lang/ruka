# Reference

This page is the language specification. It describes the surface syntax, the semantics, and the contract every implementation must satisfy. It is the source of truth for language behaviour; the [grammar](./grammar.md) is the source of truth for syntax.

Ruka is a statically typed, garbage-collected language. It aims to be simple to write by default, with more control available when you opt in:

- **Garbage collected by default.** Values live wherever the compiler decides. Stack storage (`local`) is an opt-in, compiler-checked guarantee.
- **Inference first.** Types come from how values are used, from the *result location*, which is the type the surrounding code expects, and from the types the file names. Annotations are only needed to resolve ambiguity.
- **Types are compile-time values.** Generics are functions with compile-time (`const`) parameters, and a function that returns a type can be used wherever a type is expected.
- **Everything is a record or a variant.** Prelude and user types alike have methods, associated functions, and interface implementations. Type definitions list only data; behaviour is attached separately.
- **Opt-in power.** Mutability (`var`), stack storage (`local`), ownership transfer (`move`), and compile-time evaluation (`const`) are each one keyword, used only where needed.

Examples omit type annotations except where the annotation is the point of the example.

## Comments

Line comments begin with `//` and run to the end of the line. Block comments are delimited by `/*` and `*/` and nest, so code that already contains block comments can be commented out as a whole. By convention a block comment of several lines puts `/*` and `*/` on their own lines and starts each line between with an aligned ` * `; the one-line form is for a comment in the middle of code.

```ruka
// a line comment
let x = 1   // trailing comments are fine

/*
 * A block comment,
 * /* with another nested inside it, */
 * still commented out.
 */

let total = add(/* first */ 1, /* second */ 2)
```

### Doc comments

A `/** … */` comment documents the declaration that follows it. A `/*! … */` comment before the first declaration of a file documents the file itself. Doc comments are ignored by the compiler and attached to declarations by tooling.

```ruka
/*!
 * Vector math for 2D points.
 */

/**
 * A point in 2D space.
 */
const point = record { x: f64, y: f64 }
```

## Names

Names consist of letters, digits, and underscores and cannot start with a digit. Casing carries no meaning. A name beginning with `_`, or `_` alone, marks a value as intentionally unused.

Keywords cannot be used as names:

`and` `as` `async` `await` `break` `catch` `const` `continue` `defer` `else` `errdefer` `false` `for` `if` `in` `interface` `let` `local` `match` `move` `not` `or` `override` `private` `record` `return` `self` `test` `true` `var` `variant` `while`

The prelude's type names (`int`, `uint`, `float`, `i8` … `i128`, `u8` … `u128`, any `iN`/`uN`, `f32`, `f64`, `bool`, `rune`, `string`, `void`, `never`, `type`) and the tags `some`, `none`, `ok`, and `err` are also reserved and cannot be redeclared. A tag of a variant cannot have one of these names either.

## The prelude

The prelude is everything the compiler provides. It is available in every file without an import.

- Prelude **types** are ordinary reserved names, such as `int` and `string`. A type made from another type has its own syntax: `?T`, `!T`, `&T`, `async T`, and the arrays and ranges. So a type written as a call, such as `std.map(string, int)`, is always one a program or a package declares. Options and results are made with the tags of those types, `#some`, `#none`, `#ok` and `#err`.
- Prelude **functions and values** are written with a leading `$`: `$println`, `$import`, `$cast`. No user declaration can begin with `$`, so prelude functions never collide with user names.

Where it makes sense, a prelude function takes its type argument from the result location.

```ruka
private math = $import("math.ruka")
let small: u8 = $cast(300 / 2)

$println("loaded {small}")
```

The full list is in [Prelude reference](#prelude-reference). The standard library is not part of the prelude; it is the package `std` (see [Prelude and std](#prelude-and-std)).

## Declarations

Names are introduced by declarations, parameters, and patterns. There are three declaration keywords:

| Keyword | Evaluated | Mutable |
| --- | --- | --- |
| `const` | at compile time | no |
| `let` | at runtime | no |
| `var` | at runtime | yes |

```ruka
// compile-time constant
const limit = 64

// runtime, immutable
let name = "Ruka"

// runtime, mutable
var count = 0
count = count + 1
```

Every declaration must have an initial value. The right-hand side drives inference; an annotation is only needed when inference cannot reach the intended type.

```ruka
let small: u8 = 12
var total: f64 = 0
```

Names may be shadowed anywhere, including in the same block. This is useful for transforming a value through steps.

```ruka
let line = read_line()
let line = line.trim()
```

Unused locals and parameters, and `var`s that are never mutated, produce warnings, not errors.

### File scope

A file's top level contains only declarations and tests: `const` declarations (or the `private` and `override` modifiers, which stand in for `const`), `var` declarations, and `test` blocks. There are no executable statements at file scope.

```ruka
const pi_squared = 9.8696

// private implies const
private cache_size = 256
```

#### File-scope variables

A `var` at file scope is a variable that belongs to the program, not to a call: there is one of it, it exists before `main` runs, and it lasts until the program ends. Any function of its file may read it and assign to it.

```ruka
var hits = 0
private var seen: []string = []

const visit = (name: string) {
    hits = hits + 1
    seen.push(name)
}
```

- **Its initialiser is compile-time known**, as a `const`'s is, so no code of a file runs before `main` and the order files are loaded in changes nothing. An empty array literal counts: `var seen: []string = []` starts as an array with no items.
- **It is declared by one name.** A pattern (`var { a, b } = pair`) and a receiver are not allowed. `let` is not allowed at file scope either, since a value that never changes is a `const`.
- **`private var` hides it from other files.** Here `private` comes before `var` and does not stand in for it, as `var` comes before a parameter's name.
- **Another file reads it and changes nothing through it.** Through an import a file-scope `var` is a field that is read as a `let` is: assigning to it, passing it as a `var` argument, and changing what it holds, as `push` on a dynamic array does, are errors. A file that lets others change its variable gives them a function that does.
- **Each test starts with every file-scope variable as its initialiser left it**, so one test cannot change what the next one sees.
- **A file-scope variable can change across a wait.** Tasks take turns on one thread, so two never change one at the same moment, but another task may have run by the time an `.await` returns.

### Compile-time values in runtime code

Values that exist only at compile time, such as types and imported files, must be declared with `const` inside runtime code. `let t = i32` in a runtime function is an error. Code that itself runs at compile time (a `const` initialiser or a compile-time function body) uses `let` and `var` normally, and those may hold types. See [Compile-time evaluation](#compile-time-evaluation).

A type never exists while the program runs. A value of the type `type`, and any value that holds one at any depth, such as a `type_info`, exists only while the program is built, and running code that would hold one is an error. A function that takes or gives one runs only while the program is built. Runtime reflection is no use with static types: what a program needs to know of a type, such as how to print it, is worked out while it is built. A `const` declared in a function that names a type, `const item = t.item`, is a name for that type.

### Visibility

File-scope declarations and record fields are public by default. `private` makes them visible only within the declaring file. It replaces `const` on declarations, comes before `var` on a file-scope variable, and prefixes field names.

```ruka
const inventory = record {
    name: string,
    private counts: std.map(string, int)
}

private helper = (x: int) {
    x * 2
}
```

A `let` or a `var` in a function is never visible outside it, so `private` does not apply to them.

## Literals

### Numbers

Integers may be written in decimal, hexadecimal (`0x`), octal (`0o`), or binary (`0b`). Floats have a fractional part, an exponent, or both. A single `_` may separate any two digits.

```ruka
let a = 42
let million = 1_000_000
let mask = 0b1111_0000
let perms = 0o755
let colour = 0xff_80_00
let half = 0.5
let avogadro = 6.022e23
let tiny = 1e-9
```

An integer literal with no other context is an `int`; a float literal is a `float`. A literal adapts to its result location when its value fits exactly: `1` in a float location becomes `1.0`, while `1.5` in an integer location or `300` in a `u8` location is an error. The same applies to compile-time-known constants: a `const` with no type written whose value is a whole number, made of numbers that are written out and other such constants, is used as that number written where its name is. `const step = 2 * 3` is 6 as a `u8` beside a `u8` and 6.0 beside a float. Writing the type, as in `const step: int = 6`, pins it. A constant with a fraction adapts the same way between the float types: `const half = 0.5` is worked out as an `f64` and is the nearest `f32` where an `f32` is wanted.

### Characters

A character literal is one Unicode scalar value in single quotes. Its type is `rune`, unless the result location is an integer type and the value fits, in which case it takes that type.

Escapes: `\n`, `\t`, `\r`, `\\`, `\'`, `\"`, `\0`, and `\u{…}` with one to six hex digits.

```ruka
// rune
let newline = '\n'

// rune
let smile = '\u{1F600}'

// u8, since 'a' fits in a byte
let byte: u8 = 'a'
```

### Strings

Strings are double-quoted UTF-8 text. Any expression may be interpolated with `{…}`; the value is converted with its `format` method (see [Interfaces](#interfaces)). A literal brace is written `\{` or `\}`. The escapes are those of character literals plus `\{` and `\}`.

```ruka
let name = "Ruka"
let greeting = "hello, {name}!"
let braces = "\{not interpolated\}"
```

### Multiline strings

A multiline string opens with `|"` on its own line and closes with `|"` on its own line. Each line in between begins with `|`; one space after the bar is stripped. Interpolation works as in ordinary strings.

```ruka
let report =
    |"
    | hello {name}!
    | line two
    |"
```

### Booleans and void

`true` and `false` are the `bool` values. `void` is both the empty type and its only value. It is the value wherever a `void` is wanted, or an option or a result of one, so `return void` gives `#ok` in a function that returns `!void`.

### Data literals

Records are written with `{ … }` and arrays with `[ … ]`. Items are separated by commas, on one line or several; a trailing comma is allowed and never required.

```ruka
// dynamic array []int
let xs = [1, 2, 3]

// record, typed by the result location
let p: point = { x = 1.0, y = 2.0 }

// record, typed by its prefix
let q = point { x = 3.0, y = 4.0 }

// record, typed by its fields, when no other record the file names has them
let r = { x = 5.0, y = 6.0 }
```

A type prefix in front of the `{` or the `[` gives the literal's type when neither the result location nor [its use and its fields](#type-inference) can. Spaces may separate the prefix from the literal, but both must be on the same line. After a name or any other value, a `[` on the same line is an index, so only a type that is written out is a prefix of an array: with `const rgb = [3]u8`, write `let colour: rgb = [255, 128, 0]`. See [Arrays](#arrays) and [Records](#records) for the forms each accepts.

Braces also delimit [blocks](#blocks), and brackets the types of arrays: `[3]` is the length of a type when a type follows on the same line, as in `[3]u8`, and an array of one item otherwise. Which one a `{` starts is decided by where it appears; the rules are given there.

## Prelude types

| Group | Types |
| --- | --- |
| Signed integers | `i8 i16 i32 i64 i128`, any width `iN`, `int` (pointer-sized) |
| Unsigned integers | `u8 u16 u32 u64 u128`, any width `uN`, `uint` (pointer-sized) |
| Floats | `f32 f64`, `float` (always `f64`) |
| Other primitives | `bool`, `rune`, `string`, `strand`, `void`, `never`, `type` |
| Arrays | `[]T` (dynamic), `[N]T` (fixed), `[&]T` (view) |
| Options and results | `?T` (option), `!T` / `T!E` (result) |
| Shared references | `&T` |
| Ranges | `[..]T` |
| Tasks | `async T` |

Integer widths may be any size from 1 bit, such as `u3` or `i17`. A width computed at compile time, from numbers that are written out and names declared with `const`, is written with the prelude functions `$uint(width)` and `$int(width)`: `$uint(8)` is `u8`, and `$int(n + 1)` is a signed integer one bit wider than `n`.

From the developer's point of view every prelude type is an ordinary record or variant with methods defined in the [prelude](#prelude-and-std). Operators, equality, interpolation, iteration, and casts on prelude types go through the same [interfaces](#interfaces) as user types.

### Numeric conversions

Only lossless conversions happen implicitly: to a wider integer of the same signedness, from unsigned to a wider signed integer (`u8` to `i16`), to a wider float, and from an integer to a float that represents every value exactly (`i16` to `f32`, `i32` to `f64`). Every other conversion uses [`$cast`](#casting).

### Arrays

There are three array types.

| Type | Kind | Semantics |
| --- | --- | --- |
| `[]T` | dynamic | Growable (`push`, `pop`). Its items are kept on the heap; assignment copies them. |
| `[N]T` | fixed | Exactly `N` elements, held in the value itself; assignment copies it. `N` is any compile-time expression. |
| `[&]T` | view | A read-only window onto another array's items. Fixed length, no `push`. |

An array is written in brackets. With no result location it is dynamic. A prefix pins the type, and `_` leaves the length to the literal:

```ruka
// []int
let xs = [1, 2, 3]

// []u8
let bytes = []u8 [1, 2]

// [3]u8
let rgb: [3]u8 = [255, 128, 0]

// [2]int: length inferred
let pair = [_] [1, 2]

// [3]int
let ints = [_]int [1, 2, 3]

// empty collections need a type
let empty: []string = []

// nested fixed arrays
let grid: [4][4]f32 = ...
```

`[1]` is a one-element array; `(1)` is just the number `1` in parentheses.

Views come only from slicing. `xs[a..b]` gives a `[&]T` of the original's items without copying them. A view only reads: a write through a view held in a name is an error. It sees the items as they were when it was taken, so a later change to the array is not seen through it (see [Memory model](#memory-model)). A view of a fixed array is the one exception: a fixed array's items stay where they are, so a view of one sees what is written to it after. `view.to_array()` copies a view's items into a dynamic array of its own.

Writing through a view is done only through a `var [&]T` parameter, marked `var` where it is called: `sort(var xs[0..5])` changes the items of `xs` from 0 to 5.

Fixed and dynamic arrays convert to a view automatically when passed, so functions that only read elements take `[&]T`:

```ruka
const sum = (values: [&]int): int {
    var total = 0

    for (v in values) {
        total = total + v
    }

    total
}

sum(xs)
sum(rgb)
sum(xs[1..3])
```

`xs[i]` returns the element and panics when `i` is out of bounds; `xs.get(i)` returns `?T`. An index may be of any integer type. `xs.len()` is an `int`. `xs.pop()` removes the last element of a dynamic array and returns it as `?T`: `#none` when the array is empty. `xs.clear()` removes every element of a dynamic array. `push`, `pop` and `clear` change the array, so they need one that is mutable. A constant out-of-range index into a fixed array is a compile error.

### Comprehensions

A comprehension builds an array from something [iterable](#iteration). It is a value, then a `for` head, inside brackets:

```ruka
let squares = [x * x for (x in 0..10)]
let evens = [x for (x in 0..100) if (x % 2 == 0)]
let rows = [row for (#ok(row) in results)]
```

- The head is the head of a `for` loop, with the same rules: its pattern may be refutable, in which case items that do not match are skipped, and it may be left out (`[0 for (0..8)]`). A comprehension only reads its items, so a `var` pattern is an error.
- A trailing `if (condition)` keeps only the items for which the condition holds. The condition is evaluated before the value.
- The value is evaluated once for each item kept, in order.
- `break` and `continue` in the value or the condition are errors, unless they are for a loop written inside it: leaving an item out is the condition's job. `return` leaves the function, as it does anywhere.

A comprehension is an array literal, so its type is decided the same way: dynamic with no result location, and pinned by a prefix or an annotation (`[]u32 [f(x) for (x in source)]`). It may be a fixed array only when the number of items is known at compile time: the source is a range with compile-time bounds or a fixed array, and there is no `if` and no refutable pattern.

A comprehension builds only arrays. Another collection is built by giving one to its constructor:

```ruka
let lookup = std.map(string, int).from([{ key = name, value = id } for ({ name, id } in roster)])
```

### Filling a fixed array

`$fill(value)` is a fixed array with every item equal to `value`. Its length comes from the result location:

```ruka
let buffer: [4096]u8 = $fill(0)

var grid: [4][4]f32 = $fill($fill(0.0))
```

### Strings

Strings are UTF-8 text indexed by byte, and are values: assignment copies a string, and each copy changes on its own. `s.len()` counts bytes and is an `int`, `s.is_empty()` says whether it has none, `s[i]` is a `u8`, `s.runes()` iterates over runes and `s.rune_count()` counts them.

A `var` string grows: `s.append(text)` adds text to its end, `s.push(r)` adds a rune as the bytes UTF-8 writes it with, and `s.clear()` empties it.

```ruka
var line = "total: "

line.append("12")
line.push('!')
```

A part of a string is a `strand`: a read-only view of a string's bytes, which copies nothing, as a `[&]T` is a view of an array's items. `s[a..b]` gives a strand, and panics if it would split a character, and `s.trim()` gives one too. A string passes where a strand is wanted, without a copy, so a function that only reads text takes a `strand`. A strand does not become a string by itself: `part.to_string()` copies it into a string of its own. A strand has a string's reading methods, `len`, `is_empty`, `rune_count`, `runes` and `trim`. A strand that is kept sees the bytes as they were when it was taken, as a view does. `+` takes strings and strands, and gives a new string. Both are compared with `==`, `<` and the rest, in the order of their bytes.

`s.trim()` gives the string without the blank runes at its two ends, where a blank rune is one Unicode gives the `White_Space` property: the ASCII space, tab and line ends, and others such as the no-break space (U+00A0) and the ideographic space (U+3000). The byte-order mark (U+FEFF) and the zero-width space (U+200B) are not blank.

`s.bytes()` gives the bytes of a string or a strand as a `[&]u8`, and copies nothing. The other way, `bytes.to_text()` on an array or a view of `u8` gives a `?string`: a copy of the bytes, or `#none` when they are not UTF-8.

```ruka
let sent = "héllo".bytes()

// #some("héllo")
let text = sent.to_text()
```

### Option and result

`?T` is either `#some(value)` or `#none`. `!T` is either `#ok(value)` or `#err(error)`, where the error type is inferred from the function body; `T!E` names the error type explicitly. A tag that holds `void` may be written without it: `#ok` is `#ok(void)`, and it is shown as `#ok`. Parentheses group when needed: `?(record { a: int })`. See [Errors](#errors).

```ruka
let found: ?int = #some(3)
let missing: ?int = #none
const parse = (text: string): int!string { ... }
```

#### Automatic wrapping

Where an option or a result is wanted and its type is already known, a plain value of the type it holds is wrapped: in `#some` for an option, and in `#ok` or `#err` for a result, by which side the value's type is. This holds at every typed location: an annotated `let` or `var`, an argument, a record field, an assignment, a `return` and the last value of a function body, and the branches of an `if` or `match` that end there. A value that could be widened to the type held is widened, then wrapped.

```ruka
let count: ?int = 5
let person: profile = { name = "Ruka", title = "Dr." }

const half = (number: int): int!string {
    if (number % 2 != 0) return "{number} is odd"

    number / 2
}
```

Four rules keep this unambiguous:

- **One layer.** Only one `#some`, `#ok` or `#err` is added. For `??int`, `#some(12)` becomes `#some(#some(12))`, and a plain `12` is an error.
- **A value that already fits is left alone.** `#none` where `??int` is wanted is the outer `#none`; the inner one is written `#some(#none)`.
- **A function that does not write its result** gives a result or an option when it uses `?`, and what it gives is wrapped in `#ok`, or in `#some` where the `?` is on an option. A plain value there is never an error, whatever its type.
- **A result's side must be certain.** A value that fits both the value and the error of a result, such as a string for `string!string` or a number literal for `int!u8`, is not wrapped, and leaving `#ok` or `#err` out is an error. For `!T`, whose error type is inferred, a plain value is only ever the `ok` side; errors are written `#err(…)`.

### Ranges

`a..b` is half-open and `a..=b` is inclusive. Ranges are values of type `[..]T` and are iterable. Either end may be omitted in patterns and slices (`..5`, `3..`).

```ruka
for (i in 0..10) $println("{i}")
let r: [..]int = 1..=5
```

### Maps and sets

Maps and sets are standard library types, `std.map(K, V)` and `std.set(T)`, not special syntax. A map can be built from an array of records with the fields `key` and `value`, or, when its keys are strings, from a record whose field names are the keys. Like a dynamic array, a map or a set is a value: assignment copies it, and a change to one copy is not seen in the other.

```ruka
var ages = std.map(string, int).from([
    { key = "ana", value = 31 },
    { key = "bo", value = 27 }
])
let ana: ?int = ages.get("ana")

ages.set("cy", 40)

let scores = std.map(string, int).from({ dave = 35, george = 27 })
```

The record form works because `from` takes its argument's type as an inferred `const` parameter (see [Record literals in generic arguments](#record-literals-in-generic-arguments)).

| Map | Gives |
| --- | --- |
| `std.map(K, V).empty()` | a map with nothing in it |
| `std.map(K, V).from(values)` | a map of an array of `{ key, value }` records, or of a record's fields |
| `m.get(key)` | `?V`: the value the key is set to, if it is set |
| `m.set(key, value)` | sets the key, in place of any value it was set to |
| `m.remove(key)` | `?V`: the value the key was set to, which it is no longer |
| `m.has(key)`, `m.len()`, `m.is_empty()` | whether the key is set, how many keys are set, whether none are |
| `m.keys()`, `m.values()`, `m.entries()` | arrays of the keys, the values, and the `{ key, value }` records |

A set has `empty`, `from` (an array of items), `add`, `remove` (gives whether it held the item), `has`, `len`, `is_empty` and `items`. The order of keys and items is unspecified.

A key is a string, a rune, a bool, an integer, or a record, a variant or a fixed array of those; any other key type is a compile error. Keys are compared with `==`. Until the language reaches a type's methods through its [prelude interfaces](#prelude-interfaces), a map is read and changed through its methods; `m[k]` and a `for` over a map come with them.

## Memory model

### Assignment copies

Assignment always copies, for every type: numbers, records, variants, fixed arrays, dynamic arrays, strings, maps and sets. After `var ys = xs`, a change to either is not seen in the other. Sharing is always written: a `var` parameter, a [shared reference](#shared-references) `&T`, or a closure's use of a `var`.

```ruka
var a = point { x = 1.0, y = 2.0 }
var b = a

// a.x is still 1.0
b.x = 9.0

var xs = [1, 2]
var ys = xs

// xs is still [1, 2]
ys.push(3)
```

Copying an array or a string costs nothing when it is assigned: the copy is put off until one of the two is written to, and the one written to copies the items first. A value that nothing else holds, as one just made, is never copied.

A view and a strand are the exception, as they only read: `xs[a..b]` copies no items, and sees them as they were when it was taken. `view.to_array()` and `part.to_string()` copy what they see into an array or a string of their own.

The compiler keeps values inline, in their variables and in what holds them, or on the stack, and keeps on the heap what must outlive its frame and the items of what grows. The garbage collector frees what the program can no longer reach, and never moves a block, so a view or a pointer from the C library stays where it is. Recursive types are stored behind a heap pointer automatically while keeping value semantics.

### Mutability is deep

Mutability flows through the binding. Through a `let` or a plain parameter, nothing can be changed, including the items of a dynamic array or the value behind a `&T`. A value held by a `let` is copied into a `var` by assigning it, and the `var` then changes its own copy.

```ruka
let xs = [1, 2, 3]

// error: xs is immutable
xs.push(4)

// fine: a copy of its own
var ys = xs

ys.push(4)
```

### `var` parameters

A plain parameter cannot be changed through its name. Its value is passed in whichever way is fastest, so whether it follows a change made to the caller's variable during the call is not specified. A `var` parameter is *in-out*, and never a copy: it refers to the caller's variable, so changes are visible to the caller. The argument must be something the caller can change, a variable or a field or an item of one, and is marked `var` at the call site. A value that was just made, as in `bump(var point { … })`, is an error, since the change would be lost. The variable is of exactly the parameter's type: a `u8` is not given where a `var` `int` is taken. A method with a `var self` receiver is called without a marker.

```ruka
const bump = (var p: point) {
    p.x = p.x + 1
}

var q = point { x = 0.0, y = 0.0 }

// q.x is now 1.0
bump(var q)
```

For a mutable local copy, shadow the parameter: `var p = p`, for any type.

### Shared references

`&T` is a garbage-collected, never-null handle to a shared value, created with `$ref(value)`, which copies the value into a new place that every copy of the handle shares. `$ref(T, value)` names the type, where the value alone does not say it. There is no way to point at a local or a field: Ruka has values, and a handle is to a value of its own. Field access and method calls go through it automatically. Use it when two places must see the same mutable value. Changing the value through a handle needs the name that holds the handle to be a `var`, as changing anything through a name does. A shared reference is shown as `&` before its value, and two are `==` when they are handles to the same value.

```ruka
var shared = $ref(point { x = 0.0, y = 0.0 })
var alias = shared

// shared.x is 5.0
alias.x = 5.0
```

### Stack storage with `local`

`local` guarantees that a value's own bytes live in its stack frame. What a value holds elsewhere, as the text of a string in a record, or the part of a recursive type the compiler boxes, is on the heap as anywhere, so a record holding a string may be `local`. A type whose value is only a pointer to items held elsewhere cannot be: `local` on a dynamic array, a view, a string, a strand or a `&T` is an error, with a hint to use a fixed array. Without `local`, the compiler may still place values on the stack; `local` makes it a guarantee.

```ruka
local var scratch: [256]u8 = $fill(0)
const checksum = (local data: [64]u8): u32 { ... }
```

Code that would make a `local` value outlive its frame is an error where it would: a view of it given back, stored where it outlives the function, or passed to a function that keeps it, and a capture of it by a closure that outlives the function.

### Moving ownership

A `move` parameter or receiver consumes its argument: the caller's variable cannot be used afterwards. The call site marks it with `move`; method calls do not need the marker. A `move` parameter is owned, so the function may change it without `var`, and it is passed as the callee's own, with no copy.

```ruka
const close (move self) = () { ... }
const consume = (move buf: []u8) { ... }

let f = std.files.open(path)!
f.close()

// error: f was moved by close
f.read()

consume(move data)
```

Only a value the function owns may be moved: a local `let` or `var`, a `move` parameter, `self` in a `move self` method, or a value just made. Moving a field or an item, a plain or `var` parameter, or a variable of a file is an error.

Moves are checked conservatively:

- A variable moved on any path cannot be used after the paths join.
- Moving an outer variable inside a loop is an error unless it is reassigned before the next iteration.
- Reassigning a moved `var` makes it usable again.
- A deferred consuming call (`defer f.close()`) moves at block exit, so `f` stays usable until then, but cannot be moved elsewhere after the `defer`.
- A variable a closure captures cannot be moved, since the closure reaches it by reference; a `move` closure takes it instead (see [Closures](#closures)).
- In a function with a `const` parameter, moves are checked in each instance's body, and an error found in several is reported once for its place.

A function type says that a parameter is taken by `move`, as `(move []u8) -> void`, and a call through such a value marks the argument `move`.

Ruka has no destructors and does not require resources to be consumed; `defer f.close()` is the convention for cleanup.

### Qualifier order

Qualifiers come before the name, storage and ownership first, then mutability: `local var buf`, `(local var buf: [64]u8)`, `(move self)`, `(const t: type)`. `move` and `var` never combine.

## Operators

From lowest to highest precedence:

| Level | Operators | Associativity |
| --- | --- | --- |
| 1 | `\|>` | left |
| 2 | `or` `catch` | left |
| 3 | `and` | left |
| 4 | `==` `!=` | none |
| 5 | `<` `<=` `>` `>=` | none |
| 6 | `..` `..=` | none |
| 7 | `\|` | left |
| 8 | `^` | left |
| 9 | `&` | left |
| 10 | `<<` `>>` | left |
| 11 | `+` `-` `+%` `-%` | left |
| 12 | `*` `/` `%` `*%` | left |
| 13 | `**` | right |
| 14 | `not` `-` `async` (prefix) | prefix |
| 15 | call `f(x)`, field `x.f`, index `x[i]`, typed literal `T { … }`, `.await`, `?`, `!` | postfix |

- `and` and `or` short-circuit. `or` with an option on the left is the [option fallback](#errors).
- `not` is logical on `bool` and bitwise complement on integers.
- `x |> f(y)` is `f(x, y)`; chains compose left to right.
- Every operator dispatches through an interface method (see [Operator interfaces](#operator-interfaces)), on prelude and user types alike.

### Integer arithmetic

Integer overflow panics in every build mode. Wrapping arithmetic is explicit with `+%`, `-%`, and `*%`. `a ** b` on integers follows the same rule: a result that does not fit the type panics, and so does a negative `b`, since the result would not be an integer. Saturating and checked arithmetic are methods: `a.saturating_add(b)`, `a.checked_mul(b)` (returning `?T`).

`/` truncates toward zero and `%` takes the sign of the dividend; division by zero panics. Floored modulo is `a.mod(b)`. Shifting by at least the bit width panics. `>>` is arithmetic on signed integers and logical on unsigned ones.

### Assignment

Assignment is a statement, not an expression: `x = value` has no value, so `a = b = 0` is an error. It is always a statement of a block, never a body on its own, so an `if` branch, a loop body, a match arm, a `catch` fallback or a `defer` that assigns is written with braces:

```ruka
for (n in numbers) {
    total = total + n
}
```

Without the braces, `for (n in numbers) total = total + n` is an error that asks for a block.

This keeps assignment apart from the other uses of `=`: naming a field (`point { x = 1 }`) and a [pattern condition](#pattern-conditions) in the head of `if` or `while`. The target must be mutable: a `var`, or a field or element reached through one. There is no compound assignment; write `x = x + 1`.

## Casting

`$cast(T, value)` converts `value` to `T`. The target may come from the result location instead: `let n: u8 = $cast(big)`. `$cast` calls the value's `cast` method from the `castable` interface. The prelude defines casts between numeric types; the compiler derives casts for structural conversions:

- a [type copy](#extending-types) and its original
- records with the same fields
- a variant with tag values and its backing integer type

Invalid casts are compile errors, reported through `$error`.

Two records cast to each other when they have exactly the same fields, by name and type, in any order, so that data moves between two records that describe the same thing. A field's type must be the same type, not one that casts to it. A record with a private field casts to no other record, but a copy and its original always cast.

```ruka
const point = record { x: f64, y: f64 }
const position = record { y: f64, x: f64 }

const moved = (from: point): position {
    $cast(from)
}
```

A `rune` casts to and from any integer type. `$cast(u32, 'A')` is `65`, and panics when the number does not fit in the target, as any integer cast does. `$cast(rune, 0x41)` is `'A'`, and panics when the number is not a Unicode scalar value: above `0x10FFFF`, or a surrogate. A `rune` does not cast to or from a float.

A numeric cast keeps the value or panics; it never changes it quietly. Casting an integer to a type it does not fit in panics, as overflow does. Casting a float to an integer drops the fraction, toward zero, and panics when the result does not fit or the float is not a number. Cutting an integer down on purpose is the `truncate` method, which keeps the low bits:

```ruka
let big = 300

// panics: 300 does not fit in a u8
let small: u8 = $cast(big)

// gives 44, the low 8 bits of 300
let low = big.truncate(u8)
```

## Blocks

`{ … }` is a block: statements separated by newlines, whose value is its last expression. A block is not an expression. It appears only as a body:

- A function body is always a block.
- A branch of `if`, `while`, or `for`, and the body of `catch`, is a block or a single expression. These constructs delimit their head with parentheses, so a branch needs no marker (see [Control flow](#control-flow)).
- A `match` arm's body follows `=>` and is a block or a single expression.
- What `defer` and `errdefer` run is a block or a single expression.
- A `test` body is a block.

A single expression is never an [assignment](#assignment), which needs a block.

### Statements and lines

Statements are separated by newlines. An expression continues onto the next line when that line starts with a binary operator or with `.` (a field, method, or `.await`). A line that starts with `(`, `[`, or `{` always begins a new statement: the `(` of a call, the `[` of an index, the `{` of a typed literal, and a trailing function start on the same line as the expression they follow.

```ruka
let length = text
    .trim()
    .len()

var n = 0

// a new statement, not a call of `0`
(n + 1).abs()
```

A `-` at the start of a line can be read two ways, so the space after it decides. Attached to what follows, it is a negation and begins a new statement. Followed by a space, it is a subtraction and continues the line above. A `-` anywhere else on a line subtracts however it is spaced.

```ruka
let total = price
    + shipping
    - discount

const owed = (price: float, count: float) {
    let cost = price * count

    // a new statement, and the value of the function: `cost` negated
    -cost
}
```

```ruka
const double = (x: int) {
    x * 2
}

const describe = (n: int) {
    let kind = if (n % 2 == 0) "even" else "odd"

    "{n} is {kind}"
}
```

### Blocks and literals

Braces write both blocks and [records](#data-literals). Where a `{` appears decides which it starts:

- After a function signature, after the head of `if`, `while`, or `for`, after `else`, after `catch`, and after `defer` or `errdefer`, a `{` starts a block.
- After the `=>` of a match arm, braces that contain a top-level comma are a record; otherwise they are a block. A record of one field there takes a trailing comma (`=> { x, }`) or a type prefix (`=> point { x }`).
- Everywhere else, including at the start of a statement, a `{` starts a record.

`{}` is both the empty block and the record that gives no field. An array is never in braces, so `{ 1, 2 }` is an error that shows `[1, 2]`. There are no bare scoping blocks: a `{` that begins a statement is a record, so a function can end with one.

```ruka
const division = record { quot: int, rem: int }

const divmod = (a: int, b: int): division {
    let quot = a / b
    let rem = a % b

    { quot, rem }
}
```

A record used directly as a branch must be parenthesized or carry a type prefix, since a `{` after a head starts a block: `if (flipped) point { x = y, y = x } else p`.

## Control flow

### If

`if` is an expression. Its condition is in parentheses, and each branch is a block or a single expression; `else if` chains. The branches of one chain need not match: one may be a single expression and another a block.

```ruka
let sign = if (n > 0) 1 else if (n < 0) -1 else 0

if (ready) {
    start()
} else if (waiting) {
    wait()
} else {
    stop()
}

if (cache.is_empty()) refill() else {
    let entry = cache.pop()!

    process(entry)
}
```

A single-expression branch extends as far as an expression can, so `if (a) b else c + 1` is `if (a) b else (c + 1)`. An `if` without `else` has type `void` and cannot be used as a value.

### While and for

`while` takes a condition and `for` takes a loop header, both in parentheses. Like `if`, a loop body is a block or a single expression.

```ruka
var i = 0
while (i < 10) {
    $println("{i}")
    i = i + 1
}

for (name in names) {
    $println(name)
}

// no pattern: repeat
for (0..3) $println("tick")
```

`for` iterates anything [iterable](#iteration). The loop pattern is immutable unless written `var`. `for (var p in points)` binds each item itself, as a `var` parameter does, so a change to `p` changes the item of `points`. What is looped over must be something that can be changed: `var` over a range, or over a value just made, is an error, since nothing would hold the change.

### Pattern conditions

`if`, `while`, and `for` accept refutable patterns:

- `if (pattern = expr)` runs the branch only if the pattern matches, with its names in scope.
- `while (pattern = expr)` re-evaluates `expr` each iteration and stops at the first mismatch.
- `for (pattern in iter)` skips elements that don't match.

```ruka
if (#some(name) = lookup(id)) {
    $println("hello, {name}")
} else {
    $println("unknown")
}

while (#some(line) = stream.next()) {
    process(line)
}

for (#ok(row) in rows) {
    handle(row)
}
```

### Labels, break, and continue

`break` and `continue` apply to the innermost loop, or to a labelled loop. A label is a name and `:` before the loop. `break value` makes the loop produce a value: a loop that breaks with a value has type `?T`, which is `#some(value)` when broken and `#none` when the loop finishes normally. Other loops have type `void`.

```ruka
// first_negative is a ?int
let first_negative = outer: for (row in grid) {
    for (x in row) {
        if (x < 0) break outer x
    }
}
```

If the name after `break` is an enclosing loop's label, it is the label; otherwise it is the value.

### Return

`return value` exits the enclosing function. A bare `return` is allowed in functions returning `void`.

### Defer and errdefer

`defer expr` runs `expr` when the enclosing block exits, whether by reaching its end, `return`, `break`, or `?`. Multiple defers run in reverse order. `errdefer expr` runs only when the function is returning an error, so it can be used only in a function that returns a result; `errdefer (e) expr` binds the error. Either takes a block in place of the expression when there are several statements to run:

```ruka
defer {
    cache.flush()
    cache.close()
}
```

```ruka
const save = (path: string, data: string): !void {
    let file = std.files.create(path)?
    defer file.close()
    errdefer std.files.remove(path)
    file.write(data)?
}
```

Deferred expressions see variables as they are when the block exits.

Deferred code runs while its block is already being left, so it cannot leave it another way: a `return`, a `?`, or a `break` or `continue` of a loop outside the deferred code is an error. A failure in cleanup is handled where it happens, with `catch` or `match`. A loop written inside the deferred code may be broken out of or continued, and a function written inside it returns as any other does.

```ruka
defer {
    file.close() catch (problem) {
        $println("could not close: {problem}")
    }
}
```

## Patterns

Patterns appear in declarations, `match` arms, `for` loops, and pattern conditions. A parameter is always a single name. The same forms are used everywhere; whether a pattern is *refutable* (may fail to match) decides where it is allowed.

| Form | Example | Refutable |
| --- | --- | --- |
| Name | `x`, `var x`, `local x` | no |
| Wildcard | `_` | no |
| Record | `{ x, y }`, `{ x as px }` | no |
| Fixed array | `[a, b]` | no |
| Dynamic array | `[first, second]` | no (each name is `?T`) |
| Literal | `0`, `"yes"`, `'a'` | yes |
| Range | `1..=9`, `..0`, `100..` | yes |
| Variant | `#some(x)`, `#none`, `#rect({ w, h })`, `#rect` | yes |
| Alternatives | `'a' or 'e'` | yes |
| Binding | `#some(n) as opt` | as the left side |

Patterns never carry type annotations; annotate the whole declaration instead: `let { x, y }: point = …`.

### Destructuring

`{ … }` destructures records, and `[ … ]` arrays:

- **Records:** names select fields by name, in any order. Fields not named are ignored.
- **Fixed arrays:** names bind elements in order. More names than the length is a compile error; fewer is fine.
- **Dynamic arrays and views:** names bind elements in order, each as `?T`. Names past the end are `#none`.

```ruka
let { x, y } = p

// rename
let { y as py } = p

// nested
let { origin as { x, y } } = segment

// first two of a [3]u8
let [r, g] = rgb

// ?int, ?int
let [first, second] = xs
let { quot, rem } = divmod(7, 2)
```

### `as`

`A as B` matches the value against `A`, then matches the same value against `B`. It works like a reversed assignment. A bare name on the left of `as` is not bound itself; names inside either side are. So `x as px` binds `px` (a rename inside a record pattern), `origin as { x, y }` binds `x` and `y`, and `#some(n) as opt` binds both `n` and `opt`.

### Alternatives, wildcards, and guards

`or` separates alternatives; each alternative must bind the same names. `_` matches anything. A variant tag written without a payload pattern matches regardless of the payload.

### Mutability in patterns

Names bound by a pattern are immutable unless written `var`. `var { a, b } = pair` makes every name mutable; `let { var a, b } = pair` makes only `a` mutable. A declaration assigns, so it copies the parts it binds. In a `match` arm, and in the pattern of an `if` or a `while`, `var` binds the part matched itself: `#some(var x)` changes the option that was matched. What is matched must then be something that can be changed, and not a value just made. `local` may also appear per name.

## Match

`match (value) { … }` dispatches on a value. For a whole number, ranges and numbers that are written out and together leave no number of the type out are exhaustive, as `..0`, `0` and `1..` are for an `int`; an end that is worked out, or an arm with a guard, counts for nothing. Each arm is a pattern, an optional guard, `=>`, and a body: a single expression or a block. Arms are separated by commas; a trailing comma is allowed. `else` is a catch-all arm. Match is an expression; every arm must produce the same type, and the arms together must be exhaustive.

```ruka
let label = match (c) {
    'a' or 'e' or 'i' or 'o' or 'u' => "vowel",
    'a'..='z' => "consonant",
    n if n == ' ' or n == '\t' => "space",
    else => "other"
}

match (command) {
    #start => engine.start(),
    #stop => {
        engine.save()
        engine.stop()
    },
    else => $println("unknown command")
}
```

`=>` appears nowhere else in the language. Braces after it are a block unless they contain a top-level comma (see [Blocks and literals](#blocks-and-literals)).

In an arm, everything before `if` is pattern syntax and everything between `if` and `=>` is an ordinary expression; the same word `or` is pattern alternation before the `if` and logical *or* after it. A guard applies to all alternatives of its arm.

## Functions

A function literal is a parameter list, an optional return type after `:`, and a block. The block's last expression is the function's result.

```ruka
const add = (a: int, b: int): int {
    a + b
}

const greet = (name: string) {
    let message = "hello, {name}"
    $println(message)
}
```

`->` appears only in function *types*: `(int, int) -> int`.

A function with no written return type gives what its last expression gives. When that expression is an `if` or a `match` whose branches do not agree on a type, the branches are not a value: the function gives `void` and what the branches give is dropped. Where a value is asked for, in a declaration or under a written return type, branches that do not agree are an error.

```ruka
// close: (bool) -> void
const close = (is_done: bool) {
    if (is_done) {
        $println("done")
    } else {
        pending.pop()
    }
}

// error: this branch gives a string, but the one before it gives an int
let label = if (is_done) 1 else "pending"
```

### Parameters

A parameter without an annotation takes its type from how the function's body uses it. Call sites never decide a parameter's type, so a function's types do not depend on its callers. The rules are in [Parameter inference](#parameter-inference). Return types are inferred from the body; recursion may need an annotation.

Parameters are read-only unless qualified: `var` (in-out), `move` (consumed), `local` (stack-guaranteed), or `const` (compile-time). See [Memory model](#memory-model) and [Compile-time evaluation](#compile-time-evaluation).

### Options as a record

Arguments are passed by position: there are no named arguments and no default values for parameters. A function that takes values best given by name, or values that may be left out, takes a record. A field with a default may be left out of the literal, and the fields are written in any order.

```ruka
const label_options = record {
    name: string,
    title: ?string = #none,
    width: int = 80
}

const label = (options: label_options): string {
    if (#some(title) = options.title) "{title} {options.name}" else options.name
}

label({ name = "Ruka" })
label({ title = "Dr.", name = "Ruka" })
```

### Trailing functions

A function given as the last argument may be written after the call's parentheses: it is always for the last parameter. A trailing function always writes its parameter list, even when it is empty.

```ruka
let doubled = xs.map() (x) { x * 2 }

xs.each() (x) {
    $println("{x}")
}

timed() () {
    heavy_work()
}
```

The call's own `()` is always required. Trailing functions work anywhere a call does, including inside the parenthesized head of an `if` or loop: `if (items.any() (x) { x > 3 }) { … }`.

### Function types

A function type lists parameter types and the return type. A parameter the function changes is written `var` in its type too, and is marked `var` where the function is called; one it takes by `move` is written `move`, and marked `move`. A function that takes a `var` parameter does not fit where one with a plain parameter is wanted, nor the other way round.

A function that may be called only once has a call-once type, written `move` before the function type: `move () -> void`. Only a `move` closure that moves out what it captured has one, inferred from its body (see [Closures](#closures)). Calling it moves the value that holds it, so a second call is an error, as any use after a move is, and it is passed only where a call-once type is wanted, to a parameter that takes it by `move`. An ordinary function fits where a call-once one is wanted; a call-once function does not fit where an ordinary one is.

```ruka
const apply = (f: (int) -> int, x: int) {
    f(x)
}

const join: ([&]string, string) -> string = ...

const twice = (change: (var int) -> void, var count: int) {
    change(var count)
    change(var count)
}
```

```ruka
const run_once = (move action: move () -> int): int {
    action()
}
```

The type of a method has its receiver's type in parentheses before the rest, as `(circle) () -> f64` (see [Method values](#method-values)).

Ruka has no overloading (one name, one function) and no variadic parameters (pass an array).

## Closures

A closure is a function value that refers to variables from an enclosing scope. Captures are by reference: the closure sees and may change the variable. A closure that stays in the frame it is made in reaches what it captures there, and nothing is allocated; a variable captured by a closure that escapes is kept on the heap. An escaping closure may not capture `local` variables or `var` (in-out) parameters, or a name a `var` pattern binds to an item.

Prefixing a closure with `move` transfers ownership of what it captures: each captured variable is moved into the closure where it is made, and checked as any move, so the variable cannot be used after, and a new value given to it does not reach the closure. A `move` closure that keeps its copies, as a counter does, is an ordinary function; one that moves out what it captured may be called only once, and has a [call-once type](#function-types).

```ruka
const make_counter = (): () -> int {
    var n = 0

    () {
        n = n + 1
        n
    }
}

let counter = make_counter()

// gives 1
counter()

// gives 2
counter()

let cleanup = move () { file.close() }
```

## Records

A record is a fixed set of named, typed fields. Fields may have compile-time default values and may be `private`. A record definition lists only fields; methods and associated functions are declared separately.

```ruka
const config = record {
    width: u32 = 800,
    height: u32 = 600,
    title: string,
    private retries: int = 3
}
```

`record {}` with no fields is an error; files are Ruka's namespaces, and `void` is the empty type.

### Building records

A record literal names its fields in any order, separated by commas. With a type prefix it is `config { … }`; without one, its type comes from the result location, from how it is used, or from its fields, as the one record the file names that has exactly those (see [Record literals](#record-literals)). One passed to an inferred type parameter is a record of its own fields (see [Record literals in generic arguments](#record-literals-in-generic-arguments)). Fields with defaults may be omitted, but not where the fields are what finds the type.

```ruka
let c = config { title = "app" }
let p: point = { y = 2.0, x = 1.0 }

// a point, by its fields
let q = { x = 3.0, y = 4.0 }
```

Shorthand `{ x, y }` uses local variables whose names match the fields, and may be mixed with `name = value`:

```ruka
const new (point) = (x: f64, y: f64): point {
    { x, y }
}

let p: point = { x, y = 0.0 }
```

Another file may build a record literally only if every private field has a default; otherwise it must use a public associated function.

### Inline records

A record type may be written inline wherever a type is expected. Inline records with the same field names and types are the same type, which makes them suited to grouping values and to multiple returns. A named record is always its own type, distinct from any inline record; converting between them uses `$cast`. Methods are never attached to inline records.

```ruka
const divmod = (a: int, b: int): record { quot: int, rem: int } {
    let quot = a / b
    let rem = a % b

    { quot, rem }
}

let { quot, rem } = divmod(7, 2)
```

## Variants

A variant (tagged union) is a fixed set of tags, separated by commas, each with an optional payload type. A tag without a payload has payload type `void`.

```ruka
const shape = variant {
    circle: f64,
    rect: record { w: f64, h: f64 },
    empty
}
```

A tag is written after its type, `shape.circle(2.0)`, or without it, with a `#` in front: `#circle(2.0)`. A tag with no payload has no parentheses: `#empty`. One declared with a type that is `void` may be written either way, `#full(void)` or `#full`, so a function whose type parameter is `void` can give it a value as any other can. A record payload is an ordinary record literal: `#rect({ w = 2.0, h = 3.0 })`. There is no space after the `#`. A tag without its type takes it from the result location or from how the value is used, and otherwise is of the one variant the file names that has the tag and takes what it is given (see [Type inference](#type-inference)). The tags of options and results are written the same way: `#some(x)`, `#none`, `#ok(x)` and `#err(x)`.

Beside `==` or `!=`, a tag without its type takes the type of the other side, so a value is compared with a tag without naming the type:

```ruka
if (s == #empty) return 0.0
```

A name without a `#` is never a tag, so a name in scope and a tag may be spelled the same:

```ruka
let empty = 0
let nothing: shape = #empty
```

In a pattern, a name without a `#` binds a new name. One that the matched value's variant has as a tag is an error that shows the `#`, since as a name it would match every value.

```ruka
const area = (s: shape): f64 {
    match (s) {
        #circle(r) => 3.14159 * r * r,
        #rect({ w, h }) => w * h,
        #empty => 0.0
    }
}
```

### Tag values

A variant whose tags have no payloads may declare a backing integer type and give each tag a value. A tag that is given none has the value after that of the tag before it, and the first has 0. Two tags cannot have the same value. `$cast` converts between the variant and the integer; casting an integer to the variant is checked, and panics when no tag has that value.

```ruka
const opcode = variant(u8) {
    load = 0x01,
    store = 0x02,
    halt = 0xFF
}

let byte: u8 = $cast(opcode.halt)
```

## Methods and associated functions

Behaviour is attached to a type with a *receiver clause* between the declaration's name and `=`:

- `const name (self) = …` declares a **method**, called as `value.name(…)`.
- `const name (var self) = …` declares a method that may change its receiver.
- `const name (move self) = …` declares a method that consumes its receiver.
- `const name (point) = …` declares an **associated function or constant** on `point`, used as `point.name`.

```ruka
const point = record { x: f64, y: f64 }

const origin (point) = point { x = 0.0, y = 0.0 }

const new (point) = (x: f64, y: f64): point {
    { x, y }
}

const length (self) = (): f64 {
    (self.x * self.x + self.y * self.y).sqrt()
}

const scale (var self) = (factor: f64) {
    self.x = self.x * factor
    self.y = self.y * factor
}
```

Methods and associated functions must be declared in the same scope as their type: its file, or the body of the function that builds it. A bare `self` is of the one type declared in that scope. Where there are several, the type is written, as `(self: point)`, so that which type a method is of is read from its head. Copies of types are not counted: a method of one writes its type, `(self: meters)`.

The terms used in this document: **fields** are a record's runtime data, **methods** take `self`, and **associated functions** and **associated constants** belong to a type without `self`.

### Method values

`p.length` without a call is a bound function value of type `() -> f64`: it keeps a copy of `p` as it was when it was read. `point.length` is the unbound function, taking the receiver as its first argument, and may be called directly: `point.length(p)`.

The unbound function has a **method type**: the receiver's type in parentheses, then the method's parameters and result as a function type has them. `point.length` is a `(point) () -> f64`. The receiver of a method with `var self` is written `var`, and one with `move self` is written `move`: `point.scale` is a `(var point) (f64) -> void`, called as `point.scale(var p, 2.0)`. A method type fits where the function that takes the receiver first is wanted, as `(point) -> f64`.

```ruka
let lengths = points.map(point.length)
```

### Extending types

A type is extended by giving it another name in your file. `const meters = f64` is an alias, the same type as `f64`, until the file attaches a method or an associated function to `meters`. Then `meters` becomes a distinct type (a *copy*) with the same data. Any type can be copied: a prelude type, one from another file, or one of the file's own. Attaching to a type the file does not declare, by the type's own name, is an error that asks for an alias.

```ruka
const meters = f64

const to_feet (self: meters) = (): f64 {
    $cast(f64, self) * 3.28084
}

const height: meters = 1.8
```

A copy has every method, associated function and operator of its original, with the copy in place of the original wherever their types have it, and adds its own. When `place` is a copy of `point`, whose `plus` is a `(point) (point) -> point`, the `plus` of `place` is a `(place) (place) -> place`. So a copy satisfies every [interface](#interfaces) its original does.

A number written out takes the type of a copy, as in `height + 1.0`. A value typed as the original does not: converting between a copy and its original, or between two copies of one original, uses `$cast`, and costs nothing at runtime. A copy of a record prints with its own name, as `place { x = 1.0, y = 2.0 }`, and a copy of a number prints as the number does.

Redefining something a copy inherited requires `override`, which stands in for `const`. What it defines has the same type as what it replaces, with the copy in place of the original. Using `override` when nothing is inherited is an error, and `private override` is not allowed.

```ruka
const place = point

override length (self: place) = (): f64 {
    self.x.abs() + self.y.abs()
}
```

### Files as types

By convention a file defines its main type as `t`, alongside its methods and associated functions. A file is the record of its plain declarations, so from outside the type is `vector.t`, and what is declared on it is reached through it: `vector.t.new`. Declarations with a receiver belong to their type, not to the file.

```ruka
// vector.ruka
const t = record { x: f64, y: f64 }

const new (t) = (x: f64, y: f64): t {
    { x, y }
}

const length (self) = (): f64 {
    (self.x * self.x + self.y * self.y).sqrt()
}
```

```ruka
// main.ruka
private vector = $import("vector.ruka")

const origin: vector.t = { x = 0.0, y = 0.0 }

const main = () {
    let v = vector.t.new(3.0, 4.0)
    $println("{v.length()}")
}
```

## Interfaces

An interface lists methods and associated functions by their names and types, separated by commas. A type *satisfies* an interface when it has each of them; no declaration is needed.

```ruka
const shape = interface {
    area: (self) () -> f64,
    scale: (var self) (f64) -> void,
    new: (f64) -> self
}
```

- **A method** is listed with a [method type](#method-values), whose receiver is always `self`: `(self)`, `(var self)` or `(move self)`.
- **An associated function** is listed with a function type. A constant that a type carries is asked for as one, `zero: () -> self`.
- **`self`** is a type here: the type that satisfies the interface. It may be written wherever a type is, as in `eq: (self) (self) -> bool`, and means something only in an interface.

A type satisfies an interface when each member is there with the same name and the same type, with `self` standing for the type. How a method takes `self` is part of its type, so `(var self)` does not match `(self)`.

An interface may embed others by name, and constraints may combine interfaces with `and`:

```ruka
const drawable = interface {
    shape,
    draw: (self) (&canvas) -> void
}
```

A member listed twice, by the interface or by one it embeds, must have the same type each time.

An interface itself takes no parameters. One that needs a type is given by a [function that builds it](#building-types):

```ruka
const source = (const item: type): type {
    interface {
        next: (var self) () -> ?item
    }
}
```

### Static and dynamic use

An interface used as the type of a `const` type parameter is a **constraint**: the function is compiled separately for each type, with static dispatch.

```ruka
const total_area = (const t: shape, items: [&]t): f64 {
    var total = 0.0

    for (item in items) {
        total = total + item.area()
    }

    total
}

const grown = (const t: shape, size: f64): t {
    var made = t.new(size)

    made.scale(2.0)
    made
}
```

The body is checked once, against the interface, whatever the function is called with. It may use only what the interface lists, methods on a value and associated functions on the type, and what every type allows: printing, a string's braces, `==` and `!=`, assigning and passing. Anything else is an error in the body, a field of the type or [`$type_info`](#reflection) of it among them. A call checks that its type satisfies the interface, and its errors name each member that is missing or does not match.

`$satisfies(t, interface)` is a `bool` known while the program is built, for code that builds or chooses by a type to ask whether it satisfies an interface:

```ruka
const describe = (const t: type, value: t): string {
    const if ($satisfies(t, shape)) {
        "a shape of {value.area()}"
    } else {
        "{value}"
    }
}
```

An interface used as an ordinary type is a **runtime value** carrying a method table, so values of different types can be mixed:

```ruka
const describe_all = (items: [&]shape) {
    for (item in items) {
        $println("{item.area()}")
    }
}

let shapes: []shape = [circle_a, square_b]
```

### Prelude interfaces

The prelude defines the interfaces the language itself uses:

| Interface | Method | Used by |
| --- | --- | --- |
| `printable` | `format: (self) () -> string` | string interpolation, `$print`, `$println` |
| `equatable` | `eq: (self) (self) -> bool` | `==`, `!=` |
| `comparable` | `compare: (self) (self) -> ordering` | `<`, `<=`, `>`, `>=` |
| `castable` | `cast: (self) (const t: type) -> t` | `$cast` |
| `iterable(item)` | `iter: (self) () -> iterator(item)` | `for` |
| `iterator(item)` | `next: (var self) () -> ?item` | `for` |

`ordering` is the prelude variant `less`, `equal`, `greater`.

#### Operator interfaces

| Operators | Methods |
| --- | --- |
| `+ - * / % **` and prefix `-` | `add sub mul div rem pow neg` |
| `+% -% *%` | `wrapping_add wrapping_sub wrapping_mul` |
| `& \| ^ << >>` and integer `not` | `bit_and bit_or bit_xor shl shr bit_not` |
| `x[i]`, `x[i] = v` | `index set_index` |

Each operator method belongs to its own interface, named as an adjective: `addable`, `subtractable`, `indexable`, and so on.

### Derived methods

When a type's file does not define `eq` or `format`, the compiler derives them from the type's data:

- Derived `eq` compares field by field; arrays compare element-wise and shared references compare by identity. A type with function fields gets no derived `eq`, and using `==` on it is an error asking you to write one.
- Derived `format` prints the runtime data, such as `point { x = 1.0, y = 2.0 }`, `#circle(2.0)`, or `[1, 2, 3]`. Function fields print as `<fn>`, and private fields print as `..` outside the type's file.

`compare` is never derived. Type copies keep their original's derived methods.

### Iteration

`for (x in c)` calls `c.iter()` once (unless `c` is already an iterator), then `next()` until it returns `#none`. Collections are not changed by being iterated.

## Errors

Ruka has no exceptions. A function that can fail returns `!T`, which holds either `#ok(value)` or `#err(error)`. The error type can be any type; for `!T` it is inferred from the body, and every error the body produces must have the same type. A body that produces none cannot fail, and its error type is `never`. `T!E` states it explicitly.

```ruka
const parse_port = (text: string): !u16 {
    let n = text.parse_int()?

    if (n < 1 or n > 65535) {
        return #err("port out of range: {n}")
    }

    #ok($cast(n))
}
```

A function returning `!void` that reaches its end returns `#ok`; it does not have to be written. A plain value whose type is one side of the result is wrapped for it; see [Automatic wrapping](#automatic-wrapping).

### Propagation

Postfix `?` unwraps a value or returns early: from a `!T` it returns the `#err`, and from a `?T` it returns `#none` (in a function returning an option). When the caller's error type differs, `?` converts the error through its `cast` method; if there is no conversion it is a compile error suggesting `catch`. A function that writes no result and uses `?` returns a result or an option of what it gives:

```ruka
let text = std.files.open(path)?.read_all()?

// gives a !int, with #ok around the length
const size_of = (path: string) {
    let text = std.files.read(path)?

    text.len()
}
```

### Unused results

A result that is not used is a compile error, so a failure cannot be dropped by accident. A result is used when it is handled with `catch` or `match`, passed on with `?`, unwrapped with `!`, or bound to a name. Binding it to `_` discards it on purpose. A value that holds a result, as an array of them does, is not dropped either; what a view or a reference leads to does not count.

```ruka
// error: this result is not used
std.files.remove(path)

let _ = std.files.remove(path)
```

### Fallbacks

`opt or fallback` gives a fallback for an option; the right side is evaluated only on `#none`. `res catch fallback` handles a result: the fallback is a single expression or a block, evaluated only on `#err`. `catch (e)` binds the error for the fallback.

```ruka
let port = config.find("port") or 8080
let retries = parse_int(text) catch 3

let n = parse_port(text) catch (e) {
    $println("bad port: {e}")
    8080
}
```

`catch (name)` followed by a fallback is always a binding. A fallback that itself begins with a parenthesized name needs another pair of parentheses: `res catch ((limit) + 1)`.

`return`, `break`, `continue`, and `$panic(…)` are expressions of type `never`, which fits any type, so they can be used as fallbacks:

```ruka
let line = lines.next() or return
let value = parse(s) catch continue
```

For the same reason a function that gives `never` goes where a function with the same parameters that gives any type is wanted: whoever calls it waits for a value that never comes, so is never given a wrong one. The reverse does not hold, and no other result type is exchanged for another.

```ruka
const run = (work: () -> void) {
    work()
}

// the function given is a () -> never
run(() {
    $panic("stop")
})
```

### Unwrapping

Postfix `!` unwraps an option or result and panics on `#none` or `#err`: `opt!`, `res!`.

### Panics

A panic (overflow, out-of-bounds index, failed `!`, division by zero, running out of stack, `$panic("…")`) prints its message and a stack trace and exits the program with code 1. Panics cannot be caught and do not run `defer`s. Expected failures should be results; panics are for bugs.

## Asynchronous code

Any call can run as a task. `async f(x)` starts the call and gives a task, of the type `async T`, where `T` is the function's return type, and the caller carries on. Postfix `.await` waits for a task and gives its value. A plain call `f(x)` runs the call and waits for it. Functions are not marked as asynchronous, so every function can be called either way.

```ruka
const fetch_both = (first_url: string, second_url: string): !record { first: page, second: page } {
    let first = async fetch_page(first_url)
    let second = async fetch_page(second_url)

    #ok({ first = first.await?, second = second.await? })
}
```

`async` applies to the call it precedes, so `async f(x)?` is an error: the task is not a result. To use a task's value, await it: `task.await?`. A task may be awaited more than once; once it has finished, `.await` gives its value immediately. The call may be of a function, a method, a closure, or a function written in place, and may have a `var` argument: the task and its caller then share the variable.

A task whose value is a result is not dropped, as a [result](#unused-results) is not: `async save(page)` alone is an error, and `let _ = async save(page)` drops it on purpose.

### Concurrency

Tasks are concurrent on one thread: one task runs at a time, and another can run only while it waits, at an `.await` or inside an operation that waits, as reading from a connection, running another program or `std.time.sleep` do. A task does not start at its `async`: it starts when the task that started it next waits. Shared references and the variables closures share therefore have no data races. A program's `main` runs as its first task. Running work on several threads in parallel is a separate feature, not yet designed.

Reading and writing a file on a disk, and finding the address of a host by its name, do not let other tasks run yet: the program waits until they are done.

### Lifetime and cancellation

Tasks are structured: a task cannot outlive the function that started it. It cannot be returned from that function, stored somewhere that outlives it, or captured by a closure that does. A task started in a loop runs on after its turn of the loop. A task that is still unfinished when its function returns is cancelled, and the function waits until it has ended.

```ruka
const warm_cache = (urls: [&]string) {
    let first = async fetch_page(urls[0])
    let second = async fetch_page(urls[1])

    cache.put(first.await!)

    // second is cancelled here if it is still running
}
```

`task.cancel()` cancels a task before then, and waits until it has ended. Cancelling a task that has finished, or was cancelled already, does nothing.

A cancelled task stops at the wait it is stopped in and leaves each function it is in, running their `defer`s; a task that has not started yet never runs. Its `errdefer`s do not run, as it gives back no error. The wait never returns, and the task cannot catch the cancellation. Unlike a [panic](#panics), cancellation runs cleanup, and it ends only the cancelled task, whatever that task's return type.

A function ends its tasks as if each were a `defer` written at its `async`: the latest first, in turn with the function's own `defer`s. What a task uses is therefore closed after the task has ended, when its `defer` is written first:

```ruka
const serve_one = (listener: std.network.listener): !void {
    let connection = listener.accept() catch (why) { return #err("no connection: {why}") }

    defer connection.close()

    let answering = async answer(connection)

    wait_for_shutdown()

    // answering is cancelled here, and then the connection is closed
}
```

A cancelled task has no value. Awaiting one is a panic. `task.outcome()` waits as `.await` does and gives `?T`: `#some` of the task's value, or `#none` when it was cancelled.

```ruka
let loading = async load(path)

if (is_too_late()) loading.cancel()

match (loading.outcome()) {
    #some(loaded) => show(loaded),
    #none => show_nothing()
}
```

### Awaiting several tasks

Three prelude functions wait on more than one task. Each waits and returns its result directly, so it can be used in a condition or matched on; `async $all(…)` gives a task when one is wanted.

| Function | Argument | Result |
| --- | --- | --- |
| `$all(tasks)` | an array of `async T` | an array of `T`, in the same order |
| `$all(tasks)` | a record of tasks | a record with the same field names, each holding its task's result |
| `$first(tasks)` | an array of `async T` | `T`, the result of the first task to finish |
| `$first(tasks)` | a record of tasks | a variant with one tag per field, carrying that task's result |
| `$timeout(task, milliseconds)` | an `async T` | `?T`: `#some(result)` if the task finished in time, `#none` otherwise |

The record forms take tasks of different types. The record may use the shorthand for fields: `$all({ user, posts })` gives a record with the fields `user` and `posts`.

```ruka
const fetch_all = (urls: [&]string): []page!string {
    let requests = [async fetch_page(url) for (url in urls)]
    var pages: []page = []

    for (fetched in $all(requests)) {
        pages.push(fetched?)
    }

    #ok(pages)
}

const load_profile = (id: int): !profile {
    let user_request = async fetch_user(id)
    let posts_request = async fetch_posts(id)

    let loaded = $all({ user = user_request, posts = posts_request })

    #ok({ user = loaded.user?, posts = loaded.posts? })
}
```

`$first` with an array fits a pattern condition; with a record it gives a variant for `match`.

```ruka
const fetch_mirrored = (url: string, mirror_url: string): !page {
    let primary = async fetch_page(url)
    let mirror = async fetch_page(mirror_url)

    if (#ok(page) = $first([primary, mirror])) {
        return #ok(page)
    }

    #err("the fastest server failed")
}

const next_event = (socket: std.network.connection, keyboard: std.terminal.terminal) {
    let incoming = async socket.read()
    let typed = async keyboard.read_key()

    match ($first({ message = incoming, key = typed })) {
        #message(bytes) => handle_message(bytes),
        #key(pressed) => handle_key(pressed)
    }
}

const fetch_with_timeout = (url: string): !page {
    let request = async fetch_page(url)

    $timeout(request, 5000) or #err("timed out after five seconds")
}
```

These functions do not cancel the tasks they are given. A task that was not first, or that outlasted its timeout, keeps running until it is cancelled or the function that started it returns: in `fetch_mirrored`, the slower request is cancelled when the function returns.

A task that was cancelled is none of these functions' to give a value for. `$first` passes over it, and is a panic when every task was cancelled or it is given none; `$first` of an array written with no items is a compile error. `$all` is a panic for a cancelled task, as `.await` is. `$timeout` gives `#none` for one, since it was not done in time, and with 0 milliseconds lets the tasks that are ready run and then looks.

What these functions give is not dropped when it holds a [result](#unused-results), as the array of results that `$all` gives of tasks that can fail.

## Type inference

A type is looked for in this order, and the first that decides it is the type:

1. **The result location:** the type expected where the value ends up, which an annotation, a parameter's type, a field's, or a written return type gives.
2. **Use,** anywhere in the same function: passing it where a type is known, an operation with a value whose type is known, or returning it as a written return type. The use may come after the value.
3. **Scope:** the one type the file names that fits everything done with it.
4. **The default,** for a number written out: `int`, or `float` with a fraction.

When more than one type fits, it is an error that names those that do and asks for an annotation. When none fits, it is an error that says what is missing. Callers never decide the type of a parameter.

```ruka
const make = (): point {
    // typed by the return type
    { x = 0.0, y = 0.0 }
}

const collect = () {
    // a []int, by the push after it
    var found = []

    found.push(1)
    found
}

// typed by the annotation
let ys: []i32 = []
```

**The types a file names** are the records and variants it declares, those declared in the function around the code, those it takes out of an import by name, as `const { point } = $import("geometry.ruka")`, and those it gives a name to, as `const point = geometry.point`. A type reached only as `geometry.point` is not looked at, so an edit of another file does not make this one ambiguous. The prelude's types are in scope everywhere, for the methods used on a parameter.

### Record literals

A record literal whose type neither the result location nor its use gives is of the one record whose fields are exactly those it names, where each value fits its field's type.

```ruka
const point = record { x: f64, y: f64 }

// a point
let here = { x = 2, y = 3 }

// error: no record this file names fits the fields x and z
let there = { x = 2, z = 3 }
```

- **The values count.** `2` fits an `int`, a `u8` and an `f64`; `2.5` fits no `int`.
- **Every field is written.** A record with a default that is left out does not fit. A default may still be left out where the type is known.
- **A record with a private field is never found,** in its own file either. It is made by its associated functions.
- **A copy counts as any record does,** so a literal that fits a record and a copy of it is ambiguous.
- **Of several that fit,** the one that has the fields and methods the value is used for is taken. When that leaves more than one, it is an error.
- **No inline record is made** when none fits. Only a literal given to an inferred `const` parameter is one, as [below](#record-literals-in-generic-arguments).

Literals in an array are found as one alone is, so `[{ x = 1, y = 2 }, { x = 3, y = 4 }]` is a `[]point`. A literal inside another is found after it, since the record the outer one is says what its parts are.

### Tags

A tag without its type is of the one variant that has a tag of that name and takes what it is given.

```ruka
const shape = variant { circle: f64, empty }

// a shape
let drawn = #circle(2.0)
```

When one variant alone has the tag, what it is given is checked against that one, so `#circle("wide")` is an error that says an `f64` is expected.

### Parameter inference

A parameter without an annotation is typed from the function's body alone, so a function's types never depend on who calls it. Beside the order above, how it is used says what it is:

- **Fields and methods:** the one type that has every field and method used on it. Unlike a literal's, the type may have others. In a type's own file its private fields count, and elsewhere only its public ones.
- **Tags:** the one variant that has every tag a `match` or a comparison names. One matched with `#some` and `#none` is an option; one matched with `#ok` or `#err` needs another use to say which result.
- **Looping and indexing:** an array. It is a view, `[&]T`, when the function only reads it, so every kind of array can be given to it with no copy, and a `[]T` when it is a `var` or a `move` parameter. How its items are used says what `T` is.
- **Numbers:** a number written out beside it gives it that number's default, so `x + 2` makes `x` an `int` and `x * 1.5` a `float`, unless another use says which.
- **Indexes:** one used as an index, or as an end of a slice or a range, is an `int`, unless another use says which.
- **Text:** one compared with text, or added to it, is a `strand`, or a `string` when it is `var` or `move`, or when another use wants a `string`.
- **Several functions it is given to:** the narrowest type among theirs, as a `string` for one that takes a `strand` and one that takes a `string`.

```ruka
const point = record { x: f64, y: f64 }

// p: point, the one type here with an x
const across = (p) {
    p.x
}

// n: int
const double = (n) {
    n * 2
}

// numbers: [&]int
const sum = (numbers) {
    var total = 0

    for (number in numbers) {
        total = total + number
    }

    total
}

// error: the type of w cannot be told from how it is used
const area = (w, h) {
    w * h
}
```

What leaves the type open is an error that asks for an annotation: `a + b` with neither known, `xs.len()` alone, which strings and arrays both have, or a value that is only printed. Two functions that call each other decide one another's parameters, whichever is written first.

Generics are never inferred: a function is generic only through explicit `const` parameters. The type of a `const` parameter is always written, and so is that of a parameter whose type comes from one, as in `(const t: type, x: t)`. A function over `const t: type`, or over a `const` parameter that is a value, writes the type of every parameter; one over an interface, whose body is checked once, only of those that use `t`.

An error does not stop the analysis. Everything that does not depend on the type that is missing is still checked.

### Inferred compile-time arguments

A `const` argument may be left out when another argument determines it, as `value: from` determines `from`. The first parameter may also be left out, and is then determined by the result location; no other parameter is, as only the last parameter takes a trailing function. The arguments that are written fill the parameters from the left: of those another argument determines, the last are left out first, and the first parameter after them. Passing an argument explicitly forces it.

```ruka
const convert = (const to: type, const from: type, value: from): to { ... }

// both left out: to from the result location, from from big
let small: u8 = convert(big)

// to is written, and from is left out
let wide = convert(i64, small)
```

```ruka
const max = (const t: comparable, a: t, b: t): t {
    if (a > b) a else b
}

const empty = (const t: type): []t {
    []
}

// t = int
max(4, 9)

// t = f64
max(f64, 4, 9)

// t = i32
let xs: []i32 = empty()
```

### Record literals in generic arguments

A record literal normally takes its type from the result location. When the result location is a type that a `const` parameter is still inferring, the literal gets an inline record type built from its own fields, whatever records the file names: `{ dave = 35, george = 27 }` becomes `record { dave: int, george: int }`. Only the type is fixed at compile time; the field values may be runtime values.

This is how a function accepts records of any shape. It inspects the inferred type with `$type_info` and reads each field by its name, as `values.[field.name]`, and anything it cannot handle is a compile error:

```ruka
const from (map) = (const t: type, values: t): map {
    var result = map.empty()

    const if (#record_info(info) = $type_info(t)) {
        const for (field in info.fields) {
            result.set(field.name, values.[field.name])
        }
    } else {
        $error("map.from expects a record, got {t}")
    }

    result
}

// t inferred
let scores = std.map(string, int).from({ dave = 35, george = 27 })
```

An array of record literals given there is an array of the inline record the first one makes, and every other item must have the same fields: `[{ key = "a", value = 1 }]` becomes `[]record { key: string, value: int }`.

Only the literal that is given is an inline record. One inside it is found as any other is, as `at` in `keep({ at = { x = 1, y = 2 } })`.

### Analysis

Every declaration is analysed, whether or not anything refers to it: its types are inferred and its errors reported. Code does not need a caller to be checked. A private declaration that nothing refers to is checked like any other and also produces an "unused" warning.

An implementation may skip unreferenced declarations when it only builds a binary. Tooling such as the language server analyses everything.

## Compile-time evaluation

Ruka has a compile-time interpreter. `const` declarations, `const` parameters, and code they call run at compile time. Types, functions, and imported files are compile-time values.

A type is written where a value goes as it is written anywhere else: `$size_of(?u8)`, `const failing = int!string`, `const action = (int) -> bool`. A `!` with a type in front of it makes a result type, and one with a value in front of it unwraps; `async` makes a task's type in front of a type, and starts a task in front of a call that gives a value.

### Compile-time code

A `const` initialiser runs at compile time, including the loops and function calls it reaches. Code that runs at compile time uses `let`, `var`, `if`, and `for` normally. A block is not an expression, so an initialiser that needs several statements calls a function.

This holds for every `const`, one declared in a function as much as one at the top of a file. A `const` in a function is worked out once, while the program is built, from what is known then: other constants, `const` parameters, and what the functions it calls give. One whose value depends on what the function is given as it runs is a compile error, which says to declare it with `let`.

```ruka
const largest_square_below = (const count: int): int {
    const table = squares_below(count)

    table[count - 1]
}

const doubled = (given: int): int {
    const twice = given * 2    // error: twice is a const, and its value is not known when the program is built

    twice
}
```

A function written as a `const` in a function is known as it is written, and may use the names around it.

```ruka
const build_squares = () {
    var table = []

    for (i in 0..16) {
        table.push(i * i)
    }

    table
}

const squares = build_squares()
```

Compile-time code may run any Ruka code, and may read files, list directories and read variables of the environment, within the package, with the functions of `std` a running program uses: `std.files.read`, `std.files.read_bytes`, `std.files.list` and `std.process.variable`. A path given to `std` is from the folder the tool is run in, as a running program's is from its own; `$location().file` is the path of the file it is written in, from that folder, for code that reads beside its own file. A path that leads outside the package is a compile error; a program that is not in a package may read below the folder of its start file. The variable `RUKA_TARGET` is always set, to what the program is built for, as `aarch64-macos`. The compiler records every path read and rebuilds when they change. Compile-time code may not write files, use the network, read clocks, or generate random numbers, and it has no output, so printing is an error; [`$error`](#compile-errors) reports a message. A step limit stops runaway evaluation, with an error that names the call that ran out and the calls that led to it. A package sets a limit of its own with `step_limit` in its [manifest](#packages).

### Generics

A `const` parameter makes a function generic. Each distinct set of compile-time arguments produces a separate compiled function. The body of a function over `const t: type` is checked for each type it is used with; one whose parameter is constrained by an [interface](#static-and-dynamic-use) is checked once.

```ruka
const swap = (const t: type, var a: t, var b: t) {
    let tmp = a
    a = b
    b = tmp
}
```

The type of a `const` parameter is always written: `const t: type`, or an interface, or any other type, as in `const size: uint`.

### Building types

A function that returns `type` builds types. A type builder declares the type and its methods in its own body and returns the type, so all per-argument work happens at compile time.

```ruka
const list = (const t: type): type {
    const list = record {
        items: []t,
        private count: uint = 0
    }

    const empty (list) = (): list {
        { items = [] }
    }

    const push (var self) = (item: t) {
        self.items.push(item)
        self.count = self.count + 1
    }

    list
}

let numbers: list(int) = list(int).empty()
```

Compile-time calls are cached by their arguments, so `list(int)` is the same type everywhere. Type builders must be deterministic. A call returning a type may be used directly as an annotation, and a type the type it gives declares is read after it: `list(int).node`. A function that gives a type takes only `const` parameters, or none, since it runs while the program is built.

A function declared in a type builder may have `const` parameters of its own, and is generic as any function is, seeing the names of the builder's body: `std.map(K, V).from` takes the type of what it is given.

### `const if` and `const for`

Inside runtime code, `const if` evaluates its condition at compile time and compiles only the taken branch, and `const for` runs at compile time and copies its body once per item, so each iteration may work with a different type. A plain `if` or `for` is always runtime and type-checks every branch on every target.

`const` covers the whole of an `if` chain: in `const if (a) … else if (b) …`, every condition is worked out at compile time, so a test that runs while the program runs goes inside a branch. The branches and the body are runtime code, put in once for the branch taken or once for each item. A label comes before `const`, as in `outer: const for`.

```ruka
const to_text = (const t: type, value: t): string {
    var out = ""

    const if (#record_info(info) = $type_info(t)) {
        const for (field in info.fields) {
            out = out + "{field.name} = {value.[field.name]} "
        }
    } else {
        out = "{value}"
    }

    out
}
```

### Reflection

`$type_of(e)` gives the type of an expression, without running it. `$type_info(t)` gives a variant of the prelude describing a type, and `$type_from(info)` builds a type from one. There is no runtime reflection: these run while the program is built (see [Compile-time values in runtime code](#compile-time-values-in-runtime-code)).

Every type is a record or a variant, the prelude's types too, so a description of a type that values have is one of two cases. An interface is described by a third:

```ruka
const type_info = variant {
    record_info: record {
        name: ?string,
        fields: []field_info,
        declarations: []declaration_info,
        size: uint = 0,
        alignment: uint = 0
    },
    variant_info: record {
        name: ?string,
        backing: ?type,
        tags: []tag_info,
        declarations: []declaration_info,
        size: uint = 0,
        alignment: uint = 0
    },
    interface_info: record {
        name: ?string,
        declarations: []declaration_info
    }
}

const field_info = record { name: string, value: type, is_private: bool, has_default: bool }
const tag_info = record { name: string, holds: ?type, number: ?i64 }
const declaration_info = record { name: string, value: type }
```

- **`name`** is the type's name, and `#none` for an inline record or variant.
- **Fields and tags are in the order written,** not the order they are stored in.
- **`declarations`** lists a type's methods, associated functions and associated values, by name and type. A method's type is its [method type](#method-values), which says how it takes `self`. A value is read by its name, as `t.[one.name]`, so a description never holds a value of any type. An interface's are its members, those of the interfaces it embeds among them, in the order written.
- **A private field or declaration is listed** only when `$type_info` is called in the type's own file, so generic code never lists a field it could not read.
- **`has_default`** says whether a field has a default; its value cannot be read.
- **`size` and `alignment`** are those of the type, in bytes, as the compiler laid it out. `$size_of(t)` and `$align_of(t)` read them.

A prelude type's parameters and properties are associated values that the prelude declares on it, read from the type as any associated value is: `i32.bits`, `t.item`.

| Type | Is a | What can be seen of it |
| --- | --- | --- |
| `?T` | variant | the tags `some: T` and `none` |
| `T!E` | variant | the tags `ok: T` and `err: E` |
| `bool` | variant | the tags `false` and `true`, backed by `u1` |
| `never` | variant | no tags |
| `void`, `rune`, `string`, `type` | record | no fields |
| integers | record | no fields; `bits`, `is_signed`, `min` and `max` |
| floats | record | no fields; `bits` |
| `[]T`, `[&]T` | record | no fields; `item` |
| `[N]T` | record | no fields; `item` and `length` |
| `&T` | record | no fields; `value`, the type it holds |
| function types | record | no fields; `result` |

What a prelude type holds inside, such as an array's pointer and length, is private to the prelude.

`$type_from` builds only records, variants and interfaces, each a type of its own named as `name` says; building from the same description twice gives the same type. A description of a record or a variant with declarations, or with a field that has a default, is a compile error, since `$type_from` has no values for them. A type is laid out once it is built, so a description leaves `size` and `alignment` out, and what one says of them is not read. Every other type is written as it is: `[]t`, `?t`, `&t`.

A field is named by a string known at compile time with `value.[name]`, which is `value.x` when `name` holds `"x"`. It is a field access in every way: it is assigned to when `value` is a `var`, it calls a method, and on a type it reads an associated value, so `t.["bits"]` is `t.bits`. A name the type does not have is the compile error it is when written out, and a name that is not known at compile time is one too.

A tag is named the same way with `#[name]`, which is `#line` when `name` holds `"line"`, wherever a tag is written: in a pattern, as `#[name](held)`, and where a value is made. So generic code walks a record's fields and a variant's tags:

```ruka
const tag_of = (const t: type, value: t): string {
    const if (#variant_info(info) = $type_info(t)) {
        const for (tag in info.tags) {
            const if (#some(inner) = tag.holds) {
                if (#[tag.name](held) = value) return tag.name
            } else {
                if (#[tag.name] = value) return tag.name
            }
        }
    }

    "none of them"
}
```

`$target()` gives the target the program is built for, `record { os: os, arch: arch }`, with `os = variant { macos, linux }` and `arch = variant { aarch64, x86_64 }`, so that `const if ($target().os == #linux)` reads as it should. `$location()` gives `record { file: string, line: u32 }` of where it is written.

`$caller()` gives the same for the place the function it is written in was called from, so that a function which checks or reports something can say where it was asked to:

```ruka
const expect = (condition: bool) {
    let place = $caller()

    if (not condition) $panic("expected this to hold, at {place.file}:{place.line}")
}

const main = () {
    // a panic here names this line
    expect(1 > 2)
}
```

- It gives the place of the call that was written, and is not passed on: a function called inside `expect` that uses `$caller()` itself is given its place in `expect`.
- A call of a function value cannot say where it is, so there `$caller()` gives the place the function became a value. In a function written inside another, which is only ever a value, it gives the place that function is written.
- Outside a function, in a `test`, and in `main`, which nothing calls, it is an error.

### Compile errors

`$error("message")` reports a compile error, at the call, with the calls that led to it. It reports when it is kept or reached: in a branch a `const if` takes or the body of a `const for`, when the program is checked, and elsewhere when compile-time code reaches it. A function that may reach `$error` in its other code runs only while the program is built, as one that takes a type does, and the running program calling it is an error. Prelude functions such as `$cast` report their own checks the same way.

```ruka
const half = (const t: type, value: t): t {
    const if (t == f32 or t == f64) {
        value / 2.0
    } else {
        $error("half takes a float, not a {t}")
    }
}
```

## Files, imports, and packages

A file is a record of its public declarations. `$import("path")` returns that record, relative to the importing file. A [file-scope variable](#file-scope-variables) is a field of it that can be read and not assigned to, and a destructured one is not allowed, since the name would be a copy that no longer follows the variable. Destructuring brings names into scope.

```ruka
private math = $import("math.ruka")
private { clamp, lerp } = $import("math.ruka")
```

An import is a declaration like any other, so one written with `const` is public: other files reach what it holds through this file. That is how a file gathers others into one, and an import that is only for the file itself is written `private`.

```ruka
// shapes.ruka
const circle = $import("circle.ruka")
private math = $import("math.ruka")

const quarter_turn = math.pi / 2.0

// main.ruka
private shapes = $import("shapes.ruka")

const main = () {
    $println(shapes.circle.area(2.0))
}
```

A folder is imported by its name when it holds a file named `root.ruka`, which is the file the import gives: `$import("shapes")` is `$import("shapes/root.ruka")`. A folder's `root.ruka` holds what the files outside the folder need, and passes on what the other files of the folder declare for them.

```ruka
// shapes/root.ruka
private circle = $import("circle.ruka")

const circle_area = circle.area

// main.ruka
private shapes = $import("shapes")
```

Where a [package](#packages) the file may import has the same name as such a folder, the import is a compile error, which says to give one of the two another name or to write `shapes/root.ruka`.

Files may import each other in cycles; only a definition that depends on itself is an error.

A file is read when the compiler checks the import that names it. Every declaration of a file of the program is checked, used or not. Of the standard library, only what the program uses is checked and built into it.

### Packages

A package is a directory with a manifest, `package.ruka`, at its top, and its code in a `src` folder beside it. The manifest is a Ruka file of `const` declarations, each a literal: it holds no calls, no imports and no arithmetic, so it is read without being run.

```ruka
const package = {
    name = "shapes",
    version = "0.1.0",
    ruka = #min("0.6.0")
}

const build = {
    program = "src/main.ruka",
    library = "src/shapes.ruka"
}

const dependencies = [
    #git({ name = "geometry", url = "https://example.com/geometry", version = "1.2.0" }),
    #path({ name = "units", folder = "../units" })
]
```

`package` says what the package is. Its `ruka` is the versions of Ruka that build it: `#min` for that one and any newer, or `#exact` for that one alone. `build` says how it is built: `program` is the file a program starts in, which declares `main`, and `library` is the file other packages see. A package has either or both, and no file name is special. Another package writes `$import("shapes")`, which returns the public declarations of the library file. Files within a package import each other by relative path.

A dependency is a git repository at an exact version, or a folder by its path. Its `name` is the one the package gives itself, and a package imports only what its own manifest lists. The full rules for manifests, versions and the lock file are in the [toolchain document](toolchain.md#packages).

`main` returns `void` or `!void`. An error returned from `main` is printed and the program exits with code 1.

Packages are worked on with the `ruka` tool: `ruka new`, `ruka add`, `ruka remove`, `ruka build`, `ruka run`, `ruka check`, `ruka test`.

## Tests

A test is a description and a block. Tests are built only by `ruka test`. A test sits in the file whose code it checks, and can use that file's private declarations.

A test's block is the body of a function that returns `!void`, with `#ok` supplied at its end: the test passes when it returns `#ok` and fails when it returns an `#err`. The functions of `std.check` return results, so each check is followed by `?` and a test stops at its first failed check.

```ruka
private std = $import("std")

const add = (a: int, b: int) {
    a + b
}

test "add combines two numbers" {
    std.check.equal(add(1, 2), 3)?
    std.check.equal(add(0, 0), 0)?
}
```

## Prelude reference

The prelude's functions and values. Its types are listed in [Prelude types](#prelude-types) and its interfaces in [Prelude interfaces](#prelude-interfaces).

| Function | Purpose |
| --- | --- |
| `$import(path)` | Import a file or package. |
| `$print(value)`, `$println(value)` | Write a value to standard output, without or with a newline. |
| `$all(tasks)` | Wait for every task; gives all the results. |
| `$first(tasks)` | Wait for the first task to finish; gives its result. |
| `$timeout(task, milliseconds)` | Wait for a task for a limited time; gives `?T`. |
| `$cast(T, value)` | Convert a value; `T` may come from the result location. |
| `$ref(value)`, `$ref(T, value)` | A [shared reference](#shared-references) to a new copy of the value. |
| `$fill(value)` | A fixed array with every item equal to `value`; its length comes from the result location. |
| `$type_of(e)` | The type of an expression. |
| `$type_info(t)` | A description of a type, a `type_info`. |
| `$type_from(info)` | Build a type from a description. |
| `$satisfies(t, interface)` | Whether a type satisfies an interface, a `bool` known at compile time. |
| `$error(message)` | Report a compile error. |
| `$panic(message)` | Panic at runtime. |
| `$target()` | The target's operating system and architecture, `record { os: os, arch: arch }`. |
| `$size_of(t)`, `$align_of(t)` | Size and alignment of a type, in bytes, as a `uint`. |
| `$uint(width)`, `$int(width)` | An unsigned or signed integer type with a compile-time width. |
| `$location()` | The current file and line. |
| `$caller()` | The file and line the function it is written in was called from. |

`type_info`, `field_info`, `tag_info` and `declaration_info` are described under [Reflection](#reflection), and `os` and `arch` with `$target()`.

## Prelude and std

The **prelude** is everything the compiler provides, available in every file without importing. It contains the prelude types and their methods (`x.sqrt()`, `n.abs()`, `a.min(b)`, `s.trim()`, …), `?T` with `#some`/`#none`, `!T` with `#ok`/`#err`, `&T`, the ranges, `async T`, `ordering`, the [prelude interfaces](#prelude-interfaces), and the `$` functions and the types they give in the [Prelude reference](#prelude-reference).

The **standard library** is the package `std`. It is imported like any other package and is not in scope until it is:

```ruka
private std = $import("std")
```

It holds everything that is not in the prelude, including `std.console`, `std.math` (constants such as `pi`, random numbers), `std.map`, `std.set`, `std.files`, `std.process`, `std.network`, `std.http`, `std.terminal`, `std.json`, `std.time`, `std.memory`, and `std.check`. Every toolchain ships it, so it needs no entry in a package's dependencies. Examples in this document that use `std` assume this import.

### Files, streams, and the process

The parts of `std` that reach the files, the console and other programs:

| Written | Type | Meaning |
| --- | --- | --- |
| `std.files.read(path)` | `string!std.files.error` | the text of a file, which must be UTF-8 |
| `std.files.read_bytes(path)` | `[]u8!std.files.error` | the bytes of a file |
| `std.files.write(path, text)` | `void!std.files.error` | makes the file hold `text`, replacing what it held |
| `std.files.write_bytes(path, bytes)` | `void!std.files.error` | the same, from a `[&]u8` |
| `std.files.write_program(path, bytes)` | `void!std.files.error` | makes the file hold `bytes`, as a file that may be run as a program |
| `std.files.make_folder(path)` | `void!std.files.error` | makes a folder, and the folders above it that are missing; one that is already there is left |
| `std.files.real_path(path)` | `string!std.files.error` | the full path of a file or folder, with every link followed and every `.` and `..` taken out |
| `std.files.list(path)` | `[]std.files.entry!std.files.error` | what a folder holds, in the order of the names; an `entry` is a `name` and whether it `is_folder`. What its folders hold is not listed |
| `std.files.remove(path)` | `void!std.files.error` | removes a file or a link, or a folder that holds nothing |
| `std.files.remove_folder(path)` | `void!std.files.error` | removes a folder and everything in it. A link is removed, and what it stands for is left. One that is not there is left alone |
| `std.files.link(target, path)` | `void!std.files.error` | makes a link at `path` that stands for what is at `target`; a `target` that is not a full path is found from the link's folder |
| `std.console.out`, `std.console.error` | `std.console.stream` | standard output and standard error |
| `stream.print(value)`, `stream.println(value)` | `void` | prints a value as `$print` and `$println` do |
| `std.console.input` | `std.console.source` | standard input |
| `source.read_line()` | `?string` | the next line, without the `\n` or `\r\n` that ends it; `#none` when there is nothing more to read |
| `source.read_bytes(count)` | `[]u8` | the next `count` bytes; fewer only when there are no more |
| `std.process.arguments()` | `[&]string` | what follows the program's name on the command line |
| `std.process.variable(name)` | `?string` | what a variable of the program's environment holds; `#none` when it is not set |
| `std.process.path()` | `string` | the full path of the file the running program was started from |
| `std.process.exit(code)` | | ends the program now with a `u8` exit code; no `defer` runs |
| `std.process.run(path, arguments)` | `int!std.process.error` | runs the program at `path` with `arguments`, waits for it to end, and gives its exit code. What it prints goes where this program's output goes. `std.process.error` is `std.files.error` |
| `std.process.output(path, arguments)` | `std.process.ending!std.process.error` | runs a program as `run` does, and gives its exit code as `code` and what it printed to standard output as `text` |
| `std.process.start(path, arguments)` | `std.process.running!std.process.error` | starts a program and carries on while it runs. It runs on when the function that started it returns, and when this program ends |
| `running.input.write(text)` | `void!std.process.error` | writes to the program's standard input |
| `running.input.close()` | `void` | ends the program's standard input, which it reads as the end |
| `running.output.read_line()` | `?string` | the next line the program prints to standard output; `#none` when it will print no more |
| `running.output.read()` | `?[]u8` | the bytes it has printed since the last read, once there are any; `#none` when it will print no more |
| `running.exit_code()` | `int!std.process.error` | waits for the program to end, and gives its exit code |
| `running.stop()` | `void` | asks the program to end, and makes it when it still runs 5 seconds later |

Other tasks run while a program that was started is waited for, by `run`, `output`, `exit_code()` or a read of what it prints, and while a line of standard input is. Cancelling a task that is in `run` or `output` stops the program as `stop()` does. What a started program prints to standard error goes where this program's does.

`std.files.error` says why a file operation failed:

```ruka
const error = variant {
    not_found,
    permission_denied,
    is_directory,
    other: string
}
```

`other` holds what the system said. Text that is not UTF-8 is an `other` error from `read`, never a damaged string.

```ruka
const main = (): !void {
    let arguments = std.process.arguments()

    if (arguments.len() != 1) {
        std.console.error.println("usage: count <file>")
        std.process.exit(2)
    }

    let text = std.files.read(arguments[0])?

    $println("{text.len()} bytes")
}
```

A program that ends by reaching the end of `main` exits with code 0. Files that are read or written in pieces, through a handle that is opened and closed, are a later addition.

### Networks

`std.network` connects programs over TCP. Every operation that waits lets other [tasks](#asynchronous-code) run meanwhile, so a server answers each connection in a task of its own.

| Written | Type | Meaning |
| --- | --- | --- |
| `std.network.listen(address, port)` | `listener!std.network.error` | listens for connections to a port of one of this machine's addresses: `"127.0.0.1"` for this machine alone, `"0.0.0.0"` for all its addresses. For port 0 the system picks a free one |
| `listener.port()` | `int` | the port it listens at |
| `listener.accept()` | `connection!std.network.error` | waits for the next connection |
| `listener.close()` | `void` | listens no more; a task that waits in `accept()` is given `#err(#closed)` |
| `std.network.connect(address, port)` | `connection!std.network.error` | connects to a port of a host, given by name or in numbers |
| `connection.read()` | `?[]u8!std.network.error` | the bytes that have come since the last read, once there are any; `#none` when the other end will send no more |
| `connection.write(bytes)` | `void!std.network.error` | sends a `[&]u8`, waiting while the system has no room for more |
| `connection.has_more()` | `bool` | whether a read would give something at once: bytes, the end, or an error |
| `connection.end_writing()` | `void` | sends no more, which the other end reads as the end; it can still be read from |
| `connection.close()` | `void` | closes it; a task that waits to read or write is given `#err(#closed)` |
| `connection.silent_milliseconds` | `int` | how long a read through this copy waits before it gives `#err(#timed_out)`; 0, as it is at first, waits without end |

```ruka
const error = variant {
    refused,
    in_use,
    not_found,
    permission_denied,
    timed_out,
    closed,
    other: string
}
```

Text is sent as its bytes, `text.bytes()`, and what is read is made text with `bytes.to_text()`. There is no TLS.

```ruka
const echo = (connection: std.network.connection) {
    defer connection.close()

    while (#some(bytes) = connection.read() catch #none) {
        connection.write(bytes) catch return
    }
}

const main = (): !void {
    let listener = std.network.listen("127.0.0.1", 9000) catch (why) { return #err("cannot listen: {why}") }

    while (#ok(connection) = listener.accept()) {
        let _ = async echo(connection)
    }
}
```

### HTTP

`std.http` is a client and a server of HTTP/1.1 over `std.network`. An address begins with `http://`; `https` is an error, as there is no TLS.

| Written | Type | Meaning |
| --- | --- | --- |
| `std.http.get(url)` | `response!std.http.error` | asks for an address |
| `std.http.post(url, body)` | `response!std.http.error` | sends a `[&]u8` to an address |
| `std.http.send(request)` | `response!std.http.error` | sends a request of any method |
| `std.http.close_idle()` | `void` | closes the connections the client keeps for the requests that follow |
| `std.http.serve(address, port, limits, handler)` | `void!std.http.error` | listens, and answers each request with what `handler` gives for it, until its task is cancelled |
| `std.http.serve_on(listener, limits, handler)` | `void!std.http.error` | the same, for a listener the program made, until that is closed |
| `std.http.respond(status, body)` | `response` | a response with a status and a body |
| `request.path()` | `strand` | the address without what follows a `?` |
| `response.text()` | `?string` | the body as text; `#none` when it is not UTF-8 |
| `headers.get(name)` | `?string` | the value of a header, whatever the case of its name |
| `headers.set(name, value)`, `headers.add(name, value)` | `void` | gives a header one value, or one more |
| `headers.all()` | `[&]std.http.header` | every header, each a `name` and a `value` |

```ruka
const request = record {
    method: string = "GET",
    url: string,
    headers: headers = headers {},
    body: []u8 = []
}

const response = record {
    status: int,
    headers: headers = headers {},
    body: []u8 = []
}

const limits = record {
    most_body: int = 1048576,
    most_head: int = 65536,
    silent_milliseconds: int = 60000
}

const error = variant {
    invalid_url,
    no_tls,
    too_many_redirects,
    invalid_response,
    network: std.network.error
}
```

A handler is a `(request) -> response`, and each connection is answered in a task of its own, so a handler that waits holds up no other. The limits are what a server takes from a client before it refuses it: a body longer than `most_body` bytes is answered 413, a first line and headers longer than `most_head` together 431, and a connection that sends nothing for `silent_milliseconds` while it is waited for is closed. `{}` is all three as written, and 0 is no limit.

```ruka
const answer = (asked: std.http.request): std.http.response {
    match (asked.path()) {
        "/" => std.http.respond(200, "hello".bytes()),
        else => std.http.respond(404, "nothing here".bytes())
    }
}

const main = (): !void {
    std.http.serve("127.0.0.1", 8080, {}, answer) catch (why) { return #err("cannot serve: {why}") }
}
```

The client follows a response that points to another address, ten times at most, and keeps a connection for the requests that follow to the same server. It has no limits of its own: a request is given up on by waiting for it with `$timeout` and cancelling it.

```ruka
const fetch = (url: string): !std.http.response {
    let asking = async std.http.get(url)
    let answered = $timeout(asking, 5000)

    asking.cancel()

    match (answered) {
        #some(#ok(found)) => #ok(found),
        #some(#err(why)) => #err("the request failed: {why}"),
        #none => #err("no answer in five seconds")
    }
}
```

### The terminal

`std.terminal` is for programs that take each key as it is typed and draw on the whole screen. While a terminal is open nothing typed is shown, and no key is the system's own: Ctrl+C is a key as any other. It is put back as it was when it is closed and when the program ends, by returning, by `std.process.exit`, by a panic, or by a signal that asks it to end.

| Written | Type | Meaning |
| --- | --- | --- |
| `std.terminal.open()` | `terminal!std.terminal.error` | opens the terminal the program runs in; an error when its input is not one. One is open at a time |
| `terminal.read_key()` | `?std.terminal.key` | waits for the next key, while other tasks run; `#none` once the terminal is closed or gone |
| `terminal.size()` | `std.terminal.size` | its `columns` and `rows` |
| `terminal.clear()` | `void` | empties the screen, and puts the cursor at its top left |
| `terminal.move_to(column, row)` | `void` | puts the cursor at a column and a row, each counted from 0 at the top left |
| `terminal.hide_cursor()`, `terminal.show_cursor()` | `void` | hides the cursor, and shows it again |
| `terminal.enter_screen()`, `terminal.leave_screen()` | `void` | goes to another, empty screen, and back to what was there before |
| `terminal.close()` | `void` | puts the terminal back as it was, with the cursor shown and the first screen |

```ruka
const key = variant {
    character: rune,
    enter,
    tab,
    backspace,
    escape,
    up,
    down,
    left,
    right,
    home,
    end,
    page_up,
    page_down,
    insert,
    delete,
    function: int,
    control: rune,
    alt: rune,
    resized
}

const error = variant {
    not_a_terminal,
    already_open,
    other: string
}
```

`#character` holds what a key types, in any script. `#function(5)` is F5, `#control('c')` a key held with Ctrl, its letter in lower case, and `#alt('x')` one held with Alt. `#resized` says that the terminal has another size than it had. What is printed with `$print` goes to the terminal as before.

```ruka
const main = (): !void {
    let opened = std.terminal.open() catch (why) { return #err("no terminal: {why}") }

    defer opened.close()

    opened.enter_screen()
    opened.clear()
    $println("press a key, or q to leave")

    while (#some(pressed) = opened.read_key()) {
        match (pressed) {
            #character('q') or #control('c') => break,
            #resized => $println("now {opened.size().columns} columns"),
            else => $println(pressed)
        }
    }
}
```

### Time and memory

`std.time` reads a clock that only goes forward, for measuring how long something takes. A clock of the date and time is a later addition.

| Written | Type | Meaning |
| --- | --- | --- |
| `std.time.now()` | `std.time.instant` | the clock's reading now; only the span between two readings means anything |
| `later.since(earlier)` | `std.time.duration` | how long it is from `earlier` to `later` |
| `started.elapsed()` | `std.time.duration` | how long it is from `started` to now |
| `taken.nanoseconds()`, `microseconds()`, `milliseconds()`, `seconds()` | `int` | the duration in whole units, any part of one left out |
| `std.time.sleep(milliseconds)` | `void` | waits that long while other [tasks](#asynchronous-code) run; with 0, only lets those that are ready run |

`std.memory` shows the garbage collector's work, for programs and tests:

| Written | Type | Meaning |
| --- | --- | --- |
| `std.memory.collect()` | `void` | frees every block the program can no longer reach |
| `std.memory.in_use()` | `int` | how many bytes the program's blocks take, counting those it can no longer reach that no collection has freed yet |

```ruka
let started = std.time.now()

work()

$println("took {started.elapsed().milliseconds()} ms")
```

### JSON

`std.json` turns JSON text into a value and a value into JSON text:

| Written | Type | Meaning |
| --- | --- | --- |
| `std.json.decode(text)` | `std.json.value!std.json.error` | the value a JSON text says; an `error` is a `message` and the `place`, the byte of the text it is at |
| `std.json.encode(found)` | `string` | a value as JSON text, with no blanks in it |
| `found.get(name)` | `?std.json.value` | the member of an object with that name; `#none` when there is none, or the value is not an object |

```ruka
const value = variant {
    null,
    boolean: bool,
    number: float,
    text: string,
    list: []value,
    object: []member
}

const member = record {
    name: string,
    value: value
}
```

An object keeps its members in the order they are written. A whole number is written with no fraction, and a number JSON cannot say, an infinity or not a number, is written as `null`.

```ruka
const name_of = (text: string): ?string {
    let found = std.json.decode(text) catch (why) {
        return #none
    }

    match (found.get("name")?) {
        #text(name) => #some(name),
        else => #none
    }
}
```

## Extensions

Extensions add language features for a domain. They are part of the compiler, not libraries: an extension can add syntax and prelude items, and nothing of it lives in `std`. A package enables extensions in its manifest, and every file in the package can then use them:

```ruka
const build = {
    program = "src/main.ruka",
    extensions = ["bloom"]
}
```

Two extensions are planned, and each has its own page:

- **[Bloom](./web.md):** a web framework. Components are Ruka functions returning HTML-like markup, with fine-grained reactivity, scoped CSS, file-based routing, and server functions.
- **[Root](./hdl.md):** hardware description. Logic blocks are Ruka functions composed like components, synthesised for FPGAs, and loaded from software, which uses their ports like a record's fields.
