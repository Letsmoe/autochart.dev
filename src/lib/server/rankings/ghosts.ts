/**
 * The plays somebody can race in the game: those that everybody may watch, except of players whom they
 * block. Players who block them stay, as on the leaderboard, or the list would give the block away.
 */
import { surql, type RecordId, type Surreal } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import type { ChartBoard, ChartPlace, RaceChoices } from '#lib/shared/rankings/boards.ts';
import type { Boards } from './boards';

export interface RaceRequest {
	levelId: string;
	characteristic: string;
	difficulty: string;
	viewerId?: string;
}

async function blockedIds(surreal: Surreal, viewerId: string | undefined): Promise<Set<string>> {
	if (viewerId === undefined) return new Set();
	const records = await queryRows<RecordId>(
		surreal,
		surql`SELECT VALUE blocked FROM playerBlock WHERE blocker = ${userRecord(viewerId)}`
	);
	return new Set(records.map(idOf));
}

function placesOf(board: ChartBoard | undefined, hidden: Set<string>): ChartPlace[] {
	if (!board) return [];
	return board.places.filter(({ hasReplay, playerId }) => hasReplay && !hidden.has(playerId));
}

export async function raceChoices(
	surreal: Surreal,
	boards: Boards,
	{ levelId, characteristic, difficulty, viewerId }: RaceRequest
): Promise<RaceChoices | undefined> {
	const boardOf = (scope: 'everyone' | 'friends') =>
		boards.chartBoard(levelId, characteristic, difficulty, { scope, page: 0, viewerId });
	const everyone = await boardOf('everyone');
	if (!everyone) return undefined;
	const hidden = await blockedIds(surreal, viewerId);
	const own = everyone.own;
	if (own) hidden.add(own.playerId);
	let friends: ChartPlace[] = [];
	if (viewerId !== undefined) friends = placesOf(await boardOf('friends'), hidden);
	for (const { playerId } of friends) hidden.add(playerId);
	const choices: RaceChoices = { friends, others: placesOf(everyone, hidden) };
	if (own?.hasReplay) choices.own = own;
	return choices;
}

/** Whether the viewer may race the player of a play. */
export async function isRaceable(
	surreal: Surreal,
	playerId: string,
	viewerId: string | undefined
): Promise<boolean> {
	const hidden = await blockedIds(surreal, viewerId);
	return !hidden.has(playerId);
}
