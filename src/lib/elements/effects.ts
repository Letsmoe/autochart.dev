/** How an element's effects and motions run. Everything follows from the song's beat alone. */
import type { Channel, Motion } from './model';

/** How strongly the light of ready-made shapes and of pieces shines, both a little brighter than the screen's white. */
export const shapeGlow = 1.6;
export const pieceGlow = 1.15;

/** Quicker flashing can cause seizures. */
const mostFlashesPerSecond = 3;

const pulseFall = 3.5;
const pulseFloor = 0.1;
const breatheFloor = 0.12;
const chaseFall = 4;
const chaseFloor = 0.08;

const fullTurn = 2 * Math.PI;

export function fraction(value: number): number {
	return value - Math.floor(value);
}

/** Whether the light changes by itself. */
export function isLively({ effect }: Channel): boolean {
	return effect !== 'steady';
}

/** Halved until nothing flashes too quickly. */
export function safeSpeed({ speed }: Channel, beatsPerMinute: number): number {
	let safe = speed;
	while ((Math.abs(safe) * beatsPerMinute) / 60 > mostFlashesPerSecond) {
		safe /= 2;
	}
	return safe;
}

/** Where in its run an effect is, from 0 to 1. */
export function runOf(channel: Channel, beat: number, beatsPerMinute: number): number {
	return fraction(beat * safeSpeed(channel, beatsPerMinute) + channel.offset);
}

/**
 * The brightness of a whole copy from 0 to 1. `sweep` and `flow` run along a shape and are up to `shapeLevel`.
 * `copyShare` is the copy's place among all, from 0 to 1.
 */
export function copyLevel(effect: Channel['effect'], run: number, copyShare: number): number {
	if (effect === 'pulse') {
		return pulseFloor + (1 - pulseFloor) * Math.exp(-pulseFall * run);
	}
	if (effect === 'breathe') {
		return breatheFloor + (1 - breatheFloor) * (0.5 - 0.5 * Math.cos(fullTurn * run));
	}
	if (effect === 'chase') {
		return chaseFloor + (1 - chaseFloor) * Math.exp(-chaseFall * fraction(run - copyShare));
	}
	return 1;
}

/** The number a shader or the mod tells the effects along a shape apart by. */
export function shapeEffectNumber(effect: Channel['effect']): number {
	return Math.max(0, ['steady', 'sweep', 'flow'].indexOf(effect));
}

/** GLSL for the brightness at a `phase` along a shape; the mod computes the same. */
export const shapeLevelShader = /* glsl */ `
	float shapeLevel(float effect, float run, float phase) {
		if (effect > 1.5) return 0.15 + 0.85 * (0.5 + 0.5 * cos(6.2831853 * (phase - run)));
		if (effect > 0.5) return 0.08 + 0.92 * exp(-5.0 * fract(run - phase));
		return 1.0;
	}
`;

/** The same as `shapeLevelShader`. */
export function shapeLevel(effect: number, run: number, phase: number): number {
	if (effect > 1.5) {
		return 0.15 + 0.85 * (0.5 + 0.5 * Math.cos(fullTurn * (phase - run)));
	}
	if (effect > 0.5) {
		return 0.08 + 0.92 * Math.exp(-5 * fraction(run - phase));
	}
	return 1;
}

/** Degrees of a spin or sway, or metres of a float. Copies that move by themselves follow each other. */
export function motionValue(motion: Motion, beat: number, copyShare: number): number {
	const run = beat * motion.speed;
	if (motion.type === 'spin') {
		return fraction(run) * 360;
	}
	if (motion.type === 'sway' || motion.type === 'float') {
		return motion.amount * Math.sin(fullTurn * (run - copyShare));
	}
	return 0;
}
