import { readLevel, recordGenerated, writeLevel } from '#lib/level/index.ts';
import { createLevelUpload } from './levelFixture';

/** A level of two difficulties that counts as the generator's work. */
export async function createGeneratedUpload(songName: string): Promise<Uint8Array> {
	const level = await readLevel(createLevelUpload({ songName }));
	const [expert] = level.difficulties;
	const expertPlus = { ...expert, name: 'ExpertPlus', fileName: 'Harder.dat' };
	const difficulties = [expert, expertPlus];
	return writeLevel(recordGenerated({ ...level, difficulties }));
}
