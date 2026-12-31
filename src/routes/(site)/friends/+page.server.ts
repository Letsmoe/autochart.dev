import { services } from '#lib/server/app.ts';
import { requirePageUser } from '#lib/server/auth/guards.ts';
import type { FriendPlay, HeadsetFriend } from '#lib/server/friends/headsetFriends.ts';
import { readBadges } from '#lib/server/profiles/profileRecords.ts';
import type { FriendScore } from '#lib/shared/friends.ts';
import type { PageServerLoad } from './$types';

function coverAddressOf({ level }: FriendPlay): string {
	if (!level.coverUrl) return '';
	return new URL(level.coverUrl).pathname;
}

function scoreOf(play: FriendPlay): FriendScore {
	const { level, difficulty, accuracy, ownAccuracy, beatsYou } = play;
	const coverAddress = coverAddressOf(play);
	const { id: levelId, title } = level;
	return { levelId, title, coverAddress, difficulty, accuracy, ownAccuracy, beatsYou };
}

function shownFriend({ id, name, plays }: HeadsetFriend) {
	return { id, name, plays: plays.map(scoreOf) };
}

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requirePageUser(locals, url);
	const { friends, headsetFriends, discordLinks, suggestions, surreal } = services();
	const search = (url.searchParams.get('find') || '').trim();
	const [lists, played, accounts, ownAccount, found, suggested] = await Promise.all([
		friends.lists(user.id),
		headsetFriends.list(user.id),
		discordLinks.accountsOfFriends(user.id),
		discordLinks.ownAccount(user.id),
		headsetFriends.findPlayers(user.id, search),
		suggestions.suggest(user.id)
	]);
	const people = [
		...lists.friends,
		...lists.received,
		...lists.sent,
		...lists.blocked,
		...found,
		...suggested
	];
	const badges = await readBadges(
		surreal,
		people.map(({ id }) => id)
	);
	return {
		lists,
		friends: played.friends.map(shownFriend),
		discord: { accounts, ownAccount, outcome: url.searchParams.get('discord') },
		search,
		found,
		suggested,
		badges
	};
};
