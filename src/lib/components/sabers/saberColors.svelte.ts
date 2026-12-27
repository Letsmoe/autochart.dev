/** The colours in which the pages show sabers. They stay as chosen until the site is loaded again. */
import type { SaberColors } from '#lib/preview/saberStudio.ts';

export const colorPairs: ({ name: string } & SaberColors)[] = [
	{ name: 'Neon', left: '#ff2d8e', right: '#1fd0ff' },
	{ name: 'Classic', left: '#e0202c', right: '#2a7dff' },
	{ name: 'Sunset', left: '#ff7a1a', right: '#a04bff' },
	{ name: 'Forest', left: '#ffd21f', right: '#26e07f' }
];

const [{ left, right }] = colorPairs;

/** Only changed in the browser, since the server's copy is the same for everyone. */
export const saberColors = $state<SaberColors>({ left, right });
