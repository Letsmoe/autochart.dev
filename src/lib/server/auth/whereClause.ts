/** Turns Better Auth's where clauses into bound SurrealQL, for the adapter. */
import type { CleanedWhere } from 'better-auth/adapters';
import { BoundQuery, RecordId, surql } from 'surrealdb';
import { safeIdentifier } from '#lib/server/db/client.ts';

const comparisonOperators: Record<string, string> = {
	eq: '=',
	ne: '!=',
	lt: '<',
	lte: '<=',
	gt: '>',
	gte: '>='
};

const textFunctions: Record<string, string> = {
	contains: 'string::contains',
	starts_with: 'string::starts_with',
	ends_with: 'string::ends_with'
};

function lowercased(value: unknown): unknown {
	if (typeof value === 'string') return value.toLowerCase();
	if (Array.isArray(value)) return value.map(lowercased);
	return value;
}

function textCondition(table: string, clause: CleanedWhere): BoundQuery {
	let expression = safeIdentifier(clause.field);
	if (clause.field === 'id') {
		expression = '<string> record::id(id)';
	}
	let value: unknown = clause.value;
	if (clause.mode === 'insensitive') {
		expression = `string::lowercase(${expression} OR '')`;
		value = lowercased(value);
	}
	const textFunction = textFunctions[clause.operator];
	if (textFunction) {
		return new BoundQuery(`(type::is_string(${expression}) AND ${textFunction}(${expression}, `)
			.append(surql`${value}`)
			.append(new BoundQuery('))'));
	}
	if (clause.operator === 'in') {
		return new BoundQuery(`${expression} IN `).append(surql`${value}`);
	}
	if (clause.operator === 'not_in') {
		return new BoundQuery(`${expression} NOT IN `).append(surql`${value}`);
	}
	const operator = comparisonOperators[clause.operator];
	return new BoundQuery(`${expression} ${operator} `).append(surql`${value}`);
}

function recordIdValue(table: string, value: unknown): unknown {
	if (Array.isArray(value)) return value.map((entry) => new RecordId(table, String(entry)));
	return new RecordId(table, String(value));
}

function idCondition(table: string, clause: CleanedWhere): BoundQuery {
	const value = recordIdValue(table, clause.value);
	if (clause.operator === 'in') return new BoundQuery('id IN ').append(surql`${value}`);
	if (clause.operator === 'not_in') return new BoundQuery('id NOT IN ').append(surql`${value}`);
	return new BoundQuery(`id ${comparisonOperators[clause.operator]} `).append(surql`${value}`);
}

function nullCondition(clause: CleanedWhere): BoundQuery {
	const field = safeIdentifier(clause.field);
	const isMissing = `(${field} = NONE OR ${field} = NULL)`;
	if (clause.operator === 'eq') return new BoundQuery(isMissing);
	if (clause.operator === 'ne') return new BoundQuery(`!${isMissing}`);
	return new BoundQuery('false');
}

function condition(table: string, clause: CleanedWhere): BoundQuery {
	if (clause.value === null) return nullCondition(clause);
	const matchesId = ['eq', 'ne', 'in', 'not_in'].includes(clause.operator);
	if (clause.field === 'id' && matchesId) return idCondition(table, clause);
	return textCondition(table, clause);
}

function joinConditions(table: string, clauses: CleanedWhere[], connector: string): BoundQuery {
	const joined = new BoundQuery('(');
	for (const [index, clause] of clauses.entries()) {
		if (index > 0) joined.append(new BoundQuery(` ${connector} `));
		joined.append(condition(table, clause));
	}
	return joined.append(new BoundQuery(')'));
}

/** All AND clauses must match, and at least one OR clause if there is any. */
export function whereClause(table: string, where: CleanedWhere[]): BoundQuery {
	const anyOf = where.filter((clause) => clause.connector === 'OR');
	const allOf = where.filter((clause) => clause.connector !== 'OR');
	const query = new BoundQuery(' WHERE true');
	if (allOf.length > 0)
		query.append(new BoundQuery(' AND ')).append(joinConditions(table, allOf, 'AND'));
	if (anyOf.length > 0)
		query.append(new BoundQuery(' AND ')).append(joinConditions(table, anyOf, 'OR'));
	return query;
}
