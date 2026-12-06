const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, until } = require('./fixture');

test('garage Closure commands and reported movement, obstruction, stop and restart', async t => {
  const f = await fixture(t);
  const config = { garagedooropeners: [{ id: 'g', name: 'Garage', open_url: f.base + '/open', close_url: f.base + '/close' }] };
  const devices = await f.boot(config, undefined, 1);
  const { uuid } = devices.Garage;
  assert.equal(devices.Garage.type, 'Closure');
  const cluster = 'closureControl';
  const move = position => f.call('command', uuid, cluster, 'moveTo', { position });
  const tags = (await f.call('state', uuid, 'descriptor')).tagList;
  assert.ok(tags.some(tag => tag.namespaceId === 0x44 && tag.tag === 5));
  await f.hook('g', { currentdoorstate: 1, targetdoorstate: 1 });
  await move(1);
  await f.expect(uuid, cluster, 'overallTargetState', { position: 1 });
  await f.expect(uuid, cluster, 'overallCurrentState', { position: 0, secureState: true });
  for (const [current, main, position] of [[2, 1, 2], [0, 0, 1], [3, 1, 2], [4, 0, 2]]) {
    await f.hook('g', { currentdoorstate: current });
    await f.expect(uuid, cluster, 'mainState', main);
    await f.expect(uuid, cluster, 'overallCurrentState', { position, secureState: false });
  }
  await f.hook('g', { obstructiondetected: true });
  await f.expect(uuid, cluster, 'currentErrorList', [1]);
  await f.expect(uuid, cluster, 'mainState', 3);
  await f.hook('g', { obstructiondetected: false });
  await f.expect(uuid, cluster, 'currentErrorList', []);
  assert.equal(await f.call('hap', 'Garage', 'ObstructionDetected'), false);
  await move(0);
  await assert.rejects(move(3));
  await assert.rejects(f.call('command', uuid, cluster, 'stop'));
  let response;
  f.setResponse(res => { response = res; });
  const late = assert.rejects(move(1));
  await until(() => response, 'open command missing');
  await f.hook('g', { currentdoorstate: 4, obstructiondetected: true });
  response.end();
  await late;
  await f.boot(config, undefined, 1);
  await f.expect(uuid, cluster, 'mainState', 3);
  await f.expect(uuid, cluster, 'currentErrorList', [1]);
  assert.deepEqual(f.calls, ['/open', '/close', '/open']);
});

test('doorbell events reach both HAP services and Matter; security panel stays in HomeKit', async t => {
  const f = await fixture(t);
  const config = { doorbells: [{ id: 'bell', name: 'Bell', long_press: false }],
    security: [{ id: 'panel', name: 'Panel', set_state_url: f.base + '/arm/%d' }] };
  const { Bell } = await f.boot(config, undefined, 1);
  const types = await f.call('types');
  assert.equal(types.includes('Closure'), true);
  assert.equal(types.filter(type => /security(system|panel)|doorbell|chime/i.test(type)).length, 0);
  assert.equal(Bell.type, 'GenericSwitch');
  await f.call('watchSwitch', Bell.uuid);
  await f.call('watchHapPresses', 'Bell');
  await f.hook('bell', { event: 1 });
  await f.hook('bell', { event: 0 });
  assert.ok((await f.hook('bell', { event: 2 })).error);
  await until(async () => (await f.call('switchEvents')).length === 2, 'doorbell gestures missing');
  assert.deepEqual((await f.call('switchEvents')).map(e => e.count), [2, 1]);
  assert.deepEqual(await f.call('hapPresses'), [['sps', 1], ['db', 1], ['sps', 0], ['db', 0]]);
  for (const state of [0, 1, 2, 3]) await f.call('hap', 'Panel', 'SecuritySystemTargetState', state);
  for (const currentstate of [0, 1, 2, 3, 4]) {
    await f.hook('panel', { currentstate });
    assert.equal(await f.call('hap', 'Panel', 'SecuritySystemCurrentState'), currentstate);
  }
  assert.deepEqual(f.calls, ['/arm/0', '/arm/1', '/arm/2', '/arm/3']);
});
