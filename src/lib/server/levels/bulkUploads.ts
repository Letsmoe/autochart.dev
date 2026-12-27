/** Accounts that publish without the limits on uploads, also through the API. Only full admins choose them. */
import { surql, type Surreal } from 'surrealdb';
import { assertAdmin } from '#lib/server/auth/guards.ts';
import { queryFirst, type Queryable } from '#lib/server/db/client.ts';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { userRecord } from './levelRecords';

export async function mayUploadInBulk(database: Queryable, userId: string): Promise<boolean> {
	const account = await queryFirst<{ bulkUploads?: boolean }>(
		database,
		surql`SELECT bulkUploads FROM ${userRecord(userId)}`
	);
	return account?.bulkUploads === true;
}

/** `decision.targetId` is the account. */
export async function setBulkUploads(
	surreal: Surreal,
	decision: Decision,
	isAllowed: boolean
): Promise<void> {
	assertAdmin(decision.admin);
	const account = await queryFirst<{ name: string }>(
		surreal,
		surql`UPDATE ${userRecord(decision.targetId)} SET bulkUploads = ${isAllowed}`
	);
	if (!account) throw new RequestError(404, 'There is no such account.');
	let action = 'stop bulk uploads';
	if (isAllowed) action = 'allow bulk uploads';
	await surreal.query(logDecision(decision, action, account.name));
}
