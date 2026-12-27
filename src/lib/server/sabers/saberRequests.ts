/** What the site's own addresses for sabers and for shapes have in common. */
import { json } from '@sveltejs/kit';
import { services } from '#lib/server/app.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import { publicJson, tooManyRequests } from '#lib/server/levels/publicApiResponse.ts';
import { readUpload } from '#lib/server/levels/uploadRequest.ts';
import type { ModelKind, SaberCard } from '#lib/shared/sabers.ts';
import { findPublicSaber } from './publicSabers';
import { parseSaberConsent, parseSaberDetails, readSaberUpload } from './saberInput';
import { viewableSaber } from './saberPage';
import { listSabersOfOwner, toSaberCard } from './saberRecords';
import { parseSaberSearch, searchSabers, type SaberSearch } from './saberSearch';

export interface FoundModels {
	search: SaberSearch;
	found: SaberCard[];
	hasMore: boolean;
	/** All of the visitor's own, with the first page only. */
	mine: SaberCard[];
}

export async function findModels(
	{ user }: App.Locals,
	parameters: URLSearchParams,
	kind: ModelKind
): Promise<FoundModels> {
	const { surreal } = services();
	const search = parseSaberSearch(parameters);
	const { sabers, hasMore } = await searchSabers(surreal, search, kind);
	let mine: SaberCard[] = [];
	if (user && search.page === 0) mine = await listSabersOfOwner(surreal, user.id, kind);
	return { search, found: sabers.map(toSaberCard), hasMore, mine };
}

export async function publishModel(
	locals: App.Locals,
	request: Request,
	kind: ModelKind
): Promise<Response> {
	const { user, form } = await readUpload(locals, request);
	const details = parseSaberDetails(form);
	const licenceVersion = parseSaberConsent(form, kind);
	const mesh = await readSaberUpload(form, kind);
	const { sabers, activity } = services();
	const id = await sabers.publish(user, { kind, details, mesh, licenceVersion });
	activity.record(user.id, 'sabersPublished', { kind, id });
	return json({ id }, { status: 201 });
}

/** For the previews of the site: whoever may see the model gets it, and it does not count as a download. */
export async function modelForPreview(
	locals: App.Locals,
	id: string,
	kind: ModelKind
): Promise<Response> {
	const { modelHash } = await viewableSaber(locals, id, kind);
	const content = await services().storage.get(modelHash);
	return fileResponse(content, 'application/octet-stream', {
		'Cache-Control': 'private, no-store'
	});
}

/** For the mod. */
export async function publicModel(
	{ clientAddress }: App.Locals,
	id: string,
	kind: ModelKind
): Promise<Response> {
	const refusal = tooManyRequests(clientAddress);
	if (refusal) return refusal;
	const { surreal, settings } = services();
	const model = await findPublicSaber(surreal, id, settings.origin, kind);
	if (!model) return json({ message: `There is no such ${kind}.` }, { status: 404 });
	return publicJson(model);
}
