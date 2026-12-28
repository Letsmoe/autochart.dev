<!-- @component Links to the pages of a list by their numbers. Nothing for a list of one page. -->
<script lang="ts">
	import { shownPages } from './pageNumbers';

	interface Props {
		/** From 1. */
		page: number;
		pageCount: number;
		address: (page: number) => string;
	}

	let { page, pageCount, address }: Props = $props();
</script>

{#if pageCount > 1}
	<nav aria-label="Pages" class="shrink-0">
		<ul class="menu-text flex justify-center gap-1 text-xl tabular-nums sm:gap-1.5">
			{#each shownPages(page, pageCount) as shown, index (index)}
				<li>
					{#if shown === undefined}
						<span class="grid h-10 min-w-9 place-items-center text-muted" aria-hidden="true">
							…
						</span>
					{:else}
						<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller knows the route -->
						<a
							href={address(shown)}
							aria-label={`Page ${shown}`}
							aria-current={shown === page ? 'page' : undefined}
							class={[
								'glow press grid h-10 min-w-9 place-items-center rounded-md border px-2 pt-0.5 no-underline',
								shown === page
									? 'lit border-transparent'
									: 'border-white/12 bg-raised/60 text-ink backdrop-blur-md hover:border-hand-right'
							]}
						>
							{shown}
						</a>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					{/if}
				</li>
			{/each}
		</ul>
	</nav>
{/if}
