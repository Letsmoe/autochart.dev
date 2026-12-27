/** Gets sabers and shapes in the browser: own designs from the code, published ones from the site. */
import type { SaberChoice } from '#lib/elements/levelData.ts';
import { keepUploadedShape } from '#lib/elements/uploadedShapes.ts';
import type { ModelKind } from '#lib/shared/sabers.ts';
import { readSaber } from './format';
import type { SaberMesh } from './model';
import { isOwnSaber, usualSaber } from './ownSabers';

/** By their addresses. */
const published = new Map<string, Promise<SaberMesh>>();

export async function loadOwnSaber(id: string): Promise<SaberMesh> {
	const { ownSaberMesh } = await import('./designs');
	if (!isOwnSaber(id)) {
		return ownSaberMesh(usualSaber);
	}
	return ownSaberMesh(id);
}

async function download(address: string, kind: ModelKind): Promise<SaberMesh> {
	const response = await fetch(address);
	if (!response.ok) {
		throw new Error(`This ${kind} could not be loaded.`);
	}
	return readSaber(new Uint8Array(await response.arrayBuffer()), kind);
}

function loadPublished(id: string, kind: ModelKind): Promise<SaberMesh> {
	const address = `/api/${kind}s/${encodeURIComponent(id)}/model`;
	let mesh = published.get(address);
	if (mesh === undefined) {
		mesh = download(address, kind);
		published.set(address, mesh);
		mesh.catch(() => published.delete(address));
	}
	return mesh;
}

export function loadPublishedSaber(id: string): Promise<SaberMesh> {
	return loadPublished(id, 'saber');
}

export function loadSaber(choice: SaberChoice): Promise<SaberMesh> {
	if (choice.source === 'own') {
		return loadOwnSaber(choice.id);
	}
	return loadPublishedSaber(choice.id);
}

export function loadPublishedShape(id: string): Promise<SaberMesh> {
	return loadPublished(id, 'shape');
}

/** Afterwards elements with this shape can be drawn, measured and picked. */
export async function loadUploadedShape(id: string): Promise<void> {
	keepUploadedShape(id, await loadPublishedShape(id));
}
