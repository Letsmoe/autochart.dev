/** Tags as people type them: words separated by commas. */

/** Shown to those who publish; any other word can be typed too. */
export const suggestedTags = [
	'pop',
	'rock',
	'metal',
	'electronic',
	'hip-hop',
	'j-pop',
	'soundtrack',
	'fun',
	'chill',
	'tech',
	'speed',
	'beginner'
];

function tagsIn(text: string): string[] {
	return text
		.split(',')
		.map((tag) => tag.trim().toLowerCase())
		.filter(Boolean);
}

/** The tags and those in the text, each one once and at most `limit` of them. */
export function withTagsIn(tags: string[], text: string, limit = Infinity): string[] {
	return [...new Set([...tags, ...tagsIn(text)])].slice(0, limit);
}
