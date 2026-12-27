<!-- @component A known recording: whether and why it is blocked, and the levels with it. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatDate, formatDuration } from '#lib/components/site/formatting.ts';
	import { Button } from '#lib/components/ui/index.ts';

	interface Props {
		song: {
			hash: string;
			name: string;
			artist: string;
			durationSeconds: number;
			blockedAt?: string;
			blockReason: string;
			hasNotice: boolean;
			levels: { id: string; title: string; ownerId: string; ownerName: string; down: boolean }[];
		};
		/** Whether the owners lead to their accounts. */
		linksAccounts: boolean;
	}

	let { song, linksAccounts }: Props = $props();
</script>

<li class="panel flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
		<div class="min-w-0">
			<h3 class="text-2xl break-words">{song.name}</h3>
			<p class="text-sm text-muted">
				{song.artist || 'Unknown artist'} · {formatDuration(song.durationSeconds)}
			</p>
		</div>
		<div class="ml-auto flex flex-wrap items-center gap-2 text-xs font-semibold">
			{#if song.hasNotice}
				<span class="rounded-full bg-hand-left-strong px-2.5 py-0.5">Copyright notice</span>
			{/if}
			{#if song.blockedAt}
				<span class="rounded-full bg-hand-right-strong px-2.5 py-0.5">Blocked by a moderator</span>
			{/if}
			{#if !song.hasNotice && !song.blockedAt}
				<span class="rounded-full border border-line px-2.5 py-0.5">Allowed</span>
			{/if}
		</div>
	</div>
	{#if song.blockedAt}
		<p class="text-sm break-words">
			{song.blockReason || 'No reason given.'}
			<span class="text-muted">· {formatDate(song.blockedAt)} UTC</span>
		</p>
	{/if}
	{#if song.levels.length > 0}
		<ul class="flex flex-col gap-1 text-sm">
			{#each song.levels as level (level.id)}
				<li>
					<a href={resolve(`levels/${level.id}`)} class="text-link">{level.title}</a>
					<span class="text-muted">
						by
						{#if linksAccounts}
							<a href={resolve(`admin/accounts/${level.ownerId}`)}>{level.ownerName}</a>
						{:else}
							{level.ownerName}
						{/if}
						{#if level.down}· offline{/if}
					</span>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-sm text-muted">No level has it any more.</p>
	{/if}
	{#if song.blockedAt}
		<form method="post" action="?/unblock" {@attach enhance()}>
			<input type="hidden" name="targetId" value={song.hash} />
			<Button type="submit" variant="secondary" size="small">Unblock</Button>
		</form>
	{/if}
</li>
