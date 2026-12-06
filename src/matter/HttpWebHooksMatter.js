// Homebridge restores Matter endpoints to dynamic platforms. Keep that lifecycle
// separate from the static platform which owns the existing HomeKit accessories.
const { name: pluginName } = require('../../package.json');
// The first Matter builds used this namespace for paired endpoint UUIDs.
const uuidNamespace = 'homebridge-http-webhooks';
const platformName = 'HttpWebHooksMatter';
const accessoriesByBridge = new WeakMap();
const matterCommand = Symbol('Matter power command');

class HttpWebHooksMatter {
  static rememberAccessories(api, accessories) {
    const available = accessoriesByBridge.get(api) || [];
    accessoriesByBridge.set(api, available.concat(accessories));
  }

  constructor(log, config, api) {
    this.log = log;
    this.api = api;
    this.lightIds = config.lightIds;
    this.switchIds = config.switchIds;
    this.cached = [];
    api.on('didFinishLaunching', () => {
      this.start().catch(error => log.error('Could not start webhook Matter accessories: %s', error.message));
    });
  }

  configureMatterAccessory(accessory) {
    this.cached.push(accessory);
  }

  async start() {
    const matter = this.api.matter;
    if (!matter || (this.api.isMatterExternalsOnly && this.api.isMatterExternalsOnly())) {
      this.log.warn('Enable bridged Matter accessories on the bridge running HttpWebHooksMatter.');
      return;
    }
    if (this.lightIds === undefined && this.switchIds === undefined) {
      this.log.error('Set lightIds or switchIds to an array of webhook IDs.');
      return;
    }
    const available = accessoriesByBridge.get(this.api) || [];
    const selected = new Map();
    for (const [kind, ids, type] of [
      ['light', this.lightIds, 'lightbulb'],
      ['switch', this.switchIds, 'switch']
    ]) {
      if (ids === undefined) continue;
      if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !id)) {
        this.log.error('Set %sIds to an array of webhook IDs.', kind);
        return;
      }
      for (const id of new Set(ids)) {
        const matches = available.filter(accessory => accessory.type === type && accessory.id === id);
        if (matches.length !== 1) {
          this.log.warn('Expected one %s with ID "%s" on this bridge, found %s.', kind, id, matches.length);
          continue;
        }
        const uuid = matter.uuid.generate(uuidNamespace + ':' + kind + ':' + id);
        selected.set(uuid, matches[0]);
      }
    }

    const removed = this.cached.filter(accessory => !selected.has(accessory.UUID));
    if (removed.length) {
      await matter.unregisterPlatformAccessories(pluginName, platformName, removed);
    }
    for (const [uuid, accessory] of selected) {
      try {
        await this.registerAccessory(matter, uuid, accessory);
      } catch (error) {
        this.log.error('Could not register Matter accessory "%s": %s', accessory.name, error.message);
      }
    }
  }

  async registerAccessory(matter, uuid, accessory) {
    const isLight = accessory.type === 'lightbulb';
    const on = accessory.service.getCharacteristic(this.api.hap.Characteristic.On);
    const command = power => new Promise((resolve, reject) => {
      on.setValue(power, error => error ? reject(error) : resolve(), matterCommand);
    });
    const readPower = () => accessory.storage.getItemSync('http-webhook-' + accessory.id) === true;
    const endpoint = {
      UUID: uuid,
      displayName: accessory.name,
      deviceType: isLight ? matter.deviceTypes.OnOffLight : matter.deviceTypes.OnOffOutlet,
      manufacturer: 'HttpWebHooksPlatform',
      model: isLight ? 'Webhook Light' : 'Webhook Switch',
      serialNumber: uuid.replace(/-/g, ''),
      clusters: { onOff: { onOff: readPower() } },
      handlers: { onOff: { on: () => command(true), off: () => command(false) } }
    };
    await matter.registerPlatformAccessories(pluginName, platformName, [endpoint]);

    if (!await matter.getAccessoryState(uuid, 'onOff')) {
      throw new Error('Homebridge did not create an on/off endpoint. Check the Matter server log.');
    }

    // A restored endpoint may carry an older value. Serialize reports so a
    // slower update cannot overwrite a newer device report.
    let pending = Promise.resolve();
    accessory.reportMatterPower = (context) => {
      if (context !== matterCommand) {
        pending = pending.then(() => matter.updateAccessoryState(uuid, 'onOff', { onOff: readPower() }))
          .catch(error => this.log.error('Could not update Matter accessory "%s": %s', accessory.name, error.message));
      }
      return pending;
    };
    await accessory.reportMatterPower();
    this.log.info('Exposed "%s" (%s) as a Matter on/off %s.', accessory.name, accessory.id, isLight ? 'light' : 'outlet');
  }
}

module.exports = HttpWebHooksMatter;
