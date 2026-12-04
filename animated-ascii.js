const controlsPanel = document.getElementById("controlsPanel");
const menuToggle = document.getElementById("menuToggle");

function setMenuOpen(open) {
  controlsPanel.classList.toggle("open", open);
  menuToggle.setAttribute("aria-expanded", String(open));
}

menuToggle.addEventListener("click", (e) => {
  e.stopPropagation();
  setMenuOpen(!controlsPanel.classList.contains("open"));
});

// Close the 3-dots menu when tapping outside the panel
document.addEventListener("click", (e) => {
  if (!controlsPanel.contains(e.target)) {
    setMenuOpen(false);
  }
});

const canvas = document.getElementById("asciiCanvas");
const ctx = canvas.getContext("2d");
const dropPrompt = document.getElementById("dropPrompt");
const uploadInput = document.getElementById("upload");
const navRow = document.getElementById("navRow");
const photoCounter = document.getElementById("photoCounter");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");

const CHARS = " .,:;i1tfLCG08@#";
const GLITCH_CHARS = "@#$%&*+=?!<>/\\|01";

const CONFIG = {
  cellSize: 5,
  fontScale: 1.35,
  contrast: 1.35,
  brightness: 1.15,
  saturation: 1.2,
  underlayOpacity: 0.12,
  hoverMode: "jiggle",   // "jiggle" | "repel" | "glitch" | "wave"
  hoverRadius: 95,
  springStiffness: 0.14,
  springDamping: 0.78,
  introDuration: 2000,
  rippleSpeed: 300,
  rippleRadius: 200,
  shockwaveSpeed: 460,
  shockwaveBand: 65,
  blinkInterval: 4200,
  blinkDuration: 170,
  eyes: [
    { x: 0.43, y: 0.43, rx: 0.045, ry: 0.022 },
    { x: 0.56, y: 0.44, rx: 0.045, ry: 0.022 }
  ]
};

// Stores user-uploaded images: { url, img }
let uploadedPhotos = [];
let activeIndex = -1;
let currentImg = null;
let cells = [];
let startTime = 0;
let ripples = [];
let lastBlink = 0;
let portraitRect = { x: 0, y: 0, w: 0, h: 0 };

const mouse = {
  x: -9999,
  y: -9999,
  vx: 0,
  vy: 0,
  speed: 0,
  active: false
};

function updateNavUI() {
  if (uploadedPhotos.length <= 1) {
    navRow.style.display = "none";
  } else {
    navRow.style.display = "flex";
    photoCounter.textContent = `${activeIndex + 1} / ${uploadedPhotos.length}`;
  }
}

function showPhotoAt(index) {
  if (!uploadedPhotos.length) return;
  activeIndex = (index + uploadedPhotos.length) % uploadedPhotos.length;
  currentImg = uploadedPhotos[activeIndex].img;
  dropPrompt.classList.add("hidden");
  updateNavUI();
  initPortrait(currentImg, true);
}

function addUserImageFiles(fileList) {
  const imageFiles = Array.from(fileList || []).filter((f) =>
    f && f.type.startsWith("image/")
  );
  if (!imageFiles.length) return;

  const firstNewIndex = uploadedPhotos.length;
  let loadedCount = 0;

  imageFiles.forEach((file, offset) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const entry = { url, img };
    uploadedPhotos.push(entry);

    img.onload = () => {
      loadedCount++;
      updateNavUI();
      // Display the first newly added photo as soon as it's ready
      if (offset === 0) {
        activeIndex = firstNewIndex;
        currentImg = img;
        dropPrompt.classList.add("hidden");
        initPortrait(currentImg, true);
      }
    };
    img.src = url;
  });

  if (loadedCount === 0) {
    updateNavUI();
  }
}

// Multi-file picker
uploadInput.addEventListener("change", (e) => {
  if (e.target.files?.length) {
    addUserImageFiles(e.target.files);
  }
  uploadInput.value = "";
});

// Prev / Next buttons & arrow keys
prevBtn.addEventListener("click", () => showPhotoAt(activeIndex - 1));
nextBtn.addEventListener("click", () => showPhotoAt(activeIndex + 1));

window.addEventListener("keydown", (e) => {
  if (uploadedPhotos.length <= 1) return;
  if (e.key === "ArrowLeft") showPhotoAt(activeIndex - 1);
  if (e.key === "ArrowRight") showPhotoAt(activeIndex + 1);
});

// Multi-file drag-and-drop anywhere on the page
let dragCounter = 0;
window.addEventListener("dragenter", (e) => {
  e.preventDefault();
  dragCounter++;
  document.body.classList.add("drag-over");
});

window.addEventListener("dragover", (e) => {
  e.preventDefault();
});

window.addEventListener("dragleave", () => {
  dragCounter = Math.max(0, dragCounter - 1);
  if (dragCounter === 0) document.body.classList.remove("drag-over");
});

window.addEventListener("drop", (e) => {
  e.preventDefault();
  dragCounter = 0;
  document.body.classList.remove("drag-over");
  if (e.dataTransfer?.files?.length) {
    addUserImageFiles(e.dataTransfer.files);
  }
});

// Interaction style selector
document.getElementById("hoverMode").addEventListener("change", (e) => {
  CONFIG.hoverMode = e.target.value;
});

// Live UI sliders
const bindSlider = (id, labelId, configKey, suffix = "", rebuild = true) => {
  const el = document.getElementById(id);
  const label = document.getElementById(labelId);
  el.addEventListener("input", () => {
    const val = parseFloat(el.value);
    CONFIG[configKey] = val;
    label.textContent =
      suffix === "%" ? `${Math.round(val * 100)}%` : `${val}${suffix}`;
    if (rebuild && currentImg) initPortrait(currentImg, false);
  });
};

bindSlider("cellSize", "val-size", "cellSize", "px", true);
bindSlider("contrast", "val-contrast", "contrast", "", true);
bindSlider("brightness", "val-bright", "brightness", "", true);
bindSlider("underlay", "val-underlay", "underlayOpacity", "%", false);

window.addEventListener("resize", () => {
  if (currentImg) initPortrait(currentImg, false);
});

// Pointer tracking (mouse + touch)
function updatePointer(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const nx = clientX - rect.left;
  const ny = clientY - rect.top;

  if (mouse.active) {
    mouse.vx = clamp(nx - mouse.x, -40, 40);
    mouse.vy = clamp(ny - mouse.y, -40, 40);
    mouse.speed = Math.hypot(mouse.vx, mouse.vy);
  }
  mouse.x = nx;
  mouse.y = ny;
  mouse.active = true;
}

canvas.addEventListener("mousemove", (e) => updatePointer(e.clientX, e.clientY));
canvas.addEventListener("mouseleave", () => {
  mouse.active = false;
  mouse.vx = 0;
  mouse.vy = 0;
  mouse.speed = 0;
});

canvas.addEventListener("touchstart", (e) => {
  const t = e.touches[0];
  if (t) {
    updatePointer(t.clientX, t.clientY);
    if (CONFIG.hoverMode === "wave") spawnWave(t.clientX, t.clientY);
  }
}, { passive: true });

canvas.addEventListener("touchmove", (e) => {
  const t = e.touches[0];
  if (t) updatePointer(t.clientX, t.clientY);
}, { passive: true });

canvas.addEventListener("touchend", () => {
  mouse.active = false;
  mouse.vx = 0;
  mouse.vy = 0;
  mouse.speed = 0;
});

function spawnWave(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const isShockwave = CONFIG.hoverMode === "wave";
  const maxDist = Math.hypot(window.innerWidth, window.innerHeight);

  ripples.push({
    x: clientX - rect.left,
    y: clientY - rect.top,
    start: performance.now(),
    isShockwave,
    maxRadius: isShockwave ? maxDist : CONFIG.rippleRadius
  });
}

canvas.addEventListener("click", (e) => spawnWave(e.clientX, e.clientY));

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function initPortrait(img, playIntro = true) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const viewW = window.innerWidth;
  const viewH = window.innerHeight;

  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  canvas.style.width = `${viewW}px`;
  canvas.style.height = `${viewH}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const scale = Math.min(viewW / img.width, viewH / img.height);
  const drawW = Math.floor(img.width * scale);
  const drawH = Math.floor(img.height * scale);
  const offsetX = Math.floor((viewW - drawW) / 2);
  const offsetY = Math.floor((viewH - drawH) / 2);
  portraitRect = { x: offsetX, y: offsetY, w: drawW, h: drawH };

  const cellW = CONFIG.cellSize;
  const cellH = CONFIG.cellSize * 1.15;
  const cols = Math.max(1, Math.floor(drawW / cellW));
  const rows = Math.max(1, Math.floor(drawH / cellH));

  const offscreen = document.createElement("canvas");
  offscreen.width = cols;
  offscreen.height = rows;
  const offCtx = offscreen.getContext("2d", { willReadFrequently: true });
  offCtx.imageSmoothingEnabled = true;
  offCtx.imageSmoothingQuality = "high";
  offCtx.drawImage(img, 0, 0, cols, rows);

  const imageData = offCtx.getImageData(0, 0, cols, rows).data;
  cells = [];

  const centerX = viewW / 2;
  const centerY = viewH / 2;
  const maxDist = Math.hypot(drawW / 2, drawH / 2);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = (r * cols + c) * 4;
      let red = imageData[i];
      let green = imageData[i + 1];
      let blue = imageData[i + 2];

      red = clamp(((red / 255 - 0.5) * CONFIG.contrast + 0.5) * CONFIG.brightness * 255, 0, 255);
      green = clamp(((green / 255 - 0.5) * CONFIG.contrast + 0.5) * CONFIG.brightness * 255, 0, 255);
      blue = clamp(((blue / 255 - 0.5) * CONFIG.contrast + 0.5) * CONFIG.brightness * 255, 0, 255);

      const lum = 0.299 * red + 0.587 * green + 0.114 * blue;
      red = Math.round(clamp(lum + (red - lum) * CONFIG.saturation, 0, 255));
      green = Math.round(clamp(lum + (green - lum) * CONFIG.saturation, 0, 255));
      blue = Math.round(clamp(lum + (blue - lum) * CONFIG.saturation, 0, 255));

      const brightness = lum / 255;
      if (brightness < 0.04) continue;

      const charIndex = Math.min(
        CHARS.length - 1,
        Math.floor(Math.pow(brightness, 0.9) * (CHARS.length - 1))
      );

      const x = offsetX + c * cellW + cellW / 2;
      const y = offsetY + r * cellH + cellH / 2;
      const dist = Math.hypot(x - centerX, y - centerY);

      const nx = (c + 0.5) / cols;
      const ny = (r + 0.5) / rows;

      let inEye = false;
      for (const eye of CONFIG.eyes) {
        const dx = (nx - eye.x) / eye.rx;
        const dy = (ny - eye.y) / eye.ry;
        if (dx * dx + dy * dy <= 1) {
          inEye = true;
          break;
        }
      }

      cells.push({
        x,
        y,
        ox: 0,
        oy: 0,
        vx: 0,
        vy: 0,
        r: red,
        g: green,
        b: blue,
        color: `rgb(${red},${green},${blue})`,
        brightness,
        char: CHARS[charIndex],
        charIndex,
        delay: (dist / maxDist) * CONFIG.introDuration * 0.7 + Math.random() * 200,
        phase: Math.random() * Math.PI * 2,
        inEye
      });
    }
  }

  startTime = playIntro ? performance.now() : performance.now() - CONFIG.introDuration - 1000;
  lastBlink = performance.now() + 2500;
}

function animate(now) {
  requestAnimationFrame(animate);
  if (!cells.length) return;

  const viewW = window.innerWidth;
  const viewH = window.innerHeight;

  ctx.fillStyle = "#050507";
  ctx.fillRect(0, 0, viewW, viewH);

  const elapsed = now - startTime;
  const introDone = elapsed > CONFIG.introDuration + 500;

  mouse.vx *= 0.85;
  mouse.vy *= 0.85;
  mouse.speed *= 0.85;

  if (currentImg && CONFIG.underlayOpacity > 0) {
    const fade = Math.min(1, elapsed / CONFIG.introDuration);
    ctx.save();
    ctx.globalAlpha = CONFIG.underlayOpacity * fade;
    ctx.drawImage(currentImg, portraitRect.x, portraitRect.y, portraitRect.w, portraitRect.h);
    ctx.restore();
  }

  const fontSize = Math.round(CONFIG.cellSize * CONFIG.fontScale);
  ctx.font = `700 ${fontSize}px "Consolas", "Courier New", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  let blinkAmount = 0;
  if (now - lastBlink > CONFIG.blinkInterval) lastBlink = now;
  const blinkElapsed = now - lastBlink;
  if (blinkElapsed < CONFIG.blinkDuration) {
    blinkAmount = Math.sin((blinkElapsed / CONFIG.blinkDuration) * Math.PI);
  }

  ripples = ripples.filter((rp) => {
    const speed = rp.isShockwave ? CONFIG.shockwaveSpeed : CONFIG.rippleSpeed;
    return ((now - rp.start) / 1000) * speed < rp.maxRadius + 100;
  });
  const hasRipples = ripples.length > 0;

  const radius = CONFIG.hoverRadius;
  const radiusSq = radius * radius;
  const stiffness = CONFIG.springStiffness;
  const damping = CONFIG.springDamping;
  const mode = CONFIG.hoverMode;

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];

    let progress = 1;
    if (!introDone) {
      progress = Math.min(1, Math.max(0, (elapsed - cell.delay) / 380));
      if (progress <= 0) continue;
    }

    let char = cell.char;
    let color = cell.color;
    let customRGB = false;
    let r = cell.r, g = cell.g, b = cell.b;
    let hoverIntensity = 0;

    if (mouse.active && mode !== "wave") {
      const dx = cell.x - mouse.x;
      const dy = cell.y - mouse.y;

      if (Math.abs(dx) < radius && Math.abs(dy) < radius) {
        const distSq = dx * dx + dy * dy;
        if (distSq < radiusSq) {
          const dist = Math.sqrt(distSq) || 1;
          const falloff = 1 - dist / radius;
          hoverIntensity = falloff;

          if (mode === "jiggle") {
            const wobble = Math.sin(now * 0.025 + cell.phase) * 2.2 * falloff;
            cell.vx += (mouse.vx * 0.22 + (dx / dist) * 1.4 + wobble) * falloff;
            cell.vy += (mouse.vy * 0.22 + (dy / dist) * 1.4 + Math.cos(now * 0.025 + cell.phase) * 2.2 * falloff) * falloff;
          } else if (mode === "repel") {
            const push = falloff * falloff * 14;
            cell.vx += (dx / dist) * push * 0.45;
            cell.vy += (dy / dist) * push * 0.45;
          } else if (mode === "glitch") {
            cell.vx += (Math.random() - 0.5) * 6 * falloff;
            cell.vy += (Math.random() - 0.5) * 6 * falloff;
            if (Math.random() < falloff * 0.75) {
              char = GLITCH_CHARS[(Math.random() * GLITCH_CHARS.length) | 0];
            }
          }
        }
      }
    }

    let waveGlow = 0;
    if (hasRipples) {
      for (const rp of ripples) {
        const dx = cell.x - rp.x;
        const dy = cell.y - rp.y;
        const dist = Math.hypot(dx, dy) || 1;
        const speed = rp.isShockwave ? CONFIG.shockwaveSpeed : CONFIG.rippleSpeed;
        const rpRadius = ((now - rp.start) / 1000) * speed;
        const diff = dist - rpRadius;

        if (rp.isShockwave) {
          const band = CONFIG.shockwaveBand;
          if (Math.abs(diff) < band) {
            const env = 1 - Math.abs(diff) / band;
            const wavePhase = Math.sin((diff / band) * Math.PI * 2.5);
            const fadeOut = Math.max(0, 1 - rpRadius / rp.maxRadius);
            const force = wavePhase * env * fadeOut * 4.5;

            cell.vx += (dx / dist) * force;
            cell.vy += (dy / dist) * force;
            waveGlow = Math.max(waveGlow, env * fadeOut);
          }
        } else {
          if (Math.abs(diff) < 24) {
            const force = (1 - Math.abs(diff) / 24) * 2.2;
            cell.vx += (dx / dist) * force;
            cell.vy += (dy / dist) * force;
            waveGlow = Math.max(waveGlow, (1 - Math.abs(diff) / 24) * 0.7);
          }
        }
      }
    }

    if (
      Math.abs(cell.ox) > 0.05 ||
      Math.abs(cell.oy) > 0.05 ||
      Math.abs(cell.vx) > 0.05 ||
      Math.abs(cell.vy) > 0.05
    ) {
      cell.vx = (cell.vx - cell.ox * stiffness) * damping;
      cell.vy = (cell.vy - cell.oy * stiffness) * damping;
      cell.ox += cell.vx;
      cell.oy += cell.vy;
    } else {
      cell.ox = 0;
      cell.oy = 0;
      cell.vx = 0;
      cell.vy = 0;
    }

    let drawX = cell.x + cell.ox;
    let drawY = cell.y + cell.oy;

    const energy = Math.min(1, hoverIntensity + waveGlow * 1.1 + Math.hypot(cell.ox, cell.oy) * 0.035);
    if (energy > 0.08) {
      const boost = Math.round(energy * 65);
      r = Math.min(255, r + boost);
      g = Math.min(255, g + boost);
      b = Math.min(255, b + boost);
      customRGB = true;
    }

    if (progress < 1) {
      const scatter = (1 - progress) * 14;
      drawX += Math.cos(cell.phase) * scatter;
      drawY += Math.sin(cell.phase) * scatter;
    }

    if (cell.brightness > 0.1 && cell.brightness < 0.42) {
      const wave = Math.sin(now * 0.0022 + cell.y * 0.04 + cell.phase);
      if (wave > 0.9) {
        char = CHARS[Math.min(CHARS.length - 1, cell.charIndex + 1)];
      }
    }

    if (cell.inEye && blinkAmount > 0.25) {
      char = "-";
      const dim = 1 - blinkAmount * 0.6;
      r = Math.floor(r * dim);
      g = Math.floor(g * dim);
      b = Math.floor(b * dim);
      customRGB = true;
    }

    if (progress < 1) {
      ctx.fillStyle = `rgba(${r},${g},${b},${progress})`;
    } else if (customRGB) {
      ctx.fillStyle = `rgb(${r},${g},${b})`;
    } else {
      ctx.fillStyle = color;
    }

    ctx.fillText(char, drawX, drawY);
  }
}

requestAnimationFrame(animate);