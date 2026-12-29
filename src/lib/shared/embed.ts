/** The iframe that shows a level's preview on other websites. */

export interface FrameSize {
	width: number;
	height: number;
}

export const embedSize: FrameSize = { width: 640, height: 360 };

const htmlEntities: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;'
};

function escapeHtml(text: string): string {
	return text.replaceAll(/[&<>"']/g, (character) => htmlEntities[character]);
}

/** As wide as asked for where there is room, and narrower with the same shape where there is not. */
export function embedCode(
	origin: string,
	level: { id: string; title: string },
	{ width, height }: FrameSize = embedSize
): string {
	const attributes = [
		`src="${escapeHtml(`${origin}/embed/levels/${level.id}`)}"`,
		`width="${width}"`,
		`height="${height}"`,
		`title="${escapeHtml(level.title)} on AutoChart"`,
		'style="border:0;max-width:100%;height:auto;aspect-ratio:16/9"',
		'allow="autoplay; fullscreen"',
		'allowfullscreen',
		'loading="lazy"'
	];
	return `<iframe ${attributes.join(' ')}></iframe>`;
}
