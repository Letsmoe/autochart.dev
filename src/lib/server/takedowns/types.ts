import type { PublishedKind } from '#lib/shared/catalogue.ts';

/**
 * `unconfirmed` until the sender follows the mailed link, `expired` if they do not in time, `held` while the
 * operator has to check it, `active` once the level is down, `countered` after a counter-notice, `upheld` when
 * it has become final or a court action was reported. `restored`, `withdrawn` and `rejected` are ended notices.
 */
export type NoticeStatus =
	| 'unconfirmed'
	| 'held'
	| 'active'
	| 'countered'
	| 'upheld'
	| 'restored'
	| 'withdrawn'
	| 'rejected'
	| 'expired';

export type EndedBy = 'deadline' | 'claimant' | 'operator';

/** While a notice stands, the level is down and no new level may use its song. */
export const standingStatuses: NoticeStatus[] = ['active', 'countered', 'upheld'];
/** A counter-notice takes the strike back until a court action is reported. */
export const strikingStatuses: NoticeStatus[] = ['active', 'upheld'];

export interface Claimant {
	name: string;
	organisation: string;
	address: string;
	country: string;
	email: string;
	phone: string;
	/** Network address the notice came from, for the limits against misuse. */
	clientAddress: string;
}

export interface Claim {
	actingFor: 'owner' | 'agent';
	work: string;
	workReference: string;
	reason: string;
	signature: string;
}

export interface CounterNotice {
	name: string;
	address: string;
	phone: string;
	explanation: string;
	signature: string;
}

export type SubjectKind = PublishedKind;

export interface Notice {
	id: string;
	status: NoticeStatus;
	/** What the notice is about; a level if it is missing. The two fields after it name either. */
	subjectKind?: SubjectKind;
	levelId: string;
	levelTitle: string;
	uploaderId: string;
	claimant: Claimant;
	claim: Claim;
	/** Of all versions of the level. */
	songHashes: string[];
	/** Of the file of a saber or shape. */
	modelHash?: string;
	createdAt: Date;
	confirmedAt?: Date;
	counteredAt?: Date;
	endedBy?: EndedBy;
	takenDownAt?: Date;
	/** Unless a counter-notice comes first, the notice becomes final then. */
	filesDeleteAt?: Date;
	/** When a countered level returns by itself. */
	restoreAt?: Date;
	/** Until when the sender can report a court action. */
	courtDeadline?: Date;
	counter?: CounterNotice;
}
