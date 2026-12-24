var settings, options, original, path = "", dirty = false, busy = false;
var names = {l:"Left", r:"Right", u:"Up", d:"Down", t:"Tap"};
var statusElement = document.getElementById("status");
var saveButton = document.getElementById("save");
var reloadButton = document.getElementById("reload");
var missingButton = document.getElementById("missing");
var generation = 0;

// Read .info files directly because launch_utils.cache does not include its
// filter options in the cache key.
function installedApps() {
  var storage = require("Storage");
  return storage.list(/\.info$/).map(function(file) {
    var app = storage.readJSON(file, 1);
    return app && {name:app.name, type:app.type, icon:app.icon, src:app.src, sortorder:app.sortorder};
  }).filter(function(app) {
    return app && (app.type == "app" || app.type == "clock" || app.type == "launch" || !app.type);
  }).sort(function(a, b) {
    var order = (0|a.sortorder) - (0|b.sortorder);
    return order || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  }).map(function(app) {
    delete app.sortorder;
    return app;
  });
}

function installedAppsCode() {
  return "(" + installedApps.toString() + ")()";
}

function message(text) {
  statusElement.textContent = text;
}

// Ignore late replies after a timeout or a subsequent request.
function evaluate(code, callback) {
  var current = ++generation;
  var timeout = setTimeout(function() {
    if (current !== generation) return;
    generation++;
    callback(null);
  }, 20000);
  Puck.eval(code, function(result) {
    if (current !== generation) return;
    clearTimeout(timeout);
    callback(result);
  });
}

function loadSettings() {
  busy = true;
  settings = undefined;
  options = undefined;
  dirty = false;
  path = "";
  render();
  message("Loading watch settings and installed apps…");
  evaluate('(function(){var storage=require("Storage"),s=storage.read("quicklaunch.json");' +
    'return {raw:s===undefined?null:s,settings:s===undefined?{}:storage.readJSON("quicklaunch.json",true),' +
    'apps:' + installedAppsCode() + '};})()', function(result) {
    busy = false;
    try {
      if (!result || !(result.raw === null || typeof result.raw == "string"))
        throw new Error("Could not read watch settings.");
      var loadedOptions = QuickLaunchModel.choices(result.apps);
      var loadedSettings = QuickLaunchModel.initialize(result.raw, result.settings);
      original = result.raw;
      options = loadedOptions;
      settings = loadedSettings;
      message("Installed apps and settings loaded from watch.");
    } catch (error) {
      message("Load failed. No settings were changed. " + error.message + " Refresh from watch to retry.");
    }
    render();
  });
}

function pathName(p) {
  return p ? p.split("").map(function(g) { return names[g]; }).join(" / ") : "Clock";
}

function optionName(option) {
  if (!option.name) return "(none)";
  if (option.src === "quicklaunch.app.js") return "Extension";
  if (option.src === "no source") return "Show Launcher";
  return option.name;
}

function render() {
  var navigation = document.getElementById("navigation");
  var container = document.getElementById("gestures");
  navigation.textContent = "";
  container.textContent = "";
  reloadButton.disabled = busy;
  saveButton.disabled = true;
  missingButton.hidden = true;
  if (!settings || !options) return;
  var missing = QuickLaunchModel.missing(settings, options);
  saveButton.disabled = busy || missing.length > 0 || !dirty;
  missingButton.hidden = !missing.length;
  missingButton.disabled = busy;
  var heading = document.createElement("h5");
  heading.textContent = pathName(path);
  navigation.appendChild(heading);
  if (path) {
    var back = document.createElement("button");
    back.className = "btn btn-sm";
    back.textContent = "Back";
    back.disabled = busy;
    back.onclick = function() {
      path = path.slice(0, -1);
      render();
    };
    navigation.appendChild(back);
  }
  QuickLaunchModel.gestures.forEach(function(g) {
    var key = path + g + "app", value = settings[key];
    var selected = QuickLaunchModel.match(value, options);
    var group = document.createElement("div");
    group.className = "form-group";
    var label = document.createElement("label");
    label.className = "form-label";
    label.textContent = names[g];
    label.htmlFor = "gesture-" + g;
    group.appendChild(label);
    var select = document.createElement("select");
    select.id = label.htmlFor;
    select.className = "form-select";
    select.disabled = busy;
    if (selected < 0) {
      var unavailable = document.createElement("option");
      unavailable.textContent = "Unavailable: " + (value && (value.name || value.src) || "invalid selection");
      unavailable.value = "-1";
      unavailable.disabled = true;
      select.appendChild(unavailable);
    }
    options.forEach(function(option, i) {
      var item = document.createElement("option");
      item.value = String(i);
      item.textContent = optionName(option);
      if (option.src && options.some(function(other, j) {
        return j !== i && optionName(other) === optionName(option);
      })) item.textContent += " (" + option.src + ")";
      select.appendChild(item);
    });
    select.value = String(selected);
    select.onchange = function() {
      var option = options[Number(select.value)];
      if (!option || busy) return;
      QuickLaunchModel.select(settings, key, option);
      dirty = true;
      message("Changes are not saved yet.");
      render();
    };
    group.appendChild(select);
    if (QuickLaunchModel.isExtension(value)) {
      var open = document.createElement("button");
      open.className = "btn btn-sm mt-1";
      open.textContent = "Configure extension";
      open.disabled = busy;
      open.onclick = function() { path += g; render(); };
      group.appendChild(open);
    }
    container.appendChild(group);
  });
}

missingButton.onclick = function() {
  var missing = QuickLaunchModel.missing(settings, options);
  if (missing.length) {
    path = missing[0].slice(0, -4);
    render();
    message("Replace the unavailable selection before saving.");
  }
};

reloadButton.onclick = function() {
  if (!busy && (!dirty || confirm("Discard unsaved changes and refresh from watch?"))) loadSettings();
};

// Compare the original file on the watch before writing, preserving changes
// made elsewhere while this page was open.
function quote(value) {
  return JSON.stringify(value).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

saveButton.onclick = function() {
  if (busy || !settings || QuickLaunchModel.missing(settings, options).length || !dirty) return;
  busy = true;
  render();
  message("Saving…");
  QuickLaunchModel.repairTrace(settings);
  var data = JSON.stringify(settings);
  var sources = QuickLaunchModel.sources(settings);
  var code = '(function(){try{var s=require("Storage"),raw=s.read("quicklaunch.json");' +
    'if(raw===undefined)raw=null;if(raw!==' + quote(original) + ')return "changed";' +
    'var apps=' + installedAppsCode() + ';' +
    'if(!Array.isArray(apps)||!' + quote(sources) + '.every(function(src){' +
    'return apps.some(function(app){return app&&app.src===src;});}))return "apps changed";' +
    'var data=' + quote(data) + ';s.write("quicklaunch.json",data);' +
    'return s.read("quicklaunch.json")===data?"saved":"failed";}catch(e){return "failed";}})()';
  evaluate(code, function(result) {
    busy = false;
    if (result === "saved") {
      original = data;
      dirty = false;
      message("Settings saved.");
    } else {
      message(result === "changed" ? "Watch settings changed. Refresh from watch before saving." :
        result === "apps changed" ? "Installed apps changed. Refresh from watch before saving." :
          "Save could not be verified. Refresh from watch to check the settings.");
    }
    render();
  });
};

function onInit() {
  loadSettings();
}
