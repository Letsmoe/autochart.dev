/** What the editor and the server say to each other while several people edit a level. */
import type { ConfirmedChange, SentChange } from '#lib/sharing/session.ts';
import { progressPath } from './levelsInProgress';
import type { Viewing } from './openLevels';
import type { SectionComment } from './sectionComments';

export type Role = 'owner' | 'mapper';

export interface SharedPerson {
	id: string;
	name: string;
	role: Role;
	/** Whether they want to be named as a mapper of the published level. */
	isCredited: boolean;
}

/** Everything about a shared level but the level. */
export interface SharingDetails {
	/** Of whoever asks. */
	role: Role;
	/** The owner first. Just the owner if the level is not shared. */
	people: SharedPerson[];
	isShared: boolean;
	/** Of the published level it was opened from, or empty. */
	publishedId: string;
	/** Only for the owner; empty without a link. */
	inviteToken: string;
	/** Only for the owner: friends who do not edit the level yet. */
	friends: Pick<SharedPerson, 'id' | 'name'>[];
	/** Whether others may watch. Missing where it was not asked for. */
	viewing?: Viewing;
}

/** What somebody sees who opens an invite link. */
export interface Invitation {
	ownerName: string;
	songName: string;
}

/** Where somebody is. Nothing of it is stored. */
export interface Presence {
	difficultyId: string;
	seconds: number;
	isPlaying: boolean;
	/** Ids of notes, events, cues and light elements. */
	selectedIds: string[];
}

/** One open editor. */
export interface PresentPerson extends Partial<Presence> {
	client: string;
	userId: string;
	name: string;
	/** Counts the colours people get. */
	color: number;
}

/** What the server sends, in this order for each change. */
export type LiveEvent =
	| {
			kind: 'start';
			revision: number;
			/** The packed level at that revision, as compressed JSON in base64. Missing if the browser can catch up. */
			content?: string;
	  }
	| { kind: 'change'; change: ConfirmedChange }
	/** The changes up to this one were looked at; those that did not come back were refused. */
	| { kind: 'handled'; sequence: number }
	| { kind: 'refused'; sequence: number; message: string }
	| { kind: 'people'; people: PresentPerson[] }
	| { kind: 'presence'; client: string; presence: Presence }
	/** Something about who may do what was changed. */
	| { kind: 'sharing' }
	/** How many are watching. */
	| { kind: 'viewers'; count: number }
	/** A new comment, or one that has changed. */
	| { kind: 'comment'; comment: SectionComment }
	| { kind: 'commentGone'; id: string }
	| { kind: 'ended'; message: string };

export interface LiveMessage {
	client: string;
	changes?: SentChange[];
	presence?: Presence;
}

export const liveLimits = {
	/** Besides the owner. */
	members: 9,
	connectionsPerUser: 6,
	connectionsPerLevel: 24,
	messageBytes: 20_000_000,
	/** Each in a minute and for one account. */
	messages: 1500,
	bytes: 120_000_000,
	selectedIds: 400
};

export const clientPattern = /^[a-z0-9]{10,40}$/;

export function livePath(id: string): string {
	return `${progressPath}/${encodeURIComponent(id)}/live`;
}

export function sharingPath(id: string): string {
	return `${progressPath}/${encodeURIComponent(id)}/sharing`;
}
