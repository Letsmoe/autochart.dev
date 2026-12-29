/** The data and form actions of a level's page. */
import { formText } from '#lib/shared/formText.ts';
import { error, type RequestEvent } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import {
	may,
	requireConfirmedUser,
	requirePermission,
	type SessionUser
} from '#lib/server/auth/guards.ts';
import { clipRightsOf } from '#lib/server/clips/clipRights.ts';
import { handled } from '#lib/server/formAction.ts';
import { decideOnLevel } from '#lib/server/moderation/levelDecision.ts';
import { readBadge } from '#lib/server/profiles/profileRecords.ts';
import { readAdvice, readFits, type LevelFits } from '#lib/server/rankings/difficultyAdvice.ts';
import { readStageMakers } from '#lib/server/stages/stageCredits.ts';
import type { Rating } from '#lib/shared/catalogue.ts';
import { concernsThemselves } from '#lib/shared/permissions.ts';
import { mappersOf } from '#lib/server/sharing/mappers.ts';
import { canView, isOwner } from './access';
import { parseLevelDetails } from './levelInput';
import { findLevel, toCard } from './levelRecords';
import { isRemixable, remixLinks } from './remixes';
import { sharingOf } from './sharing';

type LevelEvent = RequestEvent<{ id: string }>;

export async function loadLevelPage({ locals, params }: Pick<LevelEvent, 'locals' | 'params'>) {
	const { surreal, ratings, comments, follows, settings } = services();
	const level = await findLevel(surreal, params.id);
	if (!level || !canView(level, locals.user)) error(404, 'There is no such level.');
	let ownRating: Rating = 0;
	let fits: LevelFits = {};
	if (locals.user) {
		ownRating = await ratings.ratingOf(locals.user, level.id);
		const advice = await readAdvice(surreal, locals.user.id, new Date());
		const found = await readFits(surreal, advice, [level.id]);
		fits = found[level.id] || {};
	}
	return {
		level: {
			...toCard(level),
			description: level.description,
			songLicence: level.songLicence,
			songSource: level.songSource,
			beatsPerMinute: level.beatsPerMinute,
			environmentName: level.environmentName,
			versionNumber: level.versionNumber,
			remixAllowed: level.remixAllowed === true,
			publishedAt: String(level.publishedAt || level.createdAt)
		},
		mappers: await mappersOf(surreal, level.id),
		clip: clipRightsOf(level),
		ownerBadge: await readBadge(surreal, level.ownerId),
		ownerFollow: await follows.state(level.ownerId, locals.user?.id),
		stageMakers: await readStageMakers(surreal, level.id, locals.user?.id),
		newestComments: await comments.list(level.id),
		ownRating,
		fits,
		sharing: sharingOf(level, settings.origin),
		isOwner: isOwner(level, locals.user),
		remix: await remixLinks(surreal, level),
		mayRemix: isRemixable(level) && !isOwner(level, locals.user),
		mayModerate: may(locals.user, 'levels') && !concernsThemselves(locals.user, level.ownerId),
		mayDeleteComments: may(locals.user, 'comments')
	};
}

/** What the page for publishing starts from when a level gets a new version. */
export async function loadOwnLevel(user: SessionUser, id: string) {
	const level = await findLevel(services().surreal, id);
	if (!level || !isOwner(level, user) || !canView(level, user)) return undefined;
	const { description, songLicence, songSource } = level;
	const remixAllowed = level.remixAllowed === true;
	return { ...toCard(level), description, songLicence, songSource, remixAllowed };
}

export async function editLevel({ locals, params, request }: LevelEvent) {
	const user = requireConfirmedUser(locals);
	const details = parseLevelDetails(await request.formData());
	const { levels, openLevels } = services();
	const { visibility } = await levels.ownedLevel(user, params.id);
	await levels.changeDetails(user, params.id, details);
	if (visibility === 'draft') await openLevels.finish(params.id);
	return { saved: true };
}

export async function moderateLevel({ locals, params, request }: LevelEvent) {
	const admin = requirePermission(locals, 'levels');
	const form = await request.formData();
	const decision = { admin, targetId: params.id, note: formText(form, 'note') };
	return handled(async () => {
		await decideOnLevel(decision, formText(form, 'state'));
		return { saved: true };
	});
}
