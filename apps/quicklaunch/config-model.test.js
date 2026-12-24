const assert = require("assert");
const model = require("./config-model");
const apps = [{name:"Clock", src:"clock.js", type:"clock"},
  {name:"App", src:"app.js", type:"app"}];
const options = model.choices(apps);
const none = options[0], launcher = options[1], extension = options[2];

// Missing files start with all five gestures, without modifying the input list.
let settings = model.initialize(null);
assert.deepStrictEqual(Object.keys(settings).sort(), ["dapp", "lapp", "rapp", "tapp", "uapp"]);
assert.deepStrictEqual(model.missing(settings, options), []);
assert.strictEqual(apps.length, 2);
assert.throws(() => model.initialize("{"));
assert.throws(() => model.initialize("null"));
assert.throws(() => model.choices(undefined));

// Retain saved metadata, trace and unrelated settings, including renamed apps.
settings = model.initialize(JSON.stringify({
  lapp:{name:"Old name", src:"app.js", wid:false, extra:42},
  trace:"l", custom:{enabled:true}
}));
assert.strictEqual(model.match(settings.lapp, options), 4);
model.select(settings, "lapp", options[4]);
assert.deepStrictEqual(settings.lapp, {name:"Old name", src:"app.js", wid:false, extra:42});
model.select(settings, "rapp", launcher);
assert.strictEqual(settings.trace, "l");
assert.deepStrictEqual(settings.custom, {enabled:true});

// Missing selections remain intact and block saving until explicitly replaced.
settings = model.initialize('{"lapp":{"name":"Removed","src":"gone.js"},"tapp":null}');
assert.deepStrictEqual(model.missing(settings, options).sort(), ["lapp", "tapp"]);
assert.strictEqual(settings.lapp.src, "gone.js");
model.select(settings, "lapp", none);
model.select(settings, "tapp", options[3]);
assert.deepStrictEqual(model.missing(settings, options), []);

// Extensions create five children at every level and remove all descendants.
model.select(settings, "uapp", extension);
model.select(settings, "ulapp", extension);
model.select(settings, "ultapp", extension);
model.select(settings, "ultdapp", options[4]);
model.select(settings, "rapp", extension);
assert.strictEqual(settings.ulrapp.name, "");
assert.strictEqual(settings.ulttapp.name, "");
assert.deepStrictEqual(model.sources(settings).sort(), ["app.js", "clock.js"]);
settings.trace = "ultd";
model.select(settings, "ulapp", none);
assert.strictEqual(settings.trace, "ul");
assert.strictEqual(settings.ulapp.name, "");
assert(!Object.keys(settings).some(k => /^ul[lrudt]+app$/.test(k)));
assert.strictEqual(settings.rapp.src, extension.src);
assert.strictEqual(settings.urlapp, undefined);
model.repairTrace(settings);
assert.strictEqual(settings.trace, "ul");
// The extension screen can resolve the repaired trace and its parent.
const screen = settings.trace.length && settings[settings.trace + "app"].src === extension.src
  ? settings.trace : settings.trace.slice(0, -1);
model.gestures.forEach(g => assert(settings[screen + g + "app"]));

settings.trace = "uxt";
model.repairTrace(settings);
assert.strictEqual(settings.trace, "u");
settings.trace = "ulxxx";
model.repairTrace(settings);
assert.strictEqual(settings.trace, "ul");

// Repairing a malformed extension choice preserves its child tree.
settings = model.initialize('{"lapp":{"name":"Wrong","src":"quicklaunch.app.js"},"lrapp":{"name":"App","src":"app.js"}}');
assert.deepStrictEqual(model.missing(settings, options), ["lapp"]);
model.select(settings, "lapp", extension);
assert.deepStrictEqual(model.missing(settings, options), []);
assert.strictEqual(settings.lrapp.src, "app.js");
console.log("Quick Launch configuration model tests passed");
