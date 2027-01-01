/** Arcs, chains, bombs and walls, travelling with the notes. */
import * as THREE from 'three';
import {
	isPlainWall,
	normalizedDegrees,
	type Beatmap,
	type LevelObject,
	type TempoMap,
	type Wall
} from '#lib/level/index.ts';
import { arcPoint } from '../arcCurve';
import { ownCssColor } from '../colors';
import { turnInScene, type EyesOfLane, type LaneTurns } from '../laneTurns';
import {
	cellHeight,
	cellX,
	cutTurn,
	directionOf,
	jumpShare,
	laneWidth,
	moveInSeconds,
	noteZ,
	risenHeight,
	type Jump
} from '../noteMotion';
import {
	timedArcs,
	timedBombs,
	timedChains,
	timedWalls,
	type Hand,
	type TimedArc,
	type TimedBomb,
	type TimedChain,
	type TimedWall
} from '../timeline';
import { ArcMaterial } from './arcMaterial';
import { ChosenOutlines, solid } from './chosenOutlines';
import { frontLayer } from './look';
import { LaneGroups } from './laneGroups';
import { colorBeforeRender, type NoteModels } from './noteModels';
import { bombGeometry } from './noteShapes';
import { turnToEyes } from './noteFacing';
import { WallMaterial } from './wallMaterial';

const arcSteps = 32;
// Walls and arcs slide past the player before they are gone.
const leavesAfterSeconds = 0.3;
const wallTop = 3.1;
const wallRowHeight = wallTop / 5;
/** Of the walls that need Mapping Extensions, whose rows are as high as the columns are wide. */
const freeWallBottom = 0.1;
const maxLinks = 31;
/** Of walls and arcs, which are see-through and would show a rim's inside. */
const chosenColor = '#ffffff';

interface Extra {
	object: THREE.Object3D;
	beat: number;
	pose(seconds: number, jump: Jump, eyes: THREE.Vector3 | undefined): void;
	mark(isChosen: boolean): void;
}

/** A strip with two corners for every step, one to each side of the arc. */
function arcGeometry(): THREE.BufferGeometry {
	const corners: number[] = [];
	for (let step = 0; step < arcSteps; step++) {
		const first = step * 2;
		corners.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
	}
	const geometry = new THREE.BufferGeometry();
	const count = (arcSteps + 1) * 2;
	const sizes = { position: 3, way: 3, place: 3 };
	for (const [name, size] of Object.entries(sizes)) {
		geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size));
	}
	geometry.setIndex(corners);
	return geometry;
}

/** For how long arcs are drawn past the cutting place, which takes them out of the player's view. */
const arcPassingSeconds = 0.15;
const upwards = new THREE.Vector3(0, 1, 0);

/** Bends the strip along the arc, and around the player if its ends come from two sides. */
function poseArc(
	mesh: THREE.Mesh,
	timed: TimedArc,
	seconds: number,
	jump: Jump,
	degrees: number
): void {
	const { position, way, place } = mesh.geometry.attributes;
	const length = Math.max(0.001, timed.endSeconds - timed.seconds);
	const firstShare = Math.min(
		1,
		Math.max(0, (seconds - arcPassingSeconds - timed.seconds) / length)
	);
	const shareOf = (step: number) => firstShare + ((1 - firstShare) * step) / arcSteps;
	const points = Array.from({ length: arcSteps + 1 }, (_, step) => {
		const share = shareOf(step);
		const until = timed.seconds + share * length - seconds;
		const { x, y } = arcPoint(timed.arc, share);
		const point = new THREE.Vector3(x, y, noteZ(until, jump));
		return point.applyAxisAngle(upwards, turnInScene(degrees * share));
	});
	const whole = (1 - firstShare) * length * jump.speed;
	const heading = new THREE.Vector3();
	points.forEach((point, step) => {
		const before = points[Math.max(0, step - 1)];
		const after = points[Math.min(arcSteps, step + 1)];
		heading.subVectors(after, before);
		const metres = shareOf(step) * length * jump.speed;
		const fromEnd = (Math.min(step, arcSteps - step) / arcSteps) * whole;
		[-1, 1].forEach((side, corner) => {
			const index = step * 2 + corner;
			position.setXYZ(index, point.x, point.y, point.z);
			way.setXYZ(index, heading.x, heading.y, heading.z);
			place.setXYZ(index, side, metres, fromEnd);
		});
	});
	[position, way, place].forEach((attribute) => (attribute.needsUpdate = true));
}

/** Without Mapping Extensions all walls end at one height. */
function wallHeights(wall: Wall): [number, number] {
	const { y, height } = wall;
	if (isPlainWall(wall)) {
		const bottom = y * wallRowHeight;
		return [bottom, Math.min(wallTop, bottom + height * wallRowHeight)];
	}
	const first = freeWallBottom + y * laneWidth;
	const second = first + height * laneWidth;
	return [Math.min(first, second), Math.max(first, second)];
}

function poseWall(object: THREE.Object3D, timed: TimedWall, seconds: number, jump: Jump): void {
	const near = noteZ(timed.seconds - seconds, jump);
	const far = noteZ(timed.endSeconds - seconds, jump);
	const { x, width } = timed.wall;
	const [bottom, top] = wallHeights(timed.wall);
	const left = cellX(x) - laneWidth / 2;
	object.position.set(left + (width * laneWidth) / 2, (bottom + top) / 2, (near + far) / 2);
	object.scale.set(
		Math.max(0.01, Math.abs(width * laneWidth)),
		Math.max(0.01, top - bottom),
		Math.max(0.01, near - far)
	);
}

/**
 * The links behind the chain's first note, along a curve that leaves it in its cut direction: a quadratic
 * Bézier curve whose control point lies that way, half the distance to the tail from the head.
 */
function placeLinks(links: THREE.Object3D[], timed: TimedChain): void {
	const { chain } = timed;
	const across = cellX(chain.tailX) - cellX(chain.x);
	const up = cellHeight(chain.tailY) - cellHeight(chain.y);
	const cut = directionOf(chain.direction);
	const reach = Math.hypot(across, up) / 2;
	links.forEach((link, index) => {
		const share = ((index + 1) / links.length) * chain.squish;
		const rest = 1 - share;
		const x = 2 * rest * share * cut.x * reach + share ** 2 * across;
		const y = 2 * rest * share * cut.y * reach + share ** 2 * up;
		const slopeX = rest * cut.x * reach + share * (across - cut.x * reach);
		const slopeY = rest * cut.y * reach + share * (up - cut.y * reach);
		link.position.set(x, y, 0);
		link.rotation.z = cutTurn({ x: slopeX, y: slopeY });
	});
}

export class ExtraObjects {
	private readonly lanes = new LaneGroups();
	readonly object = this.lanes.object;
	private turns: LaneTurns | undefined;
	private bomb = bombGeometry();
	private bombMaterial = new THREE.MeshLambertMaterial({
		color: 0x08090b,
		flatShading: true
	});
	private arcMaterials = { left: new ArcMaterial(), right: new ArcMaterial() };
	private wall = new THREE.BoxGeometry(1, 1, 1);
	private wallMaterial = new WallMaterial();
	private shown = new Map<object, Extra>();

	private chosenArcMaterial = new ArcMaterial();
	private chosenWallMaterial = new WallMaterial();
	/** Takes on the colour of each wall that has one of its own, right before it is drawn. */
	private ownWallMaterial = new WallMaterial();

	constructor(
		/** Links look like the notes they follow. */
		private readonly notes: NoteModels,
		private readonly outlines = new ChosenOutlines()
	) {
		this.chosenArcMaterial.setColor(chosenColor);
		this.chosenWallMaterial.setColor(chosenColor);
	}

	setColors(saberLeft: string, saberRight: string, wallColor: string): void {
		const colors: Record<Hand, string> = { left: saberLeft, right: saberRight };
		for (const hand of ['left', 'right'] as const) {
			this.arcMaterials[hand].setColor(colors[hand]);
		}
		this.wallMaterial.setColor(wallColor);
	}

	pose(
		beatmap: Beatmap,
		tempo: TempoMap,
		seconds: number,
		jump: Jump,
		eyesOf: EyesOfLane,
		turns: LaneTurns,
		chosen: ReadonlySet<LevelObject> = new Set()
	): void {
		this.turns = turns;
		const visibleUntil = seconds + jump.halfSeconds + moveInSeconds;
		const kept = new Set<object>();
		const show = <Timed extends { seconds: number }>(
			items: Timed[],
			objectOf: (item: Timed) => LevelObject,
			endOf: (item: Timed) => number,
			create: (item: Timed) => Extra
		) => {
			for (const item of items) {
				if (item.seconds >= visibleUntil) {
					return;
				}
				if (endOf(item) > seconds) {
					kept.add(item);
					const extra = this.extraOf(item, () => create(item));
					const degrees = turns.objectAt(extra.beat);
					this.lanes.put(extra.object, degrees);
					extra.pose(seconds, jump, eyesOf(degrees));
					extra.mark(chosen.has(objectOf(item)));
				}
			}
		};
		show(
			timedBombs(beatmap.bombs, tempo),
			(item) => item.bomb,
			(item) => item.seconds,
			(item) => this.bombExtra(item)
		);
		show(
			timedChains(beatmap.chains, tempo),
			(item) => item.chain,
			(item) => item.seconds,
			(item) => this.chainExtra(item)
		);
		show(
			timedArcs(beatmap.arcs, tempo),
			(item) => item.arc,
			(item) => item.endSeconds + arcPassingSeconds,
			(item) => this.arcExtra(item)
		);
		show(
			timedWalls(beatmap.walls, tempo),
			(item) => item.wall,
			(item) => item.endSeconds + leavesAfterSeconds,
			(item) => this.wallExtra(item)
		);
		this.hideAllBut(kept);
	}

	dispose(): void {
		this.hideAllBut(new Set());
		const materials = [
			this.bombMaterial,
			...Object.values(this.arcMaterials),
			this.wallMaterial,
			this.chosenArcMaterial,
			this.chosenWallMaterial,
			this.ownWallMaterial
		];
		[this.bomb, this.wall, ...materials].forEach((resource) => resource.dispose());
	}

	private hideAllBut(kept: Set<object>): void {
		for (const [item, extra] of this.shown) {
			if (kept.has(item)) {
				continue;
			}
			extra.object.removeFromParent();
			// Arcs have a shape of their own, everything else shares its shapes.
			if (extra.object.userData.ownsGeometry) {
				(extra.object as THREE.Mesh).geometry.dispose();
			}
			this.shown.delete(item);
		}
	}

	private extraOf(item: object, create: () => Extra): Extra {
		let extra = this.shown.get(item);
		if (extra === undefined) {
			extra = create();
			this.shown.set(item, extra);
		}
		return extra;
	}

	private bombExtra(timed: TimedBomb): Extra {
		const object = new THREE.Mesh(this.bomb, this.bombMaterial);
		object.name = solid;
		const { x, y, beat } = timed.bomb;
		const pose = (seconds: number, jump: Jump) => {
			const until = timed.seconds - seconds;
			object.position.set(cellX(x), risenHeight(cellHeight(y), until, jump), noteZ(until, jump));
		};
		const mark = (isChosen: boolean) => this.outlines.mark(object, isChosen);
		return { object, beat, pose, mark };
	}

	private chainExtra(timed: TimedChain): Extra {
		const object = new THREE.Group();
		const linkCount = Math.min(maxLinks, Math.max(0, timed.chain.slices - 1));
		for (let index = 0; index < linkCount; index++) {
			object.add(this.notes.link(timed.hand));
		}
		placeLinks(object.children, timed);
		const { x, y, beat } = timed.chain;
		const pose = (seconds: number, jump: Jump, eyes: THREE.Vector3 | undefined) => {
			const until = timed.seconds - seconds;
			object.position.set(cellX(x), risenHeight(cellHeight(y), until, jump), noteZ(until, jump));
			turnToEyes(object, 0, eyes, jumpShare(until, jump));
		};
		const mark = (isChosen: boolean) => this.outlines.mark(object, isChosen);
		return { object, beat, pose, mark };
	}

	private arcExtra(timed: TimedArc): Extra {
		const object = new THREE.Mesh(arcGeometry(), this.arcMaterials[timed.hand]);
		object.frustumCulled = false;
		object.userData.ownsGeometry = true;
		object.layers.set(frontLayer);
		object.renderOrder = 1;
		const { beat, tailBeat } = timed.arc;
		const pose = (seconds: number, jump: Jump) =>
			poseArc(object, timed, seconds, jump, this.turnBetween(beat, tailBeat));
		const mark = (isChosen: boolean) => {
			object.material = this.arcMaterials[timed.hand];
			if (isChosen) {
				object.material = this.chosenArcMaterial;
			}
		};
		return { object, beat, pose, mark };
	}

	private wallExtra(timed: TimedWall): Extra {
		const ownColor = ownCssColor(timed.wall);
		const object = new THREE.Mesh(this.wall, this.wallMaterial);
		object.layers.set(frontLayer);
		// Lights and walls are drawn in one go; this puts the walls last
		object.renderOrder = 1;
		const pose = (seconds: number, jump: Jump) => poseWall(object, timed, seconds, jump);
		const mark = (isChosen: boolean) => {
			object.material = this.wallMaterial;
			object.onBeforeRender = () => {};
			if (isChosen) {
				object.material = this.chosenWallMaterial;
			} else if (ownColor !== undefined) {
				object.material = this.ownWallMaterial;
				colorBeforeRender(object, ownColor);
			}
		};
		return { object, beat: timed.wall.beat, pose, mark };
	}

	/** Degrees clockwise. */
	private turnBetween(beat: number, laterBeat: number): number {
		if (this.turns === undefined) {
			return 0;
		}
		return normalizedDegrees(this.turns.objectAt(laterBeat) - this.turns.objectAt(beat));
	}
}
