/** The hotkeys that work in a lesson. */
import type { Tool } from '#lib/editor/editorState.svelte.ts';
import type { Lesson } from '../lessons/lesson.ts';

const always = [
	'play',
	'stepBack',
	'stepForward',
	'toStart',
	'toBeat',
	'loop',
	'coarserGrid',
	'finerGrid',
	'selectAll',
	'selectBeats',
	'clearSelection',
	'toColumn1',
	'toColumn2',
	'toColumn3',
	'toColumn4',
	'moveLeft',
	'moveRight',
	'moveUp',
	'moveDown',
	'moveEarlier',
	'moveLater',
	'mirror',
	'flip',
	'delete',
	'copy',
	'cut',
	'paste',
	'undo',
	'redo'
];

const toolActions: Record<Tool, string> = {
	left: 'toolLeft',
	right: 'toolRight',
	bomb: 'toolBomb',
	wall: 'toolWall'
};

export function isOfferedIn(lesson: Lesson, actionId: string): boolean {
	if (always.includes(actionId)) {
		return true;
	}
	if (actionId.startsWith('direction')) {
		return lesson.hasDirections;
	}
	if (lesson.joins && (actionId === 'arc' || actionId === 'chain')) {
		return true;
	}
	return lesson.tools.some((tool) => toolActions[tool] === actionId);
}
