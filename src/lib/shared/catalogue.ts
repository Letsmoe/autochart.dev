// Values that forms, filters and the server agree on.
import type { ModelKind } from './sabers';

export const visibilities = ['draft', 'unlisted', 'public'] as const;
export type Visibility = (typeof visibilities)[number];

export type ModerationState = 'visible' | 'hidden' | 'removed';

export const difficultyNames = ['Easy', 'Normal', 'Hard', 'Expert', 'ExpertPlus'];

export const reportReasons = {
	offensive: 'Offensive or illegal content',
	broken: 'Broken or unplayable',
	spam: 'Spam or misleading',
	other: 'Something else'
};
export type ReportReason = keyof typeof reportReasons;

/** What others get as files: copyright notices are about one of these. */
export type PublishedKind = 'level' | 'openLevel' | ModelKind;

/** What can be reported. */
export type ReportKind = PublishedKind | 'profile' | 'playlist' | 'pattern' | 'stage';

/** How texts name them. */
export const kindNames: Record<ReportKind, string> = {
	level: 'level',
	openLevel: 'unfinished level',
	saber: 'saber',
	shape: 'shape',
	profile: 'profile',
	playlist: 'playlist',
	pattern: 'pattern',
	stage: 'stage'
};

/** The page of something that was reported, below the site's address. */
export function kindPath(kind: ReportKind, id: string) {
	if (kind === 'profile') return `users/${id}` as const;
	if (kind === 'openLevel') return `watch/${id}` as const;
	return `${kind}s/${id}` as const;
}

/**
 * `deleted` if the owner deleted what was reported; the others are what a moderator did: the states of
 * levels, sabers and shapes, and what was taken off a profile.
 */
export type ReportOutcome =
	'dismissed' | 'deleted' | 'pictureRemoved' | 'bioRemoved' | ModerationState;

/** A report as moderators see it. */
export interface ReportEntry {
	id: string;
	kind: ReportKind;
	subjectId: string;
	subjectTitle: string;
	/** Of what was reported now; none if it does not exist any more. */
	subjectState?: ModerationState;
	/** Of what was reported; none once it is gone. */
	subjectOwnerId?: string;
	reason: ReportReason;
	details: string;
	contactAddress?: string;
	reporterName?: string;
	createdAt: string;
	/** From here on only of settled reports. */
	resolvedAt?: string;
	outcome?: ReportOutcome;
	decidedBy?: string;
}

export const levelLimits = {
	/** With the song. `BODY_SIZE_LIMIT` has to leave room for the rest of the form. */
	archiveBytes: 40 * 1000 * 1000,
	unpackedBytes: 200 * 1000 * 1000,
	files: 60,
	shortestSongSeconds: 10,
	songSeconds: 3600,
	titleLength: 80,
	descriptionLength: 2000,
	tagCount: 5,
	tagLength: 24,
	levelsPerUser: 200,
	versionsKept: 10
};

export type Rating = 1 | -1 | 0;

export const reportDetailsLength = 2000;

export interface DifficultySummary {
	characteristic: string;
	name: string;
	notes: number;
	bombs: number;
	walls: number;
	arcs: number;
	chains: number;
	lightEvents: number;
	notesPerSecond: number;
}

export interface LevelCard {
	id: string;
	title: string;
	ownerId: string;
	ownerName: string;
	songName: string;
	songAuthorName: string;
	levelAuthorName: string;
	durationSeconds: number;
	difficulties: DifficultySummary[];
	tags: string[];
	downloadCount: number;
	upCount: number;
	downCount: number;
	visibility: Visibility;
	moderation: ModerationState;
	takenDown: boolean;
	/** Whether less than a tenth of it was edited by hand. */
	aiGenerated: boolean;
	/** Of a small square picture; empty for a level without a cover. */
	coverAddress: string;
}
