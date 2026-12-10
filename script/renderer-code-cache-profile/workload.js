'use strict';

// Representative Node-enabled renderer workload used to gather the set of
// commonly used Node.js built-ins for build/renderer_code_cache_builtins.txt.
const COMMON_MODULES = [
  'node:fs',
  'node:fs/promises',
  'node:path',
  'node:os',
  'node:events',
  'node:util',
  'node:url',
  'node:crypto',
  'node:stream',
  'node:stream/promises',
  'node:zlib',
  'node:http',
  'node:https',
  'node:net',
  'node:tls',
  'node:dns',
  'node:child_process',
  'node:worker_threads',
  'node:readline',
  'node:string_decoder',
  'node:buffer',
  'node:querystring',
  'node:assert',
  'node:timers/promises',
  'node:perf_hooks',
  'node:async_hooks',
  'node:v8',
  'node:vm',
  'node:module',
  'node:process',
  'node:tty',
  'node:diagnostics_channel',
  'node:util/types',
  'node:stream/web'
];

for (const mod of COMMON_MODULES) {
  require(mod);
}

const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const workerThreads = require('node:worker_threads');
const zlib = require('node:zlib');

async function run() {
  await fs.promises.readFile(__filename);
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(__filename);
    stream.resume();
    stream.on('end', resolve);
    stream.on('error', reject);
  });
  process.stdout.write('');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'electron-cc-profile-'));
  try {
    fs.rmdirSync(tmpDir);
  } catch {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  crypto.randomUUID();
  crypto.createHash('sha256').update('x').digest('hex');
  zlib.gzipSync('hello');

  // Platform-neutral subprocess check: run Electron itself in Node mode with
  // NODE_DEBUG_NATIVE stripped and stdio ignored so the child process does not
  // emit CODE_CACHE lines into the renderer's profile stream.
  const childEnv = { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
  delete childEnv.NODE_DEBUG_NATIVE;
  childProcess.execFileSync(process.execPath, ['-e', ''], {
    env: childEnv,
    stdio: 'ignore'
  });

  const server = http.createServer((_req, res) => res.end('ok'));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address();
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`);
      await res.text();
    } catch {}
    await new Promise((resolve, reject) => {
      const req = http.get(`http://127.0.0.1:${port}/`, (res) => {
        res.resume();
        res.on('end', resolve);
        res.on('error', reject);
      });
      req.on('error', reject);
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  await new Promise((resolve) => setTimeout(resolve, 10));

  // Electron's renderer V8 platform does not support Node worker_threads
  // Workers; exercise construction safely in case support is added later.
  try {
    const worker = new workerThreads.Worker('1', { eval: true });
    await new Promise((resolve) => {
      worker.once('exit', resolve);
      worker.once('error', resolve);
    });
  } catch {}

  const parsedUrl = new URL('https://example.com/a?b=c');
  parsedUrl.searchParams.get('b');
  new TextEncoder().encode('x');
  structuredClone({ a: 1 });
  const abortController = new AbortController();
  abortController.abort();
  const eventTarget = new EventTarget();
  eventTarget.dispatchEvent(new Event('ping'));
  await new Response('x').text();
  const blob = new Blob(['x']);
  await blob.text();
}

module.exports = run;
if (require.main === module) {
  run().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
