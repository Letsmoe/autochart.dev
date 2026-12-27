/** Who runs the site and what each of them may do. */
import { surql, type BoundQuery, type Surreal } from 'surrealdb';
import { assertAdmin, type SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import {
	completePermissions,
	permissions as permissionTexts,
	roleLabels,
	roles,
	type Permission,
	type Role
} from '#lib/shared/permissions.ts';

export interface TeamMember {
	id: string;
	name: string;
	role: Role;
	permissions: Permission[];
	/** A suspended account has no rights until the suspension ends. */
	suspended: boolean;
}

/** As it comes from a form. */
export interface RoleChoice {
	role: string;
	permissions: string[];
	/** Needed to make someone a full admin. */
	confirmed: boolean;
}

interface Assignment {
	role: Role;
	permissions: Permission[];
}

type MemberRow = Omit<TeamMember, 'permissions'> & { permissions?: string[] };

/** One change after another, so that two admins cannot take the rights from each other at once. */
const withRoleLock = createLock();

/** Read with every request, so that a right ends the moment it is taken away. */
export async function permissionsOf(database: Queryable, userId: string): Promise<Permission[]> {
	const found = await queryFirst<{ permissions?: string[] }>(
		database,
		surql`SELECT permissions FROM ${userRecord(userId)} WHERE role = 'moderator'`
	);
	return completePermissions(found?.permissions || []);
}

/** Admins first. */
export async function listTeam(database: Queryable): Promise<TeamMember[]> {
	const rows = await queryRows<MemberRow>(
		database,
		surql`SELECT record::id(id) AS id, name, role, permissions, suspended FROM user
			WHERE role IN ['admin', 'moderator'] ORDER BY role, name`
	);
	return rows.map((row) => ({ ...row, permissions: completePermissions(row.permissions || []) }));
}

function parseAssignment({ role, permissions, confirmed }: RoleChoice): Assignment {
	const known = roles.find((candidate) => candidate === role);
	if (!known) throw new RequestError(400, 'Choose a role.');
	if (known === 'admin' && !confirmed) {
		throw new RequestError(400, 'Confirm that this account gets every right.');
	}
	if (known !== 'moderator') return { role: known, permissions: [] };
	const complete = completePermissions(permissions);
	if (complete.length === 0) throw new RequestError(400, 'Choose at least one right.');
	return { role: known, permissions: complete };
}

/** Read again, since the role may have been taken while this change waited its turn. */
async function assertStillAdmin(database: Queryable, actor: SessionUser): Promise<void> {
	assertAdmin(actor);
	const stored = await queryFirst<{ role: string; suspended: boolean }>(
		database,
		surql`SELECT role, suspended FROM ${userRecord(actor.id)}`
	);
	assertAdmin({ ...actor, role: stored?.role || 'user', suspended: stored?.suspended === true });
}

function roleUpdate(userId: string, { role, permissions }: Assignment): BoundQuery {
	const record = userRecord(userId);
	if (role !== 'moderator') {
		return surql`UPDATE ${record} SET role = ${role}, permissions = NONE`;
	}
	return surql`UPDATE ${record} SET role = ${role}, permissions = ${permissions}`;
}

function describeAssignment({ role, permissions }: Assignment): string {
	if (role !== 'moderator') return roleLabels[role];
	const names = permissions.map((permission) => permissionTexts[permission].label);
	return `${roleLabels[role]}: ${names.join(', ')}`;
}

async function changeRole(surreal: Surreal, decision: Decision, choice: RoleChoice): Promise<void> {
	await assertStillAdmin(surreal, decision.admin);
	const { targetId, admin } = decision;
	if (targetId === admin.id) throw new RequestError(403, 'Nobody changes their own role.');
	const assignment = parseAssignment(choice);
	const account = await queryFirst<{ name: string; suspended: boolean }>(
		surreal,
		surql`SELECT name, suspended FROM ${userRecord(targetId)}`
	);
	if (!account) throw new RequestError(404, 'There is no such account.');
	if (account.suspended && assignment.role !== 'user') {
		throw new RequestError(409, 'A suspended account cannot become staff.');
	}
	const note = describeAssignment(assignment);
	await surreal.query(roleUpdate(targetId, assignment));
	await surreal.query(logDecision({ ...decision, note }, 'change role', account.name));
}

/** Gives the account `decision.targetId` a role and, for limited rights, its rights. Throws RequestError. */
export function setRole(surreal: Surreal, decision: Decision, choice: RoleChoice): Promise<void> {
	return withRoleLock(() => changeRole(surreal, decision, choice));
}
