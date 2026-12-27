<!--
	@component A level's square cover, drawn by the site if the level has none. Decorative: it has no
	alternative text.
-->
<script lang="ts">
	import type { LevelCard } from '#lib/shared/catalogue.ts';
	import { drawCover } from './coverDrawing';

	interface Props {
		level: Pick<LevelCard, 'id' | 'coverAddress'>;
		class?: string;
	}

	let { level, class: extraClass }: Props = $props();

	const uniqueId = $props.id();
	const colors = { pink: '#ff2d8e', cyan: '#1fd0ff' };

	let missingAddress = $state('');
	let drawing = $derived(drawCover(level.id));
	let showsPicture = $derived(level.coverAddress !== '' && missingAddress !== level.coverAddress);

	/** Not `onerror`: the server would write it into the page, where the content security policy forbids it. */
	function noticeMissing(picture: HTMLImageElement) {
		const notice = () => (missingAddress = level.coverAddress);
		// It may have failed before the page's script ran
		if (picture.complete && picture.naturalWidth === 0) notice();
		picture.addEventListener('error', notice);
		return () => picture.removeEventListener('error', notice);
	}
</script>

{#if showsPicture}
	<img
		src={level.coverAddress}
		alt=""
		loading="lazy"
		class={['aspect-square bg-raised object-cover', extraClass]}
		{@attach noticeMissing}
	/>
{:else}
	<svg
		viewBox="0 0 100 100"
		preserveAspectRatio="xMidYMid slice"
		class={['aspect-square', extraClass]}
		aria-hidden="true"
	>
		<defs>
			<linearGradient id="{uniqueId}-room" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color="#4a1040" />
				<stop offset="0.5" stop-color="#0a1230" />
				<stop offset="1" stop-color="#063a5c" />
			</linearGradient>
			<linearGradient id="{uniqueId}-bars" gradientUnits="userSpaceOnUse" x1="0" x2="100">
				<stop offset="0" stop-color={colors.pink} />
				<stop offset="1" stop-color={colors.cyan} />
			</linearGradient>
		</defs>
		<rect width="100" height="100" fill="url(#{uniqueId}-room)" />
		<g fill="url(#{uniqueId}-bars)" opacity="0.4">
			{#each drawing.bars as height, index (index)}
				<rect x={index * 8.4 + 1} y={100 - height * 45} width="5.6" height={height * 45} rx="1" />
			{/each}
		</g>
		{#each drawing.notes as { x, y, angle, color } (`${x}/${y}`)}
			<g transform="translate({22 + x * 28} {22 + y * 28}) rotate({angle})">
				<rect x="-11" y="-11" width="22" height="22" rx="4.5" fill={colors[color]} />
				<path d="M-6.500 -6H6.500L0 1.500Z" fill="white" />
			</g>
		{/each}
		<rect
			x="-30"
			y="49.4"
			width="160"
			height="1.2"
			fill="white"
			opacity="0.85"
			transform="rotate({drawing.cutAngle} 50 50)"
		/>
	</svg>
{/if}
