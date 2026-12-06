const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, until } = require('./fixture');

test('enabling automatic Matter preserves static HomeKit IDs, survives restart and removes stale endpoints', async t => {
  const f = await fixture(t);
  const config = { lights: [{ id: 'lamp', name: 'Lamp', on_url: f.base + '/on' }],
    sensors: [{ id: 'room', name: 'Room', type: 'temperature' }] };
  async function identity() {
    let value;
    await until(async () => {
      value = await f.call('hapIdentity', 'Lamp');
      return value.aid > 0 && value.services.every(service => service.iid > 0);
    }, 'HAP did not assign IDs');
    return value;
  }
  await f.boot(config, undefined, 0, false);
  const earlier = await identity();
  const devices = await f.boot(config, undefined, 2);
  assert.deepEqual(await identity(), earlier);
  assert.equal(devices.Lamp.type, 'OnOffLight');
  assert.equal(devices.Room.type, 'TemperatureSensor');
  config.sensors = [];
  const restored = await f.boot(config, undefined, 1);
  assert.deepEqual(await identity(), earlier);
  assert.deepEqual(restored.Lamp, devices.Lamp);
  await f.boot(config, undefined, 0, false);
  assert.deepEqual(await identity(), earlier);
  await f.call('hap', 'Lamp', 'On', true);
  assert.deepEqual(f.calls, ['/on']);
});
