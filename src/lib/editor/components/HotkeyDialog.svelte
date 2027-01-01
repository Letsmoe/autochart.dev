<!-- @component All hotkeys of the editor. Clicking one waits for the key that shall take its place. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { Button, Dialog, showToast } from '#lib/components/ui/index.ts';
	import { actionGroups, actions as editorActions } from '../hotkeys/actions';
	import { useHotkeys } from '../hotkeys/hotkeys.svelte';
	import { belongsToBrowser, isModifier, keyOfPress } from '../hotkeys/keys';

	let { open = $bindable(), ontours }: { open: boolean; ontours: () => void } = $props();

	const hotkeys = useHotkeys();
	const pointerHints = [
		['Wheel', 'Through the song'],
		['Ctrl + wheel', 'Zoom the timeline'],
		['Right click', 'In the timeline: menu'],
		['Right click', 'In the 3D view: delete what is under the pointer'],
		['Middle click', 'Swap the colour of a note'],
		['Alt + drag', 'Turn a note'],
		['Alt + drag', 'Draw lights along the timeline'],
		['Alt + wheel', 'Turn the note, stretch the wall or change the light under the pointer'],
		['Alt + Shift + wheel', 'Turn the note by 15°'],
		['Ctrl + drag', 'Place a note at any angle'],
		['Drag', 'Free camera: turn around the point under the pointer'],
		['Right drag', 'Free camera: slide'],
		['Wheel', 'Free camera: closer or farther'],
		['Shift + drag', 'Handles of an element: slow and exact'],
		['Ctrl + drag', 'Handles of an element: in steps']
	];

	/** The action that gets the next key. */
	let recording = $state<string>();
	let rows = $derived(
		editorActions.map((action) => ({ action, labels: hotkeys.labelsOf(action.id) }))
	);

	function record(event: KeyboardEvent, actionId: string): void {
		if (recording !== actionId || isModifier(event)) return;
		event.preventDefault();
		event.stopPropagation();
		if (event.code === 'Escape') {
			recording = undefined;
			return;
		}
		hotkeys.learn(event);
		const key = keyOfPress(event);
		if (belongsToBrowser(key)) {
			showToast('Your browser keeps this key for itself.');
			return;
		}
		recording = undefined;
		const formerHolder = hotkeys.assign(actionId, key);
		if (formerHolder) showToast(`“${formerHolder}” no longer has this key.`);
	}
</script>

<Dialog
	bind:open
	title="Hotkeys"
	class="w-[min(56rem,calc(100vw-2rem))]"
	onclose={() => (recording = undefined)}
>
	<p class="mb-4 text-sm text-muted">
		Click a key to change it.
		{#if !hotkeys.signedIn}
			Kept in this browser;
			<a href={resolve('sign-in?next=/editor')} class="text-link" data-sveltekit-reload>sign in</a>
			to sync them.
		{/if}
		{#if page.data.takesFeedback}
			Something missing?
			<a href={resolve('feedback')} class="text-link" target="_blank">Tell us</a>.
		{/if}
	</p>
	<div class="max-h-[62vh] gap-x-8 overflow-y-auto pr-2 sm:columns-2">
		{#each actionGroups as group (group)}
			<section class="mb-5 break-inside-avoid-column" aria-label={group}>
				<h3 class="mb-1 text-xl">{group}</h3>
				<ul class="text-sm">
					{#each rows.filter((row) => row.action.group === group) as { action, labels } (action.id)}
						<li class="group flex min-h-8 items-center gap-2 border-t border-white/8">
							<span class="mr-auto text-muted">{action.label}</span>
							{#if hotkeys.isOwnChoice(action.id)}
								<button
									type="button"
									class="cursor-pointer text-xs text-muted hover:text-ink"
									aria-label="Reset {action.label}"
									onclick={() => hotkeys.reset(action.id)}
								>
									Reset
								</button>
							{:else if labels.length > 0}
								<button
									type="button"
									class="cursor-pointer text-xs text-muted opacity-0 group-hover:opacity-100 hover:text-ink focus-visible:opacity-100"
									aria-label="Remove the key of {action.label}"
									onclick={() => hotkeys.remove(action.id)}
								>
									Remove
								</button>
							{/if}
							<button
								type="button"
								class="key glow press"
								aria-label="Key for {action.label}: {labels.join(' or ') || 'none'}"
								aria-pressed={recording === action.id}
								onclick={() => (recording = action.id)}
								onkeydown={(event) => record(event, action.id)}
								onblur={() => (recording = undefined)}
							>
								{#if recording === action.id}
									Press a key
								{:else}
									{labels.join(' · ') || '–'}
								{/if}
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
		<section class="mb-2 break-inside-avoid-column" aria-label="Mouse">
			<h3 class="mb-1 text-xl">Mouse</h3>
			<dl class="text-sm">
				{#each pointerHints as [gesture, effect] (effect)}
					<div class="flex min-h-8 items-center justify-between gap-3 border-t border-white/8">
						<dt class="text-muted">{effect}</dt>
						<dd class="font-semibold whitespace-nowrap">{gesture}</dd>
					</div>
				{/each}
			</dl>
		</section>
	</div>
	{#snippet actions()}
		<Button size="small" variant="secondary" class="mr-auto" onclick={ontours}>Tutorial</Button>
		<Button
			size="small"
			variant="secondary"
			disabled={!hotkeys.isCustomized}
			onclick={() => hotkeys.resetAll()}
		>
			Reset all
		</Button>
	{/snippet}
</Dialog>

<style>
	.key {
		min-width: 3.5rem;
		cursor: pointer;
		border: 1px solid rgb(255 255 255 / 0.16);
		border-radius: 0.375rem;
		background-color: rgb(4 8 20 / 0.6);
		padding: 0.15rem 0.5rem;
		font-size: 0.8rem;
		font-weight: 600;
		white-space: nowrap;
	}

	.key:hover {
		border-color: var(--color-hand-right);
	}

	.key[aria-pressed='true'] {
		--glow-color: var(--neon-pink);
		border-color: var(--color-hand-left);
		background-color: rgb(255 45 142 / 0.2);
	}
</style>
