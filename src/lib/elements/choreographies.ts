/** Ready choreographies that a mapper drops in at a beat and changes from there. */
import { channelsOf, newElement, plainArrangement } from './kinds';
import {
	memberId,
	pointsOf,
	type Arrangement,
	type Cue,
	type CueTargets,
	type CueTiming,
	type ElementGroup,
	type ElementShow,
	type LightElement,
	type ShapeKind,
	type Thing
} from './model';

export interface ReadyChoreography {
	id: string;
	name: string;
	description: string;
	/** Its length in the song. */
	beats: number;
}

export const readyChoreographies = [
	{
		id: 'tunnel',
		name: 'Tunnel flight',
		description: 'A turning tunnel of triangles that flies past',
		beats: 16
	},
	{
		id: 'diamond',
		name: 'Square to diamond',
		description: 'A corridor of squares that tip over one by one',
		beats: 16
	},
	{
		id: 'column',
		name: 'Spiral column',
		description: 'Bars that climb up and wind into a spiral',
		beats: 16
	},
	{
		id: 'wheel',
		name: 'Opening wheel',
		description: 'A wheel of light that opens spoke by spoke',
		beats: 16
	},
	{
		id: 'burst',
		name: 'Laser burst',
		description: 'Lasers that shoot up on four beats',
		beats: 4
	},
	{
		id: 'blackout',
		name: 'Blackout',
		description: 'Everything dark for four beats',
		beats: 4
	}
] as const satisfies ReadyChoreography[];

export type ReadyChoreographyId = (typeof readyChoreographies)[number]['id'];

type Timing = Partial<Pick<Cue, 'duration' | 'easing' | 'delay'>>;

/** Goes smoothly unless the timing says otherwise. */
function cue(beat: number, targets: Partial<CueTargets>, timing: Timing = {}): Cue {
	if (timing.duration === undefined) {
		return { beat, ...timing, ...targets };
	}
	return { beat, easing: 'inOutSine', ...timing, ...targets };
}

/** Dark until its first cue, and then lit whatever the lights of the level do. */
function hiddenAtFirst(
	kind: ShapeKind,
	arrangement: Partial<Arrangement>,
	values: Partial<LightElement>
): LightElement {
	const element: LightElement = {
		...newElement(kind, kind),
		mirror: 'none',
		brightness: 0,
		arrangement: { ...plainArrangement, ...arrangement },
		channels: channelsOf(newElement(kind, kind)).map((channel) => ({ ...channel, light: 'always' }))
	};
	delete element.motion;
	return { ...element, ...values };
}

function tunnel(): LightElement {
	return hiddenAtFirst(
		'neonTriangle',
		{ type: 'row', count: 16, spacing: [0, 0, -7], twist: 10 },
		{
			position: [0, 1.2, -30],
			scale: [5, 5, 1],
			cues: [
				cue(
					0,
					{ position: [0, 1.2, 110], rotation: [0, 0, 120] },
					{ duration: 16, easing: 'linear' }
				),
				cue(0, { brightness: 0.6 }, { duration: 1, delay: 0.1 }),
				cue(8, { twist: 30 }, { duration: 6 }),
				cue(16, { brightness: 0 })
			]
		}
	);
}

function diamond(): LightElement {
	const tips = [4, 8, 12].map((beat, index) =>
		cue(beat, { rotation: [0, 0, 45 * (index + 1)] }, { duration: 2, delay: 0.125 })
	);
	return hiddenAtFirst(
		'cube',
		{ type: 'row', count: 8, spacing: [0, 0, -6] },
		{
			position: [0, 1.6, -10],
			scale: [6, 6, 0.25],
			cues: [
				cue(0, { brightness: 0.3 }, { duration: 1, delay: 0.25 }),
				...tips,
				cue(14, { brightness: 0 }, { duration: 1, delay: -0.125 })
			]
		}
	);
}

/** Its bars lie flat and are stacked from the floor up. */
function column(): LightElement {
	return hiddenAtFirst(
		'neonBar',
		{ type: 'row', count: 24, spacing: [0, 0, 0] },
		{
			position: [0, -3, -70],
			rotation: [-90, 0, 0],
			scale: [6, 6, 4.5],
			motion: { type: 'spin', axis: 'z', speed: 0.0625, amount: 0, each: false },
			cues: [
				cue(0, { brightness: 0.7, spacing: [0, 0, 1.44] }, { duration: 4, easing: 'outQuad' }),
				cue(4, { twist: 12 }, { duration: 4 }),
				cue(8, { twist: -12 }, { duration: 4 }),
				cue(12, { brightness: 0, spacing: [0, 0, 0] }, { duration: 4, easing: 'inQuad' })
			]
		}
	);
}

function wheel(): LightElement {
	return hiddenAtFirst(
		'neonBar',
		{ type: 'ring', count: 24, radius: 19.2, degrees: 0 },
		{
			position: [0, 8, -58],
			scale: [6, 6, 6],
			motion: { type: 'spin', axis: 'z', speed: 0.03125, amount: 0, each: false },
			cues: [
				cue(0, { brightness: 0.7, degrees: 360 }, { duration: 3, delay: 0.125, easing: 'outQuad' }),
				cue(8, { radius: 7.2 }, { duration: 4 }),
				cue(12, { radius: 24 }, { duration: 3, easing: 'inQuad' }),
				cue(13, { brightness: 0 }, { duration: 1, delay: 0.0625 })
			]
		}
	);
}

function burst(): LightElement {
	const shots = [-14, 0, -20, -6].flatMap((lean, beat) => [
		cue(beat, { brightness: 1.8, rotation: [0, 0, lean] }),
		cue(beat + 0.5, { brightness: 0 }, { duration: 0.5, easing: 'outQuad' })
	]);
	const element = hiddenAtFirst(
		'laserFan',
		{},
		{ position: [7, 0, -20], scale: [1.3, 2, 1], mirror: 'swapped', cues: shots }
	);
	delete element.arrangement;
	return element;
}

const scenes: Record<Exclude<ReadyChoreographyId, 'blackout'>, () => LightElement> = {
	tunnel,
	diamond,
	column,
	wheel,
	burst
};

export function inOrder<Timed extends CueTiming>(cues: Timed[]): Timed[] {
	return cues.toSorted((first, second) => first.beat - second.beat);
}

/** What the stage is on its way to at a beat. */
function stageBrightnessFrom({ stage, paths }: ElementShow, beat: number): number {
	const latest = stage.findLast(
		(earlier) => earlier.beat <= beat && earlier.brightness !== undefined
	);
	if (latest?.brightness === undefined) {
		return 1;
	}
	if (typeof latest.brightness === 'number') {
		return latest.brightness;
	}
	return Number(pointsOf(latest.brightness, paths).at(-1)?.[1]);
}

/** What is in no group, except parts of the stage, which go dark with it. */
function outermostThings({ elements, groups }: ElementShow): Thing[] {
	const inGroups = new Set(groups.flatMap(({ members }) => members.map(memberId)));
	const lights: Thing[] = elements.filter(({ kind }) => kind !== 'stageObject');
	return [...lights, ...groups].filter((thing) => !inGroups.has(thing.id));
}

/** Darkens what is there already, with a group around everything. */
function withBlackout(show: ElementShow, from: number, to: number, id: string): ElementShow {
	const group: ElementGroup = {
		id,
		members: outermostThings(show).map((thing) => thing.id),
		cues: [
			{ beat: from, brightness: 0 },
			{ beat: to, brightness: 1 }
		]
	};
	const around = show.stage.filter(
		({ beat, brightness }) => brightness === undefined || beat < from || beat > to
	);
	const stage = inOrder([
		...around,
		{ beat: from, brightness: 0 },
		{ beat: to, brightness: stageBrightnessFrom(show, to) }
	]);
	if (group.members.length === 0) {
		return { ...show, stage };
	}
	return { ...show, groups: [...show.groups, group], stage };
}

/** The show with a ready choreography from a beat on. What it adds has the id and comes last. */
export function withReady(
	show: ElementShow,
	{ id, beats }: { id: ReadyChoreographyId; beats: number },
	beat: number,
	newId: string
): ElementShow {
	if (id === 'blackout') {
		return withBlackout(show, beat, beat + beats, newId);
	}
	const element = scenes[id]();
	const cues = (element.cues || []).map((item) => ({ ...item, beat: item.beat + beat }));
	return { ...show, elements: [...show.elements, { ...element, id: newId, cues }] };
}
