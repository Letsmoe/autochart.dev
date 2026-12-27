import { zipSync } from 'fflate';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { showLimits, type LightElement } from '#lib/elements/model.ts';
import { showOf } from '#lib/elements/showFiles.ts';
import { readLevel } from '#lib/level/index.ts';
import { levelFiles } from '../../../tests/support/levelFixture';
import { addDifficulty } from './difficulties';
import { EditorState } from './editorState.svelte';

let editor: EditorState;

/** Stands for the browser's player, which these tests do not hear. */
class SilentAudio {
	pause = () => {};
	removeAttribute = () => {};
}

beforeAll(() => vi.stubGlobal('Audio', SilentAudio));
afterAll(() => vi.unstubAllGlobals());

beforeEach(async () => {
	const level = await readLevel(zipSync(levelFiles()));
	editor = new EditorState(level, { progressId: '', publishedId: '', isKept: true });
	editor.playback.durationSeconds = 60;
	editor.elements.active = true;
});

function positionOf({ position }: LightElement): number[] {
	return position || [0, 0, 0];
}

describe('light elements in the editor', () => {
	it('are added, chosen, moved in one step and undone', () => {
		const { elements } = editor;
		elements.add('ring');
		const [ring] = elements.all;
		expect(elements.main).toBe(ring);

		elements.place(ring.id, { position: [1, 2, -30] }, 'drag-1');
		elements.place(ring.id, { position: [2, 2, -30] }, 'drag-1');
		expect(elements.main?.position).toEqual([2, 2, -30]);

		editor.undo();
		expect(elements.all).toEqual([ring]);
		editor.undo();
		expect(elements.all).toEqual([]);
		editor.redo();
		expect(showOf(editor.difficulty).elements).toEqual([ring]);
	});

	it('take the actions on a selection over from the notes', () => {
		const { elements } = editor;
		elements.add('neonBar');
		editor.copySelection();
		editor.pasteAtCursor();
		expect(elements.all).toHaveLength(2);
		expect(elements.all[0].id).not.toBe(elements.all[1].id);

		editor.selectAll();
		expect(elements.selected).toHaveLength(2);
		const [before] = elements.all;
		editor.moveSelection(0, 1, 0);
		expect(positionOf(elements.all[0])[0]).toBeCloseTo(positionOf(before)[0] + 0.25);
		editor.mirrorSelection();
		expect(positionOf(elements.all[0])[0]).toBeCloseTo(-positionOf(before)[0] - 0.25);

		editor.deleteSelection();
		expect(elements.all).toEqual([]);
		expect(editor.difficulty.beatmap.notes).toHaveLength(40);
	});

	it('leave the notes their actions while another tab is open', () => {
		editor.elements.add('neonBar');
		editor.elements.active = false;
		editor.selectAll();
		editor.deleteSelection();
		expect(editor.difficulty.beatmap.notes).toHaveLength(0);
		expect(editor.elements.all).toHaveLength(1);
	});

	it('are limited in number, copies included', () => {
		const { elements } = editor;
		const arrangement = {
			type: 'row',
			count: showLimits.copies,
			spacing: [0, 0, -1],
			twist: 0,
			radius: 3,
			degrees: 360
		} as const;
		expect(elements.add('box', { arrangement: { ...arrangement, spacing: [0, 0, -1] } })).toBe(
			undefined
		);
		expect(elements.add('box')).toContain('at most');
		expect(elements.all).toHaveLength(1);
	});

	it('get a cue that takes over what was changed at its beat', () => {
		const { elements } = editor;
		elements.add('ring');
		const [ring] = elements.all;
		editor.seekBeat(8);
		elements.place(ring.id, { position: [3, 4, -30] }, 'drag-1');
		elements.setCue();

		const [cued] = elements.all;
		expect(cued.position).toEqual(ring.position);
		expect(cued.cues).toEqual([
			{ beat: 6, duration: 2, easing: 'inOutSine', position: [3, 4, -30] }
		]);
		expect(elements.hasChosenCues).toBe(true);
		expect(elements.shown?.position).toEqual([3, 4, -30]);

		elements.changeShown({ brightness: 0.5 }, 'brightness');
		expect(elements.all[0].cues?.[0].brightness).toBe(0.5);
		expect(elements.all[0].brightness).toBeUndefined();
		editor.seekBeat(2);
		expect(elements.shown?.position).toEqual(ring.position);
		elements.changeShown({ brightness: 2 }, 'brightness');
		expect(elements.all[0].brightness).toBe(2);
	});

	it('are cued together', () => {
		const { elements } = editor;
		elements.add('ring');
		elements.add('neonBar');
		editor.selectAll();
		editor.seekBeat(4);
		editor.moveSelection(0, 1, 0);
		elements.setCue();
		expect(elements.all.map(({ cues }) => cues?.length)).toEqual([1, 1]);
		editor.undo();
		expect(elements.all.map(({ cues }) => cues)).toEqual([undefined, undefined]);
	});

	it('appear and disappear, with the stage', () => {
		const { elements } = editor;
		elements.add('ring');
		editor.seekBeat(4);
		elements.setLit(true);
		editor.seekBeat(8);
		elements.setLit(false);
		elements.setStage(0);
		expect(elements.all[0].brightness).toBe(0);
		expect(elements.all[0].cues).toMatchObject([
			{ beat: 4, brightness: 1 },
			{ beat: 8, brightness: 0 }
		]);
		expect(elements.stage).toMatchObject([{ beat: 8, brightness: 0 }]);
	});

	it('have cues that are moved, copied, repeated and deleted like notes', () => {
		const { elements } = editor;
		elements.add('ring');
		editor.seekBeat(4);
		elements.setLit(true);
		const beats = () => (elements.all[0].cues || []).map(({ beat }) => beat);

		editor.moveSelection(1, 0, 0);
		expect(beats()).toEqual([5]);
		const drag = editor.startMoving('drag');
		drag(2, 0);
		drag(-9, 0);
		expect(beats()).toEqual([0]);
		editor.undo();
		expect(beats()).toEqual([5]);

		editor.timelineSelection = new Set(elements.all[0].cues);
		editor.copySelection();
		editor.seekBeat(9);
		editor.pasteAtCursor();
		expect(beats()).toEqual([5, 9]);

		editor.pointedSeconds = () => editor.tempo.seconds(12.1);
		editor.pasteAtPointer();
		expect(beats()).toEqual([5, 9, 12]);
		editor.undo();
		editor.pointedSeconds = () => undefined;
		editor.timelineSelection = new Set(elements.all[0].cues?.slice(1));
		elements.repeatCues(4, 2);
		expect(beats()).toEqual([5, 9, 13, 17]);
		editor.deleteSelection();
		expect(beats()).toEqual([5, 9]);
		expect(elements.all).toHaveLength(1);
	});

	it('keep their cues at the same moment of the song on another grid', () => {
		const { elements } = editor;
		elements.add('ring');
		editor.seekBeat(8);
		elements.setLit(true);
		const seconds = editor.tempo.seconds(8);
		const { beatsPerMinute } = editor.grid;
		editor.setGrid({ beatsPerMinute: beatsPerMinute * 2, firstBeatSeconds: 0 });
		const [cue] = elements.all[0].cues || [];
		expect(cue.beat).toBeCloseTo(16);
		expect(editor.tempo.seconds(cue.beat)).toBeCloseTo(seconds);
	});

	it('change one channel and leave the others', () => {
		const { elements } = editor;
		elements.add('cube');
		const before = elements.mainElement?.channels || [];
		elements.changeChannel(1, { color: '#00ff00', effect: 'pulse' });
		const after = elements.mainElement?.channels || [];
		expect(after[1]).toEqual({ ...before[1], color: '#00ff00', effect: 'pulse' });
		expect(after[0]).toBe(before[0]);
	});

	it('turn into a gradient and back', () => {
		const { elements } = editor;
		elements.add('line');
		elements.setGradient(true);
		elements.changeShown({ color: ['left', '#00ff00'] }, 'color');
		expect(elements.shown?.color).toEqual(['left', '#00ff00']);
		elements.setGradient(false);
		expect(elements.shown?.color).toEqual(['left']);
	});
});

describe('groups in the editor', () => {
	function addTwo(): string[] {
		const { elements } = editor;
		elements.add('box', { position: [1, 1, -10] });
		elements.add('box', { position: [3, 1, -10] });
		elements.selectAll();
		return elements.all.map(({ id }) => id);
	}

	it('hold what was chosen, and are cued, copied and taken apart as one', () => {
		const { elements } = editor;
		const ids = addTwo();
		elements.group();
		expect(elements.groups).toHaveLength(1);
		expect(elements.mainGroup).toMatchObject({ members: ids, pivot: [2, 1, -10] });
		expect([...elements.outlinedIds]).toEqual(ids);

		elements.addCue({ duration: 1, rotation: [0, 0, 90], each: true, delay: 0.5 });
		expect(elements.mainGroup?.cues).toEqual([
			{ beat: 0, duration: 1, rotation: [0, 0, 90], each: true, delay: 0.5 }
		]);
		elements.copyAlongLine({ count: 3, step: [0, 0, -5] });
		expect(elements.groups).toHaveLength(3);
		expect(elements.all).toHaveLength(6);
		expect(elements.selected).toHaveLength(3);
		expect(elements.groups[2].position).toEqual([0, 0, -10]);

		elements.ungroup();
		expect(elements.groups).toEqual([]);
		expect(elements.selected).toHaveLength(6);
	});

	it('are chosen first, and with the next click what is in them', () => {
		const { elements } = editor;
		const [first] = addTwo();
		elements.group();
		const [group] = elements.groups;
		elements.select(undefined, false);
		elements.pick(first, false);
		expect(elements.selectedIds).toEqual([group.id]);
		elements.pick(first, false);
		expect(elements.selectedIds).toEqual([first]);
		elements.selectAll();
		expect(elements.selectedIds).toEqual([group.id]);
	});

	it('go with all that is only in them', () => {
		const { elements } = editor;
		addTwo();
		elements.group();
		elements.remove();
		expect(elements.show).toMatchObject({ elements: [], groups: [] });
	});
});

describe('difficulties with the same show', () => {
	beforeEach(() => {
		editor.elements.add('ring');
		editor.setLevel(addDifficulty(editor.level, 'Hard', editor.difficulty));
	});

	function counts(): number[] {
		return editor.level.difficulties.map((difficulty) => showOf(difficulty).elements.length);
	}

	it('get their own when one is edited', () => {
		expect(editor.elements.sharedWith).toHaveLength(1);
		editor.elements.add('cube');
		expect(counts().sort()).toEqual([1, 2]);
		expect(editor.elements.sharedWith).toEqual([]);
	});

	it('keep it if the mapper wants to edit all of them', () => {
		editor.elements.editsAllSharing = true;
		editor.elements.add('cube');
		expect(counts()).toEqual([2, 2]);
		expect(editor.elements.sharedWith).toHaveLength(1);
	});

	it('still have it on another grid', () => {
		editor.setGrid({ beatsPerMinute: 90, firstBeatSeconds: 0.2 });
		expect(editor.elements.sharedWith).toHaveLength(1);
	});

	it('can be given the show of another', () => {
		editor.elements.add('cube');
		const others = editor.level.difficulties.filter((other) => other !== editor.difficulty);
		editor.elements.copyShowTo(others);
		expect(counts()).toEqual([2, 2]);
	});
});
