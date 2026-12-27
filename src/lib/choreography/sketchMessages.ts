/** What the page and the worker that writes basic shows tell each other. */
import type { ElementShow } from '#lib/elements/model.ts';
import type { BasicShowOptions } from './basicShow';

export interface SketchJob {
	/** One channel at `measureRate`. */
	samples: Float32Array;
	/** When each beat begins, and when the last one ends. */
	beatSeconds: number[];
	options: BasicShowOptions;
}

export type SketchAnswer = { show: ElementShow } | { problem: string };
