import { adminAction, type AdminForm } from '#lib/server/admin/adminAction.ts';
import { services } from '#lib/server/app.ts';
import { requirePermission, type SessionUser } from '#lib/server/auth/guards.ts';
import { decideOnLevel } from '#lib/server/moderation/levelDecision.ts';
import { decideOnPattern } from '#lib/server/patterns/patternDecision.ts';
import { decideOnPlaylist } from '#lib/server/playlists/playlistDecision.ts';
import { clearBio, clearPicture } from '#lib/server/profiles/profileModeration.ts';
import {
	dismissReport,
	listOpenReports,
	listSettledReports,
	parsePage,
	reopenReport
} from '#lib/server/moderation/reportQueue.ts';
import { reportsFor } from '#lib/server/moderation/reportView.ts';
import { decideOnSaber } from '#lib/server/sabers/saberDecision.ts';
import { decideOnOpenLevel } from '#lib/server/sharing/openLevelModeration.ts';
import { decideOnStage } from '#lib/server/stages/stageDecision.ts';
import type { ReportKind } from '#lib/shared/catalogue.ts';
import { formText } from '#lib/shared/formText.ts';
import { modelKinds } from '#lib/shared/sabers.ts';
import type { Actions, PageServerLoad } from './$types';

async function readQueue(viewer: SessionUser, url: URL) {
	const { surreal } = services();
	const showsSettled = url.searchParams.get('show') === 'settled';
	if (!showsSettled) {
		const reports = reportsFor(viewer, await listOpenReports(surreal));
		return { showsSettled, page: 0, hasMore: false, reports };
	}
	const page = parsePage(url.searchParams);
	const { reports, hasMore } = await listSettledReports(surreal, page);
	return { showsSettled, page, hasMore, reports: reportsFor(viewer, reports) };
}

export const load: PageServerLoad = async ({ locals, url }) => {
	const viewer = requirePermission(locals, 'reports');
	return readQueue(viewer, url);
};

const reportKinds: ReportKind[] = [
	'level',
	'openLevel',
	'pattern',
	'stage',
	'profile',
	'playlist',
	...modelKinds
];

function kindOf(form: FormData): ReportKind {
	const kind = formText(form, 'kind');
	return reportKinds.find((known) => known === kind) || 'level';
}

function moderate({ decision, form }: AdminForm) {
	const state = formText(form, 'state');
	const kind = kindOf(form);
	if (kind === 'level') return decideOnLevel(decision, state);
	if (kind === 'openLevel') return decideOnOpenLevel(decision, state);
	if (kind === 'pattern') return decideOnPattern(decision, state);
	if (kind === 'playlist') return decideOnPlaylist(decision, state);
	if (kind === 'stage') return decideOnStage(decision, state);
	return decideOnSaber(decision, state);
}

export const actions: Actions = {
	moderate: adminAction('reports', moderate),
	removePicture: adminAction('reports', ({ decision }) => clearPicture(decision)),
	removeBio: adminAction('reports', ({ decision }) => clearBio(decision)),
	dismiss: adminAction('reports', ({ decision, form }) =>
		dismissReport(services().surreal, decision, kindOf(form))
	),
	reopen: adminAction('reports', ({ decision, form }) =>
		reopenReport(services().surreal, decision, kindOf(form))
	)
};
