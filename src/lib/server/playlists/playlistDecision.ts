/** Hiding, removing and restoring playlists, with the mail their owner is owed. */
import { surql } from 'surrealdb';
import { services } from '#lib/server/app.ts';
import { assertImpartial, assertMay } from '#lib/server/auth/guards.ts';
import { queryFirst, type Queryable } from '#lib/server/db/client.ts';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import { settleReports } from '#lib/server/moderation/settleReports.ts';
import { statementOfReasons } from '#lib/server/moderation/statements.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { ModerationState } from '#lib/shared/catalogue.ts';
import { findPlaylist, playlistRecord } from './playlistRecords';

const actionVerbs: Record<ModerationState, string> = {
	hidden: 'hide',
	removed: 'remove',
	visible: 'restore'
};

/** Also resolves the playlist's open reports. */
export async function setPlaylistModeration(
	database: Queryable,
	decision: Decision,
	state: ModerationState
): Promise<void> {
	const playlist = await findPlaylist(database, decision.targetId);
	if (!playlist) throw new RequestError(404, 'There is no such playlist.');
	const record = playlistRecord(playlist.id);
	await database.query(surql`UPDATE ${record} SET moderation = ${state}`);
	const settlement = { outcome: state, decidedBy: decision.admin.name };
	await database.query(settleReports('playlist', record, settlement));
	const action = `${actionVerbs[state]} playlist`;
	await database.query(logDecision(decision, action, playlist.title));
}

async function explain(decision: Decision, state: ModerationState): Promise<void> {
	const { surreal, settings, mailer } = services();
	const target = await queryFirst<{ email: string; target: string }>(
		surreal,
		surql`SELECT owner.email AS email, title AS target FROM ${playlistRecord(decision.targetId)}`
	);
	if (!target) return;
	const restriction = { action: `your playlist was ${state}:`, note: decision.note };
	const contact = settings.operator.email;
	const statement = statementOfReasons(settings.takedownTexts, target, restriction, contact);
	mailer.send(statement.recipient, statement.content);
}

/** `decision.targetId` is the playlist, `state` comes from a form. */
export async function decideOnPlaylist(decision: Decision, state: string): Promise<void> {
	if (!Object.hasOwn(actionVerbs, state)) throw new RequestError(400, 'Unknown state.');
	const known = state as ModerationState;
	assertMay(decision.admin, 'playlists');
	const playlist = await findPlaylist(services().surreal, decision.targetId);
	assertImpartial(decision.admin, playlist?.ownerId);
	await setPlaylistModeration(services().surreal, decision, known);
	if (known !== 'visible') await explain(decision, known);
}
