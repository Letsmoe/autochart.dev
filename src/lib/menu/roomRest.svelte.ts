/** Lets other 3D views have the graphics card to themselves: the room stands still meanwhile. */
import { untrack } from 'svelte';

let requests = $state(0);

/** Untracked, or an effect that asks for rest would run again because of its own request. */
function changeRequests(difference: number): void {
	requests = untrack(() => requests) + difference;
}

/** Returns the function that lets the room move again. */
export function restRoom(): () => void {
	changeRequests(1);
	return () => changeRequests(-1);
}

export function isRoomResting(): boolean {
	return requests > 0;
}
