-- What accounts are working on in the editor. The browser makes up the record id.
DEFINE TABLE levelInProgress SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD owner ON levelInProgress TYPE record<user> READONLY;
-- Of the published level it was opened from
DEFINE FIELD publishedId ON levelInProgress TYPE none | string;
DEFINE FIELD songName ON levelInProgress TYPE string;
DEFINE FIELD songAuthorName ON levelInProgress TYPE string;
DEFINE FIELD difficulties ON levelInProgress TYPE array<object>;
DEFINE FIELD OVERWRITE difficulties.* ON levelInProgress TYPE object FLEXIBLE;
-- A zip of the level without its song
DEFINE FIELD content ON levelInProgress TYPE bytes;
-- A small JPEG for lists
DEFINE FIELD cover ON levelInProgress TYPE none | bytes;
-- Goes up with every change, so that two browsers cannot overwrite each other's work
DEFINE FIELD revision ON levelInProgress TYPE int;
DEFINE FIELD createdAt ON levelInProgress TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD updatedAt ON levelInProgress TYPE datetime;
DEFINE INDEX levelInProgressOwner ON levelInProgress FIELDS owner;
