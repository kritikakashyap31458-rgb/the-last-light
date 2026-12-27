const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const batEl = document.getElementById("bat");

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resize();
window.addEventListener("resize", resize);

const player = { x: canvas.width / 2, y: canvas.height / 2, speed: 2.6, battery: 100, lightOn: true };
let pointer = null;

canvas.addEventListener("pointerdown", (e) => {
  pointer = { x: e.clientX, y: e.clientY };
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

function loop() {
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
    player.battery = Math.max(0, player.battery - 0.03);
  }
  const flicker = player.battery < 20 ? Math.random() > 0.35 : true;
  const radius = player.lightOn && player.battery > 0 && flicker ? 150 : 45;

  ctx.fillStyle = "#050608";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const grad = ctx.createRadialGradient(player.x, player.y, 10, player.x, player.y, radius);
  grad.addColorStop(0, "rgba(255, 244, 214, 0.9)");
  grad.addColorStop(1, "rgba(5, 6, 8, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(player.x, player.y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f9fafb";
  ctx.beginPath();
  ctx.arc(player.x, player.y, 8, 0, Math.PI * 2);
  ctx.fill();

  batEl.textContent = Math.round(player.battery);
  requestAnimationFrame(loop);
}
loop();
