-- The song of an unfinished level: a file in the storage, by the hash of its content
DEFINE FIELD songHash ON levelInProgress TYPE none | string;
DEFINE FIELD songBytes ON levelInProgress TYPE int DEFAULT 0;
DEFINE INDEX levelInProgressSong ON levelInProgress FIELDS songHash;
