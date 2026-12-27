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
import { handled } from '#lib/server/formAction.ts';
import { decideOnLevel } from '#lib/server/moderation/levelDecision.ts';
import { readBadge } from '#lib/server/profiles/profileRecords.ts';
import type { Rating } from '#lib/shared/catalogue.ts';
import { concernsThemselves } from '#lib/shared/permissions.ts';
import { canView, isOwner } from './access';
import { parseLevelDetails } from './levelInput';
import { findLevel, toCard } from './levelRecords';

type LevelEvent = RequestEvent<{ id: string }>;

export async function loadLevelPage({ locals, params }: Pick<LevelEvent, 'locals' | 'params'>) {
	const { surreal, ratings, comments } = services();
	const level = await findLevel(surreal, params.id);
	if (!level || !canView(level, locals.user)) error(404, 'There is no such level.');
	let ownRating: Rating = 0;
	if (locals.user) {
		ownRating = await ratings.ratingOf(locals.user, level.id);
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
			publishedAt: String(level.publishedAt || level.createdAt)
		},
		ownerBadge: await readBadge(surreal, level.ownerId),
		newestComments: await comments.list(level.id),
		ownRating,
		isOwner: isOwner(level, locals.user),
		mayModerate: may(locals.user, 'levels') && !concernsThemselves(locals.user, level.ownerId),
		mayDeleteComments: may(locals.user, 'comments')
	};
}

/** What the page for publishing starts from when a level gets a new version. */
export async function loadOwnLevel(user: SessionUser, id: string) {
	const level = await findLevel(services().surreal, id);
	if (!level || !isOwner(level, user) || !canView(level, user)) return undefined;
	const { description, songLicence, songSource } = level;
	return { ...toCard(level), description, songLicence, songSource };
}

export async function editLevel({ locals, params, request }: LevelEvent) {
	const user = requireConfirmedUser(locals);
	const details = parseLevelDetails(await request.formData());
	await services().levels.changeDetails(user, params.id, details);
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
