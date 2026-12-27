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
	{ name: '0012_uploaded_shapes', statements: uploadedShapes }
];
