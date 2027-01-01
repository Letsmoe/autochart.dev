/** What the pictures of the tours show that have no lesson of the same kind. */
import { noteModel, columnSpanOf } from '../../src/lib/editor/timelineModel.ts';
import { drawTimeline, waveBottom } from '../../src/lib/editor/timelineDrawing.ts';
import { waveformOf } from '../../src/lib/editor/media.ts';
import { TempoMap, withOwnColor } from '../../src/lib/level/index.ts';
import {
	arc,
	beatmapOf,
	bomb,
	chain,
	down,
	every,
	left,
	light,
	note,
	right,
	up,
	wall
} from '../../src/lib/learn/notation.ts';
import { songs } from '../../src/lib/learn/songs.ts';
import { stageColors } from '../../src/lib/preview/colors.ts';

const besideLane = { position: [1.9, 2.2, 1.4], target: [0.1, 0.95, -3], fieldOfView: 42 };
const aboveLane = { position: [-2.6, 3.4, 2.4], target: [0.2, 0.7, -3.4], fieldOfView: 36 };
const aroundPlayer = { position: [0, 5.6, 5.6], target: [0, 0.3, -2.6], fieldOfView: 56 };
const downTheLane = { position: [0, 1.9, 1.6], target: [0, 1.95, -8], fieldOfView: 50 };
const byThePlayer = { position: [-1.5, 2, 1.9], target: [0.25, 1.15, -2.2], fieldOfView: 52 };

const basicEvents = [0, 1, 2, 3, 4].map((type) => light(0, type));

function notes() {
	const held = note(9, left, 1, 0, down);
	const heldUntil = note(10.5, left, 0, 2, up);
	const sliced = note(9.6, right, 2, 2, down);
	return beatmapOf({
		notes: [held, heldUntil, sliced, note(8.2, right, 2, 0, up)],
		arcs: [arc(held, heldUntil)],
		chains: [chain(sliced)],
		bombs: [bomb(8.7, 0, 1), bomb(10.3, 2, 0)],
		walls: [wall(10, 3, 1.2)],
		basicEvents
	});
}

function selection() {
	const pairs = every(0.5, 8.2, 11.2).flatMap((beat, index) => {
		const direction = [down, up][index % 2];
		return [note(beat, left, 1, index % 2, direction), note(beat, right, 2, index % 2, direction)];
	});
	return beatmapOf({ notes: pairs, basicEvents });
}

/** Each beat comes from 30 degrees farther round, to both sides of the front. */
function rotation() {
	const beats = every(0.5, 8.25, 11.25);
	return beatmapOf({
		notes: beats.flatMap((beat, index) => {
			const direction = [down, up][index % 2];
			return [note(beat, left, 1, 0, direction), note(beat, right, 2, 0, direction)];
		}),
		rotationEvents: [
			{ beat: 0, late: 0, degrees: -60 },
			...beats.slice(1).map((beat) => ({ beat, late: 0, degrees: 30 }))
		],
		basicEvents
	});
}

/** A tunnel of thin walls that changes its colour on the way. */
function extensions() {
	const spokes = 18;
	const rings = every(0.28, 8.3, 11.4);
	const walls = rings.flatMap((beat, ring) =>
		Array.from({ length: spokes }, (_, spoke) => {
			const angle = ((spoke + ring * 0.35) / spokes) * 2 * Math.PI;
			const share = (Math.sin(ring * 0.5 + spoke * 0.35) + 1) / 2;
			const color = { r: 0.1 + 0.9 * share, g: 0.25 + 0.3 * (1 - share), b: 1, a: 1 };
			const place = { x: 1.9 + 3.6 * Math.cos(angle), y: 2.7 + 2.9 * Math.sin(angle) };
			const size = { width: 0.22, height: 0.5, duration: 0.1 };
			return withOwnColor({ beat, ...place, ...size }, color);
		})
	);
	const between = [
		note(8.9, left, 0.5, 1.2, down),
		note(9.4, right, 2.5, 1.2, down),
		note(10, left, 1.5, 0.5, up)
	];
	return beatmapOf({ walls: walls.filter(({ y }) => y >= 0), notes: between, basicEvents });
}

/** Of another player's view: sabers, and a note that was just cut. */
function finish() {
	const played = every(0.5, 4, 12).map((beat, index) => {
		const color = index % 2;
		return note(beat, color, 1 + color, index % 3 === 0 ? 1 : 0, [down, down, up, up][index % 4]);
	});
	return beatmapOf({ notes: played, basicEvents });
}

export const tourShots = {
	notes: { beat: 7.9, view: besideLane, beatmap: notes() },
	selection: {
		beat: 7.9,
		view: aboveLane,
		beatmap: selection(),
		stage: 'NiceEnvironment',
		chosenBeats: [8.7, 10.2]
	},
	rotation: {
		beat: 7.9,
		view: aroundPlayer,
		beatmap: rotation(),
		characteristic: '360Degree'
	},
	extensions: { beat: 7.9, view: downTheLane, beatmap: extensions(), hidesStage: true },
	finish: {
		beat: 8.06,
		view: byThePlayer,
		beatmap: finish(),
		stage: 'NiceEnvironment',
		isPlayed: true
	}
};

/** The timeline is no 3D view, so its own code draws it, with the song of the practice levels. */
export async function drawTimelinePicture(canvas) {
	const beats = every(0.5, 8, 24);
	const shown = beats.map((beat, index) => {
		const color = index % 2;
		const row = [0, 0, 1, 2][index % 4];
		return note(beat, color, [1, 2, 0, 3][(index * 3) % 4], row, [down, down, up, up][index % 4]);
	});
	const beatmap = beatmapOf({
		notes: shown,
		arcs: [arc(shown[6], shown[10])],
		bombs: [bomb(13.25, 1, 0)],
		walls: [wall(14, 0, 2), wall(10.5, 3, 1)]
	});
	const response = await fetch('/static/learn/yourTurn.ogg');
	const peaks = await waveformOf(new Uint8Array(await response.arrayBuffer()));
	const tempo = new TempoMap(songs.yourTurn.beatsPerMinute, []);
	const size = { width: 560, height: 315 };
	const laneHeight = (size.height - waveBottom) / 4;
	const scale = canvas.width / size.width;
	const context = canvas.getContext('2d');
	context.setTransform(scale, 0, 0, scale, 0, 0);
	drawTimeline(context, {
		view: {
			...size,
			scrollTop: 0,
			shownHeight: size.height,
			zoom: 110,
			cursorSeconds: tempo.seconds(10.25),
			lanesTop: waveBottom,
			laneHeight,
			snap: 2,
			tempo
		},
		model: noteModel(beatmap, stageColors('NiceEnvironment'), columnSpanOf(beatmap, [])),
		selection: new Set(),
		peaks,
		spectrogram: [],
		sections: [],
		span: { firstSeconds: tempo.seconds(11.25), endSeconds: tempo.seconds(13) },
		area: undefined,
		hoveredLane: -1
	});
	// It clears what lies behind it first
	context.globalCompositeOperation = 'destination-over';
	context.fillStyle = '#080b16';
	context.fillRect(0, 0, size.width, size.height);
}
