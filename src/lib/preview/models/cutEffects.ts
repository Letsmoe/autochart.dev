/** What a cut leaves behind: the note's two halves flying apart, and sparks. */
import * as THREE from 'three';
import { cutTurn, hitZ, jumpShare, noteZ, risenHeight, type Jump } from '../noteMotion';
import { turnInScene, type EyesOfLane } from '../laneTurns';
import type { Swing } from '../saberMotion';
import { countUntil, hands, type Hand } from '../timeline';
import { frontLayer, glow } from './look';
import { turnToEyes } from './noteFacing';
import type { NoteHalf, NoteModels } from './noteModels';

/** Every half is gone after a time of its own, the last part of which it dissolves in. */
const visibleSeconds = { least: 0.2, most: 0.38 };
const wholeShare = 0.6;
/** What the halves lose their speed in. */
const slowingSeconds = 0.25;
/** Of the note's speed, which they keep at first. */
const keptSpeed = 0.42;
/** Metres per second away from the cut and along with it. */
const speeds = { apart: 5, along: 3 };
/** Radians per second, over their upper edge, to the side and around the player's line of sight. */
const turns = { over: 0.8, aside: 4.5, around: 5 };
const gravity = 9.8;
const maxCuts = 6;
const sparksPerCut = 60;
const sparkSeconds = 0.4;
const longestSeconds = Math.max(visibleSeconds.most, sparkSeconds);
/** What a spark leaves its streak for. */
const streakSeconds = 0.018;

/** Looks random but is the same every time the moment is shown. */
function scatter(seed: number): number {
	const value = Math.sin(seed * 12.9898) * 43758.5453;
	return value - Math.floor(value);
}

/** The moment a view is of, and what notes turn to in it. */
interface View {
	seconds: number;
	jump: Jump;
	eyesOf: EyesOfLane;
	/** Of the player at a moment, in degrees clockwise. */
	playerAt: (seconds: number) => number;
}

const upwards = new THREE.Vector3(0, 1, 0);

/** Towards the side that the note came from. The player faced it when it arrived. */
function sideOf(cut: Swing, { playerAt }: View): number {
	return playerAt(cut.seconds + (cut.early || 0));
}

function turnOf(cut: Swing, view: View): THREE.Quaternion {
	const angle = turnInScene(sideOf(cut, view));
	return new THREE.Quaternion().setFromAxisAngle(upwards, angle);
}

function poseHalf({ object }: NoteHalf, cut: Swing, side: number, view: View): void {
	const { jump, eyesOf } = view;
	const elapsed = view.seconds - cut.seconds;
	const early = cut.early || 0;
	// Unturned, the cut runs down and the halves lie left and right of it.
	const turn = cutTurn({ x: cut.cutX, y: cut.cutY });
	const flown = slowingSeconds * (1 - Math.exp(-elapsed / slowingSeconds));
	const apart = side * (0.01 + flown * speeds.apart);
	const along = flown * speeds.along;
	const start = new THREE.Vector3(cut.x, risenHeight(cut.y, early, jump), noteZ(early, jump));
	object.position.copy(start);
	turnToEyes(object, turn, eyesOf(sideOf(cut, view)), jumpShare(early, jump));
	object.rotateZ(-side * elapsed * turns.around);
	object.rotateY(-elapsed * turns.aside).rotateX(-elapsed * turns.over);
	object.position.set(
		start.x + Math.cos(turn) * apart + cut.cutX * along,
		start.y + Math.sin(turn) * apart + cut.cutY * along - (gravity / 2) * elapsed ** 2,
		start.z + flown * keptSpeed * jump.speed
	);
	const towardsLane = turnOf(cut, view);
	object.position.applyQuaternion(towardsLane);
	object.quaternion.premultiply(towardsLane);
}

function lifeOf(cut: Swing, side: number): number {
	const { least, most } = visibleSeconds;
	return least + (most - least) * scatter(cut.seconds * 31 + side);
}

function poseHalves(pair: NoteHalf[], cut: Swing | undefined, view: View): void {
	pair.forEach((half, index) => {
		half.object.visible = false;
		if (cut === undefined) {
			return;
		}
		const side = [-1, 1][index];
		const share = (view.seconds - cut.seconds) / lifeOf(cut, side);
		half.gone = Math.max(0, (share - wholeShare) / (1 - wholeShare));
		half.ownColor = cut.ownColor;
		half.object.visible = share < 1;
		poseHalf(half, cut, side, view);
	});
}

type Place = [number, number, number];

interface SparkState {
	position: Place;
	/** Where it was a moment before. */
	tail: Place;
	fade: number;
}

const noSpark: SparkState = { position: [0, 0, 0], tail: [0, 0, 0], fade: 0 };

function sparkPlace(cut: Swing, seed: number, elapsed: number): Place {
	const along = scatter(seed) * 4 + 0.5;
	return [
		cut.x + (cut.cutX * along + (scatter(seed + 1) - 0.5) * 3) * elapsed,
		cut.y +
			(cut.cutY * along + (scatter(seed + 2) - 0.5) * 3) * elapsed -
			(gravity / 4) * elapsed ** 2,
		hitZ + (scatter(seed + 3) - 0.5) * 3 * elapsed
	];
}

function sparkState(cut: Swing | undefined, index: number, seconds: number): SparkState {
	if (cut === undefined) {
		return noSpark;
	}
	const seed = cut.seconds * 100 + (index % sparksPerCut) * 7.13;
	const elapsed = seconds - cut.seconds;
	const lifetime = sparkSeconds * (0.4 + 0.6 * scatter(seed + 4));
	const fade = Math.max(0, 1 - elapsed / lifetime);
	if (fade === 0) {
		return noSpark;
	}
	return {
		position: sparkPlace(cut, seed, elapsed),
		tail: sparkPlace(cut, seed, Math.max(0, elapsed - streakSeconds)),
		fade
	};
}

/** Draws every spark as a thin quad from its tail to where it is, always turned to the viewer. */
const sparkVertex = /* glsl */ `
	attribute vec3 tail;
	attribute float fade;
	uniform float width;
	varying float strength;
	varying float across;
	void main() {
		vec4 head = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
		vec4 end = modelViewMatrix * vec4(tail, 1.0);
		vec4 seen = mix(end, head, position.y + 0.5);
		vec2 way = head.xy / head.z - end.xy / end.z;
		vec2 aside = normalize(vec2(-way.y, way.x) + vec2(1e-6, 0.0));
		seen.xy += aside * position.x * max(width, -seen.z * 0.0016) * step(0.001, fade);
		strength = fade * (0.35 + 0.65 * (position.y + 0.5));
		across = position.x * 2.0;
		gl_Position = projectionMatrix * seen;
	}
`;

const sparkFragment = /* glsl */ `
	uniform vec3 color;
	varying float strength;
	varying float across;
	void main() {
		gl_FragColor = vec4(color, min(1.0, strength * 1.6) * (1.0 - across * across));
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
	}
`;

class Sparks {
	readonly object: THREE.InstancedMesh;
	private readonly color = new THREE.Color();
	private readonly tails: THREE.InstancedBufferAttribute;
	private readonly fades: THREE.InstancedBufferAttribute;

	constructor() {
		const count = maxCuts * sparksPerCut;
		const geometry = new THREE.PlaneGeometry(1, 1);
		this.tails = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
		this.fades = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
		geometry.setAttribute('tail', this.tails);
		geometry.setAttribute('fade', this.fades);
		const material = new THREE.ShaderMaterial({
			vertexShader: sparkVertex,
			fragmentShader: sparkFragment,
			uniforms: { color: { value: this.color }, width: { value: 0.0035 } },
			transparent: true,
			depthWrite: false,
			side: THREE.DoubleSide
		});
		this.object = new THREE.InstancedMesh(geometry, material, count);
		this.object.frustumCulled = false;
		// Drawn after the air, which would take see-through things in front of the stage for a part of it
		this.object.layers.set(frontLayer);
	}

	setColor(css: string): void {
		this.color.set(css).lerp(new THREE.Color(0xffffff), 0.75).multiplyScalar(glow.sparks);
	}

	pose(cuts: Swing[], view: View): void {
		const { seconds } = view;
		const place = new THREE.Matrix4();
		const turns = cuts.map((cut) => turnOf(cut, view));
		const turned = new THREE.Vector3();
		let shown = 0;
		for (let index = 0; index < cuts.length * sparksPerCut; index++) {
			const number = Math.floor(index / sparksPerCut);
			const cut = cuts[number];
			const { position, tail, fade } = sparkState(cut, index, seconds);
			if (fade > 0) {
				turned.set(...position).applyQuaternion(turns[number]);
				this.object.setMatrixAt(shown, place.makeTranslation(turned));
				turned.set(...tail).applyQuaternion(turns[number]);
				this.tails.setXYZ(shown, turned.x, turned.y, turned.z);
				this.fades.setX(shown, fade);
				shown++;
			}
		}
		this.object.count = shown;
		this.object.instanceMatrix.needsUpdate = true;
		this.tails.needsUpdate = true;
		this.fades.needsUpdate = true;
	}
}

export class CutEffects {
	readonly object = new THREE.Group();
	private halves: Record<Hand, NoteHalf[][]>;
	private sparks: Record<Hand, Sparks> = { left: new Sparks(), right: new Sparks() };

	constructor(models: NoteModels) {
		const cuts = Array.from({ length: maxCuts });
		this.halves = {
			left: cuts.map(() => models.halvesOf('left')),
			right: cuts.map(() => models.halvesOf('right'))
		};
		for (const hand of hands) {
			const halves = this.halves[hand].flat().map(({ object }) => object);
			this.object.add(...halves, this.sparks[hand].object);
		}
	}

	setColor(hand: Hand, color: string): void {
		this.sparks[hand].setColor(color);
	}

	pose(cuts: Record<Hand, Swing[]>, view: View): void {
		const { seconds } = view;
		for (const hand of hands) {
			const secondsOf = (cut: Swing) => cut.seconds;
			const recent = cuts[hand].slice(
				countUntil(cuts[hand], seconds - longestSeconds, secondsOf),
				countUntil(cuts[hand], seconds, secondsOf)
			);
			const shown = recent.slice(-maxCuts);
			this.halves[hand].forEach((pair, index) => poseHalves(pair, shown[index], view));
			this.sparks[hand].pose(shown, view);
		}
	}
}
