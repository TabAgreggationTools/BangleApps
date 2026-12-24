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
const elements = Object.fromEntries(["directions","save","status","reload","config"].map(k => [k, new Element()]));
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
dirs.forEach(d => {
  fields[d[2]].action.value = " test." + d[2] + " ";
  fields[d[2]].name.value = " " + d[2] + " ";
});
elements.config.events.submit({preventDefault() {}});
dirs.forEach(d => assert.deepStrictEqual(stored[d[2]], {action:"test." + d[2], name:d[2]}));
fields.up.action.value = "";
elements.reload.events.click();
assert.equal(fields.up.action.value, "test.up");
console.log("Swipe Tasker checks passed");
