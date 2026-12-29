-- Lists of levels that players put together

DEFINE TABLE playlist SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD owner ON playlist TYPE record<user> READONLY;
DEFINE FIELD title ON playlist TYPE string ASSERT string::len($value) >= 1 AND string::len($value) <= 60;
DEFINE FIELD description ON playlist TYPE string DEFAULT '' ASSERT string::len($value) <= 300;
DEFINE FIELD visibility ON playlist TYPE string ASSERT $value IN ['private', 'unlisted', 'public'];
DEFINE FIELD moderation ON playlist TYPE string DEFAULT 'visible' ASSERT $value IN ['visible', 'hidden', 'removed'];
-- In their order; may point to levels that are gone or not to be shown
DEFINE FIELD levels ON playlist TYPE array<record<level>> DEFAULT [] ASSERT array::len($value) <= 100;
DEFINE FIELD searchText ON playlist TYPE string;
DEFINE FIELD createdAt ON playlist TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD updatedAt ON playlist TYPE datetime;
DEFINE INDEX playlistOwner ON playlist FIELDS owner;
DEFINE INDEX playlistNewest ON playlist FIELDS visibility, moderation, updatedAt;
DEFINE INDEX playlistSearch ON playlist FIELDS searchText FULLTEXT ANALYZER levelText BM25;

-- The playlists an account sends to its headsets, its own and others'
DEFINE TABLE headsetPlaylist SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD owner ON headsetPlaylist TYPE record<user> READONLY;
DEFINE FIELD playlist ON headsetPlaylist TYPE record<playlist> READONLY;
DEFINE FIELD addedAt ON headsetPlaylist TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX headsetPlaylistOnce ON headsetPlaylist FIELDS owner, playlist UNIQUE;
DEFINE INDEX headsetPlaylistPlaylist ON headsetPlaylist FIELDS playlist;

DEFINE TABLE playlistReport SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD playlist ON playlistReport TYPE record<playlist>;
DEFINE FIELD playlistTitle ON playlistReport TYPE string;
DEFINE FIELD reporter ON playlistReport TYPE none | record<user>;
DEFINE FIELD contactAddress ON playlistReport TYPE none | string;
DEFINE FIELD reason ON playlistReport TYPE string ASSERT $value IN ['offensive', 'broken', 'spam', 'other'];
DEFINE FIELD details ON playlistReport TYPE string ASSERT string::len($value) <= 2000;
DEFINE FIELD status ON playlistReport TYPE string DEFAULT 'open' ASSERT $value IN ['open', 'resolved'];
DEFINE FIELD createdAt ON playlistReport TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD resolvedAt ON playlistReport TYPE none | datetime;
DEFINE FIELD outcome ON playlistReport TYPE none | string
	ASSERT $value = NONE OR $value IN ['dismissed', 'deleted', 'hidden', 'removed', 'visible'];
DEFINE FIELD decidedBy ON playlistReport TYPE none | string;
DEFINE INDEX playlistReportStatus ON playlistReport FIELDS status, createdAt;
DEFINE INDEX playlistReportResolved ON playlistReport FIELDS status, resolvedAt;
DEFINE INDEX playlistReportPlaylist ON playlistReport FIELDS playlist;
