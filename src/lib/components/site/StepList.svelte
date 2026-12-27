<!-- @component Numbered steps, each a short title and a sentence. -->
<script lang="ts">
	let { steps }: { steps: { title: string; text: string }[] } = $props();
</script>

<ol class="flex flex-col gap-3">
	{#each steps as { title, text }, index (title)}
		<li class="flex gap-3">
			<span class="menu-text w-6 shrink-0 text-4xl text-hand-right" aria-hidden="true">
				{index + 1}
			</span>
			<span>
				<strong class="menu-text block text-xl">{title}</strong>
				<span class="text-sm text-muted">{text}</span>
			</span>
		</li>
	{/each}
</ol>
