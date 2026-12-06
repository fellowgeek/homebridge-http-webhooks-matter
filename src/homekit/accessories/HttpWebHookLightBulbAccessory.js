const Constants = require('../../Constants');
const Util = require('../../Util');
const { writeCallback, deviceReport } = require('../../matter/writeState');

function HttpWebHookLightBulbAccessory(ServiceParam, CharacteristicParam, platform, lightConfig) {
  Service = ServiceParam;
  Characteristic = CharacteristicParam;

  this.platform = platform;
  this.log = platform.log;
  this.storage = platform.storage;

  this.id = lightConfig["id"];
  this.type = "lightbulb";
  this.name = lightConfig["name"];
  this.rejectUnauthorized = lightConfig["rejectUnauthorized"] === undefined ? true: lightConfig["rejectUnauthorized"] === true;
  this.onURL = lightConfig["on_url"] || "";
  this.onMethod = lightConfig["on_method"] || "GET";
  this.onBody = lightConfig["on_body"] || "";
  this.onForm = lightConfig["on_form"] || "";
  this.onHeaders = lightConfig["on_headers"] || "{}";
  this.offURL = lightConfig["off_url"] || "";
  this.offMethod = lightConfig["off_method"] || "GET";
  this.offBody = lightConfig["off_body"] || "";
  this.offForm = lightConfig["off_form"] || "";
  this.offHeaders = lightConfig["off_headers"] || "{}";
  this.brightnessURL = lightConfig["brightness_url"] || "";
  this.brightnessMethod = lightConfig["brightness_method"] || "GET";
  this.brightnessBody = lightConfig["brightness_body"] || "";
  this.brightnessForm = lightConfig["brightness_form"] || "";
  this.brightnessHeaders = lightConfig["brightness_headers"] || "{}";
  this.brightnessFactor = lightConfig["brightness_factor"] || 1;

  this.informationService = new Service.AccessoryInformation();
  this.informationService.setCharacteristic(Characteristic.Manufacturer, "HttpWebHooksPlatform");
  this.informationService.setCharacteristic(Characteristic.Model, "HttpWebHookLightAccessory-" + this.name);
  this.informationService.setCharacteristic(Characteristic.SerialNumber, "HttpWebHookLightAccessory-" + this.id);

  this.service = new Service.Lightbulb(this.name);
  this.service.getCharacteristic(Characteristic.On).on('get', this.getState.bind(this)).on('set', this.setState.bind(this));
  this.service.getCharacteristic(Characteristic.Brightness).on('get', this.getBrightness.bind(this)).on('set', this.setBrightness.bind(this));
}

HttpWebHookLightBulbAccessory.prototype.changeFromServer = function(urlParams) {
  var cachedState = this.storage.getItemSync("http-webhook-" + this.id);
  if (cachedState === undefined) {
    cachedState = false;
  }
  var cachedBrightness = this.storage.getItemSync("http-webhook-brightness-" + this.id);
  if (cachedBrightness === undefined) {
    cachedBrightness = -1;
  }
  if (urlParams.state === undefined && urlParams.value === undefined) {
    return { success: true, brightness: cachedBrightness, state: cachedState };
  }
  const fields = [];
  if (urlParams.value !== undefined) {
    const raw = urlParams.value;
    const brightness = Number(raw);
    if (typeof raw !== 'string' || !raw.trim() || !Number.isFinite(brightness) || brightness < 0) {
      return { success: false, error: 'Invalid brightness.' };
    }
    // Keep the webhook's device-scale cache. Commands historically store a
    // HomeKit percentage in that same key, so also remember the normalized value.
    const deviceLevel = Math.trunc(brightness);
    const percent = Math.min(100, Math.ceil(deviceLevel / this.brightnessFactor));
    this.storage.setItemSync('http-webhook-brightness-' + this.id, deviceLevel);
    this.storage.setItemSync('http-webhook-brightness-percent-' + this.id, percent);
    this.service.getCharacteristic(Characteristic.Brightness).updateValue(percent, undefined, Constants.CONTEXT_FROM_WEBHOOK);
    fields.push('brightness');
  }
  if (urlParams.state !== undefined) {
    const on = urlParams.state === 'true';
    this.storage.setItemSync('http-webhook-' + this.id, on);
    this.service.getCharacteristic(Characteristic.On).updateValue(on, undefined, Constants.CONTEXT_FROM_WEBHOOK);
    fields.push('power');
  }
  deviceReport(this, ...fields);
  return { success: true };
};

HttpWebHookLightBulbAccessory.prototype.getState = function(callback) {
  this.log.debug(this.name + ": Getting current state for '%s'...", this.id);
  var state = this.storage.getItemSync("http-webhook-" + this.id);
  if (state === undefined) {
    state = false;
  }
  callback(null, state);
};

HttpWebHookLightBulbAccessory.prototype.setState = function(powerOn, callback, context) {
  this.log(this.name + ": Light state for '%s'...", this.id);
  const saveState = () => this.storage.setItemSync("http-webhook-" + this.id, powerOn);
  const complete = writeCallback(this, ['power'], saveState, callback,
    () => this.storage.getItemSync('http-webhook-' + this.id) === powerOn);
  var urlToCall = this.onURL;
  var urlMethod = this.onMethod;
  var urlBody = this.onBody;
  var urlForm = this.onForm;
  var urlHeaders = this.onHeaders;
  if (!powerOn) {
    urlToCall = this.offURL;
    urlMethod = this.offMethod;
    urlBody = this.offBody;
    urlForm = this.offForm;
    urlHeaders = this.offHeaders;
  }
  Util.callHttpApi(this.log, urlToCall, urlMethod, urlBody, urlForm, urlHeaders, this.rejectUnauthorized, complete, context);
};

HttpWebHookLightBulbAccessory.prototype.getBrightness = function(callback) {
  const on = this.storage.getItemSync('http-webhook-' + this.id);
  callback(null, on ? this.brightnessPercent() : 0);
};

HttpWebHookLightBulbAccessory.prototype.brightnessPercent = function() {
  const percent = this.storage.getItemSync('http-webhook-brightness-percent-' + this.id);
  if (Number.isFinite(percent)) return percent;
  const raw = this.storage.getItemSync('http-webhook-brightness-' + this.id);
  if (raw === undefined || Number(raw) === -1) return 100;
  const level = Number(raw);
  if (!Number.isFinite(level)) return 100;
  return Math.max(0, Math.min(100, level > 100 ? Math.ceil(level / this.brightnessFactor) : level));
};

HttpWebHookLightBulbAccessory.prototype.setBrightness = function(brightness, callback, context) {
  this.log(this.name + ": Light brightness for '%s'...", this.id);
  const levelOnly = context === Constants.CONTEXT_LEVEL_ONLY;
  const newState = levelOnly
    ? this.storage.getItemSync('http-webhook-' + this.id) === true
    : brightness > 0;
  const saveState = () => {
    if (!levelOnly) this.storage.setItemSync("http-webhook-" + this.id, newState);
    this.storage.setItemSync("http-webhook-brightness-" + this.id, brightness);
    this.storage.setItemSync("http-webhook-brightness-percent-" + this.id, brightness);
  };
  const fields = levelOnly ? ['brightness'] : ['power', 'brightness'];
  const complete = writeCallback(this, fields, saveState, callback, () =>
    (levelOnly || this.storage.getItemSync('http-webhook-' + this.id) === newState) && this.brightnessPercent() === brightness);
  var brightnessFactor = this.brightnessFactor;
  var brightnessToSet = Math.ceil(brightness * brightnessFactor);
  var urlToCall = this.replaceVariables(this.brightnessURL, newState, brightnessToSet);
  var urlMethod = this.brightnessMethod;
  var urlBody = this.brightnessBody;
  var urlForm = this.brightnessForm;
  var urlHeaders = this.brightnessHeaders;

  if (urlForm) {
    urlForm = this.replaceVariables(urlForm, newState, brightnessToSet);
  }
  else if (urlBody) {
    urlBody = this.replaceVariables(urlBody, newState, brightnessToSet);
  }

  Util.callHttpApi(this.log, urlToCall, urlMethod, urlBody, urlForm, urlHeaders, this.rejectUnauthorized, complete, context);
};

HttpWebHookLightBulbAccessory.prototype.replaceVariables = function(text, state, brightness) {
  return text.replace("%statusPlaceholder", state).replace("%brightnessPlaceholder", brightness);
};

HttpWebHookLightBulbAccessory.prototype.getServices = function() {
  return [ this.service, this.informationService ];
};

module.exports = HttpWebHookLightBulbAccessory;
