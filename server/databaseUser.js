import { BoundQuery, Surreal, toSurqlString } from 'surrealdb';

/**
 * @typedef {object} DatabaseSettings
 * @property {string} url
 * @property {string} namespace
 * @property {string} database
 * @property {string} username
 * @property {string} password
 */

/**
 * For names, which cannot be bound as parameters.
 * @param {string} name
 */
export function safeIdentifier(name) {
	if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
		throw new Error(`Not a valid database identifier: ${name}`);
	}
	return name;
}

/**
 * Creates the database and the app's user in it. The user may change the schema and the data of
 * this one database. Repeating it only updates the password.
 * @param {{ username: string, password: string }} root
 * @param {DatabaseSettings} settings
 */
export async function prepareDatabase(root, settings) {
	const namespace = safeIdentifier(settings.namespace);
	const database = safeIdentifier(settings.database);
	const username = safeIdentifier(settings.username);
	const password = toSurqlString(settings.password);

	const surreal = new Surreal();
	await surreal.connect(settings.url, { authentication: root });
	await surreal.query(new BoundQuery(`DEFINE NAMESPACE IF NOT EXISTS ${namespace}`));
	await surreal.use({ namespace });
	await surreal.query(new BoundQuery(`DEFINE DATABASE IF NOT EXISTS ${database}`));
	await surreal.use({ namespace, database });
	await surreal.query(
		new BoundQuery(
			`DEFINE USER OVERWRITE ${username} ON DATABASE PASSWORD ${password} ROLES EDITOR`
		)
	);
	await surreal.close();
}
