<!-- @component For the owner of a level: its details, who sees it, and deleting it. -->
<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Button, Field, Select, showToast } from '#lib/components/ui/index.ts';
	import { levelLimits, type Visibility } from '#lib/shared/catalogue.ts';
	import DeleteLevelDialog from './DeleteLevelDialog.svelte';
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
	<div class="flex flex-wrap gap-3">
		<Button variant="secondary" size="small" href="/publish?level={level.id}">
			Upload a new version
		</Button>
		<Button variant="danger" size="small" onclick={() => (toDelete = level)}>Delete level</Button>
	</div>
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
			<Button type="submit" class="self-start">Save</Button>
		</form>
	</details>
</section>

<DeleteLevelDialog bind:level={toDelete} ondeleted={() => goto(resolve('/(site)'))} />
