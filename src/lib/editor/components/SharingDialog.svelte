<!-- @component Who edits the level: the owner adds and removes people, the others can leave. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button, Dialog, Field, Select, showToast, Toggle } from '#lib/components/ui/index.ts';
	import { songOf } from '#lib/preview/levelChoice.ts';
	import type { SharedPerson, SharingDetails } from '#lib/shared/liveEditing.ts';
	import type { Audience } from '#lib/shared/openLevels.ts';
	import type { EditorState } from '../editorState.svelte';
	import type { ProgressSaver } from '../progressSaver.svelte';
	import { SharedEditing } from '../sharedEditing.svelte';
	import {
		addPerson,
		loadSharing,
		makeInviteLink,
		openToViewers,
		removePerson,
		revokeInviteLink,
		setAudience,
		setCredited,
		stopSharing
	} from '../sharingRequests';
	import ViewingOptions from './ViewingOptions.svelte';

	interface Props {
		open: boolean;
		editor: EditorState;
		userId: string | undefined;
		saver: ProgressSaver;
	}

	let { open = $bindable(), editor, userId, saver }: Props = $props();

	let ownDetails = $state.raw<SharingDetails>();
	let friendId = $state('');
	let isBusy = $state(false);
	let isStopping = $state(false);

	/** Of a level that is only the owner's so far, `ownDetails` are asked for when the window opens. */
	let details = $derived.by(() => {
		if (editor.sharing === undefined) return ownDetails;
		return editor.sharing.details;
	});
	let friendOptions = $derived([
		{ value: '', label: 'Choose a friend' },
		...(details?.friends || []).map(({ id, name }) => ({ value: id, label: name }))
	]);
	let link = $derived.by(() => {
		if (!details?.inviteToken) return '';
		return `${window.location.origin}${resolve('/editor')}?join=${details.inviteToken}`;
	});
	let ownPerson = $derived(details?.people.find(({ id }) => id === userId));

	$effect(() => {
		if (open && userId !== undefined && editor.sharing === undefined) void run(prepare);
	});

	/** Resolves to whether it worked. */
	async function run(work: () => Promise<void>): Promise<boolean> {
		isBusy = true;
		let isDone = true;
		try {
			await work();
		} catch (failure) {
			isDone = false;
			showToast((failure as Error).message, 'error');
		}
		isBusy = false;
		return isDone;
	}

	async function prepare(): Promise<void> {
		await saver.saveInAccount();
		ownDetails = await loadSharing(editor.progressId);
		if (ownDetails === undefined) throw new Error('This did not work. Try it again.');
	}

	/** Something about the people is changed; with the first one, the level becomes a shared one. */
	function change(work: (id: string) => Promise<void>): Promise<boolean> {
		return run(async () => {
			const { progressId, sharing } = editor;
			if (sharing !== undefined) {
				await work(progressId);
				await sharing.loadDetails();
				return;
			}
			await saver.saveInAccount();
			await work(progressId);
			await startSharing();
		});
	}

	async function startSharing(): Promise<void> {
		const { progressId, level } = editor;
		const shared = await loadSharing(progressId);
		if (shared === undefined || userId === undefined) throw new Error('Open the level again.');
		const start = { details: shared, userId, levelId: progressId, song: songOf(level) };
		editor.startSharing(await SharedEditing.open(start));
	}

	function add(): Promise<boolean> {
		const added = friendId;
		friendId = '';
		return change((id) => addPerson(id, added));
	}

	async function copyLink(): Promise<void> {
		await navigator.clipboard.writeText(link);
		showToast('The link is copied.', 'info');
	}

	function remove(person: SharedPerson): Promise<boolean> {
		return change((id) => removePerson(id, person.id));
	}

	/** The editor starts again with the level as it is now. */
	function stop(): Promise<boolean> {
		return run(async () => {
			await editor.sharing?.finish();
			editor.sharing?.stop();
			await stopSharing(editor.progressId);
			window.location.assign(`${resolve('/editor')}?draft=${editor.progressId}`);
		});
	}

	function leave(): Promise<boolean> {
		return run(async () => {
			await editor.sharing?.finish();
			await removePerson(editor.progressId, String(userId));
			window.location.assign(resolve('/editor'));
		});
	}
</script>

<Dialog bind:open title="Edit together" onclose={() => (isStopping = false)}>
	{#if userId === undefined}
		<p>Sign in to invite others.</p>
	{:else if details === undefined}
		<p class="text-muted" role="status">{isBusy ? 'Saving…' : 'This did not work.'}</p>
	{:else}
		<div class="grid gap-5">
			<ul class="grid gap-1" aria-label="People">
				{#each details.people as person (person.id)}
					<li class="flex min-h-9 items-center gap-3">
						<span class="min-w-0 grow truncate">{person.name}</span>
						{#if person.role === 'owner'}
							<span class="text-sm text-muted">Owner</span>
						{:else if details.role === 'owner'}
							<Button
								variant="ghost"
								size="small"
								disabled={isBusy}
								aria-label="Remove {person.name}"
								onclick={() => remove(person)}
							>
								Remove
							</Button>
						{/if}
					</li>
				{/each}
			</ul>
			{#if details.role === 'owner'}
				{@render invitations()}
			{:else}
				<Toggle
					label="Name me as a mapper"
					bind:checked={
						() => ownPerson?.isCredited === true,
						(isCredited) => void change((id) => setCredited(id, isCredited))
					}
				/>
			{/if}
			{#if details.viewing}
				<ViewingOptions
					viewing={details.viewing}
					isOwner={details.role === 'owner'}
					{isBusy}
					onopen={(form: FormData) => change((id) => openToViewers(id, form))}
					onaudience={(audience: Audience) => void change((id) => setAudience(id, audience))}
				/>
			{/if}
		</div>
	{/if}
	{#snippet actions()}
		{#if userId === undefined}
			<Button href="/sign-in?next=/editor" data-sveltekit-reload>Sign in</Button>
		{:else if details?.role === 'mapper'}
			<Button variant="secondary" disabled={isBusy} onclick={leave}>Leave the level</Button>
		{:else if details?.isShared && isStopping}
			<Button variant="secondary" onclick={() => (isStopping = false)}>Keep sharing</Button>
			<Button variant="danger" disabled={isBusy} onclick={stop}>Remove everybody</Button>
		{:else if details?.isShared}
			<Button variant="secondary" onclick={() => (isStopping = true)}>Stop sharing</Button>
		{/if}
	{/snippet}
</Dialog>

{#snippet invitations()}
	{#if friendOptions.length > 1}
		<div class="flex items-end gap-2">
			<Select label="Add a friend" class="grow" options={friendOptions} bind:value={friendId} />
			<Button size="small" disabled={isBusy || friendId === ''} onclick={add}>Add</Button>
		</div>
	{/if}
	{#if link}
		<div class="grid gap-2">
			<Field label="Anyone with this link can edit" readonly value={link} />
			<div class="flex gap-2">
				<Button size="small" onclick={copyLink}>Copy</Button>
				<Button
					variant="ghost"
					size="small"
					disabled={isBusy}
					onclick={() => change(revokeInviteLink)}
				>
					Turn the link off
				</Button>
			</div>
		</div>
	{:else}
		<Button
			variant="secondary"
			size="small"
			class="justify-self-start"
			disabled={isBusy}
			onclick={() => change(makeInviteLink)}
		>
			Create an invite link
		</Button>
	{/if}
{/snippet}
