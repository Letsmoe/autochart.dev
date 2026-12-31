/** The workshop: everything players make besides levels, as its page receives it. */
import type { PatternContent, SharedPattern } from './patterns';
import type { StageSummary } from './stages';

export const workshopKinds = ['saber', 'stage', 'pattern', 'shape'] as const;
export type WorkshopKind = (typeof workshopKinds)[number];

export const workshopNames: Record<WorkshopKind, { one: string; many: string }> = {
	saber: { one: 'Saber', many: 'Sabers' },
	stage: { one: 'Stage', many: 'Stages' },
	pattern: { one: 'Pattern', many: 'Patterns' },
	shape: { one: 'Shape', many: 'Shapes' }
};

interface Item {
	id: string;
	title: string;
	/** Who made it, or for the visitor's own who can see it. */
	note: string;
	description: string;
	/** Missing for what AutoChart brings along. */
	ownerId: string | undefined;
}

export type WorkshopItem = Item &
	(
		| { kind: 'saber'; source: 'own' | 'published' }
		| { kind: 'stage'; environmentName: string; pictureAddress: string }
		| { kind: 'pattern'; content: PatternContent; tags: string[] }
		| { kind: 'shape' }
	);

/** What somebody takes along from the workshop into the editor. */
export type ItemToUse =
	{ kind: 'stage'; stage: StageSummary } | { kind: 'pattern'; pattern: SharedPattern };

export type WorkshopMaker = '' | 'players' | 'autochart' | 'mine';

export interface WorkshopFilters {
	text: string;
	/** Empty for all kinds together. */
	kind: WorkshopKind | '';
	maker: WorkshopMaker;
	/** The stage of the game that a stage is built on. */
	stage: string;
	sort: 'new' | 'downloads';
	/** From 1. */
	page: number;
}

/** Only models are downloaded; stages and patterns are used right on the site. */
export function countsDownloads(kind: WorkshopKind | ''): boolean {
	return kind === 'saber' || kind === 'shape';
}
