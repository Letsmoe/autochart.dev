-- Who follows whom. Only the follower sees a single record; others learn the number of followers.
DEFINE TABLE follow SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD follower ON follow TYPE record<user>;
DEFINE FIELD followed ON follow TYPE record<user>;
DEFINE FIELD createdAt ON follow TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX followOnce ON follow FIELDS follower, followed UNIQUE;
DEFINE INDEX followFollowed ON follow FIELDS followed;

-- `actor` is who did it and `levels` what it is about. Further kinds add their value and fields here.
DEFINE TABLE notification SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD user ON notification TYPE record<user>;
DEFINE FIELD kind ON notification TYPE string ASSERT $value IN ['newLevel'];
DEFINE FIELD actor ON notification TYPE none | record<user>;
DEFINE FIELD levels ON notification TYPE array<record<level>> DEFAULT [];
DEFINE FIELD createdAt ON notification TYPE datetime;
-- When the last level joined it
DEFINE FIELD updatedAt ON notification TYPE datetime;
DEFINE FIELD readAt ON notification TYPE none | datetime;
DEFINE INDEX notificationUser ON notification FIELDS user;
DEFINE INDEX notificationActor ON notification FIELDS actor;
