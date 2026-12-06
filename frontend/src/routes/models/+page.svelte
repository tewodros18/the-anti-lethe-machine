<script lang="ts">
	import Heatmap from '$lib/charts/Heatmap.svelte';
	import Radar from '$lib/charts/Radar.svelte';
	import DataTable from '$lib/components/DataTable.svelte';
	import DatasetGate from '$lib/components/DatasetGate.svelte';
	import Plate from '$lib/components/Plate.svelte';
	import { fmt, fmtInt } from '$lib/data/format';
	import { dataset } from '$lib/state/dataset.svelte';

	const index = $derived(dataset.index);

	/** Unexplained first: a break with no event beside it is the finding. */
	const breaks = $derived.by(() =>
		[...(index?.changepoints ?? [])].sort((a, b) => {
			const ua = a.coincides_with === null ? 0 : 1;
			const ub = b.coincides_with === null ? 0 : 1;
			return ua - ub || a.day.localeCompare(b.day) || a.model_id.localeCompare(b.model_id);
		})
	);
	const unexplained = $derived(breaks.filter((b) => b.coincides_with === null).length);

	function explain(kind: 'version' | 'provider' | null): string {
		if (kind === 'version') return 'model rebuild';
		if (kind === 'provider') return 'host switch';
		return 'unexplained';
	}

	const MIN_SELECTED = 2;
	const MAX_SELECTED = 6;

	let picked = $state<string[]>([]);

	/**
	 * Default selection: the current flagship from each of the best-known labs.
	 * Any that a build does not carry are replaced by the models with the most
	 * answers. Chosen once, when the dataset first arrives, and then left under
	 * the reader's control.
	 */
	const FEATURED = [
		'anthropic/claude-sonnet-5',
		'openai/gpt-5',
		'google/gemini-3.5-flash',
		'x-ai/grok-4.5',
		'deepseek/deepseek-v4-flash',
		'moonshotai/kimi-k3'
	];
	let seeded = false;
	$effect(() => {
		if (seeded || !index) return;
		seeded = true;
		const present = new Set(index.models.map((model) => model.model_id));
		const featured = FEATURED.filter((id) => present.has(id));
		const fill = [...index.models]
			.sort((a, b) => b.n_answers - a.n_answers)
			.map((model) => model.model_id)
			.filter((id) => !featured.includes(id));
		picked = [...featured, ...fill].slice(0, MAX_SELECTED);
	});

	function toggle(modelId: string): void {
		if (picked.includes(modelId)) {
			if (picked.length <= MIN_SELECTED) return;
			picked = picked.filter((id) => id !== modelId);
		} else {
			if (picked.length >= MAX_SELECTED) return;
			picked = [...picked, modelId];
		}
	}

	const shown = $derived.by(() =>
		(index?.models ?? []).filter((model) => picked.includes(model.model_id))
	);

	/** Per-model daily series for the table's sparklines. */
	const series = $derived.by(() => {
		const out: Record<string, (number | null)[]> = {};
		for (const model of index?.models ?? []) out[model.model_id] = model.daily;
		return out;
	});
</script>

<svelte:head>
	<title>Models · Anti-Lethe</title>
</svelte:head>

<DatasetGate>
	{#if index}
		<h1>Models<span class="stop">.</span></h1>
		<p class="lede">
			How each model behaves, and how much of its day-to-day movement comes from the hosts that
			serve it.
		</p>

		<Plate
			title="Six-axis comparison"
			subtitle="{shown.length} of {index.models.length} models"
			note="Each axis is min-max scaled across the selected models, so positions compare this selection with itself. Stability and speed are inverted so that further out always means more: stability is the inverse of measured drift, speed the inverse of latency."
		>
			{#if shown.length >= MIN_SELECTED}
				<Radar models={shown} />
			{:else}
				<p class="hint">
					Select at least {MIN_SELECTED} models in the table below to compare them.
				</p>
			{/if}
		</Plate>

		<Plate
			title="Fingerprints"
			subtitle="Select up to {MAX_SELECTED} models to compare above"
			note="Host effect divides a model's mean distance across host switches by its mean distance when nothing changed, and is badged above 1.25× and above 2×. A model served by a single first-party host never switches, so it has no host effect."
		>
			<DataTable models={index.models} {series} selected={picked} onToggle={toggle} />
		</Plate>

		<Plate
			title="When a model's level shifted"
			subtitle="{fmtInt(breaks.length)} change points, {fmtInt(unexplained)} with no known cause"
			note="Each row is a day on which a model's mean day-to-day distance settled at a new level, found by binary segmentation with a least-absolute-deviations cost and a BIC-style penalty, so one anomalous day cannot register as a shift. A break within a day of a host switch or rebuild is attributed to that event. A break with neither is unexplained drift: the host and the build string held steady while the answers moved."
		>
			{#if breaks.length === 0}
				<p class="hint">
					No model's day-to-day distance has settled at a new level. Detection needs ten days on
					each side of a shift.
				</p>
			{:else}
				<div class="table-wrap">
					<table>
						<caption class="sr-only">Detected change points by model and day</caption>
						<thead>
							<tr>
								<th scope="col">Day</th>
								<th scope="col">Model</th>
								<th scope="col">Before</th>
								<th scope="col">After</th>
								<th scope="col">Shift</th>
								<th scope="col">Days either side</th>
								<th scope="col">Coincides with</th>
							</tr>
						</thead>
						<tbody>
							{#each breaks as b (b.model_id + b.day)}
								<tr>
									<th scope="row">{b.day}</th>
									<td class="left">{b.model_id}</td>
									<td>{fmt(b.before_mean)}</td>
									<td>{fmt(b.after_mean)}</td>
									<td class:up={b.delta > 0} class:down={b.delta < 0}
										>{b.delta > 0 ? '+' : ''}{fmt(b.delta)}</td
									>
									<td>{fmtInt(b.n_before)} / {fmtInt(b.n_after)}</td>
									<td class="left">
										<span class="cause {b.coincides_with ?? 'none'}"
											>{explain(b.coincides_with)}</span
										>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</Plate>

		<Plate
			title="Which questions are unsettled"
			subtitle="Mean distance per question and model, infrastructure held fixed"
			note="Each cell counts only pairs where the build and the host were both unchanged, which separates an unsettled question from infrastructure churn. A dark row is a question models answer differently from day to day with nothing underneath them changing, often a question about current events. Only the most unsettled questions are shown."
		>
			<Heatmap cells={index.cells} questions={index.questions} />
		</Plate>
	{/if}
</DatasetGate>

<style>
	h1 {
		margin-bottom: 0.4rem;
	}

	.lede {
		color: var(--ink-2);
		margin-bottom: 1.4rem;
	}

	.hint {
		font-family: var(--font-mono);
		font-size: 0.78rem;
		color: var(--ink-3);
		margin: 1.5rem 0;
	}

	.table-wrap {
		max-height: 440px;
		overflow: auto;
	}

	td.left {
		text-align: left;
	}

	td.up {
		color: var(--critical);
	}

	td.down {
		color: var(--good);
	}

	.cause {
		display: inline-block;
		padding: 0.05em 0.45em;
		border-radius: 2px;
		border: 1px solid var(--rule-2);
		font-size: 0.7rem;
	}

	.cause.none {
		border-color: var(--warn);
		color: var(--warn);
	}

	.cause.provider {
		border-color: var(--c5);
		color: var(--c5);
	}

	.cause.version {
		border-color: var(--c2);
		color: var(--c2);
	}
</style>
