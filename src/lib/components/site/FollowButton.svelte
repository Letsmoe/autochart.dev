<!-- @component Following a mapper, and stopping. -->
<script lang="ts">
	import BellRingingIcon from 'phosphor-svelte/lib/BellRingingIcon';
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import { Button } from '#lib/components/ui/index.ts';
	import type { FollowState } from '#lib/shared/following.ts';
	import { inviteToJoin, send } from './siteRequest';

	interface Props {
		mapperId: string;
		mapperName: string;
		isFollowed: boolean;
		signedIn: boolean;
		onchange?: (state: FollowState) => void;
	}

	let { mapperId, mapperName, isFollowed, signedIn, onchange }: Props = $props();

	/** Goes back to what the page says when that changes. */
	let followed = $derived(isFollowed);
	let isSending = $state(false);

	let label = $derived.by(() => {
		if (followed) return `Stop following ${mapperName}`;
		return `Follow ${mapperName}`;
	});

	let variant = $derived.by(() => {
		if (followed) return 'ghost' as const;
		return 'secondary' as const;
	});

	function method() {
		if (followed) return 'DELETE';
		return 'PUT';
	}

	async function toggle() {
		if (!signedIn) {
			inviteToJoin('Sign up to follow mappers.');
			return;
		}
		isSending = true;
		const response = await send(method(), `/api/follows/${mapperId}`);
		isSending = false;
		if (!response) return;
		const state = (await response.json()) as FollowState;
		followed = state.isFollowed;
		onchange?.(state);
	}
</script>

<Button size="small" {variant} disabled={isSending} aria-label={label} onclick={toggle}>
	{#if followed}
		<CheckIcon weight="bold" class="size-4" aria-hidden="true" />
		Following
	{:else}
		<BellRingingIcon weight="bold" class="size-4" aria-hidden="true" />
		Follow
	{/if}
</Button>
