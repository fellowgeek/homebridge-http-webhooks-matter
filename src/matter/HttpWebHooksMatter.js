const { name: pluginName } = require('../../package.json');
const { CONTEXT_FROM_MATTER } = require('../Constants');
const { sensorEndpoint, co2Endpoint } = require('./sensors');
const { statelessSwitch, doorbell, pushButton } = require('./buttons');
const uuidNamespace = 'homebridge-http-webhooks';
const platformName = 'HttpWebHooks';
const restoredByBridge = new WeakMap();

const { fan, covering, thermostat, valve, lock } = require('./actuators');
const garage = require('./garage');
const powerEndpoint = require('./power');

// Map the existing accessory type to its stable Matter UUID kind and factory.
const mappings = new Map([
  ['sensor', ['sensor', sensorEndpoint]],
  ['lightbulb', ['light', powerEndpoint]],
  ['switch', ['switch', powerEndpoint]],
  ['outlet', ['outlet', powerEndpoint]],
  ['co2', ['co2Sensor', co2Endpoint]],
  ['statelessswitch', ['statelessSwitch', statelessSwitch]],
  ['pushbutton', ['pushButton', pushButton]],
  ['fanv2', ['fan', fan]],
  ['windowcovering', ['covering', covering]],
  ['thermostat', ['thermostat', thermostat]],
  ['valve', ['valve', valve]],
  ['lockmechanism', ['lock', lock]],
  ['garagedooropener', ['garage', garage]],
  ['doorbell', ['doorbell', doorbell]]
]);

class HttpWebHooksMatter {
  constructor(log, config, api) {
    this.log = log;
    this.api = api;
    if (!restoredByBridge.has(api)) restoredByBridge.set(api, []);
    this.cached = restoredByBridge.get(api);
  }

  // Also receives records owned by installations with the former companion.
  configureMatterAccessory(accessory) {
    this.cached.push(accessory);
  }

  async start(available) {
    const matter = this.api.matter;
    const selected = new Map();
    const ids = new Set();
    const duplicates = new Set();
    for (const accessory of available) {
      if (ids.has(accessory.id)) duplicates.add(accessory.id);
      ids.add(accessory.id);
    }
    for (const id of duplicates) this.log.warn('Skipping ambiguous Matter webhook ID "%s".', id);
    for (const accessory of available) {
      if (accessory.matterEnabled === false || !accessory.id || duplicates.has(accessory.id)) continue;
      const source = accessory.matterKind || accessory.type;
      const definition = mappings.get(source);
      if (!definition) continue;
      const [kind, describe] = definition;
      const write = (name, value, context = CONTEXT_FROM_MATTER) => new Promise((resolve, reject) => {
        const characteristic = accessory.service.getCharacteristic(this.api.hap.Characteristic[name]);
        characteristic.setValue(value, error => error ? reject(error) : resolve(), context);
      });
      const mapping = describe(accessory, write, matter, this.api.hap.Characteristic);
      if (!mapping) continue;
      for (const endpoint of [].concat(mapping)) {
        const uuid = matter.uuid.generate(uuidNamespace + ':' + kind + ':' + (endpoint.identity || accessory.id));
        selected.set(uuid, { accessory, mapping: endpoint });
      }
    }

    const removed = this.cached.filter(accessory => !selected.has(accessory.UUID));
    if (removed.length) await matter.unregisterPlatformAccessories(pluginName, platformName, removed);
    for (const [uuid, { accessory, mapping }] of selected) {
      try {
        await this.registerAccessory(matter, uuid, accessory, mapping);
      } catch (error) {
        this.log.error('Could not register Matter accessory "%s": %s', accessory.name, error.message);
      }
    }
  }

  async registerAccessory(matter, uuid, accessory, mapping) {
    let activeCommands = 0;
    let needsReport = false;
    const handlers = {};
    for (const [cluster, commands] of Object.entries(mapping.handlers || {})) {
      handlers[cluster] = {};
      for (const [name, handle] of Object.entries(commands)) {
        handlers[cluster][name] = async (...args) => {
          activeCommands++;
          try {
            return await handle(...args);
          } finally {
            if (--activeCommands === 0 && needsReport) {
              needsReport = false;
              setImmediate(() => accessory.reportMatter());
            }
          }
        };
      }
    }
    const endpoint = {
      UUID: uuid,
      displayName: mapping.name || accessory.name,
      deviceType: matter.deviceTypes[mapping.type],
      manufacturer: 'HttpWebHooksPlatform',
      model: mapping.model || 'Webhook ' + mapping.type,
      serialNumber: uuid.replace(/-/g, ''),
      clusters: mapping.state(),
      handlers
    };
    await matter.registerPlatformAccessories(pluginName, platformName, [endpoint]);
    for (const cluster of Object.keys(endpoint.clusters)) {
      if (!await matter.getAccessoryState(uuid, cluster)) {
        throw new Error('Homebridge did not create the ' + cluster + ' cluster. Check the Matter server log.');
      }
    }

    // Read the authoritative cache when the queued update runs. This also
    // reconciles an endpoint restored with an older value during registration.
    let pending = Promise.resolve();
    accessory.writeRevision = 0;
    accessory.confirmedWrites = new Map();
    accessory.reportMatter = () => {
      if (activeCommands) {
        needsReport = true;
        return pending;
      }
      pending = pending.then(async () => {
        for (const [cluster, attributes] of Object.entries(mapping.state())) {
          await matter.updateAccessoryState(uuid, cluster, attributes);
        }
      }).catch(error => this.log.error('Could not update Matter accessory "%s": %s', accessory.name, error.message));
      return pending;
    };
    await accessory.reportMatter();
    if (mapping.subscribe) mapping.subscribe({ matter, uuid, report: accessory.reportMatter, log: this.log });
    this.log.info('Exposed "%s" (%s) as Matter %s.', accessory.name, accessory.id, mapping.type);
  }
}

module.exports = HttpWebHooksMatter;
