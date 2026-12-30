<!-- @component What a moderator does with an entry: one choice, a ready-made message to change, and the log. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button, Field, showToast, type ButtonVariant } from '#lib/components/ui/index.ts';
	import {
		messageLength,
		templatesFor,
		type MessageTemplate,
		type ReviewChoice
	} from '#lib/shared/rankings/moderatorMessages.ts';
	import type { VerificationEntry } from '#lib/shared/rankings/verification.ts';

	interface Props {
		entry: VerificationEntry;
		title: string;
		/** Who gets the message. */
		addressee: string;
		actionAddress: (name: string) => string;
	}

	let { entry, title, addressee, actionAddress }: Props = $props();

	const chartLabels = { confirmed: 'Approve', rejected: 'No groove' };
	const playLabels = { confirmed: 'Confirm', rejected: 'Remove' };
	const actionNames: Record<ReviewChoice, string> = {
		confirmed: 'decide',
		rejected: 'decide',
		postponed: 'decide',
		undo: 'undo',
		message: 'message'
	};

	let labels = $derived.by(() => {
		let own = playLabels;
		if (entry.kind === 'chart') own = chartLabels;
		return { ...own, postponed: 'Later', message: 'Only write', undo: 'Back to waiting' };
	});
	let choices = $derived.by((): ReviewChoice[] => {
		if (entry.state === 'waiting') return ['confirmed', 'rejected', 'postponed', 'message'];
		if (entry.state === 'postponed') return ['confirmed', 'rejected', 'undo', 'message'];
		return ['undo', 'message'];
	});

	let flags = $derived.by(() => {
		if (entry.kind === 'chart') return [];
		return entry.play.flags;
	});
	let choice = $state<ReviewChoice>();
	let message = $state('');
	let note = $state('');
	let templates = $derived.by(() => {
		if (choice === undefined) return [];
		return templatesFor(entry.kind, choice, title, flags);
	});
	let submitLabel = $derived.by(() => {
		if (choice === undefined) return '';
		if (choice === 'message') return 'Send message';
		if (message.trim() === '') return `${labels[choice]} without a message`;
		return `${labels[choice]} and send`;
	});

	let submitVariant = $derived.by((): ButtonVariant => {
		if (choice === 'rejected') return 'danger';
		return 'primary';
	});

	function write(template: MessageTemplate): void {
		message = template.text;
		note = template.note;
	}

	function choose(next: ReviewChoice): void {
		choice = next;
		write(templatesFor(entry.kind, next, title, flags)[0]);
	}

	function reportSent() {
		const hadMessage = message.trim() !== '';
		return async ({
			result,
			update
		}: {
			result: { type: string };
			update: () => Promise<void>;
		}) => {
			await update();
			if (result.type !== 'success') return;
			choice = undefined;
			if (hadMessage) showToast(`Sent to ${addressee}.`, 'success');
		};
	}
</script>

<div role="group" aria-label="Decision" class="flex shrink-0 flex-wrap gap-1.5">
	{#each choices as option (option)}
		<button
			type="button"
			aria-pressed={choice === option}
			class={[
				'menu-text glow press min-h-9 grow cursor-pointer rounded-md border border-line bg-raised/60 px-2 pt-0.5 text-lg',
				'text-muted hover:text-ink aria-pressed:border-hand-right aria-pressed:bg-hand-right-strong/60 aria-pressed:text-ink'
			]}
			onclick={() => choose(option)}
		>
			{labels[option]}
		</button>
	{/each}
</div>
{#if choice !== undefined}
	<form
		method="post"
		action={actionAddress(actionNames[choice])}
		class="flex flex-col gap-2 fit:min-h-66 fit:flex-1"
		{@attach enhance(reportSent)}
	>
		<input type="hidden" name="targetId" value={entry.id} />
		<input type="hidden" name="seenState" value={entry.state} />
		<input type="hidden" name="state" value={choice} />
		<div role="group" aria-label="Ready-made messages" class="flex flex-wrap gap-1.5">
			{#each templates as template (template.label)}
				<button
					type="button"
					aria-pressed={message === template.text}
					class="cursor-pointer rounded-full border border-line px-2.5 py-0.5 text-sm text-muted hover:text-ink aria-pressed:border-hand-right aria-pressed:text-ink"
					onclick={() => write(template)}
				>
					{template.label}
				</button>
			{/each}
			{#if choice !== 'message'}
				<button
					type="button"
					aria-pressed={message === ''}
					class="cursor-pointer rounded-full border border-line px-2.5 py-0.5 text-sm text-muted hover:text-ink aria-pressed:border-hand-right aria-pressed:text-ink"
					onclick={() => (message = '')}
				>
					None
				</button>
			{/if}
		</div>
		<Field
			label="Message to {addressee}"
			name="message"
			multiline
			rows={5}
			class="fit:max-h-80 fit:min-h-28 fit:flex-1 [&>textarea]:flex-1 [&>textarea]:text-sm"
			maxlength={messageLength}
			required={choice === 'message'}
			bind:value={message}
		/>
		{#if choice !== 'message'}
			<Field label="Reason, for the log" name="note" maxlength={1000} required bind:value={note} />
		{/if}
		<Button type="submit" size="small" class="self-start" variant={submitVariant}>
			{submitLabel}
		</Button>
	</form>
{/if}
