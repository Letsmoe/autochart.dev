<!-- @component Logos of the services the site has keys for, to sign in or join through them. -->
<script lang="ts">
	import FacebookLogoIcon from 'phosphor-svelte/lib/FacebookLogoIcon';
	import GithubLogoIcon from 'phosphor-svelte/lib/GithubLogoIcon';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import googleLogo from '#lib/assets/google.webp';
	import { socialNames, type SocialProvider } from '#lib/shared/socialProviders.ts';
	import { authClient, failureMessage, socialFailureMessage } from './authClient';
	import { rememberGoogle } from './googleBanner';
	import { nextAddress } from './nextAddress';
	import Notice from './Notice.svelte';

	interface Props {
		providers: SocialProvider[];
	}

	let { providers }: Props = $props();

	let ready = $state(false);
	let pending = $state(false);
	let problem = $state('');

	onMount(() => {
		problem = socialFailureMessage(page.url.searchParams.get('error'));
		ready = true;
	});

	async function signIn(provider: SocialProvider): Promise<void> {
		pending = true;
		problem = '';
		if (provider === 'google') rememberGoogle();
		const { error } = await authClient.signIn.social({
			provider,
			callbackURL: nextAddress(page.url.searchParams),
			newUserCallbackURL: '/settings?welcome',
			errorCallbackURL: '/sign-in'
		});
		if (error) {
			problem = failureMessage(error);
			pending = false;
		}
	}
</script>

{#if providers.length > 0}
	<div class="mt-6 mb-4 flex items-center gap-3 text-sm text-muted">
		<span class="h-px grow bg-white/12"></span>
		or continue with
		<span class="h-px grow bg-white/12"></span>
	</div>
	<div class="flex justify-center gap-3">
		{#each providers as provider (provider)}
			<!-- Background and logo as Google asks for on dark buttons -->
			<button
				type="button"
				class="glow press grid size-14 cursor-pointer place-items-center rounded-lg border border-[#8e918f]/60 bg-[#131314] hover:border-white disabled:cursor-not-allowed disabled:opacity-50"
				aria-label="Continue with {socialNames[provider]}"
				title="Continue with {socialNames[provider]}"
				disabled={!ready || pending}
				onclick={() => signIn(provider)}
			>
				{#if provider === 'google'}
					<img src={googleLogo} alt="" width="32" height="32" />
				{:else if provider === 'facebook'}
					<FacebookLogoIcon size={32} weight="fill" color="#0866ff" />
				{:else}
					<GithubLogoIcon size={32} weight="fill" color="#fff" />
				{/if}
			</button>
		{/each}
	</div>
{/if}
{#if problem}
	<div class="mt-4"><Notice kind="error">{problem}</Notice></div>
{/if}
