/** Which levels come first where the site recommends some. */

/** For levels that people made or worked on, worth about as much as a first good rating. */
const handmadeBoost = 0.25;
/** For a level published just now. */
const freshBoost = 0.2;
/** After this time half of the boost for new levels is left. */
const freshSeconds = 14 * 24 * 60 * 60;

/** SurrealQL field to select. It adds the boosts to the rating score, which goes from 0 to 1. */
export const recommendationField = `score
	+ (IF aiGenerated { 0 } ELSE { ${handmadeBoost} })
	+ ${freshBoost} / (1 + <float> duration::secs(time::now() - publishedAt) / ${freshSeconds})
	AS recommendation`;

export const recommendedFirst = 'recommendation DESC, publishedAt DESC';
