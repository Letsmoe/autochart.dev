/** Reports visitors send about levels. */
import { formText } from '#lib/shared/formText.ts';
import { surql } from 'surrealdb';
import type { Queryable } from '#lib/server/db/client.ts';
import { levelRecord, userRecord, type LevelRow } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { reportDetailsLength, reportReasons, type ReportReason } from '#lib/shared/catalogue.ts';

export interface NewReport {
	reason: ReportReason;
	details: string;
	contactAddress: string | undefined;
}

function parseContactAddress(form: FormData): string | undefined {
	const address = formText(form, 'contactAddress').trim();
	if (!address) return undefined;
	if (address.length > 200 || !address.includes('@')) {
		throw new RequestError(400, 'That does not look like a mail address.');
	}
	return address;
}

export function parseReport(form: FormData): NewReport {
	const reason = formText(form, 'reason') as ReportReason;
	if (!Object.hasOwn(reportReasons, reason)) {
		throw new RequestError(400, 'Choose a reason.');
	}
	const details = formText(form, 'details').trim();
	if (details.length > reportDetailsLength) {
		throw new RequestError(400, `Details may have ${reportDetailsLength} characters.`);
	}
	const contactAddress = parseContactAddress(form);
	return { reason, details, contactAddress };
}

export async function createReport(
	database: Queryable,
	level: LevelRow,
	report: NewReport,
	reporterId: string | undefined
): Promise<void> {
	const content = {
		...report,
		level: levelRecord(level.id),
		levelTitle: level.title,
		reporter: reporterId && userRecord(reporterId)
	};
	await database.query(surql`CREATE report CONTENT ${content}`);
}
