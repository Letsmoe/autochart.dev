<!-- @component Switches for the difficulties, and how dense the notes of each one that is on are. -->
<script lang="ts">
	import { Slider, Toggle } from '#lib/components/ui/index.ts';
	import {
		densityAt,
		densityLabel,
		densityOf,
		densityPosition,
		densityScale,
		difficultiesIn
	} from '#lib/generation/density.ts';
	import { difficultyNames } from '#lib/level/index.ts';

	interface Props {
		/** Above the switches, where nothing else says what they are. */
		title?: string;
		/** Of the difficulties that are on, by name. */
		densities: Record<string, number>;
		/** The difficulties to choose from. */
		available?: string[];
		/** Without sliders if the notes are not generated. */
		withDensity?: boolean;
	}

	let {
		title = '',
		densities = $bindable(),
		available = difficultyNames,
		withDensity = true
	}: Props = $props();

	function titleOf(name: string): string {
		return name.replace('Plus', '+');
	}

	function turn(name: string, isOn: boolean): void {
		if (isOn) {
			densities = { ...densities, [name]: densityOf(name) };
			return;
		}
		densities = Object.fromEntries(Object.entries(densities).filter(([other]) => other !== name));
	}
</script>

<div class="flex flex-col gap-3">
	{#if title}
		<p class="-mb-2 text-sm font-semibold">{title}</p>
	{/if}
	<div class="flex flex-wrap gap-2" role="group" aria-label="Difficulties">
		{#each available as name (name)}
			<Toggle
				label={titleOf(name)}
				data-difficulty={name}
				class="flex-1"
				bind:checked={() => name in densities, (isOn) => turn(name, isOn)}
			/>
		{/each}
	</div>
	{#if withDensity}
		{#each difficultiesIn(densities) as name (name)}
			<Slider
				label="Notes in {titleOf(name)}"
				{...densityScale}
				format={densityLabel}
				bind:value={
					() => densityPosition(name, densities[name]),
					(position) => (densities = { ...densities, [name]: densityAt(name, position) })
				}
			/>
		{/each}
	{/if}
</div>
