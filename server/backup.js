// Backs up the database to a bucket of its own every night, or once and right away with `--once`. The
// bucket's lifecycle rule deletes old backups. The operator gets a mail when a nightly one fails.
import { setTimeout as wait } from 'node:timers/promises';
import { createTransport } from 'nodemailer';
import { backupName, exportDatabase, storeBackup, untilNight } from './databaseBackup.js';

const pauseAfterFailure = 6 * 60 * 60_000;

/** @param {string} name */
function required(name) {
	const value = process.env[name];
	if (!value) throw new Error(`The environment variable ${name} is not set`);
	return value;
}

const database = {
	url: required('SURREALDB_URL'),
	namespace: required('SURREALDB_NAMESPACE'),
	database: required('SURREALDB_DATABASE'),
	username: required('SURREALDB_USERNAME'),
	password: required('SURREALDB_PASSWORD')
};
const target = {
	endpoint: required('R2_ENDPOINT').replace(/\/+$/, ''),
	bucket: required('BACKUP_R2_BUCKET'),
	accessKeyId: required('BACKUP_R2_ACCESS_KEY_ID'),
	secretAccessKey: required('BACKUP_R2_SECRET_ACCESS_KEY')
};
const mail = { from: required('MAIL_FROM'), to: required('OPERATOR_EMAIL') };
const transport = createTransport({
	host: required('SMTP_HOST'),
	port: Number(required('SMTP_PORT')),
	secure: process.env.SMTP_SECURE === 'true',
	auth: { user: required('SMTP_USERNAME'), pass: required('SMTP_PASSWORD') }
});

async function backUp() {
	const name = backupName(new Date());
	const content = await exportDatabase(database);
	await storeBackup(target, name, content);
	console.log(`Stored ${name}, ${content.length} bytes.`);
}

/** @param {unknown} error */
async function reportFailure(error) {
	console.error('The backup failed:', error);
	const text = `The backup of the database failed. The next try is in six hours.\n\n${String(error)}`;
	try {
		await transport.sendMail({ ...mail, subject: 'AutoChart: backup failed', text });
	} catch (mailError) {
		console.error('The mail about it failed too:', mailError);
	}
}

/** Returns how long to wait until the next backup. */
async function backUpOrReport() {
	try {
		await backUp();
		return untilNight(new Date());
	} catch (error) {
		await reportFailure(error);
		return pauseAfterFailure;
	}
}

async function backUpEveryNight() {
	let pause = untilNight(new Date());
	while (true) {
		await wait(pause);
		pause = await backUpOrReport();
	}
}

if (process.argv.includes('--once')) await backUp();
else await backUpEveryNight();
