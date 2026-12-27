/** What a show makes of the stage at a moment: of its lights and fog, and of single parts of it. */
import { mixColor, type Palette } from './colorWeights';
import type { Fields } from './fields';
import type { GroupNode, MotionMoment } from './groupNodes';
import { Lane } from './lanes';
import { unmoved, type Matrix } from './matrices';
import { stageTargets, type ElementShow, type LightElement, type StageTargets } from './model';
import { fieldOf, trackOf } from './tracks';

const noDriver = { rgb: [0, 0, 0], strength: 1 };

/** One part of the stage, or one of its duplicates. */
export interface StageCopy {
	element: LightElement;
	index: number;
	/** Where the show puts it, before its groups move it. What is missing stays as the stage has it. */
	position: Float64Array | undefined;
	rotation: Float64Array | undefined;
	scale: Float64Array | undefined;
	/** What its groups move it by. */
	around: Matrix;
	/** Missing if the show says nothing about it. At 0 the part is not there, or its lamps are dark. */
	brightness: number | undefined;
	glow: number;
	/** Red, green and blue; missing if the show says nothing about it. */
	color: Float64Array | undefined;
}

interface Source {
	copy: StageCopy;
	fields: Fields;
	node: GroupNode | undefined;
	mixed: Float64Array;
}

interface FieldsAndNode {
	fields: Fields[];
	node: GroupNode | undefined;
}

function setValue(
	fields: Fields,
	name: 'position' | 'rotation' | 'scale'
): Float64Array | undefined {
	const lane = fields.lane(name);
	if (!lane.isSet) {
		return undefined;
	}
	return lane.now;
}

function sourcesOf(element: LightElement, { fields, node }: FieldsAndNode): Source[] {
	return fields.map((ownFields, index) => ({
		copy: {
			element,
			index,
			position: undefined,
			rotation: undefined,
			scale: undefined,
			around: unmoved,
			brightness: undefined,
			glow: 1,
			color: undefined
		},
		fields: ownFields,
		node,
		mixed: new Float64Array(3)
	}));
}

export class StagePlayer {
	readonly copies: StageCopy[];
	private readonly sources: Source[];
	private readonly lanes: Record<keyof StageTargets, Lane>;

	constructor(
		{ elements, stage, paths }: ElementShow,
		partsOf: (element: LightElement) => FieldsAndNode
	) {
		this.sources = elements
			.filter(({ kind }) => kind === 'stageObject')
			.flatMap((element) => sourcesOf(element, partsOf(element)));
		this.copies = this.sources.map(({ copy }) => copy);
		const lanes = stageTargets.map((name) => {
			const track = trackOf(stage, fieldOf(name, 0, 0), paths);
			const sources = [{ track, rank: 0, count: 1 }].filter(() => track.steps.length > 0);
			return [name, new Lane(1, undefined, sources)] as const;
		});
		this.lanes = Object.fromEntries(lanes) as Record<keyof StageTargets, Lane>;
	}

	at(moment: MotionMoment, palette: Palette): void {
		for (const { copy, fields, node, mixed } of this.sources) {
			fields.place.update(moment.beat, moment.isCalm);
			fields.light.update(moment.beat, false);
			copy.position = setValue(fields, 'position');
			copy.rotation = setValue(fields, 'rotation');
			copy.scale = setValue(fields, 'scale');
			if (node !== undefined) {
				copy.around = node.world;
			}
			this.settleLight({ copy, fields, node, mixed }, palette);
		}
	}

	/** Undefined for what no cue has changed yet. */
	value(name: keyof StageTargets, beat: number): number | undefined {
		const lane = this.lanes[name];
		if (lane.isChanging) {
			lane.update(beat, false);
		}
		if (!lane.isSet) {
			return undefined;
		}
		return lane.now[0];
	}

	/** Of all lights that belong to the stage, from 0 to 1. */
	brightness(beat: number): number {
		const value = this.value('brightness', beat);
		if (value === undefined) {
			return 1;
		}
		return Math.min(1, Math.max(0, value));
	}

	private settleLight({ copy, fields, node, mixed }: Source, palette: Palette): void {
		const [brightness, glow, color] = [
			fields.lane('brightness'),
			fields.lane('glow'),
			fields.lane('color')
		];
		copy.brightness = undefined;
		if (brightness.isSet || node?.saysBrightness === true) {
			copy.brightness = 1;
		}
		if (copy.brightness !== undefined && brightness.isSet) {
			copy.brightness = Math.max(0, brightness.now[0]);
		}
		if (copy.brightness !== undefined && node !== undefined) {
			copy.brightness *= node.brightness;
		}
		copy.glow = 1;
		if (glow.isSet) {
			copy.glow = Math.max(0, glow.now[0]);
		}
		let weights: Float64Array | undefined;
		if (color.isSet) {
			weights = color.now;
		}
		if (node !== undefined) {
			copy.glow *= node.glow;
		}
		if (node?.color !== undefined) {
			weights = node.color;
		}
		copy.color = undefined;
		if (weights !== undefined) {
			mixColor(weights, 0, palette, noDriver, false, mixed);
			copy.color = mixed;
		}
	}
}
