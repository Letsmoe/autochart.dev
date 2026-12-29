<!-- @component The moment for badges earned since the last visit: they pop up in a corner until dismissed. -->
<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/index.ts';
	import { badges, type BadgeId } from '#lib/shared/badges.ts';
	import BadgeArt from './BadgeArt.svelte';

	let { userId }: { userId: string } = $props();

	/** Awarding runs in the background, so asking on every page would be for nothing. */
	const pauseMilliseconds = 60_000;
	let askedAt = 0;
	let news = $state.raw<BadgeId[]>([]);

	async function ask(): Promise<void> {
		if (Date.now() - askedAt < pauseMilliseconds) {
			return;
		}
		askedAt = Date.now();
		try {
			const response = await fetch('/api/badges');
			if (response.ok) {
				news = ((await response.json()) as { news: BadgeId[] }).news;
			}
		} catch {
			// It is told at a later visit
		}
	}

	function dismiss(): void {
		news = [];
		void fetch('/api/badges', { method: 'POST' }).catch(() => {});
	}

	afterNavigate(() => void ask());
</script>

{#if news.length > 0}
	<div class="moment panel reading" role="status" aria-label="New badges">
		<p class="menu-text text-2xl">
			{news.length === 1 ? 'New badge' : 'New badges'}
		</p>
		<ul class="flex flex-wrap justify-center gap-4 max-sm:gap-1">
			{#each news as badge, index (badge)}
				<li class="flex w-24 flex-col items-center gap-1 text-center max-sm:w-auto">
					<span class="pop" style:animation-delay="{index * 0.15}s">
						<BadgeArt {badge} class="size-16 max-sm:size-9" />
					</span>
					<span class="menu-text text-lg leading-none max-sm:sr-only">{badges[badge].name}</span>
					<span class="text-xs text-muted max-sm:sr-only">{badges[badge].description}</span>
				</li>
			{/each}
		</ul>
		<div class="flex justify-center gap-2 max-sm:ml-auto max-sm:gap-0">
			<Button size="small" href={resolve(`users/${userId}`)} onclick={dismiss}>Your profile</Button>
			<Button size="small" variant="ghost" aria-label="Close" onclick={dismiss}>
				<span class="max-sm:hidden">Close</span>
				<XIcon weight="bold" class="size-4 sm:hidden" aria-hidden="true" />
			</Button>
		</div>
	</div>
{/if}

<style>
	.moment {
		position: fixed;
		right: 1rem;
		bottom: 3.5rem;
		z-index: 40;
		display: flex;
		max-width: min(28rem, calc(100vw - 2rem));
		max-height: calc(100vh - 5rem);
		flex-direction: column;
		gap: 0.75rem;
		overflow-y: auto;
		text-align: center;
		animation: rise 0.5s var(--spring) backwards;
	}

	/* On phones a small card at the edge: the badges, their title and what to do, in one row */
	@media (width < 40rem) {
		.moment {
			right: 0.5rem;
			bottom: 4rem;
			max-width: calc(100vw - 1rem);
			flex-flow: row wrap;
			align-items: center;
			gap: 0.5rem;
			padding: 0.5rem 0.6rem;
		}

		.moment > p {
			font-size: 1.15rem;
		}
	}

	.pop {
		display: block;
		animation: pop 0.6s var(--spring) backwards;
	}

	@keyframes rise {
		from {
			opacity: 0;
			translate: 0 2rem;
		}
	}

	@keyframes pop {
		from {
			opacity: 0;
			scale: 0.2;
			rotate: -30deg;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.moment,
		.pop {
			animation: none;
		}
	}
</style>
