<!--
	@component Cuts a square out of a picture: drag or use the arrow keys to move it, and the slider to zoom.
-->
<script lang="ts">
	import { Button } from '#lib/components/ui/index.ts';
	import { limitedCrop, mostZoom, squareOf, wholeCrop, type Crop } from '#lib/shared/cropSquare.ts';
	import { nightColor } from '#lib/shared/profileColors.ts';

	interface Props {
		picture: ImageBitmap;
		busy: boolean;
		/** Given the chosen square as a JPEG. */
		onsave: (square: Blob) => void;
	}

	let { picture, busy, onsave }: Props = $props();

	const viewPixels = 320;
	const savedPixels = 512;
	const keyStep = 12;
	const keySteps: Record<string, [number, number]> = {
		ArrowLeft: [-keyStep, 0],
		ArrowRight: [keyStep, 0],
		ArrowUp: [0, -keyStep],
		ArrowDown: [0, keyStep]
	};

	// Writable: starts anew for another picture
	let crop = $derived<Crop>(wholeCrop(picture));
	let pointer: { x: number; y: number } | undefined;

	function draw(canvas: HTMLCanvasElement, pixels: number): void {
		const context = canvas.getContext('2d');
		if (!context) return;
		const { left, top, length } = squareOf(picture, crop);
		// A JPEG has no transparency
		context.fillStyle = nightColor;
		context.fillRect(0, 0, pixels, pixels);
		context.drawImage(picture, left, top, length, length, 0, 0, pixels, pixels);
	}

	/** By pixels of the view. */
	function move(across: number, down: number): void {
		const scale = squareOf(picture, crop).length / viewPixels;
		const middleX = crop.middleX + across * scale;
		const middleY = crop.middleY + down * scale;
		crop = limitedCrop(picture, { zoom: crop.zoom, middleX, middleY });
	}

	function press(event: PointerEvent & { currentTarget: HTMLElement }): void {
		event.currentTarget.setPointerCapture(event.pointerId);
		pointer = { x: event.clientX, y: event.clientY };
	}

	function drag(event: PointerEvent): void {
		if (!pointer) return;
		// The picture follows the pointer, so the square goes the other way
		move(pointer.x - event.clientX, pointer.y - event.clientY);
		pointer = { x: event.clientX, y: event.clientY };
	}

	function release(): void {
		pointer = undefined;
	}

	function moveWithKey(event: KeyboardEvent): void {
		const step = keySteps[event.key];
		if (!step) return;
		event.preventDefault();
		move(...step);
	}

	function save(): void {
		const canvas = document.createElement('canvas');
		canvas.width = savedPixels;
		canvas.height = savedPixels;
		draw(canvas, savedPixels);
		canvas.toBlob((square) => square && onsave(square), 'image/jpeg', 0.92);
	}
</script>

<div class="flex flex-col items-center gap-3">
	<div
		class="cursor-move touch-none overflow-hidden rounded-[22%]"
		role="slider"
		tabindex="0"
		aria-label="Position of the picture"
		aria-valuenow={Math.round(crop.middleX)}
		aria-valuetext="Move with the arrow keys"
		onpointerdown={press}
		onpointermove={drag}
		onpointerup={release}
		onpointercancel={release}
		onkeydown={moveWithKey}
	>
		<canvas
			class="block max-w-full"
			width={viewPixels}
			height={viewPixels}
			{@attach (canvas: HTMLCanvasElement) => draw(canvas, viewPixels)}
		></canvas>
	</div>
	<label class="flex w-full items-center gap-3 text-sm font-semibold">
		Zoom
		<input
			type="range"
			class="flex-1"
			min="1"
			max={mostZoom}
			step="0.01"
			bind:value={() => crop.zoom, (zoom) => (crop = limitedCrop(picture, { ...crop, zoom }))}
		/>
	</label>
	<Button disabled={busy} onclick={save}>Save picture</Button>
</div>
