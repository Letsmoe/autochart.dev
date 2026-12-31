<!--
	@component The menu's room behind the page. Pages work without it, so it loads late and may fail.

	Touch screens get still pictures of it from `tools/menu-pictures`: phones are too slow to draw it behind a page
	that scrolls, and have no pointer that the view could follow.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import logoUrl from '#lib/assets/logo.svg';
	import { onCut, type Cut } from '#lib/slicing/cutSignal.ts';
	import { hasGraphicsCard } from './graphicsCard';
	import type { MenuScene } from './menuScene';
	import { isRoomResting } from './roomRest.svelte';

	interface Props {
		turn?: number;
		sign?: boolean;
	}

	let { turn = 0, sign = false }: Props = $props();

	const touchScreen = '(pointer: coarse)';

	let canvas: HTMLCanvasElement;
	let stillSign: HTMLElement;
	let scene = $state.raw<MenuScene>();
	let isWindowActive = $state(true);

	/** The panels lean along with the view, see `.lean-left` and its siblings. */
	function lean(x: number, y: number): void {
		for (const { style } of document.querySelectorAll<HTMLElement>('.lean-left, .lean-right')) {
			style.setProperty('--look-x', x.toFixed(3));
			style.setProperty('--look-y', y.toFixed(3));
		}
	}

	async function createScene(): Promise<MenuScene> {
		const { MenuScene } = await import('./menuScene');
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		return new MenuScene(canvas, calm, lean);
	}

	function follow(event: PointerEvent): void {
		if (event.pointerType !== 'mouse') return;
		const x = (event.clientX / window.innerWidth) * 2 - 1;
		const y = (event.clientY / window.innerHeight) * 2 - 1;
		scene?.setPointer(x, y);
	}

	/** Of the page as a whole, see `PageFrame.svelte`; a single panel that scrolls leaves the room as it is. */
	function followScroll(): void {
		const content = document.getElementById('content');
		if (content === null) return;
		scene?.setScroll(content.scrollTop / window.innerHeight);
		stillSign.style.translate = `0 ${-content.scrollTop}px`;
	}

	async function hangLogo(target: MenuScene, wasRemoved: () => boolean): Promise<void> {
		const logo = new Image();
		logo.src = logoUrl;
		await logo.decode();
		if (!wasRemoved()) target.setLogo(logo);
	}

	onMount(() => {
		followScroll();
		if (window.matchMedia(touchScreen).matches || !hasGraphicsCard()) return;
		let removed = false;
		const observer = new ResizeObserver(() => scene?.resize());
		createScene()
			.then(async (created) => {
				if (removed) {
					created.dispose();
					return;
				}
				scene = created;
				created.resize();
				followScroll();
				observer.observe(canvas);
				await hangLogo(created, () => removed);
			})
			.catch((failure: unknown) => console.warn('The menu goes without its room', failure));
		return () => {
			removed = true;
			observer.disconnect();
			scene?.dispose();
		};
	});

	function throwSparks({ from, to }: Cut): void {
		const x = (from.x + to.x) / window.innerWidth - 1;
		const y = (from.y + to.y) / window.innerHeight - 1;
		scene?.spark(x, y);
	}

	onMount(() => onCut(throwSparks));
	onMount(() => {
		isWindowActive = document.hasFocus();
	});

	$effect(() => scene?.setView({ turn, sign }));
	$effect(() => scene?.setResting(!isWindowActive || isRoomResting()));
</script>

<svelte:window
	onpointermove={follow}
	onscrollcapture={followScroll}
	onfocus={() => (isWindowActive = true)}
	onblur={() => (isWindowActive = false)}
/>

<div class="still room-picture" aria-hidden="true"></div>
<div
	bind:this={stillSign}
	class={['still sign-picture transition-opacity duration-700', !sign && 'opacity-0']}
	aria-hidden="true"
></div>
<canvas
	bind:this={canvas}
	class={[
		'pointer-events-none fixed inset-0 -z-10 h-full w-full transition-opacity duration-700 pointer-coarse:hidden',
		!scene && 'opacity-0'
	]}
	aria-hidden="true"
></canvas>

<style>
	.still {
		display: none;
		position: fixed;
		inset: 0;
		z-index: -10;
		pointer-events: none;
		background-position: center;
		background-size: cover;
	}

	/* Only here, so that other screens do not load the pictures */
	@media (pointer: coarse) {
		.still {
			display: block;
		}

		.room-picture {
			background-image: url('../assets/menu/roomPortrait.webp');
		}

		.sign-picture {
			background-image: url('../assets/menu/signPortrait.webp');
		}
	}

	@media (pointer: coarse) and (orientation: landscape) {
		.room-picture {
			background-image: url('../assets/menu/roomLandscape.webp');
		}

		.sign-picture {
			background-image: url('../assets/menu/signLandscape.webp');
		}
	}

	/* The sign would hang behind the header's links */
	@media (height < 30rem) {
		.sign-picture {
			display: none;
		}
	}
</style>
