/**
 * How far the player has turned at a moment of a level that turns them: straight towards every object as it
 * arrives, and on the way to the next one in between. Follows from the moment alone.
 */
import type * as THREE from 'three';
import { laneRotations, normalizedDegrees, type Beatmap, type TempoMap } from '#lib/level/index.ts';
import { smoothStep } from './noteMotion';
import { countUntil } from './timeline';

/** So long a turn takes, or as long as there is between two objects. */
const turnSeconds = 0.5;
const radiansPerDegree = Math.PI / 180;

interface PlayerTurn {
	startSeconds: number;
	endSeconds: number;
	/** In degrees clockwise, not limited to one round, so that the player takes the shorter way. */
	from: number;
	to: number;
}

function beatsIn({ notes, bombs, walls, arcs, chains }: Beatmap): number[] {
	const beats = [...notes, ...bombs, ...walls, ...arcs, ...chains].map(({ beat }) => beat);
	return [...new Set(beats)].sort((first, second) => first - second);
}

function playerTurns(beatmap: Beatmap, tempo: TempoMap): PlayerTurn[] {
	if (beatmap.rotationEvents.length === 0) {
		return [];
	}
	const rotationAt = laneRotations(beatmap.rotationEvents);
	const turns: PlayerTurn[] = [];
	let current = 0;
	let before = -Infinity;
	for (const beat of beatsIn(beatmap)) {
		const seconds = tempo.seconds(beat);
		const degrees = normalizedDegrees(rotationAt(beat) - current);
		if (degrees !== 0) {
			const startSeconds = Math.max(before, seconds - turnSeconds);
			turns.push({ startSeconds, endSeconds: seconds, from: current, to: current + degrees });
			current += degrees;
		}
		before = seconds;
	}
	return turns;
}

export class LaneTurns {
	private readonly turns: PlayerTurn[];
	private readonly rotationAt: (beat: number) => number;

	constructor(beatmap: Beatmap, tempo: TempoMap) {
		this.turns = playerTurns(beatmap, tempo);
		this.rotationAt = laneRotations(beatmap.rotationEvents);
	}

	/** Of the player at a moment, in degrees clockwise. */
	playerAt(seconds: number): number {
		const begun = countUntil(this.turns, seconds, (turn) => turn.startSeconds);
		if (begun === 0) {
			return 0;
		}
		const { startSeconds, endSeconds, from, to } = this.turns[begun - 1];
		if (seconds >= endSeconds) {
			return to;
		}
		return from + (to - from) * smoothStep((seconds - startSeconds) / (endSeconds - startSeconds));
	}

	/** Of the side from which an object comes, in degrees clockwise. */
	objectAt(beat: number): number {
		return this.rotationAt(beat);
	}
}

/** What the notes of a side turn to, as seen from that side; undefined leaves them straight. */
export type EyesOfLane = (degrees: number) => THREE.Vector3 | undefined;

/** Around the upward axis of the scene, which counts the other way round. */
export function turnInScene(degrees: number): number {
	return -degrees * radiansPerDegree;
}
