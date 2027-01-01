/** Runs in the browser, see `render.mjs`. */
import { stillMotion, plainArrangement } from '../../src/lib/elements/kinds.ts';
import { emptyShow } from '../../src/lib/elements/model.ts';
import { withShow } from '../../src/lib/elements/showFiles.ts';
import { guidedLessons, guidedLevel } from '../../src/lib/learn/guidedLessons.ts';
import { lessonLevel } from '../../src/lib/learn/level.ts';
import { lessons } from '../../src/lib/learn/lessons/index.ts';
import { songs } from '../../src/lib/learn/songs.ts';
import { previewContent } from '../../src/lib/preview/levelChoice.ts';
import { PreviewScene } from '../../src/lib/preview/scene.ts';
import { drawTimelinePicture, tourShots } from './tourPictures.js';

const renderSize = { width: 1600, height: 900 };
const pictureSize = { width: 800, height: 450 };
const webpQuality = 0.85;
/** Slower than in the lessons, so more notes fit into the picture. */
const noteJumpSpeed = 5;
/** Beside the player, looking down the lane. */
const besideLane = { position: [1.7, 2.1, 1.2], target: [0.15, 0.95, -3], fieldOfView: 36 };
const aboveLane = { position: [-2.6, 3.4, 2.4], target: [0.2, 0.7, -4], fieldOfView: 40 };
const wholeRoom = { position: [0, 1.85, 2.5], target: [0, 2.2, -6], fieldOfView: 72 };
const intoTheRoom = { position: [0, 2.4, 3], target: [0, 2.9, -12], fieldOfView: 44 };
const fromTheSide = { position: [5, 3.2, 3], target: [-0.5, 2.8, -14], fieldOfView: 44 };

const hiddenStage = [{ beat: 0, brightness: 0 }];
const tunnel = {
	id: 'tunnel',
	kind: 'line',
	position: [-4, 2.6, -5],
	rotation: [0, 0, 20],
	scale: [0.12, 4, 0.12],
	color: 'left',
	mirror: 'swapped',
	arrangement: { ...plainArrangement, type: 'row', count: 12, spacing: [0, 0, -3], twist: 14 },
	motion: { ...stillMotion, type: 'spin' }
};
const wave = Array.from({ length: 13 }, (_, index) => ({
	id: `wave-${index}`,
	kind: 'line',
	position: [(index - 6) * 1.5, 3.4 + 1.6 * Math.sin(index * 0.75), -14],
	scale: [0.16, 2.4 + 1.2 * Math.sin(index * 0.75), 0.16],
	color: ['left', 'right'][Number(index > 5)]
}));
const shapes = [
	{ id: 'star', kind: 'star', position: [0, 4.6, -16], scale: [1.6, 1.6, 1.6], color: 'right' },
	{ id: 'ring', kind: 'ring', position: [0, 4.6, -18], scale: [2, 2, 2], color: 'left' },
	{ id: 'helix', kind: 'helix', position: [-7, 3, -14], color: 'left', mirror: 'swapped' }
];

/** Moments that show what the lesson is about; those in the editor also with what could come out of them. */
const shots = {
	'on-the-beat': { beat: 7.9, view: besideLane },
	flow: { beat: 7.9, view: besideLane },
	'both-hands': { beat: 13.9, view: besideLane },
	'follow-the-music': { beat: 7.9, view: besideLane },
	'breathing-room': { beat: 11.9, view: besideLane },
	'walls-and-bombs': { beat: 11.9, view: besideLane },
	'arcs-and-chains': { beat: 11.8, view: besideLane },
	lights: { beat: 13.05, view: wholeRoom },
	'the-editor': { beat: 8.9, view: aboveLane, stage: 'TimbalandEnvironment' },
	patterns: { beat: 11.9, view: aboveLane, stage: 'BigMirrorEnvironment' },
	'light-effects': { beat: 13.1, view: wholeRoom, stage: 'NiceEnvironment' },
	'light-elements': { beat: 9, view: intoTheRoom, show: { elements: shapes, stage: hiddenStage } },
	'copies-and-motion': {
		beat: 9.4,
		view: intoTheRoom,
		show: { elements: [tunnel], stage: hiddenStage }
	},
	cues: { beat: 9, view: fromTheSide, show: { elements: wave, stage: hiddenStage } },
	'your-stage': { beat: 8.1, view: wholeRoom, stage: 'KaleidoscopeEnvironment' }
};

function stagingOf({ position, target, fieldOfView }) {
	return {
		pixelRatio: 1,
		fieldOfView,
		aim: (camera) => {
			camera.position.set(...position);
			camera.lookAt(...target);
		}
	};
}

function wait(milliseconds) {
	return new Promise((done) => setTimeout(done, milliseconds));
}

function levelOf(lesson) {
	if (lesson.example !== undefined) {
		return lessonLevel(lesson.song, new Uint8Array(), lesson.example());
	}
	const level = guidedLevel(lesson, new Uint8Array());
	const { show, stage } = shots[lesson.id];
	if (stage !== undefined) {
		level.info.environmentNames = [stage];
	}
	return withShow(level, level.difficulties, { ...emptyShow, ...show });
}

function levelOfTour({ beatmap, stage, hidesStage = false, characteristic = 'Standard' }) {
	const level = lessonLevel('yourTurn', new Uint8Array(), beatmap);
	level.difficulties[0].characteristic = characteristic;
	if (stage !== undefined) {
		level.info.environmentNames = [stage];
	}
	if (!hidesStage) {
		return level;
	}
	return withShow(level, level.difficulties, { ...emptyShow, stage: hiddenStage });
}

function dataUrlOf(picture) {
	return picture.toDataURL('image/webp', webpQuality);
}

async function pictureOf(level, { beat, view, chosenBeats, isPlayed = false }, beatsPerMinute) {
	const canvas = document.body.appendChild(document.createElement('canvas'));
	const scene = new PreviewScene(canvas, false, stagingOf(view));
	const shownSeconds = (beat * 60) / beatsPerMinute;
	const [difficulty] = level.difficulties;
	difficulty.noteJumpSpeed = noteJumpSpeed;
	scene.editing = !isPlayed;
	scene.setQuality('high');
	scene.resize(renderSize.width, renderSize.height);
	scene.setContent(previewContent(level, difficulty));
	if (chosenBeats !== undefined) {
		const [first, last] = chosenBeats;
		const isChosen = (note) => note.beat >= first && note.beat <= last;
		scene.chosen = new Set(difficulty.beatmap.notes.filter(isChosen));
	}
	// The models of the stage and the notes arrive a moment later
	await wait(1500);
	const picture = document.createElement('canvas');
	Object.assign(picture, pictureSize);
	// The 3D canvas can only be read in the same task that drew it
	scene.render(shownSeconds);
	picture.getContext('2d').drawImage(canvas, 0, 0, pictureSize.width, pictureSize.height);
	scene.dispose();
	canvas.remove();
	return dataUrlOf(picture);
}

async function timelinePicture() {
	const picture = Object.assign(document.createElement('canvas'), pictureSize);
	await drawTimelinePicture(picture);
	return dataUrlOf(picture);
}

/** All lessons and tours if no ids are given. Names are paths below the folder of the site's pictures. */
export async function renderLessons(ids) {
	const isWanted = (id) => ids.length === 0 || ids.includes(id);
	const pictures = [];
	for (const lesson of [...lessons, ...guidedLessons].filter(({ id }) => isWanted(id))) {
		const { beatsPerMinute } = songs[lesson.song || 'yourTurn'];
		const dataUrl = await pictureOf(levelOf(lesson), shots[lesson.id], beatsPerMinute);
		pictures.push({ name: `lessons/${lesson.id}`, dataUrl });
	}
	for (const [id, shot] of Object.entries(tourShots).filter(([id]) => isWanted(id))) {
		const dataUrl = await pictureOf(levelOfTour(shot), shot, songs.yourTurn.beatsPerMinute);
		pictures.push({ name: `tours/${id}`, dataUrl });
	}
	if (isWanted('timeline')) {
		pictures.push({ name: 'tours/timeline', dataUrl: await timelinePicture() });
	}
	return pictures;
}
