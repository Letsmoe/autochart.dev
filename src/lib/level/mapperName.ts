/** Who a level's file names as its mapper. */
import type { Level } from './model';

/** What the generator writes, as it does not know who uses it. */
const generatorName = 'AutoChart';

/** Names the user as the mapper where the file names the generator. A name that somebody entered stays. */
export function withMapperName(level: Level, userName?: string): Level {
	if (!userName || level.info.levelAuthorName !== generatorName) return level;
	return { ...level, info: { ...level.info, levelAuthorName: userName } };
}
