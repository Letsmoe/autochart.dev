<!-- @component A menu at the pointer. It closes with a choice, a press elsewhere or Escape. -->
<script lang="ts">
	import { placeAtPoint } from '#lib/components/ui/popoverPlace.ts';
	import { showToast } from '#lib/components/ui/index.ts';
	import type { MenuEntry } from '../timelineMenu';
	import Kbd from './Kbd.svelte';

	interface Props {
		label: string;
		/** A line separates the groups. */
		groups: MenuEntry[][];
		/** Of the pointer in the window. */
		x: number;
		y: number;
		onclose: () => void;
	}

	let { label, groups, x, y, onclose }: Props = $props();

	let menu: HTMLElement;

	function open(cover: HTMLElement): void {
		cover.showPopover();
		placeAtPoint(menu, { x, y });
		menu.focus({ preventScroll: true });
	}

	function choose(entry: MenuEntry): void {
		onclose();
		const message = entry.run();
		if (message) {
			showToast(message, 'info');
		}
	}

	function pressCover(event: Event): void {
		if (event.target === event.currentTarget) {
			onclose();
		}
	}

	function indexForKey(key: string, items: HTMLElement[]): number | undefined {
		const index = items.indexOf(document.activeElement as HTMLElement);
		if (key === 'ArrowDown') return (index + 1) % items.length;
		if (key === 'ArrowUp') return (Math.max(index, 0) - 1 + items.length) % items.length;
		if (key === 'Home') return 0;
		if (key === 'End') return items.length - 1;
		return undefined;
	}

	/** The editor's hotkeys rest while the menu is open. */
	function keydown(event: KeyboardEvent): void {
		event.stopPropagation();
		if (event.key === 'Escape' || event.key === 'Tab') {
			event.preventDefault();
			onclose();
			return;
		}
		const items = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')];
		const index = indexForKey(event.key, items);
		if (index !== undefined) {
			event.preventDefault();
			items[index].focus();
		}
	}
</script>

<!-- Takes every press, so that closing the menu changes nothing in the level -->
<div
	popover="manual"
	role="presentation"
	class="m-0 h-screen w-screen max-w-none border-0 bg-transparent p-0"
	data-open-popover
	{@attach open}
	onpointerdown={pressCover}
	onwheel={pressCover}
	oncontextmenu={(event) => event.preventDefault()}
	onkeydown={keydown}
>
	<div
		bind:this={menu}
		role="menu"
		aria-label={label}
		tabindex="-1"
		class="fixed max-h-[calc(100vh-1rem)] min-w-64 overflow-y-auto rounded-lg border border-white/15 bg-night p-1 text-sm text-ink shadow-[0_10px_34px_rgb(0_0_0/0.5)] outline-none"
	>
		{#each groups as group, index (index)}
			{#if index > 0}
				<div role="separator" class="mx-2 my-1 border-t border-white/10"></div>
			{/if}
			{#each group as entry (entry.label)}
				<button
					type="button"
					role="menuitem"
					class="flex w-full cursor-pointer items-center justify-between gap-6 rounded-md px-3 py-1.5 text-left hover:bg-white/10 focus-visible:bg-white/10"
					onclick={() => choose(entry)}
				>
					{entry.label}
					{#if entry.action}
						<Kbd action={entry.action} plain />
					{/if}
				</button>
			{/each}
		{/each}
	</div>
</div>
