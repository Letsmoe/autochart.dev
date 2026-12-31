<!-- @component The lessons in order, and at the end a song of one's own to map. -->
<script lang="ts">
	import MusicNotesIcon from 'phosphor-svelte/lib/MusicNotesIcon';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import LessonCard from '#lib/learn/components/LessonCard.svelte';
	import { guidedLessons } from '#lib/learn/guidedLessons.ts';
	import { lessons } from '#lib/learn/lessons/index.ts';
	import { startOwnSong } from '#lib/learn/ownSong.ts';
	import { doneLessons, nextLesson } from '#lib/learn/progress.ts';

	let done = $state<string[]>([]);
	let isOpening = $state(false);

	let upNext = $derived(nextLesson([...lessons, ...guidedLessons], done));

	onMount(() => {
		done = doneLessons(localStorage);
	});

	/** A full load, so the editor gets its isolation headers. */
	async function mapOwnSong(): Promise<void> {
		isOpening = true;
		try {
			const id = await startOwnSong();
			window.location.assign(`${resolve('/editor')}?draft=${id}`);
		} catch (failure) {
			isOpening = false;
			showToast((failure as Error).message, 'error');
		}
	}
</script>

<PageTitle title="Learn mapping" />

<p class="mb-5 max-w-[75ch] text-lg text-pretty">
	Mapping means turning a song into something you can play. Each lesson shows you one idea, then you
	try it yourself on a short piece of music. You can’t break anything, so have fun with it.
</p>
<p class="mb-5 md:hidden">Lessons need a computer with a mouse and keyboard.</p>

<h2 class="mb-3 text-3xl">The basics</h2>
<ol class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
	{#each lessons as lesson, index (lesson.id)}
		<li>
			<LessonCard
				{lesson}
				href={resolve('/learn/[lesson]', { lesson: lesson.id })}
				number={index + 1}
				isDone={done.includes(lesson.id)}
				isNext={upNext?.id === lesson.id}
			/>
		</li>
	{/each}
</ol>

<h2 id="in-the-editor" class="mt-8 text-3xl">Lightshows, stages and more</h2>
<p class="mb-3 max-w-[75ch] text-muted">
	These take place in the full editor. You are led through each one, step by step, on a level made
	for practice.
</p>
<ol class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" start={lessons.length + 1}>
	{#each guidedLessons as lesson, index (lesson.id)}
		<li>
			<LessonCard
				{lesson}
				href="{resolve('/editor')}?lesson={lesson.id}"
				number={lessons.length + index + 1}
				isDone={done.includes(lesson.id)}
				isNext={upNext?.id === lesson.id}
			/>
		</li>
	{/each}
	<li id="your-turn" class="panel flex flex-col items-start gap-1 p-4">
		<MusicNotesIcon weight="fill" class="my-auto size-16 text-hand-right" aria-hidden="true" />
		<h3 class="text-2xl leading-tight">Now map a whole song</h3>
		<p class="mb-3 text-muted">You get a short song and an empty level. The rest is up to you.</p>
		<Button size="small" disabled={isOpening} onclick={mapOwnSong}>Map a song</Button>
	</li>
</ol>
