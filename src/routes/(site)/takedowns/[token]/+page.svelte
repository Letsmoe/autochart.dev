<!-- @component A notice as seen through a mailed link, with what the link's holder may do now. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import CounterNoticeForm from '#lib/components/site/CounterNoticeForm.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { noticeStatusName } from '#lib/components/site/takedownNames.ts';
	import { Button, Field } from '#lib/components/ui/index.ts';
	import { kindNames } from '#lib/shared/catalogue.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PageTitle
	title="Takedown notice"
	intro="About the {kindNames[data.notice.kind]} “{data.notice.levelTitle}”."
/>

<div class="fills grid grid-cols-1">
	<div class="scroll-box flex max-w-2xl flex-col gap-4">
		{#if form && 'done' in form}
			<Notice kind="success">{form.done}</Notice>
		{/if}
		{#if form && 'message' in form}
			<Notice kind="error">{form.message}</Notice>
		{/if}

		<dl class="panel reading grid gap-2">
			<dt class="font-semibold">State</dt>
			<dd>{noticeStatusName(data.notice.status, data.notice.kind)}</dd>
			<dt class="font-semibold">Sender</dt>
			<dd>{data.notice.claimantName}</dd>
			<dt class="font-semibold">Work</dt>
			<dd class="break-words whitespace-pre-line">{data.notice.work}</dd>
			<dt class="font-semibold">Reason</dt>
			<dd class="break-words whitespace-pre-line">{data.notice.reason}</dd>
		</dl>

		{#if data.options.confirm}
			<form method="post" action="?/confirm" {@attach enhance()}>
				<Button type="submit">Confirm notice</Button>
			</form>
		{/if}
		{#if data.options.counter}
			<CounterNoticeForm statements={data.statements} />
		{/if}
		{#if data.options.reportCourtAction}
			<form
				method="post"
				action="?/court"
				class="panel reading flex flex-col gap-4"
				{@attach enhance()}
			>
				<h2 class="text-lg font-bold">Report a court action</h2>
				<Field
					label="Court, file number and date"
					name="court"
					multiline
					hint="Only an action seeking a court order to restrain the uploader keeps the {kindNames[
						data.notice.kind
					]} down."
					maxlength={2000}
					required
				/>
				<Button type="submit">Report court action</Button>
			</form>
		{/if}
		{#if data.options.complain}
			<form
				method="post"
				action="?/complain"
				class="panel reading flex flex-col gap-4"
				{@attach enhance()}
			>
				<h2 class="text-lg font-bold">Object to a decision</h2>
				<Field label="Your objection" name="objection" multiline maxlength={2000} required />
				<Button type="submit" variant="secondary">Send objection</Button>
			</form>
		{/if}
		{#if data.options.withdraw}
			<form method="post" action="?/withdraw" {@attach enhance()}>
				<Button type="submit" variant="danger">Withdraw notice</Button>
			</form>
		{/if}
	</div>
</div>
