<!-- @component The list of all tours, to start one. -->
<script lang="ts">
	import { Dialog } from '#lib/components/ui/index.ts';
	import { tourPictureOf } from '../tutorial/tourPictures';
	import type { NamedTour, TourName } from '../tutorial/tours';

	interface Props {
		open: boolean;
		tours: Record<TourName, NamedTour>;
		onchoose: (name: TourName) => void;
	}

	let { open = $bindable(), tours, onchoose }: Props = $props();

	let entries = $derived(Object.entries(tours) as [TourName, NamedTour][]);
</script>

<Dialog bind:open title="Tutorial" class="w-[min(60rem,calc(100vw-2rem))]">
	<p class="mb-4 text-sm text-muted">
		Each tour shows one part of the editor, right in your own level. You can leave it at any time.
	</p>
	<ul class="grid max-h-[70vh] grid-cols-2 gap-3 overflow-y-auto p-1 md:grid-cols-3">
		{#each entries as [name, { title, summary, steps }], index (name)}
			<!-- The first one is where to begin, and leaves rows without gaps to the others -->
			<li class={[index === 0 && 'col-span-full']}>
				<button
					type="button"
					class={[
						'group glow press flex size-full cursor-pointer overflow-hidden rounded-lg border border-line text-left hover:border-hand-right',
						index > 0 && 'flex-col'
					]}
					onclick={() => onchoose(name)}
				>
					<span class={['shrink-0 overflow-hidden', index === 0 ? 'w-2/5 md:w-1/3' : 'w-full']}>
						<img
							src={tourPictureOf(name)}
							alt=""
							width="800"
							height="450"
							class="aspect-video w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
						/>
					</span>
					<span class={['flex flex-col gap-0.5 px-3 py-2', index === 0 && 'justify-center']}>
						<span class="font-semibold">{title}</span>
						<span class="text-sm text-muted">{summary}</span>
						<span class="mt-1 text-xs text-muted">{steps.length} steps</span>
					</span>
				</button>
			</li>
		{/each}
	</ul>
</Dialog>
