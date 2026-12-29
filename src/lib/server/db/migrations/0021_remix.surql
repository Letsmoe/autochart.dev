-- Whether others may remix the level; none without the owner's consent
DEFINE FIELD remixAllowed ON level TYPE option<bool>;
-- The level this one is a remix of, which may be deleted by now
DEFINE FIELD remixOf ON level TYPE option<record<level>>;
DEFINE INDEX levelRemixOf ON level FIELDS remixOf;

-- Written by the server when somebody starts a remix, so that publishing can tell where a level came from
DEFINE TABLE remixSource SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD owner ON remixSource TYPE record<user> READONLY;
DEFINE FIELD original ON remixSource TYPE record<level> READONLY;
-- The level in progress that the copy became
DEFINE FIELD progressId ON remixSource TYPE string;
DEFINE FIELD songHash ON remixSource TYPE string;
DEFINE FIELD aiGenerated ON remixSource TYPE bool;
-- Per difficulty the copied objects, moments and shapes by turns, see `src/lib/level/authorship.ts`
DEFINE FIELD charts ON remixSource TYPE array<array<int>>;
DEFINE INDEX remixSourceOwner ON remixSource FIELDS owner;
