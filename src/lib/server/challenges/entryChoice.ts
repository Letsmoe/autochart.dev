/** What the page of a level offers its owner about the challenge. */
import { services } from '#lib/server/app.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { isOwner } from '#lib/server/levels/access.ts';
import { findLevel } from '#lib/server/levels/levelRecords.ts';
import type { EntryChoice } from '#lib/shared/challenges.ts';

export async function entryChoice(
	user: SessionUser | undefined,
	levelId: string
): Promise<EntryChoice | undefined> {
	if (!user) return undefined;
	const { surreal, challenges } = services();
	const level = await findLevel(surreal, levelId);
	if (!level || !isOwner(level, user)) return undefined;
	const challenge = await challenges.current();
	if (!challenge || challenges.phaseOf(challenge) !== 'mapping') return undefined;
	const entry = await challenges.entryOf(user.id, challenge.id);
	const isEntered = entry === level.id;
	if (!isEntered && (await challenges.refusalFor(challenge, level))) return undefined;
	const hasOtherEntry = entry !== undefined && !isEntered;
	return { challengeId: challenge.id, title: challenge.title, isEntered, hasOtherEntry };
}
