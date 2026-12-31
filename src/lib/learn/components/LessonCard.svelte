<!-- @component One lesson in the list: its picture, what it is about and whether it is done. -->
<script lang="ts">
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import { lessonPictureOf } from '../lessonPictures.ts';

	interface Props {
		lesson: { id: string; title: string; summary: string };
		href: string;
		number: number;
		isDone: boolean;
		/** The one to do next. */
		isNext: boolean;
	}

	let { lesson, href, number, isDone, isNext }: Props = $props();

	let action = $derived.by(() => {
		if (isDone) {
			return 'Again';
		}
		return 'Start';
	});
</script>

<!-- A full load, so that the editor gets its isolation headers -->
<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved by the page -->
<a
	{href}
	data-sveltekit-reload
	aria-label="{action}: {lesson.title}"
	class={[
		'panel group flex h-full flex-col overflow-hidden p-0! text-ink no-underline',
		'hover:outline-2 hover:outline-hand-right focus-visible:outline-2 focus-visible:outline-hand-right',
		isNext && 'outline-2 outline-hand-right'
	]}
>
	<div class="relative overflow-hidden">
		<img
			src={lessonPictureOf(lesson.id)}
			alt=""
			width="800"
			height="450"
			class="aspect-video w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
		/>
		<span
			class={[
				'menu-text note absolute bottom-3 left-3 grid size-10 place-items-center rounded-lg pt-1 text-2xl',
				number % 2 === 1 && 'note-red',
				number % 2 === 0 && 'note-blue'
			]}
		>
			{number}
		</span>
		{#if isDone}
			<span
				class="absolute top-3 right-3 flex items-center gap-1 rounded-full bg-night/80 px-2 py-0.5 text-sm text-hand-right"
			>
				<CheckIcon weight="bold" aria-hidden="true" /> Done
			</span>
		{:else if isNext}
			<span
				class="absolute top-3 right-3 rounded-full bg-hand-right px-2 py-0.5 text-sm font-semibold text-night"
			>
				Up next
			</span>
		{/if}
	</div>
	<div class="flex flex-col gap-1 p-4">
		<h3 class="text-2xl leading-tight">{lesson.title}</h3>
		<p class="text-muted">{lesson.summary}</p>
	</div>
</a>
