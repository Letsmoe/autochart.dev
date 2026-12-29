/** The rules of the weekly mapping challenge that need no database. */
import type { LevelCard } from './catalogue';
import type { SongLicenceId } from './songLicences';

export type ChallengePhase = 'upcoming' | 'mapping' | 'voting' | 'results';

export interface ChallengeTimes {
	mappingStartsAt: Date;
	mappingEndsAt: Date;
	votingEndsAt: Date;
}

export const challengeTitleLength = 80;

/** How much longer or shorter the song of an entry may be than that of the challenge. */
export const songDurationTolerance = 10;

export function phaseAt(times: ChallengeTimes, now: Date): ChallengePhase {
	if (now < times.mappingStartsAt) return 'upcoming';
	if (now < times.mappingEndsAt) return 'mapping';
	if (now < times.votingEndsAt) return 'voting';
	return 'results';
}

export function overlaps(first: ChallengeTimes, second: ChallengeTimes): boolean {
	if (first.votingEndsAt <= second.mappingStartsAt) return false;
	return second.votingEndsAt > first.mappingStartsAt;
}

/** FNV-1a. */
function hashOf(text: string): number {
	let hash = 0x811c9dc5;
	for (let index = 0; index < text.length; index += 1) {
		hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193) >>> 0;
	}
	return hash;
}

/** An order that does not tell who entered first: the same for one seed, another for the next. */
export function shuffled<Entry extends { id: string }>(entries: Entry[], seed: string): Entry[] {
	return [...entries].sort(
		(first, second) => hashOf(`${seed} ${first.id}`) - hashOf(`${seed} ${second.id}`)
	);
}

/** Every entry with the most votes; none if nobody voted. */
export function winnersOf(votes: Map<string, number>): string[] {
	const most = Math.max(0, ...votes.values());
	if (most === 0) return [];
	return [...votes].filter(([, count]) => count === most).map(([id]) => id);
}

const timeUnits = [
	{ name: 'day', seconds: 86_400 },
	{ name: 'hour', seconds: 3600 },
	{ name: 'minute', seconds: 60 }
];

/** Like “3 days left”, in the largest unit that fits, rounded down. */
export function timeLeft(until: Date, now: Date): string {
	const seconds = (until.getTime() - now.getTime()) / 1000;
	const unit = timeUnits.find((candidate) => seconds >= candidate.seconds);
	if (unit === undefined) return 'less than a minute left';
	const count = Math.floor(seconds / unit.seconds);
	if (count === 1) return `1 ${unit.name} left`;
	return `${count} ${unit.name}s left`;
}

/** What pages show of a challenge; the times are ISO 8601. */
export interface ChallengeSummary {
	id: string;
	title: string;
	songName: string;
	songAuthorName: string;
	songLicence: SongLicenceId;
	songSource: string;
	phase: ChallengePhase;
	mappingStartsAt: string;
	mappingEndsAt: string;
	votingEndsAt: string;
}

export interface ChallengeEntry {
	level: LevelCard;
	/** Missing until voting ended. */
	votes: number | undefined;
	winner: boolean;
}

export interface ChallengeView {
	challenge: ChallengeSummary;
	entries: ChallengeEntry[];
}

/** Such as “Voting, 2 days left”. */
export function phaseText(challenge: ChallengeSummary, now: Date): string {
	if (challenge.phase === 'mapping') {
		return `Mapping, ${timeLeft(new Date(challenge.mappingEndsAt), now)}`;
	}
	if (challenge.phase === 'voting') {
		return `Voting, ${timeLeft(new Date(challenge.votingEndsAt), now)}`;
	}
	if (challenge.phase === 'upcoming') return 'Planned';
	return 'Ended';
}

/** What the page of an own level offers about the current challenge. */
export interface EntryChoice {
	challengeId: string;
	title: string;
	isEntered: boolean;
	/** Whether another level of theirs is entered, which this one would replace. */
	hasOtherEntry: boolean;
}
