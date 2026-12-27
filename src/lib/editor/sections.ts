/** Named parts of a song, kept in the level. In seconds, so that another beat grid leaves them in place. */
import { customData, type Level } from '#lib/level/index.ts';
import type { Section } from './media';

const key = '_autoChartSections';

function isSection(value: unknown): value is Section {
	const section = value as Section | null;
	return typeof section?.seconds === 'number' && typeof section.name === 'string';
}

export function sectionsOf(level: Level): Section[] {
	const sections = customData(level)[key];
	if (!Array.isArray(sections)) {
		return [];
	}
	return sections.filter(isSection);
}

export function withSections(level: Level, sections: Section[]): Level {
	const unknown = {
		...level.info.unknown,
		_customData: { ...customData(level), [key]: sections }
	};
	return { ...level, info: { ...level.info, unknown } };
}
