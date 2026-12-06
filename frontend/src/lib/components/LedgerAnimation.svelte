<!--
	@component
	The ledger, animated: eight texts hashed live in the reader's browser,
	sorted the way the ledger sorts its leaves, and paired level by level into
	one root, which then joins the chain of real daily roots from the manifest.

	Every digest on screen is real. The tree hashes the texts it is given with
	the same Web Crypto code the compare page's Verify button uses; the chain
	shows the roots the ledger published. While a digest is being computed its
	characters scramble, then lock in from left to right.

	It plays once when it scrolls into view and can be replayed. Under
	prefers-reduced-motion it shows the finished state at once.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { pair, sha256Text } from '$lib/data/merkle';
	import { shortDay } from '$lib/data/format';
	import type { LedgerDay } from '$lib/data/types';

	interface Props {
		/** Eight short texts to hash as the tree's leaves. */
		texts: string[];
		/** The most recent ledger days, oldest first. */
		days: LedgerDay[];
	}

	let { texts, days }: Props = $props();

	const HEX = '0123456789abcdef';
	const W = 960;
	const LEAF_Y = 286;
	const LEVEL_Y = [LEAF_Y, 196, 112, 34];
	const LEAF_W = 108;

	interface Node {
		level: number;
		x: number;
		y: number;
		w: number;
		/** How many hex characters the node shows. */
		chars: number;
		hash: string;
		label?: string;
		children: number[];
	}

	let nodes = $state<Node[]>([]);
	let shown = $state<string[]>([]);
	/** 0 nothing, 1 leaves, 2..3 inner levels, 4 root, 5 chain. */
	let stage = $state(0);
	let run = 0;
	let root: HTMLElement | undefined = $state();

	function snippet(text: string): string {
		return text.length > 17 ? `${text.slice(0, 16).trimEnd()}…` : text;
	}

	/** Build the tree from real digests: sorted leaves, then pairwise parents. */
	async function build(): Promise<Node[]> {
		const leaves = await Promise.all(
			texts.slice(0, 8).map(async (text) => ({ text, hash: await sha256Text(text) }))
		);
		leaves.sort((a, b) => (a.hash < b.hash ? -1 : a.hash > b.hash ? 1 : 0));

		const out: Node[] = leaves.map((leaf, i) => ({
			level: 0,
			x: 60 + i * ((W - 120) / Math.max(1, leaves.length - 1)),
			y: LEAF_Y,
			w: LEAF_W,
			chars: 8,
			hash: leaf.hash,
			label: snippet(leaf.text),
			children: []
		}));

		let level = out.map((_, i) => i);
		let depth = 0;
		while (level.length > 1) {
			depth += 1;
			const next: number[] = [];
			for (let i = 0; i < level.length; i += 2) {
				const left = out[level[i]];
				const right = out[level[i + 1] ?? level[i]];
				const isRoot = level.length <= 2;
				out.push({
					level: depth,
					x: (left.x + right.x) / 2,
					y: LEVEL_Y[Math.min(depth, LEVEL_Y.length - 1)],
					w: isRoot ? 220 : 124,
					chars: isRoot ? 24 : 10,
					hash: await pair(left.hash, right.hash),
					children: [level[i], level[i + 1] ?? level[i]]
				});
				next.push(out.length - 1);
			}
			level = next;
		}
		return out;
	}

	const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

	/** Scramble a node's digest, then lock its characters in left to right. */
	function reveal(index: number, ms: number, token: number): Promise<void> {
		const target = nodes[index].hash.slice(0, nodes[index].chars);
		return new Promise((resolve) => {
			const start = performance.now();
			const step = (now: number) => {
				if (token !== run) return resolve();
				const t = Math.min(1, (now - start) / ms);
				const locked = Math.floor(t * target.length);
				let text = target.slice(0, locked);
				for (let i = locked; i < target.length; i++) text += HEX[Math.floor(Math.random() * 16)];
				shown[index] = text;
				if (t < 1) requestAnimationFrame(step);
				else resolve();
			};
			requestAnimationFrame(step);
		});
	}

	const depthOf = (n: Node) => n.level;
	const maxLevel = $derived(nodes.reduce((m, n) => Math.max(m, depthOf(n)), 0));

	async function play(): Promise<void> {
		const token = ++run;
		if (nodes.length === 0) nodes = await build();
		if (token !== run) return;

		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduce) {
			shown = nodes.map((n) => n.hash.slice(0, n.chars));
			stage = maxLevel + 2;
			return;
		}

		shown = nodes.map(() => '');
		stage = 0;
		await sleep(120);
		for (let level = 0; level <= maxLevel; level++) {
			if (token !== run) return;
			stage = level + 1;
			const indices = nodes.flatMap((n, i) => (n.level === level ? [i] : []));
			const isRoot = level === maxLevel;
			await sleep(level === 0 ? 0 : 380);
			await Promise.all(
				indices.map(async (i, k) => {
					await sleep(k * (level === 0 ? 90 : 120));
					await reveal(i, isRoot ? 1100 : level === 0 ? 650 : 560, token);
				})
			);
		}
		if (token !== run) return;
		await sleep(250);
		stage = maxLevel + 2;
	}

	onMount(() => {
		if (!root) return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) {
					observer.disconnect();
					void play();
				}
			},
			{ threshold: 0.3 }
		);
		observer.observe(root);
		return () => {
			observer.disconnect();
			run += 1;
		};
	});

	const rootNode = $derived(nodes.find((n) => n.level === maxLevel && maxLevel > 0));
	const chainVisible = $derived(stage >= maxLevel + 2 && maxLevel > 0);
</script>

<div class="ledger-anim" bind:this={root}>
	<div class="head">
		<span class="cap">Eight of the register's questions, hashed live in this browser</span>
		<button
			type="button"
			class="btn"
			onclick={() => void play()}
			disabled={stage > 0 && !chainVisible}>Replay</button
		>
	</div>

	<svg viewBox="0 0 {W} 330" role="img" aria-labelledby="ledger-anim-title">
		<title id="ledger-anim-title"
			>A Merkle tree: eight text hashes paired level by level into a single root.</title
		>
		{#each nodes as node, i (i)}
			{#each node.children as child, c (c)}
				{@const from = nodes[child]}
				<line
					class="edge"
					class:drawn={stage > node.level}
					x1={from.x}
					y1={from.y - 22}
					x2={node.x}
					y2={node.y + 16}
				/>
			{/each}
		{/each}

		{#each nodes as node, i (i)}
			{@const visible = stage > node.level}
			{@const isRoot = node.level === maxLevel && maxLevel > 0}
			<g class="node" class:visible class:root={isRoot} class:sealed={isRoot && chainVisible}>
				{#if node.level === 0}
					<rect x={node.x - node.w / 2} y={node.y - 22} width={node.w} height="46" rx="3" />
					<text class="label" x={node.x} y={node.y - 6}>{node.label}</text>
					<text class="hash" x={node.x} y={node.y + 13}>{shown[i] ?? ''}</text>
				{:else}
					<rect x={node.x - node.w / 2} y={node.y - 16} width={node.w} height="32" rx="3" />
					<text class="hash" class:big={isRoot} x={node.x} y={node.y + 4}
						>{shown[i] ?? ''}{isRoot && (shown[i] ?? '').length ? '…' : ''}</text
					>
				{/if}
			</g>
		{/each}
		{#if rootNode}
			<text
				class="tag"
				class:visible={stage > maxLevel}
				x={rootNode.x + rootNode.w / 2 + 12}
				y={rootNode.y + 4}>root</text
			>
		{/if}
	</svg>

	{#if days.length > 0}
		<div class="chain" class:visible={chainVisible}>
			<span class="cap"
				>The ledger's last {days.length} daily roots, each naming the one before</span
			>
			<ol>
				{#each days as day, i (day.day)}
					<li style:--i={i} class:latest={i === days.length - 1}>
						<span class="day">{shortDay(day.day)}</span>
						<span class="root-hash">{day.merkle_root.slice(0, 12)}</span>
					</li>
				{/each}
			</ol>
		</div>
	{/if}
</div>

<style>
	.ledger-anim {
		display: grid;
		gap: 0.6rem;
	}

	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
	}

	.cap {
		font-family: var(--font-mono);
		font-size: 0.66rem;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--ink-3);
	}

	svg {
		width: 100%;
		height: auto;
		overflow: visible;
	}

	.edge {
		stroke: var(--rule-2);
		stroke-width: 1.2;
		stroke-dasharray: 240;
		stroke-dashoffset: 240;
		transition: stroke-dashoffset 0.45s ease-out;
	}

	.edge.drawn {
		stroke-dashoffset: 0;
	}

	.node {
		opacity: 0;
		transform: translateY(6px);
		transform-box: fill-box;
		transition:
			opacity 0.35s ease-out,
			transform 0.35s ease-out;
	}

	.node.visible {
		opacity: 1;
		transform: none;
	}

	.node rect {
		fill: var(--sunk);
		stroke: var(--rule-2);
		stroke-width: 1;
	}

	.node.root rect {
		stroke: var(--accent);
	}

	.node.sealed rect {
		filter: drop-shadow(0 0 6px var(--accent));
		animation: pulse 1.6s ease-out 1;
	}

	text {
		text-anchor: middle;
		font-family: var(--font-mono);
	}

	.label {
		font-size: 10px;
		fill: var(--ink-2);
	}

	.hash {
		font-size: 11px;
		fill: var(--ink);
		letter-spacing: 0.04em;
	}

	.hash.big {
		font-size: 12.5px;
		fill: var(--accent);
	}

	.tag {
		text-anchor: start;
		font-size: 10px;
		fill: var(--accent);
		letter-spacing: 0.08em;
		text-transform: uppercase;
		opacity: 0;
		transition: opacity 0.4s ease-out;
	}

	.tag.visible {
		opacity: 1;
	}

	.chain {
		display: grid;
		gap: 0.45rem;
		opacity: 0.25;
		transition: opacity 0.4s ease-out;
	}

	.chain.visible {
		opacity: 1;
	}

	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0;
	}

	li {
		display: grid;
		gap: 0.15rem;
		padding: 0.45rem 0.7rem;
		border: 1px solid var(--rule-2);
		border-radius: var(--radius);
		background: var(--sunk);
		position: relative;
		margin-right: 1.6rem;
	}

	li:not(:last-child)::after {
		content: '';
		position: absolute;
		left: 100%;
		top: 50%;
		width: 1.6rem;
		border-top: 1px solid var(--rule-2);
	}

	.chain.visible li {
		animation: link-in 0.45s ease-out both;
		animation-delay: calc(var(--i) * 0.14s);
	}

	li.latest {
		border-color: var(--accent);
	}

	.day {
		font-family: var(--font-mono);
		font-size: 0.6rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--ink-3);
	}

	.root-hash {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		color: var(--ink);
	}

	li.latest .root-hash {
		color: var(--accent);
	}

	@keyframes link-in {
		from {
			opacity: 0;
			transform: translateX(-8px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes pulse {
		0% {
			filter: drop-shadow(0 0 0 var(--accent));
		}
		40% {
			filter: drop-shadow(0 0 12px var(--accent));
		}
		100% {
			filter: drop-shadow(0 0 6px var(--accent));
		}
	}
</style>
