<!--
	@component Logo and main navigation, with the links of the signed-in account or to sign in. Where they do
	not fit on one line (`folded:` in `layout.css`), they are in a menu.
-->
<script lang="ts">
	import ListIcon from 'phosphor-svelte/lib/ListIcon';
	import UsersIcon from 'phosphor-svelte/lib/UsersIcon';
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { afterNavigate, invalidateAll, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/index.ts';
	import { isStaff } from '#lib/shared/permissions.ts';
	import type { ProfileBadge } from '#lib/shared/profiles.ts';
	import { authClient } from './authClient';
	import Avatar from './Avatar.svelte';
	import Logo from './Logo.svelte';
	import NotificationBell from './NotificationBell.svelte';

	interface Props {
		user: { id: string; name: string; role: string } | undefined;
		userBadge: ProfileBadge;
		/** Missing where the page does not load it; the header then asks itself. */
		unreadCount: number | undefined;
		/** Friend requests that wait for an answer; missing like `unreadCount`. */
		requestCount: number | undefined;
	}

	let { user, userBadge, unreadCount, requestCount }: Props = $props();

	const menuId = $props.id();
	let isMenuOpen = $state(false);
	let header: HTMLElement;
	let menu: HTMLElement;
	let menuButton: HTMLButtonElement;

	let unread = $derived.by(() => {
		if (unreadCount === undefined) return 0;
		return unreadCount;
	});
	let requests = $derived(requestCount || 0);

	/** Every way out of the editor is a full load, or the other pages would keep its isolation headers. */
	let inEditor = $derived(page.url.pathname === '/editor');

	const linkClass =
		'menu-text glow press rounded-md px-3 pt-2 pb-1.5 text-xl text-muted no-underline hover:bg-raised/70 hover:text-ink aria-[current=page]:text-ink folded:flex folded:min-h-11 folded:items-center folded:text-2xl folded:aria-[current=page]:bg-raised';
	const menuButtonClass = 'folded:*:min-h-11 folded:*:justify-start folded:*:text-2xl';

	/** The layout does not load again on every navigation. */
	async function recount(): Promise<void> {
		try {
			const response = await fetch('/api/notifications');
			if (!response.ok) return;
			const counts = (await response.json()) as { unreadCount: number; requestCount: number };
			unread = counts.unreadCount;
			requests = counts.requestCount;
		} catch {
			// The numbers stay as they were
		}
	}

	afterNavigate(({ type }) => {
		isMenuOpen = false;
		if (user === undefined) return;
		if (type !== 'enter' || unreadCount === undefined) void recount();
	});

	async function openMenu(): Promise<void> {
		isMenuOpen = true;
		await tick();
		menu.querySelector('a')?.focus();
	}

	function closeMenu(): void {
		isMenuOpen = false;
		menuButton.focus();
	}

	function toggleMenu(): void {
		if (isMenuOpen) {
			closeMenu();
			return;
		}
		void openMenu();
	}

	function closeOnChoice(event: MouseEvent): void {
		if (isMenuOpen && (event.target as Element).closest('a, button')) closeMenu();
	}

	function closeOnEscape(event: KeyboardEvent): void {
		if (isMenuOpen && event.key === 'Escape') closeMenu();
	}

	/** Tabbing out of the menu closes it. */
	function closeOnLeave(event: FocusEvent): void {
		const next = event.relatedTarget;
		if (next instanceof Node && !header.contains(next)) isMenuOpen = false;
	}

	async function signOut() {
		await authClient.signOut();
		if (inEditor) {
			window.location.assign('/');
			return;
		}
		await goto(resolve('/(site)'), { refreshAll: true });
		await invalidateAll();
	}

	function currentMarker(path: string) {
		if (page.url.pathname === path) return 'page';
		return undefined;
	}

	/** Also for the pages of what is in it. */
	function workshopMarker() {
		if (/^\/(workshop|sabers|stages|patterns|shapes)(\/|$)/.test(page.url.pathname)) return 'page';
		return undefined;
	}

	/** Also for the pages below it. */
	function sectionMarker(path: string) {
		if (page.url.pathname.startsWith(path)) return 'page';
		return undefined;
	}
</script>

<svelte:window onkeydown={closeOnEscape} />

<header
	bind:this={header}
	class={[
		'relative mx-auto flex w-full max-w-7xl shrink-0 items-center gap-x-4 px-4 py-3',
		isMenuOpen && 'z-50'
	]}
	data-signed-in={user ? '' : undefined}
	data-sveltekit-reload={inEditor}
	onfocusout={closeOnLeave}
>
	<a href={resolve('/(site)')} class={[page.url.pathname === '/' && 'still-sign:invisible']}>
		<Logo />
	</a>
	{#if isMenuOpen}
		<div
			role="presentation"
			class="fixed inset-0 z-40 hidden bg-night/70 folded:block"
			onclick={closeMenu}
		></div>
	{/if}
	<div class="ml-auto hidden items-center gap-1 folded:flex">
		{#if user}
			<NotificationBell
				bind:unreadCount={unread}
				class={[linkClass, 'relative z-50 min-w-11 justify-center']}
			/>
		{/if}
		<button
			bind:this={menuButton}
			type="button"
			class="glow press relative z-50 grid size-11 cursor-pointer place-items-center rounded-md text-ink hover:bg-raised/70"
			aria-label="Menu"
			aria-expanded={isMenuOpen}
			aria-controls={menuId}
			onclick={toggleMenu}
		>
			{#if isMenuOpen}
				<XIcon weight="bold" class="size-6" aria-hidden="true" />
			{:else}
				<ListIcon weight="bold" class="size-7" aria-hidden="true" />
				{#if requests > 0}
					<span class="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-hand-left-strong"></span>
				{/if}
			{/if}
		</button>
	</div>
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
	<nav
		bind:this={menu}
		id={menuId}
		aria-label="Main"
		class={[
			'ml-auto flex items-center gap-1 folded:absolute folded:top-full folded:right-4 folded:left-auto folded:z-50 folded:ml-0 folded:max-h-[calc(100dvh-6rem)] folded:w-[min(20rem,calc(100vw-2rem))] folded:flex-col folded:items-stretch folded:overflow-y-auto folded:rounded-xl folded:border folded:border-line folded:bg-surface folded:p-2 folded:shadow-2xl',
			!isMenuOpen && 'folded:hidden'
		]}
		onclick={closeOnChoice}
	>
		<a href={resolve('browse')} class={linkClass} aria-current={sectionMarker('/browse')}>Browse</a>
		<a href={resolve('workshop')} class={linkClass} aria-current={workshopMarker()}>Workshop</a>
		<a href={resolve('rankings')} class={linkClass} aria-current={sectionMarker('/rankings')}>
			Rankings
		</a>
		<!-- A full load, so the editor gets its isolation headers -->
		<a
			href={resolve('editor')}
			class={linkClass}
			aria-current={currentMarker('/editor')}
			data-sveltekit-reload
		>
			Create
		</a>
		<a href={resolve('learn')} class={linkClass} aria-current={sectionMarker('/learn')}>Learn</a>
		<a href={resolve('playlists')} class={linkClass} aria-current={sectionMarker('/playlists')}>
			Playlists
		</a>
		<a href={resolve('mod')} class={linkClass} aria-current={currentMarker('/mod')}>Get the mod</a>
		{#if user}
			{#if isStaff(user)}
				<a href={resolve('admin')} class={linkClass} aria-current={sectionMarker('/admin')}>
					Admin
				</a>
			{/if}
			<a
				href={resolve('friends')}
				class={[linkClass, 'flex items-center gap-2']}
				aria-current={currentMarker('/friends')}
				title="Friends"
			>
				<UsersIcon weight="bold" class="size-6 folded:hidden" aria-hidden="true" />
				<span class="sr-only folded:not-sr-only">Friends</span>
				{#if requests > 0}
					<span
						class="-my-1 min-w-6 rounded-full bg-hand-left-strong px-1.5 pt-0.5 text-center text-base text-white tabular-nums"
					>
						{requests}<span class="sr-only"> open requests</span>
					</span>
				{/if}
			</a>
			<a
				href={resolve(`users/${user.id}`)}
				class={[
					linkClass,
					'flex items-center gap-2 folded:mt-1 folded:rounded-none folded:border-t folded:border-line'
				]}
				aria-current={currentMarker(`/users/${user.id}`)}
			>
				<Avatar name={user.name} badge={userBadge} class="-my-1 size-7 text-base" />
				<span class="-mr-1 max-w-40 truncate pr-1 folded:max-w-none">{user.name}</span>
			</a>
			<NotificationBell bind:unreadCount={unread} class={[linkClass, 'folded:hidden']} />
			<a
				href={resolve('settings')}
				class={[linkClass, 'hidden']}
				aria-current={sectionMarker('/settings')}
			>
				Settings
			</a>
			<Button variant="ghost" size="small" class={menuButtonClass} onclick={signOut}>
				Sign out
			</Button>
		{:else}
			<a href={resolve('sign-in')} class={linkClass} aria-current={currentMarker('/sign-in')}>
				Sign in
			</a>
			<Button size="small" class="folded:*:min-h-11" href="/sign-up">Join</Button>
		{/if}
	</nav>
</header>
