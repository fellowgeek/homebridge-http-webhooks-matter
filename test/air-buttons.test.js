const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, until } = require('./fixture');

test('air ratings, CO2 concentration, smoke reports and independent button events', async t => {
  const f = await fixture(t);
  const config = {
    sensors: [{ id: 'air', name: 'Air', type: 'airquality' }, { id: 'smoke', name: 'Smoke', type: 'smoke' }],
    co2sensors: [{ id: 'ppm', name: 'CO2', co2_peak_level: 900 }],
    statelessswitches: [{ id: 'remote', name: 'Remote', buttons: [
      { name: 'Left' }, { name: 'Right', double_press: false, long_press: false }
    ] }],
    pushbuttons: [{ id: 'push', name: 'Push', push_url: f.base + '/push' }]
  };
  const d = await f.boot(config, undefined, 6);
  for (const [value, rating] of [0, 1, 1, 2, 3, 4].entries()) {
    await f.hook('air', { value });
    await f.expect(d.Air.uuid, 'airQuality', 'airQuality', rating);
  }
  const concentration = 'carbonDioxideConcentrationMeasurement';
  for (const value of [0, 1120, 450]) {
    await f.hook('ppm', { value });
    await f.expect(d.CO2.uuid, concentration, 'measuredValue', value);
    await f.expect(d.CO2.uuid, concentration, 'measurementUnit', 0);
    assert.equal(await f.call('hap', 'CO2', 'CarbonDioxideDetected'), Number(value > 900));
    assert.equal((await f.hook('ppm')).state, String(value));
  }
  await f.expect(d.Smoke.uuid, 'bridgedDeviceBasicInformation', 'reachable', false);
  for (const state of [true, false]) {
    await f.hook('smoke', { state });
    await f.expect(d.Smoke.uuid, 'smokeCoAlarm', 'smokeState', state ? 2 : 0);
    await f.expect(d.Smoke.uuid, 'smokeCoAlarm', 'expressedState', state ? 1 : 0);
    await f.expect(d.Smoke.uuid, 'bridgedDeviceBasicInformation', 'reachable', true);
  }
  const smoke = await f.call('state', d.Smoke.uuid, 'smokeCoAlarm');
  assert.equal(smoke.featureMap.smokeAlarm, true);
  assert.ok(!smoke.featureMap.coAlarm);
  const left = d['Remote Left'].uuid, right = d['Remote Right'].uuid;
  await f.call('watchSwitch', left);
  await f.call('watchSwitch', right);
  for (const event of [0, 0, 1, 2]) await f.hook('remote', { buttonName: 'Left', event });
  assert.equal((await f.hook('remote', { buttonName: 'Right', event: 1 })).success, false);
  await f.hook('remote', { buttonName: 'Right', event: 0 });
  await until(async () => (await f.call('switchEvents')).some(e => e.uuid === left && e.type === 'longPress'), 'long press missing');
  const events = await f.call('switchEvents');
  const counts = uuid => events.filter(e => e.uuid === uuid && e.type === 'multiPressComplete').map(e => e.count);
  assert.deepEqual(counts(left), [1, 1, 2]);
  assert.deepEqual(counts(right), [1]);
  assert.deepEqual(f.calls, []);
  await f.call('command', d.Push.uuid, 'onOff', 'on');
  await f.expect(d.Push.uuid, 'onOff', 'onOff', false);
  await f.call('command', d.Push.uuid, 'onOff', 'off');
  await f.hook('push', { state: true });
  await f.expect(d.Push.uuid, 'onOff', 'onOff', true);
  await f.expect(d.Push.uuid, 'onOff', 'onOff', false);
  assert.deepEqual(f.calls, ['/push']);
  config.statelessswitches[0].buttons.reverse();
  const after = await f.boot(config, undefined, 6);
  assert.deepEqual(d['Remote Left'], after['Remote Left']);
  await f.expect(d.CO2.uuid, concentration, 'measuredValue', 450);
});
