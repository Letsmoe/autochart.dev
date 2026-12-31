-- The ids of the sabers, shared stages, shapes and patterns in a level's files. NONE until somebody looked, see `levelUses.ts`
DEFINE FIELD usedSabers ON level TYPE none | array<string>;
DEFINE FIELD usedStages ON level TYPE none | array<string>;
DEFINE FIELD usedShapes ON level TYPE none | array<string>;
DEFINE FIELD usedPatterns ON level TYPE none | array<string>;
DEFINE INDEX levelUsedSabers ON level FIELDS usedSabers;
DEFINE INDEX levelUsedStages ON level FIELDS usedStages;
DEFINE INDEX levelUsedShapes ON level FIELDS usedShapes;
DEFINE INDEX levelUsedPatterns ON level FIELDS usedPatterns;

-- The id of the shared pattern that an adopted one is a copy of; it may be deleted by now
DEFINE FIELD adoptedFrom ON pattern TYPE none | string;
FOR $copy IN (SELECT id, contentHash FROM pattern WHERE isAdopted = true) {
	LET $originals = (SELECT VALUE record::id(id) FROM pattern
		WHERE contentHash = $copy.contentHash AND isAdopted = false AND isPublic = true LIMIT 1);
	UPDATE $copy.id SET adoptedFrom = $originals[0];
};
