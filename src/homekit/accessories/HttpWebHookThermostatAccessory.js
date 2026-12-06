const Constants = require('../../Constants');
const Util = require('../../Util');
const { deviceReport, writeCallback } = require('../../matter/writeState');

function HttpWebHookThermostatAccessory(ServiceParam, CharacteristicParam, platform, thermostatConfig) {
  Service = ServiceParam;
  Characteristic = CharacteristicParam;

  this.platform = platform;
  this.log = platform.log;
  this.storage = platform.storage;

  this.id = thermostatConfig["id"];
  this.name = thermostatConfig["name"];
  this.type = "thermostat";
  this.thermostatMode = thermostatConfig.thermostatMode || 'heatCool';
  this.minValue = thermostatConfig.minTemp === undefined ? 15 : thermostatConfig.minTemp;
  this.maxValue = thermostatConfig.maxTemp === undefined ? 30 : thermostatConfig.maxTemp;
  this.minStep = thermostatConfig["minStep"] || 0.5;
  this.rejectUnauthorized = thermostatConfig["rejectUnauthorized"] === undefined ? true: thermostatConfig["rejectUnauthorized"] === true;
  this.setTargetTemperatureURL = thermostatConfig["set_target_temperature_url"] || "";
  this.setTargetTemperatureMethod = thermostatConfig["set_target_temperature_method"] || "GET";
  this.setTargetTemperatureBody = thermostatConfig["set_target_temperature_body"] || "";
  this.setTargetTemperatureForm = thermostatConfig["set_target_temperature_form"] || "";
  this.setTargetTemperatureHeaders = thermostatConfig["set_target_temperature_headers"] || "{}";
  this.setTargetHeatingCoolingStateURL = thermostatConfig["set_target_heating_cooling_state_url"] || "";
  this.setTargetHeatingCoolingStateMethod = thermostatConfig["set_target_heating_cooling_state_method"] || "GET";
  this.setTargetHeatingCoolingStateBody = thermostatConfig["set_target_heating_cooling_state_body"] || "";
  this.setTargetHeatingCoolingStateForm = thermostatConfig["set_target_heating_cooling_state_form"] || "";
  this.setTargetHeatingCoolingStateHeaders = thermostatConfig["set_target_heating_cooling_state_headers"] || "{}";

  this.informationService = new Service.AccessoryInformation();
  this.informationService.setCharacteristic(Characteristic.Manufacturer, "HttpWebHooksPlatform");
  this.informationService.setCharacteristic(Characteristic.Model, "HttpWebHookThermostatAccessory-" + this.name);
  this.informationService.setCharacteristic(Characteristic.SerialNumber, "HttpWebHookThermostatAccessory-" + this.id);

  this.service = new Service.Thermostat(this.name);
  this.service.getCharacteristic(Characteristic.TargetHeatingCoolingState).on('get', this.getTargetHeatingCoolingState.bind(this)).on('set', this.setTargetHeatingCoolingState.bind(this));
  this.supportedModes = this.thermostatMode === 'heat' ? [0, 1] : this.thermostatMode === 'cool' ? [0, 2] : [0, 1, 2, 3];
  this.service.getCharacteristic(Characteristic.TargetHeatingCoolingState).setProps({ validValues: this.supportedModes });
  this.service.getCharacteristic(Characteristic.CurrentHeatingCoolingState).on('get', this.getCurrentHeatingCoolingState.bind(this));
  this.service.getCharacteristic(Characteristic.TargetTemperature).on('get', this.getTargetTemperature.bind(this)).on('set', this.setTargetTemperature.bind(this)).setProps({
    minValue: this.minValue,
    maxValue: this.maxValue,
    minStep: this.minStep
   });
  this.service.getCharacteristic(Characteristic.CurrentTemperature).on('get', this.getCurrentTemperature.bind(this));
}

HttpWebHookThermostatAccessory.prototype.changeFromServer = function(urlParams) {
  if (urlParams.targetstate !== undefined && !this.supportedModes.includes(Number(urlParams.targetstate))) {
    return { success: false, error: 'Unsupported target mode.' };
  }
  if (urlParams.currenttemperature != null) {
    var cachedCurTemp = this.storage.getItemSync("http-webhook-current-temperature-" + this.id);
    if (cachedCurTemp === undefined) {
      cachedCurTemp = 0;
    }
    this.storage.setItemSync("http-webhook-current-temperature-" + this.id, urlParams.currenttemperature);
    deviceReport(this, 'current-temperature');
    if (cachedCurTemp !== urlParams.currenttemperature) {
      this.log(this.name + ": Change current Temperature for thermostat to '%d'.", urlParams.currenttemperature);
      this.service.getCharacteristic(Characteristic.CurrentTemperature).updateValue(urlParams.currenttemperature, undefined, Constants.CONTEXT_FROM_WEBHOOK);
    }
  }
  if (urlParams.targettemperature != null) {
    var cachedCurTemp = this.storage.getItemSync("http-webhook-target-temperature-" + this.id);
    if (cachedCurTemp === undefined) {
      cachedCurTemp = 10;
    }
    this.storage.setItemSync("http-webhook-target-temperature-" + this.id, urlParams.targettemperature);
    deviceReport(this, 'target-temperature');
    if (cachedCurTemp !== urlParams.targettemperature) {
      this.log(this.name + ": Change target Temperature for thermostat to '%d'.", urlParams.targettemperature);
      this.service.getCharacteristic(Characteristic.TargetTemperature).updateValue(urlParams.targettemperature, undefined, Constants.CONTEXT_FROM_WEBHOOK);
    }
  }
  if (urlParams.currentstate != null) {
    var cachedState = this.storage.getItemSync("http-webhook-current-heating-cooling-state-" + this.id);
    if (cachedState === undefined) {
      cachedState = Characteristic.CurrentHeatingCoolingState.OFF;
    }
    this.storage.setItemSync("http-webhook-current-heating-cooling-state-" + this.id, urlParams.currentstate);
    deviceReport(this, 'current-heating-cooling-state');
    if (cachedState !== urlParams.currentstate) {
      if (urlParams.currentstate) {
        this.log(this.name + ": Change Current Heating Cooling State for thermostat to '%s'.", urlParams.currentstate);
        this.service.getCharacteristic(Characteristic.CurrentHeatingCoolingState).updateValue(urlParams.currentstate, undefined, Constants.CONTEXT_FROM_WEBHOOK);
      }
    }
  }
  if (urlParams.targetstate != null) {
    var cachedState = this.storage.getItemSync("http-webhook-target-heating-cooling-state-" + this.id);
    if (cachedState === undefined) {
      cachedState = Characteristic.TargetHeatingCoolingState.OFF;
    }
    this.storage.setItemSync("http-webhook-target-heating-cooling-state-" + this.id, urlParams.targetstate);
    deviceReport(this, 'target-heating-cooling-state');
    if (cachedState !== urlParams.targetstate) {
      if (urlParams.targetstate) {
        this.log(this.name + ": Change Target Heating Cooling State for thermostat to '%s'.", urlParams.targetstate);
        this.service.getCharacteristic(Characteristic.TargetHeatingCoolingState).updateValue(urlParams.targetstate, undefined, Constants.CONTEXT_FROM_WEBHOOK);
      }
    }
  }
  return {
    "success" : true
  };
}

HttpWebHookThermostatAccessory.prototype.getTargetTemperature = function(callback) {
  this.log.debug(this.name + ": Getting target temperature for '%s'...", this.id);
  var temp = this.storage.getItemSync("http-webhook-target-temperature-" + this.id);
  if (temp === undefined) {
    temp = 20;
  }
  callback(null, temp);
};

HttpWebHookThermostatAccessory.prototype.setTargetTemperature = function(temp, callback, context) {
  this.log(this.name + ": Target temperature for '%s'...", this.id);
  const complete = writeCallback(this, ['target-temperature'], () => {
    this.storage.setItemSync("http-webhook-target-temperature-" + this.id, temp);
  }, callback, () => Number(this.storage.getItemSync("http-webhook-target-temperature-" + this.id)) === temp);
  var urlToCall = this.setTargetTemperatureURL.replace("%f", temp);
  var urlMethod = this.setTargetTemperatureMethod;
  var urlBody = this.setTargetTemperatureBody;
  var urlForm = this.setTargetTemperatureForm;
  var urlHeaders = this.setTargetTemperatureHeaders;

  Util.callHttpApi(this.log, urlToCall, urlMethod, urlBody, urlForm, urlHeaders, this.rejectUnauthorized, complete, context);
};

HttpWebHookThermostatAccessory.prototype.getCurrentTemperature = function(callback) {
  this.log.debug(this.name + ": Getting current temperature for '%s'...", this.id);
  var temp = this.storage.getItemSync("http-webhook-current-temperature-" + this.id);
  if (temp === undefined) {
    temp = 20;
  }
  callback(null, temp);
};

HttpWebHookThermostatAccessory.prototype.getTargetHeatingCoolingState = function(callback) {
  this.log.debug(this.name + ": Getting current Target Heating Cooling state for '%s'...", this.id);
  var state = this.storage.getItemSync("http-webhook-target-heating-cooling-state-" + this.id);
  if (!this.supportedModes.includes(Number(state))) {
    state = Characteristic.TargetHeatingCoolingState.OFF;
  }
  callback(null, state);
};

HttpWebHookThermostatAccessory.prototype.setTargetHeatingCoolingState = function(newState, callback, context) {
  this.log(this.name + ": Target Heating Cooling state for '%s'...", this.id);
  const complete = writeCallback(this, ['target-heating-cooling-state'], () => {
    this.storage.setItemSync("http-webhook-target-heating-cooling-state-" + this.id, newState);
  }, callback, () => Number(this.storage.getItemSync("http-webhook-target-heating-cooling-state-" + this.id)) === newState);
  var urlToCall = this.setTargetHeatingCoolingStateURL.replace("%b", newState);
  var urlMethod = this.setTargetHeatingCoolingStateMethod;
  var urlBody = this.setTargetHeatingCoolingStateBody;
  var urlForm = this.setTargetHeatingCoolingStateForm;
  var urlHeaders = this.setTargetHeatingCoolingStateHeaders;

  Util.callHttpApi(this.log, urlToCall, urlMethod, urlBody, urlForm, urlHeaders, this.rejectUnauthorized, complete, context);
};

HttpWebHookThermostatAccessory.prototype.getCurrentHeatingCoolingState = function(callback) {
  this.log.debug(this.name + ": Getting current Target Heating Cooling state for '%s'...", this.id);
  var state = this.storage.getItemSync("http-webhook-current-heating-cooling-state-" + this.id);
  if (state === undefined) {
    state = Characteristic.CurrentHeatingCoolingState.OFF;
  }
  callback(null, state);
};

HttpWebHookThermostatAccessory.prototype.getServices = function() {
  return [ this.service, this.informationService ];
};

module.exports = HttpWebHookThermostatAccessory;
