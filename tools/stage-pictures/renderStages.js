/** Runs in the browser, see `render.mjs`. */
import { emptyBeatmap } from '../../src/lib/level/index.ts';
import { stageColors } from '../../src/lib/preview/colors.ts';
import { PreviewScene } from '../../src/lib/preview/scene.ts';
import { emptyShow } from '../../src/lib/elements/model.ts';
import { stages } from '../../src/lib/preview/stages/catalog.ts';
import { isMeasured, loadStageTable } from '../../src/lib/preview/stages/measuredTable.ts';

const renderSize = { width: 640, height: 360 };
const pictureSize = { width: 320, height: 180 };
const webpQuality = 0.82;
const beatsPerMinute = 120;
/** A cut of each hand makes the stage's lights flare; the picture is taken while the flare fades. */
const cutBeat = 6;
const shownSeconds = (cutBeat * 60) / beatsPerMinute + 0.45;

function contentOf(environmentName) {
	const note = { beat: cutBeat, y: 0, direction: 1, angleOffset: 0 };
	const notes = [
		{ ...note, x: 1, color: 0 },
		{ ...note, x: 2, color: 1 }
	];
	return {
		beatmap: { ...emptyBeatmap(), notes },
		beatsPerMinute,
		noteJumpSpeed: 16,
		noteJumpOffset: 0,
		environmentName,
		colors: stageColors(environmentName),
		show: emptyShow,
		saber: undefined
	};
}

/** The stage model arrives a moment after its content is set, once its measures are there. */
async function stageArrival(environmentName) {
	if (isMeasured(environmentName)) {
		await loadStageTable(environmentName);
	}
	return new Promise((done) => setTimeout(done, 50));
}

async function pictureOfStage(scene, canvas, environmentName) {
	scene.setContent(contentOf(environmentName));
	await stageArrival(environmentName);
	const picture = document.createElement('canvas');
	Object.assign(picture, pictureSize);
	// The 3D canvas can only be read in the same task that drew it
	scene.render(shownSeconds);
	picture.getContext('2d').drawImage(canvas, 0, 0, pictureSize.width, pictureSize.height);
	return { environmentName, dataUrl: picture.toDataURL('image/webp', webpQuality) };
}

/** All stages if no names are given. */
export async function renderStages(environmentNames) {
	const canvas = document.body.appendChild(document.createElement('canvas'));
	const scene = new PreviewScene(canvas, false);
	// Without sabers and cuts
	scene.editing = true;
	scene.setQuality('high');
	scene.resize(renderSize.width, renderSize.height);
	let wanted = environmentNames;
	if (wanted.length === 0) {
		wanted = stages.map((stage) => stage.environmentName);
	}
	const pictures = [];
	for (const environmentName of wanted) {
		pictures.push(await pictureOfStage(scene, canvas, environmentName));
	}
	scene.dispose();
	return pictures;
}
