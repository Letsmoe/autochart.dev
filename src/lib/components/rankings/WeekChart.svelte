<!-- @component Lines of one or two values per week. Pointing or the arrow keys tell the numbers of a week. -->
<script lang="ts" module>
	export interface Series {
		name: string;
		color: string;
		/** One per week; undefined leaves a gap. */
		values: (number | undefined)[];
	}
</script>

<script lang="ts">
	import { linePath, ticksFor, type Scale } from './weekChartScale';

	interface Props {
		title: string;
		/** YYYY-MM-DD, oldest first. */
		weekStarts: string[];
		series: Series[];
		format: (value: number) => string;
		scale: Scale;
		/** Instead of the chart, if no week has a value. */
		emptyText?: string;
	}

	let { title, weekStarts, series, format, scale, emptyText = 'No plays yet.' }: Props = $props();

	const headingId = $props.id();
	const height = 180;
	const margin = { top: 12, right: 16, bottom: 24, left: 48 };
	const endLabelWidth = 40;
	const endLabelGap = 14;

	let width = $state(480);
	let chosen = $state<number>();

	let hasSeveral = $derived(series.length > 1);
	let values = $derived(
		series.flatMap((line) => line.values).filter((value) => value !== undefined)
	);
	let ticks = $derived(ticksFor(values, scale));
	let right = $derived(width - margin.right - Number(hasSeveral) * endLabelWidth);
	let stepWidth = $derived((right - margin.left) / Math.max(1, weekStarts.length - 1));

	function xOf(index: number): number {
		if (weekStarts.length === 1) return (margin.left + right) / 2;
		return margin.left + index * stepWidth;
	}

	function yOf(value: number): number {
		const [lowest, highest] = [ticks[0], ticks[ticks.length - 1]];
		const share = (value - lowest) / (highest - lowest);
		return height - margin.bottom - share * (height - margin.top - margin.bottom);
	}

	function pointsOf({ values }: Series) {
		return values.map((value, index) => {
			if (value === undefined) return undefined;
			return { x: xOf(index), y: yOf(value) };
		});
	}

	let lines = $derived(series.map((line) => ({ ...line, points: pointsOf(line) })));

	/** Beside the last value of each line, pushed apart where the lines end close together. */
	let endLabels = $derived.by(() => {
		if (!hasSeveral) return [];
		const labels = lines.flatMap((line) => {
			const last = line.points.findLast((point) => point !== undefined);
			if (!last) return [];
			return [{ name: line.name, x: last.x + 8, y: last.y }];
		});
		labels.sort((first, second) => first.y - second.y);
		for (let index = 1; index < labels.length; index++) {
			labels[index].y = Math.max(labels[index].y, labels[index - 1].y + endLabelGap);
		}
		return labels;
	});

	function weekName(weekStart: string): string {
		let options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
		if (weekStarts.length > 52) options = { month: 'short', year: 'numeric' };
		return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(
			new Date(weekStart)
		);
	}

	let axisWeeks = $derived.by(() => {
		const last = weekStarts.length - 1;
		return [...new Set([0, Math.round(last / 2), last])];
	});

	function anchorOf(index: number): string {
		if (weekStarts.length === 1) return 'middle';
		if (index === 0) return 'start';
		if (index === weekStarts.length - 1) return 'end';
		return 'middle';
	}

	function valueText(value: number | undefined): string {
		if (value === undefined) return 'no plays';
		return format(value);
	}

	/** The box stays on the side of the week that has more room. */
	function boxShift(x: number): string {
		if (x > width / 2) return 'calc(-100% - 8px)';
		return '8px';
	}

	function choose(index: number): void {
		chosen = Math.min(weekStarts.length - 1, Math.max(0, index));
	}

	function point(event: PointerEvent & { currentTarget: SVGSVGElement }): void {
		const bounds = event.currentTarget.getBoundingClientRect();
		choose(Math.round((event.clientX - bounds.left - margin.left) / stepWidth));
	}

	function step(event: KeyboardEvent): void {
		const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
		if (!move) return;
		event.preventDefault();
		if (chosen === undefined) return choose(weekStarts.length - 1);
		choose(chosen + move);
	}
</script>

<section class="panel relative min-w-0 px-4! py-3!" aria-labelledby={headingId}>
	<div class="flex flex-wrap items-baseline justify-between gap-x-4">
		<h2 id={headingId} class="text-2xl">{title}</h2>
		{#if hasSeveral && values.length > 0}
			<ul class="flex gap-4 text-sm">
				{#each series as { name, color } (name)}
					<li class="flex items-center gap-1.5">
						<span class="h-0.5 w-4" style:background-color={color}></span>{name}
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	{#if values.length === 0}
		<p class="py-6 text-muted">{emptyText}</p>
	{:else}
		<div class="relative" bind:clientWidth={width}>
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
			<svg
				{width}
				{height}
				viewBox="0 0 {width} {height}"
				role="img"
				aria-label="{title} per week"
				tabindex="0"
				class="block touch-pan-y"
				onpointermove={point}
				onpointerdown={point}
				onpointerleave={() => (chosen = undefined)}
				onblur={() => (chosen = undefined)}
				onkeydown={step}
			>
				{#each ticks as tick (tick)}
					<line x1={margin.left} x2={right} y1={yOf(tick)} y2={yOf(tick)} class="stroke-white/10" />
					<text x={margin.left - 8} y={yOf(tick) + 4} text-anchor="end" class="axis">
						{format(tick)}
					</text>
				{/each}
				{#each axisWeeks as index (index)}
					<text x={xOf(index)} y={height - 6} text-anchor={anchorOf(index)} class="axis">
						{weekName(weekStarts[index])}
					</text>
				{/each}
				{#if chosen !== undefined}
					<line
						x1={xOf(chosen)}
						x2={xOf(chosen)}
						y1={margin.top}
						y2={height - margin.bottom}
						class="stroke-white/40"
					/>
				{/if}
				{#each lines as line (line.name)}
					<path
						d={linePath(line.points)}
						fill="none"
						stroke={line.color}
						stroke-width="2"
						stroke-linejoin="round"
						stroke-linecap="round"
					/>
					{#each line.points as dot, index (index)}
						{#if dot}
							<circle cx={dot.x} cy={dot.y} r="4" fill={line.color} class="stroke-surface" />
						{/if}
					{/each}
				{/each}
				{#each endLabels as label (label.name)}
					<text x={label.x} y={label.y + 4} class="axis">{label.name}</text>
				{/each}
			</svg>
			{#if chosen !== undefined}
				<div
					class="pointer-events-none absolute top-0 z-10 rounded-md border border-line bg-night/95 px-3 py-1.5 text-sm whitespace-nowrap tabular-nums"
					style:left="{xOf(chosen)}px"
					style:translate={boxShift(xOf(chosen))}
					aria-live="polite"
				>
					<p class="text-muted">Week of {weekName(weekStarts[chosen])}</p>
					{#each series as line (line.name)}
						<p class="flex items-center gap-1.5">
							{#if hasSeveral}
								<span class="h-0.5 w-3" style:background-color={line.color}></span>{line.name}
							{/if}
							<strong>{valueText(line.values[chosen])}</strong>
						</p>
					{/each}
				</div>
			{/if}
		</div>
		<table class="sr-only">
			<caption>{title} per week</caption>
			<thead>
				<tr>
					<th>Week of</th>
					{#each series as { name } (name)}<th>{name}</th>{/each}
				</tr>
			</thead>
			<tbody>
				{#each weekStarts as weekStart, index (weekStart)}
					<tr>
						<th>{weekName(weekStart)}</th>
						{#each series as line (line.name)}<td>{valueText(line.values[index])}</td>{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
</section>

<style>
	.axis {
		fill: var(--color-muted);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
</style>
