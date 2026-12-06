// A child process per boot gives Homebridge, HAP, Matter and node-persist a real restart.
const path = require('node:path');
const { HAPStorage } = require('@homebridge/hap-nodejs');
const dist = path.dirname(require.resolve('homebridge'));
const { User } = require(path.join(dist, 'user.js'));
const { Server } = require(path.join(dist, 'server.js'));
const [storage, plugin] = process.argv.slice(2);
User.setStoragePath(storage);
HAPStorage.setCustomStoragePath(User.persistPath());
const server = new Server({ customPluginPath: plugin, strictPluginResolution: true, hideQRCode: true });

const switchEvents = [];
const hapPresses = [];
async function handle({ method, args }) {
  const matter = server.api._matterServer;
  switch (method) {
    case 'types':
      return Object.keys(server.api.matter.deviceTypes);
    case 'hapIdentity': {
      const [name] = args;
      const device = server.bridgeService.bridge.bridgedAccessories.find(a => a.displayName === name);
      return { uuid: device.UUID, aid: device.aid, services: device.services.map(s => ({
        uuid: s.UUID, subtype: s.subtype, iid: s.iid, characteristics: s.characteristics.map(c => [c.UUID, c.iid])
      })) };
    }
    case 'devices':
      return matter ? matter.getAccessories().map(a => ({
        uuid: a.UUID, name: a.displayName, type: a.deviceType.name, serial: a.serialNumber,
        endpoint: matter.accessories.get(a.UUID).endpoint.number
      })) : [];
    case 'state':
      return matter.getAccessoryState(...args);
    case 'command':
      return matter.triggerCommand(...args);
    case 'attributes':
      return server.matterManager.handleTriggerCommand(...args);
    case 'hap': {
      const [name, key, value] = args;
      const accessory = server.bridgeService.bridge.bridgedAccessories.find(a => a.displayName === name);
      const type = server.api.hap.Characteristic[key];
      const service = accessory.services.find(s => s.testCharacteristic(type));
      const characteristic = service.getCharacteristic(type);
      if (value === undefined) return characteristic.handleGetRequest();
      return characteristic.handleSetRequest(value);
    }
    case 'watchHapPresses': {
      const a = server.bridgeService.bridge.bridgedAccessories.find(a => a.displayName === args[0]);
      const type = server.api.hap.Characteristic.ProgrammableSwitchEvent;
      for (const service of a.services.filter(s => s.testCharacteristic(type))) {
        service.getCharacteristic(type).on('change', change => hapPresses.push([service.subtype, change.newValue]));
      }
      return;
    }
    case 'hapPresses':
      return hapPresses;
    case 'watchSwitch': {
      const [uuid] = args;
      const events = matter.accessories.get(uuid).endpoint.events.switch;
      for (const type of ['multiPressComplete', 'longPress', 'longRelease']) {
        events[type].on(data => switchEvents.push({ uuid, type, count: data.totalNumberOfPressesCounted }));
      }
      return;
    }
    case 'switchEvents':
      return switchEvents;
    case 'stop':
      await server.teardown();
      return;
    default:
      throw new Error('Unknown fixture request ' + method);
  }
}
server.start().then(() => {
  process.on('message', async message => {
    if (!message.method) return;
    try {
      const result = await handle(message);
      process.send({ id: message.id, result }, () => {
        if (message.method === 'stop') process.exit(0);
      });
    } catch (error) {
      process.send({ id: message.id, error: error.stack || String(error) });
    }
  });
  process.send({ ready: true });
}).catch(error => { console.error(error); process.exit(1); });
