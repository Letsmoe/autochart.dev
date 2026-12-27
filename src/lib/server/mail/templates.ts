/** The layout of the site's mails, as plain text and HTML, and the account mails. */
export interface MailContent {
	subject: string;
	text: string;
	html: string;
}

interface Message {
	subject: string;
	paragraphs: string[];
	action?: { label: string; url: string };
}

const siteName = 'AutoChart';

export function escapeHtml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

function button(action: { label: string; url: string }): string {
	return `<p><a href="${escapeHtml(action.url)}" style="display:inline-block;padding:12px 20px;background:#1f6fd1;color:#ffffff;border-radius:999px;text-decoration:none">${escapeHtml(action.label)}</a></p>
			<p style="color:#a3a8c9;font-size:13px">If the button does not work, open this address:<br>${escapeHtml(action.url)}</p>`;
}

function render({ subject, paragraphs, action }: Message): MailContent {
	const lines = [...paragraphs];
	let link = '';
	if (action) {
		lines.push(`${action.label}: ${action.url}`);
		link = button(action);
	}
	const text = [...lines, `— ${siteName}`].join('\n\n');
	const body = paragraphs
		.map((paragraph) => `<p style="white-space:pre-line">${escapeHtml(paragraph)}</p>`)
		.join('');
	const html = `<!doctype html>
<html lang="en">
	<body style="margin:0;padding:24px;background:#0b0d17;color:#eef0fb;font-family:sans-serif">
		<div style="max-width:480px;margin:auto;padding:24px;background:#131628;border-top:4px solid #ff5468;border-bottom:4px solid #46a8ff">
			<h1 style="font-size:20px">${escapeHtml(subject)}</h1>
			${body}
			${link}
		</div>
	</body>
</html>`;
	return { subject, text, html };
}

/** Subject and paragraphs are plain text; they are escaped for the HTML version. */
export function textMail(subject: string, paragraphs: string[], action?: Message['action']) {
	return render({ subject, paragraphs, action });
}

export function verificationMail(url: string): MailContent {
	return render({
		subject: 'Confirm your mail address',
		paragraphs: [
			`Confirm that this address is yours to use your ${siteName} account.`,
			'If you did not ask for this, ignore this mail.'
		],
		action: { label: 'Confirm address', url }
	});
}

export function passwordResetMail(url: string): MailContent {
	return render({
		subject: 'Reset your password',
		paragraphs: [
			'Someone asked to set a new password for your account. The link works for one hour.',
			'If that was not you, ignore this mail. Your password stays as it is.'
		],
		action: { label: 'Set a new password', url }
	});
}

export function existingAccountMail(signInUrl: string): MailContent {
	return render({
		subject: 'You already have an account',
		paragraphs: [
			'Someone tried to sign up with this address, which already has an account.',
			'If that was you, sign in. If you forgot your password, you can reset it there.'
		],
		action: { label: 'Sign in', url: signInUrl }
	});
}

export function emailChangeMail(newAddress: string, url: string): MailContent {
	return render({
		subject: 'Approve the change of your mail address',
		paragraphs: [
			`Your account is about to move to ${newAddress}.`,
			'If you did not ask for this, ignore this mail and change your password.'
		],
		action: { label: 'Approve change', url }
	});
}
