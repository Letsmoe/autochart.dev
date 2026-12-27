-- A published file may be in Cloudflare's cache. Whatever ends its publication queues the purge in
-- the same transaction, so no caller can forget it. Files a level had before were purged when they
-- were replaced.

DEFINE FUNCTION fn::publishedFiles($archiveHash: string, $coverHash: none | string) {
	IF $coverHash = NONE { RETURN [$archiveHash + '.zip'] };
	RETURN [$archiveHash + '.zip', $coverHash + '.jpg'];
};

DEFINE EVENT levelFilesRetired ON level
	WHEN $before.visibility != 'draft' AND ($event = 'DELETE' OR ($event = 'UPDATE' AND (
		$before.archiveHash != $after.archiveHash
		OR $before.visibility != $after.visibility
		OR $before.moderation != $after.moderation
		OR $before.takenDown != $after.takenDown
		OR $before.filesPurged != $after.filesPurged
	)))
	THEN {
		CREATE outbox SET kind = 'purge', createdAt = time::now(),
			payload = { files: fn::publishedFiles($before.archiveHash, $before.coverHash) };
	};

DEFINE EVENT ownerSuspended ON user
	WHEN $event = 'UPDATE' AND $after.suspended AND !$before.suspended
	THEN {
		FOR $level IN (SELECT archiveHash, coverHash FROM level
			WHERE owner = $after.id AND visibility != 'draft') {
			CREATE outbox SET kind = 'purge', createdAt = time::now(),
				payload = { files: fn::publishedFiles($level.archiveHash, $level.coverHash) };
		};
	};
