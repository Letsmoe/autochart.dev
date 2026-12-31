/** The room behind the site's pages: sound bars over a dark mirror, and the logo with its cut drawn across the sky. */
import * as THREE from 'three';
import { disposeObject, softSpotTexture } from '#lib/preview/models/look.ts';
import { SoundBars } from './soundBars';
import { Sparks } from './sparks';

const night = 0x040814;
const pink = 0xff2d8e;
const cyan = 0x1fd0ff;

const eyeHeight = 1.7;
const fieldOfView = 60;
const logoAspect = 647.2 / 212;
const signWidth = 7.4;
const signDistance = 10;
/** Where the sign hangs on the screen: 0 is the middle, 1 the upper edge. */
const signScreenHeight = 0.58;
/** The cut through the logo's block: its slope in radians, and its middle on the sign. */
const cutSlope = 0.66;
const cutX = -signWidth * 0.327;
const sparkDistance = 6;
/** Upward tilt of the view, in radians. */
const viewPitch = 0.13;
/** Frames that take longer than this on average are too slow. */
const slowFrameSeconds = 0.04;
const framesPerCheck = 15;
/** Each picture also makes the browser blur the panels in front anew, so there are few while only the bars move. */
const picturesPerSecond = { still: 30, turning: 60 };
/** Screens do not keep their rhythm exactly. */
const rhythmToleranceSeconds = 0.002;
/** Below this, the view counts as arrived. */
const smallestTurn = 0.004;
/** Longer pauses come from a tab in the background. */
const pauseSeconds = 1;
/** How far the view turns towards the pointer, in radians. */
const pointerTurn = { x: 0.055, y: 0.03 };
/** Share of the remaining way the view covers in a second. */
const followRate = 3.2;

export interface View {
	/** Turn to the side in radians, for a page's own corner of the room. */
	turn: number;
	/** Whether the sign with the logo is lit. */
	sign: boolean;
}

function glowing(color: number, opacity: number, map: THREE.Texture | null = null) {
	return new THREE.MeshBasicMaterial({
		color,
		map,
		opacity,
		transparent: true,
		blending: THREE.AdditiveBlending,
		depthWrite: false
	});
}

function glowSpot(color: number, opacity: number, width: number, height: number): THREE.Mesh {
	const shape = new THREE.PlaneGeometry(width, height);
	return new THREE.Mesh(shape, glowing(color, opacity, softSpotTexture()));
}

/** Continues the logo's cut across the sky, pink below and cyan above. */
function slash(): THREE.Group {
	const group = new THREE.Group();
	const halves: [number, number][] = [
		[pink, -1],
		[cyan, 1]
	];
	for (const [color, end] of halves) {
		const line = glowSpot(color, 0.9, 26, 0.09);
		const halo = glowSpot(color, 0.28, 24, 1.6);
		line.position.x = end * 8;
		halo.position.x = end * 8;
		group.add(line, halo);
	}
	group.position.set(cutX, 0, -0.3);
	group.rotation.z = cutSlope;
	return group;
}

/** The logo, and a blurred copy as its light. */
function sign(logo: HTMLImageElement): THREE.Group {
	const group = new THREE.Group();
	const paints: [number, number, number][] = [
		[0, 1, 0],
		[18, 0.55, -0.05]
	];
	for (const [blur, opacity, z] of paints) {
		const canvas = document.createElement('canvas');
		[canvas.width, canvas.height] = [1536, 768];
		const context = canvas.getContext('2d') as CanvasRenderingContext2D;
		context.filter = `blur(${blur}px)`;
		const drawnHeight = 1280 / logoAspect;
		context.drawImage(logo, 128, (768 - drawnHeight) / 2, 1280, drawnHeight);
		const texture = new THREE.CanvasTexture(canvas);
		texture.colorSpace = THREE.SRGBColorSpace;
		texture.anisotropy = 8;
		const width = signWidth * (1536 / 1280);
		const plane = new THREE.Mesh(
			new THREE.PlaneGeometry(width, width / 2),
			glowing(0xffffff, opacity, texture)
		);
		// Added to its own light, the logo would lose its colours
		if (blur === 0) plane.material.blending = THREE.NormalBlending;
		plane.position.z = z;
		group.add(plane);
	}
	group.add(slash());
	group.position.z = -signDistance;
	return group;
}

export class MenuScene {
	private renderer: THREE.WebGLRenderer;
	private scene = new THREE.Scene();
	private camera = new THREE.PerspectiveCamera(fieldOfView, 1, 0.1, 80);
	private bars = new SoundBars(pink, cyan, night);
	private sparks = new Sparks([pink, cyan, 0xffffff].map((color) => new THREE.Color(color)));
	private sign: THREE.Group | null = null;
	private view: View = { turn: 0, sign: true };
	private pointer = { x: 0, y: 0 };
	private look = { x: 0, y: 0, turn: 0, light: 0 };
	private scrolled = 0;
	private lastTime = 0;
	private undrawnSeconds = 0;
	private barSeconds = 0;
	private resting = false;
	private frame = 0;
	private pace = { frames: 0, seconds: 0 };
	private simplified = false;

	constructor(
		private canvas: HTMLCanvasElement,
		/** Set for visitors who prefer little motion: the room then stays still. */
		private calm: boolean,
		/** Told how far the view is turned towards the pointer, from -1 to 1. */
		private onLook: (x: number, y: number) => void
	) {
		this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
		this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
		this.camera.position.set(0, eyeHeight, 0);
		this.camera.rotation.order = 'YXZ';
		this.furnish();
		this.frame = requestAnimationFrame(this.animate);
	}

	setLogo(logo: HTMLImageElement): void {
		this.sign = sign(logo);
		this.scene.add(this.sign);
		this.drawIfStill();
	}

	setView(view: View): void {
		this.view = view;
		this.drawIfStill();
	}

	/** A resting room stands still and costs nothing. */
	setResting(resting: boolean): void {
		if (resting === this.resting) return;
		this.resting = resting;
		cancelAnimationFrame(this.frame);
		if (resting) {
			this.drawIfStill();
			return;
		}
		this.lastTime = performance.now();
		this.frame = requestAnimationFrame(this.animate);
	}

	/** Where the pointer is, from -1 to 1 on both axes. */
	setPointer(x: number, y: number): void {
		if (!this.calm) this.pointer = { x, y };
	}

	/** How far the page is scrolled, in screen heights: the sign moves up with it. */
	setScroll(scrolled: number): void {
		this.scrolled = scrolled;
		this.drawIfStill();
	}

	/** Throws sparks from a place in the window, given like the pointer's. */
	spark(x: number, y: number): void {
		if (this.calm) return;
		const eye = this.camera.position;
		const direction = new THREE.Vector3(x, -y, 0.5).unproject(this.camera).sub(eye).normalize();
		const place = direction.multiplyScalar(sparkDistance).add(eye);
		const along = new THREE.Vector3(Math.cos(cutSlope), Math.sin(cutSlope), 0);
		this.sparks.burst(place, along.applyQuaternion(this.camera.quaternion));
	}

	resize(): void {
		const { clientWidth: width, clientHeight: height } = this.canvas;
		if (width === 0 || height === 0) return;
		this.renderer.setSize(width, height, false);
		this.camera.aspect = width / height;
		// Narrow screens see more of the height, so that the sign still fits.
		this.camera.fov = Math.min(95, fieldOfView * Math.max(1, 1.25 / this.camera.aspect));
		this.camera.updateProjectionMatrix();
		// The new size has emptied the canvas
		this.draw(0);
		this.drawIfStill();
	}

	dispose(): void {
		cancelAnimationFrame(this.frame);
		disposeObject(this.scene);
		this.renderer.dispose();
		this.renderer.forceContextLoss();
	}

	private furnish(): void {
		this.scene.background = new THREE.Color(night);
		const left = glowSpot(pink, 0.3, 50, 9);
		left.position.set(-15, 0, -34);
		const right = glowSpot(cyan, 0.3, 50, 9);
		right.position.set(15, 0, -34);
		this.scene.add(left, right, this.bars.object, this.sparks.object);
	}

	private hangSign(hanging: THREE.Group): void {
		const halfView = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
		const angle = viewPitch + Math.atan((signScreenHeight + this.scrolled * 2) * halfView);
		hanging.visible = this.look.light > 0.02 && this.scrolled < 0.5;
		hanging.position.y = eyeHeight + signDistance * Math.tan(angle);
		hanging.scale.setScalar(0.85 + 0.15 * this.look.light);
	}

	private drawIfStill(): void {
		if (this.calm || this.resting) this.draw(1);
	}

	private isTurning(): boolean {
		const { look, pointer, view } = this;
		const ways = [
			pointer.x - look.x,
			pointer.y - look.y,
			view.turn - look.turn,
			Number(view.sign) - look.light
		];
		return ways.some((way) => Math.abs(way) > smallestTurn);
	}

	private secondsPerPicture(): number {
		if (this.isTurning() || this.sparks.isFlying()) return 1 / picturesPerSecond.turning;
		return 1 / picturesPerSecond.still;
	}

	private watchPace(seconds: number): void {
		if (seconds > pauseSeconds) return;
		this.pace.frames += 1;
		this.pace.seconds += seconds;
		if (this.pace.frames < framesPerCheck) return;
		const isSlow = this.pace.seconds / this.pace.frames > slowFrameSeconds;
		this.pace = { frames: 0, seconds: 0 };
		if (isSlow) this.saveEffort();
	}

	/** First goes without fine detail, then stands still. */
	private saveEffort(): void {
		if (this.simplified) {
			this.calm = true;
			this.sparks.object.visible = false;
			return;
		}
		this.simplified = true;
		this.renderer.setPixelRatio(0.75);
		this.resize();
	}

	private animate = (time: number): void => {
		const elapsed = Math.max(0, time - this.lastTime) / 1000;
		this.lastTime = time;
		if (!this.calm) this.watchPace(elapsed);
		if (this.calm) {
			this.draw(1);
			return;
		}
		this.frame = requestAnimationFrame(this.animate);
		this.undrawnSeconds += elapsed;
		if (this.undrawnSeconds < this.secondsPerPicture() - rhythmToleranceSeconds) return;
		this.move(Math.min(0.1, this.undrawnSeconds));
		this.undrawnSeconds = 0;
	};

	private move(seconds: number): void {
		this.barSeconds += seconds;
		this.bars.pose(this.barSeconds);
		this.sparks.move(seconds);
		this.draw(1 - Math.exp(-followRate * seconds));
	}

	private draw(share: number): void {
		const { look, pointer, view } = this;
		look.x += (pointer.x - look.x) * share;
		look.y += (pointer.y - look.y) * share;
		look.turn += (view.turn - look.turn) * share;
		look.light += (Number(view.sign) - look.light) * share;
		this.camera.rotation.y = look.turn - look.x * pointerTurn.x;
		this.camera.rotation.x = viewPitch - look.y * pointerTurn.y;
		if (this.sign !== null) this.hangSign(this.sign);
		this.onLook(look.x, look.y);
		this.renderer.render(this.scene, this.camera);
	}
}
