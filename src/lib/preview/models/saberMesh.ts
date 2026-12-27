/** Shows a saber's mesh in the colours of the two hands. */
import * as THREE from 'three';
import type { SaberMesh, SaberPart } from '#lib/sabers/model.ts';
import { glow } from './look';
import { modelTextures } from './modelTextures';

/** How much white is in glowing parts. */
const whiteShare = 0.18;
/** Of their edges, seen from the side. Squaring the colour there also makes it deeper. */
const edgeBrightness = 0.35;

interface Painted {
	role: SaberPart['role'];
	material: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
}

function geometryOf(mesh: SaberMesh): THREE.BufferGeometry {
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
	geometry.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));
	geometry.setAttribute('uv', new THREE.BufferAttribute(mesh.uvs, 2));
	geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
	mesh.parts.forEach(({ firstIndex, indexCount }, index) =>
		geometry.addGroup(firstIndex, indexCount, index)
	);
	return geometry;
}

/** Darkens glowing parts where their surface turns away, or they would be flat patches of one colour. */
function shapedGlow(material: THREE.MeshBasicMaterial): THREE.MeshBasicMaterial {
	material.onBeforeCompile = (shader) => {
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec3 bladeNormal, bladeView;')
			.replace(
				'#include <project_vertex>',
				`#include <project_vertex>
				bladeNormal = normalMatrix * normal;
				bladeView = -mvPosition.xyz;`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nvarying vec3 bladeNormal, bladeView;')
			.replace(
				'#include <opaque_fragment>',
				`float facing = abs(dot(normalize(bladeNormal), normalize(bladeView)));
				vec3 deep = outgoingLight * outgoingLight * ${edgeBrightness.toFixed(2)};
				outgoingLight = mix(deep, outgoingLight, smoothstep(0.15, 0.95, facing));
				#include <opaque_fragment>`
			);
	};
	return material;
}

function materialOf(part: SaberPart, textures: THREE.Texture[]): Painted['material'] {
	let map: THREE.Texture | null = null;
	if (part.texture !== undefined) {
		map = textures[part.texture];
	}
	const side = THREE.DoubleSide;
	if (part.role === 'glow' || part.role === 'other') {
		return shapedGlow(new THREE.MeshBasicMaterial({ map, side }));
	}
	const color = new THREE.Color().setRGB(
		...(part.color.map((value) => value / 255) as [number, number, number]),
		THREE.SRGBColorSpace
	);
	const { metalness, roughness } = part;
	return new THREE.MeshStandardMaterial({
		...{ map, side, color, metalness, roughness },
		emissive: color,
		emissiveMap: map,
		emissiveIntensity: part.glow
	});
}

export class SaberMeshModel {
	readonly object = new THREE.Group();
	private readonly painted: Painted[];
	private readonly textures: THREE.Texture[];

	/** `onload` is told once the textures can be seen. */
	constructor(mesh: SaberMesh, onload: () => void = () => {}) {
		this.textures = modelTextures(mesh.textures, onload);
		this.painted = mesh.parts.map((part) => ({
			role: part.role,
			material: materialOf(part, this.textures)
		}));
		const materials = this.painted.map(({ material }) => material);
		this.object.add(new THREE.Mesh(geometryOf(mesh), materials));
	}

	setColors(own: string, other: string): void {
		for (const { role, material } of this.painted) {
			if (role === 'lit') {
				material.color.set(own);
			}
			if (role === 'glow') {
				material.color.copy(shining(own));
			}
			if (role === 'other') {
				material.color.copy(shining(other));
			}
		}
	}

	dispose(): void {
		this.textures.forEach((texture) => texture.dispose());
		this.painted.forEach(({ material }) => material.dispose());
		this.object.traverse((part) => (part as Partial<THREE.Mesh>).geometry?.dispose());
	}
}

function shining(css: string): THREE.Color {
	return new THREE.Color(css)
		.lerp(new THREE.Color(0xffffff), whiteShare)
		.multiplyScalar(glow.blade);
}
