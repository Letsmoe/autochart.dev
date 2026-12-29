<!-- @component One comment of a thread: who wrote it and what, with what can be done about it. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import { formatAge, formatDate } from '#lib/components/site/formatting.ts';
	import type { SectionComment } from '#lib/shared/sectionComments.ts';

	interface Props {
		comment: SectionComment;
		/** Buttons and links below. */
		actions: Snippet;
	}

	let { comment, actions }: Props = $props();
</script>

<div class={['flex gap-2.5 text-sm', comment.isHidden && 'opacity-55']}>
	<Avatar name={comment.authorName} badge={comment.authorBadge} class="size-8 text-lg" />
	<div class="min-w-0 flex-1">
		<p class="flex flex-wrap items-baseline gap-x-2 text-xs">
			<a
				href={resolve(`users/${comment.authorId}`)}
				target="_blank"
				class="text-sm font-semibold no-underline hover:underline"
			>
				{comment.authorName}
			</a>
			{#if comment.isMapper}
				<span class="rounded bg-hand-right/20 px-1.5 text-hand-right">Mapper</span>
			{/if}
			<time
				datetime={comment.createdAt}
				title="{formatDate(comment.createdAt)} UTC"
				class="text-muted"
			>
				{formatAge(comment.createdAt)}
			</time>
			{#if comment.isHidden}<span class="text-muted">Hidden</span>{/if}
		</p>
		<p class="break-words whitespace-pre-line">{comment.text}</p>
		<p class="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">{@render actions()}</p>
	</div>
</div>
