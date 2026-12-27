/** Arcs, chains, bombs and walls, travelling with the notes. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Beatmap, TempoMap } from '#lib/level/index.ts';
import { arcPoint } from '../arcCurve';
import {
	cellHeight,
	cellX,
	cutTurn,
	directionOf,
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
import { WallMaterial } from './wallMaterial';

const arcSteps = 32;
const arcCorners = 5;
const arcRadius = 0.05;
/** Of an arc's radius per metre away, so that it stays some four pixels wide. */
const arcWidening = 0.0025;
// Walls and arcs slide past the player before they are gone.
const leavesAfterSeconds = 0.3;
const wallTop = 3.1;
const wallRowHeight = wallTop / 5;
const maxLinks = 31;

interface Extra {
	object: THREE.Object3D;
	pose(seconds: number, jump: Jump): void;
}

/** A ball with spikes all around. */
function bombGeometry(): THREE.BufferGeometry {
	const geometry = new THREE.IcosahedronGeometry(0.17, 1);
	const positions = geometry.getAttribute('position');
	const corners = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');
	const spikes = Array.from({ length: corners.count }, (_, index) =>
		new THREE.Vector3().fromBufferAttribute(corners, index).normalize()
	);
	const point = new THREE.Vector3();
	for (let index = 0; index < positions.count; index++) {
		point.fromBufferAttribute(positions, index);
		const direction = point.clone().normalize();
		if (spikes.some((spike) => spike.dot(direction) > 0.999)) {
			point.multiplyScalar(1.55);
		}
		positions.setXYZ(index, point.x, point.y, point.z);
	}
	geometry.computeVertexNormals();
	return geometry;
}

function arcGeometry(): THREE.BufferGeometry {
	const corners: number[] = [];
	for (let quad = 0; quad < arcSteps * arcCorners; quad++) {
		const step = Math.floor(quad / arcCorners);
		const here = quad;
		const beside = step * arcCorners + ((quad + 1) % arcCorners);
		corners.push(here, beside, here + arcCorners, beside, beside + arcCorners, here + arcCorners);
	}
	const geometry = new THREE.BufferGeometry();
	const vertices = new Float32Array((arcSteps + 1) * arcCorners * 3);
	geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
	geometry.setIndex(corners);
	return geometry;
}

/** Bends the tube along the arc; what the saber has followed already is gathered at the cutting place. */
function poseArc(mesh: THREE.Mesh, timed: TimedArc, seconds: number, jump: Jump): void {
	const positions = mesh.geometry.getAttribute('position');
	const length = Math.max(0.001, timed.endSeconds - timed.seconds);
	const firstShare = Math.min(1, Math.max(0, (seconds - timed.seconds) / length));
	for (let vertex = 0; vertex < positions.count; vertex++) {
		const step = Math.floor(vertex / arcCorners);
		const angle = ((vertex % arcCorners) / arcCorners) * Math.PI * 2;
		const share = firstShare + ((1 - firstShare) * step) / arcSteps;
		const until = Math.max(0, timed.seconds + share * length - seconds);
		const point = arcPoint(timed.arc, share);
		const height = risenHeight(point.y, until, jump);
		const z = noteZ(until, jump);
		const radius = Math.max(arcRadius, Math.abs(z) * arcWidening);
		positions.setXYZ(
			vertex,
			point.x + Math.cos(angle) * radius,
			height + Math.sin(angle) * radius,
			z
		);
	}
	positions.needsUpdate = true;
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
	private bombMaterial = new THREE.MeshStandardMaterial({
		color: 0x6b7285,
		metalness: 0.6,
		roughness: 0.35,
		emissive: 0x2b3042,
		flatShading: true
	});
	private link = new RoundedBoxGeometry(0.38, 0.11, 0.38, 3, 0.04);
	private linkMaterials = { left: this.linkMaterial(), right: this.linkMaterial() };
	private arcMaterials = { left: new ArcMaterial(), right: new ArcMaterial() };
	private wall = new THREE.BoxGeometry(1, 1, 1);
	private wallMaterial = new WallMaterial();
	private shown = new Map<object, Extra>();

	setColors(saberLeft: string, saberRight: string, wallColor: string): void {
		const colors: Record<Hand, string> = { left: saberLeft, right: saberRight };
		for (const hand of ['left', 'right'] as const) {
			this.linkMaterials[hand].color.set(colors[hand]);
			this.linkMaterials[hand].emissive.set(colors[hand]);
			this.arcMaterials[hand].setColor(colors[hand]);
		}
		this.wallMaterial.setColor(wallColor);
	}

	pose(beatmap: Beatmap, tempo: TempoMap, seconds: number, jump: Jump): void {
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
					this.extraOf(item, () => create(item)).pose(seconds, jump);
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
			(item) => item.endSeconds,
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
		const materials = [
			this.bombMaterial,
			...Object.values(this.linkMaterials),
			...Object.values(this.arcMaterials),
			this.wallMaterial
		];
		[this.bomb, this.link, this.wall, ...materials].forEach((resource) => resource.dispose());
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
			object.add(new THREE.Mesh(this.link, this.linkMaterials[timed.hand]));
		}
		placeLinks(object.children, timed);
		const { x, y } = timed.chain;
		const pose = (seconds: number, jump: Jump) => {
			const until = timed.seconds - seconds;
			object.position.set(cellX(x), risenHeight(cellHeight(y), until, jump), noteZ(until, jump));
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

	private linkMaterial(): THREE.MeshStandardMaterial {
		return new THREE.MeshStandardMaterial({
			emissiveIntensity: 0.4,
			metalness: 0.4,
			roughness: 0.4
		});
	}
}
