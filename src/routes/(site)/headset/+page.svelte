<!-- @component Linking headsets to the account, and the songs that go to them. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatAge } from '#lib/components/site/formatting.ts';
	import HeadsetSongs from '#lib/components/site/HeadsetSongs.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button, Field } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PageTitle title="Your headset" back="/my-levels" />
<div
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:40%] [--lean:12deg] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.25fr)] fit:pb-6"
>
	<div class="lean-left scroll-box flex flex-col gap-5">
		<section class="panel" aria-labelledby="link-heading">
			<h2 id="link-heading" class="mb-2 text-2xl">Link a headset</h2>
			<p class="mb-3 text-sm text-muted">
				In Beat Saber, open AutoChart, then Options, then Account. Enter the code you see there.
				Never enter one that somebody sent you: they would get your songs.
			</p>
			<form method="post" action="?/link" class="flex flex-col gap-3" {@attach enhance()}>
				<Field
					label="Code"
					name="code"
					placeholder="ABCD-2345"
					autocomplete="off"
					autocapitalize="characters"
					spellcheck="false"
					maxlength={12}
					required
				/>
				{#if form && 'message' in form}
					<Notice kind="error">{form.message}</Notice>
				{:else if form && 'linked' in form && form.linked}
					<Notice kind="success">Linked. Your headset goes on by itself.</Notice>
				{/if}
				<Button type="submit">Link</Button>
			</form>
		</section>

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
