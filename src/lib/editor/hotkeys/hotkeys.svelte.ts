/** The user's hotkeys: kept with the account, or in the browser for visitors without one. */
import { createContext } from 'svelte';
import { send } from '#lib/components/site/siteRequest.ts';
import { showToast } from '#lib/components/ui/index.ts';
import type { HotkeyChoices } from '#lib/shared/hotkeys.ts';
import { actions, type EditorCommands } from './actions';
import { actionOfKey, assignKeys, keysOf, rivalsOf } from './bindings';
import { keyLabel, keyOfPress, printedOn, type KeyboardLayout } from './keys';

const choicesKey = 'editor-hotkeys';
const layoutKey = 'keyboard-layout';
const settingsPath = '/api/editor-settings';

function stored(key: string): Record<string, never> {
	try {
		return JSON.parse(localStorage.getItem(key) || '{}') as Record<string, never>;
	} catch {
		return {};
	}
}

/** Keys that a focused control needs itself. */
function isTaken(event: KeyboardEvent): boolean {
	const target = event.target as HTMLElement;
	if (target.closest('dialog, textarea, select, input:not([type="checkbox"])')) return true;
	const activates = event.code === 'Space' || event.code === 'Enter';
	return activates && target.closest('button, a, input') !== null;
}

export class Hotkeys {
	signedIn = $state(false);
	private choices = $state.raw<HotkeyChoices>(stored(choicesKey));
	private layout = $state.raw<KeyboardLayout>(stored(layoutKey));
	private isChanged = false;
	/** Requests one after the other, so that the last choice is also the last to arrive. */
	private saving: Promise<unknown>;

	constructor() {
		this.saving = this.load().catch(() => showToast('Your hotkeys could not be loaded.', 'error'));
	}

	get isCustomized(): boolean {
		return Object.keys(this.choices).length > 0;
	}

	/** Like `Ctrl+Z`, all of them or none. */
	labelsOf(actionId: string): string[] {
		const action = actions.find((candidate) => candidate.id === actionId);
		if (action === undefined) return [];
		return keysOf(action, this.choices).map((key) => keyLabel(key, this.layout));
	}

	isOwnChoice(actionId: string): boolean {
		return actionId in this.choices;
	}

	/** Takes the key from the action that had it. Returns that action's name. */
	assign(actionId: string, key: string): string | undefined {
		const action = actions.find((candidate) => candidate.id === actionId);
		if (action === undefined) return undefined;
		const holder = actionOfKey(rivalsOf(actions, action), this.choices, key);
		this.change(assignKeys(actions, this.choices, actionId, [key]));
		if (holder === undefined || holder.id === actionId) return undefined;
		return holder.label;
	}

	remove(actionId: string): void {
		this.change(assignKeys(actions, this.choices, actionId, []));
	}

	reset(actionId: string): void {
		const action = actions.find((candidate) => candidate.id === actionId);
		if (action === undefined) return;
		this.change(assignKeys(actions, this.choices, actionId, action.keys));
	}

	resetAll(): void {
		this.change({});
	}

	/** Learns the names of the user's keys along the way. */
	learn(event: KeyboardEvent): void {
		const printed = printedOn(event);
		if (printed === undefined || this.layout[event.code] === printed) return;
		this.layout = { ...this.layout, [event.code]: printed };
		localStorage.setItem(layoutKey, JSON.stringify(this.layout));
	}

	/** `isOffered` narrows the actions to those that make sense where the key was pressed. */
	handle(
		event: KeyboardEvent,
		commands: EditorCommands,
		isOffered: (actionId: string) => boolean = () => true
	): void {
		this.learn(event);
		const action = this.actionFor(keyOfPress(event), commands);
		if (action === undefined || !isOffered(action.id)) return;
		// A letter on its own is always text there, whatever the user assigned
		const reachesFields = action.worksInFields && (event.ctrlKey || event.metaKey);
		if (isTaken(event) && !reachesFields) return;
		event.preventDefault();
		const message = action.run(commands);
		if (message) showToast(message);
	}

	/** What is for notes comes first while there is one to work on. */
	private actionFor(key: string, { editor }: EditorCommands) {
		const others = actions.filter((action) => !action.isForNotes);
		if (!editor.hasTarget) return actionOfKey(others, this.choices, key);
		const forNotes = actions.filter((action) => action.isForNotes);
		return actionOfKey([...forNotes, ...others], this.choices, key);
	}

	private async load(): Promise<void> {
		const response = await fetch(settingsPath);
		if (!response.ok) throw new Error(`The settings answered with ${response.status}.`);
		const settings = (await response.json()) as { signedIn: boolean; hotkeys: HotkeyChoices };
		this.signedIn = settings.signedIn;
		if (!settings.signedIn || this.isChanged) return;
		const madeAsVisitor = this.choices;
		localStorage.removeItem(choicesKey);
		this.choices = settings.hotkeys;
		// What was set up before signing in moves into an account that has nothing yet
		const isNew = Object.keys(settings.hotkeys).length === 0;
		if (isNew && Object.keys(madeAsVisitor).length > 0) this.change(madeAsVisitor);
	}

	private change(choices: HotkeyChoices): void {
		this.isChanged = true;
		this.choices = choices;
		// Not awaited in `load` itself, which `saving` starts with
		this.saving = this.saving.then(() => this.save(choices));
	}

	private async save(choices: HotkeyChoices): Promise<void> {
		if (this.signedIn) {
			await send('PUT', settingsPath, { hotkeys: choices });
			return;
		}
		localStorage.setItem(choicesKey, JSON.stringify(choices));
	}
}

/** For the components of the workspace, which provides them. */
export const [useHotkeys, provideHotkeys] = createContext<Hotkeys>();
