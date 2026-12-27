<!--
	@component Reports as a list: open ones with the buttons to act on what they are about or to dismiss the report,
	settled ones with what was decided and the button to reopen them.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/index.ts';
	import { reportReasons, type ReportEntry, type ReportOutcome } from '#lib/shared/catalogue.ts';
	import { formatDate } from './formatting';
	import ModerationButtons from './ModerationButtons.svelte';

	interface Props {
		reports: ReportEntry[];
		settled?: boolean;
	}

	let { reports, settled = false }: Props = $props();

	const outcomeNames: Record<ReportOutcome, string> = {
		dismissed: 'Dismissed',
		hidden: 'Hidden',
		removed: 'Removed',
		visible: 'Restored',
		deleted: 'Deleted by its owner'
	};

	function outcomeOf({ outcome, decidedBy }: ReportEntry): string {
		if (outcome === undefined) return 'Settled';
		if (decidedBy === undefined) return outcomeNames[outcome];
		return `${outcomeNames[outcome]} by ${decidedBy}`;
	}
</script>

{#snippet reportForm(report: ReportEntry, action: string, label: string)}
	<form method="post" {action} {@attach enhance()}>
		<input type="hidden" name="kind" value={report.kind} />
		<input type="hidden" name="targetId" value={report.id} />
		<Button type="submit" variant={settled ? 'secondary' : 'ghost'} size="small">{label}</Button>
	</form>
{/snippet}

{#if reports.length === 0}
	<p class="text-muted">{settled ? 'No settled reports.' : 'No open reports.'}</p>
{/if}
<ul class="flex flex-col gap-4">
	{#each reports as report (report.id)}
		<li class="panel flex flex-col gap-3">
			<h3 class="text-base">
				{#if report.subjectState}
					<a href={resolve(`${report.kind}s/${report.subjectId}`)} class="text-link">
						{report.subjectTitle}
					</a>
				{:else}
					{report.subjectTitle}
				{/if}
				{#if report.kind !== 'level'}<span class="text-muted">· {report.kind}</span>{/if}
			</h3>
			<p class="font-semibold">{reportReasons[report.reason]}</p>
			{#if report.details}
				<p class="break-words whitespace-pre-line">{report.details}</p>
			{/if}
			<p class="text-sm text-muted">
				{formatDate(report.createdAt)} UTC
				{#if report.reporterName}· from {report.reporterName}{/if}
				{#if report.contactAddress}· {report.contactAddress}{/if}
			</p>
			{#if report.resolvedAt}
				<p class="text-sm">
					{outcomeOf(report)}
					<span class="text-muted">· {formatDate(report.resolvedAt)} UTC</span>
				</p>
			{/if}
			{#if !report.subjectState}
				<p class="text-sm text-muted">This {report.kind} does not exist any more.</p>
			{/if}
			{#if !settled && report.subjectState}
				<ModerationButtons
					state={report.subjectState}
					action="?/moderate"
					targetId={report.subjectId}
					kind={report.kind}
				/>
			{/if}
			{#if !settled}
				{@render reportForm(report, '?/dismiss', 'Dismiss report')}
			{:else if report.subjectState}
				{@render reportForm(report, '?/reopen', 'Reopen report')}
			{/if}
		</li>
	{/each}
</ul>
