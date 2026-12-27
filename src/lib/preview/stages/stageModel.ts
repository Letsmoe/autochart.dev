/**
 * What draws a stage, and which models replace the site's own, such as ones from a visitor's copy of the game.
 * The preview adds `object` to its scene, calls `pose` before every picture and `airLight` after it for the colour
 * of the air, and calls `dispose` once it is done with the model.
 */
import type * as THREE from 'three';
import type { StageLights } from '../lights/stageLights';
import type { StageInfo } from './catalog';

export interface StageModel {
	readonly object: THREE.Object3D;
	/** What the lights add to the darkness all around; updated by `pose`. */
	readonly airLight: THREE.Color;
	pose(lights: StageLights): void;
	dispose(): void;
}

export type StageModelFactory = (stage: StageInfo) => StageModel | Promise<StageModel>;

const overrides = new Map<string, StageModelFactory>();
const listeners = new Set<() => void>();

function announce(): void {
	listeners.forEach((listener) => listener());
}

/** Shows an environment with another model until the returned function is called. */
export function registerStageModel(
	environmentName: string,
	factory: StageModelFactory
): () => void {
	overrides.set(environmentName, factory);
	announce();
	return () => {
		if (overrides.get(environmentName) === factory) {
			overrides.delete(environmentName);
			announce();
		}
	};
}

export function registeredStageModel(environmentName: string): StageModelFactory | undefined {
	return overrides.get(environmentName);
}

/** Calls the listener after every change of the registered models, until the returned function is called. */
export function onStageModelsChanged(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}
