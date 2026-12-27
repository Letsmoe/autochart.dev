/**
 * Names of keys, as in `hotkeyPattern`.
 *
 * A key alone goes by its place on the keyboard, so that the directions around S lie in a square on
 * every layout. With Ctrl the letter counts, because Ctrl+Z is where the user's Z is.
 */

type KeyPress = Pick<KeyboardEvent, 'code' | 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>;

/** What is printed on the keys of the user's keyboard, by code. */
export type KeyboardLayout = Record<string, string>;

const modifierCodes = /^(Shift|Control|Alt|Meta|OS|CapsLock|Fn)/;

/** Taken by browsers before a page hears of them. */
const browserKeys = /^Ctrl\+(Shift\+)?Key[NTW]$/;

const namedKeys: Record<string, string> = {
	ArrowLeft: '←',
	ArrowRight: '→',
	ArrowUp: '↑',
	ArrowDown: '↓',
	Escape: 'Esc',
	Delete: 'Del',
	BracketLeft: '[',
	BracketRight: ']',
	Slash: '/',
	Backslash: '\\',
	Minus: '-',
	Equal: '=',
	Comma: ',',
	Period: '.',
	Semicolon: ';',
	Quote: "'",
	Backquote: '`'
};

export function isModifier(event: KeyPress): boolean {
	return modifierCodes.test(event.code);
}

export function belongsToBrowser(key: string): boolean {
	return browserKeys.test(key);
}

export function keyOfPress(event: KeyPress): string {
	const holdsControl = event.ctrlKey || event.metaKey;
	let { code } = event;
	if (holdsControl && /^[a-z]$/i.test(event.key)) code = `Key${event.key.toUpperCase()}`;
	const parts = [holdsControl && 'Ctrl', event.shiftKey && 'Shift', event.altKey && 'Alt', code];
	return parts.filter(Boolean).join('+');
}

/** What the press tells about the keyboard, if it types something without the help of other keys. */
export function printedOn(event: KeyPress): string | undefined {
	const isPlain = !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
	const isKeyOfText = event.code !== 'Space' && !event.code.startsWith('Numpad');
	if (!isPlain || !isKeyOfText || [...event.key].length !== 1) return undefined;
	return event.key.toUpperCase();
}

function codeLabel(code: string, layout: KeyboardLayout): string {
	const printed = layout[code] || namedKeys[code];
	if (printed) return printed;
	return code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}

/** For people: `Ctrl+KeyZ` becomes `Ctrl+Z`, and keys are called what the user's keyboard says. */
export function keyLabel(key: string, layout: KeyboardLayout): string {
	const parts = key.split('+');
	const code = parts.pop() || '';
	if (parts.includes('Ctrl') && code.startsWith('Key')) {
		return [...parts, code.slice(3)].join('+');
	}
	return [...parts, codeLabel(code, layout)].join('+');
}
