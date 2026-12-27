// Gives an account the admin role: node server/grantAdmin.js <mail address>
import { Surreal, surql } from 'surrealdb';

const address = process.argv[2];
if (!address) {
	console.error('Usage: node server/grantAdmin.js <mail address>');
	process.exit(1);
}

const surreal = new Surreal();
const namespace = String(process.env.SURREALDB_NAMESPACE);
const database = String(process.env.SURREALDB_DATABASE);
await surreal.connect(String(process.env.SURREALDB_URL), {
	namespace,
	database,
	authentication: {
		namespace,
		database,
		username: String(process.env.SURREALDB_USERNAME),
		password: String(process.env.SURREALDB_PASSWORD)
	}
});
const results = await surreal.query(
	surql`UPDATE user SET role = 'admin' WHERE email = ${address.toLowerCase()} RETURN AFTER`
);
const updated = /** @type {unknown[][]} */ (/** @type {unknown} */ (results))[0];
await surreal.close();

if (updated.length === 0) {
	console.error('No account has this address.');
	process.exit(1);
}
console.log('The account is an admin now.');
