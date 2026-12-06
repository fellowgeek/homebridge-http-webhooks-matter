// node-persist may contain either numbers or the original webhook query strings.
function reading(value, minimum, maximum) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= minimum && number <= maximum ? number : null;
}

const ranges = {
  temperature: [-100, 140], // Same range as the existing HomeKit service, in Celsius.
  humidity: [0, 100],
  light: [0, Infinity],
  leak: [0, 1],
  airquality: [0, 5]
};

function sensorReading(type, value) {
  const number = reading(value, ...ranges[type]);
  if ((type === 'leak' || type === 'airquality') && !Number.isInteger(number)) return null;
  return number;
}

module.exports = { reading, ranges, sensorReading };
