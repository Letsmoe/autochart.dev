/** Bytes as text, in the browser and on the server. */

const sliceBytes = 0x8000;

export function textOf(bytes: Uint8Array): string {
	let binary = '';
	for (let start = 0; start < bytes.length; start += sliceBytes) {
		binary += String.fromCharCode(...bytes.subarray(start, start + sliceBytes));
	}
	return btoa(binary);
}

export function bytesOf(text: string): Uint8Array {
	return Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
}
