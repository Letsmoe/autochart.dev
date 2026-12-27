/** Lights up the stage and the room for whoever builds in them. The level itself knows nothing of it. */
import * as THREE from 'three';
import { darkness } from './models/look';

interface Room {
	/** The colour of the far distance. */
	night: number;
	fogDensity: number;
	/** How strongly the surroundings are mirrored, which is most of what metal shows. */
	mirrored: number;
	/** The share of the usual air that is left between things. */
	air: number;
	/** How strongly stages are lit whose materials know no lamps but their own. */
	onStages: number;
}

const usualRoom: Room = {
	night: darkness,
	fogDensity: 0.016,
	mirrored: 0.35,
	air: 1,
	onStages: 0
};
const litRoom: Room = {
	night: 0x151c2e,
	fogDensity: 0.006,
	mirrored: 1.5,
	air: 0.45,
	onStages: 1
};

const floorSize = 160;
const metresPerSquare = 2;
/** Just below the player's platform. */
const floorHeight = -0.03;

function floorGrid(): THREE.GridHelper {
	const grid = new THREE.GridHelper(floorSize, floorSize / metresPerSquare, 0x9db2f0, 0x5d70b0);
	grid.position.set(0, floorHeight, -floorSize / 4);
	grid.material.transparent = true;
	grid.material.opacity = 0.55;
	return grid;
}

export class WorkLight {
	readonly object = new THREE.Group();
	private lamps = new THREE.Group();
	private floor = floorGrid();
	private isOn = false;

	constructor() {
		const sky = new THREE.HemisphereLight(0xc4d2ff, 0x3a4260, 3);
		const front = new THREE.DirectionalLight(0xffffff, 1.4);
		front.position.set(-4, 6, 8);
		this.lamps.add(sky, front);
		this.object.add(this.lamps, this.floor);
		this.turn(false);
	}

	get room(): Room {
		if (this.isOn) {
			return litRoom;
		}
		return usualRoom;
	}

	turn(isOn: boolean): void {
		this.isOn = isOn;
		this.lamps.visible = isOn;
		this.floor.visible = isOn;
	}

	/** Stages have a floor of their own, so the grid is only for a room without one. */
	poseFloor(hasStage: boolean): void {
		this.floor.visible = this.isOn && !hasStage;
	}

	dispose(): void {
		this.floor.dispose();
	}
}
