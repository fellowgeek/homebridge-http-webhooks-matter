const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, until } = require('./fixture');

test('fan power, manual and automatic speed, reports and HomeKit controls', async t => {
  const f = await fixture(t);
  const fan = { id: 'fan', name: 'Fan', on_url: f.base + '/on', off_url: f.base + '/off',
    speed_url: f.base + '/speed/%speedPlaceholder', speed_factor: 2, enableTargetStateControls: true,
    target_state_url: f.base + '/mode/%targetState', enableSwingModeControls: true,
    swing_mode_url: f.base + '/swing/%swingMode', rotation_direction_url: f.base + '/dir/%rotationDirection' };
  const d = await f.boot({ fanv2s: [fan, { id: 'plain', name: 'Plain Fan',
    on_url: f.base + '/plain/on', off_url: f.base + '/plain/off' }] }, undefined, 2);
  const uuid = d.Fan.uuid;
  const set = (key, value) => f.call('attributes', uuid, 'fanControl', { [key]: value });
  await set('percentSetting', 45);
  await f.expect(uuid, 'fanControl', 'percentCurrent', 45);
  assert.deepEqual(f.calls, ['/speed/90']);
  await set('fanMode', 0);
  await f.expect(uuid, 'fanControl', 'percentCurrent', 0);
  assert.equal(f.calls.at(-1), '/off');
  await set('fanMode', 5);
  await f.expect(uuid, 'fanControl', 'fanMode', 5);
  await until(() => f.calls.at(-1) === '/mode/1', 'auto mode command missing');
  assert.deepEqual(f.calls.slice(-2), ['/on', '/mode/1']);
  await set('fanMode', 1);
  await f.expect(uuid, 'fanControl', 'percentCurrent', 33);
  assert.deepEqual(f.calls.slice(-2), ['/mode/0', '/speed/66']);
  const count = f.calls.length;
  await f.hook('fan', { state: true, speed: 72, rotationDirection: 1, swingMode: 1 });
  await f.expect(uuid, 'fanControl', 'percentCurrent', 72);
  assert.equal(await f.call('hap', 'Fan', 'RotationDirection'), 1);
  assert.equal(await f.call('hap', 'Fan', 'SwingMode'), 1);
  await f.hook('fan', { speed: 20 });
  assert.equal(await f.call('hap', 'Fan', 'Active'), 1);
  assert.equal(f.calls.length, count);
  await f.call('hap', 'Fan', 'RotationSpeed', 31);
  await f.expect(uuid, 'fanControl', 'percentCurrent', 31);
  const plain = d['Plain Fan'].uuid;
  await f.expect(plain, 'fanControl', 'fanModeSequence', 5);
  for (const [fanMode, speed] of [[3, 100], [0, 0]]) {
    await f.call('attributes', plain, 'fanControl', { fanMode });
    await f.expect(plain, 'fanControl', 'percentCurrent', speed);
  }
  assert.deepEqual(f.calls.slice(-2), ['/plain/on', '/plain/off']);
});

test('window covering actions, both position conventions and auto-set current position', async t => {
  const f = await fixture(t);
  const actions = { open_url: f.base + '/open', close_url: f.base + '/close', open_40_url: f.base + '/40' };
  const d = await f.boot({ windowcoverings: [
    { id: 'c', name: 'Cover', ...actions, positionConvention: 'homekit' },
    { id: 'a', name: 'Automatic', ...actions, auto_set_current_position: true }
  ] }, undefined, 2);
  const cluster = 'windowCovering';
  const goto = (uuid, level) => f.call('command', uuid, cluster, 'goToLiftPercentage', { liftPercent100thsValue: level });
  for (const [level, route] of [[0, '/open'], [10000, '/close'], [6000, '/40']]) {
    await goto(d.Cover.uuid, level);
    assert.equal(f.calls.at(-1), route);
    await f.expect(d.Cover.uuid, cluster, 'targetPositionLiftPercent100ths', level);
    await f.expect(d.Cover.uuid, cluster, 'currentPositionLiftPercent100ths', null);
  }
  for (const [percent, direction, movement] of [[10, 1, 1], [40, 2, 0], [30, 0, 2]]) {
    await f.hook('c', { currentposition: percent, positionstate: direction });
    await f.expect(d.Cover.uuid, cluster, 'currentPositionLiftPercent100ths', (100 - percent) * 100);
    await f.expect(d.Cover.uuid, cluster, 'operationalStatus', { global: movement, lift: movement, tilt: 0 });
  }
  await goto(d.Automatic.uuid, 4000);
  await f.expect(d.Automatic.uuid, cluster, 'currentPositionLiftPercent100ths', 4000);
  assert.equal(await f.call('hap', 'Automatic', 'CurrentPosition'), 40);
  await assert.rejects(goto(d.Automatic.uuid, 8000));
  await f.expect(d.Automatic.uuid, cluster, 'targetPositionLiftPercent100ths', 4000);
  await assert.rejects(f.call('command', d.Automatic.uuid, cluster, 'stopMotion'));
  for (const [command, route] of [['upOrOpen', '/open'], ['downOrClose', '/close']]) {
    await f.call('command', d.Cover.uuid, cluster, command);
    assert.equal(f.calls.at(-1), route);
  }
  // HomeKit historically accepts a virtual target without an intermediate URL.
  await f.call('hap', 'Automatic', 'TargetPosition', 80);
  assert.equal(await f.call('hap', 'Automatic', 'CurrentPosition'), 80);
});

test('thermostat mode, running state, measured zero and single writable target', async t => {
  const f = await fixture(t);
  const actions = { set_target_temperature_url: f.base + '/temp/%f', set_target_heating_cooling_state_url: f.base + '/mode/%b' };
  const config = { thermostats: [{ id: 'heat', name: 'Heat', thermostatMode: 'heat', ...actions },
    { id: 'mixed', name: 'Mixed', ...actions }, { id: 'cool', name: 'Cool', thermostatMode: 'cool', ...actions }] };
  const d = await f.boot(config, undefined, 3);
  const cluster = 'thermostat';
  async function set(device, key, value) { await f.call('attributes', device.uuid, cluster, { [key]: value }); }
  const heat = await f.call('state', d.Heat.uuid, cluster);
  assert.ok(heat.featureMap.heating && !heat.featureMap.cooling);
  assert.equal(heat.localTemperature, null);
  const mixed = await f.call('state', d.Mixed.uuid, cluster);
  assert.ok(mixed.featureMap.heating && mixed.featureMap.cooling && mixed.featureMap.autoMode);
  const cool = await f.call('state', d.Cool.uuid, cluster);
  assert.ok(cool.featureMap.cooling && !cool.featureMap.heating);
  await set(d.Heat, 'systemMode', 4);
  await set(d.Heat, 'occupiedHeatingSetpoint', 2150);
  await set(d.Mixed, 'systemMode', 3);
  await set(d.Mixed, 'occupiedCoolingSetpoint', 2400);
  await f.expect(d.Mixed.uuid, cluster, 'occupiedHeatingSetpoint', 2400);
  await set(d.Mixed, 'occupiedHeatingSetpoint', 2500);
  await f.expect(d.Mixed.uuid, cluster, 'occupiedCoolingSetpoint', 2500);
  assert.deepEqual(f.calls, ['/mode/1', '/temp/21.5', '/mode/2', '/temp/24', '/temp/25']);
  await f.hook('mixed', { currenttemperature: 0, targettemperature: 19, currentstate: 1, targetstate: 3 });
  await f.expect(d.Mixed.uuid, cluster, 'localTemperature', 0);
  await f.expect(d.Mixed.uuid, cluster, 'thermostatRunningMode', 4);
  await f.expect(d.Mixed.uuid, cluster, 'systemMode', 1);
  await f.expect(d.Mixed.uuid, cluster, 'occupiedCoolingSetpoint', 1900);
  await f.boot(config, undefined, 3);
  await f.expect(d.Mixed.uuid, cluster, 'occupiedHeatingSetpoint', 1900);
  assert.equal(f.calls.length, 5);
});

test('water valve failure, recovery and fault reporting; lock outcomes supersede commands', async t => {
  const f = await fixture(t);
  const config = { valves: [{ id: 'v', name: 'Valve', on_url: f.base + '/v/open', off_url: f.base + '/v/close' }],
    lockmechanisms: [{ id: 'l', name: 'Lock', open_url: f.base + '/unlock', close_url: f.base + '/lock' }] };
  const d = await f.boot(config, undefined, 2);
  const valve = 'valveConfigurationAndControl';
  await f.hook('v', { state: false, statusFault: true });
  assert.equal((await f.call('state', d.Valve.uuid, valve)).valveFault.generalFault, true);
  f.setResponse(res => { res.statusCode = 503; res.end(); });
  await assert.rejects(f.call('command', d.Valve.uuid, valve, 'open', {}));
  await f.expect(d.Valve.uuid, valve, 'currentState', 0);
  assert.equal(await f.call('hap', 'Valve', 'InUse'), 0);
  f.setResponse(res => res.end());
  await f.hook('v', { statusFault: false });
  await f.call('command', d.Valve.uuid, valve, 'open', {});
  await f.expect(d.Valve.uuid, valve, 'currentState', 1);
  await f.call('command', d.Valve.uuid, valve, 'close');
  await f.expect(d.Valve.uuid, valve, 'currentState', 0);
  const lock = 'doorLock';
  for (const [command, value] of [['lockDoor', 1], ['unlockDoor', 2]]) {
    await f.call('command', d.Lock.uuid, lock, command, {});
    await f.expect(d.Lock.uuid, lock, 'lockState', value);
  }
  for (const [hap, value] of [[2, 0], [3, null], [0, 2], [1, 1]]) {
    await f.hook('l', { lockcurrentstate: hap });
    await f.expect(d.Lock.uuid, lock, 'lockState', value);
  }
  let response;
  f.setResponse(res => { response = res; });
  const late = assert.rejects(f.call('command', d.Lock.uuid, lock, 'unlockDoor', {}));
  await until(() => response, 'unlock request missing');
  await f.hook('l', { lockcurrentstate: 2 });
  response.end();
  await late;
  await f.expect(d.Lock.uuid, lock, 'lockState', 0);
  await f.boot(config, undefined, 2);
  await f.expect(d.Lock.uuid, lock, 'lockState', 0);
  assert.deepEqual(f.calls, ['/v/open', '/v/open', '/v/close', '/lock', '/unlock', '/unlock']);
});
