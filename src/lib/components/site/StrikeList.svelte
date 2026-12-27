<!-- @component An account's strikes: how many of the allowed ones count, and what each was for. -->
<script lang="ts" module>
	export interface StrikesData {
		limit: number;
		days: number;
		list: {
			/** Missing for one that comes from a copyright notice. */
			id?: string;
			reason: string;
			createdAt: string;
			revoked: boolean;
			counts: boolean;
		}[];
	}
</script>

<script lang="ts">
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import type { Snippet } from 'svelte';
	import { formatDate } from './formatting';

	interface Props {
		strikes: StrikesData;
		/** Beside a strike that a moderator gave and that counts. Gets its id. */
		action?: Snippet<[string]>;
	}

	let { strikes, action }: Props = $props();

	let counting = $derived(strikes.list.filter((strike) => strike.counts).length);
	let places = $derived(Array.from({ length: strikes.limit }, (_, index) => index < counting));

	function stateOf(strike: StrikesData['list'][number]): string {
		if (strike.revoked) return 'taken back';
		if (!strike.counts) return 'no longer counts';
		return 'counts';
	}
</script>

<div class="mb-3 flex items-center gap-3">
	<span class="flex gap-1.5" aria-hidden="true">
		{#each places as filled, index (index)}
			<span
				class={[
					'grid size-9 place-items-center rounded-lg',
					filled ? 'note note-red' : 'border border-line text-line'
				]}
			>
				<XIcon weight="bold" class="size-5" />
			</span>
		{/each}
	</span>
	<p class="text-sm">
		<strong>{counting} of {strikes.limit}</strong>
		<span class="block text-muted">Each counts for {strikes.days} days.</span>
	</p>
</div>
<ul class="flex flex-col text-sm">
	{#each strikes.list as strike, index (index)}
		<li class="flex flex-wrap items-start gap-3 border-t border-white/8 py-2">
			<div class={['min-w-0 flex-1 break-words', !strike.counts && 'text-muted']}>
				<p>{strike.reason}</p>
				<p class="text-muted">{formatDate(strike.createdAt)} UTC · {stateOf(strike)}</p>
			</div>
			{#if strike.id && strike.counts}
				{@render action?.(strike.id)}
			{/if}
		</li>
	{/each}
</ul>
