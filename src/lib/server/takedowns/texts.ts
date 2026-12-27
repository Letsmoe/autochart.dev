/**
 * NEEDS LEGAL REVIEW. Every statement and mail of the takedown process is here and only here.
 * The operator may replace any of them with a JSON file named in TAKEDOWN_TEXTS_FILE.
 * `{name}` marks are filled in when a text is used; `{kind}` is what a notice is about, `level`, `saber` or
 * `shape`, and `{levelTitle}` its title. docs/takedowns.md says which part of the law
 * each statement answers.
 */
export const defaultTexts = {
	// 17 U.S.C. 512(c)(3)(A)(v); DSA art. 16(2)(d)
	goodFaithStatement:
		'I have a good faith belief that the use of the material in the manner complained of is not authorized by the copyright owner, its agent, or the law.',
	// 17 U.S.C. 512(c)(3)(A)(vi)
	accuracyStatement:
		'The information in this notification is accurate, and under penalty of perjury, I am authorized to act on behalf of the owner of an exclusive right that is allegedly infringed.',
	// DSA art. 16(2)(d)
	completenessStatement:
		'I confirm my bona fide belief that the information and allegations in this notice are accurate and complete.',
	// 17 U.S.C. 512(g)(3)(C)
	mistakeStatement:
		'Under penalty of perjury, I state that I have a good faith belief that the material was removed or disabled as a result of mistake or misidentification of the material to be removed or disabled.',
	// 17 U.S.C. 512(g)(3)(D)
	jurisdictionStatement:
		'I consent to the jurisdiction of the Federal District Court for the judicial district in which my address is located, or if my address is outside of the United States, for any judicial district in which the service provider may be found. I will accept service of process from the person who sent the notification or an agent of that person.',
	automatedMeans:
		'This decision was taken automatically because a complete notice was confirmed. No person has checked the claim yet. New levels with the same song are recognised by its sound and refused automatically.',
	automatedMeansSaber:
		'This decision was taken automatically because a complete notice was confirmed. No person has checked the claim yet. Uploads of the same model are recognised by its file and refused automatically.',
	redress:
		'You can object with the form behind the link below, free of charge, for at least six months; a person decides about an objection. You can also turn to an out-of-court dispute settlement body certified under article 21 of the Digital Services Act, and to the courts.',
	legalGround:
		'Alleged infringement of copyright or related rights (17 U.S.C. 512; article 6 and article 16 of Regulation (EU) 2022/2065).',

	confirmSubject: 'Confirm your copyright notice',
	confirmBody:
		'You sent a notice about the {kind} “{levelTitle}”. It counts once you confirm it with the link below. The link works for {hours} hours. If you did not send a notice, ignore this mail.',
	heldSubject: 'Your notice was received and is being checked',
	heldBody:
		'We received your notice about “{levelTitle}”. A person will check it before anything happens.',
	takenDownClaimantSubject: 'Your notice was received: the {kind} is taken down',
	takenDownClaimantBody:
		'We received your notice about “{levelTitle}” and have disabled access to the {kind}. The person who uploaded it may answer with a counter-notice, which we would send to you. You can withdraw your notice or object to a decision with the link below.',
	takenDownUploaderSubject: 'Your {kind} was taken down after a copyright notice',
	takenDownUploaderBody:
		'Access to your {kind} “{levelTitle}” is disabled everywhere, for as long as the notice stands. It was sent by {claimantName} and concerns this work: {work}. Reason given: {reason}. If you believe this is a mistake or a misidentification, you can send a counter-notice with the link below until {deadline}. After that, the files are deleted.',
	counterUploaderSubject: 'Your counter-notice was sent on',
	counterUploaderBody:
		'We sent your counter-notice about “{levelTitle}” to the sender of the notice. Unless they tell us that they have filed a court action, the {kind} returns around {restoreDate}.',
	counterClaimantSubject: 'A counter-notice to your notice',
	counterClaimantBody:
		'The uploader of “{levelTitle}” has sent the counter-notice below. We will restore the {kind} around {restoreDate} unless you tell us before then, with the link below, that you have filed an action seeking a court order to restrain the uploader. Reports are accepted until {courtDeadline}.',
	courtSubject: 'The {kind} stays down: a court action was reported',
	courtBody:
		'The sender of the notice about “{levelTitle}” reported a court action. The {kind} stays disabled until the operator learns of the outcome.',
	restoredSubject: 'The {kind} is restored',
	restoredBody: 'The takedown of “{levelTitle}” no longer stands: {cause}.',
	causeCounter: 'the counter-notice was not answered with a court action',
	causeWithdrawn: 'the sender withdrew the notice',
	causeRejected: 'a person reviewed the notice and rejected it',
	filesGone: 'Its files had already been deleted; it can be uploaded again.',
	finalSubject: 'The takedown is final',
	finalBody:
		'No counter-notice reached us for “{levelTitle}” in time. The files of the {kind} are deleted.',
	noticeStrike:
		'This is strike {number} of {limit} against your account. It goes away if the notice is withdrawn or rejected, or while your counter-notice stands.',
	strikeRule:
		'Strikes count for {days} days. An account with {limit} of them is suspended (17 U.S.C. 512(i)).',
	strikeSubject: 'Your account received a strike',
	strikeBody:
		'A moderator gave your account a strike. Reason: {reason}. This is strike {number} of {limit}. A person decided this, no automated means.',
	strikeRevokedSubject: 'A strike was taken back',
	strikeRevokedBody:
		'A moderator took back a strike your account received. It was given for: {reason}. Strikes that count against your account now: {number} of {limit}.',
	suspendedSubject: 'Your account is suspended',
	suspendedBody:
		'Your account is suspended because it received {limit} strikes within {days} days. We suspend repeat infringers (17 U.S.C. 512(i)). If a copyright notice behind one of them is wrong, send a counter-notice or an objection with the link in its mail. About other strikes, write to {contact}.',
	unsuspendedSubject: 'Your account is no longer suspended',
	unsuspendedBody: 'The suspension of your account has ended. You can sign in again.',
	complaintSubject: 'Your objection was decided',
	complaintBody: 'About “{levelTitle}”, a person decided on your objection: {answer}',
	operatorSubject: 'Takedown queue: {event}',
	operatorBody: 'A notice about “{levelTitle}” needs your attention: {event}.',
	moderationSubject: 'A decision about your content',
	// DSA art. 17(3), for decisions of moderators
	moderationBody:
		'A moderator decided: {action} “{target}”. Facts and reason: {note}. The decision rests on the terms of use of this site and applies to the whole site until it is lifted. A person took it, no automated means.',
	moderationRedress:
		'You can object free of charge within six months by writing to {contact}; a person decides about it. You can also turn to an out-of-court dispute settlement body certified under article 21 of the Digital Services Act, and to the courts.'
};

export type TakedownTexts = typeof defaultTexts;

export function fill(text: string, values: Record<string, string | number> = {}): string {
	return text.replaceAll(/\{(\w+)\}/g, (mark, name: string) => String(values[name] || mark));
}
