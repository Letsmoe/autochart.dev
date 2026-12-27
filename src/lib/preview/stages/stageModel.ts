/**
 * What draws a stage. The preview adds `object` to its scene, calls `pose` before every picture and `airLight`
 * after it for the colour of the air, and calls `dispose` once it is done with the model.
 */
import type * as THREE from 'three';
import type { StageLights } from '../lights/stageLights';

export interface StageModel {
	readonly object: THREE.Object3D;
	/** What the lights add to the darkness all around; updated by `pose`. */
	readonly airLight: THREE.Color;
	pose(lights: StageLights): void;
	dispose(): void;
}
