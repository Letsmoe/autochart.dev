-- How a report was settled and by whom, for the history on the admin's page

DEFINE FIELD outcome ON report TYPE none | string
	ASSERT $value = NONE OR $value IN ['dismissed', 'hidden', 'removed', 'visible', 'deleted'];
DEFINE FIELD decidedBy ON report TYPE none | string;
DEFINE INDEX reportResolved ON report FIELDS status, resolvedAt;

DEFINE FIELD outcome ON saberReport TYPE none | string
	ASSERT $value = NONE OR $value IN ['dismissed', 'hidden', 'removed', 'visible', 'deleted'];
DEFINE FIELD decidedBy ON saberReport TYPE none | string;
DEFINE INDEX saberReportResolved ON saberReport FIELDS status, resolvedAt;
