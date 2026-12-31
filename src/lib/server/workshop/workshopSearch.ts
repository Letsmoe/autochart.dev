/**
 * Searching sabers, stages, patterns and shapes as one list. Each kind is searched by itself for as many as the
 * page could need of it, with little more than their ids. Only what ends up on the page is read as a whole.
 */
import { BoundQuery, surql, type RecordId } from 'surrealdb';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { blockedRecords } from '#lib/server/friends/friendRecords.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { textCondition } from '#lib/server/levels/search.ts';
import { readMakers } from '#lib/server/profiles/makers.ts';
import {
	listablePatterns,
	patternRecord,
	selectPatterns,
	toSharedPattern,
	type PatternRow
} from '#lib/server/patterns/patternRecords.ts';
import {
	listable,
	saberRecord,
	selectSabers,
	type SaberRow
} from '#lib/server/sabers/saberRecords.ts';
import {
	listableStages,
	selectStages,
	stageRecord,
	toSummary,
	type StageRow
} from '#lib/server/stages/stageRecords.ts';
import { ownSabers } from '#lib/sabers/ownSabers.ts';
import type { ModerationState } from '#lib/shared/catalogue.ts';
import { objectCount } from '#lib/shared/patterns.ts';
import type { Maker } from '#lib/shared/profiles.ts';
import type { ModelKind } from '#lib/shared/sabers.ts';
import {
	countsDownloads,
	workshopKinds,
	type WorkshopFilters,
	type WorkshopItem,
	type WorkshopKind,
	type WorkshopMaker
} from '#lib/shared/workshop.ts';

export const workshopPageSize = 24;

export interface WorkshopResult {
	items: WorkshopItem[];
	/** Those who made the items, by their ids. */
	makers: Record<string, Maker>;
	/** How many of each kind pass the filters. */
	counts: Record<WorkshopKind, number>;
	/** The page that is shown: the last one if a later one was asked for. */
	page: number;
	pageCount: number;
}

interface Candidate {
	kind: WorkshopKind;
	id: string;
	/** When it was published, in milliseconds. */
	moment: number;
	downloads: number;
}

const tables: Record<WorkshopKind, string> = {
	saber: 'saber',
	shape: 'saber',
	stage: 'stage',
	pattern: 'pattern'
};
const makers: WorkshopMaker[] = ['players', 'autochart', 'mine'];
const visibilityNames = { draft: 'Draft', unlisted: 'Unlisted', public: 'Public' } as const;

function parameter(parameters: URLSearchParams, name: string): string {
	return (parameters.get(name) || '').trim().slice(0, 200);
}

/** Whatever makes no sense counts as left out. */
export function parseWorkshopFilters(
	parameters: URLSearchParams,
	user: SessionUser | undefined
): WorkshopFilters {
	const kind = workshopKinds.find((known) => known === parameters.get('type')) || '';
	let maker: WorkshopMaker = makers.find((known) => known === parameters.get('maker')) || '';
	if (maker === 'mine' && user === undefined) maker = '';
	const filters: WorkshopFilters = {
		text: parameter(parameters, 'query'),
		kind,
		maker,
		stage: '',
		sort: 'new',
		page: Math.min(1000, Math.max(1, Math.floor(Number(parameters.get('page')) || 1)))
	};
	if (kind === 'stage') filters.stage = parameter(parameters, 'stage');
	if (countsDownloads(kind) && parameters.get('sort') === 'downloads') filters.sort = 'downloads';
	return filters;
}

function isModel(kind: WorkshopKind): kind is ModelKind {
	return kind === 'saber' || kind === 'shape';
}

function visibleToAll(kind: WorkshopKind): BoundQuery {
	if (isModel(kind)) return listable(kind);
	if (kind === 'stage') return new BoundQuery(listableStages);
	return new BoundQuery(listablePatterns);
}

/** Stages and patterns that are not shared stay in the editor. */
function ownedBy(kind: WorkshopKind, user: SessionUser): BoundQuery {
	const query = surql`owner = ${userRecord(user.id)}`;
	if (isModel(kind)) return query.append(surql` AND kind = ${kind}`);
	return query.append(new BoundQuery(' AND isPublic = true'));
}

async function conditionFor(
	database: Queryable,
	kind: WorkshopKind,
	{ text, maker, stage }: WorkshopFilters,
	user: SessionUser | undefined
): Promise<BoundQuery> {
	const query = new BoundQuery(' WHERE ');
	if (maker === 'mine' && user) {
		query.append(ownedBy(kind, user));
	} else {
		query.append(visibleToAll(kind));
		if (user) query.append(surql` AND owner NOT IN ${await blockedRecords(database, user.id)}`);
	}
	if (stage && kind === 'stage') query.append(surql` AND environmentName = ${stage}`);
	if (text) query.append(await textCondition(database, text));
	return query;
}

async function countOf(
	database: Queryable,
	kind: WorkshopKind,
	condition: BoundQuery
): Promise<number> {
	const query = new BoundQuery(`SELECT count() AS total FROM ${tables[kind]}`)
		.append(condition)
		.append(new BoundQuery(' GROUP ALL'));
	const counted = await queryFirst<{ total: number }>(database, query);
	if (counted === undefined) return 0;
	return counted.total;
}

async function firstOf(
	database: Queryable,
	kind: WorkshopKind,
	condition: BoundQuery,
	{ sort, limit }: { sort: WorkshopFilters['sort']; limit: number }
): Promise<Candidate[]> {
	let order = 'moment DESC, id';
	if (sort === 'downloads') order = `downloads DESC, ${order}`;
	const query = new BoundQuery(
		`SELECT record::id(id) AS id, time::millis(publishedAt ?? createdAt) AS moment,
			downloadCount ?? 0 AS downloads FROM ${tables[kind]}`
	)
		.append(condition)
		.append(new BoundQuery(` ORDER BY ${order}`))
		.append(surql` LIMIT ${limit}`);
	const rows = await queryRows<Omit<Candidate, 'kind'>>(database, query);
	return rows.map((row) => ({ ...row, kind }));
}

/** What AutoChart brings along has no date and comes after everything players made. */
function matchingDesigns({ text, maker }: WorkshopFilters): Candidate[] {
	if (maker === 'players' || maker === 'mine') return [];
	const words = text.toLowerCase().split(/\s+/).filter(Boolean);
	const found = ownSabers.filter(({ title, description }) => {
		const known = `${title} ${description} AutoChart`.toLowerCase();
		return words.every((word) => known.includes(word));
	});
	return found.map(({ id }) => ({ kind: 'saber', id, moment: 0, downloads: -1 }));
}

function stateOf(saber: SaberRow): string {
	if (saber.takenDown) return 'Taken down by a notice';
	return moderatedOr(saber.moderation, visibilityNames[saber.visibility]);
}

function moderatedOr(moderation: ModerationState, usual: string): string {
	if (moderation === 'visible') return usual;
	return `${moderation} by a moderator`;
}

function modelItem(row: SaberRow, isMine: boolean): WorkshopItem {
	const { id, title, description, ownerId } = row;
	let note = `by ${row.ownerName}`;
	if (isMine) note = stateOf(row);
	const item = { id, title, description, ownerId, note };
	if (row.kind === 'shape') return { ...item, kind: 'shape' };
	return { ...item, kind: 'saber', source: 'published' };
}

function stageItem(row: StageRow, isMine: boolean): WorkshopItem {
	const { id, name, ownerId, environmentName, pictureAddress } = toSummary(row);
	let note = `by ${row.ownerName}`;
	if (isMine) note = moderatedOr(row.moderation, 'Public');
	return {
		kind: 'stage',
		id,
		title: name,
		note,
		description: '',
		ownerId,
		environmentName,
		pictureAddress
	};
}

function patternItem(row: PatternRow, isMine: boolean): WorkshopItem {
	const { id, name, ownerId, content, tags } = toSharedPattern(row);
	let note = `by ${row.ownerName}`;
	if (isMine) note = moderatedOr(row.moderation, 'Public');
	const description = `${objectCount(content)} objects`;
	return { kind: 'pattern', id, title: name, note, description, ownerId, content, tags };
}

function designItems(): WorkshopItem[] {
	return ownSabers.map(({ id, title, description }) => ({
		kind: 'saber',
		source: 'own',
		id,
		title,
		description,
		note: 'by AutoChart',
		ownerId: undefined
	}));
}

function withIds(select: BoundQuery, records: RecordId[]): BoundQuery {
	return select.append(surql` WHERE id IN ${records}`);
}

/** In the order of the candidates. */
async function readItems(
	database: Queryable,
	candidates: Candidate[],
	isMine: boolean
): Promise<WorkshopItem[]> {
	function idsOf(...kinds: WorkshopKind[]): string[] {
		return candidates
			.filter(({ kind, moment }) => moment > 0 && kinds.includes(kind))
			.map(({ id }) => id);
	}
	const [models, stages, patterns] = await Promise.all([
		queryRows<SaberRow>(
			database,
			withIds(selectSabers(), idsOf('saber', 'shape').map(saberRecord))
		),
		queryRows<StageRow>(database, withIds(selectStages(), idsOf('stage').map(stageRecord))),
		queryRows<PatternRow>(database, withIds(selectPatterns(), idsOf('pattern').map(patternRecord)))
	]);
	const items = [
		...designItems(),
		...models.map((row) => modelItem(row, isMine)),
		...stages.map((row) => stageItem(row, isMine)),
		...patterns.map((row) => patternItem(row, isMine))
	];
	const byKey = new Map(items.map((item) => [`${item.kind} ${item.id}`, item]));
	// One that was deleted in between is left out
	return candidates.flatMap(({ kind, id }) => byKey.get(`${kind} ${id}`) || []);
}

export async function searchWorkshop(
	database: Queryable,
	filters: WorkshopFilters,
	user: SessionUser | undefined
): Promise<WorkshopResult> {
	const designs = matchingDesigns(filters);
	const counts: Record<WorkshopKind, number> = { saber: 0, stage: 0, pattern: 0, shape: 0 };
	const conditions = new Map<WorkshopKind, BoundQuery>();
	if (filters.maker !== 'autochart') {
		await Promise.all(
			workshopKinds.map(async (kind) => {
				const condition = await conditionFor(database, kind, filters, user);
				conditions.set(kind, condition);
				counts[kind] = await countOf(database, kind, condition);
			})
		);
	}
	counts.saber += designs.length;

	const shown = workshopKinds.filter((kind) => filters.kind === '' || filters.kind === kind);
	const total = shown.reduce((sum, kind) => sum + counts[kind], 0);
	const pageCount = Math.max(1, Math.ceil(total / workshopPageSize));
	const page = Math.min(filters.page, pageCount);

	const wanted = { sort: filters.sort, limit: page * workshopPageSize };
	const lists = await Promise.all(
		shown.map(async (kind) => {
			const condition = conditions.get(kind);
			if (condition === undefined) return [];
			return firstOf(database, kind, condition, wanted);
		})
	);
	const candidates = lists.flat();
	if (shown.includes('saber')) candidates.push(...designs);
	candidates.sort((one, other) => {
		if (filters.sort === 'downloads' && one.downloads !== other.downloads) {
			return other.downloads - one.downloads;
		}
		return other.moment - one.moment;
	});
	const onPage = candidates.slice((page - 1) * workshopPageSize, page * workshopPageSize);
	const items = await readItems(database, onPage, filters.maker === 'mine');
	const ownerIds = items.flatMap(({ ownerId }) => ownerId || []);
	const makers = await readMakers(database, ownerIds, user);
	return { items, makers, counts, page, pageCount };
}

/** The stages of the game that shared stages are built on, for the filter. */
export async function stagesBuiltOn(database: Queryable): Promise<string[]> {
	const query = new BoundQuery(
		`SELECT environmentName FROM stage WHERE ${listableStages} GROUP BY environmentName`
	);
	const rows = await queryRows<{ environmentName: string }>(database, query);
	return rows.map(({ environmentName }) => environmentName);
}
