<!--
	@component Reports as a list: open ones with the buttons to act on what they are about or to dismiss the report,
	settled ones with what was decided and the button to reopen them.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/index.ts';
	import { reportReasons, type ReportEntry, type ReportOutcome } from '#lib/shared/catalogue.ts';
	import {
		concernsThemselves,
		holdsPermission,
		reportDecisionRights,
		type Permission
	} from '#lib/shared/permissions.ts';
	import { formatDate } from './formatting';
	import ModerationButtons from './ModerationButtons.svelte';
	import ProfileModerationButtons from './ProfileModerationButtons.svelte';

	interface Props {
		reports: ReportEntry[];
		settled?: boolean;
		viewer: { id: string; role: string; permissions?: Permission[] } | undefined;
	}

	let { reports, settled = false, viewer }: Props = $props();

	/** Whether there are buttons for what a report is about. */
	function mayDecideOn({ kind, subjectState }: ReportEntry): boolean {
		return subjectState !== undefined && holdsPermission(viewer, reportDecisionRights[kind]);
	}

	const outcomeNames: Record<ReportOutcome, string> = {
		dismissed: 'Dismissed',
		hidden: 'Hidden',
		removed: 'Removed',
		visible: 'Restored',
		pictureRemoved: 'Picture removed',
		bioRemoved: 'Bio removed',
		deleted: 'Deleted by its owner'
	};

	function addressOf({ kind, subjectId }: ReportEntry): string {
		if (kind === 'profile') return resolve(`users/${subjectId}`);
		return resolve(`${kind}s/${subjectId}`);
	}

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

{#snippet accountLink(report: ReportEntry)}
	{#if holdsPermission(viewer, 'suspensions')}
		<p class="text-sm">
			<a href={resolve(`admin/accounts/${report.subjectId}`)} class="text-link">
				The account, to suspend it for its name
			</a>
		</p>
	{/if}
{/snippet}

{#if reports.length === 0}
	<p class="text-muted">{settled ? 'No settled reports.' : 'No open reports.'}</p>
{/if}
<ul class="flex flex-col gap-4">
	{#each reports as report (report.id)}
		<li class="panel flex flex-col gap-3">
			<h3 class="text-base">
				{#if report.subjectState}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in `addressOf` -->
					<a href={addressOf(report)} class="text-link">{report.subjectTitle}</a>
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
			{#if concernsThemselves(viewer, report.subjectOwnerId)}
				<p class="text-sm text-muted">This is about you, so somebody else has to decide.</p>
			{:else}
				{#if !settled && report.kind === 'profile' && mayDecideOn(report)}
					<ProfileModerationButtons targetId={report.subjectId} />
				{:else if !settled && report.subjectState && mayDecideOn(report)}
					<ModerationButtons
						state={report.subjectState}
						action="?/moderate"
						targetId={report.subjectId}
						kind={report.kind}
					/>
				{/if}
				{#if !settled && report.kind === 'profile' && report.subjectState}
					{@render accountLink(report)}
				{/if}
				{#if !settled}
					{@render reportForm(report, '?/dismiss', 'Dismiss report')}
				{:else if report.subjectState}
					{@render reportForm(report, '?/reopen', 'Reopen report')}
				{/if}
			{/if}
		</li>
	{/each}
</ul>
