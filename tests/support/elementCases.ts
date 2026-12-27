/**
 * Shows and what has to come out of them at some beats. `tests/cases/elements.json` holds the same with the results,
 * for every program that plays shows. `tools/decoration/cases.ts` writes it.
 */
import { rgbNumbers, paletteOf } from '../../src/lib/elements/colorWeights';
import { lampFor, type ColoredGroup } from '../../src/lib/elements/drivers';
import { easingNames } from '../../src/lib/elements/easings';
import { FlashLimit } from '../../src/lib/elements/flashLimit';
import type { StageTurns } from '../../src/lib/elements/groupNodes';
import { newElement } from '../../src/lib/elements/kinds';
import { matrixNumbers } from '../../src/lib/elements/matrices';
import { memberRanks } from '../../src/lib/elements/memberOrder';
import {
	isBuiltIn,
	memberId,
	pieceKinds,
	shapeKinds,
	stageTargets,
	type LightElement
} from '../../src/lib/elements/model';
import { parseShow } from '../../src/lib/elements/parse';
import { lightSize } from '../../src/lib/elements/shapes';
import {
	channelNumbers,
	effectStep,
	lightNumbers,
	ShowPlayer,
	type ShowMoment
} from '../../src/lib/elements/showPlayer';

type Json = Record<string, unknown>;

/** What the level and its stage do, the same at every beat. */
const surroundings = {
	beatsPerMinute: 120,
	palette: {
		left: '#ff3366',
		right: '#33ccff',
		white: '#ffffff',
		leftBoost: '#ff8000',
		rightBoost: '#0080ff'
	},
	/** By basic event type. */
	events: [
		[0.1, 0.2, 0.3],
		[0.9, 0.1, 0.4],
		[0, 0, 0],
		[0.2, 0.8, 1],
		[0.5, 0.5, 0.5]
	],
	/** The lamps of every light group with colours. */
	groups: [
		{
			id: 3,
			lamps: [
				[0.3, 0.25, 0.5],
				[0.3, 0.5, 0.5]
			]
		},
		{
			id: 7,
			lamps: [
				[0.7, 0.25, 0.5],
				[0.7, 0.5, 0.5],
				[0.7, 0.75, 0.5]
			]
		}
	],
	/** Degrees by ring or laser; after the last one comes the first again. */
	rings: [10, 25, 45, 70],
	leftLasers: [15, 30, 50],
	rightLasers: [-15, -30, -50]
};

const turns: StageTurns = {
	ringAngle: (ring) => surroundings.rings[ring % 4],
	laserAngle(side, laser) {
		if (side === 'left') {
			return surroundings.leftLasers[laser % 3];
		}
		return surroundings.rightLasers[laser % 3];
	}
};

interface CaseInput {
	name: string;
	show: Json;
	beats: number[];
	/** Whether the stage is lit by light groups instead of basic events. */
	hasGroups?: boolean;
	isCalm?: boolean;
}

const line = { kind: 'line', scale: [0.05, 3, 0.05] };

function row(count: number, more: Json = {}): Json {
	return { type: 'row', count, spacing: [2, 0, 0], ...more };
}

function show(elements: Json[], more: Json = {}): Json {
	return { version: 1, elements, ...more };
}

const points = ['a', 'b', 'c', 'd', 'e'];
function dots(places: number[][]): Json[] {
	return places.map((position, index) => ({ id: points[index], kind: 'dot', position }));
}

function memberOrderShow(order: string, delay = 1): Json {
	const members = dots([
		[-4, 0, 0],
		[1, 0, 0],
		[0, 0, 0],
		[4, 0, 0],
		[0, -1, 0]
	]);
	const group = {
		id: 'all',
		members: points,
		order,
		seed: 7,
		cues: [{ beat: 0, delay, each: true, brightness: 0 }]
	};
	return show(members, { groups: [group] });
}

const placeCases: CaseInput[] = [
	{
		name: 'place: around z, then x, then y, then moved',
		show: show([
			{ id: 'a', kind: 'box', position: [1, 2, -3], rotation: [10, 20, 30], scale: [1, 2, 0.5] }
		]),
		beats: [0]
	},
	{
		name: 'place: the example of the document',
		show: show(
			[
				{ id: 'a', ...line, color: 'left' },
				{ id: 'b', ...line, rotation: [0, 0, 90], color: 'right' }
			],
			{
				groups: [
					{
						id: 'wheel',
						members: ['a', 'b'],
						position: [0, 3, -20],
						cues: [
							{
								beat: 16,
								duration: 2,
								easing: 'outBack',
								delay: 0.25,
								each: true,
								scale: [0.05, 9, 0.05]
							},
							{
								beat: 20,
								repeat: 1000,
								rotation: [
									[0, 0, 0, 0],
									[8, 0, 0, 360]
								]
							}
						]
					}
				]
			}
		),
		beats: [0, 16.1, 17, 19, 21, 29.5]
	},
	{
		name: 'copies: a row starts at the element, except from side to side, and only copies are scaled',
		show: show([
			{
				id: 'a',
				kind: 'box',
				position: [0, 1, -5],
				rotation: [0, 90, 0],
				scale: [0.5, 2, 1],
				arrangement: row(3, { spacing: [2, 0.5, -3], twist: 15 }),
				mirror: 'same',
				motion: { type: 'spin', axis: 'z', speed: 0.1, each: true }
			}
		]),
		beats: [0, 3]
	},
	{
		name: 'copies: a ring that moves as a whole',
		show: show([
			{
				id: 'a',
				kind: 'bar',
				arrangement: { type: 'ring', count: 4, radius: 2 },
				motion: { type: 'sway', axis: 'x', speed: 0.25, amount: 30, each: false }
			}
		]),
		beats: [0, 1, 2.5]
	},
	{
		name: 'copies: a part of a ring ends, a fan is centred',
		show: show([
			{ id: 'a', kind: 'bar', arrangement: { type: 'ring', count: 3, radius: 2, degrees: 90 } },
			{ id: 'b', kind: 'bar', arrangement: { type: 'fan', count: 3, degrees: 60 } }
		]),
		beats: [0]
	},
	{
		name: 'copies: a ring opens evenly to a full circle, which counts otherwise than a part',
		show: show([
			{
				id: 'a',
				kind: 'dot',
				arrangement: { type: 'ring', count: 4, radius: 1, degrees: 0 },
				cues: [
					{ beat: 0, duration: 1, degrees: 360 },
					{ beat: 2, duration: 1, radius: 3, delay: 0.5 },
					{ beat: 4, spacing: [9, 9, 9], twist: 45 }
				]
			}
		]),
		beats: [0, 0.5, 1, 3]
	},
	{
		name: 'motion: floating, and turned by the stage',
		show: show([
			{ id: 'a', kind: 'box', motion: { type: 'float', axis: 'y', speed: 0.5, amount: 2 } },
			{
				id: 'b',
				kind: 'box',
				arrangement: row(5),
				motion: { type: 'rings', axis: 'z', each: true }
			},
			{ id: 'c', kind: 'box', arrangement: row(2), motion: { type: 'leftLasers', axis: 'x' } },
			{
				id: 'd',
				kind: 'box',
				arrangement: row(2),
				motion: { type: 'rightLasers', axis: 'y', each: false }
			}
		]),
		beats: [0.25]
	},
	{
		name: 'calm: nothing moves by itself, cues are at their end at once, light fades',
		isCalm: true,
		show: show([
			{
				id: 'a',
				kind: 'box',
				motion: { type: 'spin', axis: 'z', speed: 1 },
				cues: [
					{ beat: 1, duration: 4, position: [4, 0, 0], brightness: 0 },
					{
						beat: 8,
						position: [
							[0, 1, 0, 0],
							[4, 2, 0, 0]
						]
					}
				]
			}
		]),
		beats: [0.5, 2, 8.5]
	}
];

const cueCases: CaseInput[] = [
	{
		name: 'cue: every easing, one element for each',
		show: show(
			easingNames.map((easing) => ({
				id: easing,
				kind: 'dot',
				cues: [{ beat: 0, duration: 1, easing, position: [1, 0, 0] }]
			}))
		),
		beats: [0, 0.1, 0.25, 0.45, 0.5, 0.7, 0.9, 1]
	},
	{
		name: 'cue: a later one goes on from where the one before is cut off',
		show: show([
			{
				id: 'a',
				kind: 'dot',
				cues: [
					{ beat: 0, duration: 8, position: [8, 0, 0] },
					{ beat: 4, duration: 4, position: [0, 4, 0] },
					{ beat: 6, duration: 2, scale: [3, 3, 3] }
				]
			}
		]),
		beats: [2, 4, 6, 8]
	},
	{
		name: 'cue: of two at one beat the later one starts from the earlier one',
		show: show([
			{
				id: 'a',
				kind: 'dot',
				cues: [
					{ beat: 1, position: [10, 0, 0] },
					{ beat: 1, duration: 2, position: [0, 0, 0] }
				]
			}
		]),
		beats: [0.5, 1, 2, 3]
	},
	{
		name: 'cue: delays that differ, also in one list',
		show: show([
			{
				id: 'a',
				kind: 'dot',
				arrangement: row(3, { spacing: [0, 0, -1] }),
				cues: [
					{ beat: 0, duration: 1, delay: 2, position: [10, 0, 0] },
					{ beat: 1, duration: 1, position: [20, 0, 0] },
					{ beat: 1.5, duration: 1, delay: -0.5, position: [30, 0, 0] }
				]
			}
		]),
		beats: [0.5, 1.25, 1.75, 2.25, 3, 4.5, 6]
	},
	{
		name: 'cue: repeated values and paths keep their end',
		show: show([
			{
				id: 'a',
				kind: 'dot',
				cues: [{ beat: 0, duration: 1, repeat: 2, position: [4, 0, 0] }]
			},
			{
				id: 'b',
				kind: 'dot',
				cues: [
					{
						beat: 0,
						repeat: 1,
						easing: 'inQuad',
						position: [
							[0, 0, 0, 0],
							[1, 0, 2, 0],
							[2, 4, 2, 0]
						]
					}
				]
			}
		]),
		beats: [0.5, 1.5, 2.75, 3, 4, 9]
	},
	{
		name: 'path: easings, jumps and curves, inline and by name',
		show: show(
			[
				{
					id: 'a',
					kind: 'dot',
					cues: [
						{
							beat: 1,
							position: [
								[0.5, 0, 0, 0],
								[1, 1, 0, 0, 'outQuad'],
								[1, 5, 0, 0],
								[2, 5, 3, 0, 'spline'],
								[3, 0, 3, -2, 'inOutSine', 'spline'],
								[4, 0, 0, 0, 'spline']
							]
						}
					]
				},
				{ id: 'b', kind: 'dot', cues: [{ beat: 0, duration: 2, position: { path: 'way' } }] },
				{ id: 'c', kind: 'dot', cues: [{ beat: 1, duration: 8, position: { path: 'way' } }] }
			],
			{
				paths: {
					way: [
						[0, 0, 0, 0],
						[4, 4, 4, 4]
					]
				}
			}
		),
		beats: [0, 1.25, 1.75, 2, 2.25, 3.5, 4.5, 6]
	},
	{
		name: 'turn: each angle by itself, or the shortest way',
		show: show([
			{ id: 'a', kind: 'box', cues: [{ beat: 0, duration: 1, rotation: [0, 270, 0] }] },
			{
				id: 'b',
				kind: 'box',
				cues: [{ beat: 0, duration: 1, turn: 'short', rotation: [0, 270, 0] }]
			},
			{
				id: 'c',
				kind: 'box',
				rotation: [10, 20, 30],
				cues: [
					{
						beat: 0,
						turn: 'short',
						rotation: [
							[0, 0, 0, 0],
							[1, 80, 170, -170, 'outBack'],
							[2, -30, 0, 40]
						]
					}
				]
			}
		]),
		beats: [0, 0.25, 0.5, 0.75, 1.5]
	}
];

const twoBoxes = [
	{ id: 'a', kind: 'box', position: [1, 0, 0] },
	{ id: 'b', kind: 'box', position: [2, 0, 0] }
];

const groupCases: CaseInput[] = [
	{
		name: 'group: moves, turns and grows its members around its pivot',
		show: show(twoBoxes, {
			groups: [
				{
					id: 'g',
					members: ['a', 'b'],
					position: [0, 5, 0],
					rotation: [0, 0, 90],
					scale: [2, 2, 2],
					pivot: [1, 0, 0],
					motion: { type: 'spin', axis: 'y', speed: 0.25 }
				}
			]
		}),
		beats: [0, 1]
	},
	{
		name: 'group: in the order of the file, each once, in two ways into the same one',
		show: show(twoBoxes, {
			groups: [
				{ id: 'first', members: ['a', 'b'], rotation: [0, 0, 90], brightness: 0.5, glow: 0.5 },
				{ id: 'second', members: ['first', 'b'], position: [0, 0, -1], color: '#808080' },
				{ id: 'third', members: ['first', 'second'], scale: [2, 1, 1], brightness: 0.5 }
			]
		}),
		beats: [0]
	},
	{
		name: 'group: a member for some time, listed twice, and inside a group that is itself one for some time',
		show: show(twoBoxes, {
			groups: [
				{
					id: 'g',
					members: ['a', { id: 'b', from: 1, to: 2 }, { id: 'b', from: 3 }],
					position: [0, 1, 0],
					color: '#0000ff',
					cues: [{ beat: 0, delay: 0.25, each: true, scale: [2, 2, 2] }]
				},
				{ id: 'h', members: [{ id: 'g', to: 3.5 }], position: [0, 10, 0], brightness: 0.5 }
			]
		}),
		beats: [0, 0.25, 1, 1.5, 2, 3, 3.5]
	},
	{
		name: 'group: cues for each member replace its own, the others come on top',
		show: show(
			[
				{ ...twoBoxes[0], cues: [{ beat: 1, position: [7, 0, 0] }] },
				{
					...twoBoxes[1],
					cues: [
						{ beat: 2, position: [8, 0, 0] },
						{ beat: 3, brightness: 0.25 }
					]
				}
			],
			{
				groups: [
					{
						id: 'g',
						members: ['a', 'b'],
						cues: [
							{ beat: 1, each: true, duration: 2, position: [0, 3, 0] },
							{ beat: 1, position: [0, 0, -5], brightness: 0.5 }
						]
					},
					{
						id: 'h',
						members: ['g', 'b'],
						cues: [
							{ beat: 1, each: true, position: [0, 0, -100] },
							{ beat: 4, each: true, brightness: 2, color: 'left' }
						]
					}
				]
			}
		),
		beats: [0, 1, 2, 2.5, 4]
	},
	{
		name: 'group: a colour that only a cue gives is there at once',
		show: show(twoBoxes, {
			groups: [
				{
					id: 'g',
					members: ['a'],
					cues: [
						{ beat: 1, duration: 2, color: '#00ff00' },
						{ beat: 4, duration: 2, color: '#0000ff' }
					]
				}
			]
		}),
		beats: [0, 1.5, 5]
	},
	...['listed', 'middle', 'distance', 'random'].map((order) => ({
		name: `order: ${order}`,
		show: memberOrderShow(order),
		beats: [0, 1, 2, 3, 4]
	})),
	{ name: 'order: the last ones first', show: memberOrderShow('middle', -1), beats: [0, 1, 2] }
];

const channel = { light: 'always', color: 'white' };

const lightCases: CaseInput[] = [
	...[false, true].map((hasGroups) => ({
		name: `light: followed on a stage lit by ${['events', 'groups'][Number(hasGroups)]}`,
		hasGroups,
		show: show([
			{
				id: 'a',
				kind: 'hexagon',
				arrangement: row(4),
				mirror: 'swapped',
				channels: [
					{ light: { event: 3 }, color: 'left', rest: 0.25 },
					{ light: { group: 7 }, color: 'light', brightness: 2 },
					{ light: { group: 9 }, color: 'rightBoost', rest: 0.5 }
				]
			}
		]),
		beats: [0]
	})),
	{
		name: 'light: effects',
		show: show([
			{
				id: 'a',
				kind: 'hexagon',
				arrangement: row(4),
				channels: [
					{ ...channel, effect: 'pulse', speed: 4 },
					{ ...channel, effect: 'chase', speed: 0.5, offset: 0.7 },
					{ ...channel, effect: 'breathe', speed: 0.25 }
				]
			},
			{
				id: 'b',
				kind: 'bar',
				channels: [
					{ ...channel, effect: 'sweep', speed: 0.5 },
					{ ...channel, color: 'left', effect: 'flow', speed: -0.5 }
				]
			}
		]),
		beats: [0, 0.3, 1.7]
	},
	{
		name: 'light: colours blend from one to the other, also swapped on the other side',
		show: show([
			{
				id: 'a',
				kind: 'plate',
				position: [3, 1, -9],
				mirror: 'swapped',
				color: 'left',
				glow: 0.5,
				channels: [channel, channel],
				cues: [
					{ beat: 0, duration: 2, color: ['#ff0000', 'rightBoost'], brightness: 3, glow: 2 },
					{
						beat: 4,
						easing: 'outExpo',
						color: [
							[0, 'white'],
							[1, 'left', 'inSine'],
							[2, '#00ff00', 'spline']
						]
					}
				]
			}
		]),
		beats: [0, 1, 2, 4.05, 4.3]
	},
	{
		name: 'light: at brightness 0, or as thin as a line, it is not there',
		show: show([
			{ id: 'a', kind: 'box', brightness: 0 },
			{ id: 'b', kind: 'box', scale: [1, 0, 0] },
			{ id: 'c', kind: 'plate', scale: [1, 1, 0] },
			{ id: 'd', kind: 'box', cues: [{ beat: 1, brightness: 0 }] }
		]),
		beats: [0, 1]
	}
];

const stageCases: CaseInput[] = [
	{
		name: 'stage: brightness and fog',
		show: show([], {
			stage: {
				cues: [
					{ beat: 1, duration: 2, easing: 'inOutSine', brightness: 0.5, fogDensity: 0.5 },
					{
						beat: 4,
						fogOffset: [
							[0, 1],
							[1, 2]
						],
						fogFloor: -3,
						fogHeight: 10
					},
					{ beat: 5, duration: 1, easing: 'outBack', brightness: 1 }
				]
			}
		}),
		beats: [0, 1.5, 2, 4.5, 5.5]
	},
	{
		name: 'stage: parts of it, only what is said about them',
		show: show(
			[
				{ id: 'hidden', kind: 'stageObject', find: 'Environment.*.Ring', brightness: 0 },
				{ id: 'shown', kind: 'stageObject', find: 'Environment.0.Ring', brightness: 1 },
				{
					id: 'moved',
					kind: 'stageObject',
					find: 'Logo',
					where: 'end',
					position: [0, 9, -30],
					duplicates: 2,
					cues: [{ beat: 1, duration: 1, delay: 1, position: [0, 0, -30] }]
				},
				{
					id: 'relit',
					kind: 'stageObject',
					find: 'Laser',
					where: 'anywhere',
					relit: true,
					cues: [
						{ beat: 1, brightness: 2 },
						{ beat: 2, duration: 2, color: 'left' }
					]
				},
				{ id: 'untouched', kind: 'stageObject', find: 'Floor' }
			],
			{
				groups: [
					{ id: 'g', members: ['moved', 'relit'], position: [1, 0, 0] },
					{
						id: 'h',
						members: ['relit'],
						cues: [{ beat: 3, brightness: 0.5, color: '#112233' }]
					}
				]
			}
		),
		beats: [0, 1, 1.5, 2.5, 3]
	}
];

function usualElements(): Json[] {
	return [...pieceKinds, ...shapeKinds].map((kind) => ({ ...newElement(kind, kind) }));
}

const inputs: CaseInput[] = [
	...placeCases,
	...cueCases,
	...groupCases,
	...lightCases,
	...stageCases,
	{ name: 'kinds: every one as the editor adds it', show: show(usualElements()), beats: [0, 1.3] }
];

function momentAt(beat: number, { hasGroups, isCalm = false }: Partial<CaseInput>): ShowMoment {
	let groups: ColoredGroup[] = [];
	if (hasGroups === true) {
		groups = surroundings.groups.map(({ id, lamps }) => ({ id, lamps: lamps.length }));
	}
	const { palette, beatsPerMinute } = surroundings;
	return {
		beat,
		beatsPerMinute,
		isCalm,
		turns,
		lights: {
			palette: paletteOf(Object.values(palette).map(rgbNumbers)),
			driven(light, copy) {
				if (light === 'always') {
					return { rgb: [1, 1, 1], strength: 1 };
				}
				const lamp = lampFor(light, copy, groups);
				let rgb = [0, 0, 0];
				if ('event' in lamp) {
					rgb = surroundings.events[lamp.event];
				} else {
					rgb = surroundings.groups.find(({ id }) => id === lamp.group)?.lamps[lamp.lamp] || rgb;
				}
				return { rgb, strength: Math.max(...rgb) };
			}
		}
	};
}

function channelsAt({ lights, copies }: ShowPlayer, number: number): number[][] {
	return copies[number].channels.map((_, index) => {
		const at = number * lightNumbers + index * channelNumbers;
		const [red, green, blue, along] = lights.subarray(at, at + channelNumbers);
		const effect = Math.floor(along / effectStep);
		return [red, green, blue, effect, along - effect * effectStep];
	});
}

function copiesAt(player: ShowPlayer) {
	return player.copies.map(({ part, index, isAcross }, number) => {
		const copy: Json = { id: part.element.id, copy: index };
		if (isAcross) {
			copy.isAcross = true;
		}
		const at = number * matrixNumbers;
		const brightness = player.brightness[number];
		if (brightness === 0) {
			return { ...copy, brightness };
		}
		return {
			...copy,
			matrix: [...player.matrices.subarray(at, at + matrixNumbers)],
			brightness,
			glow: player.glow[number],
			channels: channelsAt(player, number)
		};
	});
}

function numbersOrNothing(numbers: Float64Array | undefined): number[] | undefined {
	return numbers && [...numbers];
}

function stageAt({ stage }: ShowPlayer, beat: number) {
	return {
		values: Object.fromEntries(
			stageTargets.map((name) => {
				if (name === 'brightness') {
					return [name, stage.brightness(beat)];
				}
				return [name, stage.value(name, beat)];
			})
		),
		objects: stage.copies.map((copy) => ({
			id: copy.element.id,
			copy: copy.index,
			position: numbersOrNothing(copy.position),
			rotation: numbersOrNothing(copy.rotation),
			scale: numbersOrNothing(copy.scale),
			around: [...copy.around],
			brightness: copy.brightness,
			glow: copy.glow,
			color: numbersOrNothing(copy.color)
		}))
	};
}

function solved(input: CaseInput) {
	const player = new ShowPlayer(parseShow(input.show));
	const moments = input.beats.map((beat) => {
		player.at(momentAt(beat, input));
		return { beat, copies: copiesAt(player), stage: stageAt(player, beat) };
	});
	return {
		name: input.name,
		isCalm: input.isCalm === true,
		hasGroups: input.hasGroups === true,
		show: input.show,
		moments
	};
}

interface FlashInput {
	name: string;
	show: Json;
	framesPerSecond: number;
	seconds: number;
}

function blinking(id: string, position: number[], perSecond: number, more: Json = {}): Json {
	const beats = 120 / 60;
	const run = beats / perSecond;
	return {
		id,
		kind: 'box',
		position,
		cues: [
			{
				beat: 0,
				repeat: 1000,
				brightness: [
					[0, 1],
					[run / 2, 1],
					[run / 2, 0],
					[run, 0]
				]
			}
		],
		...more
	};
}

const flashInputs: FlashInput[] = [
	{
		name: 'flash: one light, ten times a second',
		show: show([blinking('a', [0, 2, -5], 10)]),
		framesPerSecond: 60,
		seconds: 2
	},
	{
		name: 'flash: three times a second is allowed',
		show: show([blinking('a', [0, 2, -5], 2.9)]),
		framesPerSecond: 60,
		seconds: 2
	},
	{
		name: 'flash: twinkling in different places, each at its own speed, one of them moving',
		show: show([
			blinking('a', [-5, 2, -5], 3),
			blinking('b', [5, 2, -5], 7),
			blinking('c', [0, 8, -5], 11),
			blinking('d', [0, 1, 6], 2, {
				kind: 'star',
				motion: { type: 'float', axis: 'x', amount: 5, speed: 0.5 }
			}),
			{ id: 'e', kind: 'plate', position: [4, 2, -5], color: '#406080' }
		]),
		framesPerSecond: 72,
		seconds: 2
	},
	{
		name: 'flash: from white to red of the same brightness',
		show: show([
			{
				id: 'a',
				kind: 'plate',
				position: [0, 1.7, -3],
				cues: [
					{
						beat: 0,
						repeat: 100,
						color: [
							[0, '#363636'],
							[0.1, '#363636'],
							[0.1, '#ff0000'],
							[0.2, '#ff0000']
						]
					}
				]
			}
		]),
		framesPerSecond: 60,
		seconds: 1.5
	},
	{
		name: 'flash: the stage and its parts count in the whole',
		show: show(
			[
				{
					id: 'a',
					kind: 'stageObject',
					find: 'Laser',
					relit: true,
					cues: [
						{
							beat: 0,
							repeat: 100,
							brightness: [
								[0, 9],
								[0.1, 9],
								[0.1, 0],
								[0.2, 0]
							]
						}
					]
				}
			],
			{
				stage: {
					cues: [
						{
							beat: 1,
							repeat: 100,
							brightness: [
								[0, 0],
								[0.25, 1]
							]
						}
					]
				}
			}
		),
		framesPerSecond: 60,
		seconds: 2
	}
];

export function sizesOf({ copies }: ShowPlayer): number[] {
	return copies.map(({ part: { element } }) => {
		if (!isBuiltIn(element.kind)) {
			return 1;
		}
		return lightSize(element.kind);
	});
}

function solvedFlashes({ name, show: file, framesPerSecond, seconds }: FlashInput) {
	const player = new ShowPlayer(parseShow(file));
	const limit = new FlashLimit(player, sizesOf(player));
	const frames = Array.from({ length: framesPerSecond * seconds }, (_, frame) => {
		const now = frame / framesPerSecond;
		const beat = (now * surroundings.beatsPerMinute) / 60;
		player.at(momentAt(beat, {}));
		limit.apply(player.stage.brightness(beat), now);
		return {
			seconds: now,
			beat,
			shares: [...limit.shares],
			stageShares: [...limit.stageShares],
			stageBrightness: limit.stageBrightness
		};
	});
	return { name, show: file, frames };
}

const refused: Record<string, unknown> = {
	'no version': { elements: [] },
	'another version': { version: 2, elements: [] },
	'elements that are no list': { version: 1, elements: {} },
	'an unknown kind': show([{ id: 'a', kind: 'constructor' }]),
	'an empty id': show([{ id: '', kind: 'dot' }]),
	'an id of 101 characters': show([{ id: 'a'.repeat(101), kind: 'dot' }]),
	'an id twice': show([
		{ id: 'a', kind: 'dot' },
		{ id: 'a', kind: 'box' }
	]),
	'a group with the id of an element': show([{ id: 'a', kind: 'dot' }], {
		groups: [{ id: 'a', members: [] }]
	}),
	'too few numbers': show([{ id: 'a', kind: 'dot', position: [0, 1] }]),
	'a number as text': show([{ id: 'a', kind: 'dot', rotation: ['0', 0, 0] }]),
	'a colour that is code': show([{ id: 'a', kind: 'dot', color: '#fff;}' }]),
	'the light of a channel as the colour of an element': show([
		{ id: 'a', kind: 'dot', color: 'light' }
	]),
	'too many colours': show([{ id: 'a', kind: 'dot', color: ['left', 'right'] }]),
	'too few channels': show([{ id: 'a', kind: 'hexagon', channels: [channel] }]),
	'too many copies': show([{ id: 'a', kind: 'dot', arrangement: row(100_001) }]),
	'half a copy': show([{ id: 'a', kind: 'dot', arrangement: row(1.5) }]),
	'a brightness below 0': show([{ id: 'a', kind: 'dot', brightness: -1 }]),
	'a cue without a beat': show([{ id: 'a', kind: 'dot', cues: [{ brightness: 1 }] }]),
	'a path that goes back in time': show([
		{
			id: 'a',
			kind: 'dot',
			cues: [
				{
					beat: 0,
					brightness: [
						[1, 1],
						[0, 1]
					]
				}
			]
		}
	]),
	'an empty path': show([{ id: 'a', kind: 'dot', cues: [{ beat: 0, position: [[]] }] }]),
	'a path of places for a brightness': show([
		{ id: 'a', kind: 'dot', cues: [{ beat: 0, brightness: [[0, 1, 2, 3]] }] }
	]),
	'a path that does not exist': show([
		{ id: 'a', kind: 'dot', cues: [{ beat: 0, position: { path: 'none' } }] }
	]),
	'an unknown easing': show([
		{ id: 'a', kind: 'dot', cues: [{ beat: 0, easing: 'easeInSine', brightness: 0 }] }
	]),
	'a group that holds itself': show([], { groups: [{ id: 'g', members: ['g'] }] }),
	'a group that holds one below it': show([], {
		groups: [
			{ id: 'g', members: ['h'] },
			{ id: 'h', members: [] }
		]
	}),
	'groups in groups that multiply': show([{ id: 'a', kind: 'dot' }], {
		groups: Array.from({ length: 24 }, (_, index) => ({
			id: `g${index}`,
			members: Array(2).fill(['a', `g${index - 1}`][Number(index > 0)])
		}))
	}),
	'a stage object without a path': show([{ id: 'a', kind: 'stageObject' }]),
	'an uploaded shape without its id': show([{ id: 'a', kind: 'uploaded' }])
};

/** The files of a level folder, and which show each difficulty has; without one if the level is refused. */
const folders = [
	{
		name: 'shared, whatever the case of the names, and one without a show',
		beatmaps: ['ExpertStandard.dat', 'HardStandard.dat', 'Easy.dat'],
		files: {
			'ExpertStandard.elements.dat': show([{ id: 'a', kind: 'dot' }]),
			'hardstandard.elements.dat': { version: 1, sameAs: 'expertSTANDARD' }
		},
		showOf: ['ExpertStandard.elements.dat', 'ExpertStandard.elements.dat', null]
	},
	{
		name: 'names one that is shared itself',
		beatmaps: ['A.dat', 'B.dat', 'C.dat'],
		files: {
			'A.elements.dat': { version: 1, sameAs: 'B' },
			'B.elements.dat': { version: 1, sameAs: 'C' },
			'C.elements.dat': show([{ id: 'a', kind: 'dot' }])
		}
	},
	{
		name: 'names one that does not exist',
		beatmaps: ['A.dat'],
		files: { 'A.elements.dat': { version: 1, sameAs: '../B' } }
	},
	{
		name: 'names one without a show',
		beatmaps: ['A.dat', 'B.dat'],
		files: { 'A.elements.dat': { version: 1, sameAs: 'B' } }
	}
];

function ranksCases() {
	const members = Array.from({ length: 12 }, (_, index) => ({
		id: `m${index}`,
		kind: 'dot',
		position: [index % 5, Math.floor(index / 5), 0]
	})) as LightElement[];
	const things = new Map(members.map((member) => [member.id, member]));
	return (['listed', 'middle', 'distance', 'random'] as const).flatMap((order) =>
		[0, 1, 4_000_000_000].map((seed) => {
			const group = { id: 'g', members: members.map(({ id }) => id), order, seed };
			const { ranks, count } = memberRanks(group, things);
			const ofMembers = group.members.map((member) => ranks.get(memberId(member)));
			return { order, seed, ranks: ofMembers, count };
		})
	);
}

/** Everything that stands in the JSON file. */
export function elementCases() {
	return {
		about: 'See docs/elements.md, "Test cases". Written by tools/decoration/cases.ts.',
		surroundings,
		shows: inputs.map(solved),
		flashes: flashInputs.map(solvedFlashes),
		ranks: {
			places: Array.from({ length: 12 }, (_, index) => [index % 5, Math.floor(index / 5), 0]),
			orders: ranksCases()
		},
		sizes: Object.fromEntries(shapeKinds.map((kind) => [kind, lightSize(kind)])),
		folders,
		refused: Object.entries(refused).map(([name, file]) => ({ name, file }))
	};
}
