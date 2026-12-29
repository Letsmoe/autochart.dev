/** Levels in progress that others may watch: opening them, closing them and who may look. */
import { randomBytes } from 'node:crypto';
import { surql, type RecordId, type Surreal } from 'surrealdb';
import { may, type SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { blockedRecords } from '#lib/server/friends/friendRecords.ts';
import { inspectSongFile } from '#lib/server/levels/levelArchive.ts';
import type { SongRights } from '#lib/server/levels/levelInput.ts';
import {
	findLevel,
	isAccessible,
	levelRecord,
	userRecord
} from '#lib/server/levels/levelRecords.ts';
import type { LevelService } from '#lib/server/levels/levelService.ts';
import type { LevelsInProgress } from '#lib/server/levels/levelsInProgress.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import type { Audience, Viewing } from '#lib/shared/openLevels.ts';
import { concernsThemselves } from '#lib/shared/permissions.ts';
import {
	findAllOpen,
	findOpenLevel,
	findOpenLevelOf,
	isWatchable,
	openLevelRecord,
	type OpenLevelRow
} from './openLevelRecords';
import type { Room } from './room';
import type { SharedLevels } from './sharedLevels';
import { progressRecordOf } from './sharedRecords';
import { SongCache } from './songCache';

type Person = Pick<SessionUser, 'id'>;
type OpenAudience = Exclude<Audience, 'nobody'>;

/** One that can be looked at now. */
export type WatchedLevel = OpenLevelRow & { levelId: string };

const missing = 'This level is not shown any more.';

function refusalOf(level: OpenLevelRow | undefined): string {
	if (level === undefined) return '';
	if (level.takenDown) return 'This level is taken down after a notice.';
	if (level.moderation !== 'visible') return 'A moderator closed this level to viewers.';
	return '';
}

/** Staff can look at what was taken away from everybody else, to decide on it again. */
function seesAsStaff(level: OpenLevelRow, user: SessionUser | undefined): boolean {
	if (refusalOf(level) === '' || concernsThemselves(user, level.ownerId)) return false;
	return may(user, 'levels') || may(user, 'reports');
}

export class OpenLevels {
	/** So that no level is opened while it is being closed. */
	private readonly withLock = createLock();
	private readonly songs = new SongCache();

	constructor(
		private readonly surreal: Surreal,
		private readonly sharedLevels: SharedLevels,
		private readonly levelsInProgress: LevelsInProgress,
		private readonly levels: LevelService
	) {}

	/** For everybody who edits the level; the caller has checked that they do. */
	async viewingOf(id: string): Promise<Viewing> {
		const level = await findOpenLevelOf(this.surreal, id);
		const viewing: Viewing = {
			audience: 'nobody',
			openLevelId: '',
			songLicence: '',
			songSource: '',
			refusal: refusalOf(level)
		};
		if (!level) return viewing;
		const { songLicence, songSource } = level;
		if (isWatchable(level)) viewing.audience = level.audience;
		return { ...viewing, openLevelId: level.id, songLicence, songSource };
	}

	/** `rights` is what the owner states about the song that the level has now. */
	async open(owner: Person, id: string, audience: OpenAudience, rights: SongRights): Promise<void> {
		await this.sharedLevels.requireOwner(owner, id);
		this.assertNotRefused(await findOpenLevelOf(this.surreal, id));
		const file = await this.levelsInProgress.song(owner, id);
		await this.sharedLevels.openRoom(owner, id);
		if (!file) throw new RequestError(409, 'The song of this level is missing.');
		const names = await this.namesOf(id);
		const song = await inspectSongFile(file, names);
		await this.withLock(async () => {
			const record = await this.recordFor(owner, id);
			const changes = {
				...rights,
				audience,
				songHash: song.hash,
				openedAt: new Date(),
				filesPurged: false
			};
			await this.levels.admitSong(owner, song, async () => {
				await this.surreal.query(surql`UPDATE ${record} MERGE ${changes}`);
			});
		});
		await this.sharedLevels.rooms.announce(id);
	}

	private assertNotRefused(level: OpenLevelRow | undefined): void {
		const refusal = refusalOf(level);
		if (refusal !== '') throw new RequestError(403, refusal);
	}

	private async namesOf(id: string) {
		const names = await queryFirst<{ songName: string; songAuthorName: string }>(
			this.surreal,
			surql`SELECT songName, songAuthorName FROM ${progressRecordOf(id)}`
		);
		if (!names) throw new RequestError(404, 'There is no such level.');
		return names;
	}

	/** The same one every time, so that the address stays. */
	private async recordFor(owner: Person, id: string): Promise<RecordId> {
		const known = await findOpenLevelOf(this.surreal, id);
		this.assertNotRefused(known);
		if (known) return openLevelRecord(known.id);
		const record = openLevelRecord(randomBytes(16).toString('hex'));
		const content = { level: progressRecordOf(id), owner: userRecord(owner.id) };
		await this.surreal.query(surql`CREATE ${record} CONTENT ${content}`);
		return record;
	}

	/** Shows an open level to more or fewer people. */
	async setAudience(owner: Person, id: string, audience: Audience): Promise<void> {
		await this.sharedLevels.requireOwner(owner, id);
		if (audience === 'nobody') return this.close(id, missing);
		await this.withLock(async () => {
			const level = await findOpenLevelOf(this.surreal, id);
			if (!level || !isWatchable(level)) {
				throw new RequestError(409, 'State first that you may share the song.');
			}
			await this.surreal.query(
				surql`UPDATE ${openLevelRecord(level.id)} SET audience = ${audience}`
			);
		});
		await this.sharedLevels.rooms.announce(id);
	}

	/** Sends away everybody who watches a level in progress. */
	async close(id: string, message: string): Promise<void> {
		await this.withLock(async () => {
			const level = await findOpenLevelOf(this.surreal, id);
			if (level) await this.closeRecord(level, message);
		});
	}

	/** The record goes first: whoever arrives meanwhile is refused. */
	private async closeRecord(level: OpenLevelRow, message: string): Promise<void> {
		await this.surreal.query(
			surql`UPDATE ${openLevelRecord(level.id)}
				SET audience = 'nobody', songHash = NONE, openedAt = NONE`
		);
		await this.sendAway(level, message);
		if (level.songHash) await this.levels.forgetSongIfUnused(level.songHash);
	}

	private async sendAway({ levelId }: OpenLevelRow, message: string): Promise<void> {
		if (levelId === undefined) return;
		const { rooms } = this.sharedLevels;
		await rooms.withOpen(levelId, (room) => room.crowd.end(message));
		await rooms.announce(levelId);
	}

	/**
	 * Closes what may not be shown any more, whatever the reason: a moderator, a notice, the suspension of its
	 * owner, another song. To be called after each of them.
	 */
	async closeForbidden(): Promise<void> {
		await this.withLock(async () => {
			const open = await findAllOpen(this.surreal);
			const refused = await this.refusedSongs(open);
			for (const level of open) {
				if (isWatchable(level) && !refused.has(String(level.songHash))) continue;
				await this.closeRecord(level, missing);
			}
		});
	}

	private async refusedSongs(open: OpenLevelRow[]): Promise<Set<string>> {
		const hashes = [...new Set(open.map(({ songHash }) => songHash))].filter(
			(hash) => hash !== undefined
		);
		if (hashes.length === 0 || !(await this.levels.isAnySongRefused(hashes))) return new Set();
		const answers = await Promise.all(hashes.map((hash) => this.levels.isSongRefused(hash)));
		return new Set(hashes.filter((_hash, index) => answers[index]));
	}

	/** Ends the viewing of levels that were published; their addresses lead to the published one from now on. */
	async finish(publishedId: string): Promise<void> {
		const published = levelRecord(publishedId);
		await this.withLock(async () => {
			const ids = await queryRows<RecordId>(
				this.surreal,
				surql`UPDATE openLevel SET publishedLevel = ${published}
					WHERE level.publishedId = ${publishedId} AND ${published}.owner = owner
						AND ${published}.visibility != 'draft'
					RETURN VALUE id`
			);
			for (const id of ids) {
				const level = await findOpenLevel(this.surreal, idOf(id));
				if (level) await this.closeRecord(level, 'This level is finished.');
			}
		});
	}

	/** Undefined if this visitor may not look at it. */
	async find(id: string, user: SessionUser | undefined): Promise<WatchedLevel | undefined> {
		const level = await findOpenLevel(this.surreal, id);
		if (level?.levelId === undefined) return undefined;
		const watched = { ...level, levelId: level.levelId };
		if (seesAsStaff(level, user)) return watched;
		if (!isWatchable(level) || (await this.levels.isSongRefused(String(level.songHash)))) {
			return undefined;
		}
		return watched;
	}

	/** Refuses with 404 whoever may not look at it. */
	async watched(id: string, user: SessionUser | undefined): Promise<WatchedLevel> {
		const level = await this.find(id, user);
		if (!level) throw new RequestError(404, missing);
		return level;
	}

	/** Where the address of a level leads that is not open any more, or empty. */
	async successorOf(id: string): Promise<string> {
		const level = await findOpenLevel(this.surreal, id);
		if (!level?.publishedId) return '';
		const published = await findLevel(this.surreal, level.publishedId);
		if (!published || published.visibility !== 'public' || !isAccessible(published)) return '';
		return published.id;
	}

	async roomOf({ levelId }: WatchedLevel): Promise<Room> {
		const room = await this.sharedLevels.rooms.open(levelId);
		await this.sharedLevels.nameToViewers(levelId);
		return room;
	}

	/** The accounts that a viewer does not hear of. */
	async blockedFor(user: SessionUser | undefined): Promise<ReadonlySet<string>> {
		if (!user) return new Set();
		return new Set((await blockedRecords(this.surreal, user.id)).map(idOf));
	}

	async song({ levelId, ownerId, currentSongHash }: WatchedLevel): Promise<Uint8Array> {
		const load = () => this.levelsInProgress.song({ id: ownerId }, levelId);
		const song = await this.songs.get(String(currentSongHash), load);
		if (!song) throw new RequestError(404, 'The file is missing.');
		return song;
	}

	cover({ levelId, ownerId }: WatchedLevel): Promise<Uint8Array | undefined> {
		return this.levelsInProgress.cover({ id: ownerId }, levelId);
	}

	/** For a notice that has become final. */
	async purgeFiles(id: string): Promise<void> {
		const level = await findOpenLevel(this.surreal, id);
		if (level?.levelId !== undefined) {
			await this.levelsInProgress.dropSong(level.levelId);
			await this.levelsInProgress.dropVersions(level.levelId);
		}
		await this.surreal.query(surql`UPDATE ${openLevelRecord(id)} SET filesPurged = true`);
	}

	/** Before a level in progress is deleted. Does nothing if it is not the user's. */
	async closeDeleted(user: Person, id: string): Promise<void> {
		const level = await findOpenLevelOf(this.surreal, id);
		if (level?.ownerId === user.id) await this.close(id, 'This level was deleted.');
	}

	/** For the deletion of an account, before its levels go. */
	async removeAllOf(userId: string): Promise<void> {
		const user = userRecord(userId);
		const ids = await queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE level FROM openLevel WHERE owner = ${user} AND level != NONE`
		);
		for (const id of ids) await this.close(idOf(id), 'This level was deleted.');
		await this.surreal.query(
			surql`UPDATE openLevelReport SET reporter = NONE, contactAddress = NONE
				WHERE reporter = ${user}`
		);
	}
}
