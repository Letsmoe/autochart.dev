<!-- @component What happened with the mappers one follows, inside the bell's popover. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import touchIconUrl from '#lib/assets/touchIcon.png';
	import {
		publishedLabel,
		type NewLevelNotification,
		type NotificationEntry
	} from '#lib/shared/following.ts';
	import Avatar from './Avatar.svelte';
	import CoverArt from './CoverArt.svelte';
	import { formatAge } from './formatting';
	import NotificationMessage from './NotificationMessage.svelte';

	interface Props {
		entries: NotificationEntry[];
		/** Called for an unread one when one of its links is followed. */
		onread: (id: string) => void;
	}

	let { entries, onread }: Props = $props();

	function markOpened({ id, isRead }: NotificationEntry): void {
		if (!isRead) onread(id);
	}
</script>

{#snippet newLevels(entry: NewLevelNotification)}
	<Avatar name={entry.actor.name} badge={entry.actor.badge} class="size-10 text-lg" />
	<div class="min-w-0 flex-1">
		<p class="text-sm break-words">
			<a
				href={resolve(`users/${entry.actor.id}`)}
				class="font-semibold"
				onclick={() => markOpened(entry)}
			>
				{entry.actor.name}
			</a>
			{publishedLabel(entry.levelCount)}
			<span class="text-muted">· {formatAge(entry.date)}</span>
		</p>
		<ul class="mt-1.5 flex gap-1.5">
			{#each entry.levels as level (level.id)}
				<li>
					<a
						href={resolve(`levels/${level.id}`)}
						aria-label={level.title}
						title={level.title}
						class="block transition hover:brightness-125"
						onclick={() => markOpened(entry)}
					>
						<CoverArt {level} class="size-11 rounded-md" />
					</a>
				</li>
			{/each}
		</ul>
	</div>
{/snippet}

<ul class="flex flex-col">
	{#each entries as entry (entry.id)}
		<li
			class={[
				'relative flex gap-3 rounded-lg px-3 py-2.5 hover:bg-white/5',
				!entry.isRead && 'bg-hand-right/10'
			]}
			data-testid="notification"
		>
			{#if entry.kind === 'message'}
				<img src={touchIconUrl} alt="" class="size-10 shrink-0 rounded-[22%]" />
				<NotificationMessage {entry} onopen={() => markOpened(entry)} />
			{:else}
				{@render newLevels(entry)}
			{/if}
			{#if !entry.isRead}
				<span class="mt-1.5 size-2.5 shrink-0 rounded-full bg-hand-right">
					<span class="sr-only">Unread</span>
				</span>
			{/if}
		</li>
	{:else}
		<li class="px-3 py-6 text-center text-muted">Nothing new.</li>
	{/each}
</ul>
