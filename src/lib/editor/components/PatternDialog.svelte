<!-- @component Renaming, tagging, sharing and deleting one of one's own patterns. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button, Dialog, Field, showToast, TagInput, Toggle } from '#lib/components/ui/index.ts';
	import PatternPreview from '#lib/patterns/PatternPreview.svelte';
	import type { PatternStore } from '#lib/patterns/patternStore.svelte.ts';
	import { holdsBorrowed, patternLimits, type Pattern } from '#lib/shared/patterns.ts';

	interface Props {
		store: PatternStore;
		pattern: Pattern;
		onclose: () => void;
	}

	let { store, pattern, onclose }: Props = $props();

	let open = $state(true);
	let name = $state(untrack(() => pattern.name));
	let tags = $state.raw(untrack(() => pattern.tags));
	let isPublic = $state(untrack(() => pattern.isPublic));
	/** Only what is one's own can be shared. */
	let mayShare = $derived(!pattern.isAdopted && !holdsBorrowed(pattern.content));

	async function save(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (await store.change(pattern, { name, tags, isPublic })) {
			showToast('Pattern saved.', 'success');
			open = false;
		}
	}

	async function remove(): Promise<void> {
		await store.remove(pattern);
		open = false;
	}
</script>

<Dialog bind:open title="Your pattern" {onclose}>
	<form class="flex flex-col gap-4" onsubmit={save}>
		<div class="rounded-lg bg-night p-2">
			<PatternPreview content={pattern.content} />
		</div>
		<Field label="Name" bind:value={name} maxlength={patternLimits.nameLength} required />
		<TagInput
			label="Tags"
			bind:tags
			limit={patternLimits.tagCount}
			maxlength={patternLimits.tagLength}
			placeholder="stream, warm-up"
		/>
		{#if mayShare}
			<Toggle label="Share with everyone" bind:checked={isPublic} />
			<p class="text-sm text-muted">Others may use it in their levels.</p>
		{/if}
		{#if isPublic}
			<a href={resolve(`patterns/${pattern.id}`)} target="_blank" class="text-link text-sm">
				Its page
			</a>
		{/if}
		<div class="flex justify-between gap-2">
			<Button variant="danger" size="small" onclick={remove}>Delete</Button>
			<Button type="submit" size="small">Save</Button>
		</div>
	</form>
</Dialog>
