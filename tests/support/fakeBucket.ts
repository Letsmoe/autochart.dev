/** A small stand-in for an R2 bucket. It keeps files in memory and does not check signatures. */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface ReceivedRequest {
	method: string;
	path: string;
	headers: IncomingMessage['headers'];
}

async function readBody(request: IncomingMessage): Promise<Buffer> {
	const chunks: Buffer[] = [];
	for await (const chunk of request) chunks.push(chunk as Buffer);
	return Buffer.concat(chunks);
}

export async function startFakeBucket() {
	const files = new Map<string, Buffer>();
	const requests: ReceivedRequest[] = [];
	const failures: number[] = [];

	function respond(method: string, path: string, body: Buffer, response: ServerResponse) {
		const failure = failures.shift();
		if (failure) return response.writeHead(failure).end('refused');
		if (method === 'PUT') {
			files.set(path, body);
			return response.writeHead(200).end();
		}
		if (method === 'DELETE') {
			files.delete(path);
			return response.writeHead(204).end();
		}
		const file = files.get(path);
		if (!file) return response.writeHead(404).end();
		return response.writeHead(200, { 'Content-Length': file.length }).end(file);
	}

	async function handle(request: IncomingMessage, response: ServerResponse) {
		const { method = '', url: path = '', headers } = request;
		requests.push({ method, path, headers });
		respond(method, path, await readBody(request), response);
	}

	const server = createServer((request, response) => void handle(request, response));
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address() as AddressInfo;

	return {
		endpoint: `http://127.0.0.1:${port}`,
		files,
		requests,
		/** The next requests get these statuses, one each. */
		failWith: (...statuses: number[]) => failures.push(...statuses),
		stop: () => new Promise((resolve) => server.close(resolve))
	};
}
