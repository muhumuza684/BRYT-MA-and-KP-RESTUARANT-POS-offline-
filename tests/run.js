// Run everything:  node tests/run.js
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'); let failed = false;
const run = (cmd, args, env) => { if (spawnSync(cmd, args, { stdio: 'inherit', cwd: root, env: { ...process.env, ...env } }).status !== 0) failed = true; };
for (const f of ['test-sync.js', 'test-net.js']) if (fs.existsSync(path.join(__dirname, f))  && fs.existsSync(path.join(root, 'net.js'))) run(require('electron'), [path.join(__dirname, f)], { ELECTRON_RUN_AS_NODE: '1' });
run(process.execPath, ['--test', '--test-concurrency=1', path.join(__dirname, 'app.test.js')]);
console.log(failed ? '\nTESTS FAILED: do not release.' : '\nALL TESTS PASSED');
process.exit(failed ? 1 : 0);
