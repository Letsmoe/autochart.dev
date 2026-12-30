/** Tickets for plays, and taking in the recording of one. */
import { RecordId, surql, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { consentVersion } from '#lib/shared/rankings/consent.ts';
import { flagsOf } from '#lib/shared/rankings/playLimits.ts';
import { mirroredObjects, type ChartObject } from './chartObjects';
import type { Charts } from './charts';
import { handResultsOf, type HandResults } from './handResults';
import { noteResultsOf } from './noteResults';
import { mostAlike } from './movementLikeness';
import { checkPlay, noteSpanOf, type CheckedPlay } from './playChecks';
import {
	newRankingId,
	playerRecord,
	playRecord,
	type ChartRow,
	type NearestPlay,
	type PlayerRow,
	type PlayRow
} from './rankingRecords';
import { recalculatedScore, type ScoredPlay } from './recalculatedScore';
import { readRecording, type Frame, type Recording } from './recording';
import type { Standings } from './standings';
import type { VerificationQueue } from './verificationQueue';

export const ticketRules = { open: 10, days: 14 };

/** The game rounds some points differently from the site. */
const scoreSlack = 0.01;
const playsCompared = 200;
const day = 86_400_000;

export interface AcceptedPlay {
	id: string;
	levelId: string;
	score: number;
	accuracy: number;
	/** Whether it is the player's best on this difficulty. */
	isBest: boolean;
	isBeingChecked: boolean;
}

interface Ticket {
	id: RecordId;
	user: RecordId;
	issuedAt: { toDate(): Date };
}

interface JudgedPlay {
	chart: ChartRow;
	scored: ScoredPlay;
	checked: CheckedPlay;
	accuracy: number;
	objects: ChartObject[];
	frames: Frame[];
	nearestPlay?: NearestPlay;
}

function ticketRecord(ticket: string): RecordId {
	return new RecordId('playTicket', ticket);
}

/** The mod tries again after these two and drops the play after the others. */
const playRefusals = { badTicket: 410, tooEarly: 425 };

export class Plays {
	constructor(
		private readonly surreal: Surreal,
		private readonly storage: BlobStorage,
		private readonly charts: Charts,
		private readonly standings: Standings,
		private readonly queue: VerificationQueue,
		private readonly now: () => Date
	) {}

	/** All open tickets of the account's headset, oldest first, filled up with new ones. */
	async openTickets(userId: string, headsetId: string): Promise<string[]> {
		await this.requirePlayer(userId);
		const oldest = new Date(this.now().getTime() - ticketRules.days * day);
		const user = userRecord(userId);
		await this.surreal.query(
			surql`DELETE playTicket WHERE user = ${user} AND issuedAt < ${oldest}`
		);
		const known = await queryRows<{ ticket: string }>(
			this.surreal,
			surql`SELECT record::id(id) AS ticket, issuedAt FROM playTicket
				WHERE user = ${user} AND headsetId = ${headsetId} ORDER BY issuedAt`
		);
		const open = known.map(({ ticket }) => ticket);
		const missing = Math.max(0, ticketRules.open - open.length);
		const added = Array.from({ length: missing }, () => crypto.randomUUID().replaceAll('-', ''));
		const issuedAt = this.now();
		for (const ticket of added) {
			await this.surreal.query(
				surql`CREATE ${ticketRecord(ticket)} CONTENT ${{ user, headsetId, issuedAt }}`
			);
		}
		return [...open, ...added];
	}

	/** Has to run under the lock of `Rankings`. Throws RequestError for a play that is not taken. */
	async submit(userId: string, file: Uint8Array): Promise<AcceptedPlay> {
		const player = await this.requirePlayer(userId);
		const recording = readRecording(file);
		const ticket = await this.requireTicket(userId, recording.head.ticket);
		const judged = await this.judge(recording);
		const playedUntil = this.requireTime(player, ticket, judged.chart);
		await this.refuseKnownMovement(judged.checked.movementHash);
		judged.nearestPlay = await this.findNearestPlay(userId, judged);
		await this.surreal.query(surql`DELETE ${ticket.id}`);
		await this.surreal.query(surql`UPDATE ${player.id} SET playedUntil = ${playedUntil}`);
		return this.store(player, judged, file);
	}

	private async requirePlayer(userId: string): Promise<PlayerRow> {
		const player = await queryFirst<PlayerRow>(
			this.surreal,
			surql`SELECT * FROM ${playerRecord(userId)}`
		);
		if (player?.consentVersion !== consentVersion) {
			throw new RequestError(403, 'Agree to the rankings on the website first.');
		}
		if (player.excluded) throw new RequestError(403, 'This account is excluded from the rankings.');
		return player;
	}

	private async requireTicket(userId: string, id: string): Promise<Ticket> {
		const ticket = await queryFirst<Ticket>(this.surreal, surql`SELECT * FROM ${ticketRecord(id)}`);
		if (!ticket || idOf(ticket.user) !== userId) {
			throw new RequestError(playRefusals.badTicket, 'This play has no valid ticket.');
		}
		const age = this.now().getTime() - ticket.issuedAt.toDate().getTime();
		if (age > ticketRules.days * day)
			throw new RequestError(playRefusals.badTicket, 'The ticket is too old.');
		return ticket;
	}

	private async judge(recording: Recording): Promise<JudgedPlay> {
		const { head, events, frames } = recording;
		const chart = await this.charts.find(head);
		let objects = await this.charts.objectsOf(chart);
		if (head.isLeftHanded) objects = mirroredObjects(objects);
		const scored = recalculatedScore(objects, events);
		if (Math.abs(scored.score - head.score) > chart.maxScore * scoreSlack) {
			throw new RequestError(422, 'The score does not follow from the recorded cuts.');
		}
		const accuracy = Math.min(1, scored.score / Math.max(1, chart.maxScore));
		const checked = checkPlay(recording, scored, accuracy);
		return { chart, objects, scored, accuracy, checked, frames };
	}

	/** Nobody can report more minutes of play than have passed. */
	private requireTime(player: PlayerRow, ticket: Ticket, { playedSeconds }: ChartRow): Date {
		let start = ticket.issuedAt.toDate().getTime();
		if (player.playedUntil) start = Math.max(start, player.playedUntil.toDate().getTime());
		const end = start + playedSeconds * 1000;
		if (end > this.now().getTime()) {
			throw new RequestError(playRefusals.tooEarly, 'Less time has passed than the level lasts.');
		}
		return new Date(end);
	}

	private async refuseKnownMovement(movementHash: string): Promise<void> {
		const known = await queryFirst(
			this.surreal,
			surql`SELECT id FROM play WHERE movementHash = ${movementHash} LIMIT 1`
		);
		if (known) throw new RequestError(409, 'This play is already known.');
	}

	/** Looks among the best plays of other players for the one with the most similar movement. */
	private async findNearestPlay(
		userId: string,
		judged: JudgedPlay
	): Promise<NearestPlay | undefined> {
		const { chart, checked, scored, frames, accuracy } = judged;
		const others = await queryRows<{ id: RecordId; signature: number[] }>(
			this.surreal,
			surql`SELECT id, signature FROM play WHERE chart = ${chart.id}
				AND isBest = true AND user != ${userRecord(userId)} LIMIT ${playsCompared}`
		);
		const nearest = mostAlike(frames, noteSpanOf(scored.hits), others);
		if (nearest === undefined) return undefined;
		const { distance, seconds, isMirrored, shift, known } = nearest;
		checked.measures.nearestPlay = distance;
		checked.flags = flagsOf(checked.measures, accuracy);
		return { play: known.id, seconds, isMirrored, shift };
	}

	/** Only for players who allow their progress. */
	private handResultsFor(player: PlayerRow, { scored }: JudgedPlay): HandResults | undefined {
		if (!player.progressAllowedAt) return undefined;
		return handResultsOf(scored.hits);
	}

	/** Only for players who allow hints, and for the maker of the level. */
	private noteResultsFor(player: PlayerRow, judged: JudgedPlay): Uint8Array | undefined {
		const isOwnLevel = idOf(judged.chart.author) === idOf(player.user);
		if (!player.hintsAllowedAt && !isOwnLevel) return undefined;
		return noteResultsOf(judged.objects, judged.scored.hits);
	}

	private async store(
		player: PlayerRow,
		judged: JudgedPlay,
		file: Uint8Array
	): Promise<AcceptedPlay> {
		const { chart, scored, checked, accuracy } = judged;
		const userId = idOf(player.user);
		const user = userRecord(userId);
		const record = playRecord(newRankingId());
		const recording = await this.storage.put(file);
		const { score, missCount, maxCombo } = scored;
		const play = {
			chart: chart.id,
			level: chart.level,
			user,
			score,
			accuracy,
			missCount,
			maxCombo,
			...checked,
			nearestPlay: judged.nearestPlay,
			handResults: this.handResultsFor(player, judged),
			noteResults: this.noteResultsFor(player, judged),
			recording,
			recordingBytes: file.length
		};
		await this.surreal.query(surql`CREATE ${record} CONTENT ${play}`);
		if (checked.flags.length > 0) {
			await this.queue.askForPlay(await this.stored(record), ['flagged']);
		}
		await this.standings.refreshPlays(chart.id, user);
		const { isBest, verification } = await this.stored(record);
		const isBeingChecked = verification !== undefined;
		return {
			id: idOf(record),
			levelId: idOf(chart.level),
			score,
			accuracy,
			isBest,
			isBeingChecked
		};
	}

	private async stored(play: RecordId): Promise<PlayRow> {
		const [row] = await queryRows<PlayRow>(this.surreal, surql`SELECT * FROM ${play}`);
		return row;
	}
}
