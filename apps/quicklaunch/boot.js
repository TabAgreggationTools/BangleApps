{
  const storage = require("Storage");
  let launchApp = function(trace) {
    // The phone may have changed settings while the clock was active.
    let settings = storage.readJSON("quicklaunch.json", true) || {};
    let app = settings[trace+"app"];
    if (app && app.src) {
      settings.trace = trace;
      storage.writeJSON("quicklaunch.json", settings);
      if (app.name == "Show Launcher") {
        Bangle.showLauncher();
      } else if (!storage.read(app.src)) {
        E.showMessage(app.src+"\n"+/*LANG*/"was not found"+".", "Quick Launch");
        setTimeout(load, 2000);
      } else {require("launch_utils").loadApp(app);}
    }
  };

  Bangle.on("touch", (_,e) => {
    if (!Bangle.CLOCK) return;
    if (Bangle.CLKINFO_FOCUS) return;
    let R = Bangle.appRect;
    if (e.x < R.x || e.x > R.x2 || e.y < R.y || e.y > R.y2 ) return;
    launchApp("t");
  });

  Bangle.on("swipe", (lr,ud) => {
    if (!Bangle.CLOCK) return;
    if (Bangle.CLKINFO_FOCUS) return;
    let trace = ud == -1 ? "u" : ud == 1 ? "d" : lr == -1 ? "l" : lr == 1 ? "r" : "";
    if (trace) launchApp(trace);
  });
}
