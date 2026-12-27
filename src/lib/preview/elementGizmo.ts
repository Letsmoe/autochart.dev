/** Choosing light elements in the 3D view, and moving, turning and scaling them and groups of them with handles. */
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { unmoved } from '#lib/elements/matrices.ts';
import type { Triple } from '#lib/elements/model.ts';
import type { ShowPlayer } from '#lib/elements/showPlayer.ts';
import { matrixOf } from './affineMatrix';
import { DragPace, type DragKeys } from './dragPace';
import { ElementOutlines } from './elementOutlines';
import { pickedElement } from './elementPicking';
import { frontLayer } from './models/look';
import type { ViewControls } from './viewControls';

export type ElementHandles = 'translate' | 'rotate' | 'scale';

export interface ElementPlace {
	position: Triple;
	rotation: Triple;
	scale: Triple;
}

export interface ElementTool {
	/** The elements to outline. */
	outlinedIds: ReadonlySet<string>;
	/** Outlined too, while the pointer is on them in a list. */
	hoveredIds: ReadonlySet<string>;
	/** Metres that the handles go at once while Ctrl is held. */
	step: number;
	/** The element or group that has the handles. */
	mainId: string | undefined;
	/** Where that one is at the moment shown, before its groups move it. Without it there are no handles. */
	place: ElementPlace | undefined;
	/** The point it turns around, from its position. */
	pivot: Triple;
	handles: ElementHandles;
	/** Without an id if the visitor clicked beside all elements. */
	onselect: (id: string | undefined, adding: boolean) => void;
	/** Reports only what the handles change. `drag` is the same for all changes of one drag. */
	onchange: (id: string, place: Partial<ElementPlace>, drag: string) => void;
	/** Told when a handle is grabbed, and when it is let go. */
	ondragging: (isDragging: boolean) => void;
}

const clickTolerance = 4;
/** While Ctrl is held. */
const turnStep = THREE.MathUtils.degToRad(15);
const handleSize = 0.85;
const smallestScale = 0.01;

function rounded(value: number, digits: number): number {
	return Number(value.toFixed(digits));
}

export class ElementGizmo {
	private readonly handles: TransformControls;
	private readonly helper: THREE.Object3D;
	/** Moved as the groups around the main thing move it. */
	private readonly around = new THREE.Group();
	/** Stands in there where the main thing is. */
	private readonly proxy = new THREE.Object3D();
	private readonly outlines = new ElementOutlines();
	private readonly canvas: HTMLElement;
	private tool: ElementTool | undefined;
	private player: ShowPlayer | undefined;
	private pressedAt = { x: 0, y: 0 };
	private pressedHandle = false;
	private drags = 0;
	private pace: DragPace | undefined;
	private keys: DragKeys = { isFine: false, inSteps: false };

	constructor(
		private readonly scene: THREE.Scene,
		private readonly camera: THREE.PerspectiveCamera,
		canvas: HTMLElement,
		view: ViewControls,
		redraw: () => void
	) {
		this.canvas = canvas;
		// Before the handles do it, which already use the keys then
		canvas.addEventListener('pointermove', this.readKeys, { capture: true });
		this.around.matrixAutoUpdate = false;
		this.around.add(this.proxy);
		this.proxy.rotation.order = 'YXZ';
		this.handles = new TransformControls(camera, this.canvas);
		this.handles.setSize(handleSize);
		this.helper = this.handles.getHelper();
		this.helper.traverse((part) => part.layers.enable(frontLayer));
		this.scene.add(this.around, this.helper, this.outlines.object);
		let couldLookAround = view.enabled;
		this.handles.addEventListener('dragging-changed', ({ value }) => {
			this.tool?.ondragging(value === true);
			if (value === true) {
				this.startDrag();
				couldLookAround = view.enabled;
				view.pause();
				return;
			}
			this.pace = undefined;
			if (couldLookAround) {
				view.resume();
			}
		});
		this.handles.addEventListener('change', redraw);
		this.handles.addEventListener('objectChange', () => {
			this.pace?.follow(this.keys);
			this.reportPlace();
		});
		this.canvas.addEventListener('pointerdown', this.press, { capture: true });
		this.canvas.addEventListener('pointerup', this.release);
	}

	use(tool: ElementTool): void {
		this.tool = tool;
		this.handles.setMode(tool.handles);
		this.handles.setSpace('local');
		if (tool.handles === 'translate') {
			this.handles.setSpace('world');
		}
		const { place, pivot } = tool;
		if (place === undefined) {
			this.handles.detach();
			return;
		}
		if (!this.handles.dragging) {
			this.proxy.position.set(...place.position).add(new THREE.Vector3(...pivot));
			const [x, y, z] = place.rotation.map(THREE.MathUtils.degToRad);
			this.proxy.rotation.set(x, y, z);
			this.proxy.scale.set(...place.scale);
		}
		this.handles.attach(this.proxy);
	}

	/** Keeps the outlines around the chosen elements while those move. */
	follow(player: ShowPlayer): void {
		this.player = player;
		if (this.tool === undefined) {
			return;
		}
		const { outlinedIds, hoveredIds, mainId } = this.tool;
		this.outlines.show(player, new Set([...outlinedIds, ...hoveredIds]));
		let around = unmoved;
		if (mainId !== undefined) {
			around = player.placeAround(mainId) || unmoved;
		}
		matrixOf(around, 0, this.around.matrix);
		this.around.matrixWorldNeedsUpdate = true;
	}

	dispose(): void {
		this.canvas.removeEventListener('pointermove', this.readKeys, { capture: true });
		this.canvas.removeEventListener('pointerdown', this.press, { capture: true });
		this.canvas.removeEventListener('pointerup', this.release);
		this.scene.remove(this.around, this.helper, this.outlines.object);
		this.outlines.dispose();
		this.handles.detach();
		this.handles.dispose();
	}

	private changedPlace({ handles, pivot }: ElementTool): Partial<ElementPlace> {
		const { position, rotation, scale } = this.proxy;
		if (handles === 'translate') {
			const metres = position.toArray().map((value, axis) => rounded(value - pivot[axis], 2));
			return { position: metres as Triple };
		}
		if (handles === 'rotate') {
			const degrees = (angle: number) => rounded(THREE.MathUtils.radToDeg(angle), 1);
			return { rotation: [degrees(rotation.x), degrees(rotation.y), degrees(rotation.z)] };
		}
		const size = (value: number) => rounded(Math.max(smallestScale, Math.abs(value)), 2);
		return { scale: scale.toArray().map(size) as Triple };
	}

	private reportPlace(): void {
		const { tool } = this;
		if (tool?.mainId !== undefined) {
			tool.onchange(tool.mainId, this.changedPlace(tool), `drag-${this.drags}`);
		}
	}

	private startDrag(): void {
		this.drags++;
		if (this.tool !== undefined) {
			this.pace = new DragPace(this.proxy, this.tool.pivot, this.tool.step);
		}
	}

	private readKeys = (event: PointerEvent): void => {
		const inSteps = event.ctrlKey || event.metaKey;
		this.keys = { isFine: event.shiftKey, inSteps };
		this.handles.rotationSnap = null;
		if (inSteps) {
			this.handles.rotationSnap = turnStep;
		}
	};

	private press = (event: PointerEvent): void => {
		this.pressedAt = { x: event.clientX, y: event.clientY };
		this.pressedHandle = this.handles.axis !== null;
	};

	private release = (event: PointerEvent): void => {
		const distance = Math.hypot(event.clientX - this.pressedAt.x, event.clientY - this.pressedAt.y);
		if (event.button !== 0 || this.pressedHandle || distance > clickTolerance) {
			return;
		}
		const { tool, player } = this;
		if (tool === undefined || player === undefined) {
			return;
		}
		const bounds = this.canvas.getBoundingClientRect();
		const point = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
		const picked = pickedElement(player, tool.outlinedIds, this.camera, bounds, point);
		tool.onselect(picked?.id, event.shiftKey);
	};
}
