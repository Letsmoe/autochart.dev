/** Reports visitors send about playlists. */
import { surql } from 'surrealdb';
import type { Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import type { NewReport } from '#lib/server/moderation/reports.ts';
import { playlistRecord, type PlaylistRow } from './playlistRecords';

export async function createPlaylistReport(
	database: Queryable,
	playlist: PlaylistRow,
	report: NewReport,
	reporterId: string | undefined
): Promise<void> {
	const content = {
		...report,
		playlist: playlistRecord(playlist.id),
		playlistTitle: playlist.title,
		reporter: reporterId && userRecord(reporterId)
	};
	await database.query(surql`CREATE playlistReport CONTENT ${content}`);
}
