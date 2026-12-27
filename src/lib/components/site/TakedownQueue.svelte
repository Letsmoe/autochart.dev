<!-- @component The takedown queue: open objections, notices that wait for a check, and all others. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button, Field } from '#lib/components/ui/index.ts';
	import { concernsThemselves } from '#lib/shared/permissions.ts';
	import TakedownCard from './TakedownCard.svelte';
	import type { TakedownQueueData } from './takedownTypes.ts';

	interface Props {
		queue: TakedownQueueData;
		viewer: { id: string; role: string } | undefined;
	}

	let { queue, viewer }: Props = $props();

	let held = $derived(queue.notices.filter((notice) => notice.status === 'held'));
	let others = $derived(queue.notices.filter((notice) => notice.status !== 'held'));
</script>

{#if queue.complaints.length > 0}
	<h2 class="mb-2 text-2xl">Objections</h2>
	<ul class="mb-6 flex flex-col gap-2">
		{#each queue.complaints as complaint (complaint.id)}
			<li class="panel text-sm">
				<p class="mb-2 break-words">
					By the {complaint.party}, notice {complaint.noticeId}: {complaint.text}
				</p>
				{#if concernsThemselves(viewer, complaint.uploaderId)}
					<p class="text-muted">This is about your upload, so somebody else has to answer.</p>
				{:else}
					<form method="post" action="?/answer" class="flex flex-col gap-2" {@attach enhance()}>
						<input type="hidden" name="complaintId" value={complaint.id} />
						<Field label="Reasoned answer" name="answer" multiline maxlength={2000} required />
						<Button type="submit" size="small">Send answer</Button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

{#if held.length > 0}
	<h2 class="mb-2 text-2xl">Waiting for your check</h2>
	<ul class="mb-6 flex flex-col gap-2">
		{#each held as notice (notice.id)}
			<TakedownCard {notice} {viewer} />
		{/each}
	</ul>
{/if}

<h2 class="mb-2 text-2xl">Notices</h2>
<ul class="flex flex-col gap-2">
	{#each others as notice (notice.id)}
		<TakedownCard {notice} {viewer} />
	{:else}
		<li class="panel text-muted">No notices.</li>
	{/each}
</ul>
