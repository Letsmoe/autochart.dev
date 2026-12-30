import { describe, expect, it } from 'vitest';
import { messageLength, templatesFor } from '#lib/shared/rankings/moderatorMessages.ts';
import { playFlags, type PlayFlag } from '#lib/shared/rankings/playFlags.ts';

describe('the messages for a removed play', () => {
	it('start with the one that fits, and say what the checks found', () => {
		const [first] = templatesFor('play', 'rejected', 'Song', ['exactTiming', 'stillHead']);
		expect(first.label).toBe('Not a person');
		expect(first.text).toContain('“Song”');
		expect(first.text).toContain(
			'What stood out: the notes are hit more evenly than people can and your head does not move at all.'
		);
		expect(templatesFor('play', 'rejected', 'Song', ['resemblesOther'])[0].label).toBe('Copied');
	});

	it('leave out what has nothing to do with them', () => {
		const templates = templatesFor('play', 'rejected', 'Song', ['wildMovement', 'stillHead']);
		const tracking = templates.find(({ label }) => label === 'Tracking trouble');
		expect(tracking?.text).toContain('the sabers jump around.');
		expect(tracking?.text).not.toContain('head');
	});

	it('are complete without findings, and short enough with all of them', () => {
		const all = Object.keys(playFlags) as PlayFlag[];
		for (const flags of [[], all]) {
			for (const { text } of templatesFor('play', 'rejected', 'x'.repeat(100), flags)) {
				expect(text).not.toContain('{');
				expect(text.length).toBeLessThan(messageLength);
			}
		}
	});
});
