<!-- @component Buttons for signing in or joining through the services the site has keys for. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/index.ts';
	import { socialNames, type SocialProvider } from '#lib/shared/socialProviders.ts';
	import { authClient, failureMessage, socialFailureMessage } from './authClient';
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

{#if problem}
	<div class="mb-4"><Notice kind="error">{problem}</Notice></div>
{/if}
{#if providers.length > 0}
	<div class="mb-4 flex flex-col gap-2">
		{#each providers as provider (provider)}
			<Button variant="secondary" disabled={!ready || pending} onclick={() => signIn(provider)}>
				Continue with {socialNames[provider]}
			</Button>
		{/each}
	</div>
	<p class="mb-4 text-center text-sm text-muted">or with your mail address</p>
{/if}
