import initial from './0001_initial.surql?raw';
import filePurges from './0002_file_purges.surql?raw';
import comments from './0003_comments.surql?raw';
import editorSettings from './0004_editor_settings.surql?raw';
import aiGenerated from './0005_ai_generated.surql?raw';
import levelsInProgress from './0006_levels_in_progress.surql?raw';
import songsInProgress from './0007_songs_in_progress.surql?raw';
import sabers from './0008_sabers.surql?raw';
import headsets from './0009_headsets.surql?raw';
import reportOutcomes from './0010_report_outcomes.surql?raw';
import progressSizes from './0011_progress_sizes.surql?raw';
import uploadedShapes from './0012_uploaded_shapes.surql?raw';
import profiles from './0013_profiles.surql?raw';
import moderators from './0014_moderators.surql?raw';
import rankings from './0015_rankings.surql?raw';
import friends from './0016_friends.surql?raw';
import activity from './0017_activity.surql?raw';
import rankingNumbers from './0018_ranking_numbers.surql?raw';
import movementTraining from './0019_movement_training.surql?raw';
import bulkUploads from './0020_bulk_uploads.surql?raw';
import remix from './0021_remix.surql?raw';
import fixItHints from './0022_fix_it_hints.surql?raw';
import weeklyChallenges from './0023_weekly_challenges.surql?raw';
import sharedEditing from './0024_shared_editing.surql?raw';
import playlists from './0025_playlists.surql?raw';
import following from './0026_following.surql?raw';
import openLevels from './0030_open_levels.surql?raw';
import patterns from './0031_patterns.surql?raw';
import badges from './0032_badges.surql?raw';
import difficultyAdvice from './0033_difficulty_advice.surql?raw';
import levelVersions from './0035_level_versions.surql?raw';
import yourProgress from './0036_your_progress.surql?raw';
import scoreLinks from './0038_score_links.surql?raw';
import stages from './0039_stages.surql?raw';
import teamMessages from './0040_team_messages.surql?raw';
import nearestPlay from './0041_nearest_play.surql?raw';
import levelUses from './0042_level_uses.surql?raw';
import discord from './0043_discord.surql?raw';
import headsetCopies from './0044_headset_copies.surql?raw';

export interface Migration {
	name: string;
	statements: string;
}

/** In the order they run. A published migration is never edited; add a new one. */
export const migrations: Migration[] = [
	{ name: '0001_initial', statements: initial },
	{ name: '0002_file_purges', statements: filePurges },
	{ name: '0003_comments', statements: comments },
	{ name: '0004_editor_settings', statements: editorSettings },
	{ name: '0005_ai_generated', statements: aiGenerated },
	{ name: '0006_levels_in_progress', statements: levelsInProgress },
	{ name: '0007_songs_in_progress', statements: songsInProgress },
	{ name: '0008_sabers', statements: sabers },
	{ name: '0009_headsets', statements: headsets },
	{ name: '0010_report_outcomes', statements: reportOutcomes },
	{ name: '0011_progress_sizes', statements: progressSizes },
	{ name: '0012_uploaded_shapes', statements: uploadedShapes },
	{ name: '0013_profiles', statements: profiles },
	{ name: '0014_moderators', statements: moderators },
	{ name: '0015_rankings', statements: rankings },
	{ name: '0016_friends', statements: friends },
	{ name: '0017_activity', statements: activity },
	{ name: '0018_ranking_numbers', statements: rankingNumbers },
	{ name: '0019_movement_training', statements: movementTraining },
	{ name: '0020_bulk_uploads', statements: bulkUploads },
	{ name: '0021_remix', statements: remix },
	{ name: '0022_fix_it_hints', statements: fixItHints },
	{ name: '0023_weekly_challenges', statements: weeklyChallenges },
	{ name: '0024_shared_editing', statements: sharedEditing },
	{ name: '0025_playlists', statements: playlists },
	{ name: '0026_following', statements: following },
	{ name: '0030_open_levels', statements: openLevels },
	{ name: '0031_patterns', statements: patterns },
	{ name: '0032_badges', statements: badges },
	{ name: '0033_difficulty_advice', statements: difficultyAdvice },
	{ name: '0035_level_versions', statements: levelVersions },
	{ name: '0036_your_progress', statements: yourProgress },
	{ name: '0038_score_links', statements: scoreLinks },
	{ name: '0039_stages', statements: stages },
	{ name: '0040_team_messages', statements: teamMessages },
	{ name: '0041_nearest_play', statements: nearestPlay },
	{ name: '0042_level_uses', statements: levelUses },
	{ name: '0043_discord', statements: discord },
	{ name: '0044_headset_copies', statements: headsetCopies }
];
