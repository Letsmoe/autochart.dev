-- A play that its player dares others to beat; the id is the code in the link's address
DEFINE TABLE scoreLink SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD user ON scoreLink TYPE record<user>;
DEFINE FIELD play ON scoreLink TYPE record<play>;
DEFINE FIELD createdAt ON scoreLink TYPE datetime DEFAULT time::now() READONLY;
DEFINE INDEX scoreLinkPlay ON scoreLink FIELDS play UNIQUE;
DEFINE INDEX scoreLinkUser ON scoreLink FIELDS user;

-- The last link an account sent to its headsets; the id is that of the account
DEFINE TABLE scoreLinkSend SCHEMAFULL PERMISSIONS NONE;
DEFINE FIELD user ON scoreLinkSend TYPE record<user>;
DEFINE FIELD link ON scoreLinkSend TYPE record<scoreLink>;
DEFINE FIELD sentAt ON scoreLinkSend TYPE datetime;
DEFINE INDEX scoreLinkSendLink ON scoreLinkSend FIELDS link;
DEFINE INDEX scoreLinkSendTime ON scoreLinkSend FIELDS sentAt;
