-- One record for two people, whoever asked; the pair is both ids in alphabetical order
DEFINE TABLE friendship SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD pair ON friendship TYPE string;
DEFINE FIELD requester ON friendship TYPE record<user>;
DEFINE FIELD addressee ON friendship TYPE record<user>;
-- Refused requests look open to who asked; withdrawn ones are kept so that asking again changes nothing
DEFINE FIELD state ON friendship TYPE string ASSERT $value IN ['open', 'friends', 'refused', 'withdrawn'];
DEFINE FIELD createdAt ON friendship TYPE datetime DEFAULT time::now();
DEFINE INDEX friendshipPair ON friendship FIELDS pair UNIQUE;
DEFINE INDEX friendshipRequester ON friendship FIELDS requester, state;
DEFINE INDEX friendshipAddressee ON friendship FIELDS addressee, state;

DEFINE TABLE playerBlock SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD blocker ON playerBlock TYPE record<user>;
DEFINE FIELD blocked ON playerBlock TYPE record<user>;
DEFINE FIELD createdAt ON playerBlock TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX playerBlockOnce ON playerBlock FIELDS blocker, blocked UNIQUE;
DEFINE INDEX playerBlockBlocked ON playerBlock FIELDS blocked;

-- Accounts that do not want to be suggested to others
DEFINE TABLE suggestionOptOut SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD user ON suggestionOptOut TYPE record<user>;
DEFINE INDEX suggestionOptOutUser ON suggestionOptOut FIELDS user UNIQUE;
