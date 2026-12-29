-- The weekly mapping challenges. Their phases follow from the three times, and no two overlap.
DEFINE TABLE challenge SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD title ON challenge TYPE string ASSERT string::len($value) >= 1 AND string::len($value) <= 80;
DEFINE FIELD songName ON challenge TYPE string;
DEFINE FIELD songAuthorName ON challenge TYPE string;
DEFINE FIELD songLicence ON challenge TYPE string
	ASSERT $value IN ['own', 'permission', 'cc0', 'ccBy4', 'ccBy3', 'ccBySa4'];
DEFINE FIELD songSource ON challenge TYPE string ASSERT string::len($value) <= 500;
-- The song's file in the storage
DEFINE FIELD songHash ON challenge TYPE string;
DEFINE FIELD songExtension ON challenge TYPE string;
DEFINE FIELD durationSeconds ON challenge TYPE number;
-- What entries are compared with, see `songs/fingerprint.ts`
DEFINE FIELD fingerprint ON challenge TYPE bytes;
DEFINE FIELD mappingStartsAt ON challenge TYPE datetime;
DEFINE FIELD mappingEndsAt ON challenge TYPE datetime;
DEFINE FIELD votingEndsAt ON challenge TYPE datetime;
DEFINE FIELD createdAt ON challenge TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX challengeStart ON challenge FIELDS mappingStartsAt;
DEFINE INDEX challengeSong ON challenge FIELDS songHash;

DEFINE TABLE challengeEntry SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD challenge ON challengeEntry TYPE record<challenge>;
DEFINE FIELD user ON challengeEntry TYPE record<user>;
DEFINE FIELD level ON challengeEntry TYPE record<level>;
DEFINE FIELD updatedAt ON challengeEntry TYPE datetime;
DEFINE INDEX challengeEntryOnce ON challengeEntry FIELDS challenge, user UNIQUE;
DEFINE INDEX challengeEntryUser ON challengeEntry FIELDS user;
DEFINE INDEX challengeEntryLevel ON challengeEntry FIELDS level;

DEFINE TABLE challengeVote SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD challenge ON challengeVote TYPE record<challenge>;
DEFINE FIELD user ON challengeVote TYPE record<user>;
DEFINE FIELD level ON challengeVote TYPE record<level>;
DEFINE FIELD updatedAt ON challengeVote TYPE datetime;
DEFINE INDEX challengeVoteOnce ON challengeVote FIELDS challenge, user UNIQUE;
DEFINE INDEX challengeVoteUser ON challengeVote FIELDS user;
DEFINE INDEX challengeVoteLevel ON challengeVote FIELDS level;
