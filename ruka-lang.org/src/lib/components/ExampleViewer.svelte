<script lang="ts">
	import { untrack } from "svelte";
	import { Card, Select } from "$lib/components/ui";
	import CodeBlock from "$lib/components/ui/codeBlock.svelte";
	import type { Example } from "$lib/examples";

	type Props = {
		examples: Example[];
		// Fixed pane height so switching examples doesn't shift the page.
		height?: string;
	};

	let { examples, height = "20rem" }: Props = $props();

	// Only the initial prop value matters here; later changes come from the select.
	let selectedId = $state(untrack(() => examples[0]?.id ?? ""));

	const options = $derived(
		examples.map((example) => ({ value: example.id, label: example.label }))
	);
	const selected = $derived(examples.find((example) => example.id === selectedId));
</script>

<div class="example-viewer">
	<header class="header">
		<Select
			ariaLabel="Select example"
			value={selectedId}
			{options}
			onChange={(id: string) => (selectedId = id)}
		/>
	</header>

	{#if selected}
		<div class="split" style:--pane-height={height}>
			<Card padded={false}>
				<div class="pane">
					<CodeBlock code={selected.source} />
				</div>
			</Card>

			<Card padded={false}>
				<div class="pane output" aria-label="Program output">
					<div class="output-title">Output</div>
					<pre>{selected.output}</pre>
				</div>
			</Card>
		</div>
	{/if}
</div>

<style>
	.example-viewer {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.header {
		display: flex;
		justify-content: flex-end;
	}

	.split {
		display: grid;
		grid-template-columns: 2fr 1fr;
		gap: 8px;
		align-items: stretch;
	}

	.pane {
		height: var(--pane-height);
		overflow: auto;
	}

	/* Let the code block fill its card instead of drawing a second frame. */
	.pane :global(.ruka-code) {
		margin: 0;
		border: none;
		border-radius: 0;
		min-height: 100%;
	}

	.output {
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.output-title {
		font-size: var(--fs-sm);
		color: var(--fg-muted);
	}

	.output pre {
		margin: 0;
		font-family: var(--font-mono);
		white-space: pre-wrap;
		color: var(--fg);
	}

	/* Stack the panes on narrow screens; side by side is unreadable once each
	 * column drops below ~360px. */
	@media (max-width: 800px) {
		.split {
			grid-template-columns: 1fr;
		}
	}
</style>
