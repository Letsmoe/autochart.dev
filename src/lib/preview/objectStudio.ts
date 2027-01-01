/** Shows a few objects of a level by themselves, in front of the cells they are in. */
import * as THREE from 'three';
import { columnCount, rowCount, TempoMap, type Beatmap } from '#lib/level/index.ts';
import { ownCssColor, type LevelColors } from './colors';
import { LaneTurns } from './laneTurns';
import { ExtraObjects } from './models/extraObjects';
import { setFloors } from './models/floorMirror';
import { NoteModels } from './models/noteModels';
import { cellHeight, cellX, hitZ, noteTurn, type Jump } from './noteMotion';
import { StudioRoom } from './studioRoom';
import { handOf } from './timeline';

/** From the camera to the middle, compared to how far the objects reach. */
const distanceShare = 3.9;
/** A single note shall not fill the picture. */
const smallestReach = 0.5;
/** Radians: from above and aside, so that what is behind is seen too. */
const turn = 0.4;
const tilt = 0.32;
/** Around the middle of a note or bomb, in metres. */
const objectMargin = 0.2;
/** Light enough for bombs, which are black. */
const backdrop = 0x1c2440;
const cellSide = 0.5;
const cellColor = 0x5a6899;
/** A beat is a second, and a second a metre. All have risen and turned already. */
const tempo = new TempoMap(60);
const jump: Jump = { speed: 1, halfSeconds: 10_000 };
/** What is exactly at the moment counts as gone. */
const moment = -0.001;

/** The middles of all but walls. */
function placesOf({ notes, bombs, chains }: Beatmap): THREE.Vector3[] {
	const ends = chains.map(({ tailX, tailY, tailBeat }) => ({ x: tailX, y: tailY, beat: tailBeat }));
	return [...notes, ...bombs, ...chains, ...ends].map(
		({ x, y, beat }) => new THREE.Vector3(cellX(x), cellHeight(y), hitZ - beat)
	);
}

function cellOutlines(): THREE.LineSegments {
	const corners: number[] = [];
	const half = cellSide / 2;
	for (let column = 0; column < columnCount; column++) {
		for (let row = 0; row < rowCount; row++) {
			const [x, y] = [cellX(column), cellHeight(row)];
			const [left, right, low, high] = [x - half, x + half, y - half, y + half];
			corners.push(left, low, 0, right, low, 0, right, low, 0, right, high, 0);
			corners.push(right, high, 0, left, high, 0, left, high, 0, left, low, 0);
		}
	}
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
	const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: cellColor }));
	lines.position.z = hitZ;
	return lines;
}

export class ObjectStudio {
	private readonly view: StudioRoom;
	private readonly models = new NoteModels();
	private readonly extras = new ExtraObjects(this.models);
	private readonly notes = new THREE.Group();
	private readonly all = new THREE.Group();

	constructor(readonly canvas: HTMLCanvasElement) {
		this.view = new StudioRoom(canvas, backdrop);
		this.view.camera.layers.enableAll();
		this.all.add(cellOutlines(), this.notes, this.extras.object);
		this.view.table.add(this.all);
	}

	resize(width: number, height: number): void {
		this.view.resize(width, height);
	}

	/** The beats of `objects` are metres behind the front. */
	render(objects: Beatmap, colors: LevelColors): void {
		this.models.setColor('left', colors.saberLeft);
		this.models.setColor('right', colors.saberRight);
		this.extras.setColors(colors.saberLeft, colors.saberRight, colors.obstacle);
		this.placeNotes(objects);
		const turns = new LaneTurns(objects, tempo);
		this.extras.pose(objects, tempo, moment, jump, () => undefined, turns);
		this.aim(objects);
		// There is no floor here to see notes in; the level's view sets its own before each picture
		setFloors([]);
		this.models.showImages();
		this.view.render(turn, tilt);
	}

	private placeNotes({ notes }: Beatmap): void {
		this.notes.clear();
		for (const item of notes) {
			const { x, y, beat, color, direction, angleOffset } = item;
			const note = this.models.note(handOf(color), direction, ownCssColor(item));
			note.position.set(cellX(x), cellHeight(y), hitZ - beat);
			note.rotation.z = noteTurn(direction, angleOffset, beat, jump);
			this.notes.add(note);
		}
	}

	/** Walls are large, so they only count if there is nothing else. */
	private aim(objects: Beatmap): void {
		this.all.position.set(0, 0, 0);
		this.view.table.rotation.set(0, 0, 0);
		// Boxes are measured with the places of the picture before otherwise
		this.view.table.updateWorldMatrix(true, true);
		let box = new THREE.Box3().setFromPoints(placesOf(objects)).expandByScalar(objectMargin);
		if (box.isEmpty()) {
			box = new THREE.Box3().setFromObject(this.extras.object);
		}
		const { center, radius } = box.getBoundingSphere(new THREE.Sphere());
		this.all.position.copy(center).negate();
		this.view.stepBack(Math.max(smallestReach, radius) * distanceShare);
	}
}
