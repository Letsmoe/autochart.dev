<!-- @component Whether the level is on the linked headsets; without one, how to link it. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatAge } from '#lib/components/site/formatting.ts';
	import StepList from '#lib/components/site/StepList.svelte';
	import { Button, Dialog } from '#lib/components/ui/index.ts';
	import type { SyncedHeadset } from '#lib/shared/headsets.ts';
	import type { HeadsetSync } from '../headsetSync.svelte';

	interface Props {
		open: boolean;
		sync: HeadsetSync;
	}

	let { open = $bindable(), sync }: Props = $props();

	const steps = [
		{ title: 'Get the mod', text: 'AutoChart runs in Beat Saber on Quest and PC.' },
		{ title: 'Press Sign in', text: 'Choose AutoChart in the main menu. It shows you a code.' },
		{ title: 'Enter the code', text: 'On this site, signed in to your account.' }
	];
	const stateTexts: Record<SyncedHeadset['state'], string> = {
		current: 'Up to date',
		outdated: 'Has an older version',
		missing: 'Not on it yet'
	};

	let title = $derived.by(() => {
		if (sync.isLinked) return 'On your headset';
		return 'Play it in your headset';
	});
	/** Why no headset can get the level as it is now, or what to do for it. */
	let note = $derived.by(() => {
		const { answer } = sync;
		if (!sync.isSaved) return 'Your latest changes are still being saved to your account.';
		if (sync.hasFailed) return 'Your headsets could not be checked. Trying again.';
		if (answer === undefined) return 'Checking your headsets…';
		if (answer.level === 'missing') {
			return 'This level is not in your account yet. It gets there with your first change.';
		}
		if (answer.level === 'withoutSong') {
			return 'Your account does not have the song of this level, so headsets cannot get it.';
		}
		if (answer.headsets.every(({ state }) => state === 'current')) return '';
		return 'Open AutoChart in the game. It gets the level within about a minute.';
	});
	let shownHeadsets = $derived.by(() => {
		if (!sync.isSaved || sync.answer?.level !== 'ready') return [];
		return sync.answer.headsets;
	});
</script>

<!-- The links open new tabs, so that the level stays open -->
<Dialog bind:open {title}>
	{#if sync.isLinked}
		<div class="grid gap-4">
			{#if shownHeadsets.length > 0}
				<ul class="flex flex-col gap-2">
					{#each shownHeadsets as { id, state, syncedAt }, index (id)}
						<li class="flex items-center justify-between gap-3">
							<span>
								Headset {index + 1}
								{#if syncedAt}
									<span class="text-sm text-muted">· synced {formatAge(syncedAt)}</span>
								{/if}
							</span>
							<span
								class={['font-semibold', state === 'current' ? 'text-hand-right' : 'text-muted']}
							>
								{stateTexts[state]}
							</span>
						</li>
					{/each}
				</ul>
			{/if}
			<p class="text-muted" role="status">{note}</p>
		</div>
	{:else}
		<p class="mb-5">
			Link your headset once, and the levels you edit here show up in the game by themselves. No
			files to copy.
		</p>
		<StepList {steps} />
	{/if}
	{#snippet actions()}
		{#if sync.isLinked}
			<Button href={resolve('/(site)/headset')} target="_blank" variant="secondary">
				Manage headsets
			</Button>
		{:else}
			<Button href={resolve('/(site)/mod')} target="_blank" variant="secondary">Get the mod</Button>
			<Button href={resolve('/(site)/headset')} target="_blank">Enter code</Button>
		{/if}
	{/snippet}
</Dialog>
