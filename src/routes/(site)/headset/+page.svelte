<!-- @component Linking headsets to the account, and the songs that go to them. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatAge } from '#lib/components/site/formatting.ts';
	import HeadsetCodeField from '#lib/components/site/HeadsetCodeField.svelte';
	import HeadsetSongs from '#lib/components/site/HeadsetSongs.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import RankingConsent from '#lib/components/rankings/RankingConsent.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PageTitle title="Your headset" back="/my-levels" />
<div
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:40%] [--lean:6deg] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] fit:pb-6"
>
	<div class="lean-left scroll-box flex flex-col gap-5">
		<section class="panel" aria-labelledby="link-heading">
			<h2 id="link-heading" class="mb-2 text-center text-2xl">Link a headset</h2>
			<p class="mb-5 text-center text-sm text-balance text-muted">
				Press Sign in in the mod and enter the code. Never enter a code somebody sent you.
			</p>
			<form method="post" action="?/link" class="flex flex-col gap-5" {@attach enhance()}>
				<HeadsetCodeField />
				{#if form && 'message' in form && !('participation' in form)}
					<Notice kind="error">{form.message}</Notice>
				{:else if form && 'linked' in form && form.linked}
					<Notice kind="success">Linked. Your headset goes on by itself.</Notice>
				{/if}
				<Button type="submit" class="self-center">Link</Button>
			</form>
		</section>

		<RankingConsent participation={data.participation} />

		{#if data.headsets.length > 0}
			<section class="panel" aria-labelledby="headsets-heading">
				<h2 id="headsets-heading" class="mb-2 text-2xl">Linked</h2>
				<ul class="flex flex-col gap-2">
					{#each data.headsets as headset, index (headset.id)}
						<li class="flex items-center justify-between gap-3">
							<span>
								Headset {index + 1}
								<span class="text-sm text-muted">· seen {formatAge(headset.lastSeenAt)}</span>
							</span>
							<form method="post" action="?/unlink" {@attach enhance()}>
								<input type="hidden" name="id" value={headset.id} />
								<Button type="submit" variant="danger" size="small">Unlink</Button>
							</form>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>

	<HeadsetSongs songs={data.songs} />
</div>
