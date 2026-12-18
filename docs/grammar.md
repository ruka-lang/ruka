# Grammar

This page is the formal grammar of Ruka, written in a variant of Extended Backus–Naur Form. It pairs with the [reference](./reference.md): the reference describes semantics in prose, and this page pins down the surface syntax. It is the source of truth for Ruka's syntax.

## Notation

Each production has the form:

```ebnf
rule-name  ::=  production
```

| Form | Meaning |
| --- | --- |
| `A B` | Concatenation: A followed by B. |
| `A \| B` | Alternation: A or B. |
| `A?` | Option: zero or one A. |
| `A*` | Zero or more A. |
| `A+` | One or more A. |
| `( A )` | Grouping. |
| `"terminal"` | A literal character sequence. |
| `[a-z]` | A character class. |
| `<description>` | An informal description of a terminal set. |
| `-- comment` | An explanatory note; not part of the production. |

Lexical rules describe raw text; syntactic rules describe token sequences. Whitespace and comments between tokens are always permitted and are omitted from syntactic rules. Where newlines matter, rules say `newline`.

## Lexical grammar

The scanner reads left to right and always produces the longest possible token (maximal munch). Source files are UTF-8; *char* means any Unicode scalar value.

### Whitespace and comments

Comments are discarded by the syntactic grammar. Block comments nest. Doc comments are kept by tooling and attached to the declaration (or file) they document.

```ebnf
whitespace    ::=  ( " " | "\t" | "\r" | "\n" )+

comment       ::=  line-comment | block-comment | doc-comment | file-doc
line-comment  ::=  "//" <any char except "\n">* "\n"?
block-comment ::=  "/*" block-body* "*/"
block-body    ::=  block-comment
               |   <any chars not containing "/*" or "*/">
                   -- nests; does not begin with "/**" or "/*!"
doc-comment   ::=  "/**" <block-comment body> "*/"
                   -- documents the following declaration
file-doc      ::=  "/*!" <block-comment body> "*/"
                   -- documents the file; only before the first declaration
```

### Identifiers

```ebnf
letter        ::=  [a-zA-Z_]
digit         ::=  [0-9]

identifier    ::=  letter ( letter | digit )*
                   -- must not be a keyword or a reserved name
```

### Keywords and reserved names

Keywords:

`and` `as` `async` `await` `break` `catch` `const` `continue` `defer` `else` `errdefer` `false` `for` `if` `in` `interface` `let` `local` `match` `move` `not` `or` `override` `private` `record` `return` `self` `test` `true` `var` `variant` `while`

Reserved names, which are identifiers that cannot be declared:

`int` `uint` `float` `i8` `i16` `i32` `i64` `i128` `u8` `u16` `u32` `u64` `u128` `f32` `f64` `bool` `rune` `string` `void` `never` `type` `some` `none` `ok` `err`, and every `i` or `u` followed by decimal digits (`u3`, `i17`).

### Prelude names

Functions and values provided by the compiler are written with `$`. Prelude types are ordinary reserved names, or have their own syntax.

```ebnf
prelude-name  ::=  "$" identifier
                   -- no whitespace between "$" and the name
```

### Integer literals

A single `_` may separate any two digits. It may not lead, trail, follow a base prefix, or repeat.

```ebnf
decimal-digit ::=  [0-9]
hex-digit     ::=  [0-9a-fA-F]
octal-digit   ::=  [0-7]
binary-digit  ::=  "0" | "1"

decimal-digits
              ::=  decimal-digit ( "_"? decimal-digit )*

integer-lit   ::=  decimal-digits
               |   "0x" hex-digit ( "_"? hex-digit )*
               |   "0o" octal-digit ( "_"? octal-digit )*
               |   "0b" binary-digit ( "_"? binary-digit )*
                   -- a leading minus is the unary operator, not part of the
                   -- literal
```

### Float literals

```ebnf
exponent      ::=  ( "e" | "E" ) ( "+" | "-" )? decimal-digits

float-lit     ::=  decimal-digits "." decimal-digits exponent?
               |   decimal-digits exponent
```

### Boolean literals

```ebnf
bool-lit      ::=  "true" | "false"
```

### Character literals

```ebnf
unicode-escape
              ::=  "\\u{" hex-digit hex-digit? hex-digit?
                           hex-digit? hex-digit? hex-digit? "}"
                   -- must name a Unicode scalar value

char-escape   ::=  "\\" ( "n" | "t" | "r" | "\\" | "'" | '"' | "0" )
               |   unicode-escape

char-lit      ::=  "'" ( <any char except "'", "\\", "\n"> | char-escape ) "'"
                   -- exactly one Unicode scalar value
```

### String literals

`{` inside a string starts an interpolated expression; `\{` and `\}` are literal braces.

```ebnf
str-escape    ::=  char-escape | "\\{" | "\\}"
str-interp    ::=  "{" expr "}"
str-content   ::=  str-part*
str-part      ::=  <any char except '"', "\\", "{", "}", "\n">
               |   str-escape
               |   str-interp
string-lit    ::=  '"' str-content '"'
```

### Multiline string literals

Each line begins with `|`, which is stripped along with one following space. Interpolation works as in ordinary strings.

```ebnf
ml-line       ::=  "|" str-content "\n"
multiline-lit ::=  '|"' "\n" ml-line* '|"'
```

## Syntactic grammar

### Program

A file is a sequence of compile-time declarations and tests.

```ebnf
program       ::=  file-doc? item*

item          ::=  file-decl | test-decl
```

### File-scope declarations

`private` and `override` stand in for `const`. A file-scope variable is `var`, or `private var`, and one name.

```ebnf
file-decl     ::=  decl-head pattern type-annot? "=" expr
               |   decl-head identifier receiver "=" expr
               |   "private"? "var" identifier type-annot? "=" expr
                   -- the initialiser is compile-time known

decl-head     ::=  "const" | "private" | "override"
                   -- "override" only on methods and associated functions

receiver      ::=  "(" receiver-qual? "self" type-annot? ")"
                   -- method
               |   "(" type ")"
                   -- associated function or constant

receiver-qual ::=  "var" | "move"

test-decl     ::=  "test" string-lit block
```

### Local declarations and statements

```ebnf
block         ::=  "{" stmt* "}"
                   -- statements separated by newlines; the value is the last
                   -- expression.
                   -- A block is not an expression: it appears only as a body or
                   -- branch.

stmt          ::=  local-decl
               |   assignment
               |   defer-stmt
               |   errdefer-stmt
               |   expr

local-decl    ::=  "local"? decl-keyword pattern type-annot? "=" expr
               |   "const" identifier receiver "=" expr
                   -- a method or associated function, declared in a function
                   -- that builds a type
decl-keyword  ::=  "const" | "let" | "var"

assignment    ::=  place "=" expr
                   -- a statement with no value; only ever a statement of a
                   -- block, never a branch or an arm body on its own
place         ::=  identifier
               |   postfix-expr "." identifier
               |   postfix-expr "." "[" expr "]"
               |   postfix-expr "[" expr "]"

defer-stmt    ::=  "defer" branch
errdefer-stmt ::=  "errdefer" binding? branch

binding       ::=  "(" identifier ")"
                   -- names the error in "errdefer" and "catch"

type-annot    ::=  ":" type
```

### Bodies and braces

A function body is always a block. `if`, `while`, `for`, and `catch` take a `branch`. `=>` appears only in match arms.

```ebnf
branch        ::=  block
               |   expr
```

Braces are a block or a record literal, decided by where they appear:

- After a function signature, after the head of `if`, `while`, or `for`, after `else`, and after `catch`, a `{` starts a block.
- After the `=>` of a match arm, braces that contain a top-level comma are a record literal; otherwise they are a block.
- Everywhere else, including at the start of a statement, a `{` starts a record literal.

`{}` is both the empty block and the record literal that gives no field. An array literal is in brackets, so nothing else is in braces.

### Types

Types are compile-time expressions; any compile-time expression yielding a `type` is valid in type position, including calls such as `list(int)` and `$uint(8)`. A type made from another type by the prelude has its own syntax, so a call in a type is always to a function a program or a package declares, or to a prelude function.

```ebnf
type          ::=  type-and

type-and      ::=  type-result ( "and" type-result )*
                   -- interface composition in constraints and interface types

type-result   ::=  type-prefix ( "!" type-prefix )?
                   -- T!E: result with an explicit error type

type-prefix   ::=  "?" type-prefix
                   -- option
               |   "!" type-prefix
                   -- result with an inferred error type
               |   "&" type-prefix
                   -- shared reference
               |   "async" type-prefix
                   -- task
               |   array-type
               |   type-primary

array-type    ::=  "[" "]" type-prefix
                   -- dynamic array
               |   "[" expr "]" type-prefix
                   -- fixed array; expr is compile-time
               |   "[" "&" "]" type-prefix
                   -- view
               |   "[" ".." "]" type-prefix
                   -- range

type-primary  ::=  identifier ( "." identifier )*
                   -- named type, possibly qualified
               |   type-primary "(" arg-list? ")"
                   -- type-building call
               |   prelude-name "(" arg-list? ")"
                   -- prelude type-building call: $uint(8)
               |   type-primary "." identifier
                   -- a type that the type a call gives declares:
                   -- list(int).node; only after a call
               |   function-type
               |   method-type
               |   record-type
               |   variant-type
               |   interface-type
               |   "self"
                   -- the type that satisfies an interface; only in one
               |   "(" type ")"

function-type ::=  "move"? "(" fn-type-params? ")" "->" type
                   -- move: a function that may be called once
fn-type-params
              ::=  fn-type-param ( "," fn-type-param )*
fn-type-param ::=  ( "var" | "move" )? type

method-type   ::=  "(" receiver-qual? type ")" "(" fn-type-params? ")" "->" type
                   -- the receiver's type, then a function type's parameters and
                   -- result: (var circle) (f64) -> void
```

### Type definitions

Members are separated by commas, on one line or several. A trailing comma is allowed.

```ebnf
record-type   ::=  "record" "{" field ( "," field )* ","? "}"
                   -- at least one field
field         ::=  "private"? identifier ":" type ( "=" expr )?

variant-type  ::=  "variant" ( "(" type ")" )? "{" tag ( "," tag )* ","? "}"
tag           ::=  identifier ( ":" type )? ( "=" expr )?
                   -- "= expr" only with a backing type and only on payload-less
                   -- tags

interface-type
              ::=  "interface" "{" iface-member ( "," iface-member )* ","? "}"
iface-member  ::=  identifier ":" type
                   -- a method, by its method type, whose receiver is self:
                   -- area: (self) () -> f64; or an associated function, by its
                   -- function type: new: (f64) -> self
               |   type
                   -- embedded interface
```

### Expressions

Precedence is encoded from lowest (first) to highest (last).

```ebnf
expr          ::=  pipe-expr

pipe-expr     ::=  or-expr ( "|>" or-expr )*
                   -- x |> f(y) is f(x, y)

or-expr       ::=  and-expr ( "or" and-expr | catch-clause )*
                   -- "or" on bool is logical or; on an option, the fallback

catch-clause  ::=  "catch" binding? branch
                   -- "catch (name)" followed by a branch is a binding; a
                   -- fallback that starts with a parenthesized name needs its own
                   -- parentheses

and-expr      ::=  eq-expr ( "and" eq-expr )*

eq-expr       ::=  cmp-expr ( ( "==" | "!=" ) cmp-expr )?

cmp-expr      ::=  range-expr ( ( "<" | "<=" | ">" | ">=" ) range-expr )?

range-expr    ::=  bor-expr? ( ".." | "..=" ) bor-expr?
               |   bor-expr

bor-expr      ::=  bxor-expr ( "|" bxor-expr )*
bxor-expr     ::=  band-expr ( "^" band-expr )*
band-expr     ::=  shift-expr ( "&" shift-expr )*
shift-expr    ::=  add-expr ( ( "<<" | ">>" ) add-expr )*
add-expr      ::=  mul-expr ( ( "+" | "-" | "+%" | "-%" ) mul-expr )*
mul-expr      ::=  pow-expr ( ( "*" | "/" | "%" | "*%" ) pow-expr )*
pow-expr      ::=  unary-expr ( "**" pow-expr )?

unary-expr    ::=  ( "not" | "-" ) unary-expr
               |   ( "?" | "!" | "&" ) type-prefix
                   -- a type as a value: ?point, &point
               |   "async" unary-expr
                   -- before a type, the type of a task; otherwise the operand
                   -- must end in a call, which starts as a task
               |   postfix-expr
```

| Level | Operators | Associativity |
| --- | --- | --- |
| 1 (lowest) | `\|>` | left |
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
| 14 | `not` `-` `async`, and `?` `!` `&` before a type | prefix |
| 15 (highest) | call, field, index, typed literal, `.await`, `?`, `!` | postfix |

A single-expression branch extends as far as an expression can, so `x catch 0 + 1` is `x catch (0 + 1)`, and `if (a) b else c + 1` is `if (a) b else (c + 1)`.

### Postfix expressions

```ebnf
postfix-expr  ::=  primary postfix-op*

postfix-op    ::=  "(" arg-list? ")" trailing-fn?
                   -- call
               |   "." identifier
                   -- field, method, tag, or associated name
               |   "." "[" expr "]"
                   -- the same, by a name known at compile time: the
                   -- expression is a const string
               |   "." "await"
                   -- wait for a task
               |   "[" expr "]"
                   -- index or slice
               |   data-lit
                   -- typed literal: point {…}
               |   "?"
                   -- propagate
               |   "!"
                   -- unwrap or panic
               |   "!" type-prefix
                   -- T!E: a result type, when what is before it is a type

arg-list      ::=  arg ( "," arg )* ","?
arg           ::=  ( "var" | "move" )? expr
                   -- by position; marker for in-out / move params

trailing-fn   ::=  function-expr
                   -- a trailing function with no parameters still writes them:
                   -- f() () { … }
```

An argument is for the parameter at its place, and a trailing function is for the last parameter. There are no named arguments: a function that wants names takes a record.

A `!` is followed by a type or by what goes on after an unwrap, and some of what follows could be either: in `a! & b` and `a!(b)`, `& b` and `(b)` are also types. Both readings are tried. Where only one parses, or one goes further, it is the expression; where both end at the same place, it is a result type when what is before the `!` gives a type, and an unwrap otherwise. What starts a new line is never the error type of the `!` above it.

A postfix operator that opens with a bracket must start on the same line as the expression it follows: the `(` of a call, the `[` of an index, the `{` of a typed literal, and a trailing function. A `(`, `[`, or `{` at the start of a line begins a new statement. The other postfix operators (`.name`, `.await`, `?`, `!`) and binary operators may start a line and continue the expression above. The one exception is `-`: at the start of a line and with no space after it, it is the unary operator and begins a new statement; with a space after it, it is the binary operator.

### Primary expressions

```ebnf
primary       ::=  literal
               |   identifier
               |   bare-tag
               |   "self"
               |   prelude-name
                   -- usually called: $println("hi")
               |   type-prefix-lit
               |   data-lit
               |   function-expr
               |   "move" function-expr
                   -- closure that takes ownership of its captures
               |   if-expr
               |   match-expr
               |   loop-expr
               |   return-expr
               |   break-expr
               |   "continue" identifier?
               |   record-type | variant-type | interface-type
               |   array-type
               |   function-type
               |   method-type
               |   "(" expr ")"

literal       ::=  integer-lit
               |   float-lit
               |   bool-lit
               |   char-lit
               |   string-lit
               |   multiline-lit
```

### Tags

```ebnf
bare-tag      ::=  "#" identifier
                   -- a tag without its type: #empty, and #circle(2.0) as the
                   -- callee of a call. There is no space after the "#"
               |   "#" "[" expr "]"
                   -- a tag by a name known at compile time: the expression
                   -- is a const string. There is no space after the "#"
```

### Data literals

```ebnf
data-lit      ::=  record-lit | array-lit

record-lit    ::=  "{" ( field-item ( "," field-item )* ","? )? "}"
field-item    ::=  identifier "=" expr
               |   identifier
                   -- short for "name = name"

array-lit     ::=  "[" ( expr ( "," expr )* ","? )? "]"
               |   "[" comprehension "]"

comprehension ::=  expr "for" "(" ( pattern "in" )? expr ")" comp-filter?
                   -- builds an array: the first expr once for each item
comp-filter   ::=  "if" "(" expr ")"
                   -- keeps only the items for which the condition holds

type-prefix-lit
              ::=  "[" "]" type-prefix array-lit
                   -- []u8 […]: a dynamic array
               |   "[" expr "]" type-prefix array-lit
                   -- [3]int […]
               |   "[" "_" "]" type-prefix? array-lit
                   -- [_] […], [_]int […]: a fixed array whose length is the
                   -- number of items
```

Brackets with one item, or none, are the start of an array's type when a type follows them on the same line, as in `[3]u8` and `[]string`, and an array literal otherwise. `[&]` and `[_]` always start a type.

A record type prefix is a postfix `record-lit` on a type expression: `point { x = 1.0 }`, `list(int) { … }`. Spaces may separate the prefix from its literal, but both must be on the same line: a `{` or a `[` on a new line starts a new statement. After an expression, a `[` on the same line is an index, so the name of an array type is not a prefix.

### Function expressions

```ebnf
function-expr ::=  "(" param-list? ")" type-annot? block

param-list    ::=  param ( "," param )* ","?
param         ::=  param-qual* identifier type-annot?

param-qual    ::=  "local" | "var" | "move" | "const"
                   -- order: local, then var; move and var never combine
```

### Control flow

```ebnf
if-expr       ::=  "const"? "if" "(" condition ")" branch else-clause?
else-clause   ::=  "else" ( if-expr | branch )
                   -- the branches of one chain may mix blocks and single
                   -- expressions; a "const" before the first "if" covers
                   -- every condition of the chain

condition     ::=  expr
               |   pattern "=" expr
                   -- pattern condition

loop-expr     ::=  label? "while" "(" condition ")" branch
               |   label? "const"? "for" "(" ( pattern "in" )? expr ")" branch

label         ::=  identifier ":"

return-expr   ::=  "return" expr?

break-expr    ::=  "break" identifier? expr?
                   -- an identifier naming an enclosing label is the label;
                   -- otherwise it is the value
```

What follows `return`, `break`, or `continue` belongs to it only when it starts on the same line: the value of a `return` or a `break`, and the label of a `break` or a `continue`. A line break after the keyword ends the expression, so the statement on the next line is never taken for its value.

A head ends at its closing parenthesis, and whatever follows is the branch: in `if (a) (b)`, `(b)` is the branch. So `if (a).ready { … }` is an error; write `if ((a).ready) { … }`.

### Match

```ebnf
match-expr    ::=  "match" "(" expr ")" "{" arm ( "," arm )* ","? "}"

arm           ::=  pattern ( "if" expr )? "=>" arm-body
               |   "else" "=>" arm-body

arm-body      ::=  expr | block
                   -- braces here are a literal when they contain a top-level
                   -- comma
```

### Patterns

```ebnf
pattern       ::=  alt-pattern ( "as" alt-pattern )*

alt-pattern   ::=  simple-pattern ( "or" simple-pattern )*

simple-pattern
              ::=  pattern-qual* identifier
                   -- binds a name
               |   "_"
                   -- wildcard
               |   literal
               |   range-pattern
               |   pattern-qual? "{" pattern-items? "}"
                   -- record; a qualifier distributes
               |   pattern-qual? "[" pattern-items? "]"
                   -- array; a qualifier distributes
               |   "#" identifier ( "(" pattern ")" )?
                   -- variant tag without its type, with optional payload
               |   "#" "[" expr "]" ( "(" pattern ")" )?
                   -- variant tag by a name known at compile time
               |   identifier ( "." identifier )+ ( "(" pattern ")" )?
                   -- variant tag through its type, with optional payload
               |   "(" pattern ")"

pattern-qual  ::=  "var" | "local"

pattern-items ::=  pattern ( "," pattern )* ","?
                   -- in a record pattern a bare name selects the field of that
                   -- name,
                   -- and "name as p" matches that field against p

range-pattern ::=  literal? ( ".." | "..=" ) literal?
```

A bare identifier in pattern position binds a new name. One that is a tag of the matched value's type is an error, as the tag is written with a `#`.
