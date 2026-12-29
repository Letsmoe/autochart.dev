-- Note patterns players save, share and report. They hold no song.

DEFINE TABLE pattern SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD owner ON pattern TYPE record<user> READONLY;
DEFINE FIELD name ON pattern TYPE string ASSERT string::len($value) >= 1 AND string::len($value) <= 40;
DEFINE FIELD tags ON pattern TYPE array<string> ASSERT array::len($value) <= 3;
-- The objects as JSON, see `shared/patterns.ts`
DEFINE FIELD content ON pattern TYPE string ASSERT string::len($value) <= 100000;
-- Of the objects without who made them, to tell a removed pattern when it is shared again
DEFINE FIELD contentHash ON pattern TYPE string;
DEFINE FIELD isPublic ON pattern TYPE bool DEFAULT false;
DEFINE FIELD isAdopted ON pattern TYPE bool DEFAULT false;
DEFINE FIELD moderation ON pattern TYPE string DEFAULT 'visible' ASSERT $value IN ['visible', 'hidden', 'removed'];
DEFINE FIELD searchText ON pattern TYPE string;
DEFINE FIELD createdAt ON pattern TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD publishedAt ON pattern TYPE none | datetime;
DEFINE INDEX patternOwner ON pattern FIELDS owner;
DEFINE INDEX patternNewest ON pattern FIELDS isPublic, moderation, publishedAt;
DEFINE INDEX patternContent ON pattern FIELDS contentHash;
DEFINE INDEX patternSearch ON pattern FIELDS searchText FULLTEXT ANALYZER levelText BM25;

DEFINE TABLE patternReport SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD pattern ON patternReport TYPE record<pattern>;
DEFINE FIELD patternTitle ON patternReport TYPE string;
DEFINE FIELD reporter ON patternReport TYPE none | record<user>;
DEFINE FIELD contactAddress ON patternReport TYPE none | string;
DEFINE FIELD reason ON patternReport TYPE string ASSERT $value IN ['offensive', 'broken', 'spam', 'other'];
DEFINE FIELD details ON patternReport TYPE string ASSERT string::len($value) <= 2000;
DEFINE FIELD status ON patternReport TYPE string DEFAULT 'open' ASSERT $value IN ['open', 'resolved'];
DEFINE FIELD createdAt ON patternReport TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD resolvedAt ON patternReport TYPE none | datetime;
DEFINE FIELD outcome ON patternReport TYPE none | string;
DEFINE FIELD decidedBy ON patternReport TYPE none | string;
DEFINE INDEX patternReportStatus ON patternReport FIELDS status, createdAt;
DEFINE INDEX patternReportResolved ON patternReport FIELDS status, resolvedAt;
DEFINE INDEX patternReportPattern ON patternReport FIELDS pattern;
