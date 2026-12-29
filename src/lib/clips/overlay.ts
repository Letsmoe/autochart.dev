/**
 * The texts over the picture of a clip. TikTok, Shorts and Reels lay their buttons over the right side and the
 * bottom, so everything stays above `safeBottom` and narrow enough around the middle.
 */
import type { Tally } from './tally';
import { clipSize, eased, fadeAt } from './timing';

export interface ClipTexts {
	title: string;
	artist: string;
	difficulty: string;
	/** Empty where the clip names nobody. */
	playerName: string;
	credit: string;
}

export interface OverlayMoment {
	/** From the start of the clip. */
	seconds: number;
	length: number;
	tally: Tally;
}

const display = '"Teko Variable", "Arial Narrow", sans-serif';
const sans = '"Instrument Sans Variable", system-ui, sans-serif';
const colors = { ink: '#f2f8ff', muted: '#c3d5ea', left: '#ff4f7b', right: '#35c2ff' };
const middle = clipSize.width / 2;
const widestText = 740;
const safeTop = 215;
const safeBottom = 1440;
const introEnd = { from: 3.2, until: 3.7 };

export async function loadClipFonts(): Promise<void> {
	await Promise.all([
		document.fonts.load(`italic 600 100px ${display}`),
		document.fonts.load(`600 40px ${sans}`)
	]);
}

interface Line {
	text: string;
	y: number;
	size: number;
	font: string;
	color: string;
}

/** Centred, with a shadow to be read on any light, and shrunk to fit. */
function writeLine(context: CanvasRenderingContext2D, { text, y, size, font, color }: Line): void {
	let style = '600';
	if (font === display) style = 'italic 600';
	context.font = `${style} ${size}px ${font}`;
	context.textAlign = 'center';
	context.textBaseline = 'alphabetic';
	context.fillStyle = color;
	context.shadowColor = 'rgb(0 0 0 / 0.85)';
	context.shadowBlur = 18;
	context.shadowOffsetY = 3;
	context.fillText(text, middle, y, widestText);
}

/** A long title takes two lines. */
function titleLines(context: CanvasRenderingContext2D, title: string): string[] {
	context.font = `italic 600 116px ${display}`;
	const words = title.split(' ');
	if (context.measureText(title).width <= widestText || words.length < 2) return [title];
	let count = 1;
	while (count < words.length - 1) {
		const longer = words.slice(0, count + 1).join(' ');
		if (context.measureText(longer).width > widestText) break;
		count++;
	}
	return [words.slice(0, count).join(' '), words.slice(count).join(' ')];
}

function shade(context: CanvasRenderingContext2D, from: number, to: number): void {
	const gradient = context.createLinearGradient(0, from, 0, to);
	gradient.addColorStop(0, 'rgb(2 5 14 / 0.8)');
	gradient.addColorStop(0.65, 'rgb(2 5 14 / 0.45)');
	gradient.addColorStop(1, 'rgb(2 5 14 / 0)');
	context.fillStyle = gradient;
	context.fillRect(0, Math.min(from, to), clipSize.width, Math.abs(to - from));
}

function drawIntro(context: CanvasRenderingContext2D, texts: ClipTexts): void {
	let y = 390;
	for (const text of titleLines(context, texts.title)) {
		writeLine(context, { text, y, size: 116, font: display, color: colors.ink });
		y += 100;
	}
	writeLine(context, { text: texts.artist, y, size: 46, font: sans, color: colors.ink });
	y += 80;
	const { difficulty, playerName } = texts;
	writeLine(context, { text: difficulty, y, size: 56, font: display, color: colors.right });
	if (playerName !== '') {
		const text = `Played by ${playerName}`;
		writeLine(context, { text, y: y + 62, size: 40, font: sans, color: colors.ink });
	}
}

function drawCounters(context: CanvasRenderingContext2D, { combo, score, accuracy }: Tally): void {
	const comboText = String(combo);
	writeLine(context, { text: comboText, y: 420, size: 190, font: display, color: colors.ink });
	writeLine(context, { text: 'COMBO', y: 468, size: 46, font: display, color: colors.right });
	const percent = `${(accuracy * 100).toFixed(1)}%`;
	const text = `${score.toLocaleString('en')}  ·  ${percent}`;
	writeLine(context, { text, y: 540, size: 58, font: display, color: colors.muted });
}

function drawSite(context: CanvasRenderingContext2D): void {
	context.font = `italic 600 62px ${display}`;
	context.textBaseline = 'alphabetic';
	context.textAlign = 'left';
	context.shadowColor = 'rgb(0 0 0 / 0.9)';
	context.shadowBlur = 16;
	const parts = [
		{ text: 'autochart', color: colors.ink },
		{ text: '.dev', color: colors.right }
	];
	const width = context.measureText('autochart.dev').width;
	let x = middle - width / 2;
	for (const { text, color } of parts) {
		context.fillStyle = color;
		context.fillText(text, x, safeBottom);
		x += context.measureText(text).width;
	}
}

/** Draws the texts of a moment over the picture, and fades all of it at both ends. */
export function drawOverlay(
	context: CanvasRenderingContext2D,
	texts: ClipTexts,
	{ seconds, length, tally }: OverlayMoment
): void {
	const introOpacity = 1 - eased(seconds, introEnd.from, introEnd.until);
	context.save();
	shade(context, 0, 800);
	const credit = texts.credit;
	writeLine(context, { text: credit, y: safeTop, size: 32, font: sans, color: colors.muted });
	context.globalAlpha = introOpacity;
	if (introOpacity > 0) drawIntro(context, texts);
	context.globalAlpha = 1 - introOpacity;
	if (introOpacity < 1) drawCounters(context, tally);
	context.globalAlpha = 1;
	drawSite(context);
	context.restore();
	context.fillStyle = `rgb(0 0 0 / ${1 - fadeAt(seconds, length)})`;
	context.fillRect(0, 0, clipSize.width, clipSize.height);
}
