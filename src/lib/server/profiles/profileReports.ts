/** Reports visitors send about profiles. */
import { surql } from 'surrealdb';
import type { Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import type { NewReport } from '#lib/server/moderation/reports.ts';

export async function createProfileReport(
	database: Queryable,
	account: { id: string; name: string },
	report: NewReport,
	reporterId: string | undefined
): Promise<void> {
	const content = {
		...report,
		account: userRecord(account.id),
		accountTitle: account.name,
		reporter: reporterId && userRecord(reporterId)
	};
	await database.query(surql`CREATE profileReport CONTENT ${content}`);
}
