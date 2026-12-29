/** Where people are in a level that several edit, and in which colours they are shown. */
import { idIfShared, idsOf } from '#lib/sharing/chosen.ts';
import { liveLimits, type Presence, type PresentPerson } from '#lib/shared/liveEditing.ts';
import type { EditorState } from './editorState.svelte';
import { listNames, listOf } from './operations';
import type { Neighbour } from './timelineDrawing';

/** Apart from each other and from the colours of the timeline. */
const personColors = [
	'#ffd166',
	'#5ce1a5',
	'#c58bff',
	'#ff9f5a',
	'#7de3ff',
	'#ff8fc7',
	'#c9f45c',
	'#8fa2ff',
	'#f4f4f4',
	'#d9a066'
];

export function colorOf({ color }: Pick<PresentPerson, 'color'>): string {
	return personColors[color % personColors.length];
}

export function presenceOf(editor: EditorState): Presence {
	const { selection, elements, playback, difficulty } = editor;
	const selected = [...selection, ...elements.chosenCues, ...elements.selected];
	return {
		difficultyId: idIfShared(difficulty) || '',
		seconds: Math.max(0, playback.seconds),
		isPlaying: playback.playing,
		selectedIds: [...idsOf(selected.slice(0, liveLimits.selectedIds))]
	};
}

/** Viewers do not learn what others have chosen. */
type Somebody = Pick<PresentPerson, 'name' | 'color'> & Partial<Presence>;

function toNeighbour(person: Somebody, editor: EditorState): Neighbour {
	const { name, seconds = 0, selectedIds = [] } = person;
	const neighbour = { name, color: colorOf(person), seconds };
	if (selectedIds.length === 0) {
		return { ...neighbour, selection: new Set() };
	}
	const ids = new Set(selectedIds);
	const { beatmap } = editor.difficulty;
	const cues = editor.elements.inTimeline.flatMap((thing) => thing.cues || []);
	const objects = [...listNames.flatMap((list) => listOf(beatmap, list)), ...cues];
	const isSelected = (item: object) => ids.has(String(idIfShared(item)));
	return { ...neighbour, selection: new Set(objects.filter(isSelected)) };
}

/** Those who have the same difficulty open. */
export function neighboursOf(editor: EditorState): Neighbour[] {
	let others: Somebody[] = [];
	if (editor.sharing !== undefined) {
		others = editor.sharing.others;
	}
	if (editor.watching !== undefined) {
		others = editor.watching.people;
	}
	const difficultyId = idIfShared(editor.difficulty);
	return others
		.filter((person) => person.difficultyId === difficultyId)
		.map((person) => toNeighbour(person, editor));
}
