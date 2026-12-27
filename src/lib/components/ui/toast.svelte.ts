/** Short messages in the corner of the window, shown by `Toaster.svelte`. */
export type ToastKind = 'success' | 'error' | 'info';

/** A link beside the message, for what the visitor can do about it. */
export interface ToastAction {
	label: string;
	href: string;
}

export interface Toast {
	id: number;
	kind: ToastKind;
	message: string;
	action?: ToastAction;
}

const lifetimeMilliseconds = 6000;
/** Reading and deciding takes longer than reading. */
const lifetimeWithActionMilliseconds = 10_000;
let nextToastId = 0;

export const toasts: Toast[] = $state([]);

export function dismissToast(toastId: number) {
	const index = toasts.findIndex((toast) => toast.id === toastId);
	if (index === -1) return;
	toasts.splice(index, 1);
}

/**
 * Only for use in the browser: the list is shared by everything in the running app.
 *
 * A message that is still shown is not added again.
 */
export function showToast(message: string, kind: ToastKind = 'info', action?: ToastAction) {
	if (toasts.some((toast) => toast.message === message)) return;
	nextToastId += 1;
	const toastId = nextToastId;
	toasts.push({ id: toastId, kind, message, action });
	let lifetime = lifetimeMilliseconds;
	if (action) lifetime = lifetimeWithActionMilliseconds;
	setTimeout(() => dismissToast(toastId), lifetime);
}
