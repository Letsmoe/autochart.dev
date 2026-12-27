/** The query of a leaderboard, as pages and the mod send it. */
import { services } from '#lib/server/app.ts';
import { parsePage } from '#lib/server/moderation/reportQueue.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { boardScopes, type BoardScope, type ChartBoard } from '#lib/shared/rankings/boards.ts';

export function parseScope(parameters: URLSearchParams): BoardScope {
	return boardScopes.find((scope) => scope === parameters.get('scope')) || 'everyone';
}

/** Throws RequestError. The level's version is the one on the site now. */
export async function findChartBoard(
	levelId: string,
	parameters: URLSearchParams,
	viewerId: string | undefined
): Promise<ChartBoard> {
	const board = await services().rankings.boards.chartBoard(
		levelId,
		parameters.get('characteristic') || 'Standard',
		parameters.get('difficulty') || '',
		{ scope: parseScope(parameters), page: parsePage(parameters), viewerId }
	);
	if (!board) throw new RequestError(404, 'There is no leaderboard for this difficulty.');
	return board;
}
