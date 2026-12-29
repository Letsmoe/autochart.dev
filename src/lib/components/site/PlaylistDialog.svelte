<!-- @component The window for making a playlist or changing its texts and who can see it. -->
<script lang="ts">
	import { Button, Dialog, Field, Select } from '#lib/components/ui/index.ts';
	import {
		playlistLimits,
		playlistVisibilities,
		visibilityLabels,
		type PlaylistCard
	} from '#lib/shared/playlists.ts';
	import { send } from './siteRequest';

	interface Props {
		open: boolean;
		/** Without one, a new playlist is made. */
		playlist?: Pick<PlaylistCard, 'id' | 'title' | 'description' | 'visibility'>;
		onsaved: (id: string) => void;
	}

	let { open = $bindable(), playlist, onsaved }: Props = $props();

	const formId = $props.id();
	const visibilityOptions = playlistVisibilities.map((value) => ({
		value,
		label: visibilityLabels[value]
	}));
	// Writable: what is typed stays until the playlist loads anew
	let title = $derived(playlist?.title || '');
	let description = $derived(playlist?.description || '');
	let visibility = $derived<string>(playlist?.visibility || 'private');
	let saving = $state(false);

	let heading = $derived.by(() => {
		if (playlist) return 'Edit playlist';
		return 'New playlist';
	});

	async function sendDetails(): Promise<string | undefined> {
		const details = { title, description, visibility };
		if (playlist) {
			const changed = await send('PUT', `/api/playlists/${playlist.id}`, details);
			return changed && playlist.id;
		}
		const created = await send('POST', '/api/playlists', details);
		if (!created) return undefined;
		const { id } = (await created.json()) as { id: string };
		return id;
	}

	async function save(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		saving = true;
		const id = await sendDetails();
		saving = false;
		if (!id) return;
		open = false;
		onsaved(id);
	}
</script>

<Dialog bind:open title={heading}>
	<form id={formId} class="flex flex-col gap-4" onsubmit={save}>
		<Field label="Title" bind:value={title} maxlength={playlistLimits.titleLength} required />
		<Field
			label="Description"
			multiline
			rows={3}
			bind:value={description}
			maxlength={playlistLimits.descriptionLength}
		/>
		<Select label="Who can see it" options={visibilityOptions} bind:value={visibility} />
		<Button type="submit" class="self-end" disabled={saving}>Save</Button>
	</form>
</Dialog>
