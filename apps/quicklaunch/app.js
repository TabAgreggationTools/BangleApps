{
  const R = Bangle.appRect;
  g.clearRect(R); // clear immediately to increase perceived snappiness.

  const storage = require("Storage");
  let settings = storage.readJSON("quicklaunch.json", true) || {};
  // Resolve the last extension screen, including when opened from app history.
  const screenPath = (settings, trace) => {
    let path = "";
    if (typeof trace != "string") return path;
    for (let i=0; i<trace.length && /[lrudt]/.test(trace[i]); i++) {
      let app = settings[path+trace[i]+"app"];
      if (!app || app.src != "quicklaunch.app.js") break;
      path += trace[i];
    }
    return path;
  };
  let trace = screenPath(settings, settings.trace);

  const draw = () => {
    // Draw app hints
    g.reset().clearRect(R).setFont("Vector", 11)
      .setFontAlign(0,1,3).drawString((settings[trace+"lapp"]||{}).name||"", R.x2, R.y+R.h/2)
      .setFontAlign(0,1,1).drawString((settings[trace+"rapp"]||{}).name||"", R.x, R.y+R.h/2)
      .setFontAlign(0,1,0).drawString((settings[trace+"uapp"]||{}).name||"", R.x+R.w/2, R.y2)
      .setFontAlign(0,-1,0).drawString((settings[trace+"dapp"]||{}).name||"", R.x+R.w/2, R.y)
      .setFontAlign(0,0,0).drawString((settings[trace+"tapp"]||{}).name||"", R.x+R.w/2, R.y+R.h/2);
  };
  draw(); // draw asap to increase perceived snappiness.

  let launchApp = function(direction) {
    // Read again before changing trace. A phone save may have arrived while
    // this extension was open.
    settings = storage.readJSON("quicklaunch.json", true) || {};
    if (screenPath(settings, trace) != trace) {
      Bangle.showClock();
      return;
    }
    let next = trace + direction, app = settings[next+"app"];
    if (!app || !app.src) return;
    settings.trace = next;
    storage.writeJSON("quicklaunch.json", settings);
    if (app.src == "quicklaunch.app.js") {
      trace = next;
      draw();
    } else if (app.name == "Show Launcher") Bangle.showLauncher();
    else if (!storage.read(app.src)) {
      E.showMessage(app.src+"\n"+/*LANG*/"was not found"+".", "Quick Launch");
    } else require("launch_utils").loadApp(app);
  };

  let touchHandler = (_,e) => {
    if (e.type == 2) return;
    let R = Bangle.appRect;
    if (e.x < R.x || e.x > R.x2 || e.y < R.y || e.y > R.y2 ) return;
    launchApp("t");
  };

  let swipeHandler = (lr,ud) => {
    let direction = ud == -1 ? "u" : ud == 1 ? "d" : lr == -1 ? "l" : lr == 1 ? "r" : "";
    if (direction) launchApp(direction);
  };

  let onLongTouchDoPause = (e)=>{
    if (e.b == 1 && timeoutToClock) {clearTimeout(timeoutToClock); timeoutToClock = false;}
    if (e.b == 0 && !timeoutToClock) updateTimeoutToClock();
  };

  let saveAndClear = ()=> {
    E.removeListener("kill", saveAndClear);
    if (timeoutToClock) clearTimeout(timeoutToClock); // Compatibility with Fastload Utils.
  }

  Bangle.setUI({
    mode: "custom",
    touch: touchHandler,
    swipe : swipeHandler,
    drag : onLongTouchDoPause,
    remove: saveAndClear
  });

  E.on("kill", saveAndClear)

  "Bangle.loadWidgets()"; // Hack: Fool Fastload Utils that we call Bangle.loadWidgets(). This way we get the fastest possibe loading in whichever environment we find ourselves.

  // taken from Icon Launcher with some alterations
  let timeoutToClock;
  const updateTimeoutToClock = function(){
    let time = 1500; // milliseconds
    if (timeoutToClock) clearTimeout(timeoutToClock);
    timeoutToClock = setTimeout(Bangle.showClock,time);
  };
  updateTimeoutToClock();

}
