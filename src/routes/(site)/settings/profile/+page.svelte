<!-- @component Editing the own profile: picture, bio, colour, favourite level, saber and stage. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import SaberPicker from '#lib/components/sabers/SaberPicker.svelte';
	import FavouriteLevelPicker from '#lib/components/site/FavouriteLevelPicker.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import PictureEditor from '#lib/components/site/PictureEditor.svelte';
	import { Button, ColorField } from '#lib/components/ui/index.ts';
	import StagePicker from '#lib/editor/components/StagePicker.svelte';
	import type { SaberChoice } from '#lib/elements/levelData.ts';
	import { stages } from '#lib/preview/stages/catalog.ts';
	import { bioLength, type LevelOption } from '#lib/shared/profiles.ts';
	import { profileShades } from '#lib/shared/profileColors.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const fieldId = $props.id();
	const stageChoices = [
		{ value: '', label: 'No stage' },
		...stages.map(({ environmentName, displayName }) => ({
			value: environmentName,
			label: displayName,
			environmentName
		}))
	];

	// All writable: what is chosen here stays until the page loads the profile again
	let bio = $derived(data.profile.bio);
	let color = $derived(data.profile.badge.color);
	let stage = $derived(data.profile.stage);
	let saber = $derived(data.profile.saber);
	let favourite = $derived<LevelOption | undefined>(data.profile.favourite);

	let isChoosingSaber = $state(false);
	let ready = $state(false);
	let left = $derived(bioLength - [...bio].length);
	let shades = $derived(profileShades(color));

	// Until the page is hydrated, choices could be made that the form does not send
	onMount(() => {
		ready = true;
	});

	/** Enter in a search field would save the profile. */
	function keepEnter(event: KeyboardEvent): void {
		const isSearch = event.target instanceof HTMLInputElement && event.target.type === 'search';
		if (event.key === 'Enter' && isSearch) event.preventDefault();
	}
</script>

<PageTitle title="Edit profile" back={`/users/${data.account.id}`} />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (only keeps Enter from saving) -->
<form
	method="post"
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:45%] [--lean:10deg] lg:grid-cols-3 fit:pb-4"
	onkeydown={keepEnter}
	{@attach enhance(
		() =>
			({ update }) =>
				update({ reset: false })
	)}
>
	<div class="lean-left panel scroll-box flex flex-col gap-4">
		<PictureEditor name={data.account.name} badge={{ ...data.profile.badge, color }} />

		<div class="flex flex-col gap-1.5">
			<label for={fieldId} class="text-sm font-semibold">Bio</label>
			<textarea id={fieldId} name="bio" class="control resize-y" rows={4} bind:value={bio}
			></textarea>
			<p class={['text-sm tabular-nums', left < 0 && 'text-hand-left', left >= 0 && 'text-muted']}>
				{left} characters left
			</p>
		</div>

		<div class="flex flex-wrap items-center justify-between gap-2">
			<ColorField
				label="Profile colour"
				value={shades.base}
				onchange={(value: string) => (color = value)}
			/>
			{#if color}
				<Button variant="ghost" size="small" onclick={() => (color = '')}>Usual colour</Button>
			{/if}
		</div>

		{#if form && 'message' in form}
			<Notice kind="error">{form.message}</Notice>
		{/if}
		{#if form && 'saved' in form}
			<Notice kind="success">
				Saved. <a href={resolve(`users/${data.account.id}`)} class="text-link">See your profile</a>
			</Notice>
		{/if}
		<Button type="submit" disabled={!ready || left < 0}>Save profile</Button>
	</div>

	<div class="panel scroll-box flex flex-col gap-5">
		<FavouriteLevelPicker
			chosen={favourite}
			own={data.ownLevels}
			onchoose={(level: LevelOption | undefined) => (favourite = level)}
		/>

		<div class="flex flex-col gap-2">
			<p class="text-sm font-semibold">Saber</p>
			<div class="flex flex-wrap items-center gap-2">
				<p class="min-w-0 flex-1 truncate" data-testid="chosen-saber">
					{saber?.title || 'No saber on your profile'}
				</p>
				{#if saber}
					<Button variant="ghost" size="small" onclick={() => (saber = undefined)}>Clear</Button>
				{/if}
				<Button variant="secondary" size="small" onclick={() => (isChoosingSaber = true)}>
					Choose saber
				</Button>
			</div>
		</div>
	</div>

	<div class="lean-right panel scroll-box [--list-height:min(28rem,48vh)]">
		<StagePicker label="Stage behind your profile" choices={stageChoices} bind:value={stage} />
	</div>

	<input type="hidden" name="color" value={color} />
	<input type="hidden" name="stage" value={stage} />
	<input type="hidden" name="favouriteLevelId" value={favourite?.id || ''} />
	<input type="hidden" name="saberSource" value={saber?.source || ''} />
	<input type="hidden" name="saberId" value={saber?.id || ''} />
</form>

<SaberPicker
	bind:open={isChoosingSaber}
	chosen={saber}
	colors={{ left: shades.base, right: shades.accent }}
	noneLabel="No saber"
	onchoose={(choice: SaberChoice | undefined, title: string) =>
		(saber = choice && { ...choice, title })}
/>
