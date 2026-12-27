/** The server's services, created once at startup after the database is migrated. */
import type { BetterAuthPlugin } from 'better-auth';
import type { Surreal } from 'surrealdb';
import { createAuth, type Auth } from './auth/auth';
import { connectDatabase } from './db/client';
import { runMigrations } from './db/migrate';
import { removeEditorSettings } from './editorSettings';
import { FeedbackIssues } from './feedback/feedbackIssues';
import { HeadsetLevels } from './headsets/headsetLevels';
import { Headsets } from './headsets/headsets';
import { HeadsetSongs } from './headsets/headsetSongs';
import { CommentService } from './levels/comments';
import { LevelService } from './levels/levelService';
import { LevelsInProgress } from './levels/levelsInProgress';
import { ProgressSongs } from './levels/progressSongs';
import { RatingService } from './levels/ratings';
import { createMailer, type Mailer } from './mail/mailer';
import { removeOldRecords } from './retention';
import { SaberService } from './sabers/saberService';
import { RateLimiter } from './security/rateLimiter';
import { readSettings, type Environment, type Settings } from './settings';
import { AccountSongFiles } from './songs/accountSongFiles';
import type { BlobStorage } from './storage/blobStorage';
import { createStorage } from './storage/storageSettings';
import { createPurger } from './takedowns/cloudflare';
import { createOutbox } from './takedowns/outbox';
import { TakedownService } from './takedowns/service';
import { Staydown } from './takedowns/staydown';
import type { SubjectReference } from './takedowns/subjects';
import type { Clock } from './takedowns/time';

const hour = 3_600_000;
const takedownInterval = 30_000;
const clock: Clock = () => new Date();

export interface Services {
	settings: Settings;
	surreal: Surreal;
	storage: BlobStorage;
	levels: LevelService;
	sabers: SaberService;
	levelsInProgress: LevelsInProgress;
	headsets: Headsets;
	headsetSongs: HeadsetSongs;
	headsetLevels: HeadsetLevels;
	ratings: RatingService;
	comments: CommentService;
	takedowns: TakedownService;
	/** Absent when no repository is configured for it. */
	feedback: FeedbackIssues | undefined;
	mailer: Mailer;
	auth: Auth;
	limits: {
		uploads: RateLimiter;
		progress: RateLimiter;
		progressSongs: RateLimiter;
		headsetSongs: RateLimiter;
		headsetLinks: RateLimiter;
		headsetCodes: RateLimiter;
		reports: RateLimiter;
		feedback: RateLimiter;
		ratings: RateLimiter;
		comments: RateLimiter;
		downloads: RateLimiter;
		takedownsByAddress: RateLimiter;
		takedownsByEmail: RateLimiter;
		modApi: RateLimiter;
	};
}

let started: Services | undefined;

function createFeedback({ feedback }: Settings): FeedbackIssues | undefined {
	if (feedback === undefined) return undefined;
	return new FeedbackIssues(feedback);
}

function createTakedowns(
	settings: Settings,
	surreal: Surreal,
	mailer: Mailer,
	{ levels, sabers }: Pick<Services, 'levels' | 'sabers'>
): TakedownService {
	const context = {
		surreal,
		clock,
		rules: settings.takedownRules,
		texts: settings.takedownTexts,
		origin: settings.origin,
		secret: settings.authSecret,
		operatorEmail: settings.operator.email || undefined,
		purgeFiles: ({ kind, id }: SubjectReference) => {
			if (kind === 'level') return levels.purgeFiles(id);
			return sabers.purgeFiles(id);
		}
	};
	const deliver = createOutbox(surreal, {
		mailer,
		purger: createPurger(settings.cloudflare),
		origin: settings.origin
	});
	return new TakedownService(context, deliver);
}

function startJob(name: string, interval: number, job: () => Promise<void>) {
	const run = () => {
		job().catch((error: unknown) => console.error(`The ${name} job failed`, error));
	};
	run();
	setInterval(run, interval).unref();
}

/** What is due is worked out from stored dates, so a restarted server catches up on it. */
function startJobs({ takedowns, surreal, settings }: Services) {
	startJob('takedown', takedownInterval, () => takedowns.runJob());
	startJob('retention', hour, () =>
		removeOldRecords(surreal, clock(), settings.takedownRules.recordYears)
	);
}

export async function startServices(environment: Environment, framework: BetterAuthPlugin[]) {
	const settings = readSettings({ ...environment, NODE_ENV: process.env.NODE_ENV });
	const surreal = await connectDatabase(settings.database);
	await runMigrations(surreal);
	const storage = createStorage(settings.storage);
	const staydown = new Staydown(surreal, clock);
	const levels = new LevelService(surreal, storage, staydown);
	const sabers = new SaberService(surreal, storage, staydown);
	const songFiles = new AccountSongFiles(surreal, storage);
	const progressSongs = new ProgressSongs(surreal, songFiles, (hash) => levels.isSongRefused(hash));
	const levelsInProgress = new LevelsInProgress(surreal, progressSongs);
	const headsets = new Headsets(surreal);
	const headsetSongs = new HeadsetSongs(surreal, songFiles, (fingerprint) =>
		levels.isRecordingRefused(fingerprint)
	);
	const headsetLevels = new HeadsetLevels(levelsInProgress, (fingerprint) =>
		levels.isRecordingRefused(fingerprint)
	);
	const ratings = new RatingService(surreal);
	const comments = new CommentService(surreal);
	const mailer = createMailer(settings.mail);
	const takedowns = createTakedowns(settings, surreal, mailer, { levels, sabers });
	const auth = createAuth({
		settings,
		surreal,
		mailer,
		removeUserContent: async (userId) => {
			await levels.removeUserContent(userId);
			await sabers.removeUserContent(userId);
			await levelsInProgress.removeAllOf(userId);
			await headsets.removeAllOf(userId);
			await headsetSongs.removeAllOf(userId);
			await ratings.removeRatingsOf(userId);
			await comments.removeCommentsOf(userId);
			await removeEditorSettings(surreal, userId);
		},
		framework
	});
	started = {
		settings,
		surreal,
		storage,
		levels,
		sabers,
		levelsInProgress,
		headsets,
		headsetSongs,
		headsetLevels,
		ratings,
		comments,
		takedowns,
		feedback: createFeedback(settings),
		mailer,
		auth,
		limits: {
			uploads: new RateLimiter(20, hour),
			progress: new RateLimiter(1200, hour),
			progressSongs: new RateLimiter(60, hour),
			headsetSongs: new RateLimiter(200, hour),
			headsetLinks: new RateLimiter(20, hour),
			headsetCodes: new RateLimiter(20, hour),
			reports: new RateLimiter(5, hour),
			feedback: new RateLimiter(5, hour),
			ratings: new RateLimiter(60, hour),
			comments: new RateLimiter(20, hour),
			downloads: new RateLimiter(1, 24 * hour),
			takedownsByAddress: new RateLimiter(5, hour),
			takedownsByEmail: new RateLimiter(5, 24 * hour),
			modApi: new RateLimiter(120, 60_000)
		}
	};
	startJobs(started);
}

export function services(): Services {
	if (!started) throw new Error('The server has not started yet');
	return started;
}
