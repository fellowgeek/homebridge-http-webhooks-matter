const { enabledEvents, configureEvents } = require('../pressEvents');
const Constants = require('../../Constants');

function HttpWebHookStatelessSwitchAccessory(ServiceParam, CharacteristicParam, platform, statelessSwitchConfig) {
  Service = ServiceParam;
  Characteristic = CharacteristicParam;

  this.platform = platform;
  this.log = platform.log;
  this.storage = platform.storage;

  this.id = statelessSwitchConfig["id"];
  this.type = "statelessswitch";
  this.name = statelessSwitchConfig["name"];
  this.buttons = statelessSwitchConfig["buttons"] || [];

  this.service = [];
  for (var index = 0; index < this.buttons.length; index++) {
    var button = new Service.StatelessProgrammableSwitch(this.buttons[index].name, '' + index);
    configureEvents(button.getCharacteristic(Characteristic.ProgrammableSwitchEvent), enabledEvents(this.buttons[index]));
    button.getCharacteristic(Characteristic.ServiceLabelIndex).setValue(index + 1);
    this.service.push(button);
  }

  var informationService = new Service.AccessoryInformation();
  informationService.setCharacteristic(Characteristic.Manufacturer, "HttpWebHooksPlatform");
  informationService.setCharacteristic(Characteristic.Model, "HttpWebHookStatelessSwitchAccessory-" + this.name);
  informationService.setCharacteristic(Characteristic.SerialNumber, "HttpWebHookStatelessSwitchAccessory-" + this.id);
  this.service.push(informationService);
};

HttpWebHookStatelessSwitchAccessory.prototype.changeFromServer = function(urlParams) {
  if (urlParams.event === undefined) return { success: true };
  const event = Number(urlParams.event);
  for (const [index, button] of this.buttons.entries()) {
    if (button.name !== urlParams.buttonName) continue;
    if (!/^[012]$/.test(urlParams.event) || !enabledEvents(button).includes(event)) {
      return { success: false, error: 'Disabled or invalid button event.' };
    }
    this.log(this.name + ": Pressing '%s' with event '%i'", button.name, event);
    this.service[index].getCharacteristic(Characteristic.ProgrammableSwitchEvent).updateValue(event, undefined, Constants.CONTEXT_FROM_WEBHOOK);
  }
  return { success: true };
};

HttpWebHookStatelessSwitchAccessory.prototype.getServices = function() {
  return this.service;
};

module.exports = HttpWebHookStatelessSwitchAccessory;