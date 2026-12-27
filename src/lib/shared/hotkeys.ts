/**
 * Keys an account chose for actions of the editor, by the action's id.
 *
 * A key is a `KeyboardEvent.code` with `Ctrl+`, `Shift+` and `Alt+` before it, in this order.
 */
export type HotkeyChoices = Record<string, string[]>;

export const hotkeyPattern = /^(Ctrl\+)?(Shift\+)?(Alt\+)?[A-Za-z0-9]{1,24}$/;
