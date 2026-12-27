<!-- @component How many places a player has gained or lost within a week. Nothing without a change. -->
<script lang="ts">
	import CaretDownIcon from 'phosphor-svelte/lib/CaretDownIcon';
	import CaretUpIcon from 'phosphor-svelte/lib/CaretUpIcon';

	let { change }: { change: number | undefined } = $props();
</script>

{#if change}
	<span
		class={[
			'inline-flex items-center gap-0.5 text-sm font-semibold tabular-nums',
			change > 0 ? 'text-success' : 'text-hand-left'
		]}
		title="In the last 7 days"
	>
		{#if change > 0}
			<CaretUpIcon weight="fill" class="size-3" aria-hidden="true" />
			<span class="sr-only">Up</span>
		{:else}
			<CaretDownIcon weight="fill" class="size-3" aria-hidden="true" />
			<span class="sr-only">Down</span>
		{/if}
		{Math.abs(change)}
	</span>
{/if}
