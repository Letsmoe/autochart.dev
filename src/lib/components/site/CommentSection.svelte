<!-- @component What players say about a level, with a field to add something. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import { commentLength, type CommentPage, type LevelComment } from '#lib/shared/comments.ts';
	import { formatAge, formatDate } from './formatting';
	import { inviteToJoin, send } from './siteRequest';

	interface Props {
		levelId: string;
		levelOwnerId: string;
		/** As loaded with the page. */
		newest: CommentPage;
		user: { id: string; name: string } | undefined;
		isAdmin: boolean;
	}

	let { levelId, levelOwnerId, newest, user, isAdmin }: Props = $props();

	const fieldId = $props.id();

	// Writable: changes here stay until the page loads the comments again
	let comments = $derived(newest.comments);
	let hasMore = $derived(newest.hasMore);
	let text = $state('');
	let sending = $state(false);
	let left = $derived(commentLength - [...text].length);
	let path = $derived(`/api/levels/${levelId}/comments`);

	async function add(): Promise<void> {
		if (!user) {
			inviteToJoin('Join to write comments.');
			return;
		}
		if (sending || text.trim() === '') return;
		sending = true;
		const response = await send('POST', path, { text });
		if (response) {
			comments = [(await response.json()) as LevelComment, ...comments];
			text = '';
		}
		sending = false;
	}

	async function remove(comment: LevelComment): Promise<void> {
		const response = await send('DELETE', `${path}/${comment.id}`);
		if (!response) return;
		comments = comments.filter((other) => other.id !== comment.id);
		showToast('The comment is deleted.', 'success');
	}

	async function showMore(): Promise<void> {
		const response = await fetch(`${path}?skip=${comments.length}`);
		if (!response.ok) {
			showToast('The comments could not be loaded.', 'error');
			return;
		}
		const page = (await response.json()) as CommentPage;
		// Comments written meanwhile move the older ones down, so some come twice
		const known = new Set(comments.map((comment) => comment.id));
		comments = [...comments, ...page.comments.filter((comment) => !known.has(comment.id))];
		hasMore = page.hasMore;
	}

	function submitWithKeys(event: KeyboardEvent): void {
		if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void add();
	}

	function reportAddress(comment: LevelComment): string {
		const about = `Comment by ${comment.authorName}: “${comment.text.slice(0, 300)}”`;
		return resolve(`levels/${levelId}/report?about=${encodeURIComponent(about)}`);
	}
</script>

<section class="panel" aria-labelledby="{fieldId}-heading">
	<h2 id="{fieldId}-heading" class="text-3xl">Comments</h2>

	<div class="mt-3 flex flex-col gap-2">
		<label for={fieldId} class="sr-only">Your comment</label>
		<textarea
			id={fieldId}
			class="control resize-y"
			rows={2}
			maxlength={commentLength}
			placeholder="How does it play?"
			bind:value={text}
			onkeydown={submitWithKeys}></textarea>
		<div class="flex items-center justify-end gap-4">
			{#if left < 200}
				<span class="text-sm text-muted tabular-nums">{left} characters left</span>
			{/if}
			<Button size="small" disabled={sending} onclick={add}>Comment</Button>
		</div>
	</div>

	<ul class="mt-4 flex flex-col" aria-label="Comments">
		{#each comments as comment (comment.id)}
			<li class="flex gap-3 border-t border-white/8 py-4">
				<span
					class="menu-text grid size-10 shrink-0 place-items-center rounded-lg bg-linear-to-br from-[#ff2d8e] to-[#1fb0ff] pt-1 text-2xl text-white"
					aria-hidden="true"
				>
					{[...comment.authorName][0].toUpperCase()}
				</span>
				<div class="min-w-0 flex-1">
					<p class="flex flex-wrap items-baseline gap-x-2 text-sm">
						<a
							href={resolve(`users/${comment.authorId}`)}
							class="font-semibold no-underline hover:underline"
						>
							{comment.authorName}
						</a>
						{#if comment.authorId === levelOwnerId}
							<span class="rounded bg-hand-right/20 px-1.5 text-xs text-hand-right">Mapper</span>
						{/if}
						<time
							datetime={comment.createdAt}
							title="{formatDate(comment.createdAt)} UTC"
							class="text-muted"
						>
							{formatAge(comment.createdAt)}
						</time>
					</p>
					<p class="mt-1 break-words whitespace-pre-line">{comment.text}</p>
					<p class="mt-1 flex gap-4 text-xs text-muted">
						{#if comment.authorId === user?.id || isAdmin}
							<button
								type="button"
								class="cursor-pointer hover:text-ink"
								onclick={() => remove(comment)}
							>
								Delete
							</button>
						{/if}
						{#if comment.authorId !== user?.id}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in `reportAddress` -->
							<a href={reportAddress(comment)} class="no-underline hover:text-ink">Report</a>
						{/if}
					</p>
				</div>
			</li>
		{:else}
			<li class="border-t border-white/8 pt-4 text-muted">Nobody has said anything yet.</li>
		{/each}
	</ul>
	{#if hasMore}
		<Button size="small" variant="secondary" onclick={showMore}>Show older ones</Button>
	{/if}
</section>
