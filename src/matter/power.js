const { CONTEXT_LEVEL_ONLY } = require('../Constants');

module.exports = function powerEndpoint(accessory, write) {
  const light = accessory.type === 'lightbulb';
  const dimmable = light && !!accessory.brightnessURL;
  const handlers = { onOff: { on: () => write('On', true), off: () => write('On', false) } };
  if (dimmable) {
    // Matter's lighting minimum is level 1. WithOnOff at that minimum turns off.
    const percent = level => Math.max(1, Math.round(level * 100 / 254));
    handlers.levelControl = {
      moveToLevel: ({ level }) => write('Brightness', percent(level), CONTEXT_LEVEL_ONLY),
      moveToLevelWithOnOff: ({ level }) => write('Brightness', level <= 1 ? 0 : percent(level))
    };
  }
  return {
    type: light ? (dimmable ? 'DimmableLight' : 'OnOffLight') : 'OnOffOutlet',
    model: light ? 'Webhook Light' : (accessory.type === 'switch' ? 'Webhook Switch' : 'Webhook Outlet'),
    state() {
      const on = accessory.storage.getItemSync('http-webhook-' + accessory.id) === true;
      const state = { onOff: { onOff: on } };
      if (dimmable) {
        state.levelControl = { currentLevel: Math.max(1, Math.round(accessory.brightnessPercent() * 254 / 100)) };
      }
      return state;
    },
    handlers
  };
};
