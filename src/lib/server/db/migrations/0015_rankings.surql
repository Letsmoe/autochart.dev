-- One difficulty of one version of a level, see docs/rankings.md
DEFINE TABLE chart SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD level ON chart TYPE record<level>;
DEFINE FIELD author ON chart TYPE record<user>;
DEFINE FIELD versionNumber ON chart TYPE int;
DEFINE FIELD archiveHash ON chart TYPE string;
DEFINE FIELD characteristic ON chart TYPE string;
DEFINE FIELD difficulty ON chart TYPE string;
DEFINE FIELD stars ON chart TYPE number;
DEFINE FIELD starsVersion ON chart TYPE int;
DEFINE FIELD noteCount ON chart TYPE int;
DEFINE FIELD playedSeconds ON chart TYPE number;
DEFINE FIELD maxScore ON chart TYPE int;
DEFINE FIELD playerCount ON chart TYPE int DEFAULT 0;
DEFINE FIELD isRanked ON chart TYPE bool DEFAULT false;
DEFINE FIELD verification ON chart TYPE option<string>
	ASSERT $value = NONE OR $value IN ['waiting', 'postponed', 'confirmed', 'rejected'];
DEFINE INDEX chartOfVersion ON chart FIELDS level, versionNumber, characteristic, difficulty UNIQUE;
DEFINE INDEX chartArchive ON chart FIELDS archiveHash;
DEFINE INDEX chartStarsVersion ON chart FIELDS starsVersion;
DEFINE INDEX chartMostPlayed ON chart FIELDS isRanked, playerCount;

-- Only who has agreed has a record; its id is the id of the account
DEFINE TABLE rankingPlayer SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD user ON rankingPlayer TYPE record<user>;
DEFINE FIELD consentedAt ON rankingPlayer TYPE datetime;
DEFINE FIELD consentVersion ON rankingPlayer TYPE int;
DEFINE FIELD country ON rankingPlayer TYPE option<string>
	ASSERT $value = NONE OR $value = /^[A-Z]{2}$/;
DEFINE FIELD excluded ON rankingPlayer TYPE bool DEFAULT false;
DEFINE FIELD groove ON rankingPlayer TYPE number DEFAULT 0;
DEFINE FIELD countingPlays ON rankingPlayer TYPE int DEFAULT 0;
DEFINE FIELD playedUntil ON rankingPlayer TYPE option<datetime>;
DEFINE INDEX rankingPlayerUser ON rankingPlayer FIELDS user UNIQUE;
DEFINE INDEX rankingPlayerGroove ON rankingPlayer FIELDS excluded, groove;
DEFINE INDEX rankingPlayerCountry ON rankingPlayer FIELDS excluded, country, groove;

-- Outlives a withdrawn consent, or agreeing again would undo an exclusion
DEFINE TABLE rankingExclusion SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD user ON rankingExclusion TYPE record<user>;
DEFINE FIELD createdAt ON rankingExclusion TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX rankingExclusionUser ON rankingExclusion FIELDS user UNIQUE;

DEFINE TABLE playTicket SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD user ON playTicket TYPE record<user>;
DEFINE FIELD headsetId ON playTicket TYPE string;
DEFINE FIELD issuedAt ON playTicket TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX playTicketUser ON playTicket FIELDS user;
DEFINE INDEX playTicketTime ON playTicket FIELDS issuedAt;

DEFINE TABLE play SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD chart ON play TYPE record<chart>;
DEFINE FIELD level ON play TYPE record<level>;
DEFINE FIELD user ON play TYPE record<user>;
DEFINE FIELD score ON play TYPE int;
DEFINE FIELD accuracy ON play TYPE number;
DEFINE FIELD missCount ON play TYPE int;
DEFINE FIELD maxCombo ON play TYPE int;
DEFINE FIELD groove ON play TYPE number DEFAULT 0;
-- The best one of its player on the chart that is not removed
DEFINE FIELD isBest ON play TYPE bool DEFAULT false;
-- The best one that is not waiting either
DEFINE FIELD isCounting ON play TYPE bool DEFAULT false;
DEFINE FIELD verification ON play TYPE option<string>
	ASSERT $value = NONE OR $value IN ['waiting', 'postponed', 'confirmed', 'rejected'];
DEFINE FIELD flags ON play TYPE array<string> DEFAULT [];
DEFINE FIELD measures ON play TYPE object FLEXIBLE DEFAULT {};
DEFINE FIELD recording ON play TYPE option<string>;
DEFINE FIELD recordingBytes ON play TYPE int DEFAULT 0;
DEFINE FIELD movementHash ON play TYPE string;
-- Where the sabers were at some moments, to find near copies
DEFINE FIELD signature ON play TYPE array<int> DEFAULT [];
DEFINE FIELD receivedAt ON play TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX playMovement ON play FIELDS movementHash UNIQUE;
DEFINE INDEX playBoard ON play FIELDS chart, isBest, score;
DEFINE INDEX playOfUser ON play FIELDS user, isCounting, groove;
DEFINE INDEX playOfUserOnChart ON play FIELDS user, chart;
DEFINE INDEX playLevel ON play FIELDS level;
DEFINE INDEX playRecording ON play FIELDS recording;

-- What a person has to look at; the id is made of the kind and the subject, so nothing is listed twice
DEFINE TABLE verificationEntry SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD kind ON verificationEntry TYPE string ASSERT $value IN ['chart', 'play'];
DEFINE FIELD subject ON verificationEntry TYPE record<chart | play>;
DEFINE FIELD reasons ON verificationEntry TYPE array<string>;
DEFINE FIELD state ON verificationEntry TYPE string DEFAULT 'waiting'
	ASSERT $value IN ['waiting', 'postponed', 'confirmed', 'rejected'];
-- The stars of the chart when it was decided
DEFINE FIELD decidedStars ON verificationEntry TYPE option<number>;
DEFINE FIELD decidedBy ON verificationEntry TYPE option<string>;
DEFINE FIELD decidedAt ON verificationEntry TYPE option<datetime>;
DEFINE FIELD note ON verificationEntry TYPE option<string>;
DEFINE FIELD createdAt ON verificationEntry TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX verificationQueue ON verificationEntry FIELDS state, kind, createdAt;
DEFINE INDEX verificationSubject ON verificationEntry FIELDS subject UNIQUE;

DEFINE TABLE playReport SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD play ON playReport TYPE record<play>;
DEFINE FIELD reporter ON playReport TYPE option<record<user>>;
DEFINE FIELD text ON playReport TYPE string;
DEFINE FIELD createdAt ON playReport TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX playReportOnce ON playReport FIELDS play, reporter UNIQUE;
DEFINE INDEX playReportReporter ON playReport FIELDS reporter;
