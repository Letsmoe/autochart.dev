<!-- @component How the 3D view looks and sounds, folded away behind one button. -->
<script lang="ts">
	import SlidersHorizontalIcon from 'phosphor-svelte/lib/SlidersHorizontalIcon';
	import { Select, Toggle } from '#lib/components/ui/index.ts';
	import {
		cameraOptions,
		qualityOptions,
		storeQuality,
		storeWorkLight
	} from '#lib/preview/viewOptions.ts';

	interface Props {
		cutVolume: string;
		cameraMode: string;
		quality: string;
		workLight: boolean;
	}

	let {
		cutVolume = $bindable(),
		cameraMode = $bindable(),
		quality = $bindable(),
		workLight = $bindable()
	}: Props = $props();

	const cutVolumeOptions = [
		{ value: '0', label: 'Off' },
		{ value: '0.25', label: '25%' },
		{ value: '0.5', label: '50%' },
		{ value: '1', label: '100%' }
	];

	let menu: HTMLDetailsElement;
	let open = $state(false);

	function closeOutside(event: PointerEvent): void {
		if (!menu.contains(event.target as Node)) {
			open = false;
		}
	}
</script>

<svelte:window onpointerdown={closeOutside} />

<details
	bind:this={menu}
	bind:open
	class="absolute top-3 right-3 text-sm"
	onwheel={(event) => event.stopPropagation()}
>
	<summary
		class="glow press ml-auto flex h-8 w-fit cursor-pointer list-none items-center gap-2 rounded-md border border-white/15 bg-night/60 px-3 font-semibold backdrop-blur-md hover:border-white/40"
	>
		<SlidersHorizontalIcon weight="bold" class="size-4" aria-hidden="true" />
		View
	</summary>
	<div
		class="mt-2 flex w-60 flex-col gap-3 rounded-lg border border-white/15 bg-night/85 p-4 backdrop-blur-md"
	>
		<Select label="Camera" options={cameraOptions} bind:value={cameraMode} />
		<Select
			label="Quality"
			options={qualityOptions}
			bind:value={quality}
			onchange={() => storeQuality(quality)}
		/>
		<Select
			label="Cut sounds"
			options={cutVolumeOptions}
			bind:value={cutVolume}
			onchange={() => localStorage.setItem('cut-volume', cutVolume)}
		/>
		<Toggle
			label="Work light"
			title="Lights up the stage while the song is paused. It is not part of the level."
			bind:checked={workLight}
			onchange={() => storeWorkLight(workLight)}
		/>
	</div>
</details>
