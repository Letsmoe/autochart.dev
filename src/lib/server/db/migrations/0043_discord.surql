-- The Discord account somebody linked so that friends can write to them; the id is that of the user
DEFINE TABLE discordLink SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD user ON discordLink TYPE record<user>;
DEFINE FIELD discordId ON discordLink TYPE string ASSERT string::len($value) <= 30;
DEFINE FIELD username ON discordLink TYPE string ASSERT string::len($value) <= 40;
DEFINE FIELD linkedAt ON discordLink TYPE datetime DEFAULT time::now();
