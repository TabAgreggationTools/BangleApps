// Run a direction directly from Quick Launch.
exports.run = function(key) {
  const config = require("Storage").readJSON("swipetasker.json", 1) || {};
  const action = config[key] && config[key].action;
  if (typeof action === "string" && action.trim()) {
    Bluetooth.println(JSON.stringify({t:"intent", target:"broadcastreceiver", action:action.trim()}));
    Bangle.buzz(100);
  } else {
    Bangle.buzz(60);
  }
  setTimeout(() => Bangle.showClock(), 400);
};
