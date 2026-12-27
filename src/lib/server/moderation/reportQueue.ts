/** The moderators' queue of reports about levels, sabers and shapes, and the history of the settled ones. */
import { BoundQuery, RecordId, surql, type DateTime } from 'surrealdb';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { ReportEntry, ReportKind } from '#lib/shared/catalogue.ts';
import { logDecision, type Decision } from './moderation';

type ReportRow = Omit<ReportEntry, 'kind' | 'createdAt' | 'resolvedAt'> & {
	/** Only of reports about what is kept with sabers. */
	kind?: ReportKind;
	createdAt: unknown;
	resolvedAt?: DateTime;
};

/** Where reports are kept, and which field names what they are about. */
interface ReportTable {
	name: string;
	subject: 'level' | 'saber';
}

const levelReports: ReportTable = { name: 'report', subject: 'level' };
const saberReports: ReportTable = { name: 'saberReport', subject: 'saber' };
const tables: Record<ReportKind, ReportTable> = {
	level: levelReports,
	saber: saberReports,
	shape: saberReports
};
const openReportsShown = 100;
export const settledReportsPerPage = 30;
const lastPage = 500;

function toEntry(row: ReportRow, { subject }: ReportTable): ReportEntry {
	const entry: ReportEntry = {
		id: row.id,
		kind: row.kind || subject,
		subjectId: row.subjectId,
		subjectTitle: row.subjectTitle,
		subjectState: row.subjectState,
		reason: row.reason,
		details: row.details,
		contactAddress: row.contactAddress,
		reporterName: row.reporterName,
		createdAt: String(row.createdAt),
		outcome: row.outcome,
		decidedBy: row.decidedBy
	};
	if (row.resolvedAt) entry.resolvedAt = String(row.resolvedAt);
	return entry;
}

async function readReports(
	database: Queryable,
	table: ReportTable,
	condition: BoundQuery
): Promise<ReportEntry[]> {
	const { name, subject } = table;
	const query = new BoundQuery(
		`SELECT *, record::id(id) AS id, record::id(${subject}) AS subjectId,
			${subject}Title AS subjectTitle, ${subject}.moderation AS subjectState,
			reporter.name AS reporterName FROM ${name} `
	);
	const rows = await queryRows<ReportRow>(database, query.append(condition));
	return rows.map((row) => toEntry(row, table));
}

/** Oldest first. */
export async function listOpenReports(database: Queryable): Promise<ReportEntry[]> {
	const condition = () =>
		surql`WHERE status = 'open' ORDER BY createdAt ASC LIMIT ${openReportsShown}`;
	const levels = await readReports(database, levelReports, condition());
	const sabers = await readReports(database, saberReports, condition());
	return [...levels, ...sabers]
		.sort((first, second) => first.createdAt.localeCompare(second.createdAt))
		.slice(0, openReportsShown);
}

/** From the `page` of an address, counted from 0. */
export function parsePage(parameters: URLSearchParams): number {
	return Math.min(lastPage, Math.max(0, Math.floor(Number(parameters.get('page')) || 0)));
}

/** The last settled first. */
export async function listSettledReports(
	database: Queryable,
	page: number
): Promise<{ reports: ReportEntry[]; hasMore: boolean }> {
	const start = page * settledReportsPerPage;
	const end = start + settledReportsPerPage;
	const condition = () =>
		surql`WHERE status = 'resolved' ORDER BY resolvedAt DESC LIMIT ${end + 1}`;
	const levels = await readReports(database, levelReports, condition());
	const sabers = await readReports(database, saberReports, condition());
	const reports = [...levels, ...sabers].sort((first, second) =>
		String(second.resolvedAt).localeCompare(String(first.resolvedAt))
	);
	return { reports: reports.slice(start, end), hasMore: reports.length > end };
}

/** `change` has to return the report, or nothing if it is not in the state it can be changed from. */
async function changeReport(
	database: Queryable,
	decision: Decision,
	kind: ReportKind,
	{ change, action, refusal }: { change: BoundQuery; action: string; refusal: string }
): Promise<void> {
	const { name, subject } = tables[kind];
	const report = new RecordId(name, decision.targetId);
	const query = surql`UPDATE ${report} `.append(change).append(surql` RETURN AFTER`);
	const changed = await queryFirst<Record<string, string>>(database, query);
	if (!changed) throw new RequestError(409, refusal);
	await database.query(logDecision(decision, action, changed[`${subject}Title`]));
}

/** `decision.targetId` is the report. */
export function dismissReport(
	database: Queryable,
	decision: Decision,
	kind: ReportKind
): Promise<void> {
	return changeReport(database, decision, kind, {
		change: surql`SET status = 'resolved', resolvedAt = time::now(), outcome = 'dismissed',
			decidedBy = ${decision.admin.name} WHERE status = 'open'`,
		action: 'dismiss report',
		refusal: 'This report is not open any more.'
	});
}

/** Puts a settled report back into the queue. What was decided on the level or saber stays. */
export function reopenReport(
	database: Queryable,
	decision: Decision,
	kind: ReportKind
): Promise<void> {
	return changeReport(database, decision, kind, {
		change: surql`SET status = 'open', resolvedAt = NONE, outcome = NONE, decidedBy = NONE
			WHERE status = 'resolved'`,
		action: 'reopen report',
		refusal: 'This report is open already.'
	});
}
