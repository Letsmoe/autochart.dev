<!-- @component Somebody with one main button; what is needed rarely is in a menu behind the dots. -->
<script lang="ts">
	import DotsThreeVerticalIcon from 'phosphor-svelte/lib/DotsThreeVerticalIcon';
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/index.ts';
	import { placeAtButton } from '#lib/components/ui/popoverPlace.ts';
	import type { FriendAction, Person } from '#lib/shared/friends.ts';
	import type { ProfileBadge } from '#lib/shared/profiles.ts';
	import Avatar from './Avatar.svelte';

	export interface PersonAction {
		action: FriendAction;
		label: string;
	}

	interface Props {
		person: Person;
		badge: ProfileBadge | undefined;
		/** A second line. */
		note?: string;
		main?: PersonAction;
		more?: PersonAction[];
		onact: (person: Person, action: FriendAction) => void;
		/** Another button. */
		beside?: Snippet;
		/** What there is to tell about them, over the whole width. */
		below?: Snippet;
	}

	let { person, badge, note = '', main, more = [], onact, beside, below }: Props = $props();

	const menuId = $props.id();
	let menuButton = $state<HTMLButtonElement>();

	function place(event: ToggleEvent & { currentTarget: HTMLElement }): void {
		if (event.newState === 'open' && menuButton) placeAtButton(event.currentTarget, menuButton);
	}
</script>

<li
	class={[
		'flex items-center gap-3 rounded-lg px-2 py-2',
		below ? 'flex-wrap gap-y-1 bg-white/4' : 'hover:bg-hand-right/10'
	]}
>
	<a
		href={resolve(`users/${person.id}`)}
		class="flex min-w-0 flex-1 items-center gap-3 no-underline"
	>
		<Avatar name={person.name} {badge} class="size-11 text-xl" />
		<span class="min-w-0">
			<span class="line-clamp-2 leading-tight font-semibold break-words">{person.name}</span>
			{#if note}<span class="block truncate text-sm text-muted">{note}</span>{/if}
		</span>
	</a>
	{#if main}
		<Button
			size="small"
			variant="secondary"
			aria-label="{main.label}: {person.name}"
			onclick={() => onact(person, main.action)}
		>
			{main.label}
		</Button>
	{/if}
	{@render beside?.()}
	{#if more.length > 0}
		<button
			bind:this={menuButton}
			type="button"
			class="press grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-raised hover:text-ink"
			aria-label="More for {person.name}"
			popovertarget={menuId}
		>
			<DotsThreeVerticalIcon weight="bold" class="size-5" aria-hidden="true" />
		</button>
		<div
			id={menuId}
			popover="auto"
			class="inset-auto m-0 min-w-36 rounded-xl border border-line bg-surface p-1.5 text-ink shadow-2xl"
			ontoggle={place}
		>
			{#each more as { action, label } (action)}
				<button
					type="button"
					class="block w-full cursor-pointer rounded-md px-3 py-1.5 text-left text-sm hover:bg-raised"
					aria-label="{label}: {person.name}"
					onclick={() => onact(person, action)}
				>
					{label}
				</button>
			{/each}
		</div>
	{/if}
	{@render below?.()}
</li>
