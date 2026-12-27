/** What a cut leaves behind: the note's two halves flying apart, and sparks. */
import * as THREE from 'three';
import { cutTurn, hitZ } from '../noteMotion';
import type { Swing } from '../saberMotion';
import { countUntil, hands, type Hand } from '../timeline';
import { glow, softSpotTexture } from './look';
import type { NoteModels } from './noteModels';

const visibleSeconds = 0.7;
const shrinksAfterSeconds = 0.35;
const gravity = 9.8;
const maxCuts = 6;
const sparksPerCut = 26;
const sparkSeconds = 0.4;

/** Looks random but is the same every time the moment is shown. */
function scatter(seed: number): number {
	const value = Math.sin(seed * 12.9898) * 43758.5453;
	return value - Math.floor(value);
}

function poseHalf(half: THREE.Object3D, cut: Swing, side: number, elapsed: number): void {
	// Unturned, the cut runs down and the halves lie left and right of it.
	const turn = cutTurn({ x: cut.cutX, y: cut.cutY });
	const apart = side * (0.02 + elapsed * 1.7);
	const along = elapsed * 1.6;
	half.position.set(
		cut.x + Math.cos(turn) * apart + cut.cutX * along,
		cut.y + Math.sin(turn) * apart + cut.cutY * along - (gravity / 2) * elapsed ** 2,
		hitZ - elapsed * 1.5
	);
	half.rotation.set(-elapsed * 4, 0, turn - side * elapsed * 3.5, 'ZXY');
	const remaining = (visibleSeconds - elapsed) / (visibleSeconds - shrinksAfterSeconds);
	half.scale.setScalar(Math.min(1, remaining));
}

function poseHalves(pair: THREE.Object3D[], cut: Swing | undefined, seconds: number): void {
	pair.forEach((half, index) => {
		half.visible = cut !== undefined;
		if (cut !== undefined) {
			poseHalf(half, cut, [-1, 1][index], seconds - cut.seconds);
		}
	});
}

interface SparkState {
	position: [number, number, number];
	fade: number;
}

function sparkState(cut: Swing | undefined, index: number, seconds: number): SparkState {
	if (cut === undefined) {
		return { position: [0, 0, 0], fade: 0 };
	}
	const seed = cut.seconds * 100 + (index % sparksPerCut) * 7.13;
	const along = scatter(seed) * 4 + 0.5;
	const elapsed = seconds - cut.seconds;
	const position: [number, number, number] = [
		cut.x + (cut.cutX * along + (scatter(seed + 1) - 0.5) * 3) * elapsed,
		cut.y +
			(cut.cutY * along + (scatter(seed + 2) - 0.5) * 3) * elapsed -
			(gravity / 4) * elapsed ** 2,
		hitZ + (scatter(seed + 3) - 0.5) * 3 * elapsed
	];
	const lifetime = sparkSeconds * (0.4 + 0.6 * scatter(seed + 4));
	return { position, fade: Math.max(0, 1 - elapsed / lifetime) };
}

class Sparks {
	readonly points: THREE.Points;
	private color = new THREE.Color();

	constructor() {
		const count = maxCuts * sparksPerCut * 3;
		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count), 3));
		geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count), 3));
		const material = new THREE.PointsMaterial({
			size: 0.05,
			map: softSpotTexture(),
			vertexColors: true,
			transparent: true,
			blending: THREE.AdditiveBlending,
			depthWrite: false
		});
		this.points = new THREE.Points(geometry, material);
		this.points.frustumCulled = false;
	}

	setColor(css: string): void {
		this.color.set(css).lerp(new THREE.Color(0xffffff), 0.5).multiplyScalar(glow.sparks);
	}

	pose(cuts: Swing[], seconds: number): void {
		const positions = this.points.geometry.getAttribute('position');
		const colors = this.points.geometry.getAttribute('color');
		for (let index = 0; index < positions.count; index++) {
			const cut = cuts[Math.floor(index / sparksPerCut)];
			const { position, fade } = sparkState(cut, index, seconds);
			positions.setXYZ(index, ...position);
			colors.setXYZ(index, this.color.r * fade, this.color.g * fade, this.color.b * fade);
		}
		positions.needsUpdate = true;
		colors.needsUpdate = true;
	}
}

export class CutEffects {
	readonly object = new THREE.Group();
	private halves: Record<Hand, THREE.Object3D[][]>;
	private sparks: Record<Hand, Sparks> = { left: new Sparks(), right: new Sparks() };

	constructor(models: NoteModels) {
		const cuts = Array.from({ length: maxCuts });
		this.halves = {
			left: cuts.map(() => models.halvesOf('left')),
			right: cuts.map(() => models.halvesOf('right'))
		};
		for (const hand of hands) {
			this.object.add(...this.halves[hand].flat(), this.sparks[hand].points);
		}
	}

	setColor(hand: Hand, color: string): void {
		this.sparks[hand].setColor(color);
	}

	pose(cuts: Record<Hand, Swing[]>, seconds: number): void {
		for (const hand of hands) {
			const secondsOf = (cut: Swing) => cut.seconds;
			const recent = cuts[hand].slice(
				countUntil(cuts[hand], seconds - visibleSeconds, secondsOf),
				countUntil(cuts[hand], seconds, secondsOf)
			);
			const shown = recent.slice(-maxCuts);
			this.halves[hand].forEach((pair, index) => poseHalves(pair, shown[index], seconds));
			this.sparks[hand].pose(shown, seconds);
		}
	}
}
