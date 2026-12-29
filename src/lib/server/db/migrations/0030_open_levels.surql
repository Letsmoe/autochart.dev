-- A level in progress that others may watch, see "Viewers" in docs/architecture.md. The record id is the one in
-- the address viewers get, which is not the id that mappers open the level with. It stays when viewing is
-- turned off, so that the address stays the same and what moderators decided is not forgotten.
DEFINE TABLE openLevel SCHEMAFULL PERMISSIONS NONE;
-- None once it was deleted after it had been published
DEFINE FIELD level ON openLevel TYPE none | record<levelInProgress>;
DEFINE FIELD owner ON openLevel TYPE record<user> READONLY;
DEFINE FIELD audience ON openLevel TYPE string DEFAULT 'nobody' ASSERT $value IN ['nobody', 'link', 'everybody'];
-- What the owner stated about the song, and which song that was. None while viewing is off
DEFINE FIELD songHash ON openLevel TYPE none | string;
DEFINE FIELD songLicence ON openLevel TYPE string DEFAULT '' ASSERT string::len($value) <= 20;
DEFINE FIELD songSource ON openLevel TYPE string DEFAULT '' ASSERT string::len($value) <= 500;
DEFINE FIELD openedAt ON openLevel TYPE none | datetime;
DEFINE FIELD moderation ON openLevel TYPE string DEFAULT 'visible' ASSERT $value IN ['visible', 'hidden', 'removed'];
DEFINE FIELD takenDown ON openLevel TYPE bool DEFAULT false;
DEFINE FIELD filesPurged ON openLevel TYPE bool DEFAULT false;
-- Where the address leads once the level is finished
DEFINE FIELD publishedLevel ON openLevel TYPE none | record<level>;
DEFINE INDEX openLevelOnce ON openLevel FIELDS level UNIQUE;
DEFINE INDEX openLevelAudience ON openLevel FIELDS audience, openedAt;
DEFINE INDEX openLevelSong ON openLevel FIELDS songHash;
DEFINE INDEX openLevelPublished ON openLevel FIELDS publishedLevel;

DEFINE TABLE openLevelReport SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD openLevel ON openLevelReport TYPE record<openLevel>;
DEFINE FIELD openLevelTitle ON openLevelReport TYPE string;
DEFINE FIELD reporter ON openLevelReport TYPE none | record<user>;
DEFINE FIELD contactAddress ON openLevelReport TYPE none | string;
DEFINE FIELD reason ON openLevelReport TYPE string ASSERT $value IN ['offensive', 'broken', 'spam', 'other'];
DEFINE FIELD details ON openLevelReport TYPE string ASSERT string::len($value) <= 2000;
DEFINE FIELD status ON openLevelReport TYPE string DEFAULT 'open' ASSERT $value IN ['open', 'resolved'];
DEFINE FIELD createdAt ON openLevelReport TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD resolvedAt ON openLevelReport TYPE none | datetime;
DEFINE FIELD outcome ON openLevelReport TYPE none | string
	ASSERT $value = NONE OR $value IN ['dismissed', 'deleted', 'hidden', 'removed', 'visible'];
DEFINE FIELD decidedBy ON openLevelReport TYPE none | string;
DEFINE INDEX openLevelReportStatus ON openLevelReport FIELDS status, createdAt;
DEFINE INDEX openLevelReportResolved ON openLevelReport FIELDS status, resolvedAt;
DEFINE INDEX openLevelReportLevel ON openLevelReport FIELDS openLevel;

DEFINE FIELD OVERWRITE subjectKind ON takedownNotice TYPE none | string
	ASSERT $value = NONE OR $value IN ['level', 'saber', 'shape', 'openLevel'];

-- What viewers and mappers say about a span of the song in one difficulty of a level in progress
DEFINE TABLE sectionComment SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD level ON sectionComment TYPE record<levelInProgress> READONLY;
DEFINE FIELD author ON sectionComment TYPE record<user> READONLY;
-- The comment that this one answers. Answers have no answers
DEFINE FIELD parent ON sectionComment TYPE none | record<sectionComment> READONLY;
-- Characteristic and name, like Standard/Expert, so that a comment outlives the difficulty
DEFINE FIELD difficulty ON sectionComment TYPE string READONLY ASSERT string::len($value) <= 100;
-- In seconds of the song, so that a comment keeps its place when the beats change
DEFINE FIELD startSeconds ON sectionComment TYPE number READONLY ASSERT $value >= 0;
DEFINE FIELD endSeconds ON sectionComment TYPE number READONLY ASSERT $value >= 0;
DEFINE FIELD text ON sectionComment TYPE string READONLY ASSERT string::len($value) >= 1 AND string::len($value) <= 1000;
DEFINE FIELD isDone ON sectionComment TYPE bool DEFAULT false;
-- Only the mappers of the level still see it
DEFINE FIELD isHidden ON sectionComment TYPE bool DEFAULT false;
DEFINE FIELD createdAt ON sectionComment TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX sectionCommentLevel ON sectionComment FIELDS level, createdAt;
DEFINE INDEX sectionCommentAuthor ON sectionComment FIELDS author;
DEFINE INDEX sectionCommentParent ON sectionComment FIELDS parent;

DEFINE EVENT sectionCommentDeleted ON sectionComment WHEN $event = 'DELETE' THEN {
	DELETE sectionComment WHERE parent = $before.id;
};

-- The address of a published level goes on leading to it
DEFINE EVENT openLevelEnded ON levelInProgress WHEN $event = 'DELETE' THEN {
	DELETE sectionComment WHERE level = $before.id;
	UPDATE openLevel SET level = NONE, audience = 'nobody', songHash = NONE, songLicence = '',
		songSource = '', openedAt = NONE WHERE level = $before.id AND publishedLevel != NONE;
	DELETE openLevel WHERE level = $before.id;
};

DEFINE EVENT openLevelOfPublished ON level WHEN $event = 'DELETE' THEN {
	DELETE openLevel WHERE publishedLevel = $before.id AND level = NONE;
	UPDATE openLevel SET publishedLevel = NONE WHERE publishedLevel = $before.id;
};

DEFINE EVENT openLevelDeleted ON openLevel WHEN $event = 'DELETE' THEN {
	UPDATE openLevelReport SET status = 'resolved', resolvedAt = time::now(), outcome = 'deleted'
		WHERE openLevel = $before.id AND status = 'open';
};
