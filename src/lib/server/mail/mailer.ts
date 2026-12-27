import { createTransport } from 'nodemailer';
import type { MailSettings } from '#lib/server/settings.ts';
import type { MailContent } from './templates';

export interface Mailer {
	/** Resolves once the mail server has taken the mail. */
	deliver(recipient: string, content: MailContent): Promise<void>;
	/** Sends in the background, so response times do not tell whether a mail went out. */
	send(recipient: string, content: MailContent): void;
}

function credentials(settings: MailSettings) {
	if (!settings.username) return undefined;
	return { user: settings.username, pass: settings.password };
}

export function createMailer(settings: MailSettings): Mailer {
	const transport = createTransport({
		host: settings.host,
		port: settings.port,
		secure: settings.secure,
		auth: credentials(settings)
	});
	async function deliver(recipient: string, content: MailContent) {
		await transport.sendMail({ from: settings.from, to: recipient, ...content });
	}
	return {
		deliver,
		send(recipient, content) {
			deliver(recipient, content).catch((error: unknown) =>
				console.error('Sending a mail failed', error)
			);
		}
	};
}
