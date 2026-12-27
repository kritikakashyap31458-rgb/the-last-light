 const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const batEl = document.getElementById("bat");
const statusEl = document.getElementById("status");
const roomInput = document.getElementById("room");
const hostBtn = document.getElementById("hostBtn");
const joinBtn = document.getElementById("joinBtn");

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resize();
window.addEventListener("resize", resize);

const player = {
  x: canvas.width / 2,
  y: canvas.height / 2,
  speed: 2.6,
  battery: 100,
  lightOn: true,
  score: 0,
  caught: 0
};
const remote = { x: canvas.width / 2 + 40, y: canvas.height / 2, lightOn: true, connected: false };

const orb = {
  x: Math.max(60, Math.random() * (canvas.width - 120)),
  y: Math.max(90, Math.random() * (canvas.height - 140))
};

const threat = {
  x: 80,
  y: 120,
  state: "Patrol",
  targetX: canvas.width * 0.75,
  targetY: canvas.height * 0.7,
  lastHit: 0
};

let pointer = null;
let peer = null;
let conn = null;
let audioCtx = null;
let lastPulse = 0;

function unlockAudio() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
}

function playPulse(intensity) {
  if (!audioCtx || audioCtx.state !== "running") return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(58 + intensity * 24, now);
  osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);
  gain.gain.setValueAtTime(0.04 + intensity * 0.1, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.17);
}

function respawnOrb() {
  orb.x = Math.max(60, Math.random() * (canvas.width - 120));
  orb.y = Math.max(90, Math.random() * (canvas.height - 140));
}

function bindConn(c) {
  conn = c;
  conn.on("open", () => {
    remote.connected = true;
    statusEl.textContent = "Connected";
  });
  conn.on("data", (data) => {
    if (!data) return;
    if (data.type === "state") {
      remote.x = data.x * canvas.width;
      remote.y = data.y * canvas.height;
      remote.lightOn = data.lightOn;
    } else if (data.type === "orb") {
      orb.x = data.x * canvas.width;
      orb.y = data.y * canvas.height;
    } else if (data.type === "threat") {
      threat.x = data.x * canvas.width;
      threat.y = data.y * canvas.height;
      threat.state = data.state;
    }
  });
  conn.on("close", () => {
    remote.connected = false;
    statusEl.textContent = "Disconnected";
  });
}

function getRoomId() {
  const raw = (roomInput.value || "lastlight-room1").trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  return "tll-" + (raw || "room1");
}

hostBtn.addEventListener("click", () => {
  unlockAudio();
  if (peer) peer.destroy();
  const id = getRoomId();
  statusEl.textContent = "Hosting...";
  peer = new Peer(id);
  peer.on("open", () => {
    statusEl.textContent = "Room ready: " + (roomInput.value || "lastlight-room1");
  });
  peer.on("connection", (c) => bindConn(c));
  peer.on("error", (err) => {
    statusEl.textContent = "Host err: " + err.type;
  });
});

joinBtn.addEventListener("click", () => {
  unlockAudio();
  if (peer) peer.destroy();
  const id = getRoomId();
  statusEl.textContent = "Joining...";
  peer = new Peer();
  peer.on("open", () => {
    const c = peer.connect(id);
    bindConn(c);
  });
  peer.on("error", (err) => {
    statusEl.textContent = "Join err: " + err.type;
  });
});

canvas.addEventListener("pointerdown", (e) => {
  unlockAudio();
  if (e.target === canvas) pointer = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener("pointermove", (e) => {
  if (pointer) pointer = { x: e.clientX, y: e.clientY };
});
window.addEventListener("pointerup", () => {
  pointer = null;
});
canvas.addEventListener("dblclick", () => {
  unlockAudio();
  player.lightOn = !player.lightOn;
});

function drawLight(x, y, lightOn, battery, isSelf) {
  const flicker = isSelf && battery < 20 ? Math.random() > 0.35 : true;
  const radius = lightOn && battery > 0 && flicker ? 150 : 45;
  const grad = ctx.createRadialGradient(x, y, 10, x, y, radius);
  grad.addColorStop(0, isSelf ? "rgba(255, 244, 214, 0.9)" : "rgba(147, 197, 253, 0.75)");
  grad.addColorStop(1, "rgba(5, 6, 8, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isSelf ? "#f9fafb" : "#60a5fa";
  ctx.beginPath();
  ctx.arc(x, y, 8, 0, Math.PI * 2);
  ctx.fill();
}

function updateThreat(now) {
  const candidates = [player];
  if (remote.connected) candidates.push(remote);

  let nearest = candidates[0];
  let bestDist = Math.hypot(nearest.x - threat.x, nearest.y - threat.y);
  for (const c of candidates) {
    const d = Math.hypot(c.x - threat.x, c.y - threat.y);
    if (d < bestDist) {
      bestDist = d;
      nearest = c;
    }
  }

  const detectRange = nearest.lightOn ? 240 : 120;
  if (bestDist < detectRange * 0.65) {
    threat.state = "Chase";
    threat.targetX = nearest.x;
    threat.targetY = nearest.y;
  } else if (bestDist < detectRange) {
    threat.state = "Investigate";
    threat.targetX = nearest.x;
    threat.targetY = nearest.y;
  } else if (Math.hypot(threat.targetX - threat.x, threat.targetY - threat.y) < 16) {
    threat.state = "Patrol";
    threat.targetX = Math.max(50, Math.random() * (canvas.width - 100));
    threat.targetY = Math.max(90, Math.random() * (canvas.height - 140));
  }

  const speed = threat.state === "Chase" ? 2.15 : threat.state === "Investigate" ? 1.45 : 1.0;
  const dx = threat.targetX - threat.x;
  const dy = threat.targetY - threat.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 2) {
    threat.x += (dx / dist) * speed;
    threat.y += (dy / dist) * speed;
  }

  const selfDist = Math.hypot(player.x - threat.x, player.y - threat.y);
  if (selfDist < 22 && now - threat.lastHit > 1500) {
    threat.lastHit = now;
    player.battery = Math.max(0, player.battery - 25);
    player.caught += 1;
  }
}

let lastSend = 0;
function loop(ts) {
  if (pointer) {
    const dx = pointer.x - player.x;
    const dy = pointer.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 4) {
      player.x += (dx / dist) * player.speed;
      player.y += (dy / dist) * player.speed;
    }
  }

  if (player.lightOn && player.battery > 0) {
    player.battery = Math.max(0, player.battery - 0.02);
  }

  if (Math.hypot(player.x - orb.x, player.y - orb.y) < 24) {
    player.score += 1;
    player.battery = Math.min(100, player.battery + 35);
    respawnOrb();
    if (conn && conn.open) {
      conn.send({ type: "orb", x: orb.x / canvas.width, y: orb.y / canvas.height });
    }
  }

  const isAuthority = !remote.connected || (peer && peer.id && peer.id.startsWith("tll-"));
  if (isAuthority) {
    updateThreat(ts);
  }

  const selfThreatDist = Math.hypot(player.x - threat.x, player.y - threat.y);
  const proximity = Math.max(0, Math.min(1, 1 - selfThreatDist / 260));
  const pulseInterval = Math.max(260, 1100 - proximity * 820);
  if (proximity > 0.12 && ts - lastPulse > pulseInterval) {
    lastPulse = ts;
    playPulse(proximity);
  }

  if (conn && conn.open && ts - lastSend > 60) {
    lastSend = ts;
    conn.send({
      type: "state",
      x: player.x / canvas.width,
      y: player.y / canvas.height,
      lightOn: player.lightOn
    });
    if (isAuthority) {
      conn.send({
        type: "threat",
        x: threat.x / canvas.width,
        y: threat.y / canvas.height,
        state: threat.state
      });
    }
  }

  ctx.fillStyle = "#050608";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawLight(player.x, player.y, player.lightOn, player.battery, true);
  if (remote.connected) {
    drawLight(remote.x, remote.y, remote.lightOn, 100, false);
  }

  // Collectible orb
  ctx.fillStyle = "#34d399";
  ctx.beginPath();
  ctx.arc(orb.x, orb.y, 9, 0, Math.PI * 2);
  ctx.fill();

  // Threat AI
  ctx.fillStyle = threat.state === "Chase" ? "#ef4444" : "#991b1b";
  ctx.beginPath();
  ctx.arc(threat.x, threat.y, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#fca5a5";
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillText(`${threat.state} | Orb:${player.score} | Hit:${player.caught}`, 14, canvas.height - 16);

  batEl.textContent = Math.round(player.battery);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

