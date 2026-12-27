<!-- @component A level in numbers: one of its difficulties, and what holds for all of them. -->
<script lang="ts">
	import type { DifficultySummary } from '#lib/shared/catalogue.ts';
	import { formatDuration } from './formatting';

	interface Props {
		level: {
			durationSeconds: number;
			beatsPerMinute: number;
			environmentName: string;
			levelAuthorName: string;
			downloadCount: number;
			versionNumber: number;
		};
		difficulty: DifficultySummary;
	}

	let { level, difficulty }: Props = $props();

	let facts = $derived([
		['Length', formatDuration(level.durationSeconds)],
		['Tempo', `${Math.round(level.beatsPerMinute)} BPM`],
		['Stage', level.environmentName.replace('Environment', '')],
		['Mapper', level.levelAuthorName],
		['Downloads', String(level.downloadCount)],
		['Version', String(level.versionNumber)]
	]);

	const columns = [
		['notes', 'Notes'],
		['bombs', 'Bombs'],
		['walls', 'Walls'],
		['arcs', 'Arcs'],
		['chains', 'Chains'],
		['lightEvents', 'Lights']
	] as const;
</script>

<section class="panel" aria-label="Numbers">
	<p class="menu-text flex items-baseline gap-2">
		<strong class="text-6xl font-semibold tabular-nums">
			{difficulty.notesPerSecond.toFixed(2)}
		</strong>
		<span class="text-xl text-muted">notes per second</span>
	</p>
	<dl class="menu-text mt-3 grid grid-cols-3 gap-x-3 gap-y-3 border-t border-white/10 pt-4">
		{#each columns as [key, label] (key)}
			<div>
				<dt class="text-base text-muted">{label}</dt>
				<dd class="text-2xl tabular-nums">{difficulty[key]}</dd>
			</div>
		{/each}
	</dl>
	<dl
		class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t border-white/10 pt-4 text-sm"
	>
		{#each facts as [name, value] (name)}
			<dt class="text-muted">{name}</dt>
			<dd class="text-right break-words">{value}</dd>
		{/each}
	</dl>
</section>
