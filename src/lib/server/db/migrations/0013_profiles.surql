-- What players show about themselves, see "Profiles" in docs/architecture.md. An account without a record
-- has chosen nothing. The record id is the account's.

DEFINE TABLE profile SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD owner ON profile TYPE record<user>;
DEFINE FIELD bio ON profile TYPE string DEFAULT '' ASSERT string::len($value) <= 300;
-- Of the square picture in the storage
DEFINE FIELD pictureHash ON profile TYPE none | string;
DEFINE FIELD color ON profile TYPE string DEFAULT '' ASSERT string::len($value) <= 7;
DEFINE FIELD stage ON profile TYPE string DEFAULT '' ASSERT string::len($value) <= 60;
-- May point to a level that is not public any more or gone
DEFINE FIELD favouriteLevel ON profile TYPE none | record<level>;
DEFINE FIELD saberSource ON profile TYPE none | string ASSERT $value = NONE OR $value IN ['own', 'published'];
DEFINE FIELD saberId ON profile TYPE none | string;
-- The player does not want to be featured
DEFINE FIELD featuredOptOut ON profile TYPE bool DEFAULT false;
-- A moderator keeps the player off the featured ones
DEFINE FIELD featuredHidden ON profile TYPE bool DEFAULT false;
DEFINE INDEX profilePicture ON profile FIELDS pictureHash;

DEFINE TABLE profileReport SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD account ON profileReport TYPE record<user>;
DEFINE FIELD accountTitle ON profileReport TYPE string;
DEFINE FIELD reporter ON profileReport TYPE none | record<user>;
DEFINE FIELD contactAddress ON profileReport TYPE none | string;
DEFINE FIELD reason ON profileReport TYPE string ASSERT $value IN ['offensive', 'broken', 'spam', 'other'];
DEFINE FIELD details ON profileReport TYPE string ASSERT string::len($value) <= 2000;
DEFINE FIELD status ON profileReport TYPE string DEFAULT 'open' ASSERT $value IN ['open', 'resolved'];
DEFINE FIELD createdAt ON profileReport TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD resolvedAt ON profileReport TYPE none | datetime;
DEFINE FIELD outcome ON profileReport TYPE none | string
	ASSERT $value = NONE OR $value IN ['dismissed', 'deleted', 'pictureRemoved', 'bioRemoved'];
DEFINE FIELD decidedBy ON profileReport TYPE none | string;
DEFINE INDEX profileReportStatus ON profileReport FIELDS status, createdAt;
DEFINE INDEX profileReportResolved ON profileReport FIELDS status, resolvedAt;
DEFINE INDEX profileReportAccount ON profileReport FIELDS account;

-- Featured players are picked from the ratings of the past days
DEFINE INDEX levelRatingTime ON levelRating FIELDS updatedAt;

-- As for levels, see 0002_file_purges.surql
DEFINE EVENT profilePictureRetired ON profile
	WHEN $before.pictureHash != NONE AND ($event = 'DELETE' OR
		($event = 'UPDATE' AND $before.pictureHash != $after.pictureHash))
	THEN {
		CREATE outbox SET kind = 'purge', createdAt = time::now(),
			payload = { files: [$before.pictureHash + '.webp'] };
	};

DEFINE EVENT ownerOfProfileSuspended ON user
	WHEN $event = 'UPDATE' AND $after.suspended AND !$before.suspended
	THEN {
		FOR $profile IN (SELECT pictureHash FROM profile WHERE owner = $after.id AND pictureHash != NONE) {
			CREATE outbox SET kind = 'purge', createdAt = time::now(),
				payload = { files: [$profile.pictureHash + '.webp'] };
		};
	};
