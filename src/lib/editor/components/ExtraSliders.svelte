<!-- @component How many arcs and chains the generator is to write. -->
<script lang="ts">
	import { Slider } from '#lib/components/ui/index.ts';
	import type { ExtraAmounts } from '#lib/generation/index.ts';

	let { amounts = $bindable() }: { amounts: ExtraAmounts } = $props();

	const amountNames = new Map([
		[-1, 'None'],
		[-0.5, 'Few'],
		[0, 'What fits'],
		[0.5, 'More'],
		[1, 'Many']
	]);
	const scale = {
		min: -1,
		max: 1,
		step: 0.5,
		format: (value: number) => String(amountNames.get(value))
	};
</script>

<Slider label="Holds (arcs)" {...scale} bind:value={amounts.arcs} />
<Slider label="Multi-slices (chains)" {...scale} bind:value={amounts.chains} />
