/** Playlists as the browser and the server know them. */
import type { LevelCard, ModerationState } from './catalogue';

export const playlistVisibilities = ['private', 'unlisted', 'public'] as const;
export type PlaylistVisibility = (typeof playlistVisibilities)[number];

export const visibilityLabels: Record<PlaylistVisibility, string> = {
	private: 'Only you',
	unlisted: 'Anyone with the link',
	public: 'Everyone'
};

export const playlistLimits = {
	titleLength: 60,
	descriptionLength: 300,
	levels: 100,
	perAccount: 50,
	onHeadset: 20,
	perPage: 24
};

/** A playlist as lists show it. Only levels that may be shown are counted and pictured. */
export interface PlaylistCard {
	id: string;
	title: string;
	description: string;
	ownerId: string;
	ownerName: string;
	visibility: PlaylistVisibility;
	moderation: ModerationState;
	levelCount: number;
	covers: { id: string; coverAddress: string }[];
}

/** A place in a playlist. Without a level it is not available, which only the owner is told. */
export interface PlaylistEntry {
	levelId: string;
	level?: LevelCard;
}

/** What the dialog for adding a level shows of each own playlist. */
export interface PlaylistChoice {
	id: string;
	title: string;
	levelCount: number;
	contains: boolean;
}

/** The list with one item moved by `offset` places; as it was if that leads out of it. */
export function movedBy<Item>(items: readonly Item[], index: number, offset: number): Item[] {
	const moved = [...items];
	const target = index + offset;
	if (index < 0 || index >= items.length || target < 0 || target >= items.length) return moved;
	const [item] = moved.splice(index, 1);
	moved.splice(target, 0, item);
	return moved;
}
