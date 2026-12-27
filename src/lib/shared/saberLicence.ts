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
	version: '2026-12-25',
	rights:
		'I made this saber myself, or I hold the rights that are needed to publish it here. It does not copy a brand, a character, or somebody else’s model without their permission.',
	licence:
		'I allow this site, free of charge and everywhere, to store the saber, to convert it, and to show it and hand it out to players on the site and in AutoChart, for as long as it is published here. Players may use it in the game, in colours of their own. I can end this at any time by deleting the saber; copies that players already have stay theirs to use.'
};

export const shapeLicence: UploadLicence = {
	version: '2026-12-25',
	rights:
		'I made this shape myself, or I hold the rights that are needed to publish it here. It does not copy a brand, a character, or somebody else’s model without their permission.',
	licence:
		'I allow this site, free of charge and everywhere, to store the shape, to convert it, and to show it and hand it out on the site and in AutoChart, for as long as it is published here. While it is public or unlisted, everybody may use it in the light shows of their levels, in any size and colour. I can end this at any time by deleting the shape, which then disappears from those levels; copies that players already have stay theirs to use.'
};

export const uploadLicences: Record<ModelKind, UploadLicence> = {
	saber: saberLicence,
	shape: shapeLicence
};
