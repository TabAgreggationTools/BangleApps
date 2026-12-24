const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

class Element {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this._textContent = "";
    this.value = "";
  }
  set textContent(value) { this._textContent = value; this.children = []; }
  get textContent() { return this._textContent; }
  appendChild(child) { this.children.push(child); }
  focus() { this.focused = true; }
  scrollIntoView() { this.scrolled = true; }
}

function createInterface(raw, installed) {
  const elements = {};
  for (const id of ["status", "save", "reload", "missing", "navigation", "gestures"])
    elements[id] = new Element(id);
  const watch = {raw, installed, fail: false, writes: 0};
  const storage = {
    read() { return watch.raw; },
    list(pattern) { return watch.installed.map((app, i) => i + ".info").filter(f => pattern.test(f)); },
    readJSON(file) {
      if (file !== "quicklaunch.json") return watch.installed[parseInt(file, 10)];
      // The mock accepts the relaxed object syntax produced by Espruino.
      // Only test fixtures are evaluated here.
      try {
        return JSON.parse(JSON.stringify(vm.runInNewContext("(" + watch.raw + ")", {}, {timeout: 100})));
      } catch (error) { return undefined; }
    },
    write(name, data) {
      assert.strictEqual(name, "quicklaunch.json");
      watch.raw = data;
      watch.writes++;
    }
  };
  const watchContext = vm.createContext({
    require(name) {
      if (name === "Storage") return storage;
      if (name === "launch_utils") return {
        cache(opts) {
          // Simulate an existing cache built without clocks or launchers.
          return {apps: watch.installed.filter(app => app.type === "app")};
        }
      };
      throw new Error("Unexpected module: " + name);
    }
  });
  const context = vm.createContext({
    document: {
      getElementById(id) {
        function find(element) {
          if (element.id === id) return element;
          for (const child of element.children) {
            const result = find(child);
            if (result) return result;
          }
        }
        return elements[id] || find(elements.gestures);
      },
      createElement(tag) { return new Element(tag); }
    },
    Puck: {
      eval(code, callback) {
        let result = null;
        if (!watch.fail) {
          try { result = vm.runInContext(code, watchContext); } catch (error) { result = null; }
        }
        callback(result);
      }
    },
    setTimeout() { return 1; },
    clearTimeout() {},
    confirm() { return true; }
  });
  for (const file of ["config-model.js", "interface.js"])
    vm.runInContext(fs.readFileSync(path.join(__dirname, file), "utf8"), context, {filename: file});
  context.onInit();
  function control(direction) { return context.document.getElementById("gesture-" + direction); }
  function select(index, option, prefix = "") {
    const controlElement = control(prefix + ["l", "r", "u", "d", "t"][index]);
    assert(controlElement, "Missing gesture control");
    controlElement.value = String(option);
    controlElement.onchange();
  }
  return {watch, elements, context, select, control};
}

const apps = [{name: "Clock", src: "clock.js", type: "clock"},
  {name: "App", src: "app.js", type: "app", sortorder: 1}];

// Load, edit a gesture and a nested extension, then save.
let ui = createInterface(undefined, apps);
assert.strictEqual(ui.elements.gestures.children.length, 5);
assert(ui.elements.save.disabled);
// The phone must offer the clock even when the launcher cache omitted it.
let choices = ui.elements.gestures.children[0].children.find(e => e.tagName === "select");
assert(choices.children.some(e => e.textContent === "Clock"));
ui = createInterface(undefined, apps.concat([
  {name: "Launcher", src: "launch.js", type: "launch"},
  {name: "Widget", src: "widget.js", type: "widget"}
]));
choices = ui.elements.gestures.children[0].children.find(e => e.tagName === "select");
assert(choices.children.some(e => e.textContent === "Launcher"));
assert(!choices.children.some(e => e.textContent === "Widget"));
ui = createInterface(undefined, apps);
ui.select(0, 2); // Extension
assert(ui.control("lt"));
ui.select(4, 4, "l"); // App
assert(!ui.elements.save.disabled);
ui.elements.save.onclick();
assert.strictEqual(ui.watch.writes, 1);
let saved = JSON.parse(ui.watch.raw);
assert.strictEqual(saved.lapp.src, "quicklaunch.app.js");
assert.strictEqual(saved.ltapp.src, "app.js");
assert.strictEqual(saved.llapp.name, "");

// Saved extensions render inline at every depth and missing fields receive focus.
const ext = {name: "Extension", src: "quicklaunch.app.js"};
ui = createInterface(JSON.stringify({
  lapp: ext, llapp: ext, lltapp: {name: "Removed", src: "gone.js"},
  rapp: ext, rtapp: ext, rtuapp: {name: "App", src: "app.js"}, trace: "llt"
}), apps);
assert(ui.control("llx") === undefined);
for (const prefix of ["", "l", "ll", "r", "rt"])
  for (const direction of "lrudt") assert(ui.control(prefix + direction));
const leftGroup = ui.elements.gestures.children[0];
const leftFields = leftGroup.children.find(e => e.tagName === "fieldset");
assert(leftFields);
assert.strictEqual(leftFields.children[0].textContent, "Left extension");
const leftLeftGroup = leftFields.children[1];
assert.strictEqual(leftLeftGroup.children[0].textContent, "Left / Left");
assert.strictEqual(leftLeftGroup.children[0].htmlFor, "gesture-ll");
assert.strictEqual(leftLeftGroup.children[1].id, "gesture-ll");
assert(leftLeftGroup.children.some(e => e.tagName === "fieldset"));
assert(!ui.control("ul"));
assert(ui.elements.save.disabled);
ui.elements.missing.onclick();
assert(ui.control("llt").focused && ui.control("llt").scrolled);
ui.select(4, 3, "ll"); // Replace the missing assignment with a clock.
ui.select(0, 4); // Replace the left extension and remove its descendants.
assert(!ui.control("ll"));
assert(!ui.control("llt"));
assert(ui.control("rtu"));
ui.select(0, 2, "rt"); // Create another extension inline.
for (const direction of "lrudt") assert(ui.control("rtl" + direction));
ui.select(4, 4, "rtl");
assert(!ui.elements.save.disabled);
ui.elements.save.onclick();
saved = JSON.parse(ui.watch.raw);
assert.strictEqual(saved.lapp.src, "app.js");
assert.strictEqual(saved.llapp, undefined);
assert.strictEqual(saved.lltapp, undefined);
assert.strictEqual(saved.rtltapp.src, "app.js");
assert.strictEqual(saved.trace, "l");

// Relaxed Espruino JSON loads without losing the original bytes for the guard.
const relaxed = "{lapp:{name:'App',src:'app.js',wid:true},trace:'l',custom:42}";
ui = createInterface(relaxed, apps);
assert.strictEqual(ui.elements.gestures.children.length, 5);
assert(!ui.elements.status.textContent.includes("failed"));
ui.select(1, 3);
ui.elements.save.onclick();
saved = JSON.parse(ui.watch.raw);
assert.strictEqual(saved.lapp.wid, true);
assert.strictEqual(saved.rapp.src, "clock.js");
assert.strictEqual(saved.custom, 42);
assert.strictEqual(saved.trace, "l");
assert.strictEqual(ui.watch.writes, 1);

ui = createInterface(relaxed, apps);
ui.select(1, 3);
ui.watch.raw = relaxed + " "; // Same data, different storage bytes.
ui.elements.save.onclick();
assert.strictEqual(ui.watch.writes, 0);
assert(ui.elements.status.textContent.includes("Watch settings changed"));

for (const invalid of ["null", "[]", "42", "{broken"]) {
  ui = createInterface(invalid, apps);
  assert(ui.elements.save.disabled);
  assert(ui.elements.missing.hidden);
  ui.elements.save.onclick();
  assert.strictEqual(ui.watch.writes, 0);
}
const html = fs.readFileSync(path.join(__dirname, "interface.html"), "utf8");
assert(/\[hidden\]\s*\{\s*display:\s*none\s*!important/.test(html));

// An unavailable assignment remains visible and prevents saving.
ui = createInterface('{"lapp":{"name":"Removed","src":"gone.js"},"trace":"l"}', apps);
let select = ui.elements.gestures.children[0].children.find(e => e.tagName === "select");
assert.strictEqual(select.value, "-1");
assert(select.children[0].textContent.includes("Removed"));
ui.select(1, 3);
assert(ui.elements.save.disabled);
ui.elements.save.onclick();
assert.strictEqual(ui.watch.writes, 0);
ui.elements.missing.onclick();
ui.select(0, 0);
assert(!ui.elements.save.disabled);
ui.elements.save.onclick();
assert.strictEqual(ui.watch.writes, 1);
assert.strictEqual(JSON.parse(ui.watch.raw).trace, "l");

// Reject settings changes and uninstalled selections discovered at save time.
ui = createInterface(undefined, apps);
ui.select(0, 4);
ui.watch.raw = '{"trace":"r"}';
ui.elements.save.onclick();
assert.strictEqual(ui.watch.writes, 0);
assert(ui.elements.status.textContent.includes("Watch settings changed"));
ui = createInterface(undefined, apps);
ui.select(0, 4);
ui.watch.installed = apps.slice(0, 1);
ui.elements.save.onclick();
assert.strictEqual(ui.watch.writes, 0);
assert(ui.elements.status.textContent.includes("Installed apps changed"));

// Failed or malformed loads cannot write, and reload can recover.
ui = createInterface("{", apps);
assert(ui.elements.status.textContent.includes("Load failed"));
assert(ui.elements.save.disabled);
ui.elements.save.onclick();
assert.strictEqual(ui.watch.writes, 0);
ui.watch.raw = undefined;
ui.watch.fail = true;
ui.elements.reload.onclick();
assert(ui.elements.save.disabled);
ui.watch.fail = false;
ui.elements.reload.onclick();
assert.strictEqual(ui.elements.gestures.children.length, 5);
ui.select(4, 3);
ui.elements.save.onclick();
assert.strictEqual(ui.watch.writes, 1);
console.log("Quick Launch phone interface integration tests passed");
