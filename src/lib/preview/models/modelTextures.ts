/** The pictures on an uploaded saber or shape. */
import * as THREE from 'three';

async function fill(texture: THREE.Texture, png: Uint8Array): Promise<void> {
	texture.image = await createImageBitmap(new Blob([png as BlobPart], { type: 'image/png' }));
	texture.needsUpdate = true;
}

/** `onload` is told once all of them can be seen, and never if there are none. */
export function modelTextures(pictures: Uint8Array[], onload: () => void): THREE.Texture[] {
	const filled: Promise<void>[] = [];
	const textures = pictures.map((png) => {
		const texture = new THREE.Texture();
		texture.colorSpace = THREE.SRGBColorSpace;
		texture.wrapS = THREE.RepeatWrapping;
		texture.wrapT = THREE.RepeatWrapping;
		texture.flipY = false;
		const failed = (failure: unknown) =>
			console.error('A texture of a model cannot be shown', failure);
		filled.push(fill(texture, png).catch(failed));
		return texture;
	});
	if (filled.length > 0) {
		void Promise.all(filled).then(onload);
	}
	return textures;
}
