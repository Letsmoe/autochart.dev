/**
 * Writes the test cases that all programs share that play light shows.
 * Usage: bun tools/decoration/cases.ts
 */
import { writeFile } from 'node:fs/promises';
import { elementCases } from '../../tests/support/elementCases';

/** Long enough to compare 32-bit numbers with. */
function shortened(_: string, value: unknown): unknown {
	if (typeof value === 'number') {
		return Number(value.toFixed(6));
	}
	return value;
}

const target = new URL('../../tests/cases/elements.json', import.meta.url);
await writeFile(target, JSON.stringify(elementCases(), shortened) + '\n');
