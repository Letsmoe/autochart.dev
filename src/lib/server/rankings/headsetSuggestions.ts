/** The suggestions as the mod would read them. Fields may be added, but none changed or removed. */
import type { Queryable } from '#lib/server/db/client.ts';
import { findPublicLevel, type PublicLevel } from '#lib/server/levels/publicApi.ts';
import { parseSearchFilters } from '#lib/server/levels/search.ts';
import { readAdvice, suggestLevels, type Suggestion } from './difficultyAdvice';

export interface HeadsetSuggestion {
	kind: 'nextStep' | 'comfortable';
	characteristic: string;
	difficulty: string;
	stars: number;
	level: PublicLevel;
}

export interface HeadsetSuggestions {
	/** Whether the player switched suggestions on, on the website. */
	enabled: boolean;
	/** Missing as long as there are too few plays. */
	stars?: number;
	playsNeeded: number;
	suggestions: HeadsetSuggestion[];
}

async function toHeadsetSuggestions(
	database: Queryable,
	found: Suggestion[],
	kind: HeadsetSuggestion['kind'],
	origin: string
): Promise<HeadsetSuggestion[]> {
	const levels = await Promise.all(
		found.map(({ level }) => findPublicLevel(database, level.id, origin))
	);
	return found.flatMap(({ characteristic, difficulty, stars }, index) => {
		const level = levels[index];
		if (!level) return [];
		return [{ kind, characteristic, difficulty, stars, level }];
	});
}

export async function headsetSuggestions(
	database: Queryable,
	userId: string,
	origin: string
): Promise<HeadsetSuggestions> {
	const advice = await readAdvice(database, userId, new Date());
	if (advice.state !== 'on') return { enabled: false, playsNeeded: 0, suggestions: [] };
	if (!advice.isKnown) {
		return { enabled: true, playsNeeded: advice.playsNeeded, suggestions: [] };
	}
	const filters = parseSearchFilters(new URLSearchParams());
	const { nextSteps, comfortable } = await suggestLevels(database, userId, advice.stars, filters);
	const suggestions = [
		...(await toHeadsetSuggestions(database, nextSteps, 'nextStep', origin)),
		...(await toHeadsetSuggestions(database, comfortable, 'comfortable', origin))
	];
	return { enabled: true, stars: advice.stars, playsNeeded: 0, suggestions };
}
