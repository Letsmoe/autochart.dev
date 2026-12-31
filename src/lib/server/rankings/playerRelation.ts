import { services } from '#lib/server/app.ts';
import type { DiscordAccount, Relation } from '#lib/shared/friends.ts';
import type { PlayerPlace } from '#lib/shared/rankings/boards.ts';

export interface PlayerSocial {
	standing: PlayerPlace | undefined;
	/** Missing on one's own page and without an account. */
	relation: Relation | undefined;
	/** Only of a friend who linked one. */
	discord?: DiscordAccount;
	/** Friend requests that wait for an answer; 0 on the pages of others. */
	requestCount: number;
}

/** What a profile shows of the rankings and of friends. */
export async function playerSocial(
	playerId: string,
	viewerId: string | undefined
): Promise<PlayerSocial> {
	const { rankings, friends, discordLinks } = services();
	const standing = await rankings.boards.standingOf(playerId);
	if (viewerId === undefined) return { standing, relation: undefined, requestCount: 0 };
	if (viewerId === playerId) {
		return { standing, relation: undefined, requestCount: await friends.countReceived(playerId) };
	}
	return {
		standing,
		relation: await friends.relation(viewerId, playerId),
		discord: await discordLinks.accountOfFriend(viewerId, playerId),
		requestCount: 0
	};
}
