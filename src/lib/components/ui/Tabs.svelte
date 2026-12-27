<!-- @component A tab bar and the panel of the selected tab. Arrow keys move between tabs. -->
<script lang="ts" module>
	export interface Tab {
		id: string;
		label: string;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		tabs: Tab[];
		selected?: string;
		label: string;
		panel: Snippet<[string]>;
		class?: string;
		/** For narrow columns: the tabs share the width. */
		tight?: boolean;
	}

	let {
		tabs,
		selected = $bindable(tabs[0]?.id),
		label,
		panel,
		class: extraClass,
		tight = false
	}: Props = $props();

	const baseId = $props.id();
	const stepByKey: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

	function moveSelection(event: KeyboardEvent & { currentTarget: HTMLElement }) {
		const step = stepByKey[event.key];
		if (!step) return;
		event.preventDefault();
		const currentIndex = tabs.findIndex((tab) => tab.id === selected);
		const nextIndex = (currentIndex + step + tabs.length) % tabs.length;
		selected = tabs[nextIndex].id;
		event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[nextIndex].focus();
	}

	function tabIndexFor(tabId: string) {
		if (tabId === selected) return 0;
		return -1;
	}
</script>

<div class={extraClass}>
	<div
		role="tablist"
		aria-label={label}
		tabindex="-1"
		class="flex gap-1 overflow-x-auto border-b border-line"
		onkeydown={moveSelection}
	>
		{#each tabs as tab (tab.id)}
			<button
				type="button"
				role="tab"
				id="{baseId}-{tab.id}-tab"
				aria-selected={tab.id === selected}
				aria-controls="{baseId}-panel"
				tabindex={tabIndexFor(tab.id)}
				class={[
					'glow glow-inner glow-pink press cursor-pointer rounded-t-md border-b-2 border-transparent py-2 font-semibold whitespace-nowrap text-muted hover:text-ink aria-selected:border-hand-left aria-selected:text-ink',
					tight ? 'grow px-1 text-[0.8rem]' : 'px-4'
				]}
				onclick={() => (selected = tab.id)}
			>
				{tab.label}
			</button>
		{/each}
	</div>
	<div role="tabpanel" id="{baseId}-panel" aria-labelledby="{baseId}-{selected}-tab" class="pt-4">
		{@render panel(selected)}
	</div>
</div>
