/**
 * NEEDS LEGAL REVIEW. What somebody agrees to when they publish a saber or a shape. Its record keeps the version,
 * so new words need a new version.
 */
import type { ModelKind } from './sabers';

export interface UploadLicence {
	version: string;
	/** Sent as `madeOrHoldsRights`. */
	rights: string;
	/** Sent as `licence`. */
	licence: string;
}

export const saberLicence: UploadLicence = {
	version: '2026-12-31',
	rights: 'I made this saber, or I’m allowed to share it.',
	licence:
		'It stays mine. AutoChart may store, convert and share it for free until I delete it. Players may use it in the game and keep the copies they have.'
};

export const shapeLicence: UploadLicence = {
	version: '2026-12-31',
	rights: 'I made this shape, or I’m allowed to share it.',
	licence:
		'It stays mine. AutoChart may store, convert and share it for free, and everyone may use it in their levels. If I delete it, it disappears from those levels, but players keep the copies they have.'
};

export const uploadLicences: Record<ModelKind, UploadLicence> = {
	saber: saberLicence,
	shape: shapeLicence
};
