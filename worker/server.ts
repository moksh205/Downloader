import { mkdir, rm } from 'node:fs/promises';
import { server } from './app.ts';
import { config } from './config.ts';

// Clear anything left behind by an earlier run.
await rm(config.workDir, { recursive: true, force: true });
await mkdir(config.workDir, { recursive: true });
server.listen(config.port, config.host, () => console.log(`worker on http://${config.host}:${config.port}`));
