const keys = ['single_press', 'double_press', 'long_press'];
function enabledEvents(config) {
  return [0, 1, 2].filter(index => config[keys[index]] !== false);
}
function configureEvents(characteristic, enabled) {
  if (enabled.length) {
    characteristic.setProps({ minValue: enabled[0], maxValue: enabled[enabled.length - 1], validValues: enabled });
  }
}
module.exports = { enabledEvents, configureEvents };
