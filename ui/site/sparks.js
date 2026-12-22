// Sparks fly from the stage that is being worked on.
const canvas = document.querySelector("#sparks");
const context = canvas.getContext("2d");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let sparks = [];
let source = null;
let frame = 0;
let last = 0;

function resize() {
  const scale = Math.min(devicePixelRatio, 2);
  canvas.width = innerWidth * scale;
  canvas.height = innerHeight * scale;
  context.setTransform(scale, 0, 0, scale, 0, 0);
}
addEventListener("resize", resize);
resize();

function throwSparks(count, power) {
  if (!source || calm.matches) return;
  const box = source.getBoundingClientRect();
  for (let index = 0; index < count; index++) {
    const angle = -Math.PI * (0.1 + Math.random() * 0.8);
    const speed = power * (0.35 + Math.random());
    sparks.push({
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
      life: 0.5 + Math.random() * 0.9,
    });
  }
}

function draw(now) {
  const step = Math.min(0.05, (now - last) / 1000);
  last = now;
  // A hammer blow about once per second, and a few embers in between
  if (source && Math.random() < step * 1.1) throwSparks(16, 260);
  if (source && Math.random() < step * 7) throwSparks(1, 130);
  context.clearRect(0, 0, innerWidth, innerHeight);
  context.lineCap = "round";
  sparks = sparks.filter((spark) => (spark.age += step) < spark.life);
  for (const spark of sparks) {
    spark.vy += 420 * step;
    spark.x += spark.vx * step;
    spark.y += spark.vy * step;
    const heat = 1 - spark.age / spark.life;
    context.strokeStyle = `hsl(${18 + heat * 28} 100% ${45 + heat * 35}% / ${heat})`;
    context.lineWidth = 1 + heat * 1.6;
    context.beginPath();
    context.moveTo(spark.x, spark.y);
    context.lineTo(spark.x - spark.vx * 0.035, spark.y - spark.vy * 0.035);
    context.stroke();
  }
  frame = source || sparks.length ? requestAnimationFrame(draw) : 0;
}

/** Pass the element that sparks fly from, or null to let the fire go out. */
export function sparkFrom(element) {
  source = calm.matches ? null : element;
  if (source && !frame) {
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }
}
