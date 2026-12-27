/** What pages show of the visitor, such as in the header. */
export interface Visitor {
	id: string;
	name: string;
	email: string;
	role: string;
}

/** Undefined without an account. Leaves out what else a session holds, since this goes to the browser. */
export function visitorOf({ user }: App.Locals): Visitor | undefined {
	if (user === undefined) return undefined;
	const { id, name, email, role } = user;
	return { id, name, email, role };
}
