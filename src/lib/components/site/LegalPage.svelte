<!-- @component A legal page: its contents beside the text. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { LegalSection } from './legalSection.ts';
	import PageTitle from './PageTitle.svelte';

	interface Props {
		title: string;
		/** The page in a few plain words. */
		summary: string;
		sections: LegalSection[];
	}

	let { title, summary, sections }: Props = $props();

	const pages = [
		{ id: 'terms', address: resolve('legal/terms'), name: 'Terms of use' },
		{ id: 'privacy', address: resolve('legal/privacy'), name: 'Privacy' },
		{ id: 'copyright', address: resolve('legal/copyright'), name: 'Copyright' },
		{ id: 'imprint', address: resolve('legal/imprint'), name: 'Impressum' }
	];
	let current = $derived(pages.find((entry) => page.url.pathname.endsWith(`/${entry.id}`)));
</script>

<PageTitle {title} />
<div class="fills grid items-start gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
	<aside class="lean-left panel scroll-box reading flex flex-col gap-5">
		<nav aria-label="Legal pages">
			<ul class="flex flex-wrap gap-1 lg:flex-col">
				{#each pages as entry (entry.id)}
					<li>
						<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved above -->
						<a
							href={entry.address}
							class="menu-text block rounded-md px-3 pt-2 pb-1.5 text-2xl hover:bg-raised aria-[current=page]:bg-hand-right-strong"
							aria-current={entry === current && 'page'}
						>
							{entry.name}
						</a>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					</li>
				{/each}
			</ul>
		</nav>
		<nav aria-label="On this page" class="hidden border-t border-line pt-4 text-sm lg:block">
			<ol class="flex flex-col gap-2">
				{#each sections as section (section.id)}
					<li><a href="#{section.id}" class="text-muted hover:text-ink">{section.title}</a></li>
				{/each}
			</ol>
		</nav>
	</aside>
	<article class="panel scroll-box reading px-5 py-6 sm:px-10 sm:py-9">
		<div class="legal max-w-[68ch]">
			<p class="mb-7 text-xl leading-relaxed">{summary}</p>
			{#each sections as section (section.id)}
				<section id={section.id}>
					<h2>{section.title}</h2>
					{@render section.body()}
				</section>
			{/each}
		</div>
	</article>
</div>

<style>
	.legal {
		font-size: 1.0625rem;
		line-height: 1.7;
	}

	.legal section {
		scroll-margin-top: 1rem;
		border-top: 1px solid var(--color-line);
		padding-block: 1.6rem;
	}

	.legal section:last-child {
		padding-bottom: 0;
	}

	.legal h2 {
		margin-bottom: 0.75rem;
		font-size: 1.9rem;
	}

	.legal section :global(:is(p, ul, ol) + :is(p, ul, ol)) {
		margin-top: 0.9rem;
	}

	.legal section :global(:is(ul, ol)) {
		display: grid;
		gap: 0.55rem;
		padding-left: 1.3rem;
	}

	.legal section :global(ul) {
		list-style: disc;
	}

	.legal section :global(ol) {
		list-style: decimal;
	}

	.legal section :global(li::marker) {
		color: var(--neon-cyan);
	}
</style>
