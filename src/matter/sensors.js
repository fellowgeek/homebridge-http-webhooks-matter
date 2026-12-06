const { sensorReading, reading } = require('./measurements');

function hundredths(value) { return value === null ? null : Math.round(value * 100); }
function illuminance(lux) {
  if (lux === null) return null;
  return lux < 1 ? 0 : Math.min(65534, Math.round(10000 * Math.log10(lux) + 1));
}
const presence = ['MotionSensor', raw => ({ occupancySensing: { occupancy: { occupied: raw === true } } })];
// HomeKit unknown/excellent/good/fair/inferior/poor to the closest Matter rating.
const airQuality = [0, 1, 1, 2, 3, 4];
const sensors = {
  airquality: ['AirQualitySensor', raw => ({ airQuality: { airQuality: airQuality[sensorReading('airquality', raw)] || 0 } })],
  smoke: ['SmokeSensor', raw => ({
    bridgedDeviceBasicInformation: { reachable: typeof raw === 'boolean' },
    smokeCoAlarm: { smokeState: raw === true ? 2 : 0, expressedState: raw === true ? 1 : 0 }
  })],
  temperature: ['TemperatureSensor', raw => ({ temperatureMeasurement: { measuredValue: hundredths(sensorReading('temperature', raw)) } })],
  humidity: ['HumiditySensor', raw => ({ relativeHumidityMeasurement: { measuredValue: hundredths(sensorReading('humidity', raw)) } })],
  light: ['LightSensor', raw => ({ illuminanceMeasurement: { measuredValue: illuminance(sensorReading('light', raw)) } })],
  contact: ['ContactSensor', raw => ({ booleanState: { stateValue: raw === true } })],
  leak: ['LeakSensor', raw => ({ booleanState: { stateValue: sensorReading('leak', raw) === 1 } })],
  motion: presence,
  occupancy: presence
};

function sensorEndpoint(accessory) {
  if (!Object.prototype.hasOwnProperty.call(sensors, accessory.type)) return;
  const [type, convert] = sensors[accessory.type];
  return { type, state: () => convert(accessory.storage.getItemSync('http-webhook-' + accessory.id)) };
}

function co2Endpoint(accessory) {
  return {
    type: 'AirQualitySensor',
    model: 'Webhook CO2 Sensor',
    state: () => ({
      airQuality: { airQuality: 0 },
      carbonDioxideConcentrationMeasurement: {
        measuredValue: reading(accessory.storage.getItemSync('http-webhook-carbon-dioxide-level-' + accessory.id), 0, 100000),
        measurementUnit: 0, measurementMedium: 0
      }
    })
  };
}

module.exports = { sensorEndpoint, co2Endpoint };
