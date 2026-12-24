// Shared by the phone interface and the Node tests.
var QuickLaunchModel = (function() {
  var gestures = ["l", "r", "u", "d", "t"];
  var none = {name:""};
  var launcher = {name:"Show Launcher", type:undefined, sortorder:-12, src:"no source"};
  var extension = {name:"Extension", type:"app", sortorder:-11, src:"quicklaunch.app.js", wid:true};

  function isObject(value) {
    return value !== null && typeof value == "object" && !Array.isArray(value);
  }

  function isExtension(value) {
    return isObject(value) && value.src === extension.src;
  }

  function choices(apps) {
    if (!Array.isArray(apps)) throw new Error("Could not load installed apps.");
    var result = [none, launcher, extension];
    apps.forEach(function(app) {
      if (isObject(app) && typeof app.name == "string" && app.name &&
          typeof app.src == "string" && app.src && app.src !== extension.src &&
          app.src !== launcher.src && !result.some(function(c) { return c.src === app.src; }))
        result.push(app);
    });
    return result;
  }

  // Match by source so renamed apps retain their saved launch information.
  function match(value, options) {
    if (!isObject(value) || typeof value.name != "string") return -1;
    if (value.name === "" && !value.src) return 0;
    if (!value.name) return -1;
    return options.findIndex(function(option, i) {
      return i > 0 && typeof value.src == "string" && value.src === option.src &&
        (i > 2 || value.name === option.name);
    });
  }

  function initialize(raw) {
    // The watch can read Espruino's relaxed JSON. Keep raw separately for
    // the write guard, and use its parsed value when supplied.
    var settings = raw === null ? {} : arguments.length > 1 ? arguments[1] : JSON.parse(raw);
    if (!isObject(settings)) throw new Error("Invalid Quick Launch settings.");
    // Only fill absent entries. Existing invalid selections need user action.
    var paths = [""];
    while (paths.length) {
      var path = paths.pop();
      gestures.forEach(function(g) {
        var key = path + g + "app";
        if (!Object.prototype.hasOwnProperty.call(settings, key)) settings[key] = {name:""};
        if (isExtension(settings[key])) paths.push(path + g);
      });
    }
    return settings;
  }

  function missing(settings, options) {
    var result = [], paths = [""];
    while (paths.length) {
      var path = paths.pop();
      gestures.forEach(function(g) {
        var key = path + g + "app", value = settings[key];
        if (match(value, options) < 0) result.push(key);
        if (isExtension(value)) paths.push(path + g);
      });
    }
    return result;
  }

  function select(settings, key, option) {
    if (!/^[lrudt]+app$/.test(key) || !isObject(option)) throw new Error("Invalid selection.");
    var old = settings[key], path = key.slice(0, -3);
    if (isExtension(old) && isExtension(option)) {
      if (old.name !== extension.name) settings[key] = Object.assign({}, old, option);
      return;
    }
    // Re-selecting the same app keeps any saved properties such as wid.
    if (isObject(old) && old.src && old.src === option.src &&
        typeof old.name == "string" && old.name && !isExtension(old) && old.src !== launcher.src) return;
    if (isExtension(old)) {
      Object.keys(settings).forEach(function(k) {
        if (/^[lrudt]+app$/.test(k) && k !== key && k.slice(0, -3).indexOf(path) === 0)
          delete settings[k];
      });
      if (typeof settings.trace == "string" && settings.trace.indexOf(path) === 0)
        settings.trace = path;
    }
    settings[key] = Object.assign({}, option);
    if (isExtension(option)) {
      gestures.forEach(function(g) { settings[path + g + "app"] = {name:""}; });
    }
  }

  function repairTrace(settings) {
    if (typeof settings.trace != "string" || !settings.trace) return;
    var valid = "", path = settings.trace;
    for (var i = 0; i < path.length; i++) {
      var key = path.slice(0, i + 1) + "app";
      if (!/^[lrudt]$/.test(path[i]) || !isObject(settings[key])) break;
      valid = path.slice(0, i + 1);
      if (!isExtension(settings[key])) break;
    }
    settings.trace = valid || "l";
  }

  function sources(settings) {
    var result = [], paths = [""];
    while (paths.length) {
      var path = paths.pop();
      gestures.forEach(function(g) {
        var value = settings[path + g + "app"];
        if (isExtension(value)) paths.push(path + g);
        else if (isObject(value) && value.src && value.src !== launcher.src)
          result.push(value.src);
      });
    }
    return result;
  }

  return {gestures:gestures, choices:choices, match:match, initialize:initialize,
    missing:missing, select:select, isExtension:isExtension, sources:sources, repairTrace:repairTrace};
})();
if (typeof module != "undefined") module.exports = QuickLaunchModel;
