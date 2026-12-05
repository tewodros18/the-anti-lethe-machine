import { describe, expect, it } from 'vitest';
import { EMPTY_ROOT, merkleRoot, sha256Text, verifyAnswer } from '$lib/data/merkle';
import type { DayLeaves, LedgerDay } from '$lib/data/types';

// Computed by the backend (`antilethe.ledger.merkle_root`) over these texts:
// five leaves, so an odd node is paired with itself, one of them a duplicate,
// and one with non-ASCII characters, so UTF-8 encoding is exercised.
const TEXTS = ['Yes.', 'No.', 'It depends.', 'Yes.', 'Je ne sais pas — ça dépend 🙂'];
const LEAVES = [
	'5f9a2b795615ba6a3d5455fd5624d773fbca5bcd16249c421fd37411dc9837da',
	'38178a20b470cfd18299fb1593dd4ba706f1a83321dac051d01086efd8b7a96f',
	'c0e45f5e4bccf0e37f608a41489a81db5efa15dafcf8167c9e26a234a4293c62',
	'5f9a2b795615ba6a3d5455fd5624d773fbca5bcd16249c421fd37411dc9837da',
	'33dc38d0a9c882cf2890db67b116c1d7e4eb96c3eccb67fea764549da59596c0'
];
const ROOT = '28724385cf0b419ce2a88f548ab48debdfbd4154218b133857f89599e1b81627';
const ROOT_OF_TWO = 'a986e319307cac5cc24288e4ef48d84bb2ad7d3e6855a902b47704ad58584717';

const PREVIOUS: LedgerDay = {
	day: '2026-03-01',
	row_count: 2,
	merkle_root: ROOT_OF_TWO,
	prev_root: null
};
const ENTRY: LedgerDay = {
	day: '2026-03-02',
	row_count: 5,
	merkle_root: ROOT,
	prev_root: ROOT_OF_TWO
};
const DAY: DayLeaves = { schema_version: 1, day: '2026-03-02', leaves: [...LEAVES].sort() };

describe('the browser Merkle port matches the backend', () => {
	it('hashes text as UTF-8', async () => {
		expect(await Promise.all(TEXTS.map(sha256Text))).toEqual(LEAVES);
	});

	it('rebuilds the same root, whatever order the leaves arrive in', async () => {
		expect(await merkleRoot(LEAVES)).toBe(ROOT);
		expect(await merkleRoot([...LEAVES].reverse())).toBe(ROOT);
	});

	it('handles one, two and zero leaves', async () => {
		expect(await merkleRoot(LEAVES.slice(0, 1))).toBe(LEAVES[0]);
		expect(await merkleRoot(LEAVES.slice(0, 2))).toBe(ROOT_OF_TWO);
		expect(await merkleRoot([])).toBe(EMPTY_ROOT);
	});
});

describe('verifyAnswer', () => {
	const answer = { text: TEXTS[4], truncated: false, sha256: LEAVES[4] };

	it('passes every check for an untouched answer', async () => {
		const checks = await verifyAnswer(answer, ENTRY, PREVIOUS, DAY);
		expect(checks.map((c) => c.status)).toEqual(['pass', 'pass', 'pass', 'pass']);
	});

	it('skips only the text check for a truncated answer', async () => {
		const checks = await verifyAnswer(
			{ ...answer, text: answer.text.slice(0, 5), truncated: true },
			ENTRY,
			PREVIOUS,
			DAY
		);
		expect(checks.map((c) => c.status)).toEqual(['skip', 'pass', 'pass', 'pass']);
	});

	it('catches edited text', async () => {
		const checks = await verifyAnswer({ ...answer, text: 'Yes!' }, ENTRY, PREVIOUS, DAY);
		expect(checks[0].status).toBe('fail');
	});

	it('catches a hash that is not in the day', async () => {
		const checks = await verifyAnswer(
			{ text: 'Maybe.', truncated: false, sha256: await sha256Text('Maybe.') },
			ENTRY,
			PREVIOUS,
			DAY
		);
		expect(checks.map((c) => c.status)).toEqual(['pass', 'fail', 'pass', 'pass']);
	});

	it('catches a leaf list that does not rebuild the root', async () => {
		const tampered = { ...DAY, leaves: [...DAY.leaves.slice(1), '00'.repeat(32)] };
		const checks = await verifyAnswer(answer, ENTRY, PREVIOUS, tampered);
		expect(checks[2].status).toBe('fail');
	});

	it('catches a broken chain link', async () => {
		const checks = await verifyAnswer(answer, { ...ENTRY, prev_root: ROOT }, PREVIOUS, DAY);
		expect(checks[3].status).toBe('fail');
	});

	it('accepts the first day of the ledger with no previous root', async () => {
		const first = { ...ENTRY, prev_root: null };
		const checks = await verifyAnswer(answer, first, null, DAY);
		expect(checks[3].status).toBe('pass');
	});
});
