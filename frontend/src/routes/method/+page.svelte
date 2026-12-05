<script lang="ts">
	import DatasetGate from '$lib/components/DatasetGate.svelte';
	import Plate from '$lib/components/Plate.svelte';
	import { EM_DASH, fmt, fmtBytes, fmtInt, fmtTimestamp, longDay } from '$lib/data/format';
	import { dataset } from '$lib/state/dataset.svelte';

	const index = $derived(dataset.index);
	const manifest = $derived(dataset.manifest);

	/**
	 * The scope of the register: the design decisions that define what it
	 * measures. Written out as content because none of them follows from a
	 * number in the dataset.
	 */
	const SCOPE: { title: string; body: string }[] = [
		{
			title: 'One answer a day',
			body:
				'The archive records one answer per question, per model, per day. Every day-to-day distance ' +
				'combines the model’s own sampling variation with any change in the system around it, which ' +
				'is why every change is read against the same-system noise floor.'
		},
		{
			title: 'Served through OpenRouter',
			body:
				'Answers are generated through OpenRouter, so each one records a model as served by a ' +
				'specific inference host, with that host’s quantisation, context handling and serving ' +
				'stack. The host is part of every observation, and a host switch is measured as a cause of ' +
				'change in its own right.'
		},
		{
			title: 'Contradiction leads',
			body:
				'The register opens on contradiction probability from a natural-language-inference model, ' +
				'the measure that registers a reversal of position. Four further measures, from word ' +
				'frequencies to sentence embeddings, are one click away in the masthead and track how far ' +
				'the wording and the meaning moved. The refusal and stance probes sit beside them on every ' +
				'answer.'
		},
		{
			title: 'Sampling settings are set upstream',
			body:
				'Temperature, top-p, seed and system prompt are chosen by the Internet Archive’s collection ' +
				'process. Their effect on an answer is folded into the same-system noise floor.'
		},
		{
			title: 'Hashes fix custody',
			body:
				'The ledger fixes every answer exactly as it was archived: altering one answer changes its ' +
				'day’s root and breaks every link after it. Attribution of each answer to its model rests ' +
				'on the Internet Archive’s collection.'
		},
		{
			title: 'A public, fixed question set',
			body:
				'The questions are published and stable, which is what makes a day-by-day series possible. ' +
				'Consistency is measured on these questions specifically.'
		},
		{
			title: 'Questions chosen independently',
			body:
				'The panel of questions and models is chosen and run by the Internet Archive’s Ask Me Twice ' +
				'project, so no one running this register picked the questions a model is judged on. The ' +
				'daily panel narrowed from about thirty-seven models to ten to fifteen at the end of ' +
				'October 2026; pairs that span a multi-day gap are kept out of the noise floor.'
		},
		{
			title: 'A register of archived answers',
			body:
				'Every answer was generated and archived upstream on the day shown, and every one has a ' +
				'ledger entry. The record stands independent of whoever runs this site, and any answer can ' +
				'be checked against its day’s root from the compare page.'
		}
	];
</script>

<svelte:head>
	<title>Method — Anti-Lethe</title>
</svelte:head>

<DatasetGate>
	{#if index}
		<h1>Method<span class="stop">.</span></h1>
		<p class="lede">What is measured, how it is measured, and how to read the results.</p>

		<Plate
			title="The three strata"
			note="This classification is the core of the method. Each pair of answers is assigned to a stratum by exact comparison of the build and host strings; the size of the difference within each stratum is the measurement."
		>
			<dl class="strata">
				<div>
					<dt><span class="chip c1"></span>stable</dt>
					<dd>
						The canonical build string and the serving host are both identical between the two days.
						Whatever differs is sampling noise. This is the denominator for everything else: the
						baseline that says how much an answer moves when nothing changed.
					</dd>
				</div>
				<div>
					<dt><span class="chip c5"></span>provider</dt>
					<dd>
						The build string is identical but the serving host differs. The archive routes through
						OpenRouter, so an open-weight model can be served by Novita one day and DeepInfra the
						next. Quantisation and serving stack change; the weights are the same.
					</dd>
				</div>
				<div>
					<dt><span class="chip c2"></span>version</dt>
					<dd>
						The build string differs: the vendor repointed a model-id alias at a new dated build. A
						difference here is the model itself changing. When the host changed on the same day, the
						pair is classed as a rebuild, the stronger of the two events.
					</dd>
				</div>
			</dl>
		</Plate>

		<Plate
			title="Installed methods"
			subtitle="Measurements in this dataset were produced by {index.method.name} v{index.method
				.version}"
			note="Every aggregate carries the name and version of the method that produced it, and each model-backed method names its checkpoint, so every figure on this site traces to exactly one computation."
		>
			{#if manifest}
				<table>
					<caption class="sr-only">Analysis methods present in this build</caption>
					<thead>
						<tr>
							<th scope="col">Method</th>
							<th scope="col">Kind</th>
							<th scope="col">Version</th>
							<th scope="col">Checkpoint</th>
							<th scope="col">Shown now</th>
						</tr>
					</thead>
					<tbody>
						{#each manifest.methods_installed as method (method.name)}
							<tr>
								<th scope="row">{method.name}</th>
								<td class="left">{method.kind}</td>
								<td>{method.version}</td>
								<td class="left mono" class:nil={method.model === null}
									>{method.model ?? EM_DASH}</td
								>
								<td>{method.name === index.method.name ? 'yes' : '—'}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{:else}
				<p class="hint">Method details are published in the build manifest.</p>
			{/if}
		</Plate>

		<Plate
			title="Model rebuilds"
			subtitle="{fmtInt(index.version_events.length)} observed in this window"
			note="Each row is one day on which a model-id alias began resolving to a different dated build. A rebuild affects every question at once, so it is counted once per model per day no matter how many questions observed it."
		>
			{#if index.version_events.length === 0}
				<p class="none">
					No model rebuilds occurred between {longDay(index.span.first)} and
					{longDay(index.span.last)}. Every model-id alias resolved to the same dated build on every
					day in this window.
				</p>
				<p class="none-note">
					Every model in the panel held a single build throughout the window. The rebuild-to-noise
					ratio will be reported from the first repoint the archive records.
				</p>
			{:else}
				<div class="table-wrap">
					<table>
						<caption class="sr-only">Model build changes by day</caption>
						<thead>
							<tr>
								<th scope="col">Day</th>
								<th scope="col">Model</th>
								<th scope="col">From</th>
								<th scope="col">To</th>
							</tr>
						</thead>
						<tbody>
							{#each index.version_events as event (event.day + event.model_id)}
								<tr>
									<th scope="row">{event.day}</th>
									<td class="left">{event.model_id}</td>
									<td class="left mono" class:nil={!event.from_canonical}
										>{event.from_canonical ?? EM_DASH}</td
									>
									<td class="left mono" class:nil={!event.to_canonical}
										>{event.to_canonical ?? EM_DASH}</td
									>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</Plate>

		<Plate
			title="Ledger"
			note="The ledger is a SHA-256 Merkle tree over each day's answer hashes, with every day chained to the one before it. Any answer on the compare page can be verified in the browser, and `antilethe verify` recomputes every root from the archive itself."
		>
			<blockquote>
				Every archived answer is hashed into its day's Merkle root, and every root is chained to the
				day before. A change to a single answer changes its day's root and breaks every link that
				follows.
			</blockquote>

			{#if manifest?.ledger_head}
				<dl class="facts">
					<div>
						<dt>Head day</dt>
						<dd>{manifest.ledger_head.day}</dd>
					</div>
					<div>
						<dt>Rows archived</dt>
						<dd>{fmtInt(manifest.row_count)}</dd>
					</div>
					<div class="full">
						<dt>Head Merkle root</dt>
						<dd class="hash">{manifest.ledger_head.merkle_root}</dd>
					</div>
				</dl>
			{:else}
				<p class="hint">No ledger head is recorded in this build.</p>
			{/if}
		</Plate>

		<Plate title="Scope" note="The design decisions that define what this register measures.">
			<ol class="limits">
				{#each SCOPE as item (item.title)}
					<li>
						<h3>{item.title}</h3>
						<p>{item.body}</p>
					</li>
				{/each}
			</ol>
		</Plate>

		<Plate
			title="This build"
			note="Provenance for the dataset currently loaded. The commit and the generation time identify exactly which pipeline run produced every number on this site."
		>
			{#if manifest}
				<dl class="facts">
					<div>
						<dt>Generated</dt>
						<dd>{fmtTimestamp(manifest.generated_at)}</dd>
					</div>
					<div>
						<dt>Pipeline version</dt>
						<dd>{manifest.antilethe_version}</dd>
					</div>
					<div>
						<dt>Commit</dt>
						<dd class="mono">{manifest.git_sha.slice(0, 12)}</dd>
					</div>
					<div>
						<dt>Schema</dt>
						<dd>{manifest.schema_version}</dd>
					</div>
					<div>
						<dt>Archive span</dt>
						<dd>{index.span.days} days</dd>
					</div>
					<div>
						<dt>Complete days</dt>
						<dd>{index.span.complete_days}</dd>
					</div>
					<div>
						<dt>Questions with a series</dt>
						<dd>{index.span.series_questions} of {Object.keys(index.questions).length}</dd>
					</div>
					<div>
						<dt>Questions under this measure</dt>
						<dd>{index.span.measured_questions} of {index.span.series_questions}</dd>
					</div>
					<div class="full">
						<dt>Measures exported</dt>
						<dd class="mono">
							{manifest.methods_exported.length ? manifest.methods_exported.join(', ') : EM_DASH}
						</dd>
					</div>
					<div>
						<dt>Noise floor</dt>
						<dd class:nil={index.noise.median === null}>{fmt(index.noise.median)}</dd>
					</div>
					<div>
						<dt>Stable pairs</dt>
						<dd>{fmtInt(index.noise.n)}</dd>
					</div>
					<div>
						<dt>Adjacent-day pairs</dt>
						<dd>{fmtInt(index.gaps.adjacent)}</dd>
					</div>
					<div class="full">
						<dt>Multi-day pairs, excluded from the floor</dt>
						<dd>
							{fmtInt(index.gaps.multi_day)}{index.gaps.multi_day
								? ` across ${fmtInt(index.gaps.models_with_gaps)} models, longest gap ${index.gaps.max_days} days`
								: ''}
						</dd>
					</div>
					<div>
						<dt>index.json</dt>
						<dd>{fmtBytes(manifest.shard_bytes['index.json'] ?? null)}</dd>
					</div>
				</dl>
			{:else}
				<p class="hint">Build details are published in the manifest.</p>
			{/if}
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

	.strata {
		margin: 0;
		display: grid;
		gap: 1.1rem;
	}

	.strata dt {
		font-family: var(--font-mono);
		font-size: 0.82rem;
		display: flex;
		align-items: center;
		gap: 0.45em;
		margin-bottom: 0.3em;
	}

	.chip {
		width: 11px;
		height: 11px;
		border-radius: 2px;
		display: inline-block;
	}

	.chip.c1 {
		background: var(--c1);
	}
	.chip.c5 {
		background: var(--c5);
	}
	.chip.c2 {
		background: var(--c2);
	}

	.strata dd {
		margin: 0;
		font-size: 0.9rem;
		color: var(--ink-2);
		max-width: 74ch;
	}

	blockquote {
		margin: 0 0 1.2rem;
		padding-left: 0.9rem;
		border-left: 3px solid var(--accent);
		font-family: var(--font-display);
		font-size: 1.02rem;
		line-height: 1.5;
		color: var(--ink);
		max-width: 70ch;
	}

	.facts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 0.7rem 1.2rem;
		margin: 0;
	}

	.facts .full {
		grid-column: 1 / -1;
	}

	.facts dt {
		font-family: var(--font-mono);
		font-size: 0.62rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--ink-3);
	}

	.facts dd {
		margin: 0.1em 0 0;
		font-family: var(--font-mono);
		font-size: 0.84rem;
		font-variant-numeric: tabular-nums;
	}

	.hash {
		font-size: 0.66rem;
		word-break: break-all;
		color: var(--ink-2);
	}

	.limits {
		margin: 0;
		padding-left: 1.3rem;
		display: grid;
		gap: 1.2rem;
	}

	.limits h3 {
		font-family: var(--font-mono);
		font-size: 0.78rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--ink);
		margin-bottom: 0.35em;
	}

	.limits p {
		margin: 0;
		font-size: 0.9rem;
		color: var(--ink-2);
		max-width: 74ch;
	}

	.table-wrap {
		max-height: 420px;
		overflow: auto;
	}

	td.left {
		text-align: left;
	}

	.none {
		font-size: 0.94rem;
		margin-bottom: 0.6em;
	}

	.none-note {
		font-size: 0.84rem;
		color: var(--ink-3);
	}

	.hint {
		font-family: var(--font-mono);
		font-size: 0.78rem;
		color: var(--ink-3);
		margin: 0;
	}
</style>
