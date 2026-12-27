-- How an account likes the editor. A record has the id of its user.
DEFINE TABLE editorSettings SCHEMAFULL PERMISSIONS NONE;
-- Keys by action, only for actions whose keys differ from the default
DEFINE FIELD hotkeys ON editorSettings TYPE object FLEXIBLE;
DEFINE FIELD updatedAt ON editorSettings TYPE datetime;
