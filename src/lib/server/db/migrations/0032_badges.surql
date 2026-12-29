-- Badges accounts have earned, see `server/badges/badgeService.ts`. The id is the account's and the badge's.

DEFINE TABLE badge SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD user ON badge TYPE record<user> READONLY;
DEFINE FIELD badge ON badge TYPE string READONLY;
-- Whether the account has been told
DEFINE FIELD isSeen ON badge TYPE bool DEFAULT false;
DEFINE FIELD earnedAt ON badge TYPE datetime DEFAULT time::now() READONLY;
-- Since when the reason is gone; such a badge is not shown
DEFINE FIELD lostAt ON badge TYPE none | datetime;
DEFINE INDEX badgeOfUser ON badge FIELDS user, badge UNIQUE;

-- Who does not show badges to others; the id is the account's
DEFINE TABLE badgeSetting SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD user ON badgeSetting TYPE record<user>;
DEFINE FIELD isHidden ON badgeSetting TYPE bool DEFAULT false;
