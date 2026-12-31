/**
 * Discord accounts that players link so that friends can write to them there. Discord confirms whose account it is;
 * the site keeps only its id and name, and no access to it. It is not a way to sign in.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { RecordId, surql, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { DiscordAccount } from '#lib/shared/friends.ts';
import type { Friends } from './friends';

export interface DiscordSettings {
	clientId: string;
	clientSecret: string;
	/** Of Discord itself, another one only in tests. */
	url: string;
}

interface SiteDetails {
	origin: string;
	secret: string;
}

const requestMilliseconds = 10 * 60_000;
const timeoutMilliseconds = 10_000;
const accountId = /^\d{5,30}$/;
const nameLength = 40;
const unreachable = 'Discord does not answer right now. Please try again later.';

function linkRecord(userId: string): RecordId {
	return new RecordId('discordLink', userId);
}

function accountFrom({ id, username }: { id?: unknown; username?: unknown }): DiscordAccount {
	if (typeof id !== 'string' || !accountId.test(id) || typeof username !== 'string') {
		throw new Error('Discord described an account in an unknown way');
	}
	return { id, username: username.slice(0, nameLength) };
}

export class DiscordLinks {
	constructor(
		private readonly surreal: Surreal,
		private readonly friends: Friends,
		private readonly settings: DiscordSettings | undefined,
		private readonly site: SiteDetails,
		private readonly request: typeof fetch = fetch
	) {}

	/** Whether accounts can be linked at all. */
	get isOffered(): boolean {
		return this.settings !== undefined;
	}

	/** Where Discord asks the user whether the site may know who they are. */
	consentAddress(userId: string, now: number = Date.now()): string {
		const { clientId, url } = this.requireSettings();
		const parameters = new URLSearchParams({
			response_type: 'code',
			client_id: clientId,
			scope: 'identify',
			redirect_uri: this.returnAddress,
			state: this.stateFor(userId, now + requestMilliseconds)
		});
		return `${url}/oauth2/authorize?${parameters}`;
	}

	/** With what Discord sent the user back with. */
	async link(
		userId: string,
		{ code, state }: { code: string; state: string },
		now: number = Date.now()
	): Promise<void> {
		if (!this.isOwnState(userId, state, now)) {
			throw new RequestError(400, 'This took too long. Please link Discord again.');
		}
		const { id: discordId, username } = await this.accountBehind(code);
		const content = { user: userRecord(userId), discordId, username };
		await this.surreal.query(surql`UPSERT ${linkRecord(userId)} CONTENT ${content}`);
	}

	async unlink(userId: string): Promise<void> {
		await this.surreal.query(surql`DELETE ${linkRecord(userId)}`);
	}

	ownAccount(userId: string): Promise<DiscordAccount | undefined> {
		return queryFirst<DiscordAccount>(
			this.surreal,
			surql`SELECT discordId AS id, username FROM ${linkRecord(userId)}`
		);
	}

	/** Of another player, only for a friend. */
	async accountOfFriend(userId: string, otherId: string): Promise<DiscordAccount | undefined> {
		if ((await this.friends.relation(userId, otherId)) !== 'friends') return undefined;
		return this.ownAccount(otherId);
	}

	/** By the ids of the friends who linked one. */
	async accountsOfFriends(userId: string): Promise<Record<string, DiscordAccount>> {
		const { friends } = await this.friends.lists(userId);
		if (friends.length === 0) return {};
		const rows = await queryRows<DiscordAccount & { userId: string }>(
			this.surreal,
			surql`SELECT record::id(id) AS userId, discordId AS id, username
				FROM ${friends.map(({ id }) => linkRecord(id))}`
		);
		return Object.fromEntries(rows.map(({ userId, id, username }) => [userId, { id, username }]));
	}

	private get returnAddress(): string {
		return `${this.site.origin}/api/discord/callback`;
	}

	private requireSettings(): DiscordSettings {
		if (!this.settings) throw new RequestError(404, 'Discord cannot be linked here.');
		return this.settings;
	}

	/** Belongs to one user, so nobody can be led into linking the account of somebody else. */
	private stateFor(userId: string, endsAt: number): string {
		const signature = createHmac('sha256', this.site.secret)
			.update(`discord ${userId} ${endsAt}`)
			.digest('hex');
		return `${endsAt}.${signature}`;
	}

	private isOwnState(userId: string, state: string, now: number): boolean {
		const endsAt = Number(state.split('.')[0]);
		if (!(endsAt > now)) return false;
		const given = Buffer.from(state);
		const expected = Buffer.from(this.stateFor(userId, endsAt));
		return given.length === expected.length && timingSafeEqual(given, expected);
	}

	private async accountBehind(code: string): Promise<DiscordAccount> {
		const { clientId, clientSecret } = this.requireSettings();
		try {
			const { access_token: token } = (await this.call('oauth2/token', {
				method: 'POST',
				headers: {
					authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`
				},
				body: new URLSearchParams({
					grant_type: 'authorization_code',
					code,
					redirect_uri: this.returnAddress
				})
			})) as { access_token: string };
			const headers = { authorization: `Bearer ${token}` };
			return accountFrom((await this.call('users/@me', { headers })) as object);
		} catch (error) {
			console.error('A Discord account could not be linked', error);
			throw new RequestError(502, unreachable);
		}
	}

	private async call(path: string, options: RequestInit): Promise<unknown> {
		const response = await this.request(`${this.requireSettings().url}/api/v10/${path}`, {
			...options,
			signal: AbortSignal.timeout(timeoutMilliseconds)
		});
		if (!response.ok) throw new Error(`Discord answered with ${response.status}`);
		return response.json();
	}
}
