-- Headsets linked to an account, and the songs they fetch from it, see "Headsets" in docs/architecture.md

-- A code a headset shows, waiting to be entered on the site
DEFINE TABLE headsetLink SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD code ON headsetLink TYPE string READONLY;
DEFINE FIELD secretHash ON headsetLink TYPE string READONLY;
DEFINE FIELD owner ON headsetLink TYPE none | record<user>;
DEFINE FIELD expiresAt ON headsetLink TYPE datetime READONLY;
DEFINE INDEX headsetLinkCode ON headsetLink FIELDS code UNIQUE;
DEFINE INDEX headsetLinkSecret ON headsetLink FIELDS secretHash UNIQUE;

DEFINE TABLE headset SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD owner ON headset TYPE record<user> READONLY;
DEFINE FIELD tokenHash ON headset TYPE string READONLY;
DEFINE FIELD linkedAt ON headset TYPE datetime DEFAULT time::now() READONLY;
DEFINE FIELD lastSeenAt ON headset TYPE datetime DEFAULT time::now();
DEFINE INDEX headsetOwner ON headset FIELDS owner;
DEFINE INDEX headsetToken ON headset FIELDS tokenHash UNIQUE;

DEFINE TABLE headsetSong SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD owner ON headsetSong TYPE record<user> READONLY;
-- Without the extension, which follows from the content
DEFINE FIELD name ON headsetSong TYPE string ASSERT string::len($value) >= 1 AND string::len($value) <= 120;
DEFINE FIELD extension ON headsetSong TYPE string READONLY;
DEFINE FIELD fileHash ON headsetSong TYPE string READONLY;
DEFINE FIELD fileBytes ON headsetSong TYPE int READONLY;
-- To recognise it when a notice arrives later
DEFINE FIELD fingerprint ON headsetSong TYPE bytes READONLY;
DEFINE FIELD addedAt ON headsetSong TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX headsetSongFile ON headsetSong FIELDS owner, fileHash UNIQUE;
DEFINE INDEX headsetSongHash ON headsetSong FIELDS fileHash;
