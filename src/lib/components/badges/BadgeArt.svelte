<!--
	@component A badge's drawing. Each has an outline and a colour of its own, so that they can be told apart
	while small; one that is not earned yet is grey.
-->
<script lang="ts">
	import type { BadgeId } from '#lib/shared/badges.ts';

	interface Props {
		badge: BadgeId;
		isEarned?: boolean;
		class?: string;
	}

	let { badge, isEarned = true, class: extraClass }: Props = $props();

	const gradientId = $props.id();

	/** Light and dark end of each, and the outline around the middle of a 64 × 64 box. */
	const looks: Record<BadgeId, { light: string; dark: string; outline: string }> = {
		// A note cube
		firstLevel: {
			light: '#58d4ff',
			dark: '#0a6fd0',
			outline: 'M14 6H50Q58 6 58 14V50Q58 58 50 58H14Q6 58 6 50V14Q6 6 14 6Z'
		},
		// A circle
		byHand: {
			light: '#ff7ab8',
			dark: '#c2185b',
			outline: 'M32 4A28 28 0 1 1 31.9 4Z'
		},
		// A rosette
		tenByHand: {
			light: '#ffe08a',
			dark: '#d9820b',
			outline:
				'M32 2L39.6 13.6L53.2 10.8L50.4 24.4L62 32L50.4 39.6L53.2 53.2L39.6 50.4L32 62L24.4 50.4L10.8 53.2L13.6 39.6L2 32L13.6 24.4L10.8 10.8L24.4 13.6Z'
		},
		// A heart
		wellLiked: {
			light: '#ff8a8a',
			dark: '#d61f3f',
			outline:
				'M32 59C14 47 4 36 4 23C4 13 11 7 19 7C25 7 30 11 32 16C34 11 39 7 45 7C53 7 60 13 60 23C60 36 50 47 32 59Z'
		},
		// A hexagon
		crowd: {
			light: '#7ff0b0',
			dark: '#128a55',
			outline: 'M18 6H46L61 32L46 58H18L3 32Z'
		},
		// A diamond
		fullCombo: {
			light: '#c9a3ff',
			dark: '#6b2bd6',
			outline: 'M32 2L62 32L32 62L2 32Z'
		},
		// A shield
		sharp: {
			light: '#ffffff',
			dark: '#5d7a9e',
			outline: 'M8 7H56V32C56 47 45 56 32 62C19 56 8 47 8 32Z'
		}
	};

	let look = $derived(looks[badge]);
</script>

<svg
	viewBox="0 0 64 64"
	class={['shrink-0', !isEarned && 'locked', extraClass]}
	style:--glow={look.light}
	aria-hidden="true"
>
	<linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
		<stop offset="0" stop-color={look.light} />
		<stop offset="1" stop-color={look.dark} />
	</linearGradient>
	<path d={look.outline} fill="url(#{gradientId})" />
	<path
		d={look.outline}
		fill="none"
		stroke="white"
		stroke-opacity="0.55"
		stroke-width="2"
		transform="translate(32 32) scale(0.84) translate(-32 -32)"
	/>
	{#if badge === 'firstLevel'}
		<path d="M18 19H46L32 31Z" fill="white" />
		<circle cx="32" cy="43" r="5" fill="white" />
	{:else if badge === 'byHand'}
		<path d="M19 45L21 36L39 18L46 25L28 43Z" fill="white" />
		<path d="M36 21L43 28" stroke="#c2185b" stroke-width="3" />
	{:else if badge === 'tenByHand'}
		<path
			d="M19 26L25 22V43M38 22Q46 22 46 32.5Q46 43 38 43Q31 43 31 32.5Q31 22 38 22Z"
			fill="none"
			stroke="#5a2f00"
			stroke-width="5"
			stroke-linejoin="round"
		/>
	{:else if badge === 'wellLiked'}
		<path d="M32 17L36 26L46 27L38.5 33.5L41 43L32 38L23 43L25.5 33.5L18 27L28 26Z" fill="white" />
	{:else if badge === 'crowd'}
		<g fill="white">
			<circle cx="32" cy="22" r="7" />
			<path d="M20 45Q20 31 32 31Q44 31 44 45Z" />
			<circle cx="17" cy="29" r="4.5" />
			<circle cx="47" cy="29" r="4.5" />
			<path
				d="M9 43Q10 35 17 35Q19 35 20 36Q17 39 17 43ZM55 43Q54 35 47 35Q45 35 44 36Q47 39 47 43Z"
			/>
		</g>
	{:else if badge === 'fullCombo'}
		<path d="M36 12L19 36H29L27 52L45 27H34Z" fill="white" />
	{:else}
		<g fill="none" stroke="#10233f" stroke-width="4">
			<circle cx="32" cy="30" r="13" />
			<path d="M32 12V22M32 38V48M14 30H24M40 30H50" />
		</g>
		<circle cx="32" cy="30" r="3.5" fill="#d61f55" />
	{/if}
</svg>

<style>
	svg {
		filter: drop-shadow(0 0 6px color-mix(in srgb, var(--glow) 55%, transparent));
	}

	.locked {
		filter: grayscale(1) brightness(0.55);
		opacity: 0.5;
	}
</style>
