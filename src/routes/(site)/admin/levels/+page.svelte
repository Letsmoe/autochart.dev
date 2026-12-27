<!-- @component All levels in any state. Hiding and removing one happens on its own page. -->
<script lang="ts">
	import AdminLevelRow from '#lib/components/admin/AdminLevelRow.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button, Field } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PageTitle title="Levels" back="/admin" />
<div class="fills grid grid-cols-1">
	<div class="panel flex flex-col">
		<form method="get" class="mb-4 flex shrink-0 flex-wrap items-end gap-4">
			<Field
				label="Title, song, artist, mapper or tag"
				name="search"
				type="search"
				value={data.search}
				class="min-w-64 flex-1"
			/>
			<Button type="submit" variant="secondary">Find</Button>
		</form>
		<ul class="scroll-box flex flex-col gap-2">
			{#each data.levels as level (level.id)}
				<AdminLevelRow {level} showOwner viewer={data.user} />
			{:else}
				<li class="text-muted">No level found.</li>
			{/each}
		</ul>
	</div>
</div>
