/**
 * Prints the server's `.env` file from the variables that begin with `SITE_`, without that prefix.
 * Used by `.github/workflows/deploy.yml`.
 */
const prefix = 'SITE_';

/**
 * Values are put in single quotes, in which Docker Compose replaces nothing. Empty ones are left out.
 * @param {Record<string, string | undefined>} environment
 */
export function environmentFile(environment) {
	const lines = Object.entries(environment)
		.filter(([name, value]) => name.startsWith(prefix) && value)
		.map(([name, value]) => assignment(name.slice(prefix.length), String(value).trim()));
	return `${lines.join('\n')}\n`;
}

/**
 * @param {string} name
 * @param {string} value
 */
function assignment(name, value) {
	if (/['\r\n]/.test(value)) {
		throw new Error(`${name} must not contain a single quote or a line break`);
	}
	return `${name}='${value}'`;
}

if (import.meta.main) process.stdout.write(environmentFile(process.env));
