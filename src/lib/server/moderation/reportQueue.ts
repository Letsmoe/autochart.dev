/** The moderators' queue of reports about levels, unfinished levels, sabers, shapes, patterns, stages, profiles and playlists, and the settled ones. */
import { BoundQuery, RecordId, surql, type DateTime } from 'surrealdb';
import { assertImpartial } from '#lib/server/auth/guards.ts';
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
	subject: 'level' | 'openLevel' | 'saber' | 'pattern' | 'stage' | 'account' | 'playlist';
	kind: ReportKind;
	/** SurrealQL for the state of what was reported, none once it is gone. */
	subjectState: string;
	/** SurrealQL for the id of the account it belongs to, none once it is gone. */
	subjectOwner: string;
}

const levelReports: ReportTable = {
	name: 'report',
	subject: 'level',
	kind: 'level',
	subjectState: 'level.moderation',
	subjectOwner: 'IF level.owner != NONE { record::id(level.owner) }'
};
const openLevelReports: ReportTable = {
	name: 'openLevelReport',
	subject: 'openLevel',
	kind: 'openLevel',
	subjectState: 'openLevel.moderation',
	subjectOwner: 'IF openLevel.owner != NONE { record::id(openLevel.owner) }'
};
const saberReports: ReportTable = {
	name: 'saberReport',
	subject: 'saber',
	kind: 'saber',
	subjectState: 'saber.moderation',
	subjectOwner: 'IF saber.owner != NONE { record::id(saber.owner) }'
};
const patternReports: ReportTable = {
	name: 'patternReport',
	subject: 'pattern',
	kind: 'pattern',
	subjectState: 'pattern.moderation',
	subjectOwner: 'IF pattern.owner != NONE { record::id(pattern.owner) }'
};
const stageReports: ReportTable = {
	name: 'stageReport',
	subject: 'stage',
	kind: 'stage',
	subjectState: 'stage.moderation',
	subjectOwner: 'IF stage.owner != NONE { record::id(stage.owner) }'
};
/** A profile is not hidden as a whole, so it counts as visible while its account exists. */
const profileReports: ReportTable = {
	name: 'profileReport',
	subject: 'account',
	kind: 'profile',
	subjectState: "IF account.name != NONE { 'visible' }",
	subjectOwner: 'record::id(account)'
};
const playlistReports: ReportTable = {
	name: 'playlistReport',
	subject: 'playlist',
	kind: 'playlist',
	subjectState: 'playlist.moderation',
	subjectOwner: 'IF playlist.owner != NONE { record::id(playlist.owner) }'
};
const allReports = [
	levelReports,
	openLevelReports,
	saberReports,
	patternReports,
	stageReports,
	profileReports,
	playlistReports
];
export const reportTableNames = allReports.map(({ name }) => name);
const tables: Record<ReportKind, ReportTable> = {
	level: levelReports,
	openLevel: openLevelReports,
	saber: saberReports,
	shape: saberReports,
	pattern: patternReports,
	stage: stageReports,
	profile: profileReports,
	playlist: playlistReports
};
const openReportsShown = 100;
export const settledReportsPerPage = 30;
const lastPage = 500;

function toEntry(row: ReportRow, table: ReportTable): ReportEntry {
	const entry: ReportEntry = {
		id: row.id,
		kind: row.kind || table.kind,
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
	if (row.subjectOwnerId) entry.subjectOwnerId = row.subjectOwnerId;
	return entry;
}

async function readReports(
	database: Queryable,
	table: ReportTable,
	condition: BoundQuery
): Promise<ReportEntry[]> {
	const { name, subject, subjectState, subjectOwner } = table;
	const query = new BoundQuery(
		`SELECT *, record::id(id) AS id, record::id(${subject}) AS subjectId,
			${subject}Title AS subjectTitle, ${subjectState} AS subjectState,
			${subjectOwner} AS subjectOwnerId, reporter.name AS reporterName FROM ${name} `
	);
	const rows = await queryRows<ReportRow>(database, query.append(condition));
	return rows.map((row) => toEntry(row, table));
}

async function readAllReports(
	database: Queryable,
	condition: () => BoundQuery
): Promise<ReportEntry[]> {
	const lists = [];
	for (const table of allReports) {
		lists.push(await readReports(database, table, condition()));
	}
	return lists.flat();
}

/** Oldest first. */
export async function listOpenReports(database: Queryable): Promise<ReportEntry[]> {
	const condition = () =>
		surql`WHERE status = 'open' ORDER BY createdAt ASC LIMIT ${openReportsShown}`;
	const reports = await readAllReports(database, condition);
	return reports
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
	const reports = (await readAllReports(database, condition)).sort((first, second) =>
		String(second.resolvedAt).localeCompare(String(first.resolvedAt))
	);
	return { reports: reports.slice(start, end), hasMore: reports.length > end };
}

async function assertNotAboutThem(
	database: Queryable,
	decision: Decision,
	{ subjectOwner }: ReportTable,
	report: RecordId
): Promise<void> {
	const query = new BoundQuery(`SELECT ${subjectOwner} AS owner FROM `).append(surql`${report}`);
	const found = await queryFirst<{ owner?: string }>(database, query);
	assertImpartial(decision.admin, found?.owner);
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
	await assertNotAboutThem(database, decision, tables[kind], report);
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
