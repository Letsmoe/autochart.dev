/** What the server and the pages agree on about player profiles. */
import type { SaberChoice } from '#lib/elements/levelData.ts';

export const bioLength = 300;
/** Of the file that is uploaded, which the page has cropped and scaled down already. */
export const pictureUploadBytes = 2_000_000;
/** Of the stored square picture. */
export const picturePixels = 256;
export const pictureTypes = ['image/png', 'image/jpeg', 'image/webp'];
export const picturePath = '/api/profile/picture';

/** What stands for a person next to their name. */
export interface ProfileBadge {
	/** Empty without a picture. */
	pictureAddress: string;
	/** Such as `#c81414`; empty if none was chosen. */
	color: string;
}

export const emptyBadge: ProfileBadge = { pictureAddress: '', color: '' };

/** What an account chose for its profile page. Empty strings and missing values stand for no choice. */
export interface ProfileChoices {
	bio: string;
	color: string;
	/** The environment name of the stage behind the profile. */
	stage: string;
	favouriteLevelId: string;
	saber: SaberChoice | undefined;
}

/** A level as it is offered and shown while choosing the favourite one. */
export interface LevelOption {
	id: string;
	title: string;
	ownerName: string;
	coverAddress: string;
}

/** Who made something, as it is shown beside it. */
export interface Maker {
	id: string;
	name: string;
	badge: ProfileBadge;
	/** Empty without one. */
	bio: string;
	/** Public ones. */
	levelCount: number;
	followerCount: number;
	/** By the visitor. */
	isFollowed: boolean;
}

export interface FeaturedPlayer extends ProfileBadge {
	id: string;
	name: string;
}
