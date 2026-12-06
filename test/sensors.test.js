const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('./fixture');

test('packed temperature and humidity sensors handle unknown, zero, old caches and removal', async t => {
  const f = await fixture(t);
  const config = { sensors: [
    { id: 't', name: 'Outside', type: 'temperature' },
    { id: 'h', name: 'Humidity', type: 'humidity' },
    { id: 'old', name: 'Legacy', type: 'temperature' }
  ] };
  const legacy = require('node-persist').create({ dir: f.cache });
  legacy.initSync();
  legacy.setItemSync('http-webhook-old', '-2.75');
  const devices = await f.boot(config, undefined, 3);
  const temp = 'temperatureMeasurement', rh = 'relativeHumidityMeasurement';
  async function check(id, cluster, value) {
    await f.expect(devices[id].uuid, cluster, 'measuredValue', value);
  }
  await check('Outside', temp, null);
  await check('Humidity', rh, null);
  await check('Legacy', temp, -275);
  for (const [id, name, cluster, values] of [
    ['t', 'Outside', temp, [-5.25, 0]], ['h', 'Humidity', rh, [100, 41.25, 0]]
  ]) {
    for (const value of values) {
      assert.equal((await f.hook(id, { value })).success, true);
      await check(name, cluster, Math.round(value * 100));
    }
  }
  for (const value of ['abc', ' ', 101, -1]) {
    assert.equal((await f.hook('h', { value })).success, false);
    assert.equal((await f.hook('h')).state, '0');
    await check('Humidity', rh, 0);
  }
  config.sensors[2].matter = false;
  const restored = await f.boot(config, undefined, 2);
  assert.equal((await f.call('hap', 'Legacy', 'CurrentTemperature')).toFixed(1), '-2.7');
  assert.deepEqual(restored.Humidity, devices.Humidity);
  assert.deepEqual(restored.Outside, devices.Outside);
  await check('Outside', temp, 0);
  await check('Humidity', rh, 0);
  assert.deepEqual(f.calls, []);
});

test('binary sensor transitions, releases, dry restart and logarithmic lux', async t => {
  const f = await fixture(t);
  const ids = ['contact', 'motion', 'occupancy', 'leak', 'light'];
  const config = { sensors: ids.map(type => ({ id: type, name: type, type, autoRelease: true, autoReleaseTime: 180 })) };
  const devices = await f.boot(config, undefined, 5);
  for (const [id, characteristic] of [['contact', 'ContactSensorState'], ['motion', 'MotionDetected'], ['occupancy', 'OccupancyDetected']]) {
    const contact = id === 'contact';
    const check = async value => {
      if (contact) await f.expect(devices[id].uuid, 'booleanState', 'stateValue', value);
      else await f.expect(devices[id].uuid, 'occupancySensing', 'occupancy', { occupied: value });
      assert.equal(Number(await f.call('hap', id, characteristic)), Number(contact ? !value : value));
    };
    for (const active of [true, false, true, true]) {
      const value = contact ? !active : active;
      await f.hook(id, { state: value });
      await check(value);
    }
    await check(contact); // Timer releases presence or closes the contact.
  }
  for (const value of [1, 0]) {
    await f.hook('leak', { value });
    await f.expect(devices.leak.uuid, 'booleanState', 'stateValue', !!value);
    assert.equal(await f.call('hap', 'leak', 'LeakDetected'), value);
  }
  for (const [lux, encoded] of [[0, 0], [0.25, 0], [2.5, 3980], [500, 26991]]) {
    await f.hook('light', { value: lux });
    await f.expect(devices.light.uuid, 'illuminanceMeasurement', 'measuredValue', encoded);
  }
  assert.equal((await f.hook('light', { value: '-1' })).success, false);
  assert.equal((await f.hook('light', { value: '12oops' })).success, false);
  await f.boot(config, undefined, 5);
  await f.expect(devices.light.uuid, 'illuminanceMeasurement', 'measuredValue', 26991);
  await f.expect(devices.leak.uuid, 'booleanState', 'stateValue', false);
  assert.deepEqual(f.calls, []);
});
