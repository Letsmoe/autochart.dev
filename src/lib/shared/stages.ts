/** Saved stages as pages receive them, and their limits. */
import type { ModerationState } from './catalogue';

export const stageLimits = {
	nameLength: 40,
	/** Of the saved stage as JSON. */
	contentBytes: 500_000,
	/** Of all elements together, copies included. */
	copies: 5_000,
	/** Different uploaded shapes. */
	shapes: 10,
	/** Of all copies of uploaded shapes together. */
	shapeTriangles: 2_000_000,
	pictureUploadBytes: 1_000_000,
	stagesPerUser: 30,
	/** Saved stages, their pictures and their uploaded shapes together. */
	accountBytes: 50_000_000
};

export const stagePicture = { width: 640, height: 360 };

export interface StageSummary {
	id: string;
	name: string;
	environmentName: string;
	isPublic: boolean;
	moderation: ModerationState;
	ownerId: string;
	ownerName: string;
	pictureAddress: string;
}

export interface StagePage {
	stages: StageSummary[];
	hasMore: boolean;
}
