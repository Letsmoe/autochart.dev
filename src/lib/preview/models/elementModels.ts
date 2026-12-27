/**
 * The light elements of a difficulty. The number of draw calls depends on how many different shapes and looks a show
 * uses, not on how many elements it has.
 */
import * as THREE from 'three';
import { FlashLimit } from '#lib/elements/flashLimit.ts';
import {
	emptyShow,
	isBuiltIn,
	isPiece,
	type ElementShow,
	type LightElement
} from '#lib/elements/model.ts';
import { lightSize, shapeOf } from '#lib/elements/shapes.ts';
import { ShowPlayer, type ShowMoment } from '#lib/elements/showPlayer.ts';
import { uploadedShape } from '#lib/elements/uploadedShapes.ts';
import { loadUploadedShape } from '#lib/sabers/library.ts';
import { ElementCopies, type DrawnPart } from './elementCopies';
import {
	pieceMaterials,
	shapeMaterials,
	type DrawnMaterial,
	type Facing
} from './elementMaterials';
import { UploadedLook } from './uploadedLook';

/** Of all copies of one uploaded shape together. */
const mostTriangles = 2_000_000;

function batchKey({ kind, look = 'light', shape = '' }: LightElement): string {
	if (isPiece(kind)) {
		return `${kind} ${look}`;
	}
	return `${kind} ${shape}`;
}

function facingOf({ kind }: LightElement): Facing {
	if (kind === 'dot' || kind === 'line') {
		return kind;
	}
	return 'none';
}

function sizeOf({ part }: ShowPlayer['copies'][number]): number {
	const { kind } = part.element;
	if (isBuiltIn(kind)) {
		return lightSize(kind);
	}
	return uploadedShape(part.element)?.lightSize || 0;
}

export class ElementModels {
	readonly object = new THREE.Group();
	/** What the show is doing at the shown moment. */
	player = new ShowPlayer(emptyShow);
	private limit = new FlashLimit(this.player, []);
	/** By what is drawn together. */
	private readonly batches = new Map<string, ElementCopies>();
	/** For each copy of the player, what draws it. */
	private batchOf: (ElementCopies | undefined)[] = [];
	private readonly ofShapes = shapeMaterials();
	private readonly ofPieces = new Map<string, DrawnMaterial[]>();
	/** Of the batches with uploaded shapes. */
	private readonly uploads = new Map<string, UploadedLook>();
	/** The ids of uploaded shapes that have been asked for, whether they came or not. */
	private readonly asked = new Set<string>();
	private isDisposed = false;

	/** `onload` is told whenever something can be seen that was still missing. */
	constructor(private readonly onload: () => void = () => {}) {}

	setShow(show: ElementShow): void {
		if (show === this.player.show) {
			return;
		}
		this.player = new ShowPlayer(show);
		this.takeShapes();
		show.elements.forEach((element) => this.askFor(element));
	}

	/**
	 * Returns how bright the stage may be. `seconds` are those of the viewer's clock while the song plays; a still
	 * picture has none and shows exactly what the moment asks for.
	 */
	pose(moment: ShowMoment, seconds: number | undefined): number {
		const { player, limit } = this;
		player.at(moment);
		limit.apply(player.stage.brightness(moment.beat), seconds);
		this.batches.forEach((copies) => copies.start());
		for (let number = 0; number < this.batchOf.length; number++) {
			if (player.brightness[number] > 0) {
				this.batchOf[number]?.add(player, number, limit.shares[number]);
			}
		}
		this.batches.forEach((copies) => copies.finish());
		return limit.stageBrightness;
	}

	dispose(): void {
		this.isDisposed = true;
		this.batches.forEach((copies) => copies.dispose());
		this.uploads.forEach((look) => look.dispose());
		const drawn = [...Object.values(this.ofShapes), ...[...this.ofPieces.values()].flat()];
		drawn.forEach(({ material }) => material.dispose());
	}

	private takeShapes(): void {
		this.limit = new FlashLimit(this.player, this.player.copies.map(sizeOf));
		this.updateBatches();
	}

	/** An element without its shape is simply not there until the shape is. */
	private askFor(element: LightElement): void {
		const { kind, shape: id = '' } = element;
		if (kind !== 'uploaded' || uploadedShape(element) !== undefined || this.asked.has(id)) {
			return;
		}
		this.asked.add(id);
		loadUploadedShape(id).then(
			() => this.showLoaded(),
			(failure: unknown) => console.warn('An uploaded shape is missing', failure)
		);
	}

	private showLoaded(): void {
		if (this.isDisposed) {
			return;
		}
		this.takeShapes();
		this.onload();
	}

	private remove(key: string, copies: ElementCopies): void {
		this.object.remove(copies.object);
		copies.dispose();
		this.batches.delete(key);
		this.uploads.get(key)?.dispose();
		this.uploads.delete(key);
	}

	/** An edit changes few of the batches, so all others stay. */
	private updateBatches(): void {
		const wanted = new Map<string, { element: LightElement; count: number }>();
		for (const { part } of this.player.copies) {
			const key = batchKey(part.element);
			const known = wanted.get(key) || { element: part.element, count: 0 };
			known.count++;
			wanted.set(key, known);
		}
		for (const [key, copies] of this.batches) {
			const count = wanted.get(key)?.count || Infinity;
			if (this.roomFor(key, count) > copies.capacity) {
				this.remove(key, copies);
			}
		}
		wanted.forEach(({ element, count }, key) => this.makeRoom(key, element, count));
		this.batchOf = this.player.copies.map(({ part }) => this.batches.get(batchKey(part.element)));
	}

	/** How many copies a batch has to hold, of which there are none if `count` is endless. */
	private roomFor(key: string, count: number): number {
		const look = this.uploads.get(key);
		if (look === undefined || count === Infinity) {
			return count;
		}
		return Math.min(count, Math.max(1, Math.floor(mostTriangles / look.triangles)));
	}

	private makeRoom(key: string, element: LightElement, count: number): void {
		if (this.batches.has(key)) {
			return;
		}
		const parts = this.partsOf(key, element);
		if (parts.length === 0) {
			return;
		}
		const room = this.roomFor(key, 2 ** Math.ceil(Math.log2(count)));
		const copies = new ElementCopies(parts, room);
		this.batches.set(key, copies);
		this.object.add(copies.object);
	}

	private partsOf(key: string, element: LightElement): DrawnPart[] {
		const { kind } = element;
		if (!isBuiltIn(kind)) {
			return this.uploadedParts(key, element);
		}
		const shape = shapeOf(kind);
		if (isPiece(kind)) {
			return this.materialsOf(element).map((drawn) => ({ ...drawn, part: shape.glow }));
		}
		const { glow, core, body } = this.ofShapes;
		return [
			{ ...body, part: shape.body },
			{ ...glow, part: shape.glow },
			{ ...core, part: shape.core }
		];
	}

	private uploadedParts(key: string, element: LightElement): DrawnPart[] {
		const shape = uploadedShape(element);
		if (shape === undefined) {
			return [];
		}
		const look = new UploadedLook(shape, this.onload);
		this.uploads.set(key, look);
		return look.parts;
	}

	private materialsOf(element: LightElement): DrawnMaterial[] {
		const { look = 'light' } = element;
		const facing = facingOf(element);
		const key = `${look} ${facing}`;
		let materials = this.ofPieces.get(key);
		if (materials === undefined) {
			materials = pieceMaterials(look, facing);
			this.ofPieces.set(key, materials);
		}
		return materials;
	}
}
