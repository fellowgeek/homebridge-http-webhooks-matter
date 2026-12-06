// Each HTTP write may affect several cached fields. Only a successful, newer
// write or an explicit device report for one of those fields supersedes it.
function deviceReport(accessory, ...fields) {
  if (!accessory.reportMatter) return;
  const revision = ++accessory.writeRevision;
  for (const field of fields) accessory.confirmedWrites.set(field, revision);
  accessory.reportMatter();
}

function writeCallback(accessory, fields, save, callback, matchesReport) {
  if (!accessory.reportMatter) {
    save();
    return callback;
  }
  const revision = ++accessory.writeRevision;
  return error => {
    if (!error && fields.some(field => accessory.confirmedWrites.get(field) > revision)) {
      if (!matchesReport || !matchesReport()) error = new Error('Device state changed while the HTTP command was pending.');
    } else if (!error) {
      for (const field of fields) accessory.confirmedWrites.set(field, revision);
      save();
    }
    callback(error);
    // Matter applies its command result after the handler returns. Reconcile
    // both successful commands and rollbacks with the latest device feedback.
    accessory.reportMatter();
  };
}

module.exports = { deviceReport, writeCallback };
