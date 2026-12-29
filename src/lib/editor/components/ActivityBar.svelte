<!--
	@component One icon for each tab of the side panel: a column at the right edge, on phones a row at the
	bottom. Pressing the icon of the open tab closes the panel. Arrow keys move between the icons.
-->
<script lang="ts">
	import type { Activity } from '../activity';

	interface Props {
		/** A line separates the groups. */
		groups: Activity[][];
		selected: string;
		isOpen: boolean;
		/** Of the tab panel that the icons belong to. */
		panelId: string;
		onshow: (id: string) => void;
		onclose: () => void;
	}

	let { groups, selected, isOpen, panelId, onshow, onclose }: Props = $props();

	const stepByKey: Record<string, number> = {
		ArrowUp: -1,
		ArrowLeft: -1,
		ArrowDown: 1,
		ArrowRight: 1
	};

	let ids = $derived(groups.flat().map(({ id }) => id));

	function press(id: string): void {
		if (isOpen && id === selected) {
			onclose();
			return;
		}
		onshow(id);
	}

	function indexForKey(key: string): number | undefined {
		if (key === 'Home') return 0;
		if (key === 'End') return ids.length - 1;
		const step = stepByKey[key];
		if (step === undefined) return undefined;
		return (ids.indexOf(selected) + step + ids.length) % ids.length;
	}

	function moveSelection(event: KeyboardEvent & { currentTarget: HTMLElement }): void {
		const index = indexForKey(event.key);
		if (index === undefined) return;
		event.preventDefault();
		// The same keys move through the song elsewhere
		event.stopPropagation();
		onshow(ids[index]);
		event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[index].focus();
	}

	function tabIndexFor(id: string): number {
		if (id === selected) return 0;
		return -1;
	}
</script>

<div
	role="tablist"
	aria-label="Panels"
	aria-orientation="vertical"
	tabindex="-1"
	class="flex shrink-0 border-line bg-night max-md:border-t md:w-13 md:flex-col md:gap-1 md:border-l md:py-2"
	data-tour="panel-bar"
	onkeydown={moveSelection}
>
	{#each groups as group, groupIndex (groupIndex)}
		{#if groupIndex > 0}
			<span class="m-2 shrink-0 border-line max-md:border-l md:border-t" role="presentation"></span>
		{/if}
		{#each group as { id, label, icon: Icon, count } (id)}
			<button
				type="button"
				role="tab"
				id="{panelId}-{id}-tab"
				aria-label={label}
				title={label}
				aria-selected={isOpen && id === selected}
				aria-controls={panelId}
				tabindex={tabIndexFor(id)}
				class="glow glow-inner press relative grid h-12 min-w-0 flex-1 cursor-pointer place-items-center border-transparent text-muted hover:text-ink aria-selected:bg-raised aria-selected:text-ink max-md:border-b-3 max-md:aria-selected:border-b-hand-left md:flex-none md:border-x-3 md:aria-selected:border-r-hand-left"
				onmousedown={(event) => event.preventDefault()}
				onclick={() => press(id)}
			>
				<Icon weight="bold" class="size-6" aria-hidden="true" />
				{#if count}
					<span
						class="absolute top-1 right-1 min-w-4.5 rounded-full bg-hand-right-strong px-1 text-center text-[0.7rem]/4.5 font-semibold text-white"
						aria-hidden="true"
					>
						{count}
					</span>
				{/if}
			</button>
		{/each}
	{/each}
</div>
