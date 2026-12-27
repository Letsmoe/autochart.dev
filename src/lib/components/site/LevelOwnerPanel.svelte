<!-- @component For the owner of a level: its details, who sees it, and deleting it. -->
<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Button, Dialog, Field, Select, showToast } from '#lib/components/ui/index.ts';
	import { levelLimits, type Visibility } from '#lib/shared/catalogue.ts';
	import { send } from './siteRequest';
	import SongRightsFields from './SongRightsFields.svelte';

	interface Props {
		level: {
			id: string;
			title: string;
			description: string;
			tags: string[];
			visibility: Visibility;
			songLicence: string;
			songSource: string;
		};
	}

	let { level }: Props = $props();

	let confirmingDeletion = $state(false);
	let deleting = $state(false);

	const tellWhenSaved: SubmitFunction = () => {
		return async ({ result, update }) => {
			await update({ reset: false });
			if (result.type === 'success') showToast('Saved.', 'success');
		};
	};

	async function remove(): Promise<void> {
		deleting = true;
		const response = await send('DELETE', `/api/levels/${level.id}`);
		deleting = false;
		if (!response) return;
		confirmingDeletion = false;
		showToast(`“${level.title}” is deleted.`, 'success');
		await goto(resolve('my-levels'));
	}

	const visibilityOptions = [
		{ value: 'draft', label: 'Draft: only you' },
		{ value: 'unlisted', label: 'Unlisted: anyone with the link' },
		{ value: 'public', label: 'Public: listed for everyone' }
	];
</script>

<details class="panel">
	<summary class="cursor-pointer font-semibold">Edit details</summary>
	<form
		method="post"
		action="?/edit"
		class="mt-4 flex flex-col gap-4"
		{@attach enhance(tellWhenSaved)}
	>
		<Field
			label="Title"
			name="title"
			value={level.title}
			maxlength={levelLimits.titleLength}
			required
		/>
		<Field
			label="Description"
			name="description"
			multiline
			value={level.description}
			maxlength={levelLimits.descriptionLength}
		/>
		<Field
			label="Tags"
			name="tags"
			value={level.tags.join(', ')}
			hint="Up to five, separated by commas."
		/>
		<Select
			label="Visibility"
			name="visibility"
			options={visibilityOptions}
			value={level.visibility}
		/>
		<SongRightsFields licence={level.songLicence} source={level.songSource} />
		<div class="flex flex-wrap gap-3">
			<Button type="submit">Save</Button>
			<Button variant="secondary" href="/publish?level={level.id}">Upload a new version</Button>
			<Button variant="danger" onclick={() => (confirmingDeletion = true)}>Delete level</Button>
		</div>
	</form>
</details>

<Dialog bind:open={confirmingDeletion} title="Delete this level?">
	<p class="text-muted">
		The level, its versions, its ratings and its comments are removed for good.
	</p>
	{#snippet actions()}
		<Button variant="secondary" onclick={() => (confirmingDeletion = false)}>Keep it</Button>
		<Button variant="danger" disabled={deleting} onclick={remove}>Delete</Button>
	{/snippet}
</Dialog>
