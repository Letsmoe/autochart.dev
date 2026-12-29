-- Stages players save from the editor, share and report. They hold no song.

DEFINE TABLE stage SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD owner ON stage TYPE record<user> READONLY;
DEFINE FIELD name ON stage TYPE string ASSERT string::len($value) >= 1 AND string::len($value) <= 40;
DEFINE FIELD environmentName ON stage TYPE string READONLY;
-- As JSON, see `stages/stageContent.ts`
DEFINE FIELD content ON stage TYPE string READONLY ASSERT string::len($value) <= 500000;
-- Of the content without its ids, to tell a removed stage when it is shared again
DEFINE FIELD contentHash ON stage TYPE string READONLY;
-- Of the content, the picture and the uploaded shapes, for the storage limit
DEFINE FIELD contentBytes ON stage TYPE int READONLY;
DEFINE FIELD isPublic ON stage TYPE bool DEFAULT false;
DEFINE FIELD moderation ON stage TYPE string DEFAULT 'visible' ASSERT $value IN ['visible', 'hidden', 'removed'];
DEFINE FIELD searchText ON stage TYPE string;
DEFINE FIELD createdAt ON stage TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD publishedAt ON stage TYPE none | datetime;
DEFINE INDEX stageOwner ON stage FIELDS owner;
DEFINE INDEX stageNewest ON stage FIELDS isPublic, moderation, publishedAt;
DEFINE INDEX stageContent ON stage FIELDS contentHash;
DEFINE INDEX stageSearch ON stage FIELDS searchText FULLTEXT ANALYZER levelText BM25;

-- Apart, so that lists do not read them; written anew by the server from what was uploaded
DEFINE TABLE stagePicture SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD image ON stagePicture TYPE bytes;

DEFINE TABLE stageReport SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD stage ON stageReport TYPE record<stage>;
DEFINE FIELD stageTitle ON stageReport TYPE string;
DEFINE FIELD reporter ON stageReport TYPE none | record<user>;
DEFINE FIELD contactAddress ON stageReport TYPE none | string;
DEFINE FIELD reason ON stageReport TYPE string ASSERT $value IN ['offensive', 'broken', 'spam', 'other'];
DEFINE FIELD details ON stageReport TYPE string ASSERT string::len($value) <= 2000;
DEFINE FIELD status ON stageReport TYPE string DEFAULT 'open' ASSERT $value IN ['open', 'resolved'];
DEFINE FIELD createdAt ON stageReport TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD resolvedAt ON stageReport TYPE none | datetime;
DEFINE FIELD outcome ON stageReport TYPE none | string;
DEFINE FIELD decidedBy ON stageReport TYPE none | string;
DEFINE INDEX stageReportStatus ON stageReport FIELDS status, createdAt;
DEFINE INDEX stageReportResolved ON stageReport FIELDS status, resolvedAt;
DEFINE INDEX stageReportStage ON stageReport FIELDS stage;

-- Who made the shared stages a level uses
DEFINE FIELD stageMakers ON level TYPE none | array<record<user>>;
