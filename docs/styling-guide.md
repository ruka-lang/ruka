# Styling guide

How code is written: file headers, comments, names, and the layout of code. Sections 1
to 5 apply to every language. Section 6 holds what is particular to one language. The
aim throughout is code that reads easily, not code that fits in as few lines as
possible.

Example code in documentation, in the language spec and on the website follows this
guide with one exception: it may use short names (section 4).

## Contents

1. [File headers](#1-file-headers)
2. [Doc comments](#2-doc-comments)
3. [Comments](#3-comments)
4. [Names](#4-names)
5. [Laying out code](#5-laying-out-code)
6. [By language](#6-by-language)
7. [Checklist](#7-checklist)

## 1. File headers

Every file starts with a header comment that holds:

- **Required:** what the file is for, and why it matters. Important details about it
  may follow, in a short paragraph or two.
- **Required:** `Author:` and `Created:` lines: the author as a name and an email
  address, `Name <address>`, and the date as `YYYY-MM-DD`.

The header is the first thing in the file, in the language's comment form for
describing a file (section 6).

```ruka
/*!
 * Turns source text into tokens, one at a time, for the parser.
 *
 * Author: Devon James Webb <clake.dw@gmail.com>
 * Created: 2026-12-06
 */

private std = $import("std")
```

**Imports are `private`,** in Ruka, unless the file is meant to pass them on, as `std/root.ruka` does
with each part of `std`: what a file declares with `const` is seen through it by every file that
imports it.

## 2. Doc comments

Every type, function and method gets a doc comment directly above it:

- **Required:** what it's for.
- **Optional:** example usage, or other information a reader needs, when it's complex
  enough to warrant it.

A doc comment that fits on one line stays on one line. A longer one opens and closes on
lines of their own, with an aligned ` * ` at the start of each line between.

```ruka
/** The number of whole days between two moments. */
const days_between = (earlier: moment, later: moment) {
    (later.seconds - earlier.seconds) / 86_400
}

/**
 * The token that starts at `offset`, or an error when no token can start there.
 * Spaces and comments before the token are skipped.
 */
const next_token = (source: string, offset: uint): token!scan_error {
    ...
}
```

## 3. Comments

- **Explain why, not what.** The code should say what it does by itself; a comment is
  for the reason behind it, when that isn't obvious.
- **Keep them short.** A sentence or two, not paragraphs.
- **Put them on their own line,** above the code they're about. Don't write a comment
  at the end of a line of code.

```ruka
// Offline: keep the local copy and try again next time.
return

// Stored, not compressed.
header.method = 0
```

- **A comment of several lines** opens with `/*` and closes with ` */` on lines of
  their own, and each line between starts with an aligned ` * `. A one-line `/* … */`
  is only for a note in the middle of code, such as `(/* some parameters */)`.

```ruka
/*
 * The first line of the comment,
 * continuing on a second.
 */
```

## 4. Names

- **Use words.** Names are made of whole words, so they say what they hold.
- **No single letters,** for variables, parameters, loop indexes, type parameters and
  imports alike: `index`, not `i`; `event`, not `e`; `value`, not `t`.
- **No abbreviations:** `element`, not `el`; `transaction`, not `tx`; `response`, not
  `res`; `previous`, not `prev`.

There are a few exceptions:

- `_` for a value that's required but unused.
- Acronyms that are words in their own right: `id`, `url`, `html`, `css`, `json`,
  `api`, `db`.
- Names that come from outside: a library's functions, a file format's field names, an
  instruction set's register and instruction names.
- **Example code.** These rules are there so a name can be understood in the middle of
  thousands of lines. A short example in documentation, in the spec or on the website
  has no such problem, and may use `a`, `b`, `x`, `t` and the like.

## 5. Laying out code

- **Readability over compactness.** Don't squeeze code onto one line. Breaking an
  expression, a call or a condition over several lines is fine when it makes the code
  clearer.
- **No trailing commas.** The last item of a list, a literal, a parameter list or an
  argument list has no comma after it, whether it's on one line or several.
- **A space inside the braces of anything on one line,** after the first and before the
  last: `{ x = 2, y = 2 }`, not `{x = 2, y = 2}`. That goes for literals, patterns,
  types and blocks alike. Empty braces, `{}`, have none, and neither do the braces of a
  value inside a string, `"{name}"`. The brackets of an array have no space inside them:
  `[1, 2, 3]`.
- **Separate the steps of a function with blank lines.** A step is one or more
  statements doing one thing. A function that reads its input, works on it, and
  reports the result has three steps, so three groups.
- **Leave a blank line before a `return`,** unless it's the only statement in its
  block. The same goes for the value a block ends with.
- **Leave a blank line after a one-line early exit** (`if (…) return`, and the same
  with `continue` or `break`).

```ruka
/** Changes a member's role on a document. */
const set_role = (request: request): response {
    let editor = request.user.id
    let { document_id, member_id, role } = request.body

    let found = find_document(editor, document_id)
    if (found == #none) return not_found()

    members.update(document_id, member_id, role)

    no_content()
}
```

## 6. By language

### Ruka

- **Indentation:** four spaces.
- **File header:** a `/*! … */` comment at the top of the file.
- **Doc comments:** `/** … */`.
- **Names:** `snake_case` for everything, types included.
- **Annotations:** write a type only where the language needs one, or where it tells
  the reader something they couldn't see.
- There is no formatter yet, so all of this is kept by hand.

### TypeScript and JavaScript

- **Indentation:** tabs.
- **File header:** a `/** … */` block comment at the very top, above the imports.
- **Doc comments:** `/** … */`.
- **Names:** `camelCase` for values and functions, `PascalCase` for types and classes.
  A type parameter is a word too: `Value`, not `T`. Rename a short import:
  `import { m as messages }`.
- **Statements** end with a semicolon.
- **Formatting:** Prettier, with the project's configuration (tabs, double quotes, no
  trailing commas). Run it on the files you change: `bunx prettier --write <files>`.

### Svelte and HTML

- **File header:** an HTML comment before anything else, above the `<script>`.

```svelte
<!--
The example viewer: a picker for the examples, the chosen program, and what it prints.

Author: Devon James Webb <clake.dw@gmail.com>
Created: 2026-12-06
-->
<script lang="ts">
	// ...
</script>
```

- **Styles** go in a `<style>` block after the markup, in plain CSS.
- **No inline styles.** Use classes. The one exception is a value only known at
  runtime, such as a width worked out from data, set with a style directive
  (`style:width="{width}px"`).
- **Styling a child component's element** needs `:global()` under one of your own
  classes, so it stays scoped: `.row :global(.filters) { … }`.
- **Leave blank lines between less related blocks** of markup.
- Comments can also mark out sections of the markup.

### CSS

- **File header:** a block comment at the top, written as in TypeScript.
- **Tokens, not values.** Colours, sizes, type and spacing come from the project's
  design tokens (`var(--accent)`, `var(--space-md)`), not from numbers written in
  place.
- **Shared styles stay shared.** What several components use is defined once, in a
  shared stylesheet; a component's own styles hold only its own rules. When a pattern
  starts repeating, move it there.
- **Leave a blank line between rules.**
- Comments can mark out sections, or explain a choice that isn't obvious.

```css
/* Titles sit a little tighter than body text. */
.title {
	font-size: var(--fs-lg);
	letter-spacing: -0.01em;
}

.byline {
	color: var(--fg-muted);
}
```

## 7. Checklist

Before committing a change:

- [ ] Each new file has a header with its purpose, `Author:` and `Created:`.
- [ ] Each new type, function and method has a doc comment.
- [ ] Comments say why, not what, and sit on their own lines, never after code.
- [ ] Names are whole words: no single letters, no abbreviations (examples excepted).
- [ ] No trailing commas.
- [ ] Braces on one line have a space inside each end.
- [ ] Steps are separated by blank lines, with one before each `return` and after each
      one-line early exit.
- [ ] The language's own rules in section 6 are met, and its formatter has been run
      where there is one.
