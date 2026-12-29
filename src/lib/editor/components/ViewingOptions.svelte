<!-- @component Whether others may watch how the level is made. Its owner decides, the others see it. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import SongRightsFields from '#lib/components/site/SongRightsFields.svelte';
	import Statement from '#lib/components/site/Statement.svelte';
	import { Button, Field, Select, showToast } from '#lib/components/ui/index.ts';
	import type { Audience, Viewing } from '#lib/shared/openLevels.ts';

	interface Props {
		viewing: Viewing;
		isOwner: boolean;
		isBusy: boolean;
		/** Resolves to whether it worked. */
		onopen: (form: FormData) => Promise<boolean>;
		onaudience: (audience: Audience) => void;
	}

	let { viewing, isOwner, isBusy, onopen, onaudience }: Props = $props();

	const audienceOptions = [
		{ value: 'link', label: 'Anyone with the link' },
		{ value: 'everybody', label: 'Everybody, listed in Browse' }
	];

	let isStating = $state(false);

	let isOpen = $derived(viewing.audience !== 'nobody');
	let link = $derived(
		`${window.location.origin}${resolve('/watch/[id]', { id: viewing.openLevelId })}`
	);

	function chooseAudience(value: string): void {
		onaudience(value as Audience);
	}

	async function copyLink(): Promise<void> {
		await navigator.clipboard.writeText(link);
		showToast('The link is copied.', 'info');
	}

	async function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }): Promise<void> {
		event.preventDefault();
		if (await onopen(new FormData(event.currentTarget))) isStating = false;
	}
</script>

{#if isOpen || isOwner}
	<section class="grid gap-3 border-t border-line pt-4" aria-labelledby="viewers-heading">
		<h3 id="viewers-heading" class="text-xl">Viewers</h3>
		{#if isOpen}
			<Field label="Anyone with this link can watch and comment" readonly value={link} />
			<div class="flex flex-wrap gap-2">
				<Button size="small" onclick={copyLink}>Copy</Button>
				{#if isOwner}
					<Button
						variant="ghost"
						size="small"
						disabled={isBusy}
						onclick={() => onaudience('nobody')}
					>
						Stop showing it
					</Button>
				{/if}
			</div>
			{#if isOwner}
				<Select
					label="Who can watch"
					options={audienceOptions}
					disabled={isBusy}
					bind:value={() => viewing.audience, chooseAudience}
				/>
			{:else if viewing.audience === 'everybody'}
				<p class="text-sm text-muted">Everybody can find it in Browse.</p>
			{/if}
		{:else if viewing.refusal}
			<p class="text-sm text-muted">{viewing.refusal}</p>
		{:else if isStating}
			<form class="grid gap-4" onsubmit={submit}>
				<Select label="Who can watch" name="audience" options={audienceOptions} value="link" />
				<SongRightsFields licence={viewing.songLicence} source={viewing.songSource} />
				<Statement
					name="mayShare"
					text="I made the charts and may share this song, or have the permission of those who did and may."
				/>
				<div class="flex gap-2">
					<Button type="submit" size="small" disabled={isBusy}>Start showing it</Button>
					<Button variant="ghost" size="small" onclick={() => (isStating = false)}>Cancel</Button>
				</div>
			</form>
		{:else}
			<Button
				variant="secondary"
				size="small"
				class="justify-self-start"
				disabled={isBusy}
				onclick={() => (isStating = true)}
			>
				Let others watch
			</Button>
		{/if}
	</section>
{/if}
