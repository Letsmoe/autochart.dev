-- Earlier states of a level in progress: its charts, without the song and the cover
DEFINE TABLE progressVersion SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD level ON progressVersion TYPE record<levelInProgress> READONLY;
DEFINE FIELD owner ON progressVersion TYPE record<user> READONLY;
DEFINE FIELD name ON progressVersion TYPE none | string;
DEFINE FIELD reason ON progressVersion TYPE string ASSERT $value IN ['named', 'session', 'change', 'restore'];
DEFINE FIELD content ON progressVersion TYPE bytes;
DEFINE FIELD contentBytes ON progressVersion TYPE int;
-- Equal for versions that hold the same
DEFINE FIELD fingerprint ON progressVersion TYPE string;
DEFINE FIELD noteCount ON progressVersion TYPE int;
DEFINE FIELD createdAt ON progressVersion TYPE datetime;
DEFINE INDEX progressVersionLevel ON progressVersion FIELDS level;
DEFINE INDEX progressVersionOwner ON progressVersion FIELDS owner;

DEFINE EVENT levelInProgressVersionsDeleted ON levelInProgress WHEN $event = 'DELETE' THEN {
	DELETE progressVersion WHERE level = $before.id;
};
