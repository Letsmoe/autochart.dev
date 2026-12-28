/** Arcs, chains, bombs and walls, travelling with the notes. */
import * as THREE from 'three';
import type { Beatmap, TempoMap } from '#lib/level/index.ts';
import { arcPoint } from '../arcCurve';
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
import { frontLayer } from './look';
import type { NoteModels } from './noteModels';
import { bombGeometry } from './noteShapes';
import { turnToEyes } from './noteFacing';
import { WallMaterial } from './wallMaterial';

const arcSteps = 32;
// Walls and arcs slide past the player before they are gone.
const leavesAfterSeconds = 0.3;
const wallTop = 3.1;
const wallRowHeight = wallTop / 5;
const maxLinks = 31;

interface Extra {
	object: THREE.Object3D;
	pose(seconds: number, jump: Jump, eyes: THREE.Vector3 | undefined): void;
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

/** Bends the strip along the arc. */
function poseArc(mesh: THREE.Mesh, timed: TimedArc, seconds: number, jump: Jump): void {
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
		return new THREE.Vector3(x, y, noteZ(until, jump));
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

function poseWall(object: THREE.Object3D, timed: TimedWall, seconds: number, jump: Jump): void {
	const near = noteZ(timed.seconds - seconds, jump);
	const far = noteZ(timed.endSeconds - seconds, jump);
	const { x, y, width, height } = timed.wall;
	const bottom = y * wallRowHeight;
	const top = Math.min(wallTop, bottom + height * wallRowHeight);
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
	readonly object = new THREE.Group();
	private bomb = bombGeometry();
	private bombMaterial = new THREE.MeshLambertMaterial({
		color: 0x08090b,
		flatShading: true
	});
	private arcMaterials = { left: new ArcMaterial(), right: new ArcMaterial() };
	private wall = new THREE.BoxGeometry(1, 1, 1);
	private wallMaterial = new WallMaterial();
	private shown = new Map<object, Extra>();

	/** Links look like the notes they follow. */
	constructor(private readonly notes: NoteModels) {}

	setColors(saberLeft: string, saberRight: string, wallColor: string): void {
		const colors: Record<Hand, string> = { left: saberLeft, right: saberRight };
		for (const hand of ['left', 'right'] as const) {
			this.arcMaterials[hand].setColor(colors[hand]);
		}
		this.wallMaterial.setColor(wallColor);
	}

	/** `eyes` are what notes and their links turn to; undefined leaves them straight. */
	pose(
		beatmap: Beatmap,
		tempo: TempoMap,
		seconds: number,
		jump: Jump,
		eyes: THREE.Vector3 | undefined
	): void {
		const visibleUntil = seconds + jump.halfSeconds + moveInSeconds;
		const kept = new Set<object>();
		const show = <Timed extends { seconds: number }>(
			items: Timed[],
			endOf: (item: Timed) => number,
			create: (item: Timed) => Extra
		) => {
			for (const item of items) {
				if (item.seconds >= visibleUntil) {
					return;
				}
				if (endOf(item) > seconds) {
					kept.add(item);
					this.extraOf(item, () => create(item)).pose(seconds, jump, eyes);
				}
			}
		};
		show(
			timedBombs(beatmap.bombs, tempo),
			(item) => item.seconds,
			(item) => this.bombExtra(item)
		);
		show(
			timedChains(beatmap.chains, tempo),
			(item) => item.seconds,
			(item) => this.chainExtra(item)
		);
		show(
			timedArcs(beatmap.arcs, tempo),
			(item) => item.endSeconds + arcPassingSeconds,
			(item) => this.arcExtra(item)
		);
		show(
			timedWalls(beatmap.walls, tempo),
			(item) => item.endSeconds + leavesAfterSeconds,
			(item) => this.wallExtra(item)
		);
		this.hideAllBut(kept);
	}

	dispose(): void {
		this.hideAllBut(new Set());
		const materials = [this.bombMaterial, ...Object.values(this.arcMaterials), this.wallMaterial];
		[this.bomb, this.wall, ...materials].forEach((resource) => resource.dispose());
	}

	private hideAllBut(kept: Set<object>): void {
		for (const [item, extra] of this.shown) {
			if (kept.has(item)) {
				continue;
			}
			this.object.remove(extra.object);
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
			this.object.add(extra.object);
		}
		return extra;
	}

	private bombExtra(timed: TimedBomb): Extra {
		const object = new THREE.Mesh(this.bomb, this.bombMaterial);
		const { x, y } = timed.bomb;
		const pose = (seconds: number, jump: Jump) => {
			const until = timed.seconds - seconds;
			object.position.set(cellX(x), risenHeight(cellHeight(y), until, jump), noteZ(until, jump));
		};
		return { object, pose };
	}

	private chainExtra(timed: TimedChain): Extra {
		const object = new THREE.Group();
		const linkCount = Math.min(maxLinks, Math.max(0, timed.chain.slices - 1));
		for (let index = 0; index < linkCount; index++) {
			object.add(this.notes.link(timed.hand));
		}
		placeLinks(object.children, timed);
		const { x, y } = timed.chain;
		const pose = (seconds: number, jump: Jump, eyes: THREE.Vector3 | undefined) => {
			const until = timed.seconds - seconds;
			object.position.set(cellX(x), risenHeight(cellHeight(y), until, jump), noteZ(until, jump));
			turnToEyes(object, 0, eyes, jumpShare(until, jump));
		};
		return { object, pose };
	}

	private arcExtra(timed: TimedArc): Extra {
		const object = new THREE.Mesh(arcGeometry(), this.arcMaterials[timed.hand]);
		object.frustumCulled = false;
		object.userData.ownsGeometry = true;
		object.layers.set(frontLayer);
		object.renderOrder = 1;
		return { object, pose: (seconds, jump) => poseArc(object, timed, seconds, jump) };
	}

	private wallExtra(timed: TimedWall): Extra {
		const object = new THREE.Mesh(this.wall, this.wallMaterial);
		object.layers.set(frontLayer);
		// Lights and walls are drawn in one go; this puts the walls last
		object.renderOrder = 1;
		return { object, pose: (seconds, jump) => poseWall(object, timed, seconds, jump) };
	}
}
