/** Reports visitors send about sabers and shapes. */
import { surql } from 'surrealdb';
import type { Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import type { NewReport } from '#lib/server/moderation/reports.ts';
import { saberRecord, type SaberRow } from './saberRecords';

export async function createSaberReport(
	database: Queryable,
	saber: SaberRow,
	report: NewReport,
	reporterId: string | undefined
): Promise<void> {
	const content = {
		...report,
		kind: saber.kind,
		saber: saberRecord(saber.id),
		saberTitle: saber.title,
		reporter: reporterId && userRecord(reporterId)
	};
	await database.query(surql`CREATE saberReport CONTENT ${content}`);
}
