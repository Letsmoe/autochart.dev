<!-- @component Form fields for why a level's song may be shared and where it is from. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { Field, Select } from '#lib/components/ui/index.ts';
	import { needsSource, songLicences, songSourceLength } from '#lib/shared/songLicences.ts';

	interface Props {
		/** What is stored so far; empty for a new level. */
		licence?: string;
		source?: string;
	}

	let { licence = '', source = '' }: Props = $props();

	let chosen = $state(untrack(() => licence));
	let sourceNeeded = $derived(needsSource(chosen));

	const options = [
		{ value: '', label: 'Choose one' },
		...Object.entries(songLicences).map(([value, { choice }]) => ({ value, label: choice }))
	];
</script>

<div class="flex flex-col gap-1.5">
	<Select
		label="Why you may share the song"
		name="songLicence"
		{options}
		bind:value={chosen}
		required
	/>
	<p class="text-sm text-muted">NC and ND licences also need the rights holder's permission.</p>
</div>
<Field
	label={sourceNeeded ? 'Link to the song' : 'Link to the song (optional)'}
	name="songSource"
	type="url"
	hint="Where the song and its licence can be found."
	maxlength={songSourceLength}
	value={source}
	required={sourceNeeded}
/>
