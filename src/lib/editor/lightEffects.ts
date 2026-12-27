/** Effects that fill a span of chosen tracks with light events. */
import type { Beatmap, LevelObject } from '#lib/level/index.ts';
import {
	colorBox,
	colorStep,
	listOfTrack,
	newEvent,
	trackEvents,
	type LightBrush,
	type LightColor,
	type Track
} from './lighting';
import { sortedByBeat, type Edit } from './operations';

export type EffectName = 'pulse' | 'strobe' | 'wave' | 'rainbow';

export interface EffectRequest {
	effect: EffectName;
	tracks: Track[];
	firstBeat: number;
	endBeat: number;
	/** Beats between two steps of the effect. */
	stepBeats: number;
	/** Of the song there, for the flash limit. */
	beatsPerMinute: number;
	brush: LightBrush;
}

/**
 * Fast flashes can cause seizures: the usual advice is at most three a second for one light. Where most of the
 * stage flashes together, two are the limit here, as in the generator.
 */
const trackFlashesPerSecond = 3;
const stageFlashesPerSecond = 2;
const stageTrackCount = 3;
const maxEvents = 4000;

export function strobeStepBeats(request: EffectRequest): number {
	let flashes = trackFlashesPerSecond;
	const wholeStage = request.tracks.some((track) => track.kind === 'light' && track.type === 0);
	if (wholeStage || request.tracks.length >= stageTrackCount) {
		flashes = stageFlashesPerSecond;
	}
	const shortest = request.beatsPerMinute / 60 / flashes;
	return Math.max(request.stepBeats, shortest);
}

function beatsOf(firstBeat: number, endBeat: number, stepBeats: number): number[] {
	const count = Math.min(maxEvents, Math.ceil((endBeat - firstBeat) / stepBeats - 0.001));
	return Array.from({ length: Math.max(0, count) }, (_, index) => firstBeat + index * stepBeats);
}

function pulse(request: EffectRequest, track: Track): LevelObject[] {
	const brush: LightBrush = { ...request.brush, style: 'fade' };
	// A pulse jumps up like a flash, so it is held to the same limit.
	return beatsOf(request.firstBeat, request.endBeat, strobeStepBeats(request)).map((beat) =>
		newEvent(track, beat, brush, 1)
	);
}

function strobe(request: EffectRequest, track: Track): LevelObject[] {
	const stepBeats = strobeStepBeats(request);
	const on: LightBrush = { ...request.brush, style: 'on' };
	const off: LightBrush = { ...request.brush, style: 'off' };
	return beatsOf(request.firstBeat, request.endBeat, stepBeats).flatMap((beat) => [
		newEvent(track, beat, on, 1),
		newEvent(track, beat + stepBeats / 2, off, 1)
	]);
}

/** One track after the other lights up and fades; on a group, one lamp after the other. */
function wave(request: EffectRequest, track: Track, trackIndex: number): LevelObject[] {
	const round = Math.max(strobeStepBeats(request), request.stepBeats * request.tracks.length);
	const brush: LightBrush = { ...request.brush, style: 'fade' };
	const delay = (round * trackIndex) / request.tracks.length;
	return beatsOf(request.firstBeat + delay, request.endBeat, round).map((beat) => {
		if (track.kind !== 'group') {
			return newEvent(track, beat, brush, 1);
		}
		const steps = [
			colorStep(0, brush.color, brush.brightness),
			colorStep(round / 2, brush.color, 0, 1)
		];
		return { beat, group: track.group, boxes: [colorBox(steps, round / 2)] } as LevelObject;
	});
}

const rainbowColors: LightColor[] = [0, 2, 1];

/** Goes through the colours, which fade into one another. */
function rainbow(request: EffectRequest, track: Track, trackIndex: number): LevelObject[] {
	return beatsOf(request.firstBeat, request.endBeat, request.stepBeats).map((beat, index) => {
		const color = rainbowColors[(index + trackIndex) % rainbowColors.length];
		let style: LightBrush['style'] = 'transition';
		if (index === 0) {
			style = 'on';
		}
		return newEvent(track, beat, { ...request.brush, color, style }, 1);
	});
}

/** The stage's second colours take turns with the first, which doubles the colours of a rainbow. */
function rainbowBoosts(request: EffectRequest): LevelObject[] {
	const round = request.stepBeats * rainbowColors.length;
	return beatsOf(request.firstBeat, request.endBeat + round, round).map((beat, index) => {
		const isLast = beat >= request.endBeat;
		return { beat: Math.min(beat, request.endBeat), on: index % 2 === 1 && !isLast } as LevelObject;
	});
}

const effects = { pulse, strobe, wave, rainbow };

/** Replaces what the chosen tracks had in the span. */
export function applyEffect(beatmap: Beatmap, request: EffectRequest): Edit {
	const lightTracks = request.tracks.filter(
		(track) => track.kind === 'light' || track.kind === 'group'
	);
	const inSpan = (event: LevelObject) =>
		event.beat >= request.firstBeat && event.beat < request.endBeat;
	const replaced = new Set(trackEvents(beatmap, lightTracks).flat().filter(inSpan));
	const added = lightTracks.map((track, index) =>
		effects[request.effect]({ ...request, tracks: lightTracks }, track, index)
	);
	if (request.effect === 'rainbow' && lightTracks.length > 0) {
		beatmap.boostEvents.filter(inSpan).forEach((event) => replaced.add(event));
		added.push(rainbowBoosts(request));
		lightTracks.push({ kind: 'boost', name: 'Second colours' });
	}
	const result = { ...beatmap };
	const selection = new Set<LevelObject>();
	lightTracks.forEach((track, index) => {
		const name = listOfTrack(track);
		const current: LevelObject[] = result[name];
		const kept = current.filter((event) => !replaced.has(event));
		Object.assign(result, { [name]: sortedByBeat([...kept, ...added[index]]) });
		added[index].forEach((event) => selection.add(event));
	});
	return { beatmap: result, selection };
}
