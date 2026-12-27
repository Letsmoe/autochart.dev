/** Stands in for GitHub's issues in the browser tests: node fakeGitHub.ts <port> */
import { createServer, type IncomingMessage } from 'node:http';
import { text } from 'node:stream/consumers';

interface NewIssue {
	title: string;
	body: string;
	labels: string[];
}

const port = Number(process.argv[2]);
const issues: object[] = [];

async function answer(request: IncomingMessage): Promise<object> {
	if (request.method === 'GET') return issues;
	const { title, body, labels } = JSON.parse(await text(request)) as NewIssue;
	const number = issues.length + 1;
	const issue = {
		number,
		title,
		body,
		html_url: `http://127.0.0.1:${port}/issues/${number}`,
		created_at: new Date().toISOString(),
		state: 'open',
		labels: labels.map((name) => ({ name }))
	};
	issues.unshift(issue);
	return issue;
}

createServer((request, response) => {
	void answer(request).then((result) => {
		response.setHeader('content-type', 'application/json');
		response.end(JSON.stringify(result));
	});
}).listen(port, '127.0.0.1');
