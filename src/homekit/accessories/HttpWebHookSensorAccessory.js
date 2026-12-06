const Constants = require('../../Constants');
const { ranges, sensorReading } = require('../../matter/measurements');
var Service, Characteristic;

function HttpWebHookSensorAccessory(ServiceParam, CharacteristicParam, platform, sensorConfig) {
  Service = ServiceParam;
  Characteristic = CharacteristicParam;

  this.platform = platform;
  this.log = platform.log;
  this.storage = platform.storage;

  this.id = sensorConfig["id"];
  this.name = sensorConfig["name"];
  this.matterKind = "sensor";
  this.type = sensorConfig["type"];
  this.autoRelease = sensorConfig["autoRelease"];
  this.autoReleaseTime = sensorConfig["autoReleaseTime"] || Constants.DEFAULT_SENSOR_TIMEOUT;

  this.informationService = new Service.AccessoryInformation();
  this.informationService.setCharacteristic(Characteristic.Manufacturer, "HttpWebHooksPlatform");
  this.informationService.setCharacteristic(Characteristic.Model, "HttpWebHookSensorAccessory-" + this.name);
  this.informationService.setCharacteristic(Characteristic.SerialNumber, "HttpWebHookSensorAccessory-" + this.id);

  const types = {
    contact: ['ContactSensor', 'ContactSensorState'],
    motion: ['MotionSensor', 'MotionDetected'],
    occupancy: ['OccupancySensor', 'OccupancyDetected'],
    smoke: ['SmokeSensor', 'SmokeDetected'],
    humidity: ['HumiditySensor', 'CurrentRelativeHumidity'],
    temperature: ['TemperatureSensor', 'CurrentTemperature'],
    airquality: ['AirQualitySensor', 'AirQuality'],
    light: ['LightSensor', 'CurrentAmbientLightLevel'],
    leak: ['LeakSensor', 'LeakDetected']
  };
  if (!Object.prototype.hasOwnProperty.call(types, this.type)) return;
  const [serviceName, characteristicName] = types[this.type];
  this.service = new Service[serviceName](this.name);
  this.measurement = this.service.getCharacteristic(Characteristic[characteristicName]);
  if (this.type === 'temperature') this.measurement.setProps({ minValue: -100, maxValue: 140 });
  this.measurement.on('get', this.getState.bind(this));
}

HttpWebHookSensorAccessory.prototype.changeFromServer = function(params) {
  if (!this.measurement) return { success: false, error: 'Unknown sensor type.' };
  const key = 'http-webhook-' + this.id;
  const cached = this.storage.getItemSync(key);
  const numeric = Object.prototype.hasOwnProperty.call(ranges, this.type);
  const raw = numeric ? params.value : params.state;
  if (raw === undefined) {
    return { success: true, state: cached === undefined ? (numeric ? 0 : false) : cached };
  }
  if (numeric && sensorReading(this.type, raw) === null) {
    return { success: false, error: 'Invalid ' + this.type + ' reading.' };
  }
  if (!numeric && raw !== 'true' && raw !== 'false') return { success: false, error: 'Invalid sensor state.' };
  const value = numeric ? raw : raw === 'true';
  if (value !== cached) {
    this.setReading(value, Constants.CONTEXT_FROM_WEBHOOK);
    if (this.autoRelease && ['contact', 'motion', 'occupancy'].includes(this.type)) {
      clearTimeout(this.releaseTimer);
      const released = this.type === 'contact';
      if (value !== released) {
        this.releaseTimer = setTimeout(() => this.setReading(released, Constants.CONTEXT_FROM_TIMEOUTCALL), this.autoReleaseTime);
      }
    }
  }
  return { success: true };
};

HttpWebHookSensorAccessory.prototype.setReading = function(value, context) {
  this.storage.setItemSync('http-webhook-' + this.id, value);
  this.log(this.name + ": Change HomeKit value for " + this.type + " sensor to '%s'.", value);
  this.measurement.updateValue(this.homeKitValue(value), undefined, context);
  if (this.reportMatter) this.reportMatter();
};

HttpWebHookSensorAccessory.prototype.homeKitValue = function(raw) {
  if (this.type === 'contact') return raw ? Characteristic.ContactSensorState.CONTACT_DETECTED : Characteristic.ContactSensorState.CONTACT_NOT_DETECTED;
  if (this.type === 'motion') return !!raw;
  if (this.type === 'smoke' || this.type === 'occupancy') return raw ? 1 : 0;
  const value = sensorReading(this.type, raw);
  if (this.type === 'light') return Math.max(0.0001, value || 0);
  return value === null ? 0 : value;
};

HttpWebHookSensorAccessory.prototype.getState = function(callback) {
  callback(null, this.homeKitValue(this.storage.getItemSync('http-webhook-' + this.id)));
};

HttpWebHookSensorAccessory.prototype.getServices = function() {
  return [ this.service, this.informationService ];
};

module.exports = HttpWebHookSensorAccessory;
