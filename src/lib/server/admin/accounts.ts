/** Accounts as admins and moderators see them. */
import { surql, type DateTime } from 'surrealdb';
import { may, type SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';

interface AccountRow {
	id: string;
	name: string;
	email: string;
	role: string;
	emailVerified: boolean;
	suspended: boolean;
	suspendedBy?: 'strikes' | 'moderator';
	suspendedUntil?: DateTime;
	suspensionReason?: string;
	createdAt: DateTime;
}

/** Dates in ISO 8601. */
export type AdminAccount = Omit<AccountRow, 'createdAt' | 'suspendedUntil'> & {
	createdAt: string;
	suspendedUntil?: string;
};

/** What is left of an account for a viewer without the rights to all of it. */
export type ShownAccount = Omit<AdminAccount, 'email' | 'emailVerified'> & {
	email?: string;
	emailVerified?: boolean;
};

const mostShown = 50;

export function accountFor(viewer: SessionUser, account: AdminAccount): ShownAccount {
	const shown: ShownAccount = { ...account };
	if (!may(viewer, 'addresses')) {
		delete shown.email;
		delete shown.emailVerified;
	}
	if (!may(viewer, 'suspensions')) {
		delete shown.suspendedBy;
		delete shown.suspendedUntil;
		delete shown.suspensionReason;
	}
	return shown;
}

function toAccount({ createdAt, suspendedUntil, ...row }: AccountRow): AdminAccount {
	return {
		...row,
		createdAt: createdAt.toISOString(),
		suspendedUntil: suspendedUntil?.toISOString()
	};
}

/** By a part of the name or, if wanted, the mail address; the newest ones without a search. */
export async function findAccounts(
	database: Queryable,
	search: string,
	onlySuspended: boolean,
	{ searchesAddresses } = { searchesAddresses: true }
): Promise<AdminAccount[]> {
	const term = search.trim().toLowerCase();
	const query = surql`SELECT record::id(id) AS id, name, email, role, emailVerified, suspended,
		suspendedBy, suspendedUntil, suspensionReason, createdAt FROM user WHERE
		(string::lowercase(name) CONTAINS ${term}
			OR (${searchesAddresses} AND string::lowercase(email) CONTAINS ${term}))`;
	if (onlySuspended) query.append(surql` AND suspended = true`);
	query.append(surql` ORDER BY createdAt DESC LIMIT ${mostShown}`);
	const rows = await queryRows<AccountRow>(database, query);
	return rows.map(toAccount);
}

export async function findAdminAccount(
	database: Queryable,
	id: string
): Promise<AdminAccount | undefined> {
	const row = await queryFirst<AccountRow>(
		database,
		surql`SELECT record::id(id) AS id, name, email, role, emailVerified, suspended,
			suspendedBy, suspendedUntil, suspensionReason, createdAt FROM ${userRecord(id)}`
	);
	return row && toAccount(row);
}
