/** What every kind of element is called, and how a new one looks before anything is changed. */
import {
	isPiece,
	type Arrangement,
	type Channel,
	type ElementKind,
	type LightElement,
	type MirrorType,
	type Motion,
	type PieceKind,
	type ShapeKind,
	type Triple
} from './model';

export interface KindInfo {
	name: string;
	/** What the colour channels light, in the order of the channels. */
	channels: string[];
	position: Triple;
	mirror: MirrorType;
	motion: Motion;
	arrangement?: Partial<Arrangement>;
	rotation?: Triple;
	effects?: Partial<Channel>[];
}

export const plainArrangement: Arrangement = {
	type: 'single',
	count: 4,
	spacing: [0, 0, -4],
	twist: 0,
	radius: 3,
	degrees: 360
};

export const stillMotion: Motion = {
	type: 'still',
	axis: 'z',
	speed: 0.25,
	amount: 20,
	each: true
};

export const plainChannel: Channel = {
	light: 'always',
	color: 'white',
	brightness: 1,
	rest: 0,
	effect: 'steady',
	speed: 0.5,
	offset: 0
};

/** What a piece or an uploaded shape may have at most: one for a single colour, two for a gradient or two parts. */
const mostPlainChannels = 2;

const pieceNames: Record<PieceKind, string> = {
	dot: 'Dot',
	line: 'Line',
	bar: 'Bar',
	plate: 'Plate',
	floor: 'Floor',
	triangle: 'Triangle',
	disc: 'Disc',
	box: 'Box',
	sphere: 'Sphere',
	cylinder: 'Cylinder',
	capsule: 'Capsule',
	arc: 'Arc',
	corner: 'Corner'
};

const spin: Motion = { type: 'spin', axis: 'z', speed: 0.0625, amount: 20, each: true };
const turn: Motion = { ...spin, axis: 'y' };
const drift: Motion = { type: 'float', axis: 'y', speed: 0.125, amount: 0.25, each: true };

const beside: Triple = [4.5, 2, -11];
const around: Triple = [0, 1.6, -26];

export const kindInfos: Record<ShapeKind, KindInfo> = {
	neonBar: {
		name: 'Neon bar',
		channels: ['One end', 'Other end'],
		position: beside,
		mirror: 'swapped',
		motion: stillMotion,
		arrangement: { type: 'row', count: 5 }
	},
	searchlight: {
		name: 'Searchlight',
		channels: ['Beam', 'Lens'],
		position: [5, 0, -14],
		mirror: 'swapped',
		motion: { type: 'sway', axis: 'z', speed: 0.125, amount: 25, each: true }
	},
	ring: {
		name: 'Neon ring',
		channels: ['Outer ring', 'Inner ring'],
		position: around,
		mirror: 'none',
		motion: stillMotion,
		effects: [{}, { effect: 'sweep' }]
	},
	splitRing: {
		name: 'Split ring',
		channels: ['Odd arcs', 'Even arcs', 'Marks'],
		position: around,
		mirror: 'none',
		motion: spin
	},
	hexagon: {
		name: 'Hexagon',
		channels: ['Outer frame', 'Inner frame', 'Glass'],
		position: beside,
		mirror: 'swapped',
		motion: spin
	},
	neonTriangle: {
		name: 'Neon triangle',
		channels: ['Left corner', 'Right corner', 'Top corner'],
		position: around,
		mirror: 'none',
		motion: stillMotion
	},
	star: {
		name: 'Star',
		channels: ['Tips', 'Middle'],
		position: [5, 4, -16],
		mirror: 'swapped',
		motion: spin
	},
	diamond: {
		name: 'Diamond',
		channels: ['Top', 'Bottom', 'Belt'],
		position: beside,
		mirror: 'swapped',
		motion: turn
	},
	cube: {
		name: 'Cube',
		channels: ['Bottom', 'Top', 'Inner cube'],
		position: beside,
		mirror: 'swapped',
		motion: turn
	},
	helix: {
		name: 'Double helix',
		channels: ['First strand', 'Second strand', 'Steps'],
		position: beside,
		mirror: 'swapped',
		motion: turn,
		effects: [{ effect: 'flow' }, { effect: 'flow', offset: 0.5 }]
	},
	wave: {
		name: 'Wave',
		channels: ['Upper line', 'Lower line', 'Middle line'],
		position: [3.6, 0.4, -14],
		rotation: [0, 90, 0],
		mirror: 'swapped',
		motion: stillMotion,
		effects: [{ effect: 'flow' }, { effect: 'flow', offset: 0.5 }, { effect: 'sweep' }]
	},
	arch: {
		name: 'Arch',
		channels: ['Outer arch', 'Inner arch'],
		position: [0, 0, -14],
		mirror: 'none',
		motion: stillMotion,
		arrangement: { type: 'row', count: 4, spacing: [0, 0, -7] },
		effects: [{}, { effect: 'chase', speed: 0.25 }]
	},
	chevrons: {
		name: 'Chevrons',
		channels: ['First arrow', 'Second arrow', 'Third arrow'],
		position: beside,
		mirror: 'swapped',
		motion: stillMotion,
		effects: [{ effect: 'sweep' }, { effect: 'sweep' }, { effect: 'sweep' }]
	},
	equalizer: {
		name: 'Sound bars',
		channels: ['Bottom', 'Top'],
		position: [5, 0, -13],
		rotation: [0, -35, 0],
		mirror: 'swapped',
		motion: stillMotion,
		effects: [{}, { effect: 'pulse', speed: 1 }]
	},
	laserFan: {
		name: 'Laser fan',
		channels: ['Base', 'Tips'],
		position: [5.5, 0, -18],
		mirror: 'swapped',
		motion: { type: 'sway', axis: 'z', speed: 0.125, amount: 12, each: true }
	},
	panel: {
		name: 'Glass panel',
		channels: ['Left edge', 'Right edge', 'Glass'],
		position: beside,
		rotation: [0, -40, 0],
		mirror: 'swapped',
		motion: stillMotion
	},
	crystals: {
		name: 'Crystals',
		channels: ['Large crystal', 'Side crystals', 'Tips'],
		position: [4.5, 0, -11],
		mirror: 'swapped',
		motion: stillMotion
	},
	orb: {
		name: 'Orb',
		channels: ['Lower half', 'Upper half', 'Middle'],
		position: [4.5, 3, -12],
		mirror: 'swapped',
		motion: drift,
		effects: [{}, {}, { effect: 'breathe', speed: 0.25 }]
	},
	portal: {
		name: 'Portal',
		channels: ['Rim', 'Middle rings', 'Arms'],
		position: [0, 3, -62],
		mirror: 'none',
		motion: spin,
		effects: [{}, {}, { effect: 'flow' }]
	},
	wings: {
		name: 'Wings',
		channels: ['Left wing', 'Right wing', 'Tips'],
		position: [0, 5.8, -24],
		mirror: 'none',
		motion: { type: 'float', axis: 'y', speed: 0.25, amount: 0.3, each: true }
	}
};

const usualChannels: Channel[] = [
	{ ...plainChannel, light: { event: 2 }, color: 'left', rest: 0.3 },
	{ ...plainChannel, light: { event: 3 }, color: 'right', rest: 0.3 },
	{ ...plainChannel, light: { event: 4 }, brightness: 0.8, rest: 0.2 }
];

const gradientNames = ['Lower end', 'Upper end'];
const uploadedNames = ['First colour', 'Second colour'];

function isShape(kind: ElementKind): kind is ShapeKind {
	return kind in kindInfos;
}

export function kindName(kind: ElementKind): string {
	if (isPiece(kind)) {
		return pieceNames[kind];
	}
	if (isShape(kind)) {
		return kindInfos[kind].name;
	}
	return { uploaded: 'Uploaded shape', stageObject: 'Part of the stage' }[kind];
}

/** What each of the element's channels lights. */
export function channelNames({ kind, channels }: LightElement): string[] {
	if (isShape(kind)) {
		return kindInfos[kind].channels;
	}
	if (channels?.length !== mostPlainChannels) {
		return ['Colour'];
	}
	if (kind === 'uploaded') {
		return uploadedNames;
	}
	return gradientNames;
}

/** The smallest and the largest number of channels a kind can have. */
export function channelRange(kind: ElementKind): [number, number] {
	if (isShape(kind)) {
		const { length } = kindInfos[kind].channels;
		return [length, length];
	}
	return [1, mostPlainChannels];
}

const plainChannels = [1, 2, 3].map((count) => Array<Channel>(count).fill(plainChannel));

/** Those of the element, or as many plain ones as its kind has at least. */
export function channelsOf({ kind, channels }: LightElement): Channel[] {
	if (channels !== undefined) {
		return channels;
	}
	return plainChannels[channelRange(kind)[0] - 1];
}

function usualChannelsOf(kind: ShapeKind): Channel[] {
	const { channels, effects = [] } = kindInfos[kind];
	return channels.map((_, index) => ({ ...usualChannels[index], ...effects[index] }));
}

const usualShapeSizes: Partial<Record<ShapeKind, number>> = {
	ring: 3.4,
	splitRing: 3.4,
	neonTriangle: 4,
	portal: 6,
	wings: 1.8
};

const [thin, long] = [0.06, 3];
const usualPieceSizes: Partial<Record<PieceKind, Triple>> = {
	dot: [0.3, 0.3, 0.3],
	line: [thin, long, thin],
	bar: [0.12, long, 0.12],
	arc: [long, long, long],
	corner: [long, long, long]
};
const inSight: Triple = [2.5, 2, -10];

function newShape(kind: ShapeKind, id: string): LightElement {
	const info = kindInfos[kind];
	const element: LightElement = {
		id,
		kind,
		position: [...info.position],
		channels: usualChannelsOf(kind)
	};
	if (info.mirror !== 'none') {
		element.mirror = info.mirror;
	}
	if (info.rotation !== undefined) {
		element.rotation = [...info.rotation];
	}
	const size = usualShapeSizes[kind];
	if (size !== undefined) {
		element.scale = [size, size, size];
	}
	if (info.motion.type !== 'still') {
		element.motion = { ...info.motion };
	}
	if (info.arrangement !== undefined) {
		element.arrangement = { ...plainArrangement, ...info.arrangement };
	}
	return element;
}

/** A new element where its kind looks best. */
export function newElement(kind: ElementKind, id: string): LightElement {
	if (isShape(kind)) {
		return newShape(kind, id);
	}
	if (kind === 'stageObject') {
		return { id, kind, find: 'Environment', where: 'anywhere' };
	}
	const element: LightElement = { id, kind, position: [...inSight], color: 'left' };
	const size = usualPieceSizes[kind as PieceKind];
	if (size !== undefined) {
		element.scale = [...size];
	}
	return element;
}
