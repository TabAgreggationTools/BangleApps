const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function watch(initial) {
  let raw = JSON.stringify(initial), writes = 0, ui, clock = 0, launched = [];
  const handlers = {};
  const storage = {
    readJSON() { return raw === undefined ? undefined : JSON.parse(raw); },
    read(name) { return name === "missing.js" ? undefined : "source"; },
    writeJSON(name, data) {
      assert.strictEqual(name, "quicklaunch.json");
      raw = JSON.stringify(data);
      writes++;
    }
  };
  const graphics = new Proxy({}, {get() { return () => graphics; }});
  const bangle = {
    CLOCK: true, appRect: {x: 0, y: 0, x2: 100, y2: 100, w: 100, h: 100},
    on(name, fn) { handlers[name] = fn; },
    setUI(value) { ui = value; },
    showClock() { clock++; },
    showLauncher() { launched.push("launcher"); }
  };
  const context = vm.createContext({
    Bangle: bangle, g: graphics,
    E: {on() {}, removeListener() {}, showMessage() {}},
    setTimeout() { return 1; }, clearTimeout() {},
    require(name) {
      if (name === "Storage") return storage;
      if (name === "launch_utils") return {loadApp(app) { launched.push(app.src); }};
      throw new Error(name);
    }
  });
  return {
    handlers, launched,
    run(file) { vm.runInContext(fs.readFileSync(path.join(__dirname, file), "utf8"), context); },
    set(data) { raw = JSON.stringify(data); },
    get() { return JSON.parse(raw); },
    get writes() { return writes; },
    get ui() { return ui; },
    get clock() { return clock; }
  };
}

// Repeated clock gestures must use the latest phone settings.
let w = watch({lapp: {name: "Old", src: "old.js"}, custom: 1});
w.run("boot.js");
w.handlers.swipe(-1, 0);
assert.deepStrictEqual(w.launched, ["old.js"]);
w.set({lapp: {name: "New", src: "new.js"}, custom: 2});
w.handlers.swipe(-1, 0);
assert.deepStrictEqual(w.launched, ["old.js", "new.js"]);
assert.strictEqual(w.get().custom, 2);
assert.strictEqual(w.get().trace, "l");

// An open extension uses fresh settings and never writes a stale snapshot on exit.
w = watch({trace: "l", lapp: {name: "Extension", src: "quicklaunch.app.js"},
  ltapp: {name: "Old", src: "old.js"}});
w.run("app.js");
w.set({trace: "l", lapp: {name: "Extension", src: "quicklaunch.app.js"},
  ltapp: {name: "New", src: "new.js"}, custom: 3});
w.ui.touch(0, {x: 50, y: 50});
assert.deepStrictEqual(w.launched, ["new.js"]);
assert.strictEqual(w.get().custom, 3);
w.set({trace: "l", lapp: {name: "Replacement", src: "replacement.js"}, custom: 4});
let writes = w.writes;
w.ui.touch(0, {x: 50, y: 50});
assert.strictEqual(w.clock, 1);
w.ui.remove();
assert.strictEqual(w.writes, writes);
assert.strictEqual(w.get().custom, 4);
assert.strictEqual(w.get().lapp.src, "replacement.js");
console.log("Quick Launch runtime stale-write tests passed");
