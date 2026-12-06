const assert = require('node:assert/strict');
const { execFileSync, fork } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const root = path.resolve(__dirname, '..');

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

async function port() {
  const server = http.createServer();
  const result = await listen(server);
  await new Promise(resolve => server.close(resolve));
  return result;
}

async function until(check, message) {
  for (let i = 0; i < 400; i++) {
    if (await check()) return;
    await delay(20);
  }
  assert.fail(message);
}

async function fixture(t) {
  const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'packed-webhooks-'));
  const [archive] = JSON.parse(execFileSync('npm', ['pack', '--json', '--pack-destination', storage], { cwd: root }));
  const contents = archive.files.map(f => f.path);
  for (const file of ['LICENSE', 'README.md', 'CHANGELOG.md', 'config.schema.json', 'index.js', 'src/matter/HttpWebHooksMatter.js']) {
    assert.ok(contents.includes(file), file);
  }
  assert.ok(contents.every(file => !/^(memory|\.mcp_memory|AGENTS\.md|test)(\/|$)/.test(file)));
  execFileSync('tar', ['-xzf', path.join(storage, archive.filename), '-C', storage]);
  const plugin = path.join(storage, 'package');
  const calls = [];
  let respond = res => res.end();
  const device = http.createServer((req, res) => {
    calls.push(req.url);
    respond(res);
  });
  const devicePort = await listen(device);
  const base = 'http://127.0.0.1:' + devicePort;
  const webhookPort = await port();
  const bridge = { name: 'Webhook Test', username: '02:00:00:12:34:56', pin: '031-45-154',
    port: await port(), matter: { enabled: true, port: await port() },
    bind: [Object.keys(os.networkInterfaces()).find(name => os.networkInterfaces()[name].some(ip => ip.internal && ip.address === '127.0.0.1'))] };
  const cache = path.join(storage, 'cache');
  let child, logs, seq = 0;
  async function call(method, ...args) {
    const id = ++seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error('Timed out waiting for ' + method)), 12000);
      const worker = child;
      function finish(error, result) {
        clearTimeout(timer);
        worker.off('message', receive);
        worker.off('exit', exited);
        if (error) reject(error);
        else resolve(result);
      }
      function receive(reply) {
        if (reply.id === id) finish(reply.error && new Error(reply.error), reply.result);
      }
      function exited() { finish(new Error('Fixture exited during ' + method)); }
      worker.on('message', receive);
      worker.once('exit', exited);
      worker.send({ method, args, id });
    });
  }
  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const closed = once(child, 'exit');
    try { await call('stop'); } catch (error) {
      child.kill();
      throw error;
    } finally {
      if (child.connected) child.disconnect();
      await closed;
    }
  }
  t.after(async () => {
    try { await stop(); } finally {
      device.closeAllConnections();
      await new Promise(resolve => device.close(resolve));
      fs.rmSync(storage, { recursive: true, force: true });
    }
  });
  async function boot(accessories, selection, count, enabled = true) {
    await stop();
    bridge.matter.enabled = enabled;
    const platforms = [{ platform: 'HttpWebHooks', cache_directory: cache,
      webhook_port: webhookPort, webhook_listen_host: '127.0.0.1', ...accessories }];
    if (selection) platforms.push({ platform: 'HttpWebHooksMatter', ...selection });
    fs.writeFileSync(path.join(storage, 'config.json'), JSON.stringify({ bridge, platforms }));
    logs = '';
    child = fork(path.join(__dirname, 'bridge.js'), [storage, plugin], { silent: true,
      env: { ...process.env, NODE_PATH: path.join(root, 'node_modules') } });
    let ready = false;
    child.on('message', message => { if (message.ready) ready = true; });
    for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { logs += data; if (process.env.WEBHOOK_TEST_VERBOSE) process.stderr.write(data); });
    try {
      await until(() => ready || child.exitCode !== null, 'Homebridge startup timed out');
      assert.ok(ready, 'Homebridge exited');
      await until(() => (logs.match(/Exposed ".+ as Matter /g) || []).length === count, 'Registration timed out');
      const devices = await call('devices');
      assert.equal(devices.length, count);
      return Object.fromEntries(devices.map(d => [d.name, d]));
    } catch (error) {
      throw new Error(error.message + '\n' + logs, { cause: error });
    }
  }
  async function hook(id, values = {}) {
    const query = new URLSearchParams({ accessoryId: id, ...values });
    const response = await fetch('http://127.0.0.1:' + webhookPort + '/?' + query);
    assert.equal(response.status, 200);
    return response.json();
  }
  async function expect(uuid, cluster, key, value) {
    let actual;
    await until(async () => {
      actual = (await call('state', uuid, cluster))[key];
      return JSON.stringify(actual) === JSON.stringify(value);
    }, 'Expected ' + cluster + '.' + key + ' = ' + JSON.stringify(value)).catch(error => {
      throw new Error(error.message + ', got ' + JSON.stringify(actual) + '\n' + logs.slice(-2500));
    });
  }
  return { base, cache, storage, calls, call, boot, hook, expect, stop,
    setResponse(handler) { respond = handler; } };
}

module.exports = { fixture, until };
