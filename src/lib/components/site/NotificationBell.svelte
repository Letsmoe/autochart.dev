<!-- @component The bell with the number of unread notifications, which opens the list of them. -->
<script lang="ts">
	import BellIcon from 'phosphor-svelte/lib/BellIcon';
	import type { ClassValue } from 'svelte/elements';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { placeAtButton } from '#lib/components/ui/popoverPlace.ts';
	import { bellLabel, unreadBadge, type NotificationEntry } from '#lib/shared/following.ts';
	import NotificationList from './NotificationList.svelte';
	import { send } from './siteRequest';

	interface Props {
		unreadCount: number;
		class?: ClassValue;
	}

	let { unreadCount = $bindable(), class: extraClass }: Props = $props();

	const listId = $props.id();
	let button: HTMLButtonElement;
	let popover: HTMLElement;
	let entries = $state.raw<NotificationEntry[]>();
	let hasFailed = $state(false);

	let badge = $derived(unreadBadge(unreadCount));
	let weight = $derived.by(() => {
		if (badge) return 'fill' as const;
		return 'bold' as const;
	});

	async function load(): Promise<void> {
		hasFailed = false;
		try {
			const response = await fetch('/api/notifications?list');
			if (!response.ok) throw new Error(`The notifications answered with ${response.status}.`);
			const answer = (await response.json()) as {
				unreadCount: number;
				entries: NotificationEntry[];
			};
			[entries, unreadCount] = [answer.entries, answer.unreadCount];
		} catch {
			hasFailed = true;
		}
		placeAtButton(popover, button);
	}

	function toggle(event: ToggleEvent): void {
		if (event.newState !== 'open') return;
		placeAtButton(popover, button);
		void load();
	}

	/** All of them without an id. */
	async function markRead(id?: string): Promise<void> {
		const response = await send('POST', '/api/notifications', { id });
		if (!response) return;
		unreadCount = ((await response.json()) as { unreadCount: number }).unreadCount;
		entries = entries?.map((entry) => ({
			...entry,
			isRead: entry.isRead || id === undefined || entry.id === id
		}));
	}

	afterNavigate(() => popover.hidePopover());
</script>

<button
	bind:this={button}
	type="button"
	class={[extraClass, 'relative grid cursor-pointer place-items-center']}
	aria-label={bellLabel(unreadCount)}
	popovertarget={listId}
>
	<BellIcon {weight} class="size-6" aria-hidden="true" />
	{#if badge}
		<span
			class="absolute -top-0.5 right-0 min-w-5 rounded-full bg-hand-left-strong px-1 text-center font-sans text-xs/5 font-semibold text-white not-italic"
			aria-hidden="true"
		>
			{badge}
		</span>
	{/if}
</button>
<div
	bind:this={popover}
	id={listId}
	popover="auto"
	role="region"
	aria-label="Notification list"
	class="inset-auto m-0 w-[min(24rem,calc(100vw-1rem))] rounded-xl border border-line bg-surface p-2 text-ink shadow-2xl"
	ontoggle={toggle}
>
	<div class="flex items-center justify-between gap-3 px-3 pt-1 pb-2">
		<h2 class="text-2xl">Notifications</h2>
		{#if unreadCount > 0}
			<button type="button" class="text-link cursor-pointer text-sm" onclick={() => markRead()}>
				Mark all as read
			</button>
		{/if}
	</div>
	<div class="max-h-[min(28rem,65dvh)] overflow-y-auto">
		{#if hasFailed}
			<p class="px-3 py-6 text-center text-muted">They could not be loaded.</p>
		{:else if entries}
			<NotificationList {entries} onread={(id: string) => void markRead(id)} />
		{:else}
			<p class="px-3 py-6 text-center text-muted" role="status">Loading…</p>
		{/if}
	</div>
	<p class="border-t border-line px-3 pt-2 pb-1 text-sm">
		<a href={resolve('following')} class="text-link">Mappers you follow</a>
	</p>
</div>
