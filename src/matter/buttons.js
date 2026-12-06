const { CONTEXT_FROM_WEBHOOK } = require('../Constants');
const { enabledEvents } = require('../homekit/pressEvents');
const gestures = ['singlePress', 'doublePress', 'longPress'];
const multiPressDelay = 300;

function button(service, Characteristic, enabled) {
  const press = service.getCharacteristic(Characteristic.ProgrammableSwitchEvent);
  return {
    type: 'GenericSwitch',
    state: () => ({ switch: { numberOfPositions: 2, currentPosition: 0, multiPressMax: 2, multiPressDelay } }),
    subscribe({ matter, uuid, log }) {
      let pending = Promise.resolve();
      press.on('change', ({ newValue, context }) => {
        if (context !== CONTEXT_FROM_WEBHOOK || !enabled.includes(newValue)) return;
        // Each webhook already identifies a complete gesture. Give matter.js
        // time to finish its multi-press sequence before starting the next one.
        pending = pending.then(() => matter.switch.emitGesture(uuid, gestures[newValue]))
          .then(() => new Promise(resolve => setTimeout(resolve, multiPressDelay + 20)))
          .catch(error => log.error('Could not relay button press: %s', error.message));
      });
    }
  };
}

function statelessSwitch(accessory, write, matter, Characteristic) {
  const mappings = [];
  for (const [index, config] of accessory.buttons.entries()) {
    const enabled = enabledEvents(config);
    if (!enabled.length) continue;
    if (!config.name || accessory.buttons.filter(b => b.name === config.name).length !== 1) {
      accessory.log.warn('Matter buttons on "%s" need unique names.', accessory.name);
      continue;
    }
    mappings.push(Object.assign(button(accessory.service[index], Characteristic, enabled), {
      identity: JSON.stringify([accessory.id, config.name]),
      name: accessory.name + ' ' + config.name
    }));
  }
  return mappings;
}

function pushButton(accessory, write, matter, Characteristic) {
  const on = accessory.service.getCharacteristic(Characteristic.On);
  return {
    type: 'OnOffOutlet',
    model: 'Webhook Push Button',
    state: () => ({ onOff: { onOff: on.value === true } }),
    handlers: { onOff: { on: () => write('On', true), off: () => write('On', false) } },
    subscribe({ report }) {
      on.on('change', () => setImmediate(report));
    }
  };
}

function doorbell(accessory, write, matter, Characteristic) {
  if (accessory.enabledEvents.length) return button(accessory.service[0], Characteristic, accessory.enabledEvents);
}

module.exports = { statelessSwitch, doorbell, pushButton };
