<script lang="ts">
	import ExampleViewer from "$lib/components/ExampleViewer.svelte";
	import CodeBlock from "$lib/components/ui/codeBlock.svelte";
	import { Button } from "$lib/components/ui";
	import { examples } from "$lib/examples";

	const snippets = {
		inference: `\
let name = "Ruka"
let answer = 42
var scores: [..]int = .{}
scores.push(answer)            // [..]int, from the annotation`,

		expressions: `\
let label = if score >= 60 => "pass" else => "fail"

let grade = match score {
    90..=100 => "A"
    80..=89 => "B"
    else => "C"
}`,

		control: `\
const fill = (var buf: [..]u8, byte: u8) {   // in-out parameter
    buf.push(byte)
}

local var scratch: [64]u8 = ...              // guaranteed on the stack
const close (move self) = () { ... }         // consumes its receiver
const table = build_table()                  // evaluated at compile time`,

		interfaces: `\
const shape = interface {
    area(self): () -> f64
    perimeter(self): () -> f64
}

const describe = (s: shape) {
    println("area = {s.area()}")
}`,

		patterns: `\
let .{x, y} = point                  // record destructuring
let .{quot, rem} = divmod(7, 2)

if some(name) = lookup(id) {
    println("hello, {name}")
}

for ok(row) in rows => handle(row)   // non-matching rows are skipped`,

		testing: `\
const add = (a: int, b: int): int => a + b

test "add combines two numbers" {
    std.testing.expect_eq(add(1, 2), 3)
    std.testing.expect_eq(add(0, 0), 0)
}`
	};
</script>

<svelte:head><title>Home 💐 Ruka Programming Langauge</title></svelte:head>

<section class="landing">
	<header class="hero">
		<h1 class="hero-title">
			A small language; fun by <em>default</em>.
		</h1>
		<p class="hero-lede">
			Ruka is an opinionated language focused on simplicity and useability, opt in to fine
			control when needed. Write what you mean; let the compiler fill in the rest.
		</p>
		<div class="hero-actions">
			<Button variant="primary" href="/reference">Read the reference</Button>
			<Button variant="ghost" href="/grammar">Browse the grammar</Button>
		</div>
	</header>

	<section class="examples" aria-labelledby="examples-heading">
		<h2 id="examples-heading" class="section-title">A taste</h2>
		<p class="section-lede">Pick an example to see the program and what it prints.</p>
		<ExampleViewer height="400px" {examples} />
	</section>

	<section class="overview" aria-labelledby="overview-heading">
		<h2 id="overview-heading" class="section-title">The language, briefly.</h2>
		<p class="section-lede">A few features that shape how Ruka feels to write.</p>

		<div class="features">
			<div class="feature">
				<div class="feature-meta">
					<h3 class="feature-title">Inference-first types</h3>
					<p class="feature-desc">
						Ruka is statically typed throughout. Type annotations are only required when
						inference needs a nudge — in practice, most code is annotation-free.
					</p>
				</div>
				<div class="feature-code"><CodeBlock code={snippets.inference} /></div>
			</div>

			<div class="feature">
				<div class="feature-meta">
					<h3 class="feature-title">Expression-based</h3>
					<p class="feature-desc">
						<code>if</code>, <code>match</code>, loops and blocks all produce values. The
						same forms work everywhere an expression is expected.
					</p>
				</div>
				<div class="feature-code"><CodeBlock code={snippets.expressions} /></div>
			</div>

			<div class="feature">
				<div class="feature-meta">
					<h3 class="feature-title">Opt-in control</h3>
					<p class="feature-desc">
						Values are garbage collected and immutable by default. One keyword each opts
						into mutation (<code>var</code>), stack storage (<code>local</code>),
						ownership transfer (<code>move</code>), or compile-time evaluation (<code
							>const</code
						>).
					</p>
				</div>
				<div class="feature-code"><CodeBlock code={snippets.control} /></div>
			</div>

			<div class="feature">
				<div class="feature-meta">
					<h3 class="feature-title">Interfaces</h3>
					<p class="feature-desc">
						An interface declares a set of method signatures. Any type whose methods cover
						them satisfies it, with no <code>implements</code> declaration. Use one as a constraint
						for static dispatch, or as a type for dynamic dispatch.
					</p>
				</div>
				<div class="feature-code"><CodeBlock code={snippets.interfaces} /></div>
			</div>

			<div class="feature">
				<div class="feature-meta">
					<h3 class="feature-title">Patterns everywhere</h3>
					<p class="feature-desc">
						Patterns destructure values in any declaration. Patterns slot directly into
						<code>if</code>, <code>while</code>, and <code>for</code> — no nested
						<code>match</code> required.
					</p>
				</div>
				<div class="feature-code"><CodeBlock code={snippets.patterns} /></div>
			</div>

			<div class="feature">
				<div class="feature-meta">
					<h3 class="feature-title">Built-in testing</h3>
					<p class="feature-desc">
						<code>test</code> blocks live alongside the code they test and can use
						<code>private</code> declarations directly. They are compiled out entirely in release
						builds — no runtime cost in production.
					</p>
				</div>
				<div class="feature-code"><CodeBlock code={snippets.testing} /></div>
			</div>
		</div>

		<div class="overview-footer">
			<Button variant="ghost" href="/reference">Read the full reference →</Button>
		</div>
	</section>
</section>

<style>
	.landing {
		max-width: 1040px;
		margin: 0 auto;
		padding: 96px 32px 128px;
		display: flex;
		flex-direction: column;
		gap: 96px;
	}

	.hero {
		display: flex;
		flex-direction: column;
		gap: 24px;
		max-width: 720px;
	}

	.hero-title {
		font-size: clamp(40px, 6vw, var(--fs-2xl));
	}

	.hero-title em {
		font-style: italic;
		color: var(--accent);
	}

	.hero-lede {
		font-size: var(--fs-md);
		color: var(--fg-muted);
		max-width: 56ch;
		line-height: 1.55;
	}

	.hero-actions {
		display: flex;
		gap: 12px;
		margin-top: 8px;
	}

	.examples {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.section-title {
		font-size: var(--fs-xl);
	}

	.section-lede {
		color: var(--fg-muted);
		max-width: 60ch;
		margin-bottom: 16px;
	}

	.overview {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.features {
		display: flex;
		flex-direction: column;
		border: 1px solid var(--border);
		border-radius: var(--ui-border-radius);
		overflow: hidden;
		margin-top: 8px;
	}

	/* Each card: label/desc on left, code on right. */
	.feature {
		display: grid;
		grid-template-columns: 280px 1fr;
		grid-template-rows: auto 1fr;
		column-gap: 0;
		border-bottom: 1px solid var(--border);
	}

	.feature:last-child {
		border-bottom: none;
	}

	.feature-meta {
		grid-column: 1;
		grid-row: 1 / -1;
		padding: 24px 28px;
		border-right: 1px solid var(--border);
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.feature-code {
		grid-column: 2;
		grid-row: 1 / -1;
		/* Prevent CodeBlock's margin from creating gaps. */
		display: flex;
		align-items: stretch;
	}

	/* Strip CodeBlock's own margin/border/radius so it flush-fills the cell. */
	.feature-code :global(.ruka-code) {
		flex: 1;
		margin: 0;
		border: none;
		border-radius: 0;
	}

	.feature-title {
		font-size: var(--fs-base);
		font-weight: 600;
		color: var(--fg);
	}

	.feature-desc {
		font-size: var(--fs-sm);
		color: var(--fg-muted);
		line-height: 1.6;
	}

	.feature-desc code {
		font-family: var(--font-mono);
		font-size: 13px;
		color: var(--fg);
	}

	.overview-footer {
		margin-top: 16px;
		display: flex;
		justify-content: flex-end;
	}

	@media (max-width: 720px) {
		.feature {
			grid-template-columns: 1fr;
			grid-template-rows: auto auto;
		}

		.feature-meta {
			grid-column: 1;
			grid-row: 1;
			border-right: none;
			border-bottom: 1px solid var(--border);
			padding-bottom: 16px;
		}

		.feature-code {
			grid-column: 1;
			grid-row: 2;
		}
	}
</style>
