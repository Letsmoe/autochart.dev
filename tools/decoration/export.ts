/**
 * Writes the shapes of the light elements and the site's own sabers for the mod. What both have to agree on is
 * tested with `tests/cases/elements.json`, which `cases.ts` writes.
 * Usage: bun tools/decoration/export.ts <decoration folder of the mod>
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pieceKinds, shapeKinds } from '../../src/lib/elements/model';
import type { ShapePart } from '../../src/lib/elements/shapeBuilder';
import { shapeOf } from '../../src/lib/elements/shapes';
import { ownSaberMesh } from '../../src/lib/sabers/designs';
import { writeSaber } from '../../src/lib/sabers/format';
import { ownSabers } from '../../src/lib/sabers/ownSabers';

const shapesMagic = 0x48534341; // "ACSH"
const shapesVersion = 1;
const cornerBytes = 20;
/** The order of the shapes in the file. */
const builtInKinds = [...pieceKinds, ...shapeKinds];

function aligned(bytes: number): number {
	return Math.ceil(bytes / 4) * 4;
}

/** Position as three floats, normal and phase, then the paint, a byte for each number. */
function writeCorner(view: DataView, start: number, part: ShapePart, corner: number): void {
	for (let axis = 0; axis < 3; axis++) {
		view.setFloat32(start + axis * 4, part.positions[corner * 3 + axis], true);
		view.setInt8(start + 12 + axis, Math.round(part.normals[corner * 3 + axis] * 127));
		view.setUint8(start + 16 + axis, Math.round(part.paints[corner * 3 + axis] * 255));
	}
	view.setUint8(start + 15, Math.round(part.phases[corner] * 256) % 256);
}

function writePart(part: ShapePart): Uint8Array {
	const corners = part.phases.length;
	const firstIndex = 8 + corners * cornerBytes;
	const bytes = new Uint8Array(firstIndex + aligned(part.indices.length * 2));
	const view = new DataView(bytes.buffer);
	view.setUint32(0, corners, true);
	view.setUint32(4, part.indices.length, true);
	for (let corner = 0; corner < corners; corner++) {
		writeCorner(view, 8 + corner * cornerBytes, part, corner);
	}
	part.indices.forEach((value, index) => view.setUint16(firstIndex + index * 2, value, true));
	return bytes;
}

function writeShapes(): Uint8Array {
	const header = new Uint32Array([shapesMagic, shapesVersion, builtInKinds.length]);
	const parts = builtInKinds.flatMap((kind) => {
		const { glow, core, body } = shapeOf(kind);
		return [glow, core, body].map(writePart);
	});
	return new Uint8Array(Buffer.concat([new Uint8Array(header.buffer), ...parts]));
}

const [decorationFolder] = process.argv.slice(2);
if (decorationFolder === undefined) {
	throw new Error('Usage: bun tools/decoration/export.ts <decoration folder>');
}
const assets = join(decorationFolder, 'assets');
await mkdir(assets, { recursive: true });
await writeFile(join(assets, 'elements.shapes'), writeShapes());
for (const { id } of ownSabers) {
	await writeFile(join(assets, `${id}.saber`), writeSaber(ownSaberMesh(id)));
}
