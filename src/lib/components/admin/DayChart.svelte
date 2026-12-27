<!-- @component How often something happened on each of the last days, as bars. The numbers are also in a table. -->
<script lang="ts">
	interface Props {
		title: string;
		/** Without gaps, oldest first. */
		days: { day: string; count: number }[];
		color: string;
	}

	let { title, days, color }: Props = $props();

	let pointedAt = $state<number>();
	let total = $derived(days.reduce((sum, { count }) => sum + count, 0));
	let highest = $derived(roundedUp(Math.max(...days.map(({ count }) => count))));
	let pointedDay = $derived(pointedAt === undefined ? undefined : days[pointedAt]);

	const dayFormat = new Intl.DateTimeFormat('en-GB', {
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	});

	/** An even number, so that half of it is one as well. */
	function roundedUp(count: number): number {
		const steps = [2, 4, 10, 20, 40, 100, 200, 400, 1000, 2000, 4000, 10_000];
		return steps.find((step) => step >= count) || count;
	}

	function dayText(day: string): string {
		return dayFormat.format(new Date(day));
	}

	/** Keeps the note inside of the chart. */
	function noteShift(index: number): string {
		if (index < 4) return '0%';
		if (index > days.length - 5) return '-100%';
		return '-50%';
	}
</script>

<section class="panel">
	<!-- The space below is for the note at a bar -->
	<div class="mb-9 flex items-baseline justify-between gap-4">
		<h2 class="text-2xl">{title}</h2>
		<p class="text-sm text-muted">
			<strong class="menu-text text-3xl text-ink">{total.toLocaleString('en')}</strong>
			in {days.length} days
		</p>
	</div>

	<div class="grid grid-cols-[auto_1fr] gap-x-2" aria-hidden="true">
		<div class="flex h-36 flex-col justify-between text-right text-xs text-muted tabular-nums">
			<span class="-translate-y-1/2">{highest}</span>
			<span>{highest / 2}</span>
			<span class="translate-y-1/2">0</span>
		</div>
		<div class="plot relative h-36">
			<!-- svelte-ignore a11y_no_static_element_interactions (the table holds the same numbers) -->
			<div class="absolute inset-0 flex" onpointerleave={() => (pointedAt = undefined)}>
				{#each days as { day, count }, index (day)}
					<!-- svelte-ignore a11y_no_static_element_interactions (the same) -->
					<div
						class="flex flex-1 items-end justify-center px-px"
						onpointerenter={() => (pointedAt = index)}
					>
						<div
							class={['bar', pointedAt !== undefined && pointedAt !== index && 'opacity-45']}
							style:height="{(count / highest) * 100}%"
							style:background-color={color}
						></div>
					</div>
				{/each}
			</div>
			{#if pointedDay !== undefined && pointedAt !== undefined}
				<p
					class="pointer-events-none absolute bottom-full mb-1 rounded-md bg-night px-2.5 py-1 text-sm whitespace-nowrap shadow-lg"
					style:left="{((pointedAt + 0.5) / days.length) * 100}%"
					style:translate={noteShift(pointedAt)}
				>
					<strong>{pointedDay.count}</strong>
					<span class="text-muted">· {dayText(pointedDay.day)}</span>
				</p>
			{/if}
		</div>
		<span></span>
		<p class="mt-2 flex justify-between text-xs text-muted">
			<span>{dayText(days[0].day)}</span>
			<span>{dayText(days[days.length - 1].day)}</span>
		</p>
	</div>

	<details class="mt-3 text-sm">
		<summary class="cursor-pointer text-muted">As a table</summary>
		<table class="mt-2 w-full max-w-xs tabular-nums">
			<thead>
				<tr class="text-left">
					<th scope="col">Day</th>
					<th scope="col" class="text-right">{title}</th>
				</tr>
			</thead>
			<tbody>
				{#each days.toReversed() as { day, count } (day)}
					<tr class="border-t border-white/8">
						<td>{dayText(day)}</td>
						<td class="text-right">{count}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</details>
</section>

<style>
	/* Lines at the top, the middle and the bottom */
	.plot {
		background: linear-gradient(rgb(255 255 255 / 0.1) 1px, transparent 1px) 0 0 / 100% 50%;
		border-bottom: 1px solid rgb(255 255 255 / 0.28);
	}

	.bar {
		width: 100%;
		max-width: 24px;
		border-radius: 4px 4px 0 0;
		transition: opacity 120ms;
	}
</style>
