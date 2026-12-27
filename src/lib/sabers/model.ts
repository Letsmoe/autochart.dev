/**
 * What an uploaded model is made of, a saber or a shape for light shows, and the limits it keeps. docs/sabers.md
 * describes it all.
 */

export type SaberRole = 'own' | 'lit' | 'glow' | 'other';

/** In the order of their numbers in the file. */
export const saberRoles: SaberRole[] = ['own', 'lit', 'glow', 'other'];

/** Triangles with one look. */
export interface SaberPart {
	/**
	 * `own` keeps `color`. `lit` takes the saber's colour like paint and `glow` like light. `other` shines in
	 * the colour of the other hand. For a shape these are the colours of its first and second channel.
	 */
	role: SaberRole;
	/** Index into `textures`. */
	texture: number | undefined;
	/** Red, green and blue from 0 to 255, in sRGB. */
	color: [number, number, number];
	/** 0 to 1. */
	metalness: number;
	/** 0 to 1. */
	roughness: number;
	/** How much light an own colour gives off, 0 to 4. */
	glow: number;
	firstIndex: number;
	indexCount: number;
}

/**
 * In metres. Triangles go counterclockwise. The hand holds a saber's origin and the blade points along +y; a shape
 * faces the player along +z and turns around its origin.
 */
export interface SaberMesh {
	positions: Float32Array;
	normals: Float32Array;
	uvs: Float32Array;
	indices: Uint16Array;
	parts: SaberPart[];
	/** PNG files. */
	textures: Uint8Array[];
}

export const saberLimits = {
	/** Of the uploaded .glb. */
	uploadBytes: 8 * 1000 * 1000,
	/** Of a file in the site's own format. */
	modelBytes: 16 * 1000 * 1000,
	vertices: 30_000,
	triangles: 20_000,
	parts: 16,
	textures: 4,
	textureSide: 1024,
	/** The blade's tip, above the hand. */
	lowestTip: 0.5,
	highestTip: 1.5,
	/** How far the handle may reach below the hand. */
	lowestEnd: -0.5,
	/** From the blade's line to the side. */
	reach: 0.4,
	/** From a shape's origin in every direction. */
	shapeReach: 100,
	glow: 4,
	titleLength: 60,
	descriptionLength: 1000,
	/** Of each kind. */
	sabersPerUser: 50
};

/** Why a model cannot be read, in words for the visitor. */
export class SaberError extends Error {}
