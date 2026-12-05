/**
 * Checking one archived answer against the ledger, entirely in the browser.
 *
 * This is a port of `backend/src/antilethe/ledger.py`, written against the
 * browser's own SHA-256 (Web Crypto) so that the check does not depend on any
 * code this project ships beyond these few lines:
 *
 *   leaf   = SHA-256 of the answer's UTF-8 bytes
 *   tree   = the day's leaves, sorted; each level hashes adjacent pairs of raw
 *            32-byte digests, an odd last node paired with itself
 *   chain  = each day's ledger entry names the previous day's root
 *
 * What it proves: the answer, that day's full list of leaves, and the root the
 * ledger publishes agree with each other, recomputed on the reader's machine.
 * What it cannot prove: which model wrote the answer, or that the published
 * roots were never rewritten. Roots are published by this project alone.
 */

import type { DayLeaves, LedgerDay } from './types';

/** Root of a day with no rows: SHA-256 of empty input, as in the backend. */
export const EMPTY_ROOT = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

function toHex(buffer: ArrayBuffer): string {
	return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array {
	const out = new Uint8Array(hex.length / 2);
	for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	return out;
}

async function digest(bytes: Uint8Array): Promise<string> {
	return toHex(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
}

/** SHA-256 of a string's UTF-8 bytes, as hex: how the backend hashes an answer. */
export function sha256Text(text: string): Promise<string> {
	return digest(new TextEncoder().encode(text));
}

/** The parent of two hex digests: SHA-256 over their concatenated raw bytes. */
async function pair(left: string, right: string): Promise<string> {
	const joined = new Uint8Array(64);
	joined.set(fromHex(left), 0);
	joined.set(fromHex(right), 32);
	return digest(joined);
}

/** Merkle root over `leaves`, sorted first, exactly as `ledger.merkle_root`. */
export async function merkleRoot(leaves: readonly string[]): Promise<string> {
	if (leaves.length === 0) return EMPTY_ROOT;
	let level = [...leaves].sort();
	while (level.length > 1) {
		const next: Promise<string>[] = [];
		for (let i = 0; i < level.length; i += 2) {
			next.push(pair(level[i], level[i + 1] ?? level[i]));
		}
		level = await Promise.all(next);
	}
	return level[0];
}

export type CheckStatus = 'pass' | 'fail' | 'skip';

export interface Check {
	label: string;
	status: CheckStatus;
	detail: string;
}

export interface AnswerToVerify {
	text: string;
	truncated: boolean;
	sha256: string;
}

/**
 * Run every check the reader can run on one answer, in order.
 *
 * `entry` is the day's ledger entry from the manifest, `previous` the entry
 * before it (null on the ledger's first day) and `leaves` the day's published
 * leaf list. Every check runs even after one fails, so the reader sees where
 * the disagreement is.
 */
export async function verifyAnswer(
	answer: AnswerToVerify,
	entry: LedgerDay,
	previous: LedgerDay | null,
	leaves: DayLeaves
): Promise<Check[]> {
	const checks: Check[] = [];
	const n = leaves.leaves.length;

	if (answer.truncated) {
		checks.push({
			label: 'Text matches its hash',
			status: 'skip',
			detail:
				'This page carries the first 4,000 characters, and the hash covers the complete answer, ' +
				'so this one step needs the full text from the archive release.'
		});
	} else {
		const actual = await sha256Text(answer.text);
		checks.push(
			actual === answer.sha256
				? {
						label: 'Text matches its hash',
						status: 'pass',
						detail: 'The text shown above, hashed in this browser, gives the SHA-256 listed.'
					}
				: {
						label: 'Text matches its hash',
						status: 'fail',
						detail: `The text shown hashes to ${actual}, not to the SHA-256 listed.`
					}
		);
	}

	const included = leaves.leaves.includes(answer.sha256);
	checks.push({
		label: "Hash is one of the day's leaves",
		status: included ? 'pass' : 'fail',
		detail: included
			? `It is one of the ${n.toLocaleString('en')} answer hashes published for ${entry.day}.`
			: `It is not among the ${n.toLocaleString('en')} answer hashes published for ${entry.day}.`
	});

	const root = await merkleRoot(leaves.leaves);
	const rootOk = root === entry.merkle_root && n === entry.row_count;
	checks.push({
		label: "Leaves rebuild the day's root",
		status: rootOk ? 'pass' : 'fail',
		detail: rootOk
			? `All ${n.toLocaleString('en')} leaves, hashed pair by pair in this browser, give the root ` +
				`the ledger lists for ${entry.day}.`
			: n !== entry.row_count
				? `The ledger lists ${entry.row_count.toLocaleString('en')} leaves for ${entry.day}, but ` +
					`${n.toLocaleString('en')} were published.`
				: `The leaves rebuild to ${root}, not to the root the ledger lists.`
	});

	const expectedPrev = previous?.merkle_root ?? null;
	const linked = entry.prev_root === expectedPrev;
	checks.push({
		label: 'Day is chained to the one before',
		status: linked ? 'pass' : 'fail',
		detail: linked
			? previous
				? `The entry for ${entry.day} names the root of ${previous.day}, so altering any earlier ` +
					'day would break the chain here.'
				: `${entry.day} is the first day of the ledger, with nothing before it to name.`
			: previous
				? `The entry for ${entry.day} does not name the root of ${previous.day}.`
				: `${entry.day} is listed first but names a previous root.`
	});

	return checks;
}
