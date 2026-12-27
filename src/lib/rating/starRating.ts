/** The stars of a difficulty, estimated by a small network from its notes. */
import type { Difficulty } from '#lib/level/index.ts';
import { chartFeatures, sustainedEffort } from './chartFeatures';
import weights from './starWeights.json';

interface Layer {
	weights: number[];
	biases: number[];
}

/** Stored with every rating; another one makes the server rate all levels anew. */
export const starsVersion = weights.version;

const lowestStars = 0.1;
/** Beyond the hardest charts the network has learned from. */
const highestStars = 15;
/** What 99 of 100 rated charts stay below: notes that need no swings of their own earn nothing. */
const starsWithoutEffort = 2;
const starsPerEffort = 0.65;
/** Bombs and walls can fill a chart without making it any harder. */
const mostStarsFromObstacles = 0.5;

function applyLayer({ weights: factors, biases }: Layer, inputs: number[]): number[] {
	return biases.map((bias, row) =>
		inputs.reduce((sum, input, column) => sum + input * factors[row * inputs.length + column], bias)
	);
}

/** Swish, the activation the network was trained with. */
function activated(value: number): number {
	return value / (1 + Math.exp(-value));
}

function networkStars(layers: Layer[], inputs: number[]): number {
	const last = layers.length - 1;
	const hidden = layers
		.slice(0, last)
		.reduce((values, layer) => applyLayer(layer, values).map(activated), inputs);
	return applyLayer(layers[last], hidden)[0];
}

/** Within what the training maps had, so that odd levels are not judged by guesses far outside. */
function scaled(features: Map<string, number>): number[] {
	return weights.features.map((name, index) => {
		const value = Math.min(
			weights.high[index],
			Math.max(weights.low[index], Number(features.get(name)))
		);
		return (value - weights.mean[index]) / weights.deviation[index];
	});
}

export function estimatedStars(features: Map<string, number>): number {
	const inputs = scaled(features);
	const estimates = weights.networks.map((layers) => networkStars(layers, inputs));
	return estimates.reduce((sum, stars) => sum + stars, 0) / estimates.length;
}

function withoutObstacles(features: Map<string, number>): Map<string, number> {
	return new Map([...features, ['bombsPerSecond', 0], ['wallsPerSecond', 0]]);
}

export function starsOf(difficulty: Difficulty, beatsPerMinute: number): number {
	if (difficulty.beatmap.notes.length === 0) return 0;
	const features = chartFeatures(difficulty, beatsPerMinute);
	const stars = Math.min(
		estimatedStars(features),
		estimatedStars(withoutObstacles(features)) + mostStarsFromObstacles,
		starsWithoutEffort + starsPerEffort * sustainedEffort(difficulty, beatsPerMinute)
	);
	return Math.round(Math.min(highestStars, Math.max(lowestStars, stars)) * 100) / 100;
}
