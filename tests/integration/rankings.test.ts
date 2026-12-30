import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RecordId, surql, type Surreal } from 'surrealdb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readLevel } from '#lib/level/index.ts';
import { readAccountStatistics } from '#lib/server/activity/accountStatistics.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { runMigrations } from '#lib/server/db/migrate.ts';
import { Friends } from '#lib/server/friends/friends.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { LevelService } from '#lib/server/levels/levelService.ts';
import { chartObjects, type ChartObject } from '#lib/server/rankings/chartObjects.ts';
import { playerRecord, playRecord } from '#lib/server/rankings/rankingRecords.ts';
import { Rankings } from '#lib/server/rankings/rankings.ts';
import { readRecording } from '#lib/server/rankings/recording.ts';
import { ScoreLinks } from '#lib/server/rankings/scoreLinks.ts';
import { createFileStorage, type BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { Staydown } from '#lib/server/takedowns/staydown.ts';
import { consentVersion } from '#lib/shared/rankings/consent.ts';
import { grooveOf, totalGroove } from '#lib/shared/rankings/groove.ts';
import type { VerificationKind, VerificationState } from '#lib/shared/rankings/rankingRules.ts';
import type { VerificationEntry } from '#lib/shared/rankings/verification.ts';
import { createLevelUpload, ownSong } from '../support/levelFixture';
import { recordedPlay, recordingFile, type PlayOptions } from '../support/recordedPlay';
import { createTestDatabase } from '../support/testDatabase';

const minute = 60_000;
let now = Date.now();
let surreal: Surreal;
let remove: () => Promise<void>;
let directory: string;
let storage: BlobStorage;
let levels: LevelService;
let rankings: Rankings;
let admin: SessionUser;
let seed = 0;

async function createUser(name: string, role = 'user'): Promise<SessionUser> {
	const id = `${name}${crypto.randomUUID().slice(0, 8)}`;
	const user = { name, email: `${id}@example.org`, role, emailVerified: true, suspended: false };
	const stored = { ...user, createdAt: new Date(), updatedAt: new Date() };
	await surreal.query(surql`CREATE ${userRecord(id)} CONTENT ${stored}`);
	return { id, ...user };
}

async function createPlayer(name: string): Promise<SessionUser> {
	const player = await createUser(name);
	await rankings.agree(player.id, consentVersion);
	return player;
}

function createPlayers(...names: string[]): Promise<SessionUser[]> {
	return Promise.all(names.map(createPlayer));
}

interface PublishedChart {
	id: string;
	levelHash: string;
	objects: ChartObject[];
	author: SessionUser;
}

function details(title: string) {
	const visibility = 'public' as const;
	return { title, description: '', tags: [], visibility, ...ownSong };
}

/** A minute of two notes a second. */
async function publish(title: string, noteCount = 120): Promise<PublishedChart> {
	const author = await createUser('author');
	const upload = createLevelUpload({ songName: title, noteCount });
	const id = await levels.publish(author, details(title), upload);
	await rankings.runJob();
	return { id, author, ...(await currentVersion(id)) };
}

async function currentVersion(id: string) {
	const level = await queryFirst<{ archiveHash: string }>(
		surreal,
		surql`SELECT archiveHash FROM ${levelRecord(id)}`
	);
	const levelHash = String(level?.archiveHash);
	const archive = await storage.get(levelHash);
	const { difficulties, info } = await readLevel(archive as Uint8Array);
	return { levelHash, objects: chartObjects(difficulties[0], info.beatsPerMinute) };
}

async function fileFor(player: SessionUser, chart: PublishedChart, options: PlayOptions = {}) {
	const [ticket] = await rankings.openTickets(player.id, 'headset');
	now += 5 * minute;
	seed++;
	const head = { ticket, levelHash: chart.levelHash, difficulty: 'Expert' };
	return recordingFile(recordedPlay(chart.objects, head, { seed, ...options }));
}

async function submit(player: SessionUser, chart: PublishedChart, options: PlayOptions = {}) {
	return rankings.submit(player.id, await fileFor(player, chart, options));
}

function board(chart: PublishedChart, viewer?: SessionUser) {
	const request = { scope: 'everyone' as const, page: 0, viewerId: viewer?.id };
	return rankings.boards.chartBoard(chart.id, 'Standard', 'Expert', request);
}

async function placesOf(chart: PublishedChart) {
	const found = await board(chart);
	return found?.places.map(({ playerName }) => playerName);
}

async function grooveOfPlayer(player: SessionUser): Promise<number> {
	const standing = await rankings.boards.standingOf(player.id);
	return standing?.groove || 0;
}

async function entriesFor(kind: VerificationKind, title: string, state: VerificationState) {
	const entries: VerificationEntry[] = [];
	let total = 1;
	for (let page = 0; page < total; page++) {
		const found = await rankings.listVerification({ kind, state, page });
		if (found.entry) entries.push(found.entry);
		total = found.total;
	}
	return entries.filter((entry) => {
		if (entry.kind === 'chart') return entry.chart.title === title;
		return entry.play.title === title;
	});
}

function decisionOn(targetId: string, note = 'Looked at it') {
	return { admin, targetId, note };
}

async function confirmAll(title: string) {
	for (const kind of ['chart', 'play'] as const) {
		for (const entry of await entriesFor(kind, title, 'waiting')) {
			await rankings.decide(decisionOn(entry.id), 'waiting', 'confirmed');
		}
	}
}

beforeAll(async () => {
	({ surreal, remove } = await createTestDatabase());
	await runMigrations(surreal);
	directory = await mkdtemp(join(tmpdir(), 'autochart-rankings-'));
	storage = createFileStorage(directory);
	const clock = () => new Date(now);
	rankings = new Rankings(surreal, storage, clock);
	levels = new LevelService(surreal, storage, new Staydown(surreal, clock), (id) =>
		rankings.removeLevel(id)
	);
	admin = await createUser('Moderator', 'admin');
});

afterAll(async () => {
	await remove();
	await rm(directory, { recursive: true, force: true });
});

describe('stars', () => {
	it('are given to public levels, and again when their version changes', async () => {
		const chart = await publish('Rated');
		const [stars] = await rankings.boards.starsOf(chart.id);
		expect(stars).toMatchObject({ characteristic: 'Standard', difficulty: 'Expert' });
		expect(stars.stars).toBeGreaterThan(0.5);

		await surreal.query(surql`UPDATE chart SET stars = 0, starsVersion = 0
			WHERE level = ${levelRecord(chart.id)}`);
		await rankings.runJob();
		expect((await rankings.boards.starsOf(chart.id))[0].stars).toBe(stars.stars);
	});
});

describe('submitting a play', () => {
	it('needs consent, and puts the play on the board of its level', async () => {
		const chart = await publish('First Play');
		const stranger = await createUser('stranger');
		await expect(rankings.openTickets(stranger.id, 'headset')).rejects.toMatchObject({
			status: 403
		});
		const player = await createPlayer('player');
		const accepted = await submit(player, chart);
		expect(accepted).toMatchObject({ isBest: true, isBeingChecked: true });
		const shown = await board(chart, player);
		expect(shown).toMatchObject({ playerCount: 1, isRanked: true, own: { place: 1 } });
		expect(shown?.places[0].score).toBe(accepted.score);
		expect(await grooveOfPlayer(player)).toBe(0);
	});

	it('takes a ticket once, from its own player only', async () => {
		const chart = await publish('Tickets');
		const [player, thief] = await createPlayers('player', 'thief');
		const file = await fileFor(player, chart);
		await expect(rankings.submit(thief.id, file)).rejects.toMatchObject({ status: 410 });
		await rankings.submit(player.id, file);
		await expect(rankings.submit(player.id, file)).rejects.toMatchObject({ status: 410 });
	});

	it('never takes more minutes of play than have passed', async () => {
		const chart = await publish('Too Fast');
		const player = await createPlayer('player');
		const issued = await rankings.openTickets(player.id, 'headset');
		const [first, second] = issued;
		const fileWith = (ticket: string, number: number) =>
			recordingFile(
				recordedPlay(
					chart.objects,
					{ ticket, levelHash: chart.levelHash, difficulty: 'Expert' },
					{ seed: 1000 + number }
				)
			);
		const early = rankings.submit(player.id, fileWith(first, 1));
		await expect(early).rejects.toMatchObject({ status: 425 });
		now += 1.5 * minute;
		await rankings.submit(player.id, fileWith(first, 1));
		const [newest, ...older] = (await rankings.openTickets(player.id, 'headset')).reverse();
		expect(issued).not.toContain(newest);
		expect([first, ...older].sort()).toEqual([...issued].sort());
		await expect(rankings.submit(player.id, fileWith(second, 2))).rejects.toThrow('Less time');
		now += minute;
		await rankings.submit(player.id, fileWith(second, 2));
	});

	it('refuses a wrong score, a copied movement and an unknown version', async () => {
		const chart = await publish('Forged');
		const [player, copycat] = await createPlayers('player', 'copycat');
		const wrong = submit(player, chart, { missed: [10, 20, 30], head: { score: 109_000 } });
		await expect(wrong).rejects.toThrow('does not follow');
		const unknown = submit(player, { ...chart, levelHash: 'f'.repeat(64) });
		await expect(unknown).rejects.toMatchObject({ status: 404 });
		await submit(player, chart, { seed: 5000 });
		await expect(submit(copycat, chart, { seed: 5000 })).rejects.toThrow('already known');
	});

	it('keeps only the best play of a player on the board', async () => {
		const chart = await publish('Best Of');
		const player = await createPlayer('player');
		const good = await submit(player, chart);
		const worse = await submit(player, chart, { missed: [5, 25, 45] });
		expect(worse.isBest).toBe(false);
		const shown = await board(chart);
		expect(shown?.places).toHaveLength(1);
		expect(shown?.places[0].score).toBe(good.score);
	});
});

describe('groove', () => {
	it('comes after a player other than the author, once the top plays are checked', async () => {
		const chart = await publish('Ranked');
		await rankings.agree(chart.author.id, consentVersion);
		const first = await createPlayer('first');
		await submit(chart.author, chart);
		expect(await board(chart)).toMatchObject({ isRanked: false, playerCount: 0 });
		await submit(first, chart);

		const waiting = await board(chart, first);
		expect(waiting).toMatchObject({ isRanked: true, playerCount: 1 });
		expect(waiting?.own?.isBeingChecked).toBe(true);
		expect(await grooveOfPlayer(first)).toBe(0);

		await confirmAll('Ranked');
		const own = (await board(chart, first))?.own;
		expect(own?.isBeingChecked).toBe(false);
		expect(await grooveOfPlayer(first)).toBe(
			grooveOf(Number(waiting?.stars), Number(own?.accuracy))
		);
		expect(await grooveOfPlayer(chart.author)).toBe(0);
	});

	it('goes when the level is hidden and comes back with it', async () => {
		const chart = await publish('Hidden');
		const players = await createPlayers('first', 'second', 'third');
		for (const player of players) await submit(player, chart);
		await confirmAll('Hidden');
		expect(await grooveOfPlayer(players[0])).toBeGreaterThan(0);
		const setModeration = async (state: string) => {
			await surreal.query(surql`UPDATE ${levelRecord(chart.id)} SET moderation = ${state}`);
			await rankings.runJob();
		};
		await setModeration('hidden');
		expect(await grooveOfPlayer(players[0])).toBe(0);
		expect(await board(chart)).toBeUndefined();
		await setModeration('visible');
		expect(await grooveOfPlayer(players[0])).toBeGreaterThan(0);
	});

	it('is not given for short charts', async () => {
		const chart = await publish('Short', 60);
		for (const player of await createPlayers('first', 'second', 'third')) {
			await submit(player, chart);
		}
		expect((await board(chart))?.isRanked).toBe(false);
	});

	it('counts further plays less', () => {
		expect(totalGroove([100, 200])).toBe(200 + 96.5);
		expect(grooveOf(5, 0.95)).toBeGreaterThan(grooveOf(5, 0.94));
		expect(grooveOf(5, 0.4)).toBe(0);
	});
});

describe('the verification queue', () => {
	async function rankedChart(title: string) {
		const chart = await publish(title);
		const players = await createPlayers('first', 'second', 'third');
		for (const player of players) await submit(player, chart, { missed: [40, 80] });
		await confirmAll(title);
		return { chart, players };
	}

	it('keeps the earlier play counting while a better one waits', async () => {
		const { chart, players } = await rankedChart('Improved');
		const before = await grooveOfPlayer(players[0]);
		await submit(players[0], chart);
		const own = (await board(chart, players[0]))?.own;
		expect(own?.isBeingChecked).toBe(true);
		expect(await grooveOfPlayer(players[0])).toBe(before);

		const [entry] = await entriesFor('play', 'Improved', 'waiting');
		expect(entry.reasons).toContain('topOfChart');
		await rankings.decide(decisionOn(entry.id), 'waiting', 'confirmed');
		expect(await grooveOfPlayer(players[0])).toBeGreaterThan(before);
		expect(await entriesFor('play', 'Improved', 'waiting')).toHaveLength(0);
	});

	it('removes a play and takes that back, with reasons in the log', async () => {
		const { chart, players } = await rankedChart('Removed');
		await submit(players[1], chart);
		const [entry] = await entriesFor('play', 'Removed', 'waiting');
		await expect(rankings.decide(decisionOn(entry.id, ''), 'waiting', 'rejected')).rejects.toThrow(
			'reason'
		);
		await rankings.decide(decisionOn(entry.id, 'Not a person'), 'waiting', 'rejected');
		const top = async () => (await board(chart, players[1]))?.own?.missCount;
		expect(await top()).toBe(2);
		await rankings.undo(decisionOn(entry.id, 'Wrong one'));
		expect(await top()).toBe(0);
		const log = await queryRows<{ action: string; actorName: string; note: string }>(
			surreal,
			surql`SELECT action, actorName, note, createdAt FROM moderationLog
				WHERE targetId = ${entry.id} ORDER BY createdAt`
		);
		expect(log.map(({ action }) => action)).toEqual(['remove play', 'undo decision on play']);
		expect(log[0]).toMatchObject({ actorName: 'Moderator', note: 'Not a person' });
	});

	it('refuses a decision on something decided in the meantime', async () => {
		const { chart, players } = await rankedChart('Twice');
		await submit(players[0], chart);
		const [entry] = await entriesFor('play', 'Twice', 'waiting');
		await rankings.decide(decisionOn(entry.id), 'waiting', 'postponed');
		const late = rankings.decide(decisionOn(entry.id), 'waiting', 'confirmed');
		await expect(late).rejects.toMatchObject({ status: 409 });
		await rankings.decide(decisionOn(entry.id), 'postponed', 'confirmed');
	});

	it('holds back a chart with many stars, and leaves an excluded one unranked', async () => {
		const chart = await publish('Farm');
		await surreal.query(surql`UPDATE chart SET stars = 9 WHERE level = ${levelRecord(chart.id)}`);
		const players = await createPlayers('first', 'second', 'third', 'fourth');
		for (const player of players.slice(0, 3)) await submit(player, chart);
		expect(await board(chart)).toMatchObject({ isRanked: false, isBeingChecked: true });
		const [entry] = await entriesFor('chart', 'Farm', 'waiting');
		expect(entry.reasons).toEqual(['manyStars']);

		await rankings.decide(decisionOn(entry.id, 'Too easy'), 'waiting', 'rejected');
		await submit(players[3], chart);
		expect(await board(chart)).toMatchObject({ isRanked: false, isBeingChecked: false });
		expect(await entriesFor('chart', 'Farm', 'waiting')).toHaveLength(0);
		await rankings.undo(decisionOn(entry.id, 'Fair after all'));
		await rankings.decide(decisionOn(entry.id), 'waiting', 'confirmed');
		expect((await board(chart))?.isRanked).toBe(true);
	});

	it('asks again about a new version of a level', async () => {
		const chart = await publish('Versions');
		const setStars = () =>
			surreal.query(surql`UPDATE chart SET stars = 9 WHERE level = ${levelRecord(chart.id)}`);
		await setStars();
		const players = await createPlayers('first', 'second', 'third');
		for (const player of players) await submit(player, chart);
		await confirmAll('Versions');
		const upload = createLevelUpload({ songName: 'Versions', noteCount: 130 });
		await levels.replace(chart.author, chart.id, details('Versions'), upload);
		await rankings.runJob();
		await setStars();
		expect(await grooveOfPlayer(players[0])).toBe(0);
		const changed = { ...chart, ...(await currentVersion(chart.id)) };
		for (const player of players) await submit(player, changed);
		expect(await entriesFor('chart', 'Versions', 'waiting')).toHaveLength(1);
	});

	it('shows flagged plays with the numbers of the checks', async () => {
		const chart = await publish('Flagged');
		const player = await createPlayer('robot');
		const accepted = await submit(player, chart, { timingSpread: 0, cutDistance: 0.001 });
		expect(accepted.isBeingChecked).toBe(true);
		const [entry] = await entriesFor('play', 'Flagged', 'waiting');
		expect(entry.reasons).toContain('flagged');
		if (entry.kind !== 'play') throw new Error('Not a play');
		expect(entry.play.flags).toContain('exactTiming');
		expect(entry.play.measures.timingSpread).toBeLessThan(0.001);
		expect(await rankings.recordingOf(entry.play.id)).toBeDefined();
	});

	it('names whose play a changed copy comes from, also after that play is gone', async () => {
		const chart = await publish('Copied');
		const [original, copycat] = await createPlayers('original', 'copycat');
		await submit(original, chart, { seed: 7000 });
		const recording = readRecording(await fileFor(copycat, chart, { seed: 7000 }));
		for (const { sabers } of recording.frames) {
			for (const { position } of sabers) position[2] += 0.05;
		}
		await rankings.submit(copycat.id, recordingFile(recording));
		const copy = async () => {
			const entries = await entriesFor('play', 'Copied', 'waiting');
			const found = entries.find(
				(entry) => entry.kind === 'play' && entry.play.playerName === 'copycat'
			);
			if (found?.kind !== 'play') throw new Error('Not in the queue');
			return found.play;
		};
		const { flags, similar } = await copy();
		expect(flags).toContain('resemblesOther');
		expect(similar).toMatchObject({ playerName: 'original', hasRecording: true });
		expect(similar?.alignment.shift[2]).toBeCloseTo(-0.05, 2);
		await rankings.withdraw(original.id);
		expect((await copy()).similar).toBeUndefined();
	});

	it('shows the last entry to whoever asks for one past the end', async () => {
		const chart = await publish('Last Page');
		await submit(await createPlayer('player'), chart);
		const waiting = { kind: 'play' as const, state: 'waiting' as const };
		const { total } = await rankings.listVerification({ ...waiting, page: 0 });
		const past = await rankings.listVerification({ ...waiting, page: total + 5 });
		expect(past).toMatchObject({ page: total - 1, total });
		expect(past.entry).toBeDefined();
	});

	it('gets reported plays, which go on counting until somebody decides', async () => {
		const { chart, players } = await rankedChart('Reported');
		const newcomer = await createPlayer('newcomer');
		await submit(newcomer, chart, { missed: [1, 20, 40, 60, 80] });
		await confirmAll('Reported');
		const before = await grooveOfPlayer(newcomer);
		expect(before).toBeGreaterThan(0);
		const playId = String((await board(chart, newcomer))?.own?.playId);
		await rankings.reportPlay(players[0].id, playId, 'Looks odd');
		await expect(rankings.reportPlay(players[0].id, playId, 'Again')).rejects.toThrow('already');
		await expect(rankings.reportPlay(newcomer.id, playId, 'Me')).rejects.toThrow('your own');
		expect(await grooveOfPlayer(newcomer)).toBe(before);
	});

	it('is closed to moderators for what is their own', async () => {
		const chart = await publish('Own');
		const [player, colleague] = await createPlayers('player', 'colleague');
		const play = await submit(player, chart);
		const asModerator = (user: SessionUser, targetId: string) => ({
			admin: { ...user, role: 'moderator', permissions: ['scores' as const] },
			targetId,
			note: 'Looked at it'
		});
		await surreal.query(surql`UPDATE ${userRecord(player.id)} SET role = 'moderator'`);
		const refused = { status: 403 };
		await expect(rankings.removePlay(asModerator(player, play.id))).rejects.toMatchObject(refused);
		await expect(
			rankings.changeExclusion(asModerator(player, player.id), true)
		).rejects.toMatchObject(refused);
		await expect(
			rankings.changeExclusion(asModerator(colleague, player.id), true)
		).rejects.toMatchObject(refused);
		await rankings.removePlay(asModerator(colleague, play.id));
		expect(await placesOf(chart)).toEqual([]);
	});
});

describe('players', () => {
	it('have their plays and levels in the statistics of their accounts', async () => {
		const chart = await publish('Counted');
		const player = await createPlayer('counted');
		await submit(player, chart);
		await submit(player, chart, { timingSpread: 0, cutDistance: 0.001 });
		const statistics = await readAccountStatistics(surreal, player.id);
		expect(statistics.plays).toMatchObject({ total: 2, flagged: 1 });
		expect(statistics.plays.lastAt).toBeDefined();
		expect(statistics.storedBytes.recordings).toBeGreaterThan(0);
		expect(statistics.ranking).toBeDefined();
		const { levels: ofAuthor, storedBytes } = await readAccountStatistics(surreal, chart.author.id);
		expect(ofAuthor).toMatchObject({ total: 1, public: 1, unfinished: 0 });
		expect(storedBytes.levels).toBeGreaterThan(0);
	});

	it('are listed with their numbers, found by name, and compared with their place a week ago', async () => {
		const chart = await publish('Numbers');
		const [climber, rival, third] = await createPlayers('ClimberName', 'rival', 'third');
		await submit(climber, chart, { missed: [10, 40, 70] });
		await submit(rival, chart, { missed: [20] });
		await submit(third, chart, { missed: [15, 35, 55, 75] });
		await confirmAll('Numbers');
		const find = async (search: string) =>
			(await rankings.boards.playerBoard({ scope: 'everyone', page: 0, search })).places;
		const [before] = await find('climbername');
		expect(before).toMatchObject({ playerId: climber.id, playCount: 1, countingPlays: 1 });
		expect(before.placeChange).toBeUndefined();

		now += 24 * 60 * minute;
		await rankings.takePlaces();
		await rankings.takePlaces();
		expect((await find('ClimberName'))[0].placeChange).toBe(0);
		await submit(climber, chart);
		await confirmAll('Numbers');
		const [after] = await find('climber');
		expect(after).toMatchObject({ playCount: 2, countingPlays: 1 });
		expect(after.averageAccuracy).toBeGreaterThan(before.averageAccuracy);
		expect(after.placeChange).toBe(before.place - after.place);
		expect(after.placeChange).toBeGreaterThan(0);
		expect(await find('nobody of this name')).toEqual([]);
	});

	it('leave all boards at once and lose their recordings when they withdraw', async () => {
		const chart = await publish('Withdrawn');
		const [leaving, staying] = await createPlayers('leaving', 'staying');
		await submit(leaving, chart);
		await submit(staying, chart, { missed: [7] });
		const countFiles = async () => (await readdir(directory, { recursive: true })).length;
		const before = await countFiles();
		await rankings.withdraw(leaving.id);
		expect(await placesOf(chart)).toEqual(['staying']);
		expect(await countFiles()).toBeLessThan(before);
		expect(await rankings.participation(leaving.id)).toMatchObject({ hasAgreed: false });
	});

	it('can be watched while their play is on a board and they agreed to the current text', async () => {
		const chart = await publish('Watched');
		const [player] = await createPlayers('watched');
		await submit(player, chart, { missed: [7] });
		const placeOf = async () => (await board(chart, player))?.own;
		const beaten = String((await placeOf())?.playId);
		expect(await placeOf()).toMatchObject({ hasReplay: true });
		expect(await rankings.replayOf(beaten)).toBeDefined();

		await submit(player, chart);
		const best = String((await placeOf())?.playId);
		expect(best).not.toBe(beaten);
		expect(await rankings.replayOf(beaten)).toBeUndefined();
		expect(await rankings.replayOf(best)).toBeDefined();

		const record = playerRecord(player.id);
		await surreal.query(surql`UPDATE ${record} SET consentVersion = ${consentVersion - 1}`);
		expect(await placeOf()).toMatchObject({ hasReplay: false });
		expect(await rankings.replayOf(best)).toBeUndefined();
		await rankings.agree(player.id, consentVersion);
		expect(await rankings.replayOf(best)).toBeDefined();

		const level = levelRecord(chart.id);
		await surreal.query(surql`UPDATE ${level} SET moderation = 'hidden'`);
		expect(await rankings.replayOf(best)).toBeUndefined();
	});

	it('can be raced by friends and others, but not by who blocked them', async () => {
		const chart = await publish('Raced');
		const [racer, friend, stranger] = await createPlayers('racer', 'friend', 'stranger');
		await submit(racer, chart, { missed: [7, 8, 9] });
		await submit(friend, chart, { missed: [3] });
		await submit(stranger, chart);
		const friends = new Friends(surreal);
		await friends.request(racer.id, friend.id);
		await friends.accept(friend.id, racer.id);
		const choicesFor = async (viewerId?: string) => {
			const request = { levelId: chart.id, characteristic: 'Standard', difficulty: 'Expert' };
			const found = await rankings.raceChoices({ ...request, viewerId });
			const names = (places: { playerName: string }[] = []) =>
				places.map(({ playerName }) => playerName);
			return { friends: names(found?.friends), others: names(found?.others), own: found?.own };
		};

		const seen = await choicesFor(racer.id);
		expect(seen).toMatchObject({ friends: ['friend'], others: ['stranger'] });
		expect(seen.own).toMatchObject({ playerName: 'racer' });
		const anonymous = await choicesFor();
		expect(anonymous.friends).toEqual([]);
		expect(anonymous.others).toEqual(['stranger', 'friend', 'racer']);
		expect(anonymous.own).toBeUndefined();

		const ofStranger = String((await board(chart, stranger))?.own?.playId);
		expect(await rankings.raceReplayOf(ofStranger, racer.id)).toBeDefined();
		await friends.block(stranger.id, racer.id);
		expect((await choicesFor(racer.id)).others).toEqual(['stranger']);
		expect((await choicesFor(stranger.id)).others).toEqual(['friend']);
		expect(await rankings.raceReplayOf(ofStranger, racer.id)).toBeDefined();
		const ofRacer = String((await board(chart, racer))?.own?.playId);
		expect(await rankings.raceReplayOf(ofRacer, stranger.id)).toBeUndefined();
		expect(await rankings.raceReplayOf(ofStranger)).toBeDefined();

		await rankings.withdraw(friend.id);
		expect((await choicesFor(racer.id)).friends).toEqual([]);
	});

	it('allow training on their recordings only on their own, until they stop it or withdraw', async () => {
		const [player] = await createPlayers('teacher');
		const allowsTraining = async () => (await rankings.participation(player.id)).allowsTraining;
		expect(await allowsTraining()).toBe(false);
		await rankings.setTraining(player.id, true);
		expect(await allowsTraining()).toBe(true);
		await rankings.setTraining(player.id, false);
		expect(await allowsTraining()).toBe(false);

		await rankings.setTraining(player.id, true);
		await rankings.withdraw(player.id);
		await rankings.setTraining(player.id, true);
		await rankings.agree(player.id, consentVersion);
		expect(await allowsTraining()).toBe(false);
	});

	it('keep the recordings of their best and their confirmed plays, and of removed ones for a while', async () => {
		const chart = await publish('Kept');
		const [player, cheater] = await createPlayers('improving', 'removed');
		const confirmed = await submit(player, chart, { missed: [7, 30] });
		const best = await submit(player, chart);
		const removed = await submit(cheater, chart, { missed: [9] });
		await confirmAll('Kept');
		const beaten = await submit(player, chart, { missed: [5, 15, 25, 35] });
		expect(beaten).toMatchObject({ isBest: false, isBeingChecked: false });
		await rankings.removePlay(decisionOn(removed.id, 'Robot'));
		await rankings.removeOldRecordings();
		expect(await rankings.recordingOf(beaten.id)).toBeUndefined();
		expect(await rankings.recordingOf(confirmed.id)).toBeDefined();
		expect(await rankings.recordingOf(best.id)).toBeDefined();
		expect(await rankings.recordingOf(removed.id)).toBeDefined();

		now += 31 * 24 * 60 * minute;
		await rankings.removeOldRecordings();
		expect(await rankings.recordingOf(best.id)).toBeDefined();
		expect(await rankings.recordingOf(removed.id)).toBeUndefined();
	});

	it('are excluded and readmitted, and agreeing again does not undo an exclusion', async () => {
		const chart = await publish('Excluded');
		const [cheater, honest] = await createPlayers('cheater', 'honest');
		await submit(cheater, chart);
		await submit(honest, chart);
		await rankings.changeExclusion(decisionOn(cheater.id, 'Robot'), true);
		expect(await placesOf(chart)).toEqual(['honest']);
		await expect(rankings.openTickets(cheater.id, 'headset')).rejects.toThrow('excluded');
		await rankings.changeExclusion(decisionOn(cheater.id, 'Mistake'), false);
		expect(await placesOf(chart)).toHaveLength(2);
		await rankings.changeExclusion(decisionOn(cheater.id, 'Robot'), true);
		await rankings.withdraw(cheater.id);
		await rankings.agree(cheater.id, consentVersion);
		await expect(rankings.openTickets(cheater.id, 'headset')).rejects.toThrow('excluded');
	});

	it('appear on the board of their country only if they set one', async () => {
		const chart = await publish('Countries');
		const [german, silent] = await createPlayers('german', 'silent');
		await submit(german, chart);
		await submit(silent, chart);
		await rankings.setCountry(german.id, 'DE');
		await expect(rankings.setCountry(german.id, 'XX')).rejects.toMatchObject({ status: 400 });
		const request = { scope: 'country' as const, page: 0, viewerId: german.id };
		const shown = await rankings.boards.chartBoard(chart.id, 'Standard', 'Expert', request);
		expect(shown?.places.map(({ playerName }) => playerName)).toEqual(['german']);
	});
});

describe('dare links', () => {
	/** A player with a play that is not a full combo, and the link to it. */
	async function dare(title: string) {
		const chart = await publish(title);
		const player = await createPlayer('darer');
		const play = await submit(player, chart, { missed: [7, 8, 9] });
		const links = new ScoreLinks(surreal, storage, () => new Date(now));
		const code = await links.create(player.id, play.id);
		return { chart, player, play, links, code };
	}

	it('are made of one’s own plays only, once each', async () => {
		const { player, play, links, code } = await dare('Own Plays');
		const stranger = await createPlayer('stranger');
		await expect(links.create(stranger.id, play.id)).rejects.toMatchObject({ status: 404 });
		expect(await links.create(player.id, play.id)).toBe(code);
		expect(code).toMatch(/^[a-z2-9]{12}$/);
		expect(await links.find(code)).toMatchObject({ playId: play.id, score: play.score });
		expect(await links.find('aaaaaaaaaaaa')).toBeUndefined();
		await expect(links.remove(stranger.id, code)).rejects.toMatchObject({ status: 404 });
		await links.remove(player.id, code);
		expect(await links.find(code)).toBeUndefined();
	});

	it('keep their ghost after a better play, and name who played better since', async () => {
		const { chart, player, play, links, code } = await dare('Beaten');
		const [better, worse] = await createPlayers('better', 'worse');
		expect(await links.beatenBy(code)).toEqual([]);
		await submit(better, chart);
		await submit(worse, chart, { missed: [10, 20, 30, 40, 50, 60, 70, 80] });
		await submit(player, chart);
		await confirmAll('Beaten');
		await rankings.removeOldRecordings();
		expect(await links.replay(code)).toBeDefined();
		expect(await links.find(code)).toMatchObject({ playId: play.id });
		const beaters = await links.beatenBy(code);
		expect(beaters.map(({ playerName }) => playerName)).toEqual(['better']);
		await links.remove(player.id, code);
		// A confirmed play would keep its recording without the link too
		await surreal.query(surql`UPDATE ${playRecord(play.id)} SET verification = NONE`);
		await rankings.removeOldRecordings();
		expect(await rankings.recordingOf(play.id)).toBeUndefined();
	});

	it('do not exist between players of whom one blocks the other', async () => {
		const { chart, player, links, code } = await dare('Blocked Dare');
		const [blocked, blocker] = await createPlayers('blocked', 'blocker');
		await submit(blocked, chart);
		const friends = new Friends(surreal);
		await friends.block(player.id, blocked.id);
		await friends.block(blocker.id, player.id);
		for (const viewer of [blocked, blocker]) {
			expect(await links.find(code, viewer.id)).toBeUndefined();
			expect(await links.replay(code, viewer.id)).toBeUndefined();
			await expect(links.send(viewer.id, code)).rejects.toMatchObject({ status: 404 });
		}
		expect(await links.find(code)).toBeDefined();
		expect(await links.beatenBy(code)).toEqual([]);
	});

	it('are offered to the headsets of who sent them, for a week', async () => {
		const { player, links, code } = await dare('Sent');
		const friend = await createPlayer('friend');
		expect(await links.sentTo(friend.id)).toBeUndefined();
		await links.send(friend.id, code);
		expect(await links.sentTo(friend.id)).toMatchObject({ dare: { code } });
		now += 8 * 24 * 60 * minute;
		expect(await links.sentTo(friend.id)).toBeUndefined();
		await links.send(friend.id, code);
		await links.remove(player.id, code);
		expect(await links.sentTo(friend.id)).toBeUndefined();
	});

	it('end with the level leaving the site, and with the player leaving the leaderboards', async () => {
		const { chart, player, links, code } = await dare('Ended');
		const level = levelRecord(chart.id);
		await surreal.query(surql`UPDATE ${level} SET visibility = 'draft'`);
		expect(await links.find(code)).toBeUndefined();
		await surreal.query(surql`UPDATE ${level} SET visibility = 'public'`);
		expect(await links.find(code)).toBeDefined();
		await rankings.withdraw(player.id);
		expect(await links.find(code)).toBeUndefined();
		expect(
			await queryRows(surreal, surql`SELECT id FROM ${new RecordId('scoreLink', code)}`)
		).toHaveLength(0);
	});
});

describe('deleting', () => {
	it('a level or an account leaves nothing of the rankings behind', async () => {
		const chart = await publish('Deleted');
		const [player, other] = await createPlayers('player', 'other');
		await submit(player, chart);
		await submit(other, chart, { timingSpread: 0, cutDistance: 0.001 });
		await rankings.removeAllOf(player.id);
		const ofPlayer = await queryRows(
			surreal,
			surql`SELECT id FROM play, rankingPlayer, playTicket WHERE user = ${userRecord(player.id)}`
		);
		expect(ofPlayer).toHaveLength(0);
		await levels.delete(chart.author, chart.id);
		const ofLevel = await queryRows(
			surreal,
			surql`SELECT id FROM play, chart WHERE level = ${levelRecord(chart.id)}`
		);
		expect(ofLevel).toHaveLength(0);
		expect(await entriesFor('play', 'Deleted', 'waiting')).toHaveLength(0);
	});
});
