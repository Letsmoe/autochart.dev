<!-- @component For the owner of a level: its details, who sees it, and deleting it. -->
<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Button, Field, Select, showToast } from '#lib/components/ui/index.ts';
	import { levelLimits, type Visibility } from '#lib/shared/catalogue.ts';
	import DeleteLevelDialog from './DeleteLevelDialog.svelte';
	import PublishedVersionList from './PublishedVersionList.svelte';
	import RemixChoice from './RemixChoice.svelte';
	import SongRightsFields from './SongRightsFields.svelte';
	import TagField from './TagField.svelte';

	interface Props {
		level: {
			id: string;
			title: string;
			description: string;
			tags: string[];
			visibility: Visibility;
			songLicence: string;
			songSource: string;
			remixAllowed: boolean;
		};
	}

	let { level }: Props = $props();

	let toDelete = $state.raw<{ id: string; title: string }>();

	const tellWhenSaved: SubmitFunction = () => {
		return async ({ result, update }) => {
			await update({ reset: false });
			if (result.type === 'success') showToast('Saved.', 'success');
		};
	};

	const visibilityOptions = [
		{ value: 'draft', label: 'Draft: only you' },
		{ value: 'unlisted', label: 'Unlisted: anyone with the link' },
		{ value: 'public', label: 'Public: listed for everyone' }
	];
</script>

<section class="panel" aria-labelledby="own-level-heading">
	<h2 id="own-level-heading" class="mb-3 text-2xl">Your level</h2>
	{#key level.id}
		<PublishedVersionList levelId={level.id} />
	{/key}
	<details class="mt-4">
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
			<TagField tags={level.tags} />
			<Select
				label="Visibility"
				name="visibility"
				options={visibilityOptions}
				value={level.visibility}
			/>
			<SongRightsFields licence={level.songLicence} source={level.songSource} />
			<RemixChoice isAllowed={level.remixAllowed} />
			<Button type="submit" class="self-start">Save</Button>
		</form>
	</details>
	<Button variant="danger" size="small" class="mt-4" onclick={() => (toDelete = level)}>
		Delete level
	</Button>
</section>

<DeleteLevelDialog bind:level={toDelete} ondeleted={() => goto(resolve('/(site)'))} />
