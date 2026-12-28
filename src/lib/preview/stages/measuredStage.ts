/** Builds a stage of the game from its measures, lights it and moves it. */
import * as THREE from 'three';
import type { Rgb } from '../lights/rgb';
import type { StageLights } from '../lights/stageLights';
import type { StageMotions } from '../lights/stageMotions';
import { disposeObject } from '../models/look';
import { BarRows } from './barRows';
import { setGlow } from './builder';
import type { NodeMotion, StageNode, StageTable, Triple } from './measuredTable';
import { stageBatches, type PlacedPart, type StageBatches } from './stageBatches';
import { polishedFloors } from './polishedFloors';
import type { StageModel } from './stageModel';
import { nameManyAlike, nameStagePart } from './stageParts';
import {
	airUniforms,
	directionalUniforms,
	skyMaterial,
	skyUniforms,
	type SkyUniforms
} from './stageShaders';

/** How much of all lamps shows in the air where nothing else draws it. */
const airShare = 0.02;
const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
/** The colours a sky takes from the level, in the game's order. */
const skyColorNames = ['left', 'right', 'white'] as const;

type SourceColor = (lights: StageLights) => Rgb;

function atLeastFull(rgb: Rgb): Rgb {
	const strongest = Math.max(...rgb);
	if (strongest === 0 || strongest >= 1) {
		return rgb;
	}
	return rgb.map((part) => part / strongest) as Rgb;
}

/** Reads a light's name, see `StageTable.sources`. */
function sourceOf(name: string): SourceColor {
	if (name.startsWith('~')) {
		const inner = sourceOf(name.slice(1));
		return (lights) => atLeastFull(inner(lights));
	}
	if (name.startsWith('e')) {
		const type = Number(name.slice(1));
		return (lights) => lights.event(type);
	}
	if (name.startsWith('g')) {
		const [group, lamp] = name.slice(1).split('/').map(Number);
		return (lights) => lights.lamp(group, lamp);
	}
	const [color, strength] = name.split('/');
	const parts = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16) / 255);
	const rgb = parts.map((part) => part * Number(strength)) as Rgb;
	return () => rgb;
}

function between([from, to]: [number, number], value: number): number {
	return from + ((to - from) * (value + 1)) / 2;
}

/** A node of the stage and how the lights move it. */
class MovingNode {
	private readonly place: THREE.Vector3;
	private readonly turn: THREE.Quaternion;
	private readonly step = new THREE.Quaternion();

	constructor(
		private readonly object: THREE.Object3D,
		private readonly motions: NodeMotion[]
	) {
		this.place = object.position.clone();
		this.turn = object.quaternion.clone();
	}

	pose(motions: StageMotions): void {
		this.object.position.copy(this.place);
		this.object.quaternion.copy(this.turn);
		this.motions.forEach((motion) => this.apply(motion, motions));
	}

	private apply(motion: NodeMotion, motions: StageMotions): void {
		switch (motion.kind) {
			case 'laser':
				return this.turnFurther(motion.axis, motions.laserAngle(motion));
			case 'spin':
				return this.turnFurther(motion.axis, motions.spinAngle(motion));
			case 'pendulum':
				return this.turnFurther(motion.axis, motions.pendulumAngle(motion));
			case 'sway':
				return this.sway(motion.from, motion.to, motions.swayShare(motion));
			case 'turn':
				return this.turnLamp(motion, motions);
			case 'move':
				return this.moveLamp(motion, motions);
		}
	}

	private turnFurther(axis: Triple, degrees: number): void {
		const around = new THREE.Vector3(...axis);
		this.step.setFromAxisAngle(around, THREE.MathUtils.degToRad(degrees));
		this.object.quaternion.multiply(this.step);
	}

	private sway(from: Triple, to: Triple, share: number): void {
		const offset = new THREE.Vector3(...from).lerp(new THREE.Vector3(...to), share);
		this.object.position.add(offset);
	}

	/** An event's angle takes the place of the lamp's own turn. */
	private turnLamp(
		{ group, element, axis, mirror }: Extract<NodeMotion, { kind: 'turn' }>,
		motions: StageMotions
	): void {
		let degrees = motions.lampTurn(group, element, axis);
		if (degrees === undefined) {
			return;
		}
		if (mirror === 1) {
			degrees = -degrees;
		}
		this.object.quaternion.setFromAxisAngle(axes[axis], THREE.MathUtils.degToRad(degrees));
	}

	private moveLamp(motion: Extract<NodeMotion, { kind: 'move' }>, motions: StageMotions): void {
		const { group, element, axis, mirror, limits, spread } = motion;
		const move = motions.lampMove(group, element, axis);
		if (move === undefined) {
			return;
		}
		let { distance } = move;
		if (mirror === 1) {
			distance = -distance;
		}
		let place = between(limits, distance);
		if (spread !== undefined) {
			place += between(spread, move.spread);
		}
		this.object.position.setComponent(axis, place);
	}
}

interface NodeState {
	object: THREE.Object3D;
	/** Hides only what shines in the node. */
	lamps: THREE.Object3D;
	parent: number;
	parts: PlacedPart[];
	/** What the parts were last placed by. */
	shown: { matrix: THREE.Matrix4; isVisible: boolean; isLit: boolean } | undefined;
	isVisible: boolean;
}

/** Its parts are drawn apart from it and follow it whenever its places have been worked out. */
class StageRoot extends THREE.Group {
	onplaced = () => {};

	override updateMatrixWorld(force?: boolean): void {
		super.updateMatrixWorld(force);
		this.onplaced();
	}
}

/** Puts an object where another one is, once the places of both have been worked out. */
function follow(object: THREE.Object3D, followed: THREE.Object3D): void {
	const place = object.position.setFromMatrixPosition(followed.matrixWorld);
	object.parent?.worldToLocal(place);
	object.updateMatrixWorld(true);
}

function placeObject(object: THREE.Object3D, at: Triple, turn: StageNode['turn']): void {
	object.position.set(...at);
	if (turn !== undefined) {
		object.quaternion.set(...turn).normalize();
	}
}

/** Names nodes by their paths; those with the same path are told apart by an index in the game. */
function nameNodes(nodes: StageNode[], states: NodeState[]): void {
	const byPath = new Map<string, number[]>();
	nodes.forEach(({ path }, index) => {
		const known = byPath.get(path);
		if (known === undefined) {
			byPath.set(path, [index]);
			return;
		}
		known.push(index);
	});
	for (const [path, indices] of byPath) {
		const paths = [path];
		const { lamp } = nodes[indices[0]];
		if (lamp !== undefined) {
			paths.push(`${path}.[]${lamp}`);
		}
		if (indices.length === 1) {
			nameStagePart(states[indices[0]].object, ...paths);
			continue;
		}
		nameManyAlike(
			indices.map((index) => states[index].object),
			...paths
		);
	}
}

class MeasuredStage implements StageModel {
	readonly object = new StageRoot();
	readonly airLight = new THREE.Color(0);
	readonly floors: THREE.Vector4[];
	readonly moveBars: ((levels: Float32Array) => void) | undefined;
	private readonly states: NodeState[];
	private readonly moving: MovingNode[] = [];
	private readonly sources: { color: THREE.Color; read: SourceColor; weight: number }[];
	private readonly air: ReturnType<typeof airUniforms>;
	private readonly lamps = directionalUniforms();
	private readonly batches: StageBatches;
	private readonly sky: SkyUniforms = skyUniforms();
	private readonly scratch = { color: new THREE.Color(), matrix: new THREE.Matrix4() };

	constructor(private readonly table: StageTable) {
		this.air = airUniforms(table.air);
		this.batches = stageBatches(table, this.air, this.lamps);
		this.floors = polishedFloors(table);
		this.states = [];
		table.nodes.forEach((node) => this.addNode(node));
		this.batches.placed.forEach((part) => this.states[part.node].parts.push(part));
		const bars = this.batches.placed.filter(({ isBar }) => isBar);
		if (bars.length > 0) {
			const rows = new BarRows(bars);
			this.moveBars = (levels) => this.moveRows(rows, levels);
		}
		this.sources = table.sources.map((name) => ({
			color: new THREE.Color(0),
			read: sourceOf(name),
			weight: 0
		}));
		table.tubes.forEach(([, source]) => (this.sources[source].weight += 1 / table.tubes.length));
		nameStagePart(this.object, 'Environment');
		nameNodes(table.nodes, this.states);
		this.object.add(...this.batches.objects);
		this.addSky();
		const followers = table.nodes.flatMap(({ follows }, index) => {
			if (follows === undefined) {
				return [];
			}
			return [{ object: this.states[index].object, followed: this.states[follows].object }];
		});
		this.object.onplaced = () => {
			followers.forEach(({ object, followed }) => follow(object, followed));
			this.placeParts();
		};
	}

	pose(lights: StageLights): void {
		for (const { color, read } of this.sources) {
			setGlow(color, read(lights), 1);
		}
		this.air.flowSeconds.value = lights.seconds;
		this.paint();
		this.moving.forEach((node) => node.pose(lights.motions));
		this.poseRings(lights.motions);
		this.paintSky(lights);
	}

	dispose(): void {
		disposeObject(this.object);
		this.batches.dispose();
	}

	/** The nodes with bars count as not shown yet, so that their parts are placed anew. */
	private moveRows(rows: BarRows, levels: Float32Array): void {
		if (rows.move(levels)) {
			rows.nodes.forEach((node) => (this.states[node].shown = undefined));
		}
	}

	private addNode(node: StageNode): void {
		const { parent, at, turn, origin, within, motions } = node;
		const object = new THREE.Group();
		placeObject(object, at, turn);
		let above: THREE.Object3D = this.object;
		if (parent >= 0) {
			above = this.states[parent].object;
		}
		if (origin !== undefined) {
			const space = new THREE.Group();
			placeObject(space, origin, within);
			above.add(space);
			above = space;
		}
		above.add(object);
		const lamps = new THREE.Object3D();
		lamps.userData.isLamp = true;
		object.add(lamps);
		this.states.push({
			object,
			lamps,
			parent,
			parts: [],
			shown: undefined,
			isVisible: true
		});
		if (motions !== undefined) {
			this.moving.push(new MovingNode(object, motions));
		}
	}

	private addSky(): void {
		const { sky } = this.table.air;
		if (sky === undefined) {
			return;
		}
		sky.forEach(([height, exponent, red, green, blue], index) => {
			this.sky.stops.value[index].set(red, green, blue, height);
			this.sky.exponents.value[index] = exponent;
		});
		this.sky.stopCount.value = sky.length;
		const dome = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), skyMaterial(this.sky));
		dome.frustumCulled = false;
		// The pivot of the camera is on what stands in the stage
		dome.raycast = () => {};
		this.object.add(dome);
	}

	private paint(): void {
		const { color } = this.scratch;
		for (const { source, strength, paint } of this.batches.painted) {
			paint(color.copy(this.sources[source].color).multiplyScalar(strength));
		}
		this.table.directional.forEach(({ sources, intensity }, index) => {
			const light = this.lamps.colors.value[index].set(0);
			for (const [source, share] of sources) {
				light.add(color.copy(this.sources[source].color).multiplyScalar(share * intensity));
			}
		});
		this.airLight.set(0);
		for (const source of this.sources) {
			this.airLight.add(color.copy(source.color).multiplyScalar(source.weight * airShare));
		}
	}

	private paintSky(lights: StageLights): void {
		const { sky = [], skyColors, skyLights } = this.table.air;
		const { color } = this.scratch;
		const tint = new THREE.Color(0xffffff);
		if (skyLights !== undefined) {
			tint.set(0);
			for (const [source, share] of skyLights) {
				tint.add(color.copy(this.sources[source].color).multiplyScalar(share));
			}
		}
		sky.forEach(([, , red, green, blue], index) => {
			color.setRGB(red, green, blue, THREE.SRGBColorSpace);
			const [isOfLevel, name, strength] = skyColors?.[index] || [0, 0, 0];
			if (isOfLevel === 1) {
				setGlow(color, lights.color(skyColorNames[name] || 'white'), strength);
			}
			color.multiply(tint);
			const stop = this.sky.stops.value[index];
			stop.set(color.r, color.g, color.b, stop.w);
		});
	}

	private poseRings(motions: StageMotions): void {
		this.table.nodes.forEach(({ ring, at }, index) => {
			if (ring === undefined) {
				return;
			}
			const [number, place] = ring;
			const set = this.table.rings[number];
			const { object } = this.states[index];
			const degrees = motions.ringAngle(set, place);
			object.rotation.set(0, 0, THREE.MathUtils.degToRad(degrees));
			object.position.set(...at);
			object.position.z += place * (set.step - motions.ringStep(set));
		});
	}

	private placeParts(): void {
		for (const state of this.states) {
			const above = this.states[state.parent] as NodeState | undefined;
			state.isVisible = state.object.visible && above?.isVisible !== false;
			this.placeNode(state);
		}
		this.placeDirectional();
	}

	private placeNode(state: NodeState): void {
		const { object, lamps, parts, isVisible, shown } = state;
		const isLit = isVisible && lamps.visible;
		const isSame =
			shown !== undefined &&
			shown.isVisible === isVisible &&
			shown.isLit === isLit &&
			shown.matrix.equals(object.matrixWorld);
		if (isSame) {
			return;
		}
		const { matrix } = this.scratch;
		for (const part of parts) {
			let isShown = isVisible;
			if (part.isLamp) {
				isShown = isLit;
			}
			part.place(matrix.multiplyMatrices(object.matrixWorld, part.matrix), isShown);
		}
		state.shown = { matrix: object.matrixWorld.clone(), isVisible, isLit };
	}

	private placeDirectional(): void {
		const turn = new THREE.Quaternion();
		this.table.directional.forEach((lamp, index) => {
			const { object } = this.states[lamp.node];
			const { places, directions, radii } = this.lamps;
			object.getWorldQuaternion(turn).multiply(new THREE.Quaternion(...lamp.turn));
			places.value[index].set(...lamp.at).applyMatrix4(object.matrixWorld);
			directions.value[index].set(0, 0, -1).applyQuaternion(turn);
			radii.value[index] = lamp.radius;
		});
	}
}

export function measuredStage(table: StageTable): StageModel {
	return new MeasuredStage(table);
}
