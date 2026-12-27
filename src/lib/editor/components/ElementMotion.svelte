<!-- @component How an element or a group moves by itself through the whole song. -->
<script lang="ts">
	import { Select, Slider } from '#lib/components/ui/index.ts';
	import { stillMotion } from '#lib/elements/kinds.ts';
	import {
		isGroup,
		type AxisName,
		type Motion,
		type MotionType,
		type Thing
	} from '#lib/elements/model.ts';
	import type { ElementEditing } from '../elements.svelte';
	import { tellProblem } from '../tellProblem';

	interface Props {
		elements: ElementEditing;
		thing: Thing;
	}

	let { elements, thing }: Props = $props();

	const motionOptions = [
		{ value: 'still', label: 'Still' },
		{ value: 'spin', label: 'Spin' },
		{ value: 'sway', label: 'Sway' },
		{ value: 'float', label: 'Float' },
		{ value: 'rings', label: 'With the rings' },
		{ value: 'leftLasers', label: 'With the left lasers' },
		{ value: 'rightLasers', label: 'With the right lasers' }
	];
	const axisOptions = [
		{ value: 'x', label: 'Left to right' },
		{ value: 'y', label: 'Upright' },
		{ value: 'z', label: 'Along the lane' }
	];
	/** Degrees for swaying, metres for floating. */
	const farthest = { sway: 180, float: 5 };
	const usualAmounts: Partial<Record<MotionType, number>> = { sway: 20, float: 0.4 };

	let motion = $derived(thing.motion || stillMotion);
	let hasSpeed = $derived(['spin', 'sway', 'float'].includes(motion.type));
	let hasCopies = $derived(
		!isGroup(thing) && thing.arrangement !== undefined && thing.arrangement.type !== 'single'
	);

	function move(values: Partial<Motion>, joinKey = ''): void {
		tellProblem(elements.changeMain({ motion: { ...motion, ...values } }, joinKey));
	}

	function changeType(type: MotionType): void {
		move({ type, amount: usualAmounts[type] || motion.amount });
	}
</script>

<Select
	label="Motion"
	options={motionOptions}
	bind:value={() => motion.type, (type: string) => changeType(type as MotionType)}
/>
{#if motion.type !== 'still'}
	<Select
		label="Axis"
		options={axisOptions}
		bind:value={() => motion.axis, (axis: string) => move({ axis: axis as AxisName })}
	/>
{/if}
{#if hasSpeed}
	<Slider
		label="Speed"
		min={-1}
		max={1}
		step={0.0625}
		format={(speed: number) => `${speed} per beat`}
		bind:value={() => motion.speed, (speed) => move({ speed }, 'element-speed')}
	/>
{/if}
{#if motion.type === 'sway' || motion.type === 'float'}
	<Slider
		label="How far"
		min={0}
		max={farthest[motion.type]}
		step={farthest[motion.type] / 100}
		format={(amount: number) => amount.toFixed(1)}
		bind:value={() => motion.amount, (amount) => move({ amount }, 'element-amount')}
	/>
{/if}
{#if motion.type !== 'still' && hasCopies}
	<label class="flex items-center gap-2 text-sm">
		<input
			type="checkbox"
			checked={motion.each}
			onchange={(event) => move({ each: event.currentTarget.checked })}
		/>
		Each copy moves by itself
	</label>
{/if}
