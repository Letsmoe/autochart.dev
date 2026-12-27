<!-- @component Logo and main navigation, with the links of the signed-in account or to sign in. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { invalidateAll, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/index.ts';
	import { isStaff } from '#lib/shared/permissions.ts';
	import type { ProfileBadge } from '#lib/shared/profiles.ts';
	import { authClient } from './authClient';
	import Avatar from './Avatar.svelte';
	import Logo from './Logo.svelte';

	interface Props {
		user: { id: string; name: string; role: string } | undefined;
		userBadge: ProfileBadge;
	}

	let { user, userBadge }: Props = $props();

	/** Every way out of the editor is a full load, or the other pages would keep its isolation headers. */
	let inEditor = $derived(page.url.pathname === '/editor');

	const linkClass =
		'menu-text glow press rounded-md px-3 pt-2 pb-1.5 text-xl max-sm:px-1.5 max-sm:text-lg text-muted no-underline hover:bg-raised/70 hover:text-ink aria-[current=page]:text-ink';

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

	/** Also for the pages below it. */
	function sectionMarker(path: string) {
		if (page.url.pathname.startsWith(path)) return 'page';
		return undefined;
	}
</script>

<header
	class="mx-auto flex w-full max-w-7xl shrink-0 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
	data-sveltekit-reload={inEditor}
>
	<a href={resolve('/(site)')}><Logo /></a>
	<nav aria-label="Main" class="ml-auto flex flex-wrap items-center gap-1">
		<a href={resolve('browse')} class={linkClass} aria-current={currentMarker('/browse')}>Browse</a>
		<a href={resolve('sabers')} class={linkClass} aria-current={sectionMarker('/sabers')}>Sabers</a>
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
		{#if user}
			<a href={resolve('my-levels')} class={linkClass} aria-current={currentMarker('/my-levels')}>
				My levels
			</a>
			{#if isStaff(user)}
				<a href={resolve('admin')} class={linkClass} aria-current={sectionMarker('/admin')}>
					Admin
				</a>
			{/if}
			<a
				href={resolve(`users/${user.id}`)}
				class={[linkClass, 'flex items-center gap-2']}
				aria-current={currentMarker(`/users/${user.id}`)}
			>
				<Avatar name={user.name} badge={userBadge} class="-my-1 size-7 text-base" />
				{user.name}
			</a>
			<Button variant="ghost" size="small" onclick={signOut}>Sign out</Button>
		{:else}
			<a href={resolve('sign-in')} class={linkClass} aria-current={currentMarker('/sign-in')}>
				Sign in
			</a>
			<Button size="small" href="/sign-up">Join</Button>
		{/if}
	</nav>
</header>
