-- What accounts did, for 90 days; never an address, a search or anything somebody wrote
DEFINE TABLE activity SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD user ON activity TYPE record<user>;
DEFINE FIELD action ON activity TYPE string;
DEFINE FIELD subjectKind ON activity TYPE option<string>
	ASSERT $value = NONE OR $value IN ['level', 'saber', 'shape'];
DEFINE FIELD subjectId ON activity TYPE option<string>;
DEFINE FIELD at ON activity TYPE datetime;
DEFINE INDEX activityUser ON activity FIELDS user, at;
DEFINE INDEX activityTime ON activity FIELDS at;

-- Accounts whose activity is not recorded because they objected
DEFINE TABLE activityObjection SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD user ON activityObjection TYPE record<user>;
DEFINE FIELD createdAt ON activityObjection TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX activityObjectionUser ON activityObjection FIELDS user UNIQUE;
