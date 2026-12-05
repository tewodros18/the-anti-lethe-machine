<!--
	@component
	A "Verify in this browser" button for one archived answer.

	On click it downloads the day's published leaf list and runs every check in
	`$lib/data/merkle` with the browser's own SHA-256: the text against its
	hash, the hash against the day's leaves, the leaves against the day's root,
	and the day against the one before it. Nothing is sent anywhere.

	The parent keys this component by day and hash, so a result never outlives
	the answer it was computed for.
-->
<script lang="ts">
	import { loadDayLeaves } from '$lib/data/load';
	import { verifyAnswer, type Check } from '$lib/data/merkle';
	import type { LedgerDay, Snapshot } from '$lib/data/types';

	interface Props {
		snap: Snapshot;
		entry: LedgerDay;
		previous: LedgerDay | null;
	}

	let { snap, entry, previous }: Props = $props();

	let phase = $state<'idle' | 'running' | 'done' | 'error'>('idle');
	let checks = $state<Check[]>([]);
	let error = $state('');

	const verdict = $derived(
		checks.some((c) => c.status === 'fail')
			? 'fail'
			: checks.some((c) => c.status === 'skip')
				? 'partial'
				: 'pass'
	);

	const MARK = { pass: '✓', fail: '✗', skip: '–' } as const;

	async function run(): Promise<void> {
		phase = 'running';
		error = '';
		try {
			const leaves = await loadDayLeaves(entry.day);
			checks = await verifyAnswer(snap, entry, previous, leaves);
			phase = 'done';
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
			phase = 'error';
		}
	}
</script>

<div class="verify-answer">
	{#if phase === 'idle' || phase === 'running'}
		<button type="button" onclick={run} disabled={phase === 'running'}>
			{phase === 'running' ? 'Checking…' : 'Verify in this browser'}
		</button>
	{:else if phase === 'error'}
		<p class="err">Could not run the check: {error}</p>
		<button type="button" onclick={run}>Try again</button>
	{:else}
		<p class="summary {verdict}" role="status">
			{#if verdict === 'pass'}
				Verified on your machine: this answer is in the ledger unchanged.
			{:else if verdict === 'partial'}
				The hash is in the ledger unchanged. The text check needs the full answer.
			{:else}
				The check failed: the page and the ledger disagree.
			{/if}
		</p>
		<ol>
			{#each checks as check (check.label)}
				<li class={check.status}>
					<span class="mark" aria-hidden="true">{MARK[check.status]}</span>
					<span class="label">{check.label}</span>
					<span class="detail">{check.detail}</span>
				</li>
			{/each}
		</ol>
		<p class="scope">
			This shows the answer has not changed since it was archived. It cannot show which model wrote
			it, and the daily roots are published by this project alone.
		</p>
	{/if}
</div>

<style>
	.verify-answer {
		grid-column: 1 / -1;
		margin-top: 0.35rem;
	}

	button {
		font-family: var(--font-mono);
		font-size: 0.68rem;
		letter-spacing: 0.04em;
		padding: 0.3em 0.75em;
		border: 1px solid var(--rule-2);
		border-radius: var(--radius);
		background: var(--sunk);
		color: var(--ink);
		cursor: pointer;
	}

	button:hover:not(:disabled) {
		border-color: var(--ink-3);
	}

	button:disabled {
		cursor: progress;
		color: var(--ink-3);
	}

	.summary {
		margin: 0 0 0.35em;
		font-size: 0.78rem;
		padding-left: 0.6rem;
		border-left: 3px solid var(--rule-2);
	}

	.summary.pass {
		border-left-color: var(--good);
	}
	.summary.partial {
		border-left-color: var(--warn);
	}
	.summary.fail {
		border-left-color: var(--critical);
	}

	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.3em;
	}

	li {
		display: grid;
		grid-template-columns: 1.1em 1fr;
		column-gap: 0.4em;
		font-size: 0.72rem;
	}

	.mark {
		grid-row: span 2;
		font-family: var(--font-mono);
		font-weight: 600;
	}

	li.pass .mark {
		color: var(--good);
	}
	li.fail .mark {
		color: var(--critical);
	}
	li.skip .mark {
		color: var(--warn);
	}

	.label {
		font-family: var(--font-mono);
		font-size: 0.64rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--ink-2);
	}

	.detail {
		color: var(--ink-2);
		overflow-wrap: anywhere;
	}

	.scope,
	.err {
		margin: 0.45em 0 0;
		font-size: 0.68rem;
		color: var(--ink-3);
	}

	.err {
		color: var(--critical);
		margin-bottom: 0.35em;
	}
</style>
