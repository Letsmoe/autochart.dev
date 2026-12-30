-- Messages of the site and its moderators to one account. They have no `actor`.
DEFINE FIELD OVERWRITE kind ON notification TYPE string ASSERT $value IN ['newLevel', 'message'];
DEFINE FIELD title ON notification TYPE none | string;
DEFINE FIELD text ON notification TYPE none | string;
DEFINE FIELD link ON notification TYPE none | object;
DEFINE FIELD link.label ON notification TYPE none | string;
DEFINE FIELD link.path ON notification TYPE none | string;
