/** Sabers, and shapes for light shows, as pages receive them. */
import type { ModerationState, Visibility } from './catalogue';

/** The 3D models people upload. */
export const modelKinds = ['saber', 'shape'] as const;
export type ModelKind = (typeof modelKinds)[number];

export interface SaberCard {
	id: string;
	kind: ModelKind;
	title: string;
	description: string;
	ownerId: string;
	ownerName: string;
	visibility: Visibility;
	moderation: ModerationState;
	takenDown: boolean;
	triangles: number;
	downloadCount: number;
}

interface ModelPage {
	hasMore: boolean;
	/** All of the visitor's own, only with the first page. */
	mine: SaberCard[];
}

/** What the editor's window for choosing a saber gets at a time. */
export interface SaberPage extends ModelPage {
	sabers: SaberCard[];
}

/** The same for shapes. */
export interface ShapePage extends ModelPage {
	shapes: SaberCard[];
}
