/** Where players miss, as the server tells the maker of a level. */

export interface MissedNote {
	/** Into the song. */
	milliseconds: number;
	x: number;
	y: number;
	color: number;
	direction: number;
	/** Of the players who played it, from 0 to 1. */
	missShare: number;
}

export interface MissedDifficulty {
	characteristic: string;
	difficulty: string;
	/** Otherwise from the maker's own plays. */
	isFromOthers: boolean;
	notes: MissedNote[];
}
