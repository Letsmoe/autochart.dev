-- A level in progress that several people edit. It has the id of the level
DEFINE TABLE sharedLevel SCHEMAFULL PERMISSIONS NONE;
-- Whoever has the link may join. Without one, only friends of the owner can be added
DEFINE FIELD inviteToken ON sharedLevel TYPE none | string;
-- The level with the ids of its objects, as compressed JSON. The changes since are in sharedLevelChange
DEFINE FIELD snapshot ON sharedLevel TYPE bytes;
DEFINE FIELD revision ON sharedLevel TYPE int DEFAULT 0;
-- The last revision that was written into the level in progress
DEFINE FIELD savedRevision ON sharedLevel TYPE int DEFAULT 0;
-- By browser tab, the last change that was taken over, so that none is taken over twice
DEFINE FIELD handled ON sharedLevel TYPE object FLEXIBLE DEFAULT {};
-- Changes of the beat grid, for work that was done without a connection meanwhile
DEFINE FIELD tempoChanges ON sharedLevel TYPE array<object> DEFAULT [];
DEFINE FIELD OVERWRITE tempoChanges.* ON sharedLevel TYPE object FLEXIBLE;
DEFINE FIELD createdAt ON sharedLevel TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX sharedLevelInvite ON sharedLevel FIELDS inviteToken UNIQUE;

-- Who else may edit it. The owner is not among them
DEFINE TABLE sharedLevelMember SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD level ON sharedLevelMember TYPE record<levelInProgress> READONLY;
DEFINE FIELD user ON sharedLevelMember TYPE record<user> READONLY;
-- Whether they agree to be named as a mapper when the level is published
DEFINE FIELD isCredited ON sharedLevelMember TYPE bool DEFAULT false;
DEFINE FIELD joinedAt ON sharedLevelMember TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX sharedLevelMemberOnce ON sharedLevelMember FIELDS level, user UNIQUE;
DEFINE INDEX sharedLevelMemberUser ON sharedLevelMember FIELDS user;

-- What was changed since the snapshot. Names the browser tab by a random id, not the account
DEFINE TABLE sharedLevelChange SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD level ON sharedLevelChange TYPE record<levelInProgress> READONLY;
DEFINE FIELD revision ON sharedLevelChange TYPE int READONLY;
DEFINE FIELD client ON sharedLevelChange TYPE string READONLY;
DEFINE FIELD sequence ON sharedLevelChange TYPE int READONLY;
DEFINE FIELD operations ON sharedLevelChange TYPE string READONLY;
DEFINE INDEX sharedLevelChangeOnce ON sharedLevelChange FIELDS level, revision UNIQUE;

DEFINE EVENT levelInProgressDeleted ON levelInProgress WHEN $event = 'DELETE' THEN {
	DELETE type::record('sharedLevel', record::id($before.id));
	DELETE sharedLevelMember WHERE level = $before.id;
	DELETE sharedLevelChange WHERE level = $before.id;
};

-- Those who worked on a published level with its owner and want to be named
DEFINE FIELD mappers ON level TYPE none | array<record<user>>;
