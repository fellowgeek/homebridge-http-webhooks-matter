const Constants = require('../Constants');
const Server = require('../Server');
const BridgedPlatform = require('./BridgedPlatform');

var HttpWebHookSensorAccessory = require('./accessories/HttpWebHookSensorAccessory');
var HttpWebHookSwitchAccessory = require('./accessories/HttpWebHookSwitchAccessory');
var HttpWebHookPushButtonAccessory = require('./accessories/HttpWebHookPushButtonAccessory');
var HttpWebHookDoorbellAccessory = require('./accessories/HttpWebHookDoorbellAccessory');
var HttpWebHookLightBulbAccessory = require('./accessories/HttpWebHookLightBulbAccessory');
var HttpWebHookThermostatAccessory = require('./accessories/HttpWebHookThermostatAccessory');
var HttpWebHookOutletAccessory = require('./accessories/HttpWebHookOutletAccessory');
var HttpWebHookSecurityAccessory = require('./accessories/HttpWebHookSecurityAccessory');
var HttpWebHookGarageDoorOpenerAccessory = require('./accessories/HttpWebHookGarageDoorOpenerAccessory');
var HttpWebHookStatelessSwitchAccessory = require('./accessories/HttpWebHookStatelessSwitchAccessory');
var HttpWebHookLockMechanismAccessory = require('./accessories/HttpWebHookLockMechanismAccessory');
var HttpWebHookWindowCoveringAccessory = require('./accessories/HttpWebHookWindowCoveringAccessory');
var HttpWebHookFanv2Accessory = require('./accessories/HttpWebHookFanv2Accessory');
var HttpWebHookCarbonDioxideSensoryAccessory = require('./accessories/HttpWebHookCarbonDioxideSensorAccessory');
var HttpWebHookValveAccessory = require('./accessories/HttpWebHookValveAccessory');

var Service, Characteristic;

function HttpWebHooksPlatform(log, config, homebridge) {
  Service = homebridge.hap.Service;
  Characteristic = homebridge.hap.Characteristic;

  this.api = homebridge;
  this.log = log;
  this.cacheDirectory = config["cache_directory"] || Constants.DEFAULT_CACHE_DIR;
  this.storage = require('node-persist');
  this.storage.initSync({
    dir : this.cacheDirectory
  });

  this.config = config;
  this.server = new Server(Service, Characteristic, this, config);
  if (homebridge.matter && homebridge.versionGreaterOrEqual('2.5.1') && !homebridge.isMatterExternalsOnly()) {
    return new BridgedPlatform(this, config, homebridge);
  }
}

const groups = [
  ['sensors', HttpWebHookSensorAccessory],
  ['switches', HttpWebHookSwitchAccessory],
  ['pushbuttons', HttpWebHookPushButtonAccessory],
  ['doorbells', HttpWebHookDoorbellAccessory],
  ['lights', HttpWebHookLightBulbAccessory],
  ['thermostats', HttpWebHookThermostatAccessory],
  ['outlets', HttpWebHookOutletAccessory],
  ['security', HttpWebHookSecurityAccessory],
  ['garagedooropeners', HttpWebHookGarageDoorOpenerAccessory],
  ['windowcoverings', HttpWebHookWindowCoveringAccessory],
  ['statelessswitches', HttpWebHookStatelessSwitchAccessory],
  ['lockmechanisms', HttpWebHookLockMechanismAccessory],
  ['fanv2s', HttpWebHookFanv2Accessory],
  ['co2sensors', HttpWebHookCarbonDioxideSensoryAccessory],
  ['valves', HttpWebHookValveAccessory]
];

HttpWebHooksPlatform.prototype.accessories = function(callback) {
  const accessories = [];
  for (const [group, Accessory] of groups) {
    for (const config of this.config[group] || []) {
      const accessory = new Accessory(Service, Characteristic, this, config);
      accessory.matterEnabled = config.matter !== false;
      accessories.push(accessory);
    }
  }
  this.server.setAccessories(accessories);
  this.server.start();
  callback(accessories);
};

module.exports = HttpWebHooksPlatform;
