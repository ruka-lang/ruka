<!-- Generated from docs/reference.md by scripts/generate-docs.ts. Do not edit by hand. -->
<script lang="ts">
	import DocsShell, { type TocSection } from "$lib/components/DocsShell.svelte";
	import CodeBlock from "$lib/components/ui/codeBlock.svelte";

	const sections: TocSection[] = [
		{
			"id": "comments",
			"title": "Comments",
			"children": [
				{
					"id": "doc-comments",
					"title": "Doc comments"
				}
			]
		},
		{
			"id": "names",
			"title": "Names"
		},
		{
			"id": "builtins",
			"title": "Builtins"
		},
		{
			"id": "declarations",
			"title": "Declarations",
			"children": [
				{
					"id": "file-scope",
					"title": "File scope"
				},
				{
					"id": "compile-time-values-in-runtime-code",
					"title": "Compile-time values in runtime code"
				},
				{
					"id": "visibility",
					"title": "Visibility"
				}
			]
		},
		{
			"id": "literals",
			"title": "Literals",
			"children": [
				{
					"id": "numbers",
					"title": "Numbers"
				},
				{
					"id": "characters",
					"title": "Characters"
				},
				{
					"id": "strings",
					"title": "Strings"
				},
				{
					"id": "multiline-strings",
					"title": "Multiline strings"
				},
				{
					"id": "booleans-and-void",
					"title": "Booleans and void"
				},
				{
					"id": "data-literals",
					"title": "Data literals"
				}
			]
		},
		{
			"id": "built-in-types",
			"title": "Built-in types",
			"children": [
				{
					"id": "numeric-conversions",
					"title": "Numeric conversions"
				},
				{
					"id": "arrays",
					"title": "Arrays"
				},
				{
					"id": "strings-1",
					"title": "Strings"
				},
				{
					"id": "option-and-result",
					"title": "Option and result"
				},
				{
					"id": "ranges",
					"title": "Ranges"
				},
				{
					"id": "maps-and-sets",
					"title": "Maps and sets"
				}
			]
		},
		{
			"id": "memory-model",
			"title": "Memory model",
			"children": [
				{
					"id": "values-and-handles",
					"title": "Values and handles"
				},
				{
					"id": "mutability-is-deep",
					"title": "Mutability is deep"
				},
				{
					"id": "var-parameters",
					"title": "var parameters"
				},
				{
					"id": "shared-references",
					"title": "Shared references"
				},
				{
					"id": "stack-storage-with-local",
					"title": "Stack storage with local"
				},
				{
					"id": "moving-ownership",
					"title": "Moving ownership"
				},
				{
					"id": "qualifier-order",
					"title": "Qualifier order"
				}
			]
		},
		{
			"id": "operators",
			"title": "Operators",
			"children": [
				{
					"id": "integer-arithmetic",
					"title": "Integer arithmetic"
				},
				{
					"id": "assignment",
					"title": "Assignment"
				}
			]
		},
		{
			"id": "casting",
			"title": "Casting"
		},
		{
			"id": "blocks",
			"title": "Blocks"
		},
		{
			"id": "control-flow",
			"title": "Control flow",
			"children": [
				{
					"id": "if",
					"title": "If"
				},
				{
					"id": "while-and-for",
					"title": "While and for"
				},
				{
					"id": "pattern-conditions",
					"title": "Pattern conditions"
				},
				{
					"id": "labels-break-and-continue",
					"title": "Labels, break, and continue"
				},
				{
					"id": "return",
					"title": "Return"
				},
				{
					"id": "defer-and-errdefer",
					"title": "Defer and errdefer"
				}
			]
		},
		{
			"id": "patterns",
			"title": "Patterns",
			"children": [
				{
					"id": "destructuring",
					"title": "Destructuring"
				},
				{
					"id": "as",
					"title": "as"
				},
				{
					"id": "alternatives-wildcards-and-guards",
					"title": "Alternatives, wildcards, and guards"
				},
				{
					"id": "mutability-in-patterns",
					"title": "Mutability in patterns"
				}
			]
		},
		{
			"id": "match",
			"title": "Match"
		},
		{
			"id": "functions",
			"title": "Functions",
			"children": [
				{
					"id": "parameters",
					"title": "Parameters"
				},
				{
					"id": "named-parameters",
					"title": "Named parameters"
				},
				{
					"id": "trailing-functions",
					"title": "Trailing functions"
				},
				{
					"id": "function-types",
					"title": "Function types"
				}
			]
		},
		{
			"id": "closures",
			"title": "Closures"
		},
		{
			"id": "records",
			"title": "Records",
			"children": [
				{
					"id": "building-records",
					"title": "Building records"
				},
				{
					"id": "inline-records",
					"title": "Inline records"
				}
			]
		},
		{
			"id": "variants",
			"title": "Variants",
			"children": [
				{
					"id": "tag-values",
					"title": "Tag values"
				}
			]
		},
		{
			"id": "methods-and-associated-functions",
			"title": "Methods and associated functions",
			"children": [
				{
					"id": "method-values",
					"title": "Method values"
				},
				{
					"id": "extending-types",
					"title": "Extending types"
				},
				{
					"id": "files-as-types",
					"title": "Files as types"
				}
			]
		},
		{
			"id": "interfaces",
			"title": "Interfaces",
			"children": [
				{
					"id": "static-and-dynamic-use",
					"title": "Static and dynamic use"
				},
				{
					"id": "built-in-interfaces",
					"title": "Built-in interfaces"
				},
				{
					"id": "derived-methods",
					"title": "Derived methods"
				},
				{
					"id": "iteration",
					"title": "Iteration"
				}
			]
		},
		{
			"id": "errors",
			"title": "Errors",
			"children": [
				{
					"id": "propagation",
					"title": "Propagation"
				},
				{
					"id": "fallbacks",
					"title": "Fallbacks"
				},
				{
					"id": "unwrapping",
					"title": "Unwrapping"
				},
				{
					"id": "panics",
					"title": "Panics"
				}
			]
		},
		{
			"id": "type-inference",
			"title": "Type inference",
			"children": [
				{
					"id": "inferred-compile-time-arguments",
					"title": "Inferred compile-time arguments"
				},
				{
					"id": "lazy-analysis",
					"title": "Lazy analysis"
				}
			]
		},
		{
			"id": "compile-time-evaluation",
			"title": "Compile-time evaluation",
			"children": [
				{
					"id": "compile-time-code",
					"title": "Compile-time code"
				},
				{
					"id": "generics",
					"title": "Generics"
				},
				{
					"id": "building-types",
					"title": "Building types"
				},
				{
					"id": "const-if-and-const-for",
					"title": "const if and const for"
				},
				{
					"id": "reflection",
					"title": "Reflection"
				},
				{
					"id": "compile-errors",
					"title": "Compile errors"
				}
			]
		},
		{
			"id": "files-imports-and-packages",
			"title": "Files, imports, and packages",
			"children": [
				{
					"id": "packages",
					"title": "Packages"
				}
			]
		},
		{
			"id": "tests",
			"title": "Tests"
		},
		{
			"id": "builtin-reference",
			"title": "Builtin reference"
		},
		{
			"id": "prelude-and-std",
			"title": "Prelude and std"
		},
		{
			"id": "future-extensions",
			"title": "Future extensions"
		}
	];
</script>

<svelte:head><title>Reference 💐 Ruka Programming Language</title></svelte:head>

<DocsShell title="Reference" {sections}>
<h1>Reference</h1>
<p>This page is the language specification. It describes the surface syntax, the semantics, and the contract every implementation must satisfy. It is the source of truth for language behaviour; the <a href="/grammar">grammar</a> is the source of truth for syntax.</p>
<p>Ruka is a statically typed, garbage-collected language. It aims to be simple to write by default, with more control available when you opt in:</p>
<ul>
<li><strong>Garbage collected by default.</strong> Values live wherever the compiler decides. Stack storage (<code>local</code>) is an opt-in, compiler-checked guarantee.</li>
<li><strong>Inference first.</strong> Types come from how values are used and from the <em>result location</em>, the type the surrounding code expects. Annotations are only needed to resolve ambiguity.</li>
<li><strong>Types are compile-time values.</strong> Generics are functions with compile-time (<code>const</code>) parameters, and a function that returns a type can be used wherever a type is expected.</li>
<li><strong>Everything is a record or a variant.</strong> Built-in and user types alike have methods, associated functions, and interface implementations. Type definitions list only data; behaviour is attached separately.</li>
<li><strong>Opt-in power.</strong> Mutability (<code>var</code>), stack storage (<code>local</code>), ownership transfer (<code>move</code>), and compile-time evaluation (<code>const</code>) are each one keyword, used only where needed.</li>
</ul>
<p>Examples omit type annotations except where the annotation is the point of the example.</p>
<section id="comments">
<h2 id="comments">Comments</h2>
<p>Line comments begin with <code>//</code> and run to the end of the line. Block comments are delimited by <code>/*</code> and <code>*/</code> and nest, so code that already contains block comments can be commented out as a whole.</p>
<CodeBlock code={`// a line comment
let x = 1   // trailing comments are fine

/* a block comment
   /* nested inside another */
   still commented out */`} />
<h3 id="doc-comments">Doc comments</h3>
<p>A <code>/** … */</code> comment documents the declaration that follows it. A <code>/*! … */</code> comment before the first declaration of a file documents the file itself. Doc comments are ignored by the compiler and attached to declarations by tooling.</p>
<CodeBlock code={`/*! Vector math for 2D points. */

/** A point in 2D space. */
const point = record { x: f64, y: f64 }`} />
</section>
<section id="names">
<h2 id="names">Names</h2>
<p>Names consist of letters, digits, and underscores and cannot start with a digit. Casing carries no meaning. A name beginning with <code>_</code>, or <code>_</code> alone, marks a value as intentionally unused.</p>
<p>Keywords cannot be used as names:</p>
<p><code>and</code> <code>break</code> <code>catch</code> <code>const</code> <code>continue</code> <code>defer</code> <code>else</code> <code>errdefer</code> <code>false</code> <code>for</code> <code>if</code> <code>in</code> <code>interface</code> <code>let</code> <code>local</code> <code>match</code> <code>move</code> <code>not</code> <code>or</code> <code>override</code> <code>private</code> <code>record</code> <code>return</code> <code>self</code> <code>test</code> <code>true</code> <code>var</code> <code>variant</code> <code>while</code></p>
<p>The built-in type names (<code>int</code>, <code>uint</code>, <code>float</code>, <code>i8</code> … <code>i128</code>, <code>u8</code> … <code>u128</code>, any <code>iN</code>/<code>uN</code>, <code>f32</code>, <code>f64</code>, <code>bool</code>, <code>rune</code>, <code>string</code>, <code>void</code>, <code>never</code>, <code>type</code>) and the constructors <code>some</code>, <code>none</code>, <code>ok</code>, and <code>err</code> are also reserved and cannot be redeclared.</p>
</section>
<section id="builtins">
<h2 id="builtins">Builtins</h2>
<p>Builtins are functions provided by the compiler, written <code>@name(…)</code>. They cover only what Ruka code cannot express itself: importing, reflection, compile-time file access, and compiler diagnostics. Where it makes sense, a builtin takes its type argument from the result location.</p>
<CodeBlock code={`const math = @import("math.ruka")
let small: u8 = @cast(300 / 2)`} />
<p>The full list is in <a href="#builtin-reference">Builtin reference</a>.</p>
</section>
<section id="declarations">
<h2 id="declarations">Declarations</h2>
<p>Names are introduced by declarations, parameters, and patterns. There are three declaration keywords:</p>
<table>
<thead><tr><th>Keyword</th><th>Evaluated</th><th>Mutable</th></tr></thead>
<tbody>
<tr><td><code>const</code></td><td>at compile time</td><td>no</td></tr>
<tr><td><code>let</code></td><td>at runtime</td><td>no</td></tr>
<tr><td><code>var</code></td><td>at runtime</td><td>yes</td></tr>
</tbody>
</table>
<CodeBlock code={`const limit = 64              // compile-time constant
let name = "Ruka"             // runtime, immutable
var count = 0                 // runtime, mutable
count = count + 1`} />
<p>Every declaration must have an initial value. The right-hand side drives inference; an annotation is only needed when inference cannot reach the intended type.</p>
<CodeBlock code={`let small: u8 = 12
var total: f64 = 0`} />
<p>Names may be shadowed anywhere, including in the same block. This is useful for transforming a value through steps.</p>
<CodeBlock code={`let line = read_line()
let line = line.trim()`} />
<p>Unused locals and parameters, and <code>var</code>s that are never mutated, produce warnings, not errors.</p>
<h3 id="file-scope">File scope</h3>
<p>A file's top level contains only compile-time declarations and tests: <code>const</code> declarations (or the <code>private</code> and <code>override</code> modifiers, which stand in for <code>const</code>) and <code>test</code> blocks. There are no runtime globals and no executable statements at file scope.</p>
<CodeBlock code={`const pi_squared = 9.8696
private cache_size = 256          // private implies const`} />
<h3 id="compile-time-values-in-runtime-code">Compile-time values in runtime code</h3>
<p>Values that exist only at compile time, such as types and imported files, must be declared with <code>const</code> inside runtime code. <code>let t = i32</code> in a runtime function is an error. Code that itself runs at compile time (a <code>const</code> initialiser or a compile-time function body) uses <code>let</code> and <code>var</code> normally, and those may hold types. See <a href="#compile-time-evaluation">Compile-time evaluation</a>.</p>
<h3 id="visibility">Visibility</h3>
<p>File-scope declarations and record fields are public by default. <code>private</code> makes them visible only within the declaring file. It replaces <code>const</code> on declarations and prefixes field names.</p>
<CodeBlock code={`const inventory = record {
    name: string
    private counts: std.map(string, int)
}

private helper = (x: int): int => x * 2`} />
<p><code>let</code> and <code>var</code> are never visible outside their function, so <code>private</code> does not apply to them.</p>
</section>
<section id="literals">
<h2 id="literals">Literals</h2>
<h3 id="numbers">Numbers</h3>
<p>Integers may be written in decimal, hexadecimal (<code>0x</code>), octal (<code>0o</code>), or binary (<code>0b</code>). Floats have a fractional part, an exponent, or both. A single <code>_</code> may separate any two digits.</p>
<CodeBlock code={`let a = 42
let million = 1_000_000
let mask = 0b1111_0000
let perms = 0o755
let colour = 0xff_80_00
let half = 0.5
let avogadro = 6.022e23
let tiny = 1e-9`} />
<p>An integer literal with no other context is an <code>int</code>; a float literal is a <code>float</code>. A literal adapts to its result location when its value fits exactly: <code>1</code> in a float location becomes <code>1.0</code>, while <code>1.5</code> in an integer location or <code>300</code> in a <code>u8</code> location is an error. The same applies to compile-time-known constants.</p>
<h3 id="characters">Characters</h3>
<p>A character literal is one Unicode scalar value in single quotes. Its type is <code>rune</code>, unless the result location is an integer type and the value fits, in which case it takes that type.</p>
<p>Escapes: <code>\n</code>, <code>\t</code>, <code>\r</code>, <code>\\</code>, <code>\'</code>, <code>\"</code>, <code>\0</code>, and <code>\u&#123;…&#125;</code> with one to six hex digits.</p>
<CodeBlock code={`let newline = '\\n'          // rune
let smile = '\\u{1F600}'     // rune
let byte: u8 = 'a'          // u8, since 'a' fits in a byte`} />
<h3 id="strings">Strings</h3>
<p>Strings are double-quoted UTF-8 text. Any expression may be interpolated with <code>&#123;…&#125;</code>; the value is converted with its <code>format</code> method (see <a href="#interfaces">Interfaces</a>). A literal brace is written <code>\&#123;</code> or <code>\&#125;</code>. The escapes are those of character literals plus <code>\&#123;</code> and <code>\&#125;</code>.</p>
<CodeBlock code={`let name = "Ruka"
let greeting = "hello, {name}!"
let braces = "\\{not interpolated\\}"`} />
<h3 id="multiline-strings">Multiline strings</h3>
<p>A multiline string opens with <code>|"</code> on its own line and closes with <code>|"</code> on its own line. Each line in between begins with <code>|</code>; one space after the bar is stripped. Interpolation works as in ordinary strings.</p>
<CodeBlock code={`let report =
    |"
    | hello {name}!
    | line two
    |"`} />
<h3 id="booleans-and-void">Booleans and void</h3>
<p><code>true</code> and <code>false</code> are the <code>bool</code> values. <code>void</code> is both the empty type and its only value.</p>
<h3 id="data-literals">Data literals</h3>
<p>Records and arrays are written with <code>.&#123; … &#125;</code>. The leading <code>.</code> keeps data visually distinct from blocks (<code>&#123; … &#125;</code>) and from argument lists and grouping (<code>( … )</code>). Items are separated by commas or newlines.</p>
<CodeBlock code={`let xs = .{1, 2, 3}                       // dynamic array [..]int
let p: point = .{x = 1.0, y = 2.0}        // record, typed by the result location
let q = point.{x = 3.0, y = 4.0}          // record, typed by its prefix`} />
<p>A type prefix in front of <code>.&#123;</code> gives the literal's type when the result location cannot. See <a href="#arrays">Arrays</a> and <a href="#records">Records</a> for the forms each accepts.</p>
</section>
<section id="built-in-types">
<h2 id="built-in-types">Built-in types</h2>
<table>
<thead><tr><th>Group</th><th>Types</th></tr></thead>
<tbody>
<tr><td>Signed integers</td><td><code>i8 i16 i32 i64 i128</code>, any width <code>iN</code>, <code>int</code> (pointer-sized)</td></tr>
<tr><td>Unsigned integers</td><td><code>u8 u16 u32 u64 u128</code>, any width <code>uN</code>, <code>uint</code> (pointer-sized)</td></tr>
<tr><td>Floats</td><td><code>f32 f64</code>, <code>float</code> (always <code>f64</code>)</td></tr>
<tr><td>Other primitives</td><td><code>bool</code>, <code>rune</code>, <code>string</code>, <code>void</code>, <code>never</code>, <code>type</code></td></tr>
<tr><td>Arrays</td><td><code>[..]T</code> (dynamic), <code>[N]T</code> (fixed), <code>[]T</code> (view)</td></tr>
<tr><td>Prelude generics</td><td><code>?T</code> (option), <code>!T</code> / <code>T!E</code> (result), <code>ref(T)</code>, <code>range(T)</code></td></tr>
</tbody>
</table>
<p>Integer widths may be any size from 1 bit, such as <code>u3</code> or <code>i17</code>.</p>
<p>From the developer's point of view every built-in type is an ordinary record or variant with methods defined in the <a href="#prelude-and-std">prelude</a>. Operators, equality, interpolation, iteration, and casts on built-in types go through the same <a href="#interfaces">interfaces</a> as user types.</p>
<h3 id="numeric-conversions">Numeric conversions</h3>
<p>Only lossless conversions happen implicitly: to a wider integer of the same signedness, from unsigned to a wider signed integer (<code>u8</code> to <code>i16</code>), to a wider float, and from an integer to a float that represents every value exactly (<code>i16</code> to <code>f32</code>, <code>i32</code> to <code>f64</code>). Every other conversion uses <a href="#casting"><code>@cast</code></a>.</p>
<h3 id="arrays">Arrays</h3>
<p>There are three array types.</p>
<table>
<thead><tr><th>Type</th><th>Kind</th><th>Semantics</th></tr></thead>
<tbody>
<tr><td><code>[..]T</code></td><td>dynamic</td><td>Growable (<code>push</code>, <code>pop</code>). A handle to GC memory; assignment shares it.</td></tr>
<tr><td><code>[N]T</code></td><td>fixed</td><td>Exactly <code>N</code> elements. A value; assignment copies it. <code>N</code> is any compile-time expression.</td></tr>
<tr><td><code>[]T</code></td><td>view</td><td>A window into another array's memory. Fixed length, no <code>push</code>.</td></tr>
</tbody>
</table>
<p>An array literal with no result location is dynamic. A prefix pins the type, and parts of the prefix may be left out to be inferred:</p>
<CodeBlock code={`let xs = .{1, 2, 3}                   // [..]int
let bytes = [..]u8.{1, 2}             // [..]u8
let inferred = [..].{1}               // [..]int: element type inferred
let rgb: [3]u8 = .{255, 128, 0}       // [3]u8
let pair = [].{1, 2}                  // [2]int: length inferred
let ints = []int.{1, 2, 3}            // [3]int
let empty: [..]string = .{}           // empty collections need a type
let grid: [4][4]f32 = ...             // nested fixed arrays`} />
<p><code>.&#123;1&#125;</code> is a one-element array; <code>(1)</code> is just the number <code>1</code> in parentheses.</p>
<p>Views come only from slicing. <code>xs[a..b]</code> produces a <code>[]T</code> sharing the original memory; writes through a <code>var</code> view are visible in the original. Fixed and dynamic arrays convert to a view automatically when passed, so functions that only read or write elements take <code>[]T</code>:</p>
<CodeBlock code={`const sum = (values: []int): int {
    var total = 0
    for v in values => total = total + v
    total
}

sum(xs)
sum(rgb)
sum(xs[1..3])`} />
<p><code>xs[i]</code> returns the element and panics when <code>i</code> is out of bounds; <code>xs.get(i)</code> returns <code>?T</code>. A constant out-of-range index into a fixed array is a compile error.</p>
<h3 id="strings-1">Strings</h3>
<p>Strings are immutable UTF-8 values indexed by byte. <code>s.len()</code> counts bytes, <code>s[i]</code> is a <code>u8</code>, and <code>s[a..b]</code> is a substring that panics if it would split a character. <code>s.runes()</code> iterates over runes and <code>s.rune_count()</code> counts them. <code>+</code> concatenates strings; <code>std</code> provides a string builder for loops.</p>
<h3 id="option-and-result">Option and result</h3>
<p><code>?T</code> is either <code>some(value)</code> or <code>none</code>. <code>!T</code> is either <code>ok(value)</code> or <code>err(error)</code>, where the error type is inferred from the function body; <code>T!E</code> names the error type explicitly. Parentheses group when needed: <code>?(record &#123; a: int &#125;)</code>. See <a href="#errors">Errors</a>.</p>
<CodeBlock code={`let found: ?int = some(3)
let missing: ?int = none
const parse = (text: string): int!string => ...`} />
<h3 id="ranges">Ranges</h3>
<p><code>a..b</code> is half-open and <code>a..=b</code> is inclusive. Ranges are values of type <code>range(T)</code> and are iterable. Either end may be omitted in patterns and slices (<code>..5</code>, <code>3..</code>).</p>
<CodeBlock code={`for i in 0..10 => println("{i}")
let r: range(int) = 1..=5`} />
<h3 id="maps-and-sets">Maps and sets</h3>
<p>Maps and sets are standard library types, <code>std.map(K, V)</code> and <code>std.set(T)</code>, not built-in syntax. A map can be built from an array of key/value records, or from a record whose field names are the (string) keys. <code>m[k]</code> returns <code>?V</code>. Iteration order is unspecified.</p>
<CodeBlock code={`let ages = std.map(string, int).from(.{
    .{key = "ana", value = 31}
    .{key = "bo", value = 27}
})
let ana: ?int = ages["ana"]`} />
</section>
<section id="memory-model">
<h2 id="memory-model">Memory model</h2>
<h3 id="values-and-handles">Values and handles</h3>
<p>Records, variants, fixed arrays, and numbers are <strong>values</strong>: assignment and argument passing copy them. Strings are immutable values. Dynamic arrays, views, <code>ref(T)</code>, and standard-library collections are <strong>handles</strong> to garbage-collected memory: assignment shares the underlying data, and <code>.clone()</code> makes an independent copy.</p>
<CodeBlock code={`var a = point.{x = 1.0, y = 2.0}
var b = a
b.x = 9.0          // a.x is still 1.0

var xs = .{1, 2}
var ys = xs
ys.push(3)         // xs also sees 3`} />
<p>The compiler keeps values inline or on the stack unless they escape; values that escape are managed by the garbage collector. Recursive types are stored behind a GC pointer automatically while keeping value semantics.</p>
<h3 id="mutability-is-deep">Mutability is deep</h3>
<p>Mutability flows through the binding. Through a <code>let</code> or a plain parameter, nothing can be changed, including the contents of a dynamic array or <code>ref</code>. Copying a handle from an immutable binding into a <code>var</code> requires <code>.clone()</code>, so data reached through a <code>let</code> cannot change behind its back.</p>
<CodeBlock code={`let xs = .{1, 2, 3}
xs.push(4)          // error: xs is immutable
var ys = xs         // error: use xs.clone()
var zs = xs.clone() // fine`} />
<h3 id="var-parameters"><code>var</code> parameters</h3>
<p>A plain parameter is read-only. A <code>var</code> parameter is <em>in-out</em>: it refers to the caller's variable, so changes are visible to the caller. The argument must itself be mutable and is marked <code>var</code> at the call site. A method with a <code>var self</code> receiver is called without a marker.</p>
<CodeBlock code={`const bump = (var p: point) => p.x = p.x + 1

var q = point.{x = 0.0, y = 0.0}
bump(var q)                       // q.x is now 1.0`} />
<p>For a mutable local copy, shadow the parameter: <code>var p = p</code>.</p>
<h3 id="shared-references">Shared references</h3>
<p><code>ref(T)</code> is a garbage-collected, never-null handle to a shared value, created with <code>ref(value)</code>. Field access and method calls go through it automatically. Use it when two places must see the same mutable value.</p>
<CodeBlock code={`var shared = ref(point.{x = 0.0, y = 0.0})
var alias = shared
alias.x = 5.0                     // shared.x is 5.0`} />
<h3 id="stack-storage-with-local">Stack storage with <code>local</code></h3>
<p><code>local</code> guarantees that a value lives in its stack frame. Code that would make it escape, such as capture by an escaping closure, is a compile error. <code>local</code> applies only to fixed-size values: records, variants, and fixed arrays. It is an error on a dynamic array, view, string, or <code>ref</code>, with a hint to use a fixed array. Without <code>local</code>, the compiler may still place values on the stack; <code>local</code> makes it a guarantee.</p>
<CodeBlock code={`local var scratch: [256]u8 = ...
const checksum = (local data: [64]u8): u32 { ... }`} />
<p>A view of a <code>local</code> fixed array cannot escape either.</p>
<h3 id="moving-ownership">Moving ownership</h3>
<p>A <code>move</code> parameter or receiver consumes its argument: the caller's variable cannot be used afterwards. The call site marks it with <code>move</code>; method calls do not need the marker. A <code>move</code> parameter is owned, so the function may change it without <code>var</code>.</p>
<CodeBlock code={`const close (move self) = () { ... }
const consume = (move buf: [..]u8) { ... }

let f = std.fs.open(path)!
f.close()
f.read()              // error: f was moved by close

consume(move data)`} />
<p>Moves are checked conservatively:</p>
<ul>
<li>A variable moved on any path cannot be used after the paths join.</li>
<li>Moving an outer variable inside a loop is an error unless it is reassigned before the next iteration.</li>
<li>Reassigning a moved <code>var</code> makes it usable again.</li>
<li>A deferred consuming call (<code>defer f.close()</code>) moves at block exit, so <code>f</code> stays usable until then, but cannot be moved elsewhere after the <code>defer</code>.</li>
</ul>
<p>Ruka has no destructors and does not require resources to be consumed; <code>defer f.close()</code> is the convention for cleanup.</p>
<h3 id="qualifier-order">Qualifier order</h3>
<p>Qualifiers come before the name, storage and ownership first, then mutability: <code>local var buf</code>, <code>(local var buf: [64]u8)</code>, <code>(move self)</code>, <code>(const t: type)</code>. A named parameter puts <code>~</code> first: <code>~const t: type</code>. <code>move</code> and <code>var</code> never combine.</p>
</section>
<section id="operators">
<h2 id="operators">Operators</h2>
<p>From lowest to highest precedence:</p>
<table>
<thead><tr><th>Level</th><th>Operators</th><th>Associativity</th></tr></thead>
<tbody>
<tr><td>1</td><td><code>|&gt;</code></td><td>left</td></tr>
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
<tr><td>14</td><td><code>not</code> <code>-</code> (prefix)</td><td>prefix</td></tr>
<tr><td>15</td><td>call <code>f(x)</code>, field <code>x.f</code>, index <code>x[i]</code>, typed literal <code>T.&#123;…&#125;</code>, <code>?</code>, <code>!</code></td><td>postfix</td></tr>
</tbody>
</table>
<ul>
<li><code>and</code> and <code>or</code> short-circuit. <code>or</code> with an option on the left is the <a href="#errors">option fallback</a>.</li>
<li><code>not</code> is logical on <code>bool</code> and bitwise complement on integers.</li>
<li><code>x |&gt; f(y)</code> is <code>f(x, y)</code>; chains compose left to right.</li>
<li>Every operator dispatches through an interface method (see <a href="#operator-interfaces">Operator interfaces</a>), on built-in and user types alike.</li>
</ul>
<h3 id="integer-arithmetic">Integer arithmetic</h3>
<p>Integer overflow panics in every build mode. Wrapping arithmetic is explicit with <code>+%</code>, <code>-%</code>, and <code>*%</code>. Saturating and checked arithmetic are methods: <code>a.saturating_add(b)</code>, <code>a.checked_mul(b)</code> (returning <code>?T</code>).</p>
<p><code>/</code> truncates toward zero and <code>%</code> takes the sign of the dividend; division by zero panics. Floored modulo is <code>a.mod(b)</code>. Shifting by at least the bit width panics. <code>&gt;&gt;</code> is arithmetic on signed integers and logical on unsigned ones.</p>
<h3 id="assignment">Assignment</h3>
<p>Assignment is a statement, not an expression: <code>x = value</code> has no value, so <code>a = b = 0</code> and assignments inside conditions are errors. The target must be mutable: a <code>var</code>, or a field or element reached through one. There is no compound assignment; write <code>x = x + 1</code>.</p>
</section>
<section id="casting">
<h2 id="casting">Casting</h2>
<p><code>@cast(T, value)</code> converts <code>value</code> to <code>T</code>. The target may come from the result location instead: <code>let n: u8 = @cast(big)</code>. <code>@cast</code> calls the value's <code>cast</code> method from the <code>castable</code> interface. The prelude defines casts between numeric types; the compiler derives casts for structural conversions:</p>
<ul>
<li>a <a href="#extending-types">type copy</a> and its original</li>
<li>records whose public fields have the same names and types</li>
<li>a variant with tag values and its backing integer type</li>
</ul>
<p>Invalid casts are compile errors, reported through <code>@error</code>.</p>
</section>
<section id="blocks">
<h2 id="blocks">Blocks</h2>
<p><code>=&gt; expr</code> is a single-expression body; it may also hold a single statement such as an assignment, in which case its value is <code>void</code>. <code>&#123; … &#125;</code> is a block of statements whose value is its last expression. Both forms follow every construct that takes a body: functions, <code>if</code> and <code>else</code>, <code>while</code>, <code>for</code>, <code>match</code> arms, <code>catch</code>, and trailing functions. A block is itself an expression; a bare <code>&#123; … &#125;</code> inside a function is a scoping block.</p>
<CodeBlock code={`const double = (x: int): int => x * 2

const describe = (n: int): string {
    let kind = if n % 2 == 0 => "even" else => "odd"
    "{n} is {kind}"
}`} />
</section>
<section id="control-flow">
<h2 id="control-flow">Control flow</h2>
<h3 id="if">If</h3>
<p><code>if</code> is an expression. Each branch body is <code>=&gt; expr</code> or a block, and <code>else if</code> chains. Forms may be mixed per branch.</p>
<CodeBlock code={`let sign = if n > 0 => 1 else if n < 0 => -1 else => 0

if ready {
    start()
} else if waiting {
    wait()
} else => stop()`} />
<p>An <code>if</code> without <code>else</code> has type <code>void</code> and cannot be used as a value.</p>
<h3 id="while-and-for">While and for</h3>
<CodeBlock code={`var i = 0
while i < 10 {
    println("{i}")
    i = i + 1
}

for name in names => println(name)
for 0..3 => println("tick")       // no pattern: repeat`} />
<p><code>for</code> iterates anything <a href="#iteration">iterable</a>. The loop pattern is immutable unless written <code>var</code> (<code>for var x in xs</code>).</p>
<h3 id="pattern-conditions">Pattern conditions</h3>
<p><code>if</code>, <code>while</code>, and <code>for</code> accept refutable patterns:</p>
<ul>
<li><code>if pattern = expr</code> runs the branch only if the pattern matches, with its names in scope.</li>
<li><code>while pattern = expr</code> re-evaluates <code>expr</code> each iteration and stops at the first mismatch.</li>
<li><code>for pattern in iter</code> skips elements that don't match.</li>
</ul>
<CodeBlock code={`if some(name) = lookup(id) => println("hello, {name}") else => println("unknown")

while some(line) = stream.next() => process(line)

for ok(row) in rows => handle(row)`} />
<h3 id="labels-break-and-continue">Labels, break, and continue</h3>
<p><code>break</code> and <code>continue</code> apply to the innermost loop, or to a labelled loop. A label is a name and <code>:</code> before the loop. <code>break value</code> makes the loop produce a value: a loop that breaks with a value has type <code>?T</code>, which is <code>some(value)</code> when broken and <code>none</code> when the loop finishes normally. Other loops have type <code>void</code>.</p>
<CodeBlock code={`let first_negative = outer: for row in grid {
    for x in row {
        if x < 0 => break outer x
    }
}                                    // ?int`} />
<p>If the name after <code>break</code> is an enclosing loop's label, it is the label; otherwise it is the value.</p>
<h3 id="return">Return</h3>
<p><code>return value</code> exits the enclosing function. A bare <code>return</code> is allowed in functions returning <code>void</code>.</p>
<h3 id="defer-and-errdefer">Defer and errdefer</h3>
<p><code>defer expr</code> runs <code>expr</code> when the enclosing block exits, whether by reaching its end, <code>return</code>, <code>break</code>, or <code>?</code>. Multiple defers run in reverse order. <code>errdefer expr</code> runs only when the function is returning an error; <code>errdefer e =&gt; …</code> binds the error.</p>
<CodeBlock code={`const save = (path: string, data: string): !void {
    let file = std.fs.create(path)?
    defer file.close()
    errdefer std.fs.remove(path)
    file.write(data)?
}`} />
<p>Deferred expressions see variables as they are when the block exits.</p>
</section>
<section id="patterns">
<h2 id="patterns">Patterns</h2>
<p>Patterns appear in declarations, parameters, <code>match</code> arms, <code>for</code> loops, and pattern conditions. The same forms are used everywhere; whether a pattern is <em>refutable</em> (may fail to match) decides where it is allowed.</p>
<table>
<thead><tr><th>Form</th><th>Example</th><th>Refutable</th></tr></thead>
<tbody>
<tr><td>Name</td><td><code>x</code>, <code>var x</code>, <code>local x</code></td><td>no</td></tr>
<tr><td>Wildcard</td><td><code>_</code></td><td>no</td></tr>
<tr><td>Record</td><td><code>.&#123;x, y&#125;</code>, <code>.&#123;x as px&#125;</code></td><td>no</td></tr>
<tr><td>Fixed array</td><td><code>.&#123;a, b&#125;</code></td><td>no</td></tr>
<tr><td>Dynamic array</td><td><code>.&#123;first, second&#125;</code></td><td>no (each name is <code>?T</code>)</td></tr>
<tr><td>Literal</td><td><code>0</code>, <code>"yes"</code>, <code>'a'</code></td><td>yes</td></tr>
<tr><td>Range</td><td><code>1..=9</code>, <code>..0</code>, <code>100..</code></td><td>yes</td></tr>
<tr><td>Variant</td><td><code>some(x)</code>, <code>none</code>, <code>rect(.&#123;w, h&#125;)</code>, <code>rect</code></td><td>yes</td></tr>
<tr><td>Alternatives</td><td><code>'a' or 'e'</code></td><td>yes</td></tr>
<tr><td>Binding</td><td><code>some(n) as opt</code></td><td>as the left side</td></tr>
</tbody>
</table>
<p>Patterns never carry type annotations; annotate the whole declaration instead: <code>let .&#123;x, y&#125;: point = …</code>.</p>
<h3 id="destructuring">Destructuring</h3>
<p><code>.&#123; … &#125;</code> destructures records and arrays:</p>
<ul>
<li><strong>Records:</strong> names select fields by name, in any order. Fields not named are ignored.</li>
<li><strong>Fixed arrays:</strong> names bind elements in order. More names than the length is a compile error; fewer is fine.</li>
<li><strong>Dynamic arrays and views:</strong> names bind elements in order, each as <code>?T</code>. Names past the end are <code>none</code>.</li>
</ul>
<CodeBlock code={`let .{x, y} = p
let .{y as py} = p                    // rename
let .{origin as .{x, y}} = segment    // nested
let .{r, g} = rgb                     // first two of a [3]u8
let .{first, second} = xs             // ?int, ?int
let .{quot, rem} = divmod(7, 2)`} />
<h3 id="as"><code>as</code></h3>
<p><code>A as B</code> matches the value against <code>A</code>, then matches the same value against <code>B</code>. It works like a reversed assignment. A bare name on the left of <code>as</code> is not bound itself; names inside either side are. So <code>x as px</code> binds <code>px</code> (a rename inside a record pattern), <code>origin as .&#123;x, y&#125;</code> binds <code>x</code> and <code>y</code>, and <code>some(n) as opt</code> binds both <code>n</code> and <code>opt</code>.</p>
<h3 id="alternatives-wildcards-and-guards">Alternatives, wildcards, and guards</h3>
<p><code>or</code> separates alternatives; each alternative must bind the same names. <code>_</code> matches anything. A variant tag written without a payload pattern matches regardless of the payload.</p>
<h3 id="mutability-in-patterns">Mutability in patterns</h3>
<p>Names bound by a pattern are immutable unless written <code>var</code>. <code>var .&#123;a, b&#125; = pair</code> makes every name mutable; <code>let .&#123;var a, b&#125; = pair</code> makes only <code>a</code> mutable. <code>local</code> may also appear per name.</p>
</section>
<section id="match">
<h2 id="match">Match</h2>
<p><code>match value &#123; … &#125;</code> dispatches on a value. Each arm is a pattern, an optional guard, and a body (<code>=&gt; expr</code> or a block). <code>else</code> is a catch-all arm. Match is an expression; every arm must produce the same type, and the arms together must be exhaustive.</p>
<CodeBlock code={`let label = match c {
    'a' or 'e' or 'i' or 'o' or 'u' => "vowel"
    'a'..='z' => "consonant"
    n if n == ' ' or n == '\\t' => "space"
    else => "other"
}`} />
<p>In an arm, everything before <code>if</code> is pattern syntax and everything between <code>if</code> and the body is an ordinary expression; the same word <code>or</code> is pattern alternation before the <code>if</code> and logical <em>or</em> after it. A guard applies to all alternatives of its arm.</p>
</section>
<section id="functions">
<h2 id="functions">Functions</h2>
<p>A function literal is a parameter list, an optional return type after <code>:</code>, and a body:</p>
<CodeBlock code={`const add = (a: int, b: int): int => a + b

const greet = (name: string) {
    let message = "hello, {name}"
    println(message)
}`} />
<p><code>-&gt;</code> appears only in function <em>types</em>: <code>(int, int) -&gt; int</code>.</p>
<h3 id="parameters">Parameters</h3>
<p>Parameter types are inferred from the function's call sites within the same file, and each parameter must have one type across all calls. A public (non-<code>private</code>) function's parameters must be annotated unless calls in its own file determine them, so a file's API never depends on its users. Return types are inferred from the body; recursion may need an annotation.</p>
<p>Parameters are read-only unless qualified: <code>var</code> (in-out), <code>move</code> (consumed), <code>local</code> (stack-guaranteed), or <code>const</code> (compile-time). See <a href="#memory-model">Memory model</a> and <a href="#compile-time-evaluation">Compile-time evaluation</a>.</p>
<h3 id="named-parameters">Named parameters</h3>
<p>A parameter declared with <code>~</code> is named. Named arguments are passed as <code>name = value</code>, after the positional arguments and in any order. Arguments fill positional parameters first; once those are filled, a bare name matching a named parameter is shorthand for <code>name = name</code>.</p>
<CodeBlock code={`const greet = (message: string, ~name: string): string => "{message}, {name}!"

let name = "Ruka"
greet("Hello", name = "World")
greet("Hello", name)                 // shorthand`} />
<p>A named parameter of type <code>?T</code> is optional: omitted, it is <code>none</code>; given a plain value, the value is wrapped in <code>some</code>. There are no other default values.</p>
<CodeBlock code={`const label = (~name: string, ~title: ?string): string =>
    if some(t) = title => "{t} {name}" else => name

label(name = "Ruka")
label(name = "Ruka", title = "Dr.")`} />
<h3 id="trailing-functions">Trailing functions</h3>
<p>The final function-typed argument may be written after the call's parentheses. A trailing function with no parameters may be written as a bare block.</p>
<CodeBlock code={`let doubled = xs.map() (x) => x * 2

xs.each() (x) {
    println("{x}")
}

timed() {
    heavy_work()
}`} />
<p>The call's own <code>()</code> is always required. In the condition or iterator of <code>if</code>, <code>while</code>, <code>for</code>, and <code>match</code>, a <code>&#123;</code> always starts the body; wrap a call in parentheses to pass it a trailing block there.</p>
<h3 id="function-types">Function types</h3>
<p>A function type lists parameter types and the return type. Named parameters keep their labels because they are part of how the function is called.</p>
<CodeBlock code={`const apply = (f: (int) -> int, x: int): int => f(x)
const join: ([]string, ~sep: string) -> string = ...`} />
<p>Ruka has no overloading (one name, one function) and no variadic parameters (pass an array).</p>
</section>
<section id="closures">
<h2 id="closures">Closures</h2>
<p>A closure is a function value that refers to variables from an enclosing scope. Captures are by reference: the closure sees and may change the variable, which moves to the GC heap if the closure escapes. An escaping closure may not capture <code>local</code> variables or <code>var</code> (in-out) parameters. Prefixing a closure with <code>move</code> transfers ownership of what it captures.</p>
<CodeBlock code={`const make_counter = (): () -> int {
    var n = 0
    () {
        n = n + 1
        n
    }
}

let counter = make_counter()
counter()     // 1
counter()     // 2

let cleanup = move () => file.close()`} />
</section>
<section id="records">
<h2 id="records">Records</h2>
<p>A record is a fixed set of named, typed fields. Fields may have compile-time default values and may be <code>private</code>. A record definition lists only fields; methods and associated functions are declared separately.</p>
<CodeBlock code={`const config = record {
    width: u32 = 800
    height: u32 = 600
    title: string
    private retries: int = 3
}`} />
<p><code>record &#123;&#125;</code> with no fields is an error; files are Ruka's namespaces, and <code>void</code> is the empty type.</p>
<h3 id="building-records">Building records</h3>
<p>A record literal names its fields in any order. With a type prefix it is <code>config.&#123;…&#125;</code>; without one, its type comes from the result location. Fields with defaults may be omitted.</p>
<CodeBlock code={`let c = config.{title = "app"}
let p: point = .{y = 2.0, x = 1.0}`} />
<p>Shorthand <code>.&#123;x, y&#125;</code> uses local variables whose names match the fields, and may be mixed with <code>name = value</code>:</p>
<CodeBlock code={`const new (point) = (x: f64, y: f64): point => .{x, y}
let p: point = .{x, y = 0.0}`} />
<p>Another file may build a record literally only if every private field has a default; otherwise it must use a public associated function.</p>
<h3 id="inline-records">Inline records</h3>
<p>A record type may be written inline wherever a type is expected. Inline records with the same field names and types are the same type, which makes them suited to grouping values and to multiple returns. A named record is always its own type, distinct from any inline record; converting between them uses <code>@cast</code>. Methods are never attached to inline records.</p>
<CodeBlock code={`const divmod = (a: int, b: int): record { quot: int, rem: int } {
    let quot = a / b
    let rem = a % b
    .{quot, rem}
}

let .{quot, rem} = divmod(7, 2)`} />
</section>
<section id="variants">
<h2 id="variants">Variants</h2>
<p>A variant (tagged union) is a fixed set of tags, each with an optional payload type. A tag without a payload has payload type <code>void</code>.</p>
<CodeBlock code={`const shape = variant {
    circle: f64
    rect: record { w: f64, h: f64 }
    empty
}`} />
<p>A tag is constructed like a call, <code>circle(2.0)</code>, or written bare when it has no payload, <code>empty</code>. A record payload is an ordinary record literal: <code>rect(.&#123;w = 2.0, h = 3.0&#125;)</code>. The tag resolves against the result location; <code>shape.circle(2.0)</code> names the type explicitly.</p>
<CodeBlock code={`const area = (s: shape): f64 => match s {
    circle(r) => 3.14159 * r * r
    rect(.{w, h}) => w * h
    empty => 0.0
}`} />
<h3 id="tag-values">Tag values</h3>
<p>A variant whose tags have no payloads may declare a backing integer type and give each tag a value. <code>@cast</code> converts between the variant and the integer; casting an integer to the variant is checked.</p>
<CodeBlock code={`const opcode = variant(u8) {
    load = 0x01
    store = 0x02
    halt = 0xFF
}

let byte: u8 = @cast(opcode.halt)`} />
</section>
<section id="methods-and-associated-functions">
<h2 id="methods-and-associated-functions">Methods and associated functions</h2>
<p>Behaviour is attached to a type with a <em>receiver clause</em> between the declaration's name and <code>=</code>:</p>
<ul>
<li><code>const name (self) = …</code> declares a <strong>method</strong>, called as <code>value.name(…)</code>.</li>
<li><code>const name (var self) = …</code> declares a method that may change its receiver.</li>
<li><code>const name (move self) = …</code> declares a method that consumes its receiver.</li>
<li><code>const name (point) = …</code> declares an <strong>associated function or constant</strong> on <code>point</code>, used as <code>point.name</code>.</li>
</ul>
<CodeBlock code={`const point = record { x: f64, y: f64 }

const origin (point) = point.{x = 0.0, y = 0.0}
const new (point) = (x: f64, y: f64): point => .{x, y}

const length (self) = (): f64 => (self.x * self.x + self.y * self.y).sqrt()

const scale (var self) = (factor: f64) {
    self.x = self.x * factor
    self.y = self.y * factor
}`} />
<p>Methods and associated functions must be declared in the same scope as their type: its file, or the body of the function that builds it. The type of <code>self</code> is inferred from how it is used, among the types in that scope; when more than one type (or none) fits, write it: <code>(self: point)</code>.</p>
<p>The terms used in this document: <strong>fields</strong> are a record's runtime data, <strong>methods</strong> take <code>self</code>, and <strong>associated functions</strong> and <strong>associated constants</strong> belong to a type without <code>self</code>.</p>
<h3 id="method-values">Method values</h3>
<p><code>p.length</code> without a call is a bound function value of type <code>() -&gt; f64</code>. <code>point.length</code> is the unbound function, taking the receiver as its first argument.</p>
<CodeBlock code={`let lengths = points.map(point.length)`} />
<h3 id="extending-types">Extending types</h3>
<p>A type from another file, or a built-in type, is extended by naming it in your file. <code>const meters = f64</code> is an alias, the same type as <code>f64</code>, until the file attaches a method or associated function to <code>meters</code>. Then <code>meters</code> becomes a distinct type (a <em>copy</em>) with the same data. A copy keeps every method, associated function, and operator of the original and adds its own. Converting between a copy and its original uses <code>@cast</code> and costs nothing at runtime.</p>
<CodeBlock code={`const meters = f64
const to_feet (self) = (): f64 => @cast(f64, self) * 3.28084`} />
<p>Redefining something a copy inherited requires <code>override</code>, which stands in for <code>const</code>. Using <code>override</code> when nothing is inherited is an error, and <code>private override</code> is not allowed.</p>
<CodeBlock code={`override format (self) = (): string => "{@cast(f64, self)} m"`} />
<h3 id="files-as-types">Files as types</h3>
<p>By convention a file defines its main type as <code>t</code>, alongside its methods and associated functions, and is used through the import:</p>
<CodeBlock code={`// vector.ruka
const t = record { x: f64, y: f64 }
const new (t) = (x: f64, y: f64): t => .{x, y}
const length (self) = (): f64 => (self.x * self.x + self.y * self.y).sqrt()`} />
<CodeBlock code={`// main.ruka
const vector = @import("vector.ruka")

const main = () {
    let v = vector.new(3.0, 4.0)
    println("{v.length()}")
}`} />
</section>
<section id="interfaces">
<h2 id="interfaces">Interfaces</h2>
<p>An interface lists method signatures. A type <em>satisfies</em> an interface when its methods match; no declaration is needed. <code>@satisfies(point, shape)</code> in a type's file checks it at the definition, which gives clearer errors.</p>
<CodeBlock code={`const shape = interface {
    area(self): () -> f64
    perimeter(self): () -> f64
}`} />
<p>Interfaces list only methods taking <code>self</code>. An interface may embed others by name, and constraints may combine interfaces with <code>and</code>:</p>
<CodeBlock code={`const drawable = interface {
    shape
    draw(self): (ref(canvas)) -> void
}`} />
<h3 id="static-and-dynamic-use">Static and dynamic use</h3>
<p>An interface used as the type of a <code>const</code> type parameter is a <strong>constraint</strong>: the function is compiled separately for each type, with static dispatch.</p>
<CodeBlock code={`const total_area = (const t: shape, items: []t): f64 {
    var total = 0.0
    for item in items => total = total + item.area()
    total
}`} />
<p>An interface used as an ordinary type is a <strong>runtime value</strong> carrying a method table, so values of different types can be mixed:</p>
<CodeBlock code={`const describe_all = (items: []shape) {
    for item in items => println("{item.area()}")
}

let shapes: [..]shape = .{circle_a, square_b}`} />
<h3 id="built-in-interfaces">Built-in interfaces</h3>
<p>The prelude defines the interfaces the language itself uses:</p>
<table>
<thead><tr><th>Interface</th><th>Method</th><th>Used by</th></tr></thead>
<tbody>
<tr><td><code>printable</code></td><td><code>format(self): () -&gt; string</code></td><td>string interpolation, <code>print</code>, <code>println</code></td></tr>
<tr><td><code>equatable</code></td><td><code>eq(self): (other) -&gt; bool</code></td><td><code>==</code>, <code>!=</code></td></tr>
<tr><td><code>comparable</code></td><td><code>compare(self): (other) -&gt; ordering</code></td><td><code>&lt;</code>, <code>&lt;=</code>, <code>&gt;</code>, <code>&gt;=</code></td></tr>
<tr><td><code>castable</code></td><td><code>cast(self): (const t: type) -&gt; t</code></td><td><code>@cast</code></td></tr>
<tr><td><code>iterable(item)</code></td><td><code>iter(self): () -&gt; iterator(item)</code></td><td><code>for</code></td></tr>
<tr><td><code>iterator(item)</code></td><td><code>next(var self): () -&gt; ?item</code></td><td><code>for</code></td></tr>
</tbody>
</table>
<p><code>ordering</code> is the prelude variant <code>less</code>, <code>equal</code>, <code>greater</code>.</p>
<h4 id="operator-interfaces">Operator interfaces</h4>
<table>
<thead><tr><th>Operators</th><th>Methods</th></tr></thead>
<tbody>
<tr><td><code>+ - * / % **</code> and prefix <code>-</code></td><td><code>add sub mul div rem pow neg</code></td></tr>
<tr><td><code>+% -% *%</code></td><td><code>wrapping_add wrapping_sub wrapping_mul</code></td></tr>
<tr><td><code>&amp; | ^ &lt;&lt; &gt;&gt;</code> and integer <code>not</code></td><td><code>bit_and bit_or bit_xor shl shr bit_not</code></td></tr>
<tr><td><code>x[i]</code>, <code>x[i] = v</code></td><td><code>index set_index</code></td></tr>
</tbody>
</table>
<p>Each operator method belongs to its own interface, named as an adjective: <code>addable</code>, <code>subtractable</code>, <code>indexable</code>, and so on.</p>
<h3 id="derived-methods">Derived methods</h3>
<p>When a type's file does not define <code>eq</code> or <code>format</code>, the compiler derives them from the type's data:</p>
<ul>
<li>Derived <code>eq</code> compares field by field; arrays compare element-wise and <code>ref</code> fields compare by identity. A type with function fields gets no derived <code>eq</code>, and using <code>==</code> on it is an error asking you to write one.</li>
<li>Derived <code>format</code> prints the runtime data, such as <code>point.&#123;x = 1.0, y = 2.0&#125;</code>, <code>circle(2.0)</code>, or <code>.&#123;1, 2, 3&#125;</code>. Function fields print as <code>&lt;fn&gt;</code>, and private fields print as <code>..</code> outside the type's file.</li>
</ul>
<p><code>compare</code> is never derived. Type copies keep their original's derived methods.</p>
<h3 id="iteration">Iteration</h3>
<p><code>for x in c</code> calls <code>c.iter()</code> once (unless <code>c</code> is already an iterator), then <code>next()</code> until it returns <code>none</code>. Collections are not changed by being iterated.</p>
</section>
<section id="errors">
<h2 id="errors">Errors</h2>
<p>Ruka has no exceptions. A function that can fail returns <code>!T</code>, which holds either <code>ok(value)</code> or <code>err(error)</code>. The error type can be any type; for <code>!T</code> it is inferred from the body, and every error the body produces must have the same type. <code>T!E</code> states it explicitly.</p>
<CodeBlock code={`const parse_port = (text: string): !u16 {
    let n = text.parse_int()?
    if n < 1 or n > 65535 => return err("port out of range: {n}")
    ok(@cast(n))
}`} />
<h3 id="propagation">Propagation</h3>
<p>Postfix <code>?</code> unwraps a value or returns early: from a <code>!T</code> it returns the <code>err</code>, and from a <code>?T</code> it returns <code>none</code> (in a function returning an option). When the caller's error type differs, <code>?</code> converts the error through its <code>cast</code> method; if there is no conversion it is a compile error suggesting <code>catch</code>.</p>
<CodeBlock code={`let text = std.fs.open(path)?.read_all()?`} />
<h3 id="fallbacks">Fallbacks</h3>
<p><code>opt or fallback</code> gives a fallback for an option; the right side is evaluated only on <code>none</code>. <code>res catch e =&gt; …</code> (or <code>catch e &#123; … &#125;</code>, or <code>catch =&gt; …</code> without binding the error) handles a result.</p>
<CodeBlock code={`let port = config.find("port") or 8080
let n = parse_port(text) catch e {
    println("bad port: {e}")
    8080
}`} />
<p><code>return</code>, <code>break</code>, <code>continue</code>, and <code>@panic(…)</code> are expressions of type <code>never</code>, which fits any type, so they can be used as fallbacks:</p>
<CodeBlock code={`let line = lines.next() or return
let value = parse(s) catch => continue`} />
<h3 id="unwrapping">Unwrapping</h3>
<p>Postfix <code>!</code> unwraps an option or result and panics on <code>none</code> or <code>err</code>: <code>opt!</code>, <code>res!</code>.</p>
<h3 id="panics">Panics</h3>
<p>A panic (overflow, out-of-bounds index, failed <code>!</code>, division by zero, <code>@panic("…")</code>) prints its message and a stack trace and exits the program with a non-zero code. Panics cannot be caught and do not run <code>defer</code>s. Expected failures should be results; panics are for bugs.</p>
</section>
<section id="type-inference">
<h2 id="type-inference">Type inference</h2>
<p>Inference works from two directions: from how a value is used, and from its <strong>result location</strong>, the type expected where the value ends up (a declaration's annotation, a parameter's type, a field, a return type).</p>
<ul>
<li>A literal, record literal, or variant tag takes its type from the result location.</li>
<li>A local's type may be determined by any later use in the same function: <code>var xs = .&#123;&#125;</code> followed by <code>xs.push(1)</code> makes <code>xs</code> a <code>[..]int</code>.</li>
<li>Parameter types come from call sites in the same file.</li>
<li>The compiler never searches scope for "some type with these fields". If nothing determines a type, it is an error asking for an annotation, and the error says what to write.</li>
</ul>
<CodeBlock code={`const make = (): point => .{x = 0.0, y = 0.0}   // typed by the return type
let ys: [..]i32 = .{}                           // typed by the annotation`} />
<h3 id="inferred-compile-time-arguments">Inferred compile-time arguments</h3>
<p>A <code>const</code> argument may be left out when the other arguments or the result location determine it. The remaining arguments fill the other parameters in order. Passing it explicitly forces it.</p>
<CodeBlock code={`const max = (const t: comparable, a: t, b: t): t => if a > b => a else => b
const empty = (const t: type): [..]t => .{}

max(4, 9)                 // t = int
max(f64, 4, 9)            // t = f64
let xs: [..]i32 = empty() // t = i32`} />
<h3 id="lazy-analysis">Lazy analysis</h3>
<p>Only declarations reachable from <code>main</code>, tests, or a package's public API are fully analysed. Unreferenced declarations are parsed and produce an "unused" warning.</p>
</section>
<section id="compile-time-evaluation">
<h2 id="compile-time-evaluation">Compile-time evaluation</h2>
<p>Ruka has a compile-time interpreter. <code>const</code> declarations, <code>const</code> parameters, and code they call run at compile time. Types, functions, and imported files are compile-time values.</p>
<h3 id="compile-time-code">Compile-time code</h3>
<p>A <code>const</code> initialiser runs at compile time, including blocks, loops, and function calls. Code that runs at compile time uses <code>let</code>, <code>var</code>, <code>if</code>, and <code>for</code> normally.</p>
<CodeBlock code={`const squares = {
    var table: [..]int = .{}
    for i in 0..16 => table.push(i * i)
    table
}`} />
<p>Compile-time code may run any Ruka code, and may read files and list directories within the package (<code>@read_file</code>, <code>@list_dir</code>, <code>@embed</code>). The compiler records every path read and rebuilds when they change. It may not write files, use the network, read clocks, or generate random numbers. A configurable step limit stops runaway evaluation.</p>
<h3 id="generics">Generics</h3>
<p>A <code>const</code> parameter makes a function generic. Each distinct set of compile-time arguments produces a separate compiled function.</p>
<CodeBlock code={`const swap = (const t: type, var a: t, var b: t) {
    let tmp = a
    a = b
    b = tmp
}`} />
<p>The annotation of a <code>const</code> parameter may be omitted when its use determines it; in <code>(const t, x: t)</code>, <code>t</code> is a <code>type</code>.</p>
<h3 id="building-types">Building types</h3>
<p>A function that returns <code>type</code> builds types. A type builder declares the type and its methods in its own body and returns the type, so all per-argument work happens at compile time.</p>
<CodeBlock code={`const list = (const t: type): type {
    const list = record {
        items: [..]t
        private count: uint = 0
    }

    const empty (list) = (): list => .{items = .{}}

    const push (var self) = (item: t) {
        self.items.push(item)
        self.count = self.count + 1
    }

    list
}

let numbers: list(int) = list(int).empty()`} />
<p>Compile-time calls are cached by their arguments, so <code>list(int)</code> is the same type everywhere. Type builders must be deterministic. A call returning a type may be used directly as an annotation.</p>
<h3 id="const-if-and-const-for"><code>const if</code> and <code>const for</code></h3>
<p>Inside runtime code, <code>const if</code> evaluates its condition at compile time and compiles only the taken branch, and <code>const for</code> runs at compile time and copies its body once per item, so each iteration may work with a different type. A plain <code>if</code> or <code>for</code> is always runtime and type-checks every branch on every target.</p>
<CodeBlock code={`const to_text = (const t: type, value: t): string {
    var out = ""
    const if record_info(info) = @type_info(t) {
        const for field in info.fields {
            out = out + "{field.name} = {@field(value, field.name)} "
        }
    } else {
        out = "{value}"
    }
    out
}`} />
<h3 id="reflection">Reflection</h3>
<p><code>@type_of(e)</code> gives the type of an expression. <code>@type_info(t)</code> returns a variant describing a type (record, variant, interface, integer, array, …), and <code>@type(info)</code> builds a type from such a description. <code>@field(value, name)</code> reads or writes a field by a compile-time name. There is no runtime reflection.</p>
<h3 id="compile-errors">Compile errors</h3>
<p><code>@error("message")</code> reports a compile error from compile-time code. Builtins such as <code>@cast</code> report their own checks the same way.</p>
</section>
<section id="files-imports-and-packages">
<h2 id="files-imports-and-packages">Files, imports, and packages</h2>
<p>A file is a record of its compile-time declarations. <code>@import("path")</code> returns that record, relative to the importing file. Destructuring brings names into scope.</p>
<CodeBlock code={`const math = @import("math.ruka")
const .{clamp, lerp} = @import("math.ruka")`} />
<p>Files may import each other in cycles; only a definition that depends on itself is an error.</p>
<h3 id="packages">Packages</h3>
<p>A package is a directory with a <code>package.ruka</code> manifest, a compile-time record literal:</p>
<CodeBlock code={`.{
    name = "shapes"
    version = "0.1.0"
    dependencies = .{
        .{name = "geometry", version = "1.2"}
    }
}`} />
<p>A library's entry file is <code>src/lib.ruka</code>; an executable's is <code>src/main.ruka</code>. A package may have both, plus extra executables in <code>src/bin/</code>. Other packages can only <code>@import("shapes")</code>, which returns <code>lib.ruka</code>'s public declarations; files within a package import each other by relative path.</p>
<p><code>main</code> returns <code>void</code> or <code>!void</code>. An error returned from <code>main</code> is printed and the program exits with code 1.</p>
<p>Packages are managed with the <code>ruka</code> tool: <code>ruka new</code>, <code>ruka add</code>, <code>ruka build</code>, <code>ruka run</code>, <code>ruka test</code>.</p>
</section>
<section id="tests">
<h2 id="tests">Tests</h2>
<p>A test is a description and a block. Tests are compiled only in debug and test builds, and can use the file's private declarations.</p>
<CodeBlock code={`const add = (a: int, b: int): int => a + b

test "add combines two numbers" {
    std.testing.expect_eq(add(1, 2), 3)
    std.testing.expect_eq(add(0, 0), 0)
}`} />
</section>
<section id="builtin-reference">
<h2 id="builtin-reference">Builtin reference</h2>
<table>
<thead><tr><th>Builtin</th><th>Purpose</th></tr></thead>
<tbody>
<tr><td><code>@import(path)</code></td><td>Import a file or package.</td></tr>
<tr><td><code>@cast(T, value)</code></td><td>Convert a value; <code>T</code> may come from the result location.</td></tr>
<tr><td><code>@type_of(e)</code></td><td>The type of an expression.</td></tr>
<tr><td><code>@type_info(t)</code></td><td>A description of a type.</td></tr>
<tr><td><code>@type(info)</code></td><td>Build a type from a description.</td></tr>
<tr><td><code>@field(value, name)</code></td><td>Read or write a field by compile-time name.</td></tr>
<tr><td><code>@satisfies(t, interface)</code></td><td>Check at compile time that a type satisfies an interface.</td></tr>
<tr><td><code>@error(message)</code></td><td>Report a compile error.</td></tr>
<tr><td><code>@panic(message)</code></td><td>Panic at runtime.</td></tr>
<tr><td><code>@embed(path)</code></td><td>A file's contents as a compile-time string.</td></tr>
<tr><td><code>@read_file(path)</code></td><td>Read a file at compile time.</td></tr>
<tr><td><code>@list_dir(path)</code></td><td>List a directory at compile time.</td></tr>
<tr><td><code>@target()</code></td><td>The target's operating system and architecture.</td></tr>
<tr><td><code>@size_of(t)</code>, <code>@align_of(t)</code></td><td>Size and alignment of a type.</td></tr>
<tr><td><code>@location()</code></td><td>The current file and line.</td></tr>
</tbody>
</table>
</section>
<section id="prelude-and-std">
<h2 id="prelude-and-std">Prelude and std</h2>
<p>The <strong>prelude</strong> is Ruka source shipped with the compiler and available in every file without importing. It contains the built-in types and their methods (<code>x.sqrt()</code>, <code>n.abs()</code>, <code>a.min(b)</code>, <code>s.trim()</code>, …), <code>?T</code> with <code>some</code>/<code>none</code>, <code>!T</code> with <code>ok</code>/<code>err</code>, <code>ref</code>, <code>range</code>, <code>ordering</code>, the <a href="#built-in-interfaces">built-in interfaces</a>, and <code>print</code> and <code>println</code>.</p>
<p>The <strong>standard library</strong> is always available as <code>std</code> (it may be shadowed). It holds everything else, including <code>std.io</code>, <code>std.math</code> (constants such as <code>pi</code>, random numbers), <code>std.map</code>, <code>std.set</code>, <code>std.fs</code>, and <code>std.testing</code>. Other packages must be imported.</p>
</section>
<section id="future-extensions">
<h2 id="future-extensions">Future extensions</h2>
<p>Two extensions are planned on top of the base language and are not part of this specification:</p>
<ul>
<li><strong>Web:</strong> an HTML-focused component framework in the style of Svelte, with components declared and instantiated using Ruka syntax.</li>
<li><strong>Hardware description:</strong> components written in Ruka syntax, instantiated like UI components, and synthesised for FPGAs by a bundled tool. Software running on a board such as the Xilinx Zynq would load the hardware, send it inputs, and wait on its outputs from ordinary Ruka functions.</li>
</ul>
<p>The base language keeps these possible through compile-time evaluation, arbitrary-width integers, and variants with backing integer types.</p>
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

	h4 {
		font-size: var(--fs-sm);
		font-weight: 600;
		margin-top: 20px;
		margin-bottom: 8px;
	}

	ul {
		margin: 0 0 16px 24px;
		color: var(--fg);
		max-width: 70ch;
	}

	li + li {
		margin-top: 4px;
	}
</style>
