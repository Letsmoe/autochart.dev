/** The sabers AutoChart brings along. `designs.ts` has their shapes. */
export const ownSabers = [
	{ id: 'classic', title: 'Classic', description: 'A clean beam on a dark metal grip.' },
	{ id: 'prism', title: 'Prism', description: 'A cut crystal held by four claws.' },
	{ id: 'twin', title: 'Twin', description: 'Two slim beams that meet at the tip.' },
	{ id: 'helix', title: 'Helix', description: 'Both colours wound around a bright core.' },
	{ id: 'katana', title: 'Katana', description: 'A dark blade with a burning edge.' },
	{ id: 'shards', title: 'Shards', description: 'Floating crystals on a thread of light.' },
	{ id: 'halo', title: 'Halo', description: 'Rings of light along a needle.' }
] as const;

export type OwnSaberId = (typeof ownSabers)[number]['id'];

export const usualSaber: OwnSaberId = 'classic';

export function isOwnSaber(id: string): id is OwnSaberId {
	return ownSabers.some((saber) => saber.id === id);
}
