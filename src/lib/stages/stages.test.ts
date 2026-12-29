import { describe, expect, it } from 'vitest';
import type { ElementShow, LightElement } from '#lib/elements/model.ts';
import { showOf } from '#lib/elements/showFiles.ts';
import { copiesOfThings } from '#lib/editor/showEditing.ts';
import { withSavedStage } from '#lib/editor/stageUse.ts';
import { handmadeShare, recordGenerated, seedKey } from '#lib/level/authorship.ts';
import { emptyBeatmap, readLevel, writeLevel, type Level, type Note } from '#lib/level/index.ts';
import { previewContent } from '#lib/preview/levelChoice.ts';
import { createLevelUpload } from '../../../tests/support/levelFixture';
import {
	openingShow,
	parseStage,
	savedStageOf,
	writtenStage,
	type StageContent
} from './stageContent';
import { stageIdsIn } from './stageIds';

const box: LightElement = { id: 'box', kind: 'box' };

function show(changes: Partial<ElementShow>): ElementShow {
	return { elements: [box], groups: [], paths: {}, stage: [], ...changes };
}

const content: StageContent = {
	environmentName: 'DefaultEnvironment',
	colors: {
		saberLeft: '#ff0000',
		saberRight: '#0000ff',
		environmentLeft: '#00ff00',
		environmentRight: '#00ffff',
		boostLeft: '#ffff00',
		boostRight: '#ff00ff',
		obstacle: '#ffffff'
	},
	show: show({})
};

const stage = { id: 'abcdefgh12345678', content };

function note(beat: number): Note {
	return { beat, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 };
}

function levelWith(elements?: ElementShow): Level {
	return {
		info: {
			songName: 'Song',
			songSubName: '',
			songAuthorName: 'Artist',
			levelAuthorName: 'Mapper',
			beatsPerMinute: 120,
			songFileName: 'song.ogg',
			coverFileName: 'cover.jpg',
			previewStartTime: 0,
			previewDuration: 10,
			environmentName: 'BigMirrorEnvironment',
			environmentNames: ['BigMirrorEnvironment'],
			colorSchemes: [],
			allDirectionsEnvironmentName: '',
			songTimeOffset: 0,
			shuffle: 0,
			shufflePeriod: 0.5,
			unknown: {}
		},
		difficulties: ['Easy', 'Hard'].map((name) => ({
			characteristic: 'Standard',
			name,
			fileName: `${name}Standard.dat`,
			noteJumpSpeed: 16,
			noteJumpOffset: 0,
			environmentIndex: 0,
			colorSchemeIndex: 0,
			beatmap: { ...emptyBeatmap(), notes: [1, 2, 3, 4].map(note) },
			unknown: {},
			elements
		})),
		files: new Map([['song.ogg', new Uint8Array([1])]])
	};
}

describe('the stage of a level without its song', () => {
	it('keeps what is there when the song begins', () => {
		const opening = openingShow(
			show({
				elements: [
					{
						id: 'kept',
						kind: 'box',
						cues: [
							{ beat: 0, duration: 4, position: { path: 'rise' } },
							{ beat: 32, position: { path: 'fall' } }
						]
					},
					{ id: 'later', kind: 'box', brightness: 0, cues: [{ beat: 8, brightness: 1 }] },
					{ id: 'atStart', kind: 'box', brightness: 0, cues: [{ beat: 0, brightness: 1 }] }
				],
				groups: [
					{ id: 'group', members: ['kept', { id: 'atStart', from: 16 }] },
					{ id: 'gone', members: ['later'] }
				],
				paths: { rise: [[0, 0, 0, 0]], fall: [[0, 0, 0, 0]] },
				stage: [
					{ beat: 0, fogDensity: 1 },
					{ beat: 4, brightness: 0 }
				]
			})
		);
		expect(opening.show.elements.map(({ id }) => id)).toEqual(['kept', 'atStart']);
		expect(opening.show.groups).toEqual([{ id: 'group', members: ['kept'] }]);
		expect(opening.show.elements[0].cues).toHaveLength(1);
		expect(Object.keys(opening.show.paths)).toEqual(['rise']);
		expect(opening.show.stage).toHaveLength(1);
		expect(opening.leftOut).toBe(6);
		expect(openingShow(opening.show).leftOut).toBe(0);
	});

	it('leaves out all that a hidden group holds', () => {
		const groups = [{ id: 'group', members: ['box'], brightness: 0 }];
		expect(openingShow(show({ groups })).show).toMatchObject({ elements: [], groups: [] });
	});

	it('is read back as it was written', () => {
		expect(parseStage(writtenStage(content))).toEqual(content);
	});

	it('is refused if it holds more than it may', () => {
		const refused = (changes: Partial<StageContent>) => () =>
			parseStage(writtenStage({ ...content, ...changes }));
		const late = show({ elements: [{ ...box, cues: [{ beat: 4, brightness: 0 }] }] });
		const crowd: LightElement = {
			...box,
			arrangement: {
				type: 'row',
				count: 6000,
				spacing: [1, 0, 0],
				twist: 0,
				radius: 1,
				degrees: 360
			}
		};
		expect(refused({ show: late })).toThrow('times of a song');
		expect(refused({ show: show({ elements: [] }) })).toThrow('needs elements');
		expect(refused({ show: show({ elements: [crowd] }) })).toThrow('at most 5,000');
		expect(refused({ environmentName: 'Nowhere' })).toThrow('no such stage');
		expect(refused({ colors: { ...content.colors, obstacle: 'red' } })).toThrow('cannot be saved');
		expect(() => parseStage('nonsense')).toThrow('cannot be saved');
	});
});

describe('using a saved stage', () => {
	const own = show({ elements: [{ id: 'own', kind: 'dot' }] });

	it('replaces stage, colours and elements of all difficulties', () => {
		const level = withSavedStage(levelWith(own), stage, 'replace');
		const [easy, hard] = level.difficulties;
		expect(previewContent(level, hard)).toMatchObject({
			environmentName: 'DefaultEnvironment',
			colors: content.colors
		});
		expect(easy.elements).toBe(hard.elements);
		expect(showOf(hard).elements).toHaveLength(1);
		expect(stageIdsIn([showOf(hard)])).toEqual([stage.id]);
	});

	it("adds the elements to one's own and leaves the rest", () => {
		const level = withSavedStage(levelWith(own), stage, 'add');
		const [easy, hard] = level.difficulties;
		expect(level.info.environmentName).toBe('BigMirrorEnvironment');
		expect(easy.elements).toBe(hard.elements);
		expect(showOf(hard).elements.map(({ kind }) => kind)).toEqual(['dot', 'box']);
	});

	it('can be added twice, and copies stay of the stage', () => {
		const once = withSavedStage(levelWith(), stage, 'add');
		const twice = showOf(withSavedStage(once, stage, 'add').difficulties[0]);
		const ids = twice.elements.map(({ id }) => id);
		expect(new Set(ids).size).toBe(2);
		const copies = copiesOfThings(twice, ids, () => 'copy');
		expect(stageIdsIn([{ ...twice, ...copies }])).toEqual([stage.id]);
	});

	it('is what gets saved again', () => {
		const level = withSavedStage(levelWith(), stage, 'replace');
		const saved = savedStageOf(level, level.difficulties[0]);
		expect(saved.leftOut).toBe(0);
		expect(saved.content.colors).toEqual(content.colors);
	});

	it('does not make a generated level count as made by hand', async () => {
		const uploaded = await readLevel(createLevelUpload({ noteCount: 8 }));
		const info = { ...uploaded.info, unknown: { _customData: { [seedKey]: 7 } } };
		const generated = recordGenerated({ ...uploaded, info });
		const used = withSavedStage(generated, stage, 'replace');
		expect(handmadeShare(used)).toBe(0);
		expect(handmadeShare(await readLevel(await writeLevel(used)))).toBe(0);
	});
});
