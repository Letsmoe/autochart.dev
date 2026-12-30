/**
 * The numbers of a play as scales for a moderator. Only what people cannot do is unusual: a beginner's low
 * numbers never are, and a very good player's only at the very end.
 */
import type { PlayFlag } from './playFlags';
import { flagsOf, mostOddCuts, playLimits, type Measures } from './playLimits';

export type ScaleVerdict = 'normal' | 'close' | 'unusual';
export type PlayVerdict = 'normal' | 'look' | 'suspicious';

/** From 0 to 1 along the scale. */
export interface ScaleZone {
	from: number;
	to: number;
	verdict: ScaleVerdict;
}

export interface PlayScale {
	name: string;
	label: string;
	value: string;
	/** What the ends of the scale mean. */
	low: string;
	high: string;
	verdict: ScaleVerdict;
	position: number;
	/** The player's other plays. */
	otherPositions: number[];
	zones: ScaleZone[];
}

interface Limit {
	close: number;
	unusual: number;
}

interface ScaleRule {
	name: string;
	label: string;
	low: string;
	high: string;
	from: number;
	to: number;
	isLogarithmic?: boolean;
	/** Unusual below. */
	least?: Limit;
	/** Unusual above. */
	most?: Limit;
	flags: PlayFlag[];
	needsManyCuts?: boolean;
	valueOf: (measures: Measures) => number;
	textOf: (measures: Measures) => string;
}

/** Of these a person standing still on an easy level may have one. */
const harmlessAlone: PlayFlag[] = ['stillHead', 'smoothMovement'];

function millimetres(metres: number): string {
	return `${(metres * 1000).toFixed(0)} mm`;
}

const rules: ScaleRule[] = [
	{
		name: 'timingSpread',
		label: 'Timing',
		low: 'like a machine',
		high: 'loose',
		from: 0.003,
		to: 0.08,
		isLogarithmic: true,
		least: { close: 0.01, unusual: playLimits.timingSpread },
		flags: ['exactTiming'],
		needsManyCuts: true,
		valueOf: ({ timingSpread }) => timingSpread,
		textOf: ({ timingSpread }) => `± ${(timingSpread * 1000).toFixed(1)} ms`
	},
	{
		name: 'meanCutDistance',
		label: 'Aim',
		low: 'dead centre',
		high: 'off centre',
		from: 0.002,
		to: 0.3,
		isLogarithmic: true,
		least: { close: 0.009, unusual: playLimits.exactCuts },
		flags: ['exactCuts'],
		needsManyCuts: true,
		valueOf: ({ meanCutDistance }) => meanCutDistance,
		textOf: ({ meanCutDistance }) => `${millimetres(meanCutDistance)} off`
	},
	{
		name: 'fullSwingShare',
		label: 'Full swings',
		low: 'none',
		high: 'every one',
		from: 0,
		to: 1,
		most: { close: 0.98, unusual: playLimits.fullSwingShare },
		flags: ['perfectSwings'],
		needsManyCuts: true,
		valueOf: ({ fullSwingShare }) => fullSwingShare,
		textOf: ({ fullSwingShare }) => `${(fullSwingShare * 100).toFixed(1)}%`
	},
	{
		name: 'fastestTip',
		label: 'Fastest swing',
		low: 'slow',
		high: 'too fast for an arm',
		from: 0,
		to: 100,
		most: { close: 65, unusual: playLimits.tipSpeed },
		flags: ['fastSabers'],
		valueOf: ({ fastestTip }) => fastestTip,
		textOf: ({ fastestTip }) => `${fastestTip.toFixed(0)} m/s`
	},
	{
		name: 'usualJerk',
		label: 'Hand movement',
		low: 'like a machine',
		high: 'jumping',
		from: 100,
		to: 120_000,
		isLogarithmic: true,
		least: { close: 450, unusual: playLimits.smoothJerk },
		most: { close: 30_000, unusual: playLimits.wildJerk },
		flags: ['smoothMovement', 'wildMovement'],
		valueOf: ({ usualJerk }) => usualJerk,
		textOf: ({ usualJerk }) => Math.round(usualJerk).toLocaleString('en')
	},
	{
		name: 'headSpread',
		label: 'Head movement',
		low: 'frozen',
		high: 'lively',
		from: 0.001,
		to: 0.5,
		isLogarithmic: true,
		least: { close: 0.008, unusual: playLimits.headSpread },
		flags: ['stillHead'],
		valueOf: ({ headSpread }) => headSpread,
		textOf: ({ headSpread }) => millimetres(headSpread)
	},
	{
		name: 'oddCuts',
		label: 'Odd cuts',
		low: 'none',
		high: 'many',
		from: 0,
		to: 0.25,
		flags: ['oddCuts'],
		valueOf: ({ oddCuts, cutCount }) => oddCuts / Math.max(1, cutCount),
		textOf: ({ oddCuts, cutCount }) => `${oddCuts} of ${cutCount}`
	},
	{
		name: 'nearestPlay',
		label: 'Closest play',
		low: 'a copy',
		high: 'its own way',
		from: 0.005,
		to: 0.6,
		isLogarithmic: true,
		least: { close: 0.07, unusual: playLimits.nearestPlay },
		flags: ['resemblesOther'],
		valueOf: ({ nearestPlay }) => nearestPlay,
		textOf: ({ nearestPlay }) => `${(nearestPlay * 100).toFixed(1)} cm`
	}
];

function positionOn({ from, to, isLogarithmic }: ScaleRule, value: number): number {
	const held = Math.min(to, Math.max(from, value));
	if (isLogarithmic) return Math.log(held / from) / Math.log(to / from);
	return (held - from) / (to - from);
}

/** Few cuts allow more odd ones, so this limit moves with the play. */
function mostOf(rule: ScaleRule, { cutCount }: Measures): Limit | undefined {
	if (rule.name !== 'oddCuts') return rule.most;
	const unusual = mostOddCuts(cutCount) / Math.max(1, cutCount);
	return { close: unusual * 0.75, unusual };
}

function zonesOf(rule: ScaleRule, most: Limit | undefined): ScaleZone[] {
	const zones: ScaleZone[] = [];
	let normalFrom = 0;
	let normalTo = 1;
	if (rule.least !== undefined) {
		const unusualTo = positionOn(rule, rule.least.unusual);
		normalFrom = positionOn(rule, rule.least.close);
		zones.push({ from: 0, to: unusualTo, verdict: 'unusual' });
		zones.push({ from: unusualTo, to: normalFrom, verdict: 'close' });
	}
	const upper: ScaleZone[] = [];
	if (most !== undefined) {
		const unusualFrom = positionOn(rule, most.unusual);
		normalTo = positionOn(rule, most.close);
		upper.push({ from: normalTo, to: unusualFrom, verdict: 'close' });
		upper.push({ from: unusualFrom, to: 1, verdict: 'unusual' });
	}
	zones.push({ from: normalFrom, to: normalTo, verdict: 'normal' }, ...upper);
	return zones.filter(({ from, to }) => to > from);
}

/** Whether the check looks at this number at all, which it does not for short or inaccurate plays. */
function isJudged(rule: ScaleRule, measures: Measures, accuracy: number): boolean {
	if (rule.needsManyCuts && measures.cutCount < playLimits.fewestCuts) return false;
	return rule.name !== 'fullSwingShare' || accuracy > playLimits.fullSwingAccuracy;
}

function verdictOf(rule: ScaleRule, measures: Measures, accuracy: number): ScaleVerdict {
	const flags = flagsOf(measures, accuracy);
	if (rule.flags.some((flag) => flags.includes(flag))) return 'unusual';
	if (!isJudged(rule, measures, accuracy)) return 'normal';
	const value = rule.valueOf(measures);
	const most = mostOf(rule, measures);
	if (rule.least !== undefined && value < rule.least.close) return 'close';
	if (most !== undefined && value > most.close) return 'close';
	return 'normal';
}

function isKnown(rule: ScaleRule, measures: Measures): boolean {
	return Number.isFinite(rule.valueOf(measures));
}

/** The scales of a play, with the player's other plays beside it. */
export function playScales(
	measures: Measures,
	accuracy: number,
	otherMeasures: Measures[]
): PlayScale[] {
	return rules
		.filter((rule) => isKnown(rule, measures))
		.map((rule) => ({
			name: rule.name,
			label: rule.label,
			low: rule.low,
			high: rule.high,
			value: rule.textOf(measures),
			verdict: verdictOf(rule, measures, accuracy),
			position: positionOn(rule, rule.valueOf(measures)),
			otherPositions: otherMeasures
				.filter((other) => isKnown(rule, other))
				.map((other) => positionOn(rule, rule.valueOf(other))),
			zones: zonesOf(rule, mostOf(rule, measures))
		}));
}

export function playVerdict(flags: PlayFlag[]): PlayVerdict {
	if (flags.length === 0) return 'normal';
	if (flags.length === 1 && harmlessAlone.includes(flags[0])) return 'look';
	return 'suspicious';
}
