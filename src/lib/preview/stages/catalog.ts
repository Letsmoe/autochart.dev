/** Every stage of the game, without anything that draws it. */
import { groupTable } from './groupTable';

export interface StageGroup {
	id: number;
	name: string;
	lamps: number;
	colors: boolean;
	rotates: boolean;
	moves: boolean;
}

export interface StageInfo {
	environmentName: string;
	displayName: string;
	lighting: 'events' | 'groups';
	/** Empty for stages lit by events. */
	groups: StageGroup[];
	/** Whether parts of the model visibly differ from the game's stage or are missing. */
	simplified: boolean;
}

/** [environment, name, simplified], in the game's order. */
const listed: [string, string, boolean][] = [
	['DefaultEnvironment', 'The First', false],
	['OriginsEnvironment', 'Origins', false],
	['TriangleEnvironment', 'Triangle', false],
	['NiceEnvironment', 'Nice', false],
	['BigMirrorEnvironment', 'Big Mirror', false],
	['DragonsEnvironment', 'Dragons', true],
	['KDAEnvironment', 'K/DA', true],
	['MonstercatEnvironment', 'Monstercat', true],
	['CrabRaveEnvironment', 'Crab Rave', true],
	['PanicEnvironment', 'Panic', true],
	['RocketEnvironment', 'Rocket', true],
	['GreenDayEnvironment', 'Green Day', true],
	['GreenDayGrenadeEnvironment', 'Green Day Grenade', true],
	['TimbalandEnvironment', 'Timbaland', true],
	['FitBeatEnvironment', 'FitBeat', false],
	['LinkinParkEnvironment', 'Linkin Park', true],
	['BTSEnvironment', 'BTS', true],
	['KaleidoscopeEnvironment', 'Kaleidoscope', false],
	['InterscopeEnvironment', 'Interscope', true],
	['SkrillexEnvironment', 'Skrillex', true],
	['BillieEnvironment', 'Billie', true],
	['HalloweenEnvironment', 'Spooky', true],
	['GagaEnvironment', 'Gaga', true],
	['GlassDesertEnvironment', 'Glass Desert', true],
	['WeaveEnvironment', 'Weave', false],
	['PyroEnvironment', 'Pyro', true],
	['EDMEnvironment', 'EDM', false],
	['TheSecondEnvironment', 'The Second', false],
	['LizzoEnvironment', 'Lizzo', true],
	['TheWeekndEnvironment', 'The Weeknd', true],
	['RockMixtapeEnvironment', 'Rock Mixtape', true],
	['Dragons2Environment', 'Dragons 2.0', true],
	['Panic2Environment', 'Panic 2.0', true],
	['QueenEnvironment', 'Queen', true],
	['LinkinPark2Environment', 'Linkin Park 2.0', true],
	['TheRollingStonesEnvironment', 'The Rolling Stones', true],
	['LatticeEnvironment', 'Lattice', false],
	['DaftPunkEnvironment', 'Daft Punk', true],
	['HipHopEnvironment', 'Hip Hop Mixtape', true],
	['ColliderEnvironment', 'Collider', true],
	['BritneyEnvironment', 'Britney Spears', true],
	['Monstercat2Environment', 'Monstercat 2.0', true],
	['MetallicaEnvironment', 'Metallica', true],
	['Halloween2Environment', 'Spoooky', true],
	['GridEnvironment', 'Grid', true],
	['ColdplayEnvironment', 'Coldplay', true],
	['ProdigyEnvironment', 'Prodigy', true],
	['HipHopMixtape2Environment', 'Hip Hop Mixtape 2', true],
	['Halloween2026Environment', 'Ghastly', true],
	['PrismEnvironment', 'Prism', true],
	['RockMixtape2Environment', 'Rock Mixtape 2', true]
];

function groupsOf(environmentName: string): StageGroup[] {
	const rows = groupTable[environmentName];
	if (rows === undefined) {
		return [];
	}
	return rows.map(([id, name, lamps, abilities]) => ({
		id,
		name,
		lamps,
		colors: abilities.includes('c'),
		rotates: abilities.includes('r'),
		moves: abilities.includes('t')
	}));
}

function stageOf([environmentName, displayName, simplified]: [string, string, boolean]): StageInfo {
	const groups = groupsOf(environmentName);
	let lighting: StageInfo['lighting'] = 'events';
	if (groups.length > 0) {
		lighting = 'groups';
	}
	return { environmentName, displayName, lighting, groups, simplified };
}

export const stages: StageInfo[] = listed.map(stageOf);

const stagesByName = new Map(stages.map((stage) => [stage.environmentName, stage]));

/** The First for names that are not known. */
export function stageInfo(environmentName: string): StageInfo {
	const found = stagesByName.get(environmentName);
	if (found === undefined) {
		return stages[0];
	}
	return found;
}
