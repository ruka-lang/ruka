<!-- Generated from docs/grammar.md by scripts/generate-docs.ts. Do not edit by hand. -->
<script lang="ts">
	import DocsShell, { type TocSection } from "$lib/components/DocsShell.svelte";
	import CodeBlock from "$lib/components/ui/codeBlock.svelte";

	const sections: TocSection[] = [
		{
			"id": "notation",
			"title": "Notation"
		},
		{
			"id": "lexical-grammar",
			"title": "Lexical grammar",
			"children": [
				{
					"id": "whitespace-and-comments",
					"title": "Whitespace and comments"
				},
				{
					"id": "identifiers",
					"title": "Identifiers"
				},
				{
					"id": "keywords-and-reserved-names",
					"title": "Keywords and reserved names"
				},
				{
					"id": "builtin-names",
					"title": "Builtin names"
				},
				{
					"id": "integer-literals",
					"title": "Integer literals"
				},
				{
					"id": "float-literals",
					"title": "Float literals"
				},
				{
					"id": "boolean-literals",
					"title": "Boolean literals"
				},
				{
					"id": "character-literals",
					"title": "Character literals"
				},
				{
					"id": "string-literals",
					"title": "String literals"
				},
				{
					"id": "multiline-string-literals",
					"title": "Multiline string literals"
				}
			]
		},
		{
			"id": "syntactic-grammar",
			"title": "Syntactic grammar",
			"children": [
				{
					"id": "program",
					"title": "Program"
				},
				{
					"id": "file-scope-declarations",
					"title": "File-scope declarations"
				},
				{
					"id": "local-declarations-and-statements",
					"title": "Local declarations and statements"
				},
				{
					"id": "bodies",
					"title": "Bodies"
				},
				{
					"id": "types",
					"title": "Types"
				},
				{
					"id": "type-definitions",
					"title": "Type definitions"
				},
				{
					"id": "expressions",
					"title": "Expressions"
				},
				{
					"id": "postfix-expressions",
					"title": "Postfix expressions"
				},
				{
					"id": "primary-expressions",
					"title": "Primary expressions"
				},
				{
					"id": "data-literals",
					"title": "Data literals"
				},
				{
					"id": "function-expressions",
					"title": "Function expressions"
				},
				{
					"id": "control-flow",
					"title": "Control flow"
				},
				{
					"id": "match",
					"title": "Match"
				},
				{
					"id": "patterns",
					"title": "Patterns"
				}
			]
		}
	];
</script>

<svelte:head><title>Grammar 💐 Ruka Programming Language</title></svelte:head>

<DocsShell title="Grammar" {sections}>
<h1>Grammar</h1>
<p>This page is the formal grammar of Ruka, written in a variant of Extended Backus–Naur Form. It pairs with the <a href="/reference">reference</a>: the reference describes semantics in prose, and this page pins down the surface syntax. It is the source of truth for Ruka's syntax.</p>
<section id="notation">
<h2 id="notation">Notation</h2>
<p>Each production has the form:</p>
<pre class="ebnf"><code>{`rule-name  ::=  production`}</code></pre>
<table>
<thead><tr><th>Form</th><th>Meaning</th></tr></thead>
<tbody>
<tr><td><code>A B</code></td><td>Concatenation: A followed by B.</td></tr>
<tr><td><code>A | B</code></td><td>Alternation: A or B.</td></tr>
<tr><td><code>A?</code></td><td>Option: zero or one A.</td></tr>
<tr><td><code>A*</code></td><td>Zero or more A.</td></tr>
<tr><td><code>A+</code></td><td>One or more A.</td></tr>
<tr><td><code>( A )</code></td><td>Grouping.</td></tr>
<tr><td><code>"terminal"</code></td><td>A literal character sequence.</td></tr>
<tr><td><code>[a-z]</code></td><td>A character class.</td></tr>
<tr><td><code>&lt;description&gt;</code></td><td>An informal description of a terminal set.</td></tr>
<tr><td><code>-- comment</code></td><td>An explanatory note; not part of the production.</td></tr>
</tbody>
</table>
<p>Lexical rules describe raw text; syntactic rules describe token sequences. Whitespace and comments between tokens are always permitted and are omitted from syntactic rules. Where newlines matter, rules say <code>newline</code>.</p>
</section>
<section id="lexical-grammar">
<h2 id="lexical-grammar">Lexical grammar</h2>
<p>The scanner reads left to right and always produces the longest possible token (maximal munch). Source files are UTF-8; <em>char</em> means any Unicode scalar value.</p>
<h3 id="whitespace-and-comments">Whitespace and comments</h3>
<p>Comments are discarded by the syntactic grammar. Block comments nest. Doc comments are kept by tooling and attached to the declaration (or file) they document.</p>
<pre class="ebnf"><code>{`whitespace    ::=  ( " " | "\\t" | "\\r" | "\\n" )+

comment       ::=  line-comment | block-comment | doc-comment | file-doc
line-comment  ::=  "//" <any char except "\\n">* "\\n"?
block-comment ::=  "/*" ( block-comment | <any chars not containing "/*" or "*/"> )* "*/"
                   -- nests; does not begin with "/**" or "/*!"
doc-comment   ::=  "/**" <block-comment body> "*/"
                   -- documents the following declaration
file-doc      ::=  "/*!" <block-comment body> "*/"
                   -- documents the file; only before the first declaration`}</code></pre>
<h3 id="identifiers">Identifiers</h3>
<pre class="ebnf"><code>{`letter        ::=  [a-zA-Z_]
digit         ::=  [0-9]

identifier    ::=  letter ( letter | digit )*
                   -- must not be a keyword or a reserved name`}</code></pre>
<h3 id="keywords-and-reserved-names">Keywords and reserved names</h3>
<p>Keywords:</p>
<p><code>and</code> <code>break</code> <code>catch</code> <code>const</code> <code>continue</code> <code>defer</code> <code>else</code> <code>errdefer</code> <code>false</code> <code>for</code> <code>if</code> <code>in</code> <code>interface</code> <code>let</code> <code>local</code> <code>match</code> <code>move</code> <code>not</code> <code>or</code> <code>override</code> <code>private</code> <code>record</code> <code>return</code> <code>self</code> <code>test</code> <code>true</code> <code>var</code> <code>variant</code> <code>while</code></p>
<p>Reserved names, which are identifiers that cannot be declared:</p>
<p><code>int</code> <code>uint</code> <code>float</code> <code>i8</code> <code>i16</code> <code>i32</code> <code>i64</code> <code>i128</code> <code>u8</code> <code>u16</code> <code>u32</code> <code>u64</code> <code>u128</code> <code>f32</code> <code>f64</code> <code>bool</code> <code>rune</code> <code>string</code> <code>void</code> <code>never</code> <code>type</code> <code>some</code> <code>none</code> <code>ok</code> <code>err</code>, and every <code>i</code> or <code>u</code> followed by decimal digits (<code>u3</code>, <code>i17</code>).</p>
<h3 id="builtin-names">Builtin names</h3>
<pre class="ebnf"><code>{`builtin-name  ::=  "@" identifier
                   -- no whitespace between "@" and the name; only valid when called`}</code></pre>
<h3 id="integer-literals">Integer literals</h3>
<p>A single <code>_</code> may separate any two digits. It may not lead, trail, follow a base prefix, or repeat.</p>
<pre class="ebnf"><code>{`decimal-digit ::=  [0-9]
hex-digit     ::=  [0-9a-fA-F]
octal-digit   ::=  [0-7]
binary-digit  ::=  "0" | "1"

decimal-digits
              ::=  decimal-digit ( "_"? decimal-digit )*

integer-lit   ::=  decimal-digits
               |   "0x" hex-digit ( "_"? hex-digit )*
               |   "0o" octal-digit ( "_"? octal-digit )*
               |   "0b" binary-digit ( "_"? binary-digit )*
                   -- a leading minus is the unary operator, not part of the literal`}</code></pre>
<h3 id="float-literals">Float literals</h3>
<pre class="ebnf"><code>{`exponent      ::=  ( "e" | "E" ) ( "+" | "-" )? decimal-digits

float-lit     ::=  decimal-digits "." decimal-digits exponent?
               |   decimal-digits exponent`}</code></pre>
<h3 id="boolean-literals">Boolean literals</h3>
<pre class="ebnf"><code>{`bool-lit      ::=  "true" | "false"`}</code></pre>
<h3 id="character-literals">Character literals</h3>
<pre class="ebnf"><code>{`unicode-escape
              ::=  "\\\\u{" hex-digit hex-digit? hex-digit? hex-digit? hex-digit? hex-digit? "}"
                   -- must name a Unicode scalar value

char-escape   ::=  "\\\\" ( "n" | "t" | "r" | "\\\\" | "'" | '"' | "0" )
               |   unicode-escape

char-lit      ::=  "'" ( <any char except "'", "\\\\", "\\n"> | char-escape ) "'"
                   -- exactly one Unicode scalar value`}</code></pre>
<h3 id="string-literals">String literals</h3>
<p><code>&#123;</code> inside a string starts an interpolated expression; <code>\&#123;</code> and <code>\&#125;</code> are literal braces.</p>
<pre class="ebnf"><code>{`str-escape    ::=  char-escape | "\\\\{" | "\\\\}"
str-interp    ::=  "{" expr "}"
str-content   ::=  ( <any char except '"', "\\\\", "{", "}", "\\n"> | str-escape | str-interp )*
string-lit    ::=  '"' str-content '"'`}</code></pre>
<h3 id="multiline-string-literals">Multiline string literals</h3>
<p>Each line begins with <code>|</code>, which is stripped along with one following space. Interpolation works as in ordinary strings.</p>
<pre class="ebnf"><code>{`ml-line       ::=  "|" str-content "\\n"
multiline-lit ::=  '|"' "\\n" ml-line* '|"'`}</code></pre>
</section>
<section id="syntactic-grammar">
<h2 id="syntactic-grammar">Syntactic grammar</h2>
<h3 id="program">Program</h3>
<p>A file is a sequence of compile-time declarations and tests.</p>
<pre class="ebnf"><code>{`program       ::=  file-doc? item*

item          ::=  file-decl | test-decl`}</code></pre>
<h3 id="file-scope-declarations">File-scope declarations</h3>
<p><code>private</code> and <code>override</code> stand in for <code>const</code>.</p>
<pre class="ebnf"><code>{`file-decl     ::=  decl-head pattern type-annot? "=" expr
               |   decl-head identifier receiver "=" expr

decl-head     ::=  "const" | "private" | "override"
                   -- "override" only on methods and associated functions

receiver      ::=  "(" receiver-qual? "self" type-annot? ")"     -- method
               |   "(" type ")"                                  -- associated function or constant

receiver-qual ::=  "var" | "move"

test-decl     ::=  "test" string-lit block`}</code></pre>
<h3 id="local-declarations-and-statements">Local declarations and statements</h3>
<pre class="ebnf"><code>{`block         ::=  "{" stmt* "}"
                   -- statements separated by newlines; the value is the last expression

stmt          ::=  local-decl
               |   assignment
               |   defer-stmt
               |   errdefer-stmt
               |   expr

local-decl    ::=  "local"? ( "const" | "let" | "var" ) pattern type-annot? "=" expr

assignment    ::=  place "=" expr
                   -- a statement with no value
place         ::=  identifier | postfix-expr "." identifier | postfix-expr "[" expr "]"

defer-stmt    ::=  "defer" expr
errdefer-stmt ::=  "errdefer" ( identifier "=>" )? expr

type-annot    ::=  ":" type`}</code></pre>
<h3 id="bodies">Bodies</h3>
<p>Every construct that takes a body accepts either form.</p>
<pre class="ebnf"><code>{`body          ::=  "=>" ( expr | assignment )
                   -- a single expression; an assignment body has type void
               |   block`}</code></pre>
<h3 id="types">Types</h3>
<p>Types are compile-time expressions; any compile-time expression yielding a <code>type</code> is valid in type position, including calls such as <code>list(int)</code> and <code>ref(point)</code>.</p>
<pre class="ebnf"><code>{`type          ::=  type-and

type-and      ::=  type-result ( "and" type-result )*
                   -- interface composition in constraints and interface types

type-result   ::=  type-prefix ( "!" type-prefix )?
                   -- T!E: result with an explicit error type

type-prefix   ::=  "?" type-prefix                -- option
               |   "!" type-prefix                -- result with an inferred error type
               |   "[" ".." "]" type-prefix       -- dynamic array
               |   "[" expr "]" type-prefix       -- fixed array; expr is compile-time
               |   "[" "]" type-prefix            -- view
               |   type-primary

type-primary  ::=  identifier ( "." identifier )*  -- named type, possibly qualified
               |   type-primary "(" arg-list? ")" -- type-building call
               |   function-type
               |   record-type
               |   variant-type
               |   interface-type
               |   "(" type ")"

function-type ::=  "(" fn-type-params? ")" "->" type
fn-type-params
              ::=  fn-type-param ( "," fn-type-param )*
fn-type-param ::=  type | "~" identifier ":" type`}</code></pre>
<h3 id="type-definitions">Type definitions</h3>
<pre class="ebnf"><code>{`member-sep    ::=  newline | ","

record-type   ::=  "record" "{" field ( member-sep field )* member-sep? "}"
                   -- at least one field
field         ::=  "private"? identifier ":" type ( "=" expr )?

variant-type  ::=  "variant" ( "(" type ")" )? "{" tag ( member-sep tag )* member-sep? "}"
tag           ::=  identifier ( ":" type )? ( "=" expr )?
                   -- "= expr" only with a backing type and only on payload-less tags

interface-type
              ::=  "interface" "{" iface-member ( member-sep iface-member )* member-sep? "}"
iface-member  ::=  identifier "(" receiver-qual? "self" ")" ":" function-type
               |   type                                        -- embedded interface`}</code></pre>
<h3 id="expressions">Expressions</h3>
<p>Precedence is encoded from lowest (first) to highest (last).</p>
<pre class="ebnf"><code>{`expr          ::=  pipe-expr

pipe-expr     ::=  or-expr ( "|>" or-expr )*
                   -- x |> f(y) is f(x, y)

or-expr       ::=  and-expr ( "or" and-expr | catch-clause )*
                   -- "or" on bool is logical or; on an option, the fallback

catch-clause  ::=  "catch" identifier? body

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
               |   postfix-expr`}</code></pre>
<table>
<thead><tr><th>Level</th><th>Operators</th><th>Associativity</th></tr></thead>
<tbody>
<tr><td>1 (lowest)</td><td><code>|&gt;</code></td><td>left</td></tr>
<tr><td>2</td><td><code>or</code> <code>catch</code></td><td>left</td></tr>
<tr><td>3</td><td><code>and</code></td><td>left</td></tr>
<tr><td>4</td><td><code>==</code> <code>!=</code></td><td>none</td></tr>
<tr><td>5</td><td><code>&lt;</code> <code>&lt;=</code> <code>&gt;</code> <code>&gt;=</code></td><td>none</td></tr>
<tr><td>6</td><td><code>..</code> <code>..=</code></td><td>none</td></tr>
<tr><td>7</td><td><code>|</code></td><td>left</td></tr>
<tr><td>8</td><td><code>^</code></td><td>left</td></tr>
<tr><td>9</td><td><code>&amp;</code></td><td>left</td></tr>
<tr><td>10</td><td><code>&lt;&lt;</code> <code>&gt;&gt;</code></td><td>left</td></tr>
<tr><td>11</td><td><code>+</code> <code>-</code> <code>+%</code> <code>-%</code></td><td>left</td></tr>
<tr><td>12</td><td><code>*</code> <code>/</code> <code>%</code> <code>*%</code></td><td>left</td></tr>
<tr><td>13</td><td><code>**</code></td><td>right</td></tr>
<tr><td>14</td><td><code>not</code> <code>-</code></td><td>prefix</td></tr>
<tr><td>15 (highest)</td><td>call, field, index, typed literal, <code>?</code>, <code>!</code></td><td>postfix</td></tr>
</tbody>
</table>
<p>A <code>=&gt;</code> body extends as far as an expression can, so <code>x catch =&gt; 0 + 1</code> is <code>x catch =&gt; (0 + 1)</code>.</p>
<h3 id="postfix-expressions">Postfix expressions</h3>
<pre class="ebnf"><code>{`postfix-expr  ::=  primary postfix-op*

postfix-op    ::=  "(" arg-list? ")" trailing-fn?       -- call
               |   "." identifier                       -- field, method, tag, or associated name
               |   "[" expr "]"                         -- index or slice
               |   data-lit                             -- typed literal: point.{…}
               |   "?"                                  -- propagate
               |   "!"                                  -- unwrap or panic

arg-list      ::=  arg ( "," arg )*
arg           ::=  ( "var" | "move" )? expr             -- positional; marker for in-out / move params
               |   identifier "=" expr                  -- named argument

trailing-fn   ::=  function-expr
               |   block                                -- zero-parameter trailing function
                   -- not recognised inside the condition or iterator of if/while/for/match`}</code></pre>
<p>A bare identifier argument after all positional parameters are filled is shorthand for <code>name = name</code>; this is resolved by the type checker.</p>
<h3 id="primary-expressions">Primary expressions</h3>
<pre class="ebnf"><code>{`primary       ::=  literal
               |   identifier
               |   "self"
               |   builtin-name "(" arg-list? ")"
               |   type-prefix-lit
               |   data-lit
               |   function-expr
               |   "move" function-expr                 -- closure that takes ownership of its captures
               |   block
               |   if-expr
               |   match-expr
               |   loop-expr
               |   return-expr
               |   break-expr
               |   "continue" identifier?
               |   record-type | variant-type | interface-type
               |   "(" expr ")"

literal       ::=  integer-lit | float-lit | bool-lit | char-lit | string-lit | multiline-lit`}</code></pre>
<h3 id="data-literals">Data literals</h3>
<pre class="ebnf"><code>{`data-lit      ::=  ".{" data-items? "}"

data-items    ::=  data-item ( member-sep data-item )* member-sep?
data-item     ::=  identifier "=" expr                  -- record field
               |   expr                                 -- array element, or record shorthand
                   -- a literal is a record or an array; which is decided by its type prefix
                   -- or result location. A bare identifier item is a field shorthand in a
                   -- record literal and an element in an array literal.

type-prefix-lit
              ::=  "[" ".." "]" type-prefix? data-lit    -- [..]u8.{…}, [..].{…}
               |   "[" expr? "]" type-prefix? data-lit   -- [3]int.{…}, [].{…}, []int.{…}
                   -- an empty "[]" prefix on a literal is a fixed array with inferred length`}</code></pre>
<p>A record type prefix is a postfix <code>data-lit</code> on a type expression: <code>point.&#123;x = 1.0&#125;</code>, <code>list(int).&#123;…&#125;</code>.</p>
<h3 id="function-expressions">Function expressions</h3>
<pre class="ebnf"><code>{`function-expr ::=  "(" param-list? ")" type-annot? body

param-list    ::=  param ( "," param )*
param         ::=  "~"? param-qual* identifier type-annot?

param-qual    ::=  "local" | "var" | "move" | "const"
                   -- order: local, then var; move and var never combine`}</code></pre>
<h3 id="control-flow">Control flow</h3>
<pre class="ebnf"><code>{`if-expr       ::=  "const"? "if" condition body ( "else" ( if-expr | body ) )?

condition     ::=  expr
               |   pattern "=" expr                     -- pattern condition

loop-expr     ::=  label? "while" condition body
               |   label? "const"? "for" ( pattern "in" )? expr body

label         ::=  identifier ":"

return-expr   ::=  "return" expr?

break-expr    ::=  "break" identifier? expr?
                   -- an identifier naming an enclosing label is the label; otherwise it is the value`}</code></pre>
<h3 id="match">Match</h3>
<pre class="ebnf"><code>{`match-expr    ::=  "match" expr "{" arm ( newline arm )* "}"

arm           ::=  pattern ( "if" expr )? body
               |   "else" body`}</code></pre>
<h3 id="patterns">Patterns</h3>
<pre class="ebnf"><code>{`pattern       ::=  alt-pattern ( "as" alt-pattern )*

alt-pattern   ::=  simple-pattern ( "or" simple-pattern )*

simple-pattern
              ::=  pattern-qual* identifier              -- binds a name
               |   "_"                                   -- wildcard
               |   literal
               |   range-pattern
               |   pattern-qual? ".{" pattern-items? "}" -- record or array; a qualifier distributes
               |   identifier ( "." identifier )* ( "(" pattern ")" )?
                                                         -- variant tag with optional payload
               |   "(" pattern ")"

pattern-qual  ::=  "var" | "local"

pattern-items ::=  pattern ( member-sep pattern )* member-sep?
                   -- in a record pattern a bare name selects the field of that name,
                   -- and "name as p" matches that field against p

range-pattern ::=  literal? ( ".." | "..=" ) literal?`}</code></pre>
<p>A bare identifier in pattern position binds a new name, unless the matched type is a variant with a payload-less tag of that name.</p>
</section>
</DocsShell>

<style>
	table {
		border-collapse: collapse;
		width: 100%;
		margin: 16px 0;
		font-size: var(--fs-sm);
	}

	th,
	td {
		text-align: left;
		padding: 8px 12px;
		border-bottom: 1px solid var(--border);
		vertical-align: top;
	}

	th {
		font-weight: 600;
		color: var(--fg-muted);
		font-size: var(--fs-xs);
		text-transform: uppercase;
	}

	tbody tr:last-child td {
		border-bottom: 0;
	}

	/* Grammar productions share the default <pre> shell; the accent bar marks
	   them as EBNF rather than Ruka source. */
	pre.ebnf {
		border-left: 3px solid var(--accent);
	}
</style>
