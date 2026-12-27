/** The cover the site draws for a level: always the same one for the same id. */

export interface CoverNote {
	x: number;
	y: number;
	/** In degrees. */
	angle: number;
	color: 'pink' | 'cyan';
}

export interface CoverDrawing {
	notes: CoverNote[];
	/** Heights from 0 to 1. */
	bars: number[];
	/** Of the cut across the cover, in degrees. */
	cutAngle: number;
}

const gridSize = 3;
const noteCount = 4;
const barCount = 12;

/** Numbers from 0 to 1 that depend only on the text (FNV-1a, then a linear congruential generator). */
function numbersFrom(text: string): () => number {
	let state = 2166136261;
	for (const character of text) {
		state = Math.imul(state ^ character.charCodeAt(0), 16777619) >>> 0;
	}
	return () => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return (state >>> 8) / 2 ** 24;
	};
}

function drawNotes(next: () => number): CoverNote[] {
	const cells = Array.from({ length: gridSize * gridSize }, (_, index) => index);
	return Array.from({ length: noteCount }, (_, index) => {
		const [cell] = cells.splice(Math.floor(next() * cells.length), 1);
		let color: CoverNote['color'] = 'pink';
		if (index % 2 === 1) color = 'cyan';
		return {
			x: cell % gridSize,
			y: Math.floor(cell / gridSize),
			angle: Math.floor(next() * 8) * 45,
			color
		};
	});
}

export function drawCover(levelId: string): CoverDrawing {
	const next = numbersFrom(levelId);
	return {
		notes: drawNotes(next),
		bars: Array.from({ length: barCount }, () => 0.15 + 0.85 * next()),
		cutAngle: -20 - 50 * next()
	};
}
