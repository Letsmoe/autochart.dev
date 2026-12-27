import { surql, type Surreal } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';

const passwordProvider = 'credential';

/** False for users who only ever signed in through another service. */
export async function hasPassword(surreal: Surreal, userId: string): Promise<boolean> {
	const providers = await queryRows<string>(
		surreal,
		surql`SELECT VALUE providerId FROM account WHERE userId = ${userId}`
	);
	return providers.includes(passwordProvider);
}
