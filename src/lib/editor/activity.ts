/** A tab of the editor's side panel, as the bar of icons shows it. */
import type { IconComponentProps } from 'phosphor-svelte';
import type { Component } from 'svelte';

export interface Activity {
	id: string;
	/** Tooltip and accessible name. */
	label: string;
	icon: Component<IconComponentProps>;
	/** Shown on the icon, unless zero. */
	count?: number;
}
