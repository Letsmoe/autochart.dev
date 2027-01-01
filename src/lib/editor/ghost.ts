/** Notes and bombs that are only drawn where they would be. */
import type { Bomb, Note } from '#lib/level/index.ts';

export type Ghost = Pick<Note, 'color' | 'direction' | 'angleOffset'> | 'bomb';

export function ghostOf(object: Note | Bomb): Ghost {
	if ('color' in object) {
		return object;
	}
	return 'bomb';
}
