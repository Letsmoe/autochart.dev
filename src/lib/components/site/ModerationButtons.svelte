<!-- @component A moderator's buttons to hide, remove or restore a level, saber or shape, with the reason for its owner and the log. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button, Field } from '#lib/components/ui/index.ts';
	import { kindNames, type ModerationState, type ReportKind } from '#lib/shared/catalogue.ts';

	interface Props {
		state: ModerationState;
		action: string;
		/** Sent as `targetId`; left out where the action takes it from the page's address. */
		targetId?: string;
		kind?: ReportKind;
	}

	let { state, action, targetId, kind = 'level' }: Props = $props();
</script>

<form method="post" {action} class="flex flex-col gap-3" {@attach enhance()}>
	<input type="hidden" name="kind" value={kind} />
	{#if targetId}
		<input type="hidden" name="targetId" value={targetId} />
	{/if}
	<Field label="Reason, mailed to the owner" name="note" maxlength={1000} />
	<div class="flex flex-wrap gap-2">
		{#if state !== 'hidden'}
			<Button type="submit" variant="secondary" size="small" name="state" value="hidden">
				Hide {kindNames[kind]}
			</Button>
		{/if}
		{#if state !== 'removed'}
			<Button type="submit" variant="danger" size="small" name="state" value="removed">
				Remove {kindNames[kind]}
			</Button>
		{/if}
		{#if state !== 'visible'}
			<Button type="submit" size="small" name="state" value="visible">
				Restore {kindNames[kind]}
			</Button>
		{/if}
	</div>
</form>
