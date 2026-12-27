/**
 * Writes the features of every chart with known stars, one JSON object a line, for `train.py`.
 *
 *     bun tools/rating/extractFeatures.ts <data of the scraper> <features.jsonl>
 */
import { createReadStream, createWriteStream, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { levelFromFiles } from '../../src/lib/level/read.ts';
import { chartFeatures, sustainedEffort } from '../../src/lib/rating/chartFeatures.ts';

interface KnownDifficulty {
	characteristic: string;
	difficulty: string;
	nps: number;
	scoreSaberStars?: number;
	beatLeaderStars?: number;
	noodleExtensions?: boolean;
	mappingExtensions?: boolean;
}

interface KnownMap {
	id: string;
	mapperId: number;
	songName: string;
	songAuthorName: string;
	difficulties: KnownDifficulty[];
}

function isUsable(known: KnownDifficulty): boolean {
	if (known.characteristic !== 'Standard') return false;
	if (known.noodleExtensions || known.mappingExtensions) return false;
	return Boolean(known.scoreSaberStars) || Boolean(known.beatLeaderStars);
}

function chartFilesOf(folder: string): Map<string, Uint8Array> {
	const names = readdirSync(folder).filter((name) => name.toLowerCase().endsWith('.dat'));
	return new Map(names.map((name) => [name, readFileSync(path.join(folder, name))]));
}

function rowsOf(map: KnownMap, mapsFolder: string): string[] {
	const known = map.difficulties.filter(isUsable);
	if (known.length === 0) return [];
	const level = levelFromFiles(chartFilesOf(path.join(mapsFolder, map.id)), {
		dropOtherFiles: true
	});
	return known.flatMap((entry) => {
		const chart = level.difficulties.find(
			({ characteristic, name }) => characteristic === 'Standard' && name === entry.difficulty
		);
		if (chart === undefined) return [];
		const row = {
			map: map.id,
			mapper: map.mapperId,
			song: `${map.songName}/${map.songAuthorName}`.toLowerCase(),
			difficulty: entry.difficulty,
			listedNotesPerSecond: entry.nps,
			scoreSaberStars: entry.scoreSaberStars,
			beatLeaderStars: entry.beatLeaderStars,
			sustainedEffort: sustainedEffort(chart, level.info.beatsPerMinute),
			features: Object.fromEntries(chartFeatures(chart, level.info.beatsPerMinute))
		};
		return [`${JSON.stringify(row)}\n`];
	});
}

const [dataFolder, outputFile] = process.argv.slice(2);
const mapsFolder = path.join(dataFolder, 'maps');
const output = createWriteStream(outputFile);
const lines = createInterface({
	input: createReadStream(path.join(dataFolder, 'catalog/index.jsonl'))
});
let written = 0;
let unreadable = 0;
for await (const line of lines) {
	try {
		const rows = rowsOf(JSON.parse(line) as KnownMap, mapsFolder);
		rows.forEach((row) => output.write(row));
		written += rows.length;
	} catch (failure) {
		unreadable++;
		if (unreadable <= 5) console.warn(String(failure));
	}
}
output.end();
console.log(`${written} charts written, ${unreadable} maps unreadable`);
