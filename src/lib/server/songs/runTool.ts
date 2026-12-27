import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execute = promisify(execFile);

const memoryBytes = 1_500_000_000;
const cpuSeconds = 60;
const wallMilliseconds = 90_000;
const outputFileBytes = 20_000_000;

/** The tool could not read its input, or took too much of the machine. */
export class ToolFailure extends Error {
	override name = 'ToolFailure';
}

function isMissingTool(error: unknown): boolean {
	return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

/** Runs a media tool on untrusted input, limited in memory, processor time, wall time and output. */
export async function runTool(command: string, parameters: string[]): Promise<string> {
	const limits = [
		`--as=${memoryBytes}`,
		`--cpu=${cpuSeconds}`,
		`--fsize=${outputFileBytes}`,
		'--core=0'
	];
	try {
		const { stdout } = await execute('prlimit', [...limits, '--', command, ...parameters], {
			timeout: wallMilliseconds,
			killSignal: 'SIGKILL',
			maxBuffer: 8_000_000,
			env: { PATH: process.env.PATH }
		});
		return stdout;
	} catch (error) {
		if (isMissingTool(error)) throw error;
		throw new ToolFailure(`${command} failed`, { cause: error });
	}
}
