<!-- @component The comments on parts of the song, with a field for a new one about the marked span. -->
<script lang="ts">
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import { resolve } from '$app/paths';
	import { inviteToJoin } from '#lib/components/site/siteRequest.ts';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import { keyOf, timeText } from '#lib/preview/levelChoice.ts';
	import { commentLength } from '#lib/shared/comments.ts';
	import type { SectionComment } from '#lib/shared/sectionComments.ts';
	import { groupsOf, type CommentThread } from '../commentThreads';
	import type { EditorState, Span } from '../editorState.svelte';
	import type { LevelComments } from '../levelComments.svelte';
	import { showThread, spanAtCursor } from '../sectionView';
	import CommentText from './CommentText.svelte';

	interface Props {
		editor: EditorState;
		comments: LevelComments;
		/** Undefined without an account. */
		userId: string | undefined;
		/** Whether the visitor edits the level. */
		isMapper: boolean;
		mayDeleteAll?: boolean;
		/** Of the page viewers know; empty if there is none to report comments on. */
		openLevelId: string;
		/** Called when the visitor goes to what a comment is about. */
		onmove?: () => void;
	}

	let {
		editor,
		comments,
		userId,
		isMapper,
		mayDeleteAll = false,
		openLevelId,
		onmove
	}: Props = $props();

	const fieldId = $props.id();

	let text = $state('');
	let answer = $state('');
	let answeredId = $state('');
	let isBusy = $state(false);
	/** The end of the part that is being played, after which the song stops. */
	let playedUntil = $state<number>();

	let span = $derived(editor.span || spanAtCursor(editor));
	let groups = $derived(groupsOf(comments.threads, editor.level.difficulties, editor.difficulty));
	let shownKey = $derived(keyOf(editor.difficulty));

	$effect(() => {
		if (playedUntil === undefined || editor.playback.seconds < playedUntil) return;
		editor.playback.pause();
		playedUntil = undefined;
	});

	$effect(() => {
		if (comments.chosenId === '') return;
		document
			.getElementById(`${fieldId}-${comments.chosenId}`)
			?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
	});

	/** Resolves to whether it worked. */
	async function run(work: () => Promise<void>): Promise<boolean> {
		isBusy = true;
		let isDone = true;
		try {
			await work();
		} catch (failure) {
			isDone = false;
			showToast((failure as Error).message, 'error');
		}
		isBusy = false;
		return isDone;
	}

	function mayWrite(): boolean {
		if (userId !== undefined) return true;
		inviteToJoin('Join to write comments.');
		return false;
	}

	async function add(): Promise<void> {
		if (!mayWrite() || isBusy || text.trim() === '') return;
		const { firstSeconds: startSeconds, endSeconds } = span;
		const comment = { parentId: '', difficulty: shownKey, startSeconds, endSeconds, text };
		if (!(await run(() => comments.add(comment)))) return;
		text = '';
		editor.span = undefined;
	}

	async function addAnswer({ first }: CommentThread): Promise<void> {
		if (isBusy || answer.trim() === '') return;
		const { difficulty, startSeconds, endSeconds } = first;
		const comment = { parentId: first.id, difficulty, startSeconds, endSeconds, text: answer };
		if (!(await run(() => comments.add(comment)))) return;
		answer = '';
		answeredId = '';
	}

	function startAnswer(id: string): void {
		if (!mayWrite()) return;
		answer = '';
		answeredId = id;
	}

	function choose(thread: CommentThread): void {
		playedUntil = undefined;
		onmove?.();
		showThread(editor, comments, thread);
	}

	function play(thread: CommentThread): void {
		choose(thread);
		playedUntil = thread.first.endSeconds;
		void editor.playback.autoplay();
	}

	function reportAddress({ authorName, text: written }: SectionComment): string {
		const about = `Comment by ${authorName}: “${written.slice(0, 300)}”`;
		const page = resolve('/(site)/watch/[id]/report', { id: openLevelId });
		return `${page}?about=${encodeURIComponent(about)}`;
	}

	function spanText({ firstSeconds, endSeconds }: Span): string {
		return `${timeText(firstSeconds)} – ${timeText(endSeconds)}`;
	}

	function submitWithKeys(event: KeyboardEvent, submit: () => Promise<void>): void {
		if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void submit();
	}
</script>

{#snippet textButton(label: string, onclick: () => void)}
	<button type="button" class="cursor-pointer hover:text-ink" disabled={isBusy} {onclick}>
		{label}
	</button>
{/snippet}

{#snippet ownActions(comment: SectionComment)}
	{#if isMapper}
		{@render textButton(
			comment.isHidden ? 'Show' : 'Hide',
			() => void run(() => comments.change(comment.id, { isHidden: !comment.isHidden }))
		)}
	{/if}
	{#if comment.authorId === userId || mayDeleteAll}
		{@render textButton('Delete', () => void run(() => comments.remove(comment.id)))}
	{/if}
	{#if comment.authorId !== userId && openLevelId}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in `reportAddress` -->
		<a href={reportAddress(comment)} target="_blank" class="no-underline hover:text-ink">Report</a>
	{/if}
{/snippet}

{#snippet doneMark()}
	<CheckIcon weight="bold" class="size-4" aria-hidden="true" />
	Done
{/snippet}

{#snippet answerField(thread: CommentThread)}
	<div class="mt-2 flex flex-col gap-2">
		<label for="{fieldId}-answer" class="sr-only">Your reply</label>
		<textarea
			id="{fieldId}-answer"
			class="control resize-y"
			rows={2}
			maxlength={commentLength}
			{@attach (field: HTMLTextAreaElement) => field.focus()}
			bind:value={answer}
			onkeydown={(event) => submitWithKeys(event, () => addAnswer(thread))}></textarea>
		<div class="flex justify-end gap-2">
			<Button size="small" variant="ghost" onclick={() => (answeredId = '')}>Cancel</Button>
			<Button size="small" disabled={isBusy} onclick={() => addAnswer(thread)}>Send</Button>
		</div>
	</div>
{/snippet}

<div class="mb-4 flex flex-col gap-2">
	<label for={fieldId} class="text-sm font-semibold tabular-nums">
		Comment on {spanText(span)}
	</label>
	<textarea
		id={fieldId}
		class="control resize-y"
		rows={2}
		maxlength={commentLength}
		bind:value={text}
		onkeydown={(event) => submitWithKeys(event, add)}></textarea>
	<Button size="small" class="self-end" disabled={isBusy} onclick={add}>Comment</Button>
</div>

{#each groups as group (group.difficulty)}
	{#if group.difficulty !== shownKey}
		<h3 class="mt-5 mb-1 text-sm text-muted">
			{group.label}{#if !group.exists}, deleted{/if}
		</h3>
	{/if}
	<ul class="flex flex-col gap-2" aria-label="Comments on {group.label}">
		{#each group.threads as thread (thread.first.id)}
			{const first = $derived(thread.first)}
			{const answers = $derived(thread.answers)}
			<li
				id="{fieldId}-{first.id}"
				class={[
					'rounded-lg border px-3 py-2',
					first.id === comments.chosenId ? 'border-hand-right' : 'border-line'
				]}
			>
				<div class="mb-1.5 flex items-center gap-3 text-sm">
					<button
						type="button"
						class="cursor-pointer font-semibold text-[#d7a6ff] tabular-nums hover:underline disabled:cursor-default disabled:text-muted disabled:no-underline"
						disabled={!group.exists}
						onclick={() => choose(thread)}
					>
						{timeText(first.startSeconds)} – {timeText(first.endSeconds)}
					</button>
					{#if group.exists}
						<button
							type="button"
							class="cursor-pointer text-muted hover:text-ink"
							onclick={() => play(thread)}
						>
							Play
						</button>
					{/if}
					{#if isMapper}
						<button
							type="button"
							class="ml-auto flex cursor-pointer items-center gap-1 text-muted hover:text-ink aria-pressed:text-success"
							aria-pressed={first.isDone}
							disabled={isBusy}
							onclick={() => run(() => comments.change(first.id, { isDone: !first.isDone }))}
						>
							{@render doneMark()}
						</button>
					{:else if first.isDone}
						<span class="ml-auto flex items-center gap-1 text-success">{@render doneMark()}</span>
					{/if}
				</div>
				<CommentText comment={first}>
					{#snippet actions()}
						{@render textButton('Reply', () => startAnswer(first.id))}
						{@render ownActions(first)}
					{/snippet}
				</CommentText>
				{#if answers.length > 0}
					<ul class="mt-2 ml-4 flex flex-col gap-2 border-l border-line pl-3">
						{#each answers as reply (reply.id)}
							<li>
								<CommentText comment={reply}>
									{#snippet actions()}{@render ownActions(reply)}{/snippet}
								</CommentText>
							</li>
						{/each}
					</ul>
				{/if}
				{#if answeredId === first.id}{@render answerField(thread)}{/if}
			</li>
		{/each}
	</ul>
{/each}
