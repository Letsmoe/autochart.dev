-- When the player allowed counting their misses for the makers of levels; none without that
DEFINE FIELD hintsAllowedAt ON rankingPlayer TYPE option<datetime>;
-- One byte per note of the chart in the order of time: 0 not played, 1 hit, 2 missed. Only kept for players
-- who allowed it and for plays of the player's own level
DEFINE FIELD noteResults ON play TYPE option<bytes>;
