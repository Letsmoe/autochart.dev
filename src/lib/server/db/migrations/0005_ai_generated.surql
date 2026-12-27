-- Whether the level carries the label for generated levels, see `src/lib/level/authorship.ts`
DEFINE FIELD aiGenerated ON level TYPE bool DEFAULT false;
UPDATE level SET aiGenerated = false WHERE aiGenerated = NONE;
