<script lang="ts">
	import { base } from '$app/paths';
	import DriftTimeline from '$lib/charts/DriftTimeline.svelte';
	import Decomposition from '$lib/charts/Decomposition.svelte';
	import DatasetGate from '$lib/components/DatasetGate.svelte';
	import Findings from '$lib/components/Findings.svelte';
	import HeroArt from '$lib/components/HeroArt.svelte';
	import Plate from '$lib/components/Plate.svelte';
	import ReadingStrip from '$lib/components/ReadingStrip.svelte';
	import LedgerAnimation from '$lib/components/LedgerAnimation.svelte';
	import { MISSING, fmt, fmtInt, fmtRatio, longDay } from '$lib/data/format';
	import { dataset } from '$lib/state/dataset.svelte';

	const index = $derived(dataset.index);

	/** How the active measure scores a change, for the plate notes. */
	const MEASURE_NOTES: Record<string, string> = {
		cosine_bow:
			'Measured by word frequencies: the score rises as the vocabulary of an answer changes.',
		jaccard_ngram:
			'Measured by phrase overlap: the score rises as an answer is reordered and rephrased.',
		ncd: 'Measured by compression distance: the score rises as the structure and sequence of an answer change.',
		embedding:
			'Measured by sentence-embedding distance: the score rises as the meaning of an answer moves, whatever its wording.',
		nli: 'Measured by contradiction probability: a reversal of position scores near 1, a faithful rewording near 0.'
	};
	const measureNote = $derived(
		(index && MEASURE_NOTES[index.method.name]) ??
			'The active measure is named in the masthead and described on the method page.'
	);

	/** Eight question texts spread across the catalogue, for the ledger animation. */
	const sampleTexts = $derived.by(() => {
		const all = Object.values(index?.questions ?? {})
			.map((q) => q.text)
			.sort();
		if (all.length <= 8) return all;
		return Array.from({ length: 8 }, (_, i) => all[Math.floor((i * all.length) / 8)]);
	});

	/** The ledger's six most recent days, oldest first. */
	const recentDays = $derived((dataset.manifest?.ledger ?? []).slice(-6));

	const readings = $derived.by(() => {
		if (!index) return [];
		return [
			{
				label: 'Host effect',
				value:
					index.decomposition.provider_within !== null
						? fmtRatio(index.decomposition.provider_within.median)
						: index.decomposition.provider_ratio === null
							? MISSING
							: fmtRatio(index.decomposition.provider_ratio),
				note:
					index.decomposition.provider_within !== null
						? `within model, median of ${fmtInt(index.decomposition.provider_within.n)}`
						: 'host switch ÷ noise, pooled',
				lead: true
			},
			// The rebuild effect leads only once a rebuild has been observed.
			...(index.decomposition.version.n > 0
				? [
						{
							label: 'Rebuild effect',
							value:
								index.decomposition.version_ratio === null
									? MISSING
									: fmtRatio(index.decomposition.version_ratio),
							note: 'rebuild ÷ noise',
							lead: true
						}
					]
				: []),
			{
				label: 'Days',
				value: fmtInt(index.span.days),
				note: `${fmtInt(index.span.complete_days)} complete`
			},
			{
				label: 'Questions',
				value: fmtInt(index.span.series_questions),
				note: `of ${fmtInt(Object.keys(index.questions).length)} with a series`
			},
			{ label: 'Models', value: fmtInt(index.models.length) },
			{
				label: 'Noise median',
				value: fmt(index.noise.median),
				note: index.noise.insufficient_data ? 'too few pairs' : `n=${fmtInt(index.noise.n)}`
			},
			{ label: 'Host switches', value: fmtInt(index.provider_events.length) },
			{ label: 'Rebuilds', value: fmtInt(index.version_events.length) }
		];
	});
</script>

<svelte:head>
	<title>Anti-Lethe: a drift register for AI model behaviour</title>
</svelte:head>

<DatasetGate>
	{#if index}
		<section class="hero">
			<div class="copy">
				<h1 class="title">Anti&#8209;Lethe<span class="stop">.</span></h1>
				<p class="sub">A <span class="accent">drift register</span> for AI model behaviour.</p>
				<p class="lede">
					Every day, {fmtInt(index.models.length)} models answer the same
					{fmtInt(Object.keys(index.questions).length)} questions. This register tracks how their answers
					changed between {longDay(index.span.first)} and {longDay(index.span.last)}, and hashes
					every answer into a ledger anyone can check.
				</p>
				<p class="ctas">
					<a class="cta" href="https://github.com/tewodros18/the-anti-lethe-machine">
						<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"
							><path
								fill="currentColor"
								d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"
							/></svg
						>
						tewodros18/the-anti-lethe-machine
					</a>
					<a
						class="cta"
						href="https://github.com/tewodros18/the-anti-lethe-machine/releases/tag/archive"
						>archive.db · {fmtInt(index.span.days)} days</a
					>
					<a class="cta accent" href="{base}/method">how it is measured →</a>
				</p>
			</div>
			<div class="art"><HeroArt /></div>
		</section>

		<section class="intro">
			<p>
				A changed answer has three possible causes, and this register separates them.
				<strong>Sampling noise</strong> is the same build on the same host answering twice.
				<strong>A host switch</strong>
				is the same weights served by a different inference provider, with a different quantisation and
				serving stack. <strong>A rebuild</strong> is the vendor repointing a model-id alias at new weights.
			</p>
		</section>

		<ReadingStrip {readings} />

		<Plate
			note="Each answer is hashed with SHA-256. The day's hashes are sorted and paired level by level into one root, and each day's root names the day before it, so altering a single answer changes its day's root and breaks every later link. The tree hashes eight of the register's questions live in your browser; the chain shows the ledger's real roots. Any archived answer can be checked the same way from the compare page."
		>
			<LedgerAnimation texts={sampleTexts} days={recentDays} />
		</Plate>

		<Findings {index} />

		<Plate
			title="Drift against its own noise floor"
			subtitle="Mean distance between consecutive archived answers, same build and same host"
			note="Each point is the mean distance over pairs where the build and the host stayed the same, so the line is one system answering the same question on consecutive days. The shaded band covers the 5th to 95th percentile of those pairs, and the dashed rule is their median. {measureNote}"
		>
			<DriftTimeline
				timeline={index.timeline}
				noise={index.noise}
				versionEvents={index.version_events}
				providerEvents={index.provider_events}
			/>
		</Plate>

		<Plate
			title="Where the movement comes from"
			subtitle="Mean distance within each cause of change"
			note="Each bar is the mean distance across one population of day-to-day pairs, and each ratio divides a bar by the noise floor. Host switches occur almost entirely among open-weight models, so the per-model host effect in the model table gives the like-for-like comparison. {measureNote}"
		>
			<Decomposition decomposition={index.decomposition} />
		</Plate>
	{/if}
</DatasetGate>

<style>
	.hero {
		display: grid;
		grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
		gap: 1rem 2rem;
		align-items: center;
		padding: 2.4rem 0 1.6rem;
	}

	.title {
		font-size: clamp(3.4rem, 2.2rem + 6vw, 6.4rem);
		font-weight: 400;
		line-height: 0.95;
		letter-spacing: -0.03em;
		margin-bottom: 0.3em;
	}

	.sub {
		font-family: var(--font-display);
		font-size: clamp(1.4rem, 1.1rem + 1.4vw, 2.1rem);
		line-height: 1.2;
		letter-spacing: -0.01em;
		color: var(--ink);
		margin-bottom: 0.7em;
	}

	.sub .accent {
		color: var(--accent);
	}

	.lede {
		font-family: var(--font-display);
		font-size: 1.12rem;
		line-height: 1.5;
		color: var(--ink-2);
		max-width: 52ch;
	}

	.ctas {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
		margin: 1.3rem 0 0;
		max-width: none;
	}

	/* Stretches to the height of the text column, so there is never a band of
	   empty paper above and below the drawing when the text wraps taller, and
	   runs through the hero's own padding so the field meets the masthead rule
	   above and the dashed rule below. */
	.art {
		justify-self: end;
		align-self: stretch;
		width: 100%;
		max-width: 560px;
		min-height: 320px;
		margin: -2.4rem 0 -1.6rem;
		color: var(--ink);
	}

	.intro {
		padding: 1.4rem 0 1.6rem;
		border-top: 1px dashed var(--rule-2);
	}

	.intro p {
		font-size: 0.98rem;
		color: var(--ink-2);
		max-width: none;
	}

	.intro strong {
		color: var(--ink);
		font-weight: 500;
	}

	@media (max-width: 820px) {
		.hero {
			grid-template-columns: 1fr;
			padding-top: 1.4rem;
		}

		.art {
			justify-self: center;
			align-self: auto;
			max-width: 460px;
			min-height: 0;
			margin: 0;
			aspect-ratio: 14 / 9;
		}
	}
</style>
