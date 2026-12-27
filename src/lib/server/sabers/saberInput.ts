/** Reads and validates the forms that publish or change a saber or a shape. Invalid input throws `RequestError`. */
import { RequestError } from '#lib/server/requestError.ts';
import { readGlb } from '#lib/sabers/glb/readGlb.ts';
import { SaberError, saberLimits, type SaberMesh } from '#lib/sabers/model.ts';
import { visibilities, type Visibility } from '#lib/shared/catalogue.ts';
import { formText } from '#lib/shared/formText.ts';
import { uploadLicences } from '#lib/shared/saberLicence.ts';
import type { ModelKind } from '#lib/shared/sabers.ts';

export interface SaberDetails {
	title: string;
	description: string;
	visibility: Visibility;
}

export function parseSaberDetails(form: FormData): SaberDetails {
	const title = formText(form, 'title').trim();
	const description = formText(form, 'description').replaceAll('\r\n', '\n').trim();
	const visibility = formText(form, 'visibility') as Visibility;
	if (!title || title.length > saberLimits.titleLength) {
		throw new RequestError(400, `The name needs 1 to ${saberLimits.titleLength} characters.`);
	}
	if (description.length > saberLimits.descriptionLength) {
		throw new RequestError(
			400,
			`The description may have ${saberLimits.descriptionLength} characters.`
		);
	}
	if (!visibilities.includes(visibility)) {
		throw new RequestError(400, 'Choose draft, unlisted or public.');
	}
	return { title, description, visibility };
}

/** The version of the words the uploader agreed to. */
export function parseSaberConsent(form: FormData, kind: ModelKind = 'saber'): string {
	const { version } = uploadLicences[kind];
	if (form.get('madeOrHoldsRights') !== 'yes' || form.get('licence') !== 'yes') {
		throw new RequestError(
			400,
			`Confirm that you hold the rights to the ${kind} and that we may hand it out.`
		);
	}
	if (form.get('licenceVersion') !== version) {
		throw new RequestError(
			409,
			`The terms for ${kind}s have changed. Reload the page to read them.`
		);
	}
	return version;
}

/** The uploaded .glb as a saber or a shape. Nothing else of the file is kept. */
export async function readSaberUpload(
	form: FormData,
	kind: ModelKind = 'saber'
): Promise<SaberMesh> {
	const model = form.get('model');
	if (!(model instanceof File) || model.size === 0) {
		throw new RequestError(400, `Attach the ${kind} as a .glb file.`);
	}
	if (model.size > saberLimits.uploadBytes) {
		const megabytes = saberLimits.uploadBytes / 1_000_000;
		throw new RequestError(413, `A ${kind} may be up to ${megabytes} MB.`);
	}
	try {
		return readGlb(new Uint8Array(await model.arrayBuffer()), kind);
	} catch (failure) {
		if (failure instanceof SaberError) throw new RequestError(400, failure.message);
		throw failure;
	}
}
