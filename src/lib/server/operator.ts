import type { Environment } from './settings';

/** What only the operator of the site knows. Shown on the legal pages. */
export const operatorVariables = {
	name: 'OPERATOR_NAME',
	address: 'OPERATOR_ADDRESS',
	email: 'OPERATOR_EMAIL',
	phone: 'OPERATOR_PHONE',
	agentName: 'AGENT_NAME',
	agentAddress: 'AGENT_ADDRESS',
	agentEmail: 'AGENT_EMAIL',
	agentPhone: 'AGENT_PHONE',
	mailProvider: 'MAIL_PROVIDER',
	termsDate: 'TERMS_DATE'
};

export type OperatorDetails = Record<keyof typeof operatorVariables, string>;

function mapVariables(valueOf: (variable: string) => string): OperatorDetails {
	const entries = Object.entries(operatorVariables);
	return Object.fromEntries(
		entries.map(([key, variable]) => [key, valueOf(variable)])
	) as OperatorDetails;
}

/** Empty where a variable is not set. */
export function readOperatorDetails(environment: Environment): OperatorDetails {
	return mapVariables((variable) => (environment[variable] || '').trim());
}

/** What is missing shows as the name of its variable, such as `[OPERATOR_NAME]`. */
export function shownOperatorDetails(details: OperatorDetails): OperatorDetails {
	const present = Object.entries(details).filter(([, value]) => value !== '');
	const gaps = mapVariables((variable) => `[${variable}]`);
	return { ...gaps, ...Object.fromEntries(present) };
}

export function isComplete(details: OperatorDetails): boolean {
	return Object.values(details).every(Boolean);
}
