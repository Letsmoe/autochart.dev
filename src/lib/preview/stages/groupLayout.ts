/**
 * Where the lamps of a stage's light groups go. A group's name tells what it is and on which side it sits, which
 * places its lamps so that lighting edits can be told apart. It does not copy the game's stage.
 */
import type { StageGroup, StageInfo } from './catalog';

export type GroupShape = 'laser' | 'ring' | 'floor' | 'wall' | 'points' | 'bars';

export interface LampPlace {
	position: [number, number, number];
	/** Turn around x, y and z, in radians. */
	turn: [number, number, number];
	size: [number, number, number];
	/** Set for lamps of a ring: the centre that turning around z goes around. */
	center?: [number, number, number];
}

export interface GroupPlacement {
	group: StageGroup;
	shape: GroupShape;
	lamps: LampPlace[];
}

const shapeNames: [GroupShape, RegExp][] = [
	['laser', /laser|beam|spot|light$|chevron/i],
	['ring', /ring|circle|arc|orbit|vinyl|cube|heart|diamond|square|halo|sphere|logo|face|helmet/i],
	['floor', /runway|floor|lane|platform|track|string|fret|stage|underground/i],
	['points', /star|particle|dot|splinter|cloud|flame|fire|spike|cone|lamp|bulb|snow|piece/i],
	[
		'wall',
		/spectro|equal|window|panel|building|screen|column|tower|mountain|tris|wall|block|visor/i
	]
];

export function shapeOf(name: string): GroupShape {
	const found = shapeNames.find(([, pattern]) => pattern.test(name));
	if (found === undefined) {
		return 'bars';
	}
	return found[0];
}

/** -1 for left, 1 for right, 0 for neither. */
function sideOf(name: string): number {
	if (/\bleft\b|\bL\b/.test(name)) {
		return -1;
	}
	if (/\bright\b|\bR\b/.test(name)) {
		return 1;
	}
	return 0;
}

function heightOf(name: string): number {
	if (/bottom|below|floor/i.test(name)) {
		return -1;
	}
	if (/top|roof/i.test(name)) {
		return 1;
	}
	return 0;
}

interface Slot {
	side: number;
	height: number;
	/** The group's number among those of the same shape and side. */
	depth: number;
	/** Turns the whole stage's look. */
	flavour: number;
}

type Arrange = (index: number, count: number, slot: Slot) => LampPlace;

/** From -1 to 1 over the lamps. */
function spreadOf(index: number, count: number): number {
	if (count < 2) {
		return 0;
	}
	return (2 * index) / (count - 1) - 1;
}

const laserPlace: Arrange = (index, count, { side, height, depth }) => {
	const fan = spreadOf(index, count);
	let origin = side;
	if (side === 0) {
		origin = fan;
	}
	const lift = 1.5 + height * 4;
	let lean = -side * (0.5 + 0.35 * fan);
	if (side === 0) {
		lean = -fan * 0.6;
	}
	return {
		position: [origin * (6.5 + (depth % 3)), lift, -24 - depth * 5 - index * (12 / count)],
		turn: [-0.25, 0, lean],
		size: [0.05, 24, 0.05]
	};
};

const ringPlace: Arrange = (index, count, { side, depth, flavour }) => {
	const angle = (index / Math.max(1, count)) * 2 * Math.PI + flavour;
	const radius = 4 + (depth % 4) * 1.3;
	const center: [number, number, number] = [side * 5, 2, -16 - depth * 6];
	const length = Math.min(3, ((2 * Math.PI * radius) / Math.max(1, count)) * 0.75);
	return {
		position: [
			center[0] + Math.cos(angle) * radius,
			center[1] + Math.sin(angle) * radius,
			center[2]
		],
		turn: [0, 0, angle + Math.PI / 2],
		size: [length, 0.14, 0.14],
		center
	};
};

const floorPlace: Arrange = (index, count, { side, depth }) => {
	const length = 60 / Math.max(1, count);
	return {
		position: [side * (2.2 + depth * 0.45), -0.1 - (depth % 2) * 0.4, -5 - index * length],
		turn: [0, 0, 0],
		size: [0.1, 0.05, Math.min(4, length * 0.75)]
	};
};

const wallPlace: Arrange = (index, count, { side, depth }) => {
	let way = side;
	if (side === 0) {
		way = ((depth % 2) * 2 - 1) * 0.55;
	}
	const length = 56 / Math.max(1, count);
	return {
		position: [way * (10 + (depth % 3) * 1.5), 0.5 + (depth % 4) * 2.4, -8 - index * length],
		turn: [0, 0, 0],
		size: [0.1, 1.2, Math.min(1.8, length * 0.55)]
	};
};

const pointsPlace: Arrange = (index, count, { side, height, depth }) => {
	const share = index / Math.max(1, count);
	let way = side;
	if (side === 0) {
		way = spreadOf(index, count);
	}
	const wobble = Math.sin((index + depth * 7) * 12.9898);
	return {
		position: [
			way * (6 + 3 * Math.abs(wobble)),
			4 + height * 3 + depth * 0.7 + wobble * 2,
			-10 - share * 55 - depth * 2
		],
		turn: [0, 0, 0],
		size: [0.28, 0.28, 0.28]
	};
};

/** Upright bars in a row across the far end. */
const barsPlace: Arrange = (index, count, { side, depth }) => {
	const spread = spreadOf(index, count);
	return {
		position: [side * 13 + spread * 9, 1 + (depth % 3) * 3, -55],
		turn: [0, 0, 0],
		size: [0.2, 3.5, 0.2]
	};
};

const arrangements: Record<GroupShape, Arrange> = {
	laser: laserPlace,
	ring: ringPlace,
	floor: floorPlace,
	wall: wallPlace,
	points: pointsPlace,
	bars: barsPlace
};

/** A number from the stage's name that sets it apart from others. */
function flavourOf(text: string): number {
	const sum = [...text].reduce((total, letter) => total + letter.charCodeAt(0), 0);
	return (sum % 17) / 5;
}

export function placeGroups(stage: StageInfo): GroupPlacement[] {
	const taken = new Map<string, number>();
	const flavour = flavourOf(stage.environmentName);
	return stage.groups.map((group) => {
		const shape = shapeOf(group.name);
		const side = sideOf(group.name);
		const height = heightOf(group.name);
		const key = `${shape}/${side}/${height}`;
		const depth = taken.get(key) || 0;
		taken.set(key, depth + 1);
		const slot = { side, height, depth, flavour };
		const lamps = Array.from({ length: group.lamps }, (_, index) =>
			arrangements[shape](index, group.lamps, slot)
		);
		return { group, shape, lamps };
	});
}
