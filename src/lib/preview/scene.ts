/** The 3D view of a difficulty. Every picture follows from the song's moment alone, so any can be shown in any order. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { emptyBeatmap, TempoMap, type LevelObject } from '#lib/level/index.ts';
import type { Frame, Recording } from '#lib/shared/rankings/recording.ts';
import { chosenBox, isSameBox, type ScreenBox } from './chosenBox';
import type { PreviewContent } from './content';
import type { ElementGizmo, ElementTool } from './elementGizmo';
import { gridBoxes, gridFieldOfView, type CellBox, type GridCell } from './gridProjection';
import {
	airShare,
	coreLayer,
	layerLights,
	LightHazePass,
	lightLayer,
	workLightShare
} from './lightHazePass';
import { DimmedLights } from './lights/dimmedLights';
import { LaneTurns, turnInScene, type EyesOfLane } from './laneTurns';
import { HighlightedLights, type LightName } from './lights/highlightedLights';
import { MomentLights } from './lights/showLights';
import type { StageLights } from './lights/stageLights';
import { PreviewLights } from './previewLights';
import { AirDust } from './models/airDust';
import { ChosenOutlines } from './models/chosenOutlines';
import { CutEffects } from './models/cutEffects';
import { ElementModels } from './models/elementModels';
import { ExtraObjects } from './models/extraObjects';
import { setFloors } from './models/floorMirror';
import { LaneGroups } from './models/laneGroups';
import { bloom, darkness, frontLayer } from './models/look';
import { tumble, turnToEyes } from './models/noteFacing';
import { ownCssColor } from './colors';
import { NoteModels } from './models/noteModels';
import { jumpSpeedChange, withJumpSpeed } from './jumpSpeed';
import {
	cellHeight,
	cellX,
	jumpOf,
	jumpShare,
	moveInSeconds,
	noteTurn,
	noteZ,
	risenHeight,
	type Jump
} from './noteMotion';
import { passingSeconds, Replay } from './replay';
import { cutsOf, swingsOf, type Swing } from './saberMotion';
import { SaberPair } from './saberPair';
import { ShapedStage } from './shapedStage';
import { MusicBars } from './songBars';
import { stageInfo } from './stages/catalog';
import { createDarkStage, createStage } from './stages/createStage';
import type { StageModel } from './stages/stageModel';
import {
	hands,
	tempoOf,
	timedArcs,
	timedNotes,
	within,
	type Hand,
	type TimedArc,
	type TimedNote
} from './timeline';
import { ViewControls, type CanvasPoint } from './viewControls';
import { pointUnder, roomOf } from './viewPivot';
import { whiteToneMapping } from './whiteToneMapping';
import { WorkLight } from './workLight';

/** `eyes` are those of whoever played the shown recording. */
export type CameraMode = 'player' | 'free' | 'eyes';
export type Quality = 'low' | 'medium' | 'high';

const cameraPosition = new THREE.Vector3(0, 1.85, 1.55);
/** Close to where the notes are cut. */
const cameraTarget = new THREE.Vector3(0, 1.51, -1.6);
const upwards = new THREE.Vector3(0, 1, 0);
/** Of the sabers of a second play. */
const ghostColor = '#ffffff';
/** Where the eyes of whoever plays are without a recording. */
const playerEyes = new THREE.Vector3(0, 1.75, 0.3);
const editingLeadSeconds = 0.001;
/** What the way from beats to seconds and back may lose. */
const beatTolerance = 1e-4;
const fieldOfView = 58;
const widestFieldOfView = 100;
/** Metres; the longest lamps and roads of the stages end before it. */
const viewDistance = 3000;

const qualities: Record<Quality, { pixelRatio: number; bloom: boolean; samples: number }> = {
	low: { pixelRatio: 1, bloom: false, samples: 0 },
	medium: { pixelRatio: 1.25, bloom: true, samples: 4 },
	high: { pixelRatio: 2, bloom: true, samples: 4 }
};

type PerHand<Value> = Record<Hand, Value>;

/** For pictures that are not for the screen. */
export interface Staging {
	/** Picture elements per pixel of the canvas, whatever the screen's. */
	pixelRatio: number;
	/** Degrees from top to bottom. */
	fieldOfView: number;
	/** Places the camera before every picture. */
	aim: (camera: THREE.PerspectiveCamera, seconds: number) => void;
}

/** What has handles or an outline, which it keeps while it is dark. */
function placedIds(tool: ElementTool | undefined): ReadonlySet<string> {
	if (tool === undefined) {
		return new Set();
	}
	if (tool.mainId === undefined) {
		return tool.outlinedIds;
	}
	return new Set([...tool.outlinedIds, tool.mainId]);
}

export class PreviewScene {
	private renderer: THREE.WebGLRenderer;
	private composer: EffectComposer | null = null;
	private hazePass: LightHazePass | null = null;
	private camera = new THREE.PerspectiveCamera(fieldOfView, 1, 0.05, viewDistance);
	private controls: ViewControls;
	private scene = new THREE.Scene();
	/** The colour of the background and of the fog in front of it. */
	private air = new THREE.Color();
	private fog = new THREE.FogExp2(0);
	private workLight = new WorkLight();
	private environment: THREE.Texture;
	private models = new NoteModels();
	private outlines = new ChosenOutlines();
	private extras = new ExtraObjects(this.models, this.outlines);
	private dust = new AirDust();
	private elements = new ElementModels(() => this.renderIfStill());
	private shapedStage = new ShapedStage();
	private elementTool: ElementTool | undefined;
	private gizmo: ElementGizmo | null = null;
	private cutEffects = new CutEffects(this.models);
	private sabers = new SaberPair();
	private ghostSabers = new SaberPair();
	private shownNotes = new Map<TimedNote, THREE.Object3D>();
	private noteLanes = new LaneGroups();
	private turns = new LaneTurns(emptyBeatmap(), new TempoMap(120));
	private lights = new PreviewLights();
	private stage: StageModel | null = null;
	/** What is left while the level hides its stage. */
	private darkStage = createDarkStage();
	private stageName = '';
	private song: Uint8Array | undefined;
	private musicBars = new MusicBars(() => this.renderIfStill());
	private stageRequest = 0;
	private stageLoading: Promise<void> = Promise.resolve();
	private content: PreviewContent | null = null;
	private handNotes: PerHand<TimedNote[]> = { left: [], right: [] };
	private cuts: PerHand<Swing[]> = { left: [], right: [] };
	private notesSource: TimedNote[] | null = null;
	private arcsSource: TimedArc[] | null = null;
	private recording: Recording | undefined;
	private ghostFrames: Frame[] | undefined;
	private replay: Replay | undefined;
	private quality: Quality | null = null;
	private cameraMode: CameraMode = 'player';
	/** Of a grid that is not the game's, to keep in sight. */
	private framed: GridCell[] | undefined;
	private size = { width: 1, height: 1 };
	private seconds = 0;
	/** Of the next picture, while one is asked for. */
	private frame = 0;
	/** Shines alone, to show which light it is. */
	highlighted: LightName | undefined;
	/** Objects of the level that stand out in white. */
	chosen: ReadonlySet<LevelObject> = new Set();
	/** Where the player looks, in degrees clockwise. Without it they turn to what comes next. */
	laneRotation: number | undefined;
	/** While playing, the next moment's picture follows anyway. */
	playing = false;
	/** Shows only what stands in the grid, without the sabers and cuts of the moment. */
	editing = false;
	/** Told where the chosen elements are on the canvas whenever that changes; undefined for out of view. */
	onchosenbox: ((box: ScreenBox | undefined) => void) | undefined;
	private chosenBox: ScreenBox | undefined;
	/** Told once the stage is in the picture, which takes a moment after `setContent`. */
	onstage: (() => void) | undefined;

	constructor(
		private canvas: HTMLCanvasElement,
		/** Set for visitors who prefer little motion: the lights then stay still. */
		private calm: boolean,
		private readonly staging?: Staging
	) {
		this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
		this.renderer.toneMapping = whiteToneMapping();
		const surroundings = new THREE.PMREMGenerator(this.renderer);
		this.environment = surroundings.fromScene(new RoomEnvironment(), 0.04).texture;
		surroundings.dispose();
		this.prepareScene();
		this.controls = new ViewControls({
			camera: this.camera,
			canvas,
			calm,
			pivotAt: (point, purpose) => this.pivotAt(point, purpose),
			onchange: () => {
				if (!this.playing) {
					this.render(this.seconds);
				}
			}
		});
		this.scene.add(this.controls.marker);
		this.resetView();
		this.setQuality('medium');
	}

	setContent(content: PreviewContent): void {
		if (content === this.content) {
			return;
		}
		this.content = content;
		const { beatmap, beatsPerMinute } = content;
		this.turns = new LaneTurns(beatmap, tempoOf(beatsPerMinute, beatmap.bpmEvents));
		this.applyColors(content);
		this.prepareNotes(content);
		this.elements.setShow(content.show);
		this.sabers.choose(content.saber, () => this.renderIfStill());
		this.showStage(content.environmentName);
	}

	/** What moves the bars of the stage, if it has any. */
	setSong(song: Uint8Array | undefined): void {
		this.song = song;
		this.followSong();
	}

	/** Shows how somebody played the content; without a recording, how it could be played. */
	setRecording(recording: Recording | undefined, ghost?: Frame[]): void {
		if (recording === this.recording && ghost === this.ghostFrames) {
			return;
		}
		this.recording = recording;
		this.ghostFrames = ghost;
		this.notesSource = null;
		if (this.content !== null) {
			this.prepareNotes(this.content);
		}
	}

	/** Lets the visitor move elements in the view, or not without a tool. */
	setElementTool(tool: ElementTool | undefined): void {
		if (tool === this.elementTool) {
			return;
		}
		this.elementTool = tool;
		if (tool === undefined) {
			this.gizmo?.dispose();
			this.gizmo = null;
			return;
		}
		void this.useGizmo();
	}

	setQuality(quality: Quality): void {
		if (quality === this.quality) {
			return;
		}
		this.quality = quality;
		const settings = qualities[quality];
		let pixelRatio = Math.min(window.devicePixelRatio, settings.pixelRatio);
		if (this.staging !== undefined) {
			pixelRatio = this.staging.pixelRatio;
		}
		this.renderer.setPixelRatio(pixelRatio);
		this.composer?.dispose();
		this.composer = null;
		this.hazePass = null;
		if (settings.bloom) {
			this.composer = this.glowingComposer(settings.samples);
		}
		this.resize(this.size.width, this.size.height);
	}

	setCameraMode(mode: CameraMode): void {
		if (mode === this.cameraMode) {
			return;
		}
		const before = this.cameraMode;
		this.cameraMode = mode;
		this.controls.enabled = mode === 'free';
		if (before === 'eyes') {
			this.camera.up.set(0, 1, 0);
			this.resetView();
		}
		if (mode === 'player') {
			this.lookAsPlayer();
		}
	}

	/** Lights up the room beyond what the level's own lights do. */
	setWorkLight(isOn: boolean): void {
		this.workLight.turn(isOn);
	}

	resize(width: number, height: number): void {
		if (width === 0 || height === 0) {
			return;
		}
		this.size = { width, height };
		this.renderer.setSize(width, height, false);
		this.composer?.setPixelRatio(this.renderer.getPixelRatio());
		this.composer?.setSize(width, height);
		this.camera.aspect = width / height;
		this.camera.fov = this.neededFieldOfView();
		this.camera.updateProjectionMatrix();
		this.dust.resize(height, this.camera.fov, this.renderer.getPixelRatio());
		this.render(this.seconds);
	}

	/** Narrow views and large grids keep the whole grid in sight. */
	private neededFieldOfView(): number {
		if (this.staging !== undefined) {
			return this.staging.fieldOfView;
		}
		let needed = fieldOfView * Math.max(1, 1.5 / this.camera.aspect);
		if (this.framed !== undefined) {
			needed = Math.max(needed, gridFieldOfView(this.playerCamera(), this.framed));
		}
		return Math.min(widestFieldOfView, needed);
	}

	private playerCamera(): THREE.PerspectiveCamera {
		const camera = this.camera.clone();
		camera.position.copy(cameraPosition);
		camera.lookAt(cameraTarget);
		camera.updateMatrixWorld();
		return camera;
	}

	resetView(): void {
		const { position, target } = this.playerView();
		this.controls.lookFrom(position, target);
		if (this.cameraMode === 'player') {
			this.lookAsPlayer();
		}
		this.renderIfStill();
	}

	/** Moves the free camera to the chosen elements, or back to where the player stands if none is chosen. */
	showChosen(): void {
		const room = roomOf(this.elements.player, this.elementTool?.outlinedIds || new Set());
		if (room.isEmpty()) {
			this.resetView();
			return;
		}
		const { center, radius } = room.getBoundingSphere(new THREE.Sphere());
		this.controls.showWhole(center, radius);
	}

	render(seconds: number): void {
		this.seconds = seconds;
		if (this.content === null) {
			return;
		}
		if (this.editing) {
			// What stands exactly at the cursor would count as gone
			seconds -= editingLeadSeconds;
		}
		if (this.cameraMode === 'player') {
			this.lookAsPlayer();
		}
		if (this.cameraMode === 'eyes' && this.replay !== undefined) {
			this.lookWithEyes(this.replay, seconds);
		}
		if (this.staging !== undefined) {
			this.staging.aim(this.camera, seconds);
			this.camera.updateMatrixWorld();
		}
		const content = this.content;
		const tempo = tempoOf(content.beatsPerMinute, content.beatmap.bpmEvents);
		const jump = withJumpSpeed(
			jumpOf(content.noteJumpSpeed, content.noteJumpOffset, content.beatsPerMinute),
			jumpSpeedChange(content.beatmap.jumpSpeedEvents, tempo, seconds)
		);
		const eyesOf = this.eyesAt(seconds);
		this.poseNotes(seconds, jump, eyesOf);
		this.extras.pose(content.beatmap, tempo, seconds, jump, eyesOf, this.turns, this.chosen);
		this.poseStage(seconds);
		const playerAt = (moment: number) => this.turns.playerAt(moment);
		this.cutEffects.pose(this.cuts, { seconds, jump, eyesOf, playerAt });
		this.poseSabers(seconds);
		this.poseGhost(seconds);
		this.dust.pose(seconds);
		const played = [this.cutEffects.object, ...this.sabers.objects];
		played.forEach((object) => (object.visible = !this.editing));
		this.draw();
		this.reportChosenBox();
	}

	/** Made-up movement is that of a player who looks straight ahead. */
	private poseSabers(seconds: number): void {
		let turn = 0;
		if (this.replay === undefined) {
			turn = turnInScene(this.turns.playerAt(seconds));
		}
		this.sabers.objects.forEach((object) => (object.rotation.y = turn));
		this.sabers.pose(seconds);
	}

	/** Once the stage, the sabers and what follows the song are loaded. */
	async ready(): Promise<void> {
		await this.stageLoading;
		await this.sabers.loading;
		await this.musicBars.loading;
	}

	/** Widens the view until it shows all of these, if it does not already. */
	frameGrid(cells: GridCell[] | undefined): void {
		if (cells !== this.framed) {
			this.framed = cells;
			this.resize(this.size.width, this.size.height);
		}
	}

	/** Where the grid's cells are in the player's view. Without `cells` the grid is the game's. */
	gridCells(cells?: GridCell[]): CellBox[] {
		return gridBoxes(this.playerCamera(), this.size, cells);
	}

	dispose(): void {
		cancelAnimationFrame(this.frame);
		this.stageRequest++;
		this.stage?.dispose();
		this.stage = null;
		this.elementTool = undefined;
		this.gizmo?.dispose();
		this.darkStage.dispose();
		this.workLight.dispose();
		this.elements.dispose();
		this.shapedStage.dispose();
		this.sabers.dispose();
		this.ghostSabers.dispose();
		this.musicBars.stop();
		this.dust.dispose();
		this.extras.dispose();
		this.outlines.dispose();
		this.models.dispose();
		this.environment.dispose();
		this.controls.dispose();
		this.composer?.dispose();
		this.renderer.dispose();
		this.renderer.forceContextLoss();
	}

	private reportChosenBox(): void {
		if (this.onchosenbox === undefined) {
			return;
		}
		let box: ScreenBox | undefined;
		if (this.elementTool !== undefined) {
			const { outlinedIds } = this.elementTool;
			box = chosenBox(this.elements.player, outlinedIds, this.camera, this.size);
		}
		if (!isSameBox(box, this.chosenBox)) {
			this.chosenBox = box;
			this.onchosenbox(box);
		}
	}

	private draw(): void {
		if (this.composer === null) {
			this.renderer.render(this.scene, this.camera);
			return;
		}
		this.composer.render();
	}

	/** However often it is called, there is one picture for each of the screen's. */
	private renderIfStill(): void {
		if (this.playing || this.frame !== 0) {
			return;
		}
		this.frame = requestAnimationFrame(() => {
			this.frame = 0;
			if (!this.playing) {
				this.render(this.seconds);
			}
		});
	}

	/** Of the player at the shown moment, around the upward axis. */
	private get playerTurn(): number {
		if (this.laneRotation !== undefined) {
			return turnInScene(this.laneRotation);
		}
		return turnInScene(this.turns.playerAt(this.seconds));
	}

	private playerView(): { position: THREE.Vector3; target: THREE.Vector3 } {
		const turn = this.playerTurn;
		return {
			position: cameraPosition.clone().applyAxisAngle(upwards, turn),
			target: cameraTarget.clone().applyAxisAngle(upwards, turn)
		};
	}

	private lookAsPlayer(): void {
		const { position, target } = this.playerView();
		this.camera.position.copy(position);
		this.camera.lookAt(target);
		this.camera.updateMatrixWorld();
	}

	private lookWithEyes(replay: Replay, seconds: number): void {
		const { position, ahead, top } = replay.headAt(seconds);
		this.camera.position.set(position.x, position.y, position.z);
		this.camera.up.set(top.x, top.y, top.z);
		this.camera.lookAt(position.x + ahead.x, position.y + ahead.y, position.z + ahead.z);
		this.camera.updateMatrixWorld();
	}

	/** The camera turns around what is chosen, and around what is under the pointer otherwise. */
	private pivotAt(point: CanvasPoint, purpose: 'turn' | 'zoom'): THREE.Vector3 {
		const { player } = this.elements;
		if (purpose === 'turn' && this.elementTool !== undefined) {
			const room = roomOf(player, this.elementTool.outlinedIds);
			if (!room.isEmpty()) {
				return room.getCenter(new THREE.Vector3());
			}
		}
		const objects = [this.stage?.object, this.darkStage.object].filter(
			(object) => object !== undefined && object.visible
		) as THREE.Object3D[];
		return pointUnder({ camera: this.camera, size: this.size, objects, player }, point);
	}

	private prepareScene(): void {
		this.camera.layers.enable(lightLayer);
		this.camera.layers.enable(coreLayer);
		this.camera.layers.enable(frontLayer);
		this.scene.environment = this.environment;
		this.fog.color = this.air;
		this.scene.background = this.air;
		this.scene.fog = this.fog;
		const ambient = new THREE.HemisphereLight(0x9fb4e8, darkness, 0.6);
		const key = new THREE.DirectionalLight(0xffffff, 1.6);
		key.position.set(0.5, 4, 5);
		this.scene.add(ambient, key, this.extras.object, this.cutEffects.object);
		this.scene.add(this.noteLanes.object);
		this.scene.add(...this.sabers.objects, ...this.ghostSabers.objects);
		this.scene.add(this.elements.object, this.darkStage.object);
		this.scene.add(this.shapedStage.object, this.workLight.object, this.dust.object);
	}

	private async useGizmo(): Promise<void> {
		const { ElementGizmo } = await import('./elementGizmo');
		const tool = this.elementTool;
		if (tool === undefined) {
			return;
		}
		if (this.gizmo === null) {
			const redraw = () => this.renderIfStill();
			const { scene, camera, canvas, controls } = this;
			this.gizmo = new ElementGizmo(scene, camera, canvas, controls, redraw);
		}
		this.gizmo.use(tool);
		this.renderIfStill();
	}

	private glowingComposer(samples: number): EffectComposer {
		const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
		const composer = new EffectComposer(this.renderer, target);
		this.hazePass = new LightHazePass(this.scene, this.camera, samples);
		composer.addPass(this.hazePass);
		const size = new THREE.Vector2(1, 1);
		composer.addPass(new UnrealBloomPass(size, bloom.strength, bloom.radius, bloom.threshold));
		composer.addPass(new OutputPass());
		return composer;
	}

	private showStage(environmentName: string): void {
		const name = stageInfo(environmentName).environmentName;
		if (name === this.stageName) {
			return;
		}
		this.stageName = name;
		const request = ++this.stageRequest;
		this.stageLoading = createStage(name).then((stage) => this.replaceStage(stage, request));
	}

	private replaceStage(stage: StageModel, request: number): void {
		if (request !== this.stageRequest) {
			stage.dispose();
			return;
		}
		if (this.stage !== null) {
			this.scene.remove(this.stage.object);
			this.stage.dispose();
		}
		this.stage = stage;
		layerLights(stage.object);
		this.scene.add(stage.object);
		this.followSong();
		this.render(this.seconds);
		this.onstage?.();
	}

	/** Reading a song takes work, so it is only done for stages that show it. */
	private followSong(): void {
		if (this.stage?.moveBars === undefined || this.calm) {
			this.musicBars.use(undefined);
			return;
		}
		this.musicBars.use(this.song);
	}

	/** The dark stage has no polished parts. */
	private poseFloors(brightness: number): void {
		let places: THREE.Vector4[] = [];
		if (brightness > 0 && this.stage?.floors !== undefined) {
			places = this.stage.floors;
		}
		setFloors(places);
		this.models.showImages();
	}

	private poseRoom(): void {
		const { night, fogDensity, mirrored, onStages } = this.workLight.room;
		workLightShare.value = onStages;
		this.air.set(night);
		this.fog.density = fogDensity;
		this.scene.environmentIntensity = mirrored;
		if (this.hazePass !== null) {
			this.hazePass.night = night;
		}
	}

	private poseStage(seconds: number): void {
		this.poseRoom();
		if (this.content === null) {
			return;
		}
		const { beatmap, beatsPerMinute } = this.content;
		let lights = this.lights.at(this.content, this.calm, this.cuts, seconds);
		if (this.highlighted !== undefined) {
			lights = new HighlightedLights(lights, this.highlighted);
		}
		const tempo = tempoOf(beatsPerMinute, beatmap.bpmEvents);
		// Unlike notes, a cue at the cursor has come
		const beat = tempo.beat(this.seconds) + beatTolerance;
		const brightness = this.poseElements(this.content, lights, tempo, beat);
		this.darkStage.object.visible = brightness === 0;
		this.workLight.poseFloor(brightness > 0);
		this.poseFloors(brightness);
		// Loads after everything else, which can be seen and edited meanwhile
		if (this.stage !== null) {
			this.poseStageModel(this.stage, lights, brightness);
		}
		this.shapedStage.poseAround(this.elements.player, beat, this.elementTool?.outlinedIds);
		airShare.value *= this.workLight.room.air;
	}

	private poseStageModel(stage: StageModel, lights: StageLights, brightness: number): void {
		stage.object.visible = brightness > 0;
		if (brightness > 0) {
			stage.moveBars?.(this.musicBars.at(this.seconds));
			this.shapedStage.pose(stage, new DimmedLights(lights, brightness), this.elements.player);
			this.air.add(stage.airLight);
		}
	}

	/** Returns how bright the stage is next to them. */
	private poseElements(
		{ colors, environmentName }: PreviewContent,
		lights: StageLights,
		tempo: TempoMap,
		beat: number
	): number {
		let viewerSeconds: number | undefined;
		if (this.playing) {
			viewerSeconds = performance.now() / 1000;
			// A staged picture follows from the song's moment alone
			if (this.staging !== undefined) {
				viewerSeconds = this.seconds;
			}
		}
		const moment = {
			beat,
			beatsPerMinute: tempo.beatsPerMinuteAt(beat),
			isCalm: this.calm,
			turns: lights,
			lights: new MomentLights(lights, colors, stageInfo(environmentName))
		};
		const { player } = this.elements;
		player.placedIds = placedIds(this.elementTool);
		const brightness = this.elements.pose(moment, viewerSeconds);
		this.gizmo?.follow(player);
		return brightness;
	}

	private applyColors({ colors }: PreviewContent): void {
		const saberColors = { left: colors.saberLeft, right: colors.saberRight };
		for (const hand of hands) {
			this.models.setColor(hand, saberColors[hand]);
			this.cutEffects.setColor(hand, saberColors[hand]);
		}
		this.sabers.setColors(saberColors);
		this.extras.setColors(colors.saberLeft, colors.saberRight, colors.obstacle);
	}

	private prepareNotes({ beatmap, beatsPerMinute }: PreviewContent): void {
		const tempo = tempoOf(beatsPerMinute, beatmap.bpmEvents);
		const notes = timedNotes(beatmap.notes, tempo);
		const arcs = timedArcs(beatmap.arcs, tempo);
		if (notes === this.notesSource && arcs === this.arcsSource) {
			return;
		}
		this.notesSource = notes;
		this.arcsSource = arcs;
		const swings: PerHand<Swing[]> = { left: [], right: [] };
		this.cuts = { left: [], right: [] };
		for (const hand of hands) {
			const ofHand = (timed: { hand: Hand }) => timed.hand === hand;
			this.handNotes[hand] = notes.filter(ofHand);
			swings[hand] = swingsOf(this.handNotes[hand], arcs.filter(ofHand));
			this.cuts[hand] = cutsOf(this.handNotes[hand], swings[hand]);
		}
		this.sabers.setSwings(swings);
		this.replay = undefined;
		if (this.recording !== undefined) {
			this.replay = new Replay(this.recording, notes, (beat) => this.turns.objectAt(beat));
			this.cuts = this.replay.cuts;
			this.sabers.setMovements(this.replay.movements);
			this.showGhost(this.recording, notes);
		}
		const current = new Set(notes);
		for (const timed of this.shownNotes.keys()) {
			if (!current.has(timed)) {
				this.hideNote(timed);
			}
		}
	}

	/** With the cuts of the recording, so that both stand at the same height. */
	private showGhost(recording: Recording, notes: TimedNote[]): void {
		if (this.ghostFrames === undefined) {
			return;
		}
		const ghost = new Replay({ ...recording, frames: this.ghostFrames }, notes);
		this.ghostSabers.choose(undefined, () => this.renderIfStill());
		this.ghostSabers.setColors({ left: ghostColor, right: ghostColor });
		this.ghostSabers.setMovements(ghost.movements);
	}

	private poseGhost(seconds: number): void {
		const isShown = this.replay !== undefined && this.ghostFrames !== undefined && !this.editing;
		this.ghostSabers.objects.forEach((object) => (object.visible = isShown));
		if (isShown) {
			this.ghostSabers.pose(seconds);
		}
	}

	/** What notes turn to. They stand straight in the grid while it is edited. */
	private eyesAt(seconds: number): EyesOfLane {
		if (this.editing) {
			return () => undefined;
		}
		if (this.replay === undefined) {
			return () => playerEyes;
		}
		const { x, y, z } = this.replay.headAt(seconds).position;
		const eyes = new THREE.Vector3(x, y, z);
		return (degrees) => eyes.clone().applyAxisAngle(upwards, -turnInScene(degrees));
	}

	private poseNotes(seconds: number, jump: Jump, eyesOf: EyesOfLane): void {
		const until = seconds + jump.halfSeconds + moveInSeconds;
		const visible = new Set(this.notesBetween(seconds, until));
		for (const timed of this.shownNotes.keys()) {
			if (!visible.has(timed)) {
				this.hideNote(timed);
			}
		}
		visible.forEach((timed) => this.poseNote(timed, timed.seconds - seconds, jump, eyesOf));
	}

	/** Notes that are neither cut nor past at `seconds`. */
	private notesBetween(seconds: number, until: number): TimedNote[] {
		const notes = this.notesSource || [];
		const { replay } = this;
		if (replay === undefined) {
			return within(notes, seconds, until);
		}
		const candidates = within(notes, seconds - passingSeconds, until);
		return candidates.filter((timed) => replay.goneAt(timed) > seconds);
	}

	private hideNote(timed: TimedNote): void {
		const object = this.shownNotes.get(timed);
		if (object !== undefined) {
			object.removeFromParent();
			this.shownNotes.delete(timed);
		}
	}

	private poseNote(
		timed: TimedNote,
		secondsUntilHit: number,
		jump: Jump,
		eyesOf: EyesOfLane
	): void {
		let object = this.shownNotes.get(timed);
		if (object === undefined) {
			object = this.models.note(timed.hand, timed.note.direction, ownCssColor(timed.note));
			this.shownNotes.set(timed, object);
		}
		this.outlines.mark(object, this.chosen.has(timed.note));
		const degrees = this.turns.objectAt(timed.note.beat);
		const eyes = eyesOf(degrees);
		this.noteLanes.put(object, degrees);
		const { x, y, direction, angleOffset } = timed.note;
		object.position.set(
			cellX(x),
			risenHeight(cellHeight(y), secondsUntilHit, jump),
			noteZ(secondsUntilHit, jump)
		);
		const turn = noteTurn(direction, angleOffset, secondsUntilHit, jump);
		const share = jumpShare(secondsUntilHit, jump);
		turnToEyes(object, turn, eyes, share);
		if (eyes !== undefined) {
			tumble(object, timed, share);
		}
	}
}
