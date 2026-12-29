<!-- @component The mappers one follows, with their newest levels. -->
<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import CoverArt from '#lib/components/site/CoverArt.svelte';
	import FollowButton from '#lib/components/site/FollowButton.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import { levelLabel } from '#lib/shared/following.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PageTitle title="Following" back={`/users/${data.user?.id}`} />
<div class="scroll-box">
	{#if data.mappers.length === 0}
		<div class="panel mx-auto flex w-fit flex-col items-center gap-3">
			<p class="text-muted">You follow nobody yet.</p>
			<Button href="/browse">Browse</Button>
		</div>
	{/if}
	<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
		{#each data.mappers as mapper (mapper.id)}
			<li class="panel flex flex-col gap-3 p-4!">
				<div class="flex items-center gap-3">
					<Avatar name={mapper.name} badge={mapper.badge} class="size-14 text-2xl" />
					<div class="min-w-0 flex-1">
						<a
							href={resolve(`users/${mapper.id}`)}
							class="menu-text block truncate pr-1 text-3xl no-underline"
						>
							{mapper.name}
						</a>
						<span class="text-sm text-muted">{levelLabel(mapper.levelCount)}</span>
					</div>
					<FollowButton
						mapperId={mapper.id}
						mapperName={mapper.name}
						isFollowed={true}
						signedIn={true}
						onchange={() => invalidateAll()}
					/>
				</div>
				<ul class="grid grid-cols-4 gap-2">
					{#each mapper.newestLevels as level (level.id)}
						<li>
							<a
								href={resolve(`levels/${level.id}`)}
								aria-label={level.title}
								title={level.title}
								class="block transition hover:brightness-125"
							>
								<CoverArt {level} class="w-full rounded-md" />
							</a>
						</li>
					{/each}
				</ul>
			</li>
		{/each}
	</ul>
</div>
