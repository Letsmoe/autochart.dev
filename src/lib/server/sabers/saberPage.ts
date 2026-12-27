/** The data and form actions of a saber's or shape's page. */
import { error, type RequestEvent } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { may, requireConfirmedUser, requirePermission } from '#lib/server/auth/guards.ts';
import { handled } from '#lib/server/formAction.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { isOwnSaber, ownSabers } from '#lib/sabers/ownSabers.ts';
import { formText } from '#lib/shared/formText.ts';
import { concernsThemselves } from '#lib/shared/permissions.ts';
import type { ModelKind } from '#lib/shared/sabers.ts';
import { decideOnSaber } from './saberDecision';
import { parseSaberDetails } from './saberInput';
import { canViewSaber, findSaber, isSaberOwner, toSaberCard, type SaberRow } from './saberRecords';

type SaberEvent = RequestEvent<{ id: string }>;

/** A saber or shape the visitor may see. A hidden one gets the same 404 as a missing one. */
export async function viewableSaber(
	locals: App.Locals,
	id: string,
	kind: ModelKind
): Promise<SaberRow> {
	const saber = await findSaber(services().surreal, id);
	if (saber?.kind !== kind || !canViewSaber(saber, locals.user)) {
		throw new RequestError(404, `There is no such ${kind}.`);
	}
	return saber;
}

/** What the page about a published one shows. */
function shownOnPage(saber: SaberRow, { user }: App.Locals) {
	return {
		saber: { ...toSaberCard(saber), publishedAt: String(saber.publishedAt || saber.createdAt) },
		isOwner: isSaberOwner(saber, user),
		mayModerate: may(user, 'models') && !concernsThemselves(user, saber.ownerId)
	};
}

export async function loadShapePage({ locals, params }: Pick<SaberEvent, 'locals' | 'params'>) {
	const shape = await findSaber(services().surreal, params.id);
	if (shape?.kind !== 'shape' || !canViewSaber(shape, locals.user)) {
		error(404, 'There is no such shape.');
	}
	const { saber, ...rights } = shownOnPage(shape, locals);
	return { shape: saber, ...rights };
}

/** One of the designs of the site has no record, only its description. */
export async function loadSaberPage({ locals, params }: Pick<SaberEvent, 'locals' | 'params'>) {
	const { id } = params;
	if (isOwnSaber(id)) {
		const design = ownSabers.find((saber) => saber.id === id);
		return { design, saber: undefined, isOwner: false, mayModerate: false };
	}
	const saber = await findSaber(services().surreal, id);
	if (saber?.kind !== 'saber' || !canViewSaber(saber, locals.user)) {
		error(404, 'There is no such saber.');
	}
	return { design: undefined, ...shownOnPage(saber, locals) };
}

export async function editSaber({ locals, params, request }: SaberEvent) {
	const user = requireConfirmedUser(locals);
	const details = parseSaberDetails(await request.formData());
	await services().sabers.changeDetails(user, params.id, details);
	return { saved: true };
}

export async function moderateSaber({ locals, params, request }: SaberEvent) {
	const admin = requirePermission(locals, 'models');
	const form = await request.formData();
	const decision = { admin, targetId: params.id, note: formText(form, 'note') };
	return handled(async () => {
		await decideOnSaber(decision, formText(form, 'state'));
		return { saved: true };
	});
}
