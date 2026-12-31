-- Which revision of a level in progress a headset fetched or sent last
DEFINE TABLE headsetCopy SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD headset ON headsetCopy TYPE record<headset> READONLY;
DEFINE FIELD level ON headsetCopy TYPE record<levelInProgress> READONLY;
DEFINE FIELD revision ON headsetCopy TYPE int;
DEFINE FIELD syncedAt ON headsetCopy TYPE datetime;
DEFINE INDEX headsetCopyOnce ON headsetCopy FIELDS headset, level UNIQUE;
DEFINE INDEX headsetCopyLevel ON headsetCopy FIELDS level;

DEFINE EVENT headsetCopiesDeleted ON headset WHEN $event = 'DELETE' THEN {
	DELETE headsetCopy WHERE headset = $before.id;
};
DEFINE EVENT levelInProgressCopiesDeleted ON levelInProgress WHEN $event = 'DELETE' THEN {
	DELETE headsetCopy WHERE level = $before.id;
};

-- A headset does not fetch the same revision twice, so what it has from before is taken from when it was seen
FOR $headset IN (SELECT id, owner, lastSeenAt FROM headset) {
	FOR $level IN (
		SELECT id, revision FROM levelInProgress
			WHERE owner = $headset.owner AND songHash != NONE AND updatedAt < $headset.lastSeenAt
	) {
		CREATE type::record('headsetCopy', [record::id($headset.id), record::id($level.id)]) CONTENT {
			headset: $headset.id,
			level: $level.id,
			revision: $level.revision,
			syncedAt: $headset.lastSeenAt
		};
	};
};
