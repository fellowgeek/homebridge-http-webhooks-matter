const { reading } = require('./measurements');

function cached(a, prefix, min, max, fallback) {
  const raw = a.storage.getItemSync('http-webhook-' + prefix + a.id);
  const value = reading(raw, min, max);
  return value === null ? fallback : value;
}

function action(url, write, characteristic, value) {
  if (!url) throw new Error('No HTTP action configured for ' + characteristic + '.');
  return write(characteristic, value);
}

function fan(a, write) {
  const automatic = a.enableTargetStateControls && !!a.targetStateURL;
  const on = () => !!Number(a.storage.getItemSync('http-webhook-' + a.id));
  const auto = () => automatic && Number(a.storage.getItemSync('http-webhook-targetstate-' + a.id)) === 1;
  const speed = () => on() ? cached(a, 'speed-', 0, 100, 100) : 0;
  const power = active => action(active ? a.onURL : a.offURL, write, 'Active', Number(active));
  async function setSpeed(percent) {
    if (auto()) await write('TargetFanState', 0);
    if (a.speedURL) return write('RotationSpeed', percent);
    return power(percent > 0);
  }
  return {
    type: 'Fan',
    state() {
      const percent = speed();
      const manualMode = a.speedURL ? Math.max(1, Math.ceil(percent * 3 / 100)) : 3;
      const mode = on() ? (auto() ? 5 : manualMode) : 0;
      return { fanControl: {
        fanModeSequence: a.speedURL ? (automatic ? 2 : 0) : (automatic ? 4 : 5),
        fanMode: mode, percentSetting: mode === 5 ? null : percent, percentCurrent: percent
      } };
    },
    handlers: { fanControl: {
      async fanModeChange({ fanMode }) {
        if (fanMode === 0) return a.offURL ? power(false) : setSpeed(0);
        if (fanMode === 5 && automatic) {
          if (!on()) await power(true);
          return write('TargetFanState', 1);
        }
        if (fanMode >= 1 && fanMode <= 4) return setSpeed([0, 33, 66, 100, 100][fanMode]);
        throw new Error('Unsupported fan mode.');
      },
      percentSettingChange({ percentSetting }) {
        if (percentSetting !== null) return setSpeed(percentSetting);
      }
    } }
  };
}

function covering(a, write, matter) {
  const homeKitScale = a.positionConvention === 'homekit';
  const convert = value => homeKitScale ? 100 - value : value;
  const position = prefix => cached(a, prefix, 0, 100, null);
  function lift(prefix) {
    const value = position(prefix);
    return value === null ? null : Math.round(convert(value) * 100);
  }
  return {
    type: 'WindowCovering',
    state() {
      const direction = cached(a, 'position-state-', 0, 2, 2);
      const liftStatus = (homeKitScale ? [2, 1, 0] : [1, 2, 0])[direction];
      return { windowCovering: {
        currentPositionLiftPercent100ths: lift('current-position-'),
        targetPositionLiftPercent100ths: lift('target-position-'),
        operationalStatus: { global: liftStatus, lift: liftStatus, tilt: 0 }
      } };
    },
    handlers: { windowCovering: {
      goToLiftPercentage: ({ liftPercent100thsValue }) => write('TargetPosition', convert(Math.round(liftPercent100thsValue / 100))),
      stopMotion() { throw new matter.status.InvalidAction('The covering has no stop action.'); }
    } }
  };
}

function thermostat(a, write) {
  const heat = a.thermostatMode !== 'cool', cool = a.thermostatMode !== 'heat';
  const modes = [0, 4, 3, 1]; // HomeKit off/heat/cool/auto to Matter SystemMode.
  const target = () => cached(a, 'target-temperature-', a.minValue, a.maxValue, Math.max(a.minValue, Math.min(20, a.maxValue)));
  let pending;
  function setpoint(hundredths) {
    const temperature = hundredths / 100;
    if (temperature === target()) return;
    // A mixed-mode thermostat has one physical target. matter.js can adjust
    // both setpoints during one transaction to keep them within the deadband.
    if (pending && pending.temperature === temperature) return pending.result;
    const result = action(a.setTargetTemperatureURL, write, 'TargetTemperature', temperature);
    pending = { temperature, result };
    const clear = () => { if (pending && pending.result === result) pending = undefined; };
    result.then(clear, clear);
    return result;
  }
  const handlers = {
    systemModeChange({ systemMode }) {
      const mode = modes.indexOf(systemMode);
      if (mode < 0 || (!heat && mode === 1) || (!cool && mode === 2) || ((!heat || !cool) && mode === 3)) {
        throw new Error('Unsupported thermostat mode.');
      }
      return action(a.setTargetHeatingCoolingStateURL, write, 'TargetHeatingCoolingState', mode);
    }
  };
  if (heat) handlers.occupiedHeatingSetpointChange = args => setpoint(args.occupiedHeatingSetpoint);
  if (cool) handlers.occupiedCoolingSetpointChange = args => setpoint(args.occupiedCoolingSetpoint);
  return {
    type: 'Thermostat',
    state() {
      const measured = cached(a, 'current-temperature-', -273.15, 327.67, null);
      const targetMode = cached(a, 'target-heating-cooling-state-', 0, 3, 0);
      const state = {
        externalMeasuredIndoorTemperature: measured === null ? null : Math.round(measured * 100),
        systemMode: a.supportedModes.includes(targetMode) ? modes[targetMode] : 0,
        controlSequenceOfOperation: heat ? (cool ? 4 : 2) : 0
      };
      for (const mode of [heat && 'Heat', cool && 'Cool'].filter(Boolean)) {
        state['occupied' + mode + 'ingSetpoint'] = Math.round(target() * 100);
        state['absMin' + mode + 'SetpointLimit'] = Math.round(a.minValue * 100);
        state['absMax' + mode + 'SetpointLimit'] = Math.round(a.maxValue * 100);
        state['min' + mode + 'SetpointLimit'] = state['absMin' + mode + 'SetpointLimit'];
        state['max' + mode + 'SetpointLimit'] = state['absMax' + mode + 'SetpointLimit'];
      }
      if (heat && cool) {
        state.minSetpointDeadBand = 0;
        state.thermostatRunningMode = modes[cached(a, 'current-heating-cooling-state-', 0, 2, 0)];
      }
      return { thermostat: state };
    },
    handlers: { thermostat: handlers }
  };
}

function valve(a, write, matter) {
  return {
    type: 'WaterValve',
    state() {
      const raw = a.storage.getItemSync('http-webhook-' + a.id);
      const active = typeof raw === 'boolean' ? Number(raw) : reading(raw, 0, 1);
      const fault = Number(a.storage.getItemSync('http-webhook-' + a.id + '-statusFault')) === 1;
      return { valveConfigurationAndControl: { currentState: active, targetState: active, valveFault: { generalFault: fault } } };
    },
    handlers: { valveConfigurationAndControl: {
      open({ openDuration, targetLevel }) {
        if (openDuration != null || targetLevel != null) throw new matter.status.InvalidAction('This valve supports open and close only.');
        return action(a.onURL, write, 'Active', 1);
      },
      close: () => action(a.offURL, write, 'Active', 0)
    } }
  };
}

function lock(a, write) {
  const states = [2, 1, 0, null]; // Unsecured, secured, jammed, unknown.
  return {
    type: 'DoorLock',
    state: () => ({ doorLock: {
      lockState: states[cached(a, 'lock-current-state-', 0, 3, 3)],
      lockType: 2, actuatorEnabled: true, operatingMode: 0,
      // This bitmap uses 0 for supported. Only normal operation is available.
      supportedOperatingModes: { vacation: true, privacy: true, noRemoteLockUnlock: true, passage: true, alwaysSet: 2047 }
    } }),
    handlers: { doorLock: {
      lockDoor: () => action(a.setLockTargetStateCloseURL, write, 'LockTargetState', 1),
      unlockDoor: () => action(a.setLockTargetStateOpenURL, write, 'LockTargetState', 0)
    } }
  };
}

module.exports = { fan, covering, thermostat, valve, lock };
