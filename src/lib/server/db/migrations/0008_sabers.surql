-- Sabers players publish, and what reports and copyright notices need to be about them as well.

DEFINE TABLE saber SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD owner ON saber TYPE record<user> READONLY;
DEFINE FIELD title ON saber TYPE string ASSERT string::len($value) >= 1 AND string::len($value) <= 60;
DEFINE FIELD description ON saber TYPE string ASSERT string::len($value) <= 1000;
DEFINE FIELD visibility ON saber TYPE string ASSERT $value IN ['draft', 'unlisted', 'public'];
DEFINE FIELD moderation ON saber TYPE string DEFAULT 'visible' ASSERT $value IN ['visible', 'hidden', 'removed'];
DEFINE FIELD takenDown ON saber TYPE bool DEFAULT false;
DEFINE FIELD filesPurged ON saber TYPE bool DEFAULT false;
-- Of the file in the site's own format; the uploaded one is not kept
DEFINE FIELD modelHash ON saber TYPE string READONLY;
DEFINE FIELD modelSize ON saber TYPE int READONLY;
DEFINE FIELD triangles ON saber TYPE int READONLY;
-- Which words the maker agreed to, see `shared/saberLicence.ts`, and when
DEFINE FIELD licenceVersion ON saber TYPE string READONLY;
DEFINE FIELD licenceAcceptedAt ON saber TYPE datetime READONLY;
DEFINE FIELD searchText ON saber TYPE string;
DEFINE FIELD downloadCount ON saber TYPE int DEFAULT 0;
DEFINE FIELD createdAt ON saber TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD updatedAt ON saber TYPE datetime;
DEFINE FIELD publishedAt ON saber TYPE none | datetime;
DEFINE INDEX saberOwner ON saber FIELDS owner;
DEFINE INDEX saberNewest ON saber FIELDS visibility, moderation, publishedAt;
DEFINE INDEX saberModel ON saber FIELDS modelHash;
DEFINE INDEX saberSearch ON saber FIELDS searchText FULLTEXT ANALYZER levelText BM25;

DEFINE TABLE saberReport SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD saber ON saberReport TYPE record<saber>;
DEFINE FIELD saberTitle ON saberReport TYPE string;
DEFINE FIELD reporter ON saberReport TYPE none | record<user>;
DEFINE FIELD contactAddress ON saberReport TYPE none | string;
DEFINE FIELD reason ON saberReport TYPE string ASSERT $value IN ['offensive', 'broken', 'spam', 'other'];
DEFINE FIELD details ON saberReport TYPE string ASSERT string::len($value) <= 2000;
DEFINE FIELD status ON saberReport TYPE string DEFAULT 'open' ASSERT $value IN ['open', 'resolved'];
DEFINE FIELD createdAt ON saberReport TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD resolvedAt ON saberReport TYPE none | datetime;
DEFINE INDEX saberReportStatus ON saberReport FIELDS status, createdAt;
DEFINE INDEX saberReportSaber ON saberReport FIELDS saber;

-- `levelId` and `levelTitle` name the saber if the notice is about one. NONE stands for a level.
DEFINE FIELD subjectKind ON takedownNotice TYPE none | string ASSERT $value = NONE OR $value IN ['level', 'saber'];
-- Of the saber when the notice arrived, so deleting it changes nothing
DEFINE FIELD modelHash ON takedownNotice TYPE none | string;
DEFINE INDEX takedownModel ON takedownNotice FIELDS modelHash;

-- As for levels, see 0002_file_purges.surql
DEFINE EVENT saberFileRetired ON saber
	WHEN $before.visibility != 'draft' AND ($event = 'DELETE' OR ($event = 'UPDATE' AND (
		$before.visibility != $after.visibility
		OR $before.moderation != $after.moderation
		OR $before.takenDown != $after.takenDown
		OR $before.filesPurged != $after.filesPurged
	)))
	THEN {
		CREATE outbox SET kind = 'purge', createdAt = time::now(),
			payload = { files: [$before.modelHash + '.saber'] };
	};

DEFINE EVENT ownerOfSabersSuspended ON user
	WHEN $event = 'UPDATE' AND $after.suspended AND !$before.suspended
	THEN {
		FOR $saber IN (SELECT modelHash FROM saber WHERE owner = $after.id AND visibility != 'draft') {
			CREATE outbox SET kind = 'purge', createdAt = time::now(),
				payload = { files: [$saber.modelHash + '.saber'] };
		};
	};
