/** What players agree to before their plays are sent and shown. A changed text needs a higher version. */

export const consentVersion = 2;

export const consentText =
	'Send my plays of levels from this site to AutoChart, with a recording of how my head and hands moved, ' +
	'and show my name, scores, points and replays on public leaderboards.';

export const consentDetails =
	'Unless you allow more, the recordings are only used to check scores and to show replays. You can take ' +
	'this back at any time in your settings: your scores and replays leave all leaderboards at once, and the ' +
	'recordings are deleted.';

/** Agreed to on its own; taking part does not depend on it. */
export const trainingText =
	'Use my recordings to improve AutoChart’s automatic previews and other features.';

/** Agreed to on its own, like the training. */
export const difficultyText =
	'Use the stars, accuracy, misses and dates of my plays to suggest levels to me. Only I see it.';

/** Agreed to on its own as well. */
export const progressText =
	'Show me how I get better, from my scores and how each hand did in my recordings. Only I see it.';

/** Agreed to on its own as well. */
export const hintsText =
	'Count which notes I miss, so that a level’s maker sees where players struggle.';
