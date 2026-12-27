import { services } from '#lib/server/app.ts';
import { shownOperatorDetails } from '#lib/server/operator.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => {
	const { operator, takedownRules } = services().settings;
	const { strikeLimit, strikeDays, counterWindowDays, courtBusinessDays } = takedownRules;
	const { recordYears, unconfirmedDays } = takedownRules;
	return {
		operator: shownOperatorDetails(operator),
		takedown: { strikeLimit, strikeDays, counterWindowDays, courtBusinessDays },
		retention: { recordYears, unconfirmedDays }
	};
};
