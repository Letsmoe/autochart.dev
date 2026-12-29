/** Draws the picture a saved stage is shown with, as the player sees it at the start of a song. */
import { PreviewScene } from '#lib/preview/scene.ts';
import { loadUploadedShape } from '#lib/sabers/library.ts';
import { stagePicture } from '#lib/shared/stages.ts';
import { shapeCopies, type StageContent } from './stageContent';
import { stagePreviewContent } from './stagePreview';

function blobOf(canvas: HTMLCanvasElement): Promise<Blob> {
	return new Promise((resolve, reject) => {
		canvas.toBlob((blob) => {
			if (blob === null) {
				reject(new Error('The picture could not be made.'));
				return;
			}
			resolve(blob);
		}, 'image/png');
	});
}

/** Resolves once the stage of the game is in the picture. */
function showContent(scene: PreviewScene, content: StageContent): Promise<void> {
	return new Promise((resolve) => {
		scene.onstage = resolve;
		scene.setContent(stagePreviewContent(content));
		scene.resize(stagePicture.width, stagePicture.height);
	});
}

/** A canvas of the picture's size, so that what is uploaded stays small. */
async function shrunk(source: HTMLCanvasElement): Promise<Blob> {
	const canvas = document.createElement('canvas');
	canvas.width = stagePicture.width;
	canvas.height = stagePicture.height;
	canvas.getContext('2d')?.drawImage(source, 0, 0, canvas.width, canvas.height);
	return blobOf(canvas);
}

/** Throws if the browser cannot draw it. */
export async function renderStagePicture(content: StageContent): Promise<Blob> {
	// A shape that is gone is simply missing in the picture
	await Promise.allSettled([...shapeCopies(content.show).keys()].map(loadUploadedShape));
	const canvas = document.createElement('canvas');
	const scene = new PreviewScene(canvas, true);
	try {
		scene.editing = true;
		await showContent(scene, content);
		// Read back in the same task, before the browser clears the canvas
		scene.render(0);
		return await shrunk(canvas);
	} finally {
		scene.dispose();
	}
}
