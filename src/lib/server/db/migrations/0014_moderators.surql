DEFINE FIELD OVERWRITE role ON user TYPE string DEFAULT 'user' ASSERT $value IN ['user', 'moderator', 'admin'];
-- What a moderator may do, see `shared/permissions.ts`
DEFINE FIELD permissions ON user TYPE none | array<string>;
