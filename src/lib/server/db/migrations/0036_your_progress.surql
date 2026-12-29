-- When the player allowed showing them their progress; none without that
DEFINE FIELD progressAllowedAt ON rankingPlayer TYPE option<datetime>;
-- Notes and share of the cut points of each hand. Only kept for players who allowed their progress
DEFINE FIELD handResults ON play TYPE option<object> FLEXIBLE;
