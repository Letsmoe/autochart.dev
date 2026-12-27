/** What stages without measures share: the platform and the track. */
import * as THREE from 'three';
import { laneWidth } from '../noteMotion';
import { centreLight, type LightSource, type StageBuilder } from './builder';
import { nameStagePart } from './stageParts';

const runwayWidth = 4 * laneWidth + 0.5;
const runwayStart = -1.7;
const runwayLength = 90;

export function radians(degrees: number): number {
	return (degrees * Math.PI) / 180;
}

export function platform(stage: StageBuilder): void {
	const edge = new THREE.MeshBasicMaterial({ color: 0xbfd4ff });
	const whole = stage.group();
	nameStagePart(whole, 'Environment.[]PlayersPlace');
	stage.box([3, 0.2, 2], stage.metal, [0, -0.1, 0], whole);
	for (const side of [-1, 1]) {
		stage.box([3, 0.015, 0.02], edge, [0, 0, side], whole);
		stage.box([0.02, 0.015, 2], edge, [side * 1.5, 0, 0], whole);
	}
}

/** The lit edge on one side of the track. */
function trackEdge(stage: StageBuilder, side: number, source: LightSource, middle: number): void {
	const edge = stage.group();
	let letter = 'R';
	if (side < 0) {
		letter = 'L';
	}
	nameStagePart(
		edge,
		`Environment.[]GlowLine${letter}`,
		`Environment.[]NeonTubeDirectional${letter}`
	);
	const x = (side * runwayWidth) / 2;
	stage.tube([0.045, 0.045, runwayLength], source, [x, 0.02, middle], edge);
}

/** The platform, the track with its lanes and the lit edges beside it. */
export function track(stage: StageBuilder, edges: LightSource = centreLight): void {
	platform(stage);
	const middle = runwayStart - runwayLength / 2;
	const laneMark = new THREE.MeshBasicMaterial({ color: 0x232838 });
	const runway = stage.group();
	nameStagePart(runway, 'Environment.[]TrackMirror', 'Environment.[]TrackConstruction');
	stage.box([runwayWidth, 0.3, runwayLength], stage.metal, [0, -0.15, middle], runway);
	for (const lane of [-1, 0, 1]) {
		const place: [number, number, number] = [lane * laneWidth, 0.003, middle];
		stage.box([0.012, 0.004, runwayLength], laneMark, place, runway);
	}
	trackEdge(stage, -1, edges, middle);
	trackEdge(stage, 1, edges, middle);
}
