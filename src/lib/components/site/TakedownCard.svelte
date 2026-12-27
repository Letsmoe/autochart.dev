<!-- @component One takedown notice in the admins' queue, with the operator's buttons. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/index.ts';
	import { formatDate } from './formatting.ts';
	import { noticeStatusName } from './takedownNames.ts';
	import type { QueuedNotice } from './takedownTypes.ts';

	let { notice }: { notice: QueuedNotice } = $props();

	const standing = ['active', 'countered', 'upheld'];
</script>

<li class="panel flex flex-col gap-2 text-sm">
	<p>
		<a href={resolve(`${notice.kind}s/${notice.levelId}`)} class="text-link font-semibold">
			{notice.levelTitle}
		</a>
		<span class="text-muted">
			· {noticeStatusName(notice.status, notice.kind)} · {formatDate(notice.createdAt)} UTC
		</span>
	</p>
	{#if notice.claimantEmail}
		<p class="break-words">
			From {notice.claimantName} &lt;{notice.claimantEmail}&gt;. Work: {notice.work} Reason: {notice.reason}
		</p>
	{:else}
		<p class="text-muted">The notice is old, so its text and its sender's details are deleted.</p>
	{/if}
	{#if notice.sameSong.length > 0}
		<p>
			Same recording:
			{#each notice.sameSong as level (level.id)}
				<a href={resolve(`levels/${level.id}`)} class="text-link mr-2">{level.title}</a>
			{/each}
		</p>
	{/if}
	<form method="post" class="flex flex-wrap gap-2" {@attach enhance()}>
		<input type="hidden" name="noticeId" value={notice.id} />
		{#if !standing.includes(notice.status)}
			<Button type="submit" size="small" formaction="?/takeDown">Take down</Button>
		{/if}
		{#if notice.status !== 'rejected'}
			<Button type="submit" size="small" variant="secondary" formaction="?/reject">
				Reject notice and restore
			</Button>
		{/if}
	</form>
</li>
