// Swipe Tasker: broadcast the configured action for a swipe.
const config = require("Storage").readJSON("swipetasker.json", 1) || {};
let finished = false;
let lastSwipe = 0;

function direction(lr, ud) {
  if (lr === -1 && !ud) return "left";
  if (lr === 1 && !ud) return "right";
  if (ud === -1 && !lr) return "up";
  if (ud === 1 && !lr) return "down";
}

function arrow(cx, cy, size, dx, dy) {
  // Points are expressed along the arrow's forward and sideways axes.
  const points = [[1,0],[0,1],[0,0.42],[-1,0.42],[-1,-0.42],[0,-0.42],[0,-1]];
  let polygon = [];
  points.forEach(p => {
    polygon.push(cx + size * (p[0]*dx - p[1]*dy));
    polygon.push(cy + size * (p[0]*dy + p[1]*dx));
  });
  g.fillPoly(polygon);
}

function draw() {
  const w = g.getWidth(), h = g.getHeight();
  const size = Math.min(w, h) * 0.105;
  g.reset().clear();
  g.setColor(g.theme.fg);
  arrow(w/2, h*0.20, size, 0, -1);
  arrow(w/2, h*0.80, size, 0, 1);
  arrow(w*0.20, h/2, size, -1, 0);
  arrow(w*0.80, h/2, size, 1, 0);
  g.setFont("6x8", 2).setFontAlign(0, 0).drawString("Swipe", w/2, h/2);
}

function onSwipe(lr, ud) {
  const key = direction(lr, ud);
  const now = Date.now();
  if (!key || finished || (lastSwipe && now - lastSwipe < 500)) return;
  lastSwipe = now;
  const action = config[key] && config[key].action;
  if (typeof action !== "string" || !action.trim()) {
    Bangle.buzz(60);
    const w = g.getWidth(), h = g.getHeight();
    g.setColor(g.theme.bg).fillRect(w*0.30, h*0.43, w*0.70, h*0.57);
    g.setColor(g.theme.fg).setFont("6x8", 1).setFontAlign(0, 0).drawString("No action", w/2, h/2);
    return;
  }
  if (config.debug !== true) finished = true;
  Bluetooth.println(JSON.stringify({t:"intent", target:"broadcastreceiver", action:action.trim()}));
  Bangle.buzz(100);
  if (finished) setTimeout(() => Bangle.showClock(), 400);
  else draw();
}

draw();
Bangle.setUI({mode:"custom", swipe:onSwipe, back:() => Bangle.showClock()});
