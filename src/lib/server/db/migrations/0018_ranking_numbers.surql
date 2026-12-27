DEFINE FIELD playCount ON rankingPlayer TYPE int DEFAULT 0
	MIGRATE EXISTING ROWS AS add_play_count USING 0;
-- Over the plays that give groove
DEFINE FIELD averageAccuracy ON rankingPlayer TYPE number DEFAULT 0
	MIGRATE EXISTING ROWS AS add_average_accuracy USING 0;
-- Among everybody, one a day for the last seven, oldest first
DEFINE FIELD pastPlaces ON rankingPlayer TYPE array<int> DEFAULT []
	MIGRATE EXISTING ROWS AS add_past_places USING [];
DEFINE FIELD placeTakenAt ON rankingPlayer TYPE option<datetime>;
