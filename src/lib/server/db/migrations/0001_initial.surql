-- PERMISSIONS NONE: record and anonymous users get nothing. Only the app's system user has access.

DEFINE TABLE user SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD name ON user TYPE string ASSERT string::len($value) >= 1 AND string::len($value) <= 40;
DEFINE FIELD email ON user TYPE string;
DEFINE FIELD emailVerified ON user TYPE bool DEFAULT false;
DEFINE FIELD image ON user TYPE none | null | string;
DEFINE FIELD role ON user TYPE string DEFAULT 'user' ASSERT $value IN ['user', 'admin'];
DEFINE FIELD suspended ON user TYPE bool DEFAULT false;
DEFINE FIELD suspendedBy ON user TYPE none | string ASSERT $value IN [NONE, 'strikes', 'moderator'];
-- Missing for a suspension without an end
DEFINE FIELD suspendedUntil ON user TYPE none | datetime;
DEFINE FIELD suspensionReason ON user TYPE none | string;
-- Strikes from before this moment are forgiven
DEFINE FIELD strikesCountFrom ON user TYPE none | datetime;
DEFINE FIELD createdAt ON user TYPE datetime;
DEFINE FIELD updatedAt ON user TYPE datetime;
DEFINE INDEX userEmail ON user FIELDS email UNIQUE;

DEFINE TABLE session SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD userId ON session TYPE string;
DEFINE FIELD token ON session TYPE string;
DEFINE FIELD expiresAt ON session TYPE datetime;
DEFINE FIELD ipAddress ON session TYPE none | null | string;
DEFINE FIELD userAgent ON session TYPE none | null | string;
DEFINE FIELD createdAt ON session TYPE datetime;
DEFINE FIELD updatedAt ON session TYPE datetime;
DEFINE INDEX sessionToken ON session FIELDS token UNIQUE;
DEFINE INDEX sessionUser ON session FIELDS userId;

DEFINE TABLE account SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD userId ON account TYPE string;
DEFINE FIELD accountId ON account TYPE string;
DEFINE FIELD providerId ON account TYPE string;
DEFINE FIELD password ON account TYPE none | null | string;
DEFINE FIELD accessToken ON account TYPE none | null | string;
DEFINE FIELD refreshToken ON account TYPE none | null | string;
DEFINE FIELD idToken ON account TYPE none | null | string;
DEFINE FIELD scope ON account TYPE none | null | string;
DEFINE FIELD accessTokenExpiresAt ON account TYPE none | null | datetime;
DEFINE FIELD refreshTokenExpiresAt ON account TYPE none | null | datetime;
DEFINE FIELD createdAt ON account TYPE datetime;
DEFINE FIELD updatedAt ON account TYPE datetime;
DEFINE INDEX accountUser ON account FIELDS userId;
DEFINE INDEX accountProvider ON account FIELDS providerId, accountId UNIQUE;

DEFINE TABLE verification SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD identifier ON verification TYPE string;
DEFINE FIELD value ON verification TYPE string;
DEFINE FIELD expiresAt ON verification TYPE datetime;
DEFINE FIELD createdAt ON verification TYPE datetime;
DEFINE FIELD updatedAt ON verification TYPE datetime;
DEFINE INDEX verificationIdentifier ON verification FIELDS identifier;

DEFINE TABLE rateLimit SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD key ON rateLimit TYPE string;
DEFINE FIELD count ON rateLimit TYPE int;
DEFINE FIELD lastRequest ON rateLimit TYPE int;
DEFINE INDEX rateLimitKey ON rateLimit FIELDS key UNIQUE;

DEFINE ANALYZER levelText TOKENIZERS blank, class, punct FILTERS lowercase, ascii, edgengram(1, 24);

DEFINE TABLE level SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD owner ON level TYPE record<user> READONLY;
DEFINE FIELD title ON level TYPE string ASSERT string::len($value) >= 1 AND string::len($value) <= 80;
DEFINE FIELD description ON level TYPE string ASSERT string::len($value) <= 2000;
DEFINE FIELD tags ON level TYPE array<string> ASSERT array::len($value) <= 5;
DEFINE FIELD visibility ON level TYPE string ASSERT $value IN ['draft', 'unlisted', 'public'];
DEFINE FIELD moderation ON level TYPE string DEFAULT 'visible' ASSERT $value IN ['visible', 'hidden', 'removed'];
DEFINE FIELD versionNumber ON level TYPE int;
DEFINE FIELD archiveHash ON level TYPE string;
DEFINE FIELD archiveSize ON level TYPE int;
DEFINE FIELD songHash ON level TYPE string;
-- The small picture for lists; missing for a level without a cover
DEFINE FIELD coverHash ON level TYPE none | string;
-- A takedown notice stands against the level
DEFINE FIELD takenDown ON level TYPE bool DEFAULT false;
DEFINE FIELD filesPurged ON level TYPE bool DEFAULT false;
-- Why the uploader may share the song, see `shared/songLicences.ts`, and the address it is from
DEFINE FIELD songLicence ON level TYPE string
	ASSERT $value IN ['own', 'permission', 'cc0', 'ccBy4', 'ccBy3', 'ccBySa4'];
DEFINE FIELD songSource ON level TYPE string ASSERT string::len($value) <= 500;
DEFINE FIELD songName ON level TYPE string;
DEFINE FIELD songAuthorName ON level TYPE string;
DEFINE FIELD levelAuthorName ON level TYPE string;
DEFINE FIELD beatsPerMinute ON level TYPE number;
DEFINE FIELD durationSeconds ON level TYPE number;
DEFINE FIELD environmentName ON level TYPE string;
DEFINE FIELD difficulties ON level TYPE array<object>;
DEFINE FIELD OVERWRITE difficulties.* ON level TYPE object FLEXIBLE;
DEFINE FIELD searchText ON level TYPE string;
DEFINE FIELD downloadCount ON level TYPE int DEFAULT 0;
DEFINE FIELD upCount ON level TYPE int DEFAULT 0;
DEFINE FIELD downCount ON level TYPE int DEFAULT 0;
-- Lower bound of the share of up ratings, see `ratingScore`
DEFINE FIELD score ON level TYPE number DEFAULT 0;
DEFINE FIELD createdAt ON level TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD updatedAt ON level TYPE datetime;
DEFINE FIELD publishedAt ON level TYPE none | datetime;
DEFINE INDEX levelOwner ON level FIELDS owner;
DEFINE INDEX levelNewest ON level FIELDS visibility, moderation, publishedAt;
DEFINE INDEX levelPopular ON level FIELDS visibility, moderation, score;
DEFINE INDEX levelSong ON level FIELDS songHash;
DEFINE INDEX levelArchive ON level FIELDS archiveHash;
DEFINE INDEX levelCover ON level FIELDS coverHash;
DEFINE INDEX levelSearch ON level FIELDS searchText FULLTEXT ANALYZER levelText BM25;

DEFINE TABLE levelVersion SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD level ON levelVersion TYPE record<level>;
DEFINE FIELD number ON levelVersion TYPE int;
DEFINE FIELD archiveHash ON levelVersion TYPE string;
DEFINE FIELD archiveSize ON levelVersion TYPE int;
DEFINE FIELD songHash ON levelVersion TYPE string;
DEFINE FIELD coverHash ON levelVersion TYPE none | string;
DEFINE FIELD createdAt ON levelVersion TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX levelVersionNumber ON levelVersion FIELDS level, number UNIQUE;
DEFINE INDEX levelVersionArchive ON levelVersion FIELDS archiveHash;
DEFINE INDEX levelVersionSong ON levelVersion FIELDS songHash;
DEFINE INDEX levelVersionCover ON levelVersion FIELDS coverHash;

-- What is known about the sound of a song. The record id is the hash of its file. It outlives the
-- levels with the song as long as a notice or a block refers to it.
DEFINE TABLE song SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD name ON song TYPE string;
DEFINE FIELD artist ON song TYPE string;
DEFINE FIELD durationSeconds ON song TYPE number;
-- Chromaprint's items as 32-bit numbers, see `songs/fingerprint.ts`
DEFINE FIELD fingerprint ON song TYPE bytes;
-- Hashes of other files with the same recording
DEFINE FIELD sameAs ON song TYPE array<string> DEFAULT [];
DEFINE FIELD blockedAt ON song TYPE none | datetime;
DEFINE FIELD blockedBy ON song TYPE none | string;
DEFINE FIELD blockReason ON song TYPE none | string;
DEFINE FIELD createdAt ON song TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX songBlocked ON song FIELDS blockedAt;

-- Parts of the fingerprints, by which songs worth comparing are found
DEFINE TABLE songTerm SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD term ON songTerm TYPE int;
DEFINE FIELD song ON songTerm TYPE string;
DEFINE INDEX songTermValue ON songTerm FIELDS term;
DEFINE INDEX songTermSong ON songTerm FIELDS song;

-- Strikes given by moderators. Those of copyright notices follow from the notices themselves.
DEFINE TABLE strike SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD userId ON strike TYPE string;
DEFINE FIELD reason ON strike TYPE string ASSERT string::len($value) >= 1 AND string::len($value) <= 1000;
DEFINE FIELD givenBy ON strike TYPE string;
DEFINE FIELD createdAt ON strike TYPE datetime;
DEFINE FIELD revokedAt ON strike TYPE none | datetime;
DEFINE INDEX strikeUser ON strike FIELDS userId;

DEFINE TABLE levelRating SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD level ON levelRating TYPE record<level>;
DEFINE FIELD user ON levelRating TYPE record<user>;
DEFINE FIELD rating ON levelRating TYPE int ASSERT $value IN [1, -1];
DEFINE FIELD updatedAt ON levelRating TYPE datetime;
DEFINE INDEX levelRatingOnce ON levelRating FIELDS level, user UNIQUE;
DEFINE INDEX levelRatingUser ON levelRating FIELDS user;

DEFINE TABLE report SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD level ON report TYPE record<level>;
DEFINE FIELD levelTitle ON report TYPE string;
DEFINE FIELD reporter ON report TYPE none | record<user>;
DEFINE FIELD contactAddress ON report TYPE none | string;
DEFINE FIELD reason ON report TYPE string ASSERT $value IN ['offensive', 'broken', 'spam', 'other'];
DEFINE FIELD details ON report TYPE string ASSERT string::len($value) <= 2000;
DEFINE FIELD status ON report TYPE string DEFAULT 'open' ASSERT $value IN ['open', 'resolved'];
DEFINE FIELD createdAt ON report TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD resolvedAt ON report TYPE none | datetime;
DEFINE INDEX reportStatus ON report FIELDS status, createdAt;
DEFINE INDEX reportLevel ON report FIELDS level;

DEFINE TABLE moderationLog SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD actorId ON moderationLog TYPE string;
DEFINE FIELD actorName ON moderationLog TYPE string;
DEFINE FIELD action ON moderationLog TYPE string;
DEFINE FIELD targetId ON moderationLog TYPE string;
DEFINE FIELD targetLabel ON moderationLog TYPE string;
DEFINE FIELD note ON moderationLog TYPE string;
DEFINE FIELD createdAt ON moderationLog TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX moderationLogTime ON moderationLog FIELDS createdAt;

DEFINE TABLE takedownNotice SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD status ON takedownNotice TYPE string ASSERT $value IN
	['unconfirmed', 'held', 'active', 'countered', 'upheld', 'restored', 'withdrawn', 'rejected', 'expired'];
DEFINE FIELD levelId ON takedownNotice TYPE string;
DEFINE FIELD levelTitle ON takedownNotice TYPE string;
DEFINE FIELD uploaderId ON takedownNotice TYPE string;
DEFINE FIELD claimant ON takedownNotice TYPE object FLEXIBLE;
DEFINE FIELD claim ON takedownNotice TYPE object FLEXIBLE;
-- The songs of the level's versions when the notice arrived, so deleting it changes nothing
DEFINE FIELD songHashes ON takedownNotice TYPE array<string>;
-- What ended the notice: a passed deadline, the claimant or the operator
DEFINE FIELD endedBy ON takedownNotice TYPE none | string;
DEFINE FIELD createdAt ON takedownNotice TYPE datetime;
DEFINE FIELD confirmedAt ON takedownNotice TYPE none | datetime;
DEFINE FIELD takenDownAt ON takedownNotice TYPE none | datetime;
DEFINE FIELD filesDeleteAt ON takedownNotice TYPE none | datetime;
DEFINE FIELD counteredAt ON takedownNotice TYPE none | datetime;
DEFINE FIELD restoreAt ON takedownNotice TYPE none | datetime;
DEFINE FIELD courtDeadline ON takedownNotice TYPE none | datetime;
DEFINE FIELD counter ON takedownNotice TYPE none | object FLEXIBLE;
DEFINE INDEX takedownStatus ON takedownNotice FIELDS status;
DEFINE INDEX takedownLevel ON takedownNotice FIELDS levelId;
DEFINE INDEX takedownUploader ON takedownNotice FIELDS uploaderId;
DEFINE INDEX takedownClaimant ON takedownNotice FIELDS claimant.email;

DEFINE TABLE takedownComplaint SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD noticeId ON takedownComplaint TYPE string;
DEFINE FIELD party ON takedownComplaint TYPE string ASSERT $value IN ['claimant', 'uploader'];
DEFINE FIELD text ON takedownComplaint TYPE string;
DEFINE FIELD answer ON takedownComplaint TYPE none | string;
DEFINE FIELD createdAt ON takedownComplaint TYPE datetime;
DEFINE FIELD answeredAt ON takedownComplaint TYPE none | datetime;
DEFINE INDEX takedownComplaintNotice ON takedownComplaint FIELDS noticeId;

DEFINE TABLE takedownLog SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD noticeId ON takedownLog TYPE string;
DEFINE FIELD action ON takedownLog TYPE string;
DEFINE FIELD actor ON takedownLog TYPE string;
DEFINE FIELD detail ON takedownLog TYPE string;
DEFINE FIELD createdAt ON takedownLog TYPE datetime;
DEFINE INDEX takedownLogNotice ON takedownLog FIELDS noticeId, createdAt;

-- Work that leaves the server, written in the same transaction as the change that causes it.
-- The record id is the key that makes it happen once.
DEFINE TABLE outbox SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD kind ON outbox TYPE string ASSERT $value IN ['mail', 'purge'];
DEFINE FIELD payload ON outbox TYPE object FLEXIBLE;
DEFINE FIELD attempts ON outbox TYPE int DEFAULT 0;
DEFINE FIELD createdAt ON outbox TYPE datetime;
DEFINE FIELD doneAt ON outbox TYPE none | datetime;
DEFINE INDEX outboxOpen ON outbox FIELDS doneAt;
