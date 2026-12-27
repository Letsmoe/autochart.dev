<!-- @component A level in the admins' lists: its state, its owner and the way to block its song. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import type { LevelCard } from '#lib/shared/catalogue.ts';

	interface Props {
		level: LevelCard;
		showOwner?: boolean;
	}

	let { level, showOwner = false }: Props = $props();

	let state = $derived.by(() => {
		if (level.takenDown) return { label: 'Taken down', down: true };
		if (level.moderation === 'removed') return { label: 'Removed', down: true };
		if (level.moderation === 'hidden') return { label: 'Hidden', down: true };
		return { label: level.visibility, down: false };
	});
</script>

<li class="flex flex-col gap-x-4 gap-y-1 sm:flex-row sm:items-center">
	<div class="min-w-0 flex-1"><LevelRow {level} /></div>
	<div class="flex shrink-0 flex-wrap items-center gap-3 text-sm max-sm:pb-2 max-sm:pl-17">
		{#if showOwner}
			<a
				href={resolve(`admin/accounts/${level.ownerId}`)}
				class="text-link truncate sm:w-32 sm:text-right"
			>
				{level.ownerName}
			</a>
		{/if}
		<span
			class={[
				'w-24 rounded-full border text-center text-xs font-semibold capitalize',
				state.down ? 'border-transparent bg-hand-left-strong' : 'border-line'
			]}
		>
			{state.label}
		</span>
		<Button variant="secondary" size="small" href="/admin/songs?level=/levels/{level.id}">
			Block song
		</Button>
	</div>
</li>
