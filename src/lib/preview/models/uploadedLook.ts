/** How the parts of an uploaded shape are drawn: what shines like a lamp, and the surfaces with their pictures. */
import * as THREE from 'three';
import type { UploadedShape } from '#lib/elements/uploadedShapes.ts';
import type { SaberPart } from '#lib/sabers/model.ts';
import type { DrawnPart } from './elementCopies';
import { linearLightShader, pieceMaterials } from './elementMaterials';
import { modelTextures } from './modelTextures';

/** A `lit` surface is painted in the colour of the first channel. */
const paintedShader = /* glsl */ `
	#include <color_fragment>
	diffuseColor.rgb *= min(channelHere, vec3(1.0));
`;

/** The light a surface gives off by itself follows the brightness of the first channel. */
const glowingShader = /* glsl */ `
	#include <emissivemap_fragment>
	totalEmissiveRadiance *= min(dot(channelHere, vec3(0.2126, 0.7152, 0.0722)), 1.0);
`;

function followChannel(material: THREE.MeshStandardMaterial, isPainted: boolean): void {
	material.onBeforeCompile = (shader) => {
		const declared = '#include <common>\nflat varying vec3 channelHere;';
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `${declared}\nattribute vec4 channelA;\n${linearLightShader}`)
			.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\nchannelHere = linear(channelA).rgb;'
			);
		shader.fragmentShader = shader.fragmentShader.replace('#include <common>', declared);
		if (isPainted) {
			shader.fragmentShader = shader.fragmentShader.replace(
				'#include <color_fragment>',
				paintedShader
			);
			return;
		}
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <emissivemap_fragment>',
			glowingShader
		);
	};
	material.customProgramCacheKey = () => `uploaded ${isPainted}`;
}

function surfaceMaterial(look: SaberPart, textures: THREE.Texture[]): THREE.MeshStandardMaterial {
	const { role, metalness, roughness, glow, texture } = look;
	const material = new THREE.MeshStandardMaterial({
		metalness,
		roughness,
		side: THREE.DoubleSide
	});
	if (texture !== undefined) {
		material.map = textures[texture];
	}
	followChannel(material, role === 'lit');
	if (role === 'lit') {
		return material;
	}
	const [red, green, blue] = look.color.map((value) => value / 255);
	material.color.setRGB(red, green, blue, THREE.SRGBColorSpace);
	material.emissive.copy(material.color);
	material.emissiveMap = material.map;
	material.emissiveIntensity = glow;
	return material;
}

export class UploadedLook {
	readonly parts: DrawnPart[];
	private readonly textures: THREE.Texture[];

	/** `onload` is told once the pictures on it can be seen. */
	constructor(
		readonly shape: UploadedShape,
		onload: () => void
	) {
		this.textures = modelTextures(shape.textures, onload);
		const lamps = pieceMaterials('lamp', 'none').map((drawn) => ({ ...drawn, part: shape.glow }));
		const surfaces = shape.surfaces.map(({ part, uvs, look }): DrawnPart => {
			return { part, uvs, material: surfaceMaterial(look, this.textures), pass: 'solid' };
		});
		this.parts = [...lamps, ...surfaces];
	}

	get triangles(): number {
		return (this.shape.glow.indices.length + this.shape.body.indices.length) / 3;
	}

	dispose(): void {
		this.textures.forEach((texture) => texture.dispose());
		this.parts.forEach(({ material }) => material.dispose());
	}
}
