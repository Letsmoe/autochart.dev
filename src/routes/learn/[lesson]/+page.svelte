<!-- @component One lesson: first the clip, then the section to fix or fill in. -->
<script lang="ts">
	import LessonPage from '#lib/learn/components/LessonPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

{#key data.lessonId}
	<LessonPage lessonId={data.lessonId} />
{/key}
