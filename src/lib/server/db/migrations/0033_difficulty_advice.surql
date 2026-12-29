-- When the player switched on suggestions from their own plays; none without that
DEFINE FIELD difficultyAllowedAt ON rankingPlayer TYPE option<datetime>;
DEFINE INDEX chartStars ON chart FIELDS stars;
