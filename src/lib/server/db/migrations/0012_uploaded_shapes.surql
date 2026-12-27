-- Shapes for light shows are uploaded, listed, reported and taken down exactly like sabers, so they are kept with them.

DEFINE FIELD kind ON saber TYPE string DEFAULT 'saber' ASSERT $value IN ['saber', 'shape'];
UPDATE saber SET kind = 'saber' WHERE kind = NONE;
DEFINE INDEX saberKind ON saber FIELDS kind, visibility, moderation, publishedAt;

-- NONE stands for a saber
DEFINE FIELD kind ON saberReport TYPE none | string ASSERT $value = NONE OR $value IN ['saber', 'shape'];

DEFINE FIELD OVERWRITE subjectKind ON takedownNotice TYPE none | string
	ASSERT $value = NONE OR $value IN ['level', 'saber', 'shape'];

-- The address of a model's file ends in its kind
DEFINE EVENT OVERWRITE saberFileRetired ON saber
	WHEN $before.visibility != 'draft' AND ($event = 'DELETE' OR ($event = 'UPDATE' AND (
		$before.visibility != $after.visibility
		OR $before.moderation != $after.moderation
		OR $before.takenDown != $after.takenDown
		OR $before.filesPurged != $after.filesPurged
	)))
	THEN {
		CREATE outbox SET kind = 'purge', createdAt = time::now(),
			payload = { files: [$before.modelHash + '.' + $before.kind] };
	};

DEFINE EVENT OVERWRITE ownerOfSabersSuspended ON user
	WHEN $event = 'UPDATE' AND $after.suspended AND !$before.suspended
	THEN {
		FOR $saber IN (SELECT modelHash, kind FROM saber
			WHERE owner = $after.id AND visibility != 'draft') {
			CREATE outbox SET kind = 'purge', createdAt = time::now(),
				payload = { files: [$saber.modelHash + '.' + $saber.kind] };
		};
	};
