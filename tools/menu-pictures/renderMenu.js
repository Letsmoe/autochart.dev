/** Runs in the browser, see `render.mjs`. */
import logoUrl from '../../src/lib/assets/logo.svg?url';
import { MenuScene } from '../../src/lib/menu/menuScene.ts';

/** In pixels of the page, about the shape of a phone's window held either way. */
const shapes = [
	{ name: 'Portrait', width: 864, height: 1728 },
	{ name: 'Landscape', width: 1536, height: 864 }
];
const webpQuality = 0.86;

function pixelsOf(canvas) {
	const copy = document.createElement('canvas');
	[copy.width, copy.height] = [canvas.width, canvas.height];
	const context = copy.getContext('2d', { willReadFrequently: true });
	context.drawImage(canvas, 0, 0);
	return context.getImageData(0, 0, copy.width, copy.height);
}

function toDataUrl(pixels) {
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = [pixels.width, pixels.height];
	canvas.getContext('2d').putImageData(pixels, 0, 0);
	return canvas.toDataURL('image/webp', webpQuality);
}

/** The sign on a clear ground, in the colours that give the lit picture again when laid over the dark one. */
function lightBetween(dark, lit) {
	const light = new ImageData(dark.width, dark.height);
	for (let index = 0; index < dark.data.length; index += 4) {
		const channels = [index, index + 1, index + 2];
		const added = channels.map((at) => Math.max(0, lit.data[at] - dark.data[at]));
		// The least that no channel has to be brighter than white for
		const opacity = Math.max(
			...added.map((value, channel) => value / (255 - dark.data[index + channel]))
		);
		if (opacity === 0) continue;
		channels.forEach((at, channel) => {
			light.data[at] = added[channel] / opacity + dark.data[at];
		});
		light.data[index + 3] = opacity * 255;
	}
	return light;
}

function renderShape(logo, { name, width, height }) {
	const canvas = document.body.appendChild(document.createElement('canvas'));
	canvas.style.cssText = `display: block; width: ${width}px; height: ${height}px`;
	const scene = new MenuScene(canvas, true, () => {});
	scene.resize();
	scene.setLogo(logo);
	// The 3D canvas can only be read in the same task that drew it
	scene.setView({ turn: 0, sign: false });
	const dark = pixelsOf(canvas);
	scene.setView({ turn: 0, sign: true });
	const lit = pixelsOf(canvas);
	scene.dispose();
	canvas.remove();
	return [
		{ name: `room${name}`, dataUrl: toDataUrl(dark) },
		{ name: `sign${name}`, dataUrl: toDataUrl(lightBetween(dark, lit)) }
	];
}

export async function renderMenu() {
	const logo = new Image();
	logo.src = logoUrl;
	await logo.decode();
	return shapes.flatMap((shape) => renderShape(logo, shape));
}
