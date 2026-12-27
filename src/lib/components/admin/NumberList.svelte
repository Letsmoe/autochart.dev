<!-- @component A panel of named numbers. -->
<script lang="ts">
	interface Props {
		title: string;
		numbers: { name: string; value: number | string }[];
	}

	let { title, numbers }: Props = $props();

	const headingId = $props.id();
</script>

<section class="panel" aria-labelledby={headingId}>
	<h2 id={headingId} class="mb-3 text-2xl">{title}</h2>
	<dl class="flex flex-col gap-2">
		{#each numbers as { name, value } (name)}
			<div class="flex items-baseline justify-between gap-4 border-b border-white/8 pb-1.5">
				<dt class="text-sm text-muted">{name}</dt>
				<dd class="menu-text shrink-0 pr-1 text-2xl">{value.toLocaleString('en')}</dd>
			</div>
		{/each}
	</dl>
</section>
