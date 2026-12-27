// Run before the app starts: creates the database and the user the app signs in with.
import { prepareDatabase } from './databaseUser.js';

/** @param {string} name */
function required(name) {
	const value = process.env[name];
	if (!value) throw new Error(`The environment variable ${name} is not set`);
	return value;
}

await prepareDatabase(
	{
		username: required('SURREALDB_ROOT_USERNAME'),
		password: required('SURREALDB_ROOT_PASSWORD')
	},
	{
		url: required('SURREALDB_URL'),
		namespace: required('SURREALDB_NAMESPACE'),
		database: required('SURREALDB_DATABASE'),
		username: required('SURREALDB_USERNAME'),
		password: required('SURREALDB_PASSWORD')
	}
);
console.log('The database is ready.');
