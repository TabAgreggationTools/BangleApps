// Run with: node test.js
const assert = require("assert");
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const source = name => fs.readFileSync(path.join(__dirname, name), "utf8");

function watch(config) {
  const messages = [], buzzes = [], timers = [];
  let ui, clocks = 0, now = 1000;
  const g = {
    theme:{fg:1, bg:0}, getWidth:() => 176, getHeight:() => 176
  };
  ["reset","clear","setColor","fillPoly","setFont","setFontAlign","drawString","fillRect"]
    .forEach(name => g[name] = () => g);
  const context = {
    require:name => {
      assert.equal(name, "Storage");
      return {readJSON:(file, quiet) => {
        assert.equal(file, "swipetasker.json");
        assert.equal(quiet, 1);
        return config;
      }};
    },
    g, Bluetooth:{println:s => messages.push(JSON.parse(s))},
    Bangle:{setUI:value => ui = value, buzz:n => buzzes.push(n), showClock:() => clocks++},
    Date:{now:() => now}, setTimeout:fn => timers.push(fn)
  };
  vm.runInNewContext(source("app.js"), context);
  return {swipe:(lr, ud) => ui.swipe(lr, ud), back:() => ui.back(),
    advance:() => now += 600, messages, buzzes, timers, clocks:() => clocks};
}

const dirs = [[0,-1,"up"],[0,1,"down"],[-1,0,"left"],[1,0,"right"]];
const config = Object.fromEntries(dirs.map(d => [d[2], {action:" com.test." + d[2] + " "}]));
dirs.forEach(([lr, ud, key]) => {
  const w = watch(config);
  w.swipe(lr, ud);
  w.swipe(lr, ud);
  w.advance();
  w.swipe(lr, ud);
  assert.deepStrictEqual(w.messages, [{t:"intent", target:"broadcastreceiver", action:"com.test." + key}]);
  assert.deepStrictEqual(w.buzzes, [100]);
  assert.equal(w.timers.length, 1);
  w.timers[0]();
  assert.equal(w.clocks(), 1);
});
const debugWatch = watch({...config, debug:true});
debugWatch.swipe(0,-1);
debugWatch.swipe(1,0);
debugWatch.advance();
debugWatch.swipe(1,0);
assert.deepStrictEqual(debugWatch.messages.map(m => m.action), ["com.test.up", "com.test.right"]);
assert.deepStrictEqual(debugWatch.buzzes, [100,100]);
assert.equal(debugWatch.timers.length, 0);
assert.equal(debugWatch.clocks(), 0);
debugWatch.back();
assert.equal(debugWatch.clocks(), 1);
[undefined, {}, {up:{action:"  "}}, {up:{action:42}}].forEach(config => {
  const w = watch(config);
  w.swipe(0,-1);
  w.swipe(0,-1);
  assert.equal(w.messages.length, 0);
  assert.deepStrictEqual(w.buzzes, [60]);
  assert.equal(w.timers.length, 0);
});
const diagonal = watch(config);
diagonal.swipe(1,1);
diagonal.swipe(0,0);
assert.equal(diagonal.messages.length, 0);
diagonal.back();
assert.equal(diagonal.clocks(), 1);

// Exercise the actual interface script with a minimal DOM and storage transport.
class Element {
  constructor() { this.children = []; this.events = {}; this.value = ""; }
  appendChild(child) { this.children.push(child); }
  addEventListener(name, fn) { this.events[name] = fn; }
}
const elements = Object.fromEntries(["directions","save","status","reload","config","debug"].map(k => [k, new Element()]));
let stored = {up:{action:"old", name:"Up name"}};
const document = {getElementById:k => elements[k], createElement:() => new Element()};
const Util = {
  readStorageJSON:(file, cb) => { assert.equal(file, "swipetasker.json"); cb(stored); },
  writeStorage:(file, data, cb) => { assert.equal(file, "swipetasker.json"); stored = JSON.parse(data); cb(); }
};
const html = source("interface.html");
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const ctx = vm.createContext({document, Util});
vm.runInContext(script, ctx);
vm.runInContext("onInit()", ctx);
const fields = vm.runInContext("fields", ctx);
assert.equal(fields.up.action.value, "old");
assert.equal(fields.up.name.value, "Up name");
assert.equal(elements.debug.checked, false);
dirs.forEach(d => {
  fields[d[2]].action.value = " test." + d[2] + " ";
  fields[d[2]].name.value = " " + d[2] + " ";
});
elements.debug.checked = true;
elements.config.events.submit({preventDefault() {}});
assert.equal(stored.debug, true);
dirs.forEach(d => assert.deepStrictEqual(stored[d[2]], {action:"test." + d[2], name:d[2]}));
fields.up.action.value = "";
elements.reload.events.click();
assert.equal(fields.up.action.value, "test.up");
assert.equal(elements.debug.checked, true);
elements.debug.checked = false;
elements.config.events.submit({preventDefault() {}});
assert.equal(stored.debug, false);
dirs.forEach(d => assert.deepStrictEqual(stored[d[2]], {action:"test." + d[2], name:d[2]}));
// Run the installed shortcut entry and shared module with watch APIs.
function shortcut(direction, config) {
  const events = [], timers = [], moduleExports = {};
  const context = {
    exports:moduleExports,
    require:name => {
      if (name === "staskrun") return moduleExports;
      assert.equal(name, "Storage");
      return {readJSON:(file, quiet) => {
        assert.equal(file, "swipetasker.json");
        assert.equal(quiet, 1);
        return config;
      }};
    },
    Bluetooth:{println:s => events.push(["send", JSON.parse(s)])},
    Bangle:{buzz:n => events.push(["buzz", n]), showClock:() => events.push(["clock"])},
    setTimeout:(fn, delay) => timers.push([fn, delay])
  };
  vm.runInNewContext(source("shortcut-run.js"), context);
  vm.runInNewContext(source("shortcut-" + direction + ".js"), context);
  return {events, timers};
}
dirs.forEach(([, , key]) => {
  const w = shortcut(key, {...config, debug:true});
  assert.deepStrictEqual(w.events, [["send", {t:"intent", target:"broadcastreceiver", action:"com.test." + key}], ["buzz", 100]]);
  assert.equal(w.timers.length, 1);
  assert.equal(w.timers[0][1], 400);
  w.timers[0][0]();
  assert.deepStrictEqual(w.events[2], ["clock"]);
  [undefined, {}, {[key]:{action:"  "}}, {[key]:{action:42}}].forEach(empty => {
    const blank = shortcut(key, empty);
    assert.deepStrictEqual(blank.events, [["buzz", 60]]);
    blank.timers[0][0]();
    assert.deepStrictEqual(blank.events[1], ["clock"]);
  });
});

// Verify the actual App Loader's generated primary info lists every shortcut
// file for removal and keeps configuration in its separate data list.
const metadata = JSON.parse(source("metadata.json"));
metadata.storage.forEach(file => {
  assert(file.name.length <= 28, file.name);
  assert(fs.existsSync(path.join(__dirname, file.url)), file.url);
});
assert.deepStrictEqual(metadata.data, [{name:"swipetasker.json"}]);
dirs.forEach(([, , key]) => {
  const info = JSON.parse(source("shortcut-" + key + ".info"));
  const id = "swipetasker-" + key;
  assert.equal(info.id, id);
  assert.equal(info.type, "app");
  assert.equal(info.src, id + ".app.js");
  assert.equal(info.icon, "swipetasker.img");
  assert.deepStrictEqual(info.files.split(","), [id + ".info", id + ".app.js"]);
  [id + ".info", info.src, info.icon].forEach(name => assert(metadata.storage.some(f => f.name === name), name));
});
const appInfo = require("../../core/js/appinfo.js");
global.Const = {SINGLE_APP_ONLY:false, FILES_IN_FS:false};
appInfo.createAppJSON(metadata, metadata.storage.map(f => ({name:f.name}))).then(files => {
  const info = JSON.parse(files.find(f => f.name === "swipetasker.info").content);
  assert.equal(info.src, "swipetasker.app.js");
  assert.equal(info.data, "swipetasker.json");
  metadata.storage.forEach(f => assert(info.files.split(",").includes(f.name), f.name));
  assert(!info.files.split(",").includes("swipetasker.json"));
  console.log("Swipe Tasker checks passed");
}).catch(error => { console.error(error); process.exitCode = 1; });
