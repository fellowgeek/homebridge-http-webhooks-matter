const { enabledEvents, configureEvents } = require('../pressEvents');
const Constants = require('../../Constants');

function HttpWebHookDoorbellAccessory(ServiceParam, CharacteristicParam, platform, doorbellConfig) {
  Service = ServiceParam;
  Characteristic = CharacteristicParam;

  this.platform = platform;
  this.log = platform.log;
  this.storage = platform.storage;

  this.id = doorbellConfig["id"];
  this.type = "doorbell";
  this.name = doorbellConfig["name"];

  this.enabledEvents = enabledEvents(doorbellConfig);

  // first service must be a StatelessProgrammableSwitch to be supported in the Home app. Only need one button for the doorbell
  this.service = [];
  var button = new Service.StatelessProgrammableSwitch(this.name,'sps');
  configureEvents(button.getCharacteristic(Characteristic.ProgrammableSwitchEvent), this.enabledEvents);
  this.service.push(button);


  // add the Doorbell as a service
  var doorbell = new Service.Doorbell(this.name,'db');
  configureEvents(doorbell.getCharacteristic(Characteristic.ProgrammableSwitchEvent), this.enabledEvents);
  this.service.push(doorbell);
  

  // add the AccessoryInformation as a service
  var informationService = new Service.AccessoryInformation();
  informationService.setCharacteristic(Characteristic.Manufacturer, "HttpWebHooksPlatform");
  informationService.setCharacteristic(Characteristic.Model, "HttpWebHookDoorbellAccessory-" + this.name);
  informationService.setCharacteristic(Characteristic.SerialNumber, this.id);
  this.service.push(informationService);

};

HttpWebHookDoorbellAccessory.prototype.changeFromServer = function(urlParams) {
  if (urlParams.event === undefined) return { success: true };
  const event = Number(urlParams.event);
  if (!/^[012]$/.test(urlParams.event) || !this.enabledEvents.includes(event)) {
    return { error: 'Disabled or invalid doorbell event.' };
  }
  this.log(this.name + ": Doorbell press '%i'", event);
  for (const service of this.service.slice(0, 2)) {
    service.getCharacteristic(Characteristic.ProgrammableSwitchEvent).updateValue(event, undefined, Constants.CONTEXT_FROM_WEBHOOK);
  }
  return { success: true };
};

HttpWebHookDoorbellAccessory.prototype.getServices = function() {
  return this.service;
};

module.exports = HttpWebHookDoorbellAccessory;