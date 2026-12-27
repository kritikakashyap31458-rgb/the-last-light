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
  lightOn: true
};
const remote = { x: canvas.width / 2 + 40, y: canvas.height / 2, lightOn: true, connected: false };

let pointer = null;
let peer = null;
let conn = null;

function bindConn(c) {
  conn = c;
  conn.on("open", () => {
    remote.connected = true;
    statusEl.textContent = "Connected";
  });
  conn.on("data", (data) => {
    if (data && data.type === "state") {
      remote.x = data.x * canvas.width;
      remote.y = data.y * canvas.height;
      remote.lightOn = data.lightOn;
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
  if (e.target === canvas) pointer = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener("pointermove", (e) => {
  if (pointer) pointer = { x: e.clientX, y: e.clientY };
});
window.addEventListener("pointerup", () => {
  pointer = null;
});
canvas.addEventListener("dblclick", () => {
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

  if (conn && conn.open && ts - lastSend > 60) {
    lastSend = ts;
    conn.send({
      type: "state",
      x: player.x / canvas.width,
      y: player.y / canvas.height,
      lightOn: player.lightOn
    });
  }

  ctx.fillStyle = "#050608";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawLight(player.x, player.y, player.lightOn, player.battery, true);
  if (remote.connected) {
    drawLight(remote.x, remote.y, remote.lightOn, 100, false);
  }

  batEl.textContent = Math.round(player.battery);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
