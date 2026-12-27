DEFINE TABLE levelComment SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD level ON levelComment TYPE record<level> READONLY;
DEFINE FIELD author ON levelComment TYPE record<user> READONLY;
DEFINE FIELD text ON levelComment TYPE string ASSERT string::len($value) >= 1 AND string::len($value) <= 1000;
DEFINE FIELD createdAt ON levelComment TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX levelCommentNewest ON levelComment FIELDS level, createdAt;
DEFINE INDEX levelCommentAuthor ON levelComment FIELDS author;
