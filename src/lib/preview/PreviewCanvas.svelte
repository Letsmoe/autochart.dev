<!-- @component The 3D view of a difficulty at one moment of its song. It fills its parent. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { LevelObject } from '#lib/level/index.ts';
	import type { Frame, Recording } from '#lib/shared/rankings/recording.ts';
	import type { ScreenBox } from './chosenBox';
	import type { PreviewContent } from './content';
	import type { ElementTool } from './elementGizmo';
	import type { CellBox, GridCell } from './gridProjection';
	import type { LightName } from './lights/highlightedLights';
	import type { CameraMode, PreviewScene, Quality } from './scene';

	interface Props {
		content: PreviewContent;
		/** The song's file, which moves parts of some stages. They stand still without it. */
		song?: Uint8Array;
		seconds: number;
		playing: boolean;
		cameraMode: CameraMode;
		quality: Quality;
		/** A play of the content, shown instead of made-up movement. */
		recording?: Recording;
		/** The movement of another play, shown beside the recording with white sabers. */
		ghost?: Frame[];
		/** Leaves out sabers and cuts, which would hide the grid being worked on. */
		editing?: boolean;
		/** Lights up the room, however dark the level is at the moment. */
		workLight?: boolean;
		/** Lets the visitor choose and move light elements. */
		elementTool?: ElementTool;
		/** Where the player looks, in degrees clockwise. Without it they turn to what comes next. */
		laneRotation?: number;
		/** Lets one light of the stage shine alone. */
		highlighted?: LightName;
		/** Objects of the level that stand out in white. */
		chosen?: ReadonlySet<LevelObject>;
		/** Instead of those of the 4×3 grid. */
		gridCells?: GridCell[];
		/** What the view has to take in, if that is more than the 4×3 grid. */
		gridFrame?: GridCell[];
		/** Told where the grid's cells are in the player's view. */
		oncells?: (cells: CellBox[]) => void;
		/** Told where the chosen elements are on the canvas whenever that changes; undefined for out of view. */
		onchosenbox?: (box: ScreenBox | undefined) => void;
	}

	let {
		content,
		song,
		seconds,
		playing,
		cameraMode,
		quality,
		recording,
		ghost,
		editing = false,
		workLight = false,
		elementTool,
		laneRotation,
		highlighted,
		chosen = new Set(),
		gridCells,
		gridFrame,
		oncells,
		onchosenbox
	}: Props = $props();

	let canvas: HTMLCanvasElement;
	let scene = $state.raw<PreviewScene>();
	let failed = $state(false);

	/** Moves the free camera to the chosen elements. */
	export function showChosen(): void {
		scene?.showChosen();
	}

	/** Several clicks at one place choose what is inside of groups. */
	function resetUnlessChoosing(): void {
		if (elementTool === undefined) {
			scene?.resetView();
		}
	}

	async function createScene(): Promise<PreviewScene> {
		const { PreviewScene } = await import('./scene');
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		return new PreviewScene(canvas, calm);
	}

	function reportCells(target: PreviewScene | undefined): void {
		if (target !== undefined) {
			target.frameGrid(gridFrame);
			oncells?.(target.gridCells(gridCells));
		}
	}

	$effect(() => reportCells(scene));

	onMount(() => {
		let removed = false;
		let created: PreviewScene | undefined;
		const observer = new ResizeObserver(([entry]) => {
			created?.resize(entry.contentRect.width, entry.contentRect.height);
			reportCells(created);
		});

		createScene().then(
			(next) => {
				if (removed) {
					next.dispose();
					return;
				}
				created = next;
				next.resize(canvas.clientWidth, canvas.clientHeight);
				observer.observe(canvas);
				scene = next;
			},
			(failure: unknown) => {
				console.error(failure);
				failed = true;
			}
		);

		return () => {
			removed = true;
			observer.disconnect();
			created?.dispose();
		};
	});

	$effect(() => {
		if (scene === undefined) {
			return;
		}
		const report = onchosenbox;
		scene.onchosenbox = (box) => untrack(() => report?.(box));
		scene.playing = playing;
		scene.editing = editing;
		scene.highlighted = highlighted;
		scene.chosen = chosen;
		scene.laneRotation = laneRotation;
		scene.setWorkLight(workLight);
		scene.setQuality(quality);
		scene.setCameraMode(cameraMode);
		scene.setRecording(recording, ghost);
		scene.setContent(content);
		scene.setSong(song);
		scene.setElementTool(elementTool);
		scene.render(seconds);
	});
</script>

<div class="relative h-full min-h-0 w-full min-w-0 bg-night">
	<canvas
		bind:this={canvas}
		class="absolute inset-0 h-full w-full touch-none"
		aria-label="3D preview of the level"
		ondblclick={resetUnlessChoosing}
	></canvas>
	{#if failed}
		<p class="absolute inset-0 grid place-items-center p-4 text-center text-muted">
			This browser cannot show the 3D preview. It needs WebGL 2.
		</p>
	{/if}
</div>
