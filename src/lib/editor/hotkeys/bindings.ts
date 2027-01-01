/** Which key does what, from the defaults and the user's own choices. */
import type { HotkeyChoices } from '#lib/shared/hotkeys.ts';

/** The part of an action that matters here. */
export interface Bindable {
	id: string;
	keys: string[];
	isForNotes?: boolean;
}

/** Those that cannot share a key with the action, which are the ones that work at the same time. */
export function rivalsOf<Action extends Bindable>(
	actions: readonly Action[],
	{ isForNotes = false }: Bindable
): Action[] {
	return actions.filter((other) => (other.isForNotes || false) === isForNotes);
}

export function keysOf(action: Bindable, choices: HotkeyChoices): string[] {
	return choices[action.id] || action.keys;
}

export function actionOfKey<Action extends Bindable>(
	actions: readonly Action[],
	choices: HotkeyChoices,
	key: string
): Action | undefined {
	return actions.find((action) => keysOf(action, choices).includes(key));
}

function isDefault({ keys }: Bindable, chosen: string[]): boolean {
	return keys.length === chosen.length && keys.every((key, index) => key === chosen[index]);
}

/** Leaves out what is as by default, so that better defaults still reach the user later. */
function withKeys(action: Bindable, choices: HotkeyChoices, keys: string[]): HotkeyChoices {
	const others = Object.entries(choices).filter(([id]) => id !== action.id);
	if (isDefault(action, keys)) return Object.fromEntries(others);
	return Object.fromEntries([...others, [action.id, keys]]);
}

/** Gives the action these keys alone, and takes them from its rivals. */
export function assignKeys(
	actions: readonly Bindable[],
	choices: HotkeyChoices,
	id: string,
	keys: string[]
): HotkeyChoices {
	const chosen = actions.find((action) => action.id === id);
	if (chosen === undefined) return choices;
	return rivalsOf(actions, chosen).reduce((next, action) => {
		if (action.id === id) return withKeys(action, next, keys);
		const current = keysOf(action, next);
		const kept = current.filter((key) => !keys.includes(key));
		if (kept.length === current.length) return next;
		return withKeys(action, next, kept);
	}, choices);
}
