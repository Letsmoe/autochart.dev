/** Levels in progress that others may watch: what their mappers and their viewers get to know. */
import type { ConfirmedChange } from '#lib/sharing/session.ts';
import type { LevelInProgress } from './levelsInProgress';
import type { Presence } from './liveEditing';
import type { SectionComment } from './sectionComments';
import type { SongLicenceId } from './songLicences';

export const audiences = ['nobody', 'link', 'everybody'] as const;
export type Audience = (typeof audiences)[number];

/** What everybody who edits a level knows about its viewers. */
export interface Viewing {
	audience: Audience;
	/** Of the page that shows the level; empty if it was never open. */
	openLevelId: string;
	/** As it was stated last. */
	songLicence: SongLicenceId | '';
	songSource: string;
	/** Why it cannot be opened, or empty. */
	refusal: string;
}

/** One open editor, as viewers see it. */
export interface WatchedPerson extends Partial<Omit<Presence, 'selectedIds'>> {
	/** Only for telling them apart; not the id that the editor signs its changes with. */
	client: string;
	name: string;
	color: number;
}

/** What the server sends to viewers. */
export type ViewerEvent =
	| { kind: 'start'; revision: number; content?: string }
	| { kind: 'change'; change: ConfirmedChange }
	| { kind: 'people'; people: WatchedPerson[] }
	/** A new comment, or one that has changed. */
	| { kind: 'comment'; comment: SectionComment }
	| { kind: 'commentGone'; id: string }
	| { kind: 'ended'; message: string };

/** One of the unfinished levels that everybody may watch. */
export interface OpenLevelEntry {
	id: string;
	songName: string;
	songAuthorName: string;
	ownerId: string;
	ownerName: string;
	difficulties: LevelInProgress['difficulties'];
	/** ISO 8601 */
	editedAt: string;
	/** Whether somebody edits it now. */
	isLive: boolean;
	viewerCount: number;
	/** Empty for a level without a cover. */
	coverAddress: string;
}

/** Connections of viewers, which are only counted while they are open. */
export const viewerLimits = {
	perLevel: 200,
	altogether: 1000,
	perAddress: 12
};

export const openLevelsPerPage = 20;

const openLevelPattern = /^[a-f0-9]{32}$/;

export function isOpenLevelId(id: string): boolean {
	return openLevelPattern.test(id);
}

/** Of the page that shows it, below the site's address. */
export function watchPath(id: string): string {
	return `watch/${encodeURIComponent(id)}`;
}

export function openLevelPath(id: string): string {
	return `/api/open-levels/${encodeURIComponent(id)}`;
}
