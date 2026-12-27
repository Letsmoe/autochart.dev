// Production entry: adapter-node's server with headers on the assets.
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access -- the build output has no types */
import { addAssetHeaders } from './assetHeaders.js';

// Not a literal, since the build output only exists after a build
const buildEntry = '../build/index.js';

const { server } = await import(buildEntry);

server.prependListener('request', addAssetHeaders);
