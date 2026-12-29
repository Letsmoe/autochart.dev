<!-- @component The older versions of an own published level, to compare or to go on from. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/index.ts';
	import { publishedVersionsPath } from '#lib/shared/versions.ts';
	import { formatDate } from './formatting.ts';

	interface Version {
		number: number;
		createdAt: number;
	}

	let { levelId }: { levelId: string } = $props();

	let older = $state.raw<Version[]>([]);

	onMount(async () => {
		const response = await fetch(publishedVersionsPath(levelId));
		if (!response.ok) return;
		const { versions } = (await response.json()) as { versions: Version[] };
		// The newest one is what is published
		older = versions.slice(1);
	});
</script>

{#if older.length > 0}
	<details class="mt-4">
		<summary class="cursor-pointer font-semibold">Older versions</summary>
		<ul class="mt-3 flex flex-col gap-2">
			{#each older as version (version.number)}
				<li class="flex items-center gap-2 rounded-lg bg-night/50 px-3 py-2">
					<div class="min-w-0 grow">
						<p class="font-semibold">Version {version.number}</p>
						<p class="text-xs text-muted">
							{formatDate(new Date(version.createdAt).toISOString())} UTC
						</p>
					</div>
					<Button
						variant="ghost"
						size="small"
						href="{resolve('/editor')}?level={levelId}&compare={version.number}"
						aria-label="Compare version {version.number}"
						data-sveltekit-reload
					>
						Compare
					</Button>
					<Button
						variant="secondary"
						size="small"
						href="{resolve('/editor')}?level={levelId}&version={version.number}"
						aria-label="Open version {version.number}"
						data-sveltekit-reload
					>
						Open
					</Button>
				</li>
			{/each}
		</ul>
	</details>
{/if}
