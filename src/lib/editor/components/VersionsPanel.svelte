<!-- @component The kept versions of the level: keeping one with a name, and comparing them. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { formatAge } from '#lib/components/site/formatting.ts';
	import { Button, Field, showToast } from '#lib/components/ui/index.ts';
	import { versionLimits } from '#lib/shared/versions.ts';
	import type { EditorState } from '../editorState.svelte';
	import type { TimelineMarks } from '../versions/changeMarks';
	import type { VersionKeeper } from '../versions/versionKeeper';
	import { listVersions, type VersionEntry } from '../versions/versionStore';
	import VersionComparison from './VersionComparison.svelte';

	interface Props {
		editor: EditorState;
		keeper: VersionKeeper;
		/** Undefined without an account. */
		userId: string | undefined;
		/** Of the version to compare at once, or empty. */
		initialKey: string;
		onmarks: (marks: TimelineMarks | undefined) => void;
		/** The side panel is open. */
		isShown: boolean;
	}

	let { editor, keeper, userId, initialKey, onmarks, isShown }: Props = $props();

	let entries = $state.raw<VersionEntry[]>();
	let chosen = $state.raw<VersionEntry>();
	let name = $state('');
	let isBusy = $state(false);

	async function refresh(): Promise<void> {
		entries = await listVersions({
			levelId: editor.progressId,
			publishedId: editor.sharing?.details.publishedId || editor.publishedId,
			isSignedIn: userId !== undefined
		});
	}

	async function run(work: () => Promise<void>): Promise<void> {
		isBusy = true;
		try {
			await work();
		} catch (failure) {
			showToast((failure as Error).message, 'error');
		}
		isBusy = false;
	}

	function keep(event: SubmitEvent): void {
		event.preventDefault();
		void run(async () => {
			await keeper.keep(editor.level, 'named', name.trim());
			name = '';
			await refresh();
		});
	}

	function remove(entry: VersionEntry): void {
		void run(async () => {
			await entry.remove?.();
			await refresh();
		});
	}

	async function chooseInitial(): Promise<void> {
		const isFirst = entries === undefined;
		await refresh();
		if (isFirst) chosen = entries?.find(({ key }) => key === initialKey);
	}

	// Versions may have been kept while the panel was closed
	$effect(() => {
		if (isShown) untrack(() => void run(chooseInitial));
	});

	function ageOf({ createdAt }: VersionEntry): string {
		return formatAge(new Date(createdAt).toISOString());
	}
</script>

<div class="flex flex-col gap-3">
	{#if chosen !== undefined && entries !== undefined}
		<VersionComparison
			{editor}
			{keeper}
			entry={chosen}
			{entries}
			{onmarks}
			onback={() => {
				chosen = undefined;
				void run(refresh);
			}}
		/>
	{:else}
		<form class="flex items-end gap-2" onsubmit={keep}>
			<Field label="Name" class="grow" maxlength={versionLimits.nameLength} bind:value={name} />
			<Button type="submit" size="small" disabled={isBusy || name.trim() === ''}>Keep</Button>
		</form>
		{#if entries === undefined}
			<p class="text-muted" role="status">Loading…</p>
		{:else if entries.length === 0}
			<p class="text-muted">No versions yet.</p>
		{:else}
			<ul class="flex flex-col gap-1.5" aria-label="Versions">
				{#each entries as entry (entry.key)}
					<li class="flex items-center gap-2 rounded-lg bg-night/50 px-3 py-2">
						<div class="min-w-0 grow">
							<p class="truncate font-semibold" title={entry.label}>{entry.label}</p>
							<p class="text-xs text-muted">
								{ageOf(entry)}
								{#if entry.noteCount !== undefined}
									· {entry.noteCount.toLocaleString('en')} notes
								{/if}
							</p>
						</div>
						{#if entry.remove}
							<Button
								variant="ghost"
								size="small"
								disabled={isBusy}
								aria-label="Delete {entry.label}"
								onclick={() => remove(entry)}
							>
								Delete
							</Button>
						{/if}
						<Button
							variant="secondary"
							size="small"
							aria-label="Compare {entry.label}"
							onclick={() => (chosen = entry)}
						>
							Compare
						</Button>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</div>
