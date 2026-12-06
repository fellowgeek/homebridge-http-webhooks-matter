module.exports = function powerWriteCallback(accessory, power, save, callback, context) {
  if (!accessory.reportMatterPower) {
    save();
    return callback;
  }
  const revision = ++accessory.powerRevision;
  return error => {
    if (!error && revision < accessory.confirmedPowerRevision) {
      // A newer command or device report already supplied the current state.
      const actual = accessory.storage.getItemSync("http-webhook-" + accessory.id);
      callback(actual === power ? null : new Error("Accessory state changed while the command was pending."));
      return;
    }
    if (!error) {
      accessory.confirmedPowerRevision = revision;
      save();
      accessory.reportMatterPower(context);
    }
    callback(error);
  };
};
