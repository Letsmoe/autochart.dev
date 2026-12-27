/**
 * Headsets linked to accounts. A headset shows a code, its owner enters it on the site while signed in, and the
 * headset gets a token for it. The token opens what the routes under `/api/v1/headset` offer and nothing else.
 * Only hashes of secrets are stored.
 */
import { randomBytes } from 'node:crypto';
import { RecordId, surql, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { hashContent } from '#lib/server/storage/blobStorage.ts';
import { headsetLimits, type LinkedHeadset } from '#lib/shared/headsets.ts';

/** Without letters and digits that look alike. There are 32, so every byte gives one with equal chance. */
const codeLetters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codeLength = 8;
export const linkMinutes = 10;

export interface StartedLink {
	code: string;
	/** What the headset asks with whether the code was entered. */
	secret: string;
}

export interface HeadsetOwner {
	id: string;
	name: string;
}

interface OwnerRow extends HeadsetOwner {
	suspended: boolean;
}

function newSecret(): string {
	return randomBytes(32).toString('hex');
}

function hashSecret(secret: string): string {
	return hashContent(new TextEncoder().encode(secret));
}

function newCode(): string {
	return [...randomBytes(codeLength)]
		.map((byte) => codeLetters[byte % codeLetters.length])
		.join('');
}

/** As it is stored, however it was typed. */
function plainCode(typed: string): string {
	return typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export class Headsets {
	constructor(private readonly surreal: Surreal) {}

	async startLink(): Promise<StartedLink> {
		const link = { code: newCode(), secret: newSecret() };
		const expiresAt = new Date(Date.now() + linkMinutes * 60_000);
		await this.surreal.query(
			surql`CREATE headsetLink CONTENT ${{ code: link.code, secretHash: hashSecret(link.secret), expiresAt }}`
		);
		return link;
	}

	/** The account's owner entered the code. */
	async approve(ownerId: string, typedCode: string): Promise<void> {
		const headsets = await this.list(ownerId);
		if (headsets.length >= headsetLimits.headsets) {
			throw new RequestError(
				409,
				`An account links up to ${headsetLimits.headsets} headsets. Unlink one first.`
			);
		}
		const link = await queryFirst(
			this.surreal,
			surql`UPDATE headsetLink SET owner = ${userRecord(ownerId)}
				WHERE code = ${plainCode(typedCode)} AND owner = NONE AND expiresAt > time::now()`
		);
		if (!link) {
			throw new RequestError(
				404,
				'No headset shows this code. A code works once and for 10 minutes.'
			);
		}
	}

	/** Resolves to the headset's token, once, or to undefined while nobody entered the code. */
	async claim(secret: string): Promise<{ token: string; owner: HeadsetOwner } | undefined> {
		const secretHash = hashSecret(secret);
		const approved = await queryFirst<{ owner: RecordId }>(
			this.surreal,
			surql`DELETE headsetLink WHERE secretHash = ${secretHash} AND owner != NONE
				AND expiresAt > time::now() RETURN BEFORE`
		);
		if (!approved) {
			await this.assertWaiting(secretHash);
			return undefined;
		}
		const token = newSecret();
		await this.surreal.query(
			surql`CREATE headset CONTENT ${{ owner: approved.owner, tokenHash: hashSecret(token) }}`
		);
		return { token, owner: await this.ownerOf(token) };
	}

	/** Refuses a token that was unlinked, and those of suspended accounts. */
	async ownerOf(token: string): Promise<HeadsetOwner> {
		const tokenHash = hashSecret(token);
		const owner = await queryFirst<OwnerRow>(
			this.surreal,
			surql`SELECT record::id(owner) AS id, owner.name AS name, owner.suspended = true AS suspended
				FROM headset WHERE tokenHash = ${tokenHash}`
		);
		if (!owner) throw new RequestError(401, 'This headset is not linked to an account any more.');
		if (owner.suspended) throw new RequestError(403, 'This account is suspended.');
		await this.surreal.query(
			surql`UPDATE headset SET lastSeenAt = time::now()
				WHERE tokenHash = ${tokenHash} AND lastSeenAt < time::now() - 1h`
		);
		return { id: owner.id, name: owner.name };
	}

	async list(ownerId: string): Promise<LinkedHeadset[]> {
		const rows = await queryRows<{ id: string; linkedAt: unknown; lastSeenAt: unknown }>(
			this.surreal,
			surql`SELECT record::id(id) AS id, linkedAt, lastSeenAt FROM headset
				WHERE owner = ${userRecord(ownerId)} ORDER BY linkedAt`
		);
		return rows.map(({ id, linkedAt, lastSeenAt }) => ({
			id,
			linkedAt: new Date(String(linkedAt)).toISOString(),
			lastSeenAt: new Date(String(lastSeenAt)).toISOString()
		}));
	}

	async unlink(ownerId: string, id: string): Promise<void> {
		await this.surreal.query(
			surql`DELETE ${new RecordId('headset', id)} WHERE owner = ${userRecord(ownerId)}`
		);
	}

	async unlinkToken(token: string): Promise<void> {
		await this.surreal.query(surql`DELETE headset WHERE tokenHash = ${hashSecret(token)}`);
	}

	/** For the deletion of an account. */
	async removeAllOf(ownerId: string): Promise<void> {
		const owner = userRecord(ownerId);
		await this.surreal.query(surql`DELETE headset WHERE owner = ${owner}`);
		await this.surreal.query(surql`DELETE headsetLink WHERE owner = ${owner}`);
	}

	private async assertWaiting(secretHash: string): Promise<void> {
		const waiting = await queryFirst(
			this.surreal,
			surql`SELECT id FROM headsetLink
				WHERE secretHash = ${secretHash} AND expiresAt > time::now()`
		);
		if (!waiting) throw new RequestError(410, 'The code has expired. Start again.');
	}
}
