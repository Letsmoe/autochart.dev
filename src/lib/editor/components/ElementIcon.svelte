<!-- @component A small picture of a kind of light element, drawn from its shape in the logo's colours. -->
<script lang="ts">
	import type { BuiltInKind, Triple } from '#lib/elements/model.ts';
	import { boundsOf } from '#lib/elements/playLane.ts';
	import { shapeOf } from '#lib/elements/shapes.ts';

	let { kind }: { kind: BuiltInKind } = $props();

	const size = 96;
	/** Red, green and blue of each channel. */
	const tints = [
		[255, 45, 142],
		[31, 208, 255],
		[235, 240, 255]
	];
	/** The shapes are seen a little from the side and from above. */
	const [aside, above] = [0.45, 0.28];
	/** Pieces that are used thinner or smaller than they are made, which tells them apart. */
	const thicknesses: Partial<Record<BuiltInKind, Triple>> = {
		dot: [0.25, 0.25, 0.25],
		line: [0.07, 1, 0.07],
		bar: [0.2, 1, 0.2]
	};

	let canvas: HTMLCanvasElement;

	function tintOf(paint: number[]): string {
		const parts = [0, 1, 2].map((part) =>
			Math.round(tints.reduce((sum, tint, channel) => sum + tint[part] * paint[channel], 0))
		);
		return `rgb(${parts.join(' ')} / 0.55)`;
	}

	function draw(context: CanvasRenderingContext2D): void {
		const { positions, paints, indices } = shapeOf(kind).glow;
		const { low, high } = boundsOf(kind);
		const thickness = thicknesses[kind] || [1, 1, 1];
		const [width, height, depth] = high.map((value, axis) => value - low[axis]);
		const widest = Math.max(width + depth * aside, height + depth * above);
		const scale = size / (widest * 1.12);
		const middle = high.map((value, axis) => (value + low[axis]) / 2);
		const placeOf = (corner: number) => {
			const [x, y, z] = thickness.map(
				(share, axis) => (positions[corner * 3 + axis] - middle[axis]) * share
			);
			return [size / 2 + (x + z * aside) * scale, size / 2 - (y - z * above) * scale] as const;
		};
		context.clearRect(0, 0, size, size);
		context.globalCompositeOperation = 'lighter';
		context.lineWidth = 0.6;
		for (let index = 0; index < indices.length; index += 3) {
			const [first, second, third] = indices.slice(index, index + 3);
			const tint = tintOf(paints.slice(first * 3, first * 3 + 3));
			context.fillStyle = tint;
			context.strokeStyle = tint;
			context.beginPath();
			context.moveTo(...placeOf(first));
			context.lineTo(...placeOf(second));
			context.lineTo(...placeOf(third));
			context.fill();
			context.stroke();
		}
	}

	$effect(() => draw(canvas.getContext('2d') as CanvasRenderingContext2D));
</script>

<canvas
	bind:this={canvas}
	width={size}
	height={size}
	class="aspect-square w-full"
	aria-hidden="true"
></canvas>
