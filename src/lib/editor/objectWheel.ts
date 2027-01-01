/** Changing what is under the pointer with Alt and the wheel. */
import { showToast } from '#lib/components/ui/index.ts';
import type { LevelObject } from '#lib/level/index.ts';
import type { EditorState } from './editorState.svelte';

/** Less than one notch of any mouse; touchpads come in smaller steps. */
const pixelsPerStep = 40;
const stepDegrees = 45;
const fineStepDegrees = 15;

export class ObjectWheel {
	private scrolled = 0;
	/** Turns of the wheel over the same object are undone at once. */
	private objectCount = 0;

	/** Whether the wheel was for the object. With Shift, notes turn in finer steps. */
	handle(editor: EditorState, event: WheelEvent, object: LevelObject | undefined): boolean {
		if (!event.altKey || object === undefined || !editor.canAdjust(object)) {
			return false;
		}
		event.preventDefault();
		event.stopPropagation();
		// Some browsers turn the wheel sideways while Shift is held
		this.scrolled += event.deltaY || event.deltaX;
		if (Math.abs(this.scrolled) < pixelsPerStep) {
			return true;
		}
		const steps = -Math.sign(this.scrolled);
		this.scrolled = 0;
		if (!editor.selection.has(object)) {
			this.objectCount += 1;
		}
		const joinKey = `object-wheel-${this.objectCount}`;
		editor.select(object, false);
		if (!editor.isNote(object)) {
			editor.adjustSelection(steps, joinKey);
			return true;
		}
		let degrees = stepDegrees;
		if (event.shiftKey) {
			degrees = fineStepDegrees;
		}
		const message = editor.turnNotes(steps * degrees, joinKey);
		if (message) {
			showToast(message);
		}
		return true;
	}
}
