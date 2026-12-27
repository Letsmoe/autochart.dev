<!-- @component The account's picture, with the ways to choose a new one or to remove it. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { Button, Dialog, showToast } from '#lib/components/ui/index.ts';
	import { picturePath, pictureTypes, type ProfileBadge } from '#lib/shared/profiles.ts';
	import Avatar from './Avatar.svelte';
	import PictureCropper from './PictureCropper.svelte';
	import { send } from './siteRequest';

	interface Props {
		name: string;
		badge: ProfileBadge;
	}

	let { name, badge }: Props = $props();

	const fieldId = $props.id();

	let picture = $state.raw<ImageBitmap>();
	let isCropping = $state(false);
	let busy = $state(false);
	let ready = $state(false);

	onMount(() => {
		ready = true;
	});

	async function choose(event: Event & { currentTarget: HTMLInputElement }): Promise<void> {
		const input = event.currentTarget;
		const file = input.files?.[0];
		// The same file can be chosen again
		input.value = '';
		if (!file) return;
		try {
			picture = await createImageBitmap(file);
			isCropping = true;
		} catch {
			showToast('This picture could not be read.', 'error');
		}
	}

	async function failureOf(response: Response): Promise<string> {
		try {
			const { message } = (await response.json()) as { message: string };
			return message;
		} catch {
			return 'The picture could not be saved.';
		}
	}

	async function upload(square: Blob): Promise<void> {
		busy = true;
		const form = new FormData();
		form.set('picture', square, 'picture.jpg');
		try {
			const response = await fetch(picturePath, { method: 'POST', body: form });
			if (!response.ok) {
				showToast(await failureOf(response), 'error');
				return;
			}
			isCropping = false;
			await invalidateAll();
			showToast('Your picture is saved.', 'success');
		} catch {
			showToast('The server could not be reached.', 'error');
		} finally {
			busy = false;
		}
	}

	async function remove(): Promise<void> {
		if (!(await send('DELETE', picturePath))) return;
		await invalidateAll();
		showToast('Your picture is removed.', 'success');
	}
</script>

<div class="flex items-center gap-4">
	<Avatar {name} {badge} class="size-24 text-5xl" />
	<div class="flex flex-col items-start gap-2">
		<label for={fieldId} class="text-sm font-semibold">Picture</label>
		<input
			id={fieldId}
			type="file"
			class="w-full max-w-56 text-sm"
			accept={pictureTypes.join(',')}
			disabled={!ready}
			onchange={choose}
		/>
		{#if badge.pictureAddress}
			<Button variant="ghost" size="small" onclick={remove}>Remove picture</Button>
		{/if}
	</div>
</div>

<Dialog bind:open={isCropping} title="Choose the square to show">
	{#if picture}
		<PictureCropper {picture} {busy} onsave={upload} />
	{/if}
</Dialog>
