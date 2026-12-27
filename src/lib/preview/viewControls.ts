/**
 * Moves the free camera like in programs for 3D design: it turns around a point of the scene, which stays where it is
 * in the picture, slides along with the pointer and zooms towards it. Every movement runs out softly.
 */
import * as THREE from 'three';
import { frontLayer } from './models/look';

/** In CSS pixels from the upper left corner of the canvas. */
export interface CanvasPoint {
	x: number;
	y: number;
}

interface Surroundings {
	camera: THREE.PerspectiveCamera;
	canvas: HTMLCanvasElement;
	/** The point of the scene to turn around or to zoom to for a pointer. */
	pivotAt: (point: CanvasPoint, purpose: 'turn' | 'zoom') => THREE.Vector3;
	/** Told after every movement. */
	onchange: () => void;
	/** Without movements that run out. */
	calm: boolean;
}

const mouseButtons = { left: 0, middle: 1, right: 2 };
/** For a drag from the top of the view to its bottom. */
const radiansPerHeight = Math.PI * 1.2;
const steepest = THREE.MathUtils.degToRad(89);
const zoomPerPixel = 0.0016;
/** How quickly a movement runs out; higher is quicker. */
const quickness = 16;
/** Metres: closer than that, zooming goes on at the same pace and through the point. */
const closest = 0.8;
const farthestFromStage = 150;
/** Movements smaller than that are over. */
const settled = 1e-4;
const markerSize = 0.006;

export class ViewControls {
	readonly marker: THREE.Object3D;
	private isEnabled = false;
	private readonly position = new THREE.Vector3();
	private yaw = 0;
	private pitch = 0;
	private readonly pivot = new THREE.Vector3();
	private readonly pointers = new Map<number, CanvasPoint>();
	private isSliding = false;
	/** What is left of the movements: radians, pixels, metres and the logarithm of the distance. */
	private readonly turnLeft = new THREE.Vector2();
	private readonly slideLeft = new THREE.Vector2();
	private readonly travelLeft = new THREE.Vector3();
	private zoomLeft = 0;
	private zoomPoint: CanvasPoint | undefined;
	private frame = 0;
	private lastFrame = 0;

	constructor(private readonly surroundings: Surroundings) {
		const material = new THREE.MeshBasicMaterial({
			color: 0x1fd0ff,
			depthTest: false,
			fog: false,
			transparent: true
		});
		this.marker = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), material);
		this.marker.layers.set(frontLayer);
		this.marker.visible = false;
		const { canvas } = surroundings;
		canvas.addEventListener('pointerdown', this.press);
		canvas.addEventListener('pointermove', this.drag);
		canvas.addEventListener('pointerup', this.release);
		canvas.addEventListener('pointercancel', this.release);
		canvas.addEventListener('wheel', this.wheel, { passive: false });
		canvas.addEventListener('contextmenu', this.preventMenu);
	}

	get enabled(): boolean {
		return this.isEnabled;
	}

	/** Once enabled, the camera goes back to where these controls had it last. */
	set enabled(isEnabled: boolean) {
		if (isEnabled === this.isEnabled) {
			return;
		}
		this.isEnabled = isEnabled;
		this.stop();
		if (isEnabled) {
			this.apply();
		}
	}

	/** While something else is dragged. */
	pause(): void {
		this.isEnabled = false;
		this.stop();
	}

	resume(): void {
		this.isEnabled = true;
	}

	lookFrom(position: THREE.Vector3, target: THREE.Vector3): void {
		this.stop();
		this.position.copy(position);
		const direction = target.clone().sub(position).normalize();
		this.pitch = Math.asin(direction.y);
		this.yaw = Math.atan2(-direction.x, -direction.z);
		if (this.isEnabled) {
			this.apply();
		}
	}

	/** Moves over until something of this size fills a good part of the picture, seen from the same side as now. */
	showWhole(middle: THREE.Vector3, radius: number): void {
		const halfView = THREE.MathUtils.degToRad(this.surroundings.camera.fov / 2);
		const distance = Math.max(closest, (radius * 1.8) / Math.tan(halfView));
		const place = this.axis(0, 0, 1).multiplyScalar(distance).add(middle);
		this.stop();
		this.travelLeft.copy(place).sub(this.position);
		this.move();
	}

	dispose(): void {
		const { canvas } = this.surroundings;
		this.stop();
		canvas.removeEventListener('pointerdown', this.press);
		canvas.removeEventListener('pointermove', this.drag);
		canvas.removeEventListener('pointerup', this.release);
		canvas.removeEventListener('pointercancel', this.release);
		canvas.removeEventListener('wheel', this.wheel);
		canvas.removeEventListener('contextmenu', this.preventMenu);
	}

	private get rotation(): THREE.Quaternion {
		return new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
	}

	/** A direction as the camera sees it, in the scene. */
	private axis(x: number, y: number, z: number): THREE.Vector3 {
		return new THREE.Vector3(x, y, z).applyQuaternion(this.rotation);
	}

	private stop(): void {
		cancelAnimationFrame(this.frame);
		this.frame = 0;
		this.turnLeft.set(0, 0);
		this.slideLeft.set(0, 0);
		this.travelLeft.set(0, 0, 0);
		this.zoomLeft = 0;
		this.marker.visible = false;
	}

	private apply(): void {
		const { camera } = this.surroundings;
		camera.position.copy(this.position);
		camera.quaternion.copy(this.rotation);
		camera.updateMatrixWorld();
	}

	private move(): void {
		if (this.frame !== 0) {
			return;
		}
		this.lastFrame = performance.now();
		this.frame = requestAnimationFrame(this.step);
	}

	private step = (now: number): void => {
		const seconds = Math.max(0.001, Math.min(0.05, (now - this.lastFrame) / 1000));
		this.lastFrame = now;
		this.frame = 0;
		let share = 1 - Math.exp(-seconds * quickness);
		if (this.surroundings.calm) {
			share = 1;
		}
		this.turn(share);
		this.slide(share);
		this.zoom(share);
		this.position.addScaledVector(this.travelLeft, share);
		this.travelLeft.multiplyScalar(1 - share);
		this.position.clampLength(0, farthestFromStage);
		this.apply();
		this.marker.scale.setScalar(this.position.distanceTo(this.pivot) * markerSize);
		if (this.isMoving) {
			this.move();
		} else if (this.pointers.size === 0) {
			this.marker.visible = false;
		}
		this.surroundings.onchange();
	};

	private get isMoving(): boolean {
		const left =
			this.turnLeft.length() +
			this.slideLeft.length() / 100 +
			this.travelLeft.length() +
			Math.abs(this.zoomLeft);
		return left > settled;
	}

	/** Turns the camera and its way from the pivot alike, so that the pivot stays in place. */
	private turn(share: number): void {
		const before = this.rotation.invert();
		this.yaw += this.turnLeft.x * share;
		const pitch = this.pitch + this.turnLeft.y * share;
		this.pitch = Math.max(-steepest, Math.min(steepest, pitch));
		this.turnLeft.multiplyScalar(1 - share);
		const turned = this.rotation.multiply(before);
		this.position.sub(this.pivot).applyQuaternion(turned).add(this.pivot);
	}

	/** What was under the pointer stays under it. */
	private slide(share: number): void {
		const { camera, canvas } = this.surroundings;
		const away = this.pivot
			.clone()
			.sub(this.position)
			.dot(this.axis(0, 0, -1));
		const seenHeight =
			2 * Math.max(closest, away) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
		const metres = (seenHeight / Math.max(1, canvas.clientHeight)) * share;
		const by = this.axis(-this.slideLeft.x * metres, this.slideLeft.y * metres, 0);
		this.position.add(by);
		this.slideLeft.multiplyScalar(1 - share);
	}

	private zoom(share: number): void {
		const way = this.pivot.clone().sub(this.position);
		const distance = Math.max(closest, way.length());
		const nearer = distance * (1 - Math.exp(this.zoomLeft * share));
		this.position.add(way.normalize().multiplyScalar(nearer));
		this.zoomLeft *= 1 - share;
	}

	private pointOf(event: MouseEvent): CanvasPoint {
		const bounds = this.surroundings.canvas.getBoundingClientRect();
		return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
	}

	private press = (event: PointerEvent): void => {
		if (!this.isEnabled) {
			return;
		}
		if (event.button === mouseButtons.middle) {
			event.preventDefault();
		}
		const point = this.pointOf(event);
		this.surroundings.canvas.setPointerCapture(event.pointerId);
		this.pointers.set(event.pointerId, point);
		this.isSliding = event.button !== mouseButtons.left || event.shiftKey;
		this.pivot.copy(this.surroundings.pivotAt(point, 'turn'));
		this.marker.position.copy(this.pivot);
		this.zoomPoint = undefined;
	};

	private drag = (event: PointerEvent): void => {
		const last = this.pointers.get(event.pointerId);
		if (!this.isEnabled || last === undefined) {
			return;
		}
		const point = this.pointOf(event);
		const by = new THREE.Vector2(point.x - last.x, point.y - last.y);
		if (this.pointers.size === 2) {
			this.pinch(event.pointerId, last, point);
		} else if (this.isSliding) {
			this.slideLeft.add(by);
		} else {
			const { clientHeight } = this.surroundings.canvas;
			this.turnLeft.addScaledVector(by, -radiansPerHeight / Math.max(1, clientHeight));
			this.marker.visible = true;
		}
		this.pointers.set(event.pointerId, point);
		this.move();
	};

	/** Two fingers slide by the way of their middle and zoom by the distance between them. */
	private pinch(pointerId: number, last: CanvasPoint, point: CanvasPoint): void {
		const [other] = [...this.pointers].filter(([id]) => id !== pointerId).map(([, place]) => place);
		const distance = (place: CanvasPoint) =>
			Math.max(1, Math.hypot(place.x - other.x, place.y - other.y));
		this.slideLeft.add(new THREE.Vector2((point.x - last.x) / 2, (point.y - last.y) / 2));
		this.zoomLeft += Math.log(distance(last) / distance(point));
	}

	private release = (event: PointerEvent): void => {
		this.pointers.delete(event.pointerId);
		if (this.marker.visible && !this.isMoving) {
			this.marker.visible = false;
			this.surroundings.onchange();
		}
	};

	private wheel = (event: WheelEvent): void => {
		if (!this.isEnabled) {
			return;
		}
		event.preventDefault();
		const point = this.pointOf(event);
		const last = this.zoomPoint;
		if (last === undefined || Math.hypot(point.x - last.x, point.y - last.y) > 3) {
			this.zoomPoint = point;
			this.pivot.copy(this.surroundings.pivotAt(point, 'zoom'));
		}
		// Firefox may count in lines
		const pixels = event.deltaY * [1, 30, 300][event.deltaMode];
		this.zoomLeft += pixels * zoomPerPixel;
		this.move();
	};

	/** The right button slides the view. */
	private preventMenu = (event: MouseEvent): void => {
		if (this.isEnabled) {
			event.preventDefault();
		}
	};
}
