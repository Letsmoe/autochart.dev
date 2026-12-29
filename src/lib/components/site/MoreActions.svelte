<!--
	@component The rarer actions at the end of a row of buttons: beside the others while they all fit on one
	line, and otherwise in a menu behind “More”.
-->
<script lang="ts">
	import DotsThreeIcon from 'phosphor-svelte/lib/DotsThreeIcon';
	import { tick, type Snippet } from 'svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import { placeAtButton } from '#lib/components/ui/popoverPlace.ts';

	let { children }: { children: Snippet } = $props();

	const menuId = $props.id();
	let root: HTMLElement;
	let menu: HTMLElement;
	let isCollapsed = $state(true);

	let popover = $derived.by(() => {
		if (isCollapsed) return 'auto' as const;
		return undefined;
	});

	function isWrapped(row: Element): boolean {
		const boxes = Array.from(row.querySelectorAll('a, button'))
			.map((control) => control.getBoundingClientRect())
			.filter(({ height }) => height > 0);
		return boxes.some((box) => box.top >= boxes[0].bottom);
	}

	/** Lays all actions out in the row to see whether they fit. */
	async function measure(row: Element): Promise<void> {
		// Taking the menu away would close its windows
		if (row.querySelector('dialog[open]')) return;
		isCollapsed = false;
		await tick();
		isCollapsed = isWrapped(row);
	}

	$effect(() => {
		const row = root.parentElement as HTMLElement;
		let width = 0;
		const observer = new ResizeObserver(() => {
			if (row.clientWidth === width) return;
			width = row.clientWidth;
			void measure(row);
		});
		observer.observe(row);
		// The buttons get wider or narrower with their font
		void document.fonts.ready.then(() => measure(row));
		return () => observer.disconnect();
	});

	function place(event: ToggleEvent): void {
		if (event.newState !== 'open') return;
		placeAtButton(menu, root.querySelector('button') as HTMLElement);
	}

	function closeAfterWindow(): void {
		if (isCollapsed) menu.hidePopover();
	}
</script>

<div bind:this={root} class="contents" onclosecapture={closeAfterWindow}>
	<Button
		variant="secondary"
		class={['max-sm:*:px-3', !isCollapsed && 'hidden!']}
		popovertarget={menuId}
		aria-label="More"
	>
		<DotsThreeIcon weight="bold" class="size-6" aria-hidden="true" />
		<span class="max-sm:hidden">More</span>
	</Button>
	<div
		bind:this={menu}
		id={menuId}
		{popover}
		class={[
			isCollapsed
				? 'inset-auto m-0 min-w-56 flex-col gap-2 rounded-xl border border-line bg-surface p-2 text-ink shadow-2xl open:flex'
				: 'contents'
		]}
		ontoggle={place}
	>
		{@render children()}
	</div>
</div>
