<!-- @component Publishing a level: from the editor, from a zip, or as a new version of an own level. -->
<script lang="ts">
	import UploadSimpleIcon from 'phosphor-svelte/lib/UploadSimpleIcon';
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { track } from '#lib/analytics/analytics.ts';
	import AuthorshipNotice from '#lib/components/site/AuthorshipNotice.svelte';
	import CoverPicker from '#lib/components/site/CoverPicker.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import RemixChoice from '#lib/components/site/RemixChoice.svelte';
	import ScriptForm from '#lib/components/site/ScriptForm.svelte';
	import SongRightsFields from '#lib/components/site/SongRightsFields.svelte';
	import Statement from '#lib/components/site/Statement.svelte';
	import TagField from '#lib/components/site/TagField.svelte';
	import { Checkbox, Field, Select } from '#lib/components/ui/index.ts';
	import { loadDraft, removeDraft } from '#lib/editor/draftStore.ts';
	import { deleteProgress } from '#lib/editor/draftSync.ts';
	import { readLevel, type Level } from '#lib/level/index.ts';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import { songOf } from '#lib/preview/levelChoice.ts';
	import LevelPreview from '#lib/preview/LevelPreview.svelte';
	import { publishLevel } from '#lib/publishing/publishLevel.ts';
	import { isKnownAsBlocked } from '#lib/publishing/songCheck.ts';
	import { blockedSongMessage } from '#lib/shared/blockedSongs.ts';
	import { levelLimits } from '#lib/shared/catalogue.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const visibilityOptions = [
		{ value: 'draft', label: 'Draft: only you' },
		{ value: 'unlisted', label: 'Unlisted: anyone with the link' },
		{ value: 'public', label: 'Public: listed for everyone' }
	];
	const targetOptions = [
		{ value: 'replace', label: 'Update of the published level' },
		{ value: 'new', label: 'A new level' }
	];
	// The form starts from the level as it was when the page opened
	const { progressId, published, isShared } = untrack(() => data);
	const fromEditor = progressId !== '';

	let picker = $state.raw<HTMLInputElement>();
	let level = $state.raw<Level>();
	/** As it was chosen: another cover does not have to start the preview again. */
	let previewed = $state.raw<Level>();
	let message = $state('');
	let songBlocked = $state(false);
	let title = $state(published?.title || '');
	let target = $state('replace');
	let isUpdate = $derived(published !== undefined && target === 'replace');
	let submitLabel = $derived.by(() => {
		if (isUpdate) return 'Publish update';
		return 'Publish';
	});

	function take(next: Level): void {
		if (songOf(next) === undefined) {
			throw new Error('This level comes without its song. Open it in the editor to add one.');
		}
		level = next;
		previewed = next;
		message = '';
		songBlocked = false;
		if (title === '') title = next.info.songName.slice(0, levelLimits.titleLength);
		void checkSong(next);
	}

	/** Meanwhile the visitor may have chosen another level. */
	async function checkSong(checked: Level): Promise<void> {
		const blocked = await isKnownAsBlocked(checked);
		if (blocked && level === checked) songBlocked = true;
	}

	async function takeDraft(): Promise<void> {
		const draft = await loadDraft(progressId);
		if (draft === undefined) throw new Error('This level is not in this browser.');
		take(draft.level);
	}

	async function takePublished(id: string): Promise<void> {
		const response = await fetch(`/api/levels/${id}/archive`);
		if (!response.ok) throw new Error('This level could not be loaded.');
		take(await readLevel(new Uint8Array(await response.arrayBuffer())));
	}

	async function takeFile(event: Event): Promise<void> {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (file === undefined) return;
		try {
			take(await readLevel(new Uint8Array(await file.arrayBuffer()), { dropOtherFiles: true }));
		} catch (failure) {
			level = undefined;
			showFailure(failure);
		}
	}

	function showFailure(failure: unknown): void {
		message = (failure as Error).message;
	}

	onMount(() => {
		if (fromEditor) {
			takeDraft().catch(showFailure);
			return;
		}
		if (published !== undefined) takePublished(published.id).catch(showFailure);
	});

	/** The published level is what to go on with from now on, unless others edit the unfinished one too. */
	async function finishProgress(): Promise<void> {
		try {
			if (isShared) {
				await removeDraft(progressId);
				return;
			}
			await deleteProgress(progressId);
		} catch (failure) {
			console.warn('The level is published, but still among those in progress', failure);
		}
	}

	async function publish(form: FormData) {
		if (level === undefined) return { error: 'Choose a level file first.' };
		let replacedId = '';
		if (published !== undefined && isUpdate) replacedId = published.id;
		if (fromEditor) form.set('progressId', progressId);
		const outcome = await publishLevel(level, form, replacedId);
		if (outcome.kind === 'refused') return { error: outcome.message };
		if (outcome.kind === 'songBlocked') {
			songBlocked = true;
			return;
		}
		track('level published', { fromEditor, isNewVersion: replacedId !== '' });
		if (fromEditor) await finishProgress();
		await goto(resolve(`levels/${outcome.id}`));
	}
</script>

<PageTitle
	title={isUpdate ? 'Publish an update' : 'Publish a level'}
	back={fromEditor ? `/editor?draft=${progressId}` : '/editor'}
/>

<div
	class="room fills grid items-start gap-6 [--eye-height:45%] lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] fit:pb-6"
>
	<div class="lean-left scroll-box flex min-w-0 flex-col gap-5 [--lean:9deg]">
		{#if message}
			<Notice kind="error">{message}</Notice>
		{/if}
		{#if !fromEditor}
			<input
				bind:this={picker}
				type="file"
				class="hidden"
				accept=".zip"
				aria-label="Level file"
				onchange={takeFile}
			/>
			<MenuTile
				label={level === undefined ? 'Choose a level' : 'Choose another level'}
				hint="Zip, up to 40 MB"
				color="red"
				small={level !== undefined}
				icon={UploadSimpleIcon}
				onclick={() => picker?.click()}
			/>
		{/if}
		{#if level !== undefined && previewed !== undefined}
			<div class="aspect-video overflow-hidden rounded-xl">
				<LevelPreview source={previewed} />
			</div>
			<AuthorshipNotice {level} />
		{/if}
	</div>

	<div class="lean-right panel scroll-box [--lean:7deg]">
		<ScriptForm {submitLabel} submit={publish} disabled={songBlocked}>
			{#if level !== undefined}
				<CoverPicker bind:level />
			{/if}
			{#if published !== undefined}
				<Select label="Publish as" options={targetOptions} bind:value={target} />
			{/if}
			<Field
				label="Title"
				name="title"
				required
				maxlength={levelLimits.titleLength}
				bind:value={title}
			/>
			<Field
				label="Description"
				name="description"
				multiline
				maxlength={levelLimits.descriptionLength}
				value={published?.description}
			/>
			<TagField tags={published?.tags} />
			<Select
				label="Visibility"
				name="visibility"
				options={visibilityOptions}
				value={published?.visibility || 'public'}
			/>
			<SongRightsFields licence={published?.songLicence} source={published?.songSource} />
			{#if data.challenge}
				<label class="flex items-start gap-3 text-sm">
					<Checkbox name="challengeId" value={data.challenge.id} />
					<span>Enter the weekly challenge “{data.challenge.title}”</span>
				</label>
			{/if}
			<RemixChoice isAllowed={published?.remixAllowed !== false} />
			<Statement
				name="mayShare"
				text="I made the charts and may share this song, or have the permission of those who did and may."
			/>
			<p class="text-sm text-muted">
				Repeated infringement ends an account. See the <a
					href={resolve('legal/copyright')}
					class="text-link"
				>
					copyright rules
				</a>.
			</p>
			{#if songBlocked}
				<Notice kind="warning">
					<strong>This level cannot be published.</strong>
					{blockedSongMessage} You can still download and play it.
				</Notice>
			{/if}
		</ScriptForm>
	</div>
</div>
