<!-- @component What moderators and the takedown process did, newest first. -->
<script lang="ts">
	import { formatAge, formatDate } from '#lib/components/site/formatting.ts';

	interface Props {
		activities: {
			createdAt: string;
			actor: string;
			action: string;
			target: string;
			note: string;
		}[];
		/** With a note only where nothing else says what it was about, for a narrow column. */
		compact?: boolean;
	}

	let { activities, compact = false }: Props = $props();
</script>

<ul class="flex flex-col gap-2.5 text-sm">
	{#each activities as { createdAt, actor, action, target, note }, index (index)}
		<li class="border-b border-white/8 pb-2 break-words">
			<p>
				<span class="inline-block font-semibold first-letter:uppercase">{action}</span>
				{#if target}<span>· {target}</span>{/if}
			</p>
			<p class="text-muted">
				{actor} ·
				<time datetime={createdAt} title={formatDate(createdAt)}>{formatAge(createdAt)}</time>
			</p>
			{#if note && !(compact && target)}<p class="mt-1">{note}</p>{/if}
		</li>
	{:else}
		<li class="text-muted">Nothing yet.</li>
	{/each}
</ul>
