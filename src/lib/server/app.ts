/** The server's services, created once at startup after the database is migrated. */
import type { BetterAuthPlugin } from 'better-auth';
import type { Surreal } from 'surrealdb';
import { liveLimits } from '#lib/shared/liveEditing.ts';
import { ActivityLog } from './activity/activityLog';
import { createAuth, type Auth } from './auth/auth';
import { BadgeService } from './badges/badgeService';
import { ChallengeAdmin } from './challenges/challengeAdmin';
import { Challenges } from './challenges/challenges';
import { connectDatabase } from './db/client';
import { runMigrations } from './db/migrate';
import { removeEditorSettings } from './editorSettings';
import { FeedbackIssues } from './feedback/feedbackIssues';
import { Follows } from './following/follows';
import { Notifications } from './following/notifications';
import { DiscordLinks } from './friends/discordLinks';
import { Friends } from './friends/friends';
import { HeadsetFriends } from './friends/headsetFriends';
import { Suggestions } from './friends/suggestions';
import { HeadsetLevels } from './headsets/headsetLevels';
import { Headsets } from './headsets/headsets';
import { HeadsetSongs } from './headsets/headsetSongs';
import { CommentService } from './levels/comments';
import { LevelService } from './levels/levelService';
import { LevelsInProgress } from './levels/levelsInProgress';
import { findMissingUses } from './levels/levelUses';
import { ProgressSongs } from './levels/progressSongs';
import { RatingService } from './levels/ratings';
import { Remixes } from './levels/remixes';
import { remixSourceFinder } from './levels/remixSources';
import { createMailer, type Mailer } from './mail/mailer';
import { createModReleases, type ModReleases } from './modReleases';
import { PatternService } from './patterns/patternService';
import { HeadsetPlaylists } from './playlists/headsetPlaylists';
import { PlaylistService } from './playlists/playlistService';
import { FeaturedPlayers } from './profiles/featuredPlayers';
import { ProfileService } from './profiles/profileService';
import { Rankings } from './rankings/rankings';
import { ScoreLinks } from './rankings/scoreLinks';
import { removeOldRecords } from './retention';
import { SaberService } from './sabers/saberService';
import { RateLimiter } from './security/rateLimiter';
import { readSettings, type Environment, type Settings } from './settings';
import { AccountSongFiles } from './songs/accountSongFiles';
import type { BlobStorage } from './storage/blobStorage';
import { LiveConnections } from './sharing/liveConnections';
import { OpenLevels } from './sharing/openLevels';
import { Rooms } from './sharing/rooms';
import { SectionComments } from './sharing/sectionComments';
import { SharedLevels } from './sharing/sharedLevels';
import { ViewerConnections } from './sharing/viewerConnections';
import { StageService } from './stages/stageService';
import { createStorage } from './storage/storageSettings';
import { ProgressVersions } from './versions/progressVersions';
import { PublishedVersions } from './versions/publishedVersions';
import { createPurger } from './takedowns/cloudflare';
import { createOutbox } from './takedowns/outbox';
import { TakedownService } from './takedowns/service';
import { Staydown } from './takedowns/staydown';
import type { SubjectReference } from './takedowns/subjects';
import type { Clock } from './takedowns/time';

const hour = 3_600_000;
const takedownInterval = 30_000;
const rankingInterval = 20_000;
const activityInterval = 5_000;
const roomInterval = 30_000;
const minute = 60_000;
const badgeInterval = 60_000;
const clock: Clock = () => new Date();

export interface Services {
	settings: Settings;
	surreal: Surreal;
	storage: BlobStorage;
	levels: LevelService;
	challenges: Challenges;
	challengeAdmin: ChallengeAdmin;
	sabers: SaberService;
	patterns: PatternService;
	stages: StageService;
	levelsInProgress: LevelsInProgress;
	progressVersions: ProgressVersions;
	publishedVersions: PublishedVersions;
	sharedLevels: SharedLevels;
	liveConnections: LiveConnections;
	openLevels: OpenLevels;
	viewerConnections: ViewerConnections;
	sectionComments: SectionComments;
	remixes: Remixes;
	headsets: Headsets;
	headsetSongs: HeadsetSongs;
	headsetLevels: HeadsetLevels;
	ratings: RatingService;
	comments: CommentService;
	playlists: PlaylistService;
	headsetPlaylists: HeadsetPlaylists;
	profiles: ProfileService;
	featuredPlayers: FeaturedPlayers;
	rankings: Rankings;
	scoreLinks: ScoreLinks;
	friends: Friends;
	discordLinks: DiscordLinks;
	headsetFriends: HeadsetFriends;
	suggestions: Suggestions;
	follows: Follows;
	notifications: Notifications;
	activity: ActivityLog;
	badges: BadgeService;
	takedowns: TakedownService;
	/** Absent when no repository is configured for it. */
	feedback: FeedbackIssues | undefined;
	modReleases: ModReleases;
	mailer: Mailer;
	auth: Auth;
	limits: {
		uploads: RateLimiter;
		patterns: RateLimiter;
		stages: RateLimiter;
		progress: RateLimiter;
		progressSongs: RateLimiter;
		sharing: RateLimiter;
		liveMessages: RateLimiter;
		liveBytes: RateLimiter;
		watching: RateLimiter;
		watchedSongs: RateLimiter;
		headsetSongs: RateLimiter;
		headsetLinks: RateLimiter;
		headsetCodes: RateLimiter;
		reports: RateLimiter;
		feedback: RateLimiter;
		ratings: RateLimiter;
		challengeEntries: RateLimiter;
		challengeVotes: RateLimiter;
		comments: RateLimiter;
		playlistTexts: RateLimiter;
		playlistChanges: RateLimiter;
		plays: RateLimiter;
		playReports: RateLimiter;
		friendRequests: RateLimiter;
		friendChanges: RateLimiter;
		discordLinks: RateLimiter;
		follows: RateLimiter;
		notificationReads: RateLimiter;
		activity: RateLimiter;
		downloads: RateLimiter;
		pictures: RateLimiter;
		takedownsByAddress: RateLimiter;
		takedownsByEmail: RateLimiter;
		modApi: RateLimiter;
		modPackages: RateLimiter;
		scoreLinks: RateLimiter;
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
	{ levels, sabers, openLevels }: Pick<Services, 'levels' | 'sabers' | 'openLevels'>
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
			if (kind === 'openLevel') return openLevels.purgeFiles(id);
			return sabers.purgeFiles(id);
		},
		afterChange: () => openLevels.closeForbidden()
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
function startJobs(started: Services) {
	const { takedowns, surreal, storage, settings, rankings, activity, sharedLevels, badges } =
		started;
	startJob('room', roomInterval, () => sharedLevels.rooms.runJob());
	startJob('badge', badgeInterval, () => badges.runJob());
	startJob('ranking', rankingInterval, () => rankings.runJob());
	startJob('ranking places', hour, () => rankings.takePlaces());
	startJob('activity', activityInterval, () => activity.flush());
	startJob('activity retention', hour, () => activity.removeOld());
	startJob('recording retention', hour, () => rankings.removeOldRecordings());
	startJob('level uses', hour, () => findMissingUses(surreal, storage));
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
	const rankings = new Rankings(surreal, storage, clock);
	const friends = new Friends(surreal);
	const discordLinks = new DiscordLinks(surreal, friends, settings.discord, {
		origin: settings.origin,
		secret: settings.authSecret
	});
	const suggestions = new Suggestions(surreal);
	const activity = new ActivityLog(surreal, clock);
	const badges = new BadgeService(surreal);
	const follows = new Follows(surreal);
	const notifications = new Notifications(surreal, clock);
	const challenges: Challenges = new Challenges(surreal, clock, (run) => levels.whileLocked(run));
	const levels: LevelService = new LevelService(
		surreal,
		storage,
		staydown,
		async (id) => {
			await rankings.removeLevel(id);
			await challenges.removeLevel(id);
			await notifications.removeLevel(id);
		},
		{
			beforeReplace: (id, content) => challenges.assertReplaceable(id, content),
			onFirstPublished: (id) => notifications.announceLevel(id),
			findRemixSource: remixSourceFinder(surreal)
		}
	);
	const sabers = new SaberService(surreal, storage, staydown);
	const patterns = new PatternService(surreal);
	const stages = new StageService(surreal);
	const songFiles = new AccountSongFiles(surreal, storage);
	const progressSongs = new ProgressSongs(surreal, songFiles, (hash) => levels.isSongRefused(hash));
	const progressVersions = new ProgressVersions(surreal);
	const rooms = new Rooms(surreal, (id, before, after) =>
		progressVersions.noticeSharedChange(id, before, after)
	);
	const sharedLevels = new SharedLevels(surreal, rooms);
	const levelsInProgress = new LevelsInProgress(surreal, progressSongs, (id) => rooms.save(id));
	const openLevels = new OpenLevels(surreal, sharedLevels, levelsInProgress, levels);
	const sectionComments = new SectionComments(surreal, sharedLevels);
	const remixes = new Remixes(surreal, storage, levelsInProgress);
	const headsets = new Headsets(surreal);
	const challengeAdmin = new ChallengeAdmin(
		surreal,
		songFiles,
		(fingerprint) => levels.isRecordingRefused(fingerprint),
		clock
	);
	const headsetSongs = new HeadsetSongs(surreal, songFiles, (fingerprint) =>
		levels.isRecordingRefused(fingerprint)
	);
	const headsetLevels = new HeadsetLevels(
		levelsInProgress,
		(fingerprint) => levels.isRecordingRefused(fingerprint),
		(id) => progressVersions.keepStored(id)
	);
	const ratings = new RatingService(surreal);
	const comments = new CommentService(surreal);
	const profiles = new ProfileService(surreal, storage);
	const playlists = new PlaylistService(surreal);
	const mailer = createMailer(settings.mail);
	const takedowns = createTakedowns(settings, surreal, mailer, { levels, sabers, openLevels });
	const auth = createAuth({
		settings,
		surreal,
		mailer,
		removeUserContent: async (userId) => {
			await levels.removeUserContent(userId);
			await sabers.removeUserContent(userId);
			await patterns.removeUserContent(userId);
			await stages.removeUserContent(userId);
			await openLevels.removeAllOf(userId);
			await sectionComments.removeCommentsOf(userId);
			await levelsInProgress.removeAllOf(userId);
			await sharedLevels.removeAllOf(userId);
			await remixes.removeAllOf(userId);
			await headsets.removeAllOf(userId);
			await headsetSongs.removeAllOf(userId);
			await ratings.removeRatingsOf(userId);
			await challenges.removeAllOf(userId);
			await comments.removeCommentsOf(userId);
			await playlists.removeAllOf(userId);
			await removeEditorSettings(surreal, userId);
			await profiles.removeAllOf(userId);
			await rankings.removeAllOf(userId);
			await friends.removeAllOf(userId);
			await discordLinks.unlink(userId);
			await follows.removeAllOf(userId);
			await notifications.removeAllOf(userId);
			await activity.removeAllOf(userId);
			await badges.removeAllOf(userId);
		},
		onSignIn: (userId) => activity.record(userId, 'signedIn'),
		framework
	});
	started = {
		settings,
		surreal,
		storage,
		levels,
		challenges,
		challengeAdmin,
		sabers,
		patterns,
		stages,
		levelsInProgress,
		progressVersions,
		publishedVersions: new PublishedVersions(surreal, storage, levels),
		sharedLevels,
		liveConnections: new LiveConnections(rooms),
		openLevels,
		viewerConnections: new ViewerConnections(),
		sectionComments,
		remixes,
		headsets,
		headsetSongs,
		headsetLevels,
		ratings,
		comments,
		playlists,
		headsetPlaylists: new HeadsetPlaylists(surreal),
		profiles,
		featuredPlayers: new FeaturedPlayers(surreal, clock),
		rankings,
		scoreLinks: new ScoreLinks(surreal, storage, clock),
		friends,
		discordLinks,
		headsetFriends: new HeadsetFriends(surreal, friends, settings.origin),
		suggestions,
		follows,
		notifications,
		activity,
		badges,
		takedowns,
		feedback: createFeedback(settings),
		modReleases: createModReleases(),
		mailer,
		auth,
		limits: {
			uploads: new RateLimiter(20, hour),
			patterns: new RateLimiter(200, hour),
			stages: new RateLimiter(60, hour),
			progress: new RateLimiter(1200, hour),
			progressSongs: new RateLimiter(60, hour),
			sharing: new RateLimiter(60, hour),
			liveMessages: new RateLimiter(liveLimits.messages, minute),
			liveBytes: new RateLimiter(liveLimits.bytes, minute),
			watching: new RateLimiter(60, minute),
			watchedSongs: new RateLimiter(120, hour),
			headsetSongs: new RateLimiter(200, hour),
			headsetLinks: new RateLimiter(20, hour),
			headsetCodes: new RateLimiter(20, hour),
			reports: new RateLimiter(5, hour),
			feedback: new RateLimiter(5, hour),
			ratings: new RateLimiter(60, hour),
			challengeEntries: new RateLimiter(30, hour),
			challengeVotes: new RateLimiter(60, hour),
			comments: new RateLimiter(20, hour),
			playlistTexts: new RateLimiter(30, hour),
			playlistChanges: new RateLimiter(600, hour),
			plays: new RateLimiter(60, hour),
			playReports: new RateLimiter(10, hour),
			friendRequests: new RateLimiter(20, hour),
			friendChanges: new RateLimiter(200, hour),
			discordLinks: new RateLimiter(20, hour),
			follows: new RateLimiter(200, hour),
			notificationReads: new RateLimiter(300, hour),
			activity: new RateLimiter(300, hour),
			downloads: new RateLimiter(1, 24 * hour),
			pictures: new RateLimiter(10, hour),
			takedownsByAddress: new RateLimiter(5, hour),
			takedownsByEmail: new RateLimiter(5, 24 * hour),
			modApi: new RateLimiter(120, 60_000),
			modPackages: new RateLimiter(20, hour),
			scoreLinks: new RateLimiter(60, hour)
		}
	};
	startJobs(started);
	// Open connections would keep the old server from ending
	process.once('SIGTERM', () => void rooms.closeConnections());
	process.once('SIGINT', () => void rooms.closeConnections());
}

export function services(): Services {
	if (!started) throw new Error('The server has not started yet');
	return started;
}
