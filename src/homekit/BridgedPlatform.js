const { name: pluginName } = require('../../package.json');
const HttpWebHooksMatter = require('../matter/HttpWebHooksMatter');
const platformName = 'HttpWebHooks';

// Homebridge returns cached Matter accessories only to a configured dynamic
// platform. On a Matter bridge the primary platform therefore owns both sets.
class BridgedPlatform extends HttpWebHooksMatter {
  constructor(platform, config, api) {
    super(platform.log, config, api);
    this.homeKit = new Map();
    api.on('didFinishLaunching', () => {
      platform.accessories(accessories => {
        this.restoreHomeKit(accessories, config.platform);
        this.start(accessories).catch(error => this.log.error('Could not start Matter accessories: %s', error.message));
      });
    });
  }

  configureAccessory(accessory) {
    this.homeKit.set(accessory.UUID, accessory);
  }

  restoreHomeKit(accessories, alias) {
    const { uuid } = this.api.hap;
    const keep = new Set();
    for (const device of accessories) {
      // This is Homebridge 2.5.1's static createHAPAccessory UUID seed.
      const id = uuid.generate(alias + ':' + (device.uuid_base || device.name));
      if (keep.has(id)) {
        this.log.warn('Duplicate HomeKit accessory name "%s".', device.name);
        continue;
      }
      const cached = this.homeKit.get(id);
      try {
        const accessory = cached || new this.api.platformAccessory(device.name, id);
        this.attachServices(accessory, device);
        if (cached) this.api.updatePlatformAccessories([accessory]);
        else this.api.registerPlatformAccessories(pluginName, platformName, [accessory]);
        keep.add(id);
      } catch (error) {
        if (cached) keep.add(id);
        this.log.error('Could not load HomeKit accessory "%s": %s', device.name, error.message);
      }
    }
    const removed = Array.from(this.homeKit.values()).filter(a => !keep.has(a.UUID));
    if (removed.length) this.api.unregisterPlatformAccessories(pluginName, platformName, removed);
  }

  attachServices(accessory, device) {
    const { Service, Characteristic } = this.api.hap;
    const services = device.getServices().filter(Boolean);
    const info = accessory.getService(Service.AccessoryInformation);
    for (const service of accessory.services.slice()) {
      if (service !== info) accessory.removeService(service);
    }
    for (const service of services) {
      if (service.UUID === info.UUID) {
        service.setCharacteristic(Characteristic.Name, device.name);
        info.replaceCharacteristicsFromService(service);
      } else {
        accessory.addService(service);
      }
    }
  }
}

module.exports = BridgedPlatform;
