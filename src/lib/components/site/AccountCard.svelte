<!-- @component A pane of glass in the middle of the page, for joining, signing in and lost passwords. -->
<script lang="ts" module>
	/** The way shown before, so that the marker can slide over from it. Only set in the browser. */
	let shownBefore: string | undefined;
</script>

<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { page } from '$app/state';
	import { withNext } from './nextAddress';

	interface Props {
		title: string;
		intro?: string;
		/** Which of the two ways in is shown; without it there is no switch between them. */
		way?: 'sign-in' | 'sign-up';
		children: Snippet;
	}

	let { title, intro, way, children }: Props = $props();

	const ways = [
		{ id: 'sign-in', label: 'Sign in' },
		{ id: 'sign-up', label: 'Join' }
	] as const;

	const cameFrom = shownBefore;

	onMount(() => {
		shownBefore = way;
	});
</script>

<svelte:head>
	<title>{title} · AutoChart</title>
</svelte:head>

<div class="m-auto w-full max-w-lg py-6">
	<div class="card panel overflow-hidden p-0!">
		{#if way}
			<nav aria-label="Account" class="switch">
				<span
					class={[
						'marker note',
						way === 'sign-in' ? 'note-red' : 'note-blue on-second',
						cameFrom && cameFrom !== way && 'slides'
					]}
					aria-hidden="true"
				></span>
				{#each ways as { id, label } (id)}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- one of `ways` -->
					<a
						href={withNext(`/${id}`, page.url.searchParams)}
						aria-current={id === way ? 'page' : undefined}
						class={[
							'menu-text glow press rounded-lg pt-3 pb-2 text-center text-2xl text-muted no-underline hover:text-ink aria-[current=page]:text-white',
							id === 'sign-in' && 'glow-pink'
						]}
					>
						{label}
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				{/each}
			</nav>
		{/if}
		<div class="px-6 pt-6 pb-7 sm:px-9">
			<h1 class="text-4xl">{title}</h1>
			{#if intro}
				<p class="mt-1 text-muted">{intro}</p>
			{/if}
			<div class="mt-6">
				{@render children()}
			</div>
		</div>
	</div>
</div>

<style>
	.card {
		position: relative;
		border-radius: 1.1rem;
		box-shadow:
			inset 0 0 0 1px rgb(255 255 255 / 0.12),
			0 30px 80px -20px rgb(0 0 0 / 0.8),
			-40px 0 120px -50px #ff2d8e,
			40px 0 120px -50px #1fd0ff;
	}

	/* A sunken track with one raised block on the chosen side */
	.switch {
		position: relative;
		display: grid;
		grid-template-columns: 1fr 1fr;
		margin: 1.25rem 1.5rem 0;
		border-radius: 0.75rem;
		background-color: rgb(2 5 14 / 0.85);
		padding: 0.3rem;
		box-shadow:
			inset 0 3px 10px rgb(0 0 0 / 0.75),
			inset 0 -1px 0 rgb(255 255 255 / 0.12);
	}

	.marker {
		position: absolute;
		top: 0.3rem;
		bottom: 0.3rem;
		left: 0.3rem;
		width: calc(50% - 0.3rem);
	}

	.on-second {
		translate: 100% 0;
	}

	.slides {
		animation: slide-from-second 320ms cubic-bezier(0.3, 1.4, 0.5, 1);
	}

	.on-second.slides {
		animation-name: slide-from-first;
	}

	@keyframes slide-from-second {
		from {
			translate: 100% 0;
		}
	}

	@keyframes slide-from-first {
		from {
			translate: 0 0;
		}
	}

	/* The logo's colours along the upper edge */
	.card::before {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		height: 3px;
		background: linear-gradient(90deg, #ff2d8e, #1fd0ff);
	}
</style>
