/** What pages show of the visitor, such as in the header. */
import type { Permission } from '#lib/shared/permissions.ts';

export interface Visitor {
	id: string;
	name: string;
	email: string;
	role: string;
	/** Of a moderator. */
	permissions?: Permission[];
}

/** Undefined without an account. Leaves out what else a session holds, since this goes to the browser. */
export function visitorOf({ user }: App.Locals): Visitor | undefined {
	if (user === undefined) return undefined;
	const { id, name, email, role, permissions } = user;
	return { id, name, email, role, permissions };
}
