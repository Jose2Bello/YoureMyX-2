/*
 * script.js — dibuja el plano cartesiano y anima la curva del corazón.
 *
 * La curva NO está escrita a mano: se calcula resuelviendo
 *     (x² + y² − 1)³ − x²y³ = 0
 * con marching squares (ver curve.js).
 */
(function () {
  "use strict";

  const HeartCurve = window.HeartCurve;
  const gridCanvas = document.getElementById("plot-grid");
  const heartCanvas = document.getElementById("plot-heart");
  const shell = document.getElementById("canvas-shell");

  if (!HeartCurve || !gridCanvas || !heartCanvas || !shell) return;

  const wrap = shell.parentElement;
  const replayButton = document.getElementById("replay");
  const loveButton = document.getElementById("love-btn");
  const whisper = document.getElementById("whisper");

  const FONT_SANS = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';
  const FONT_DISPLAY = '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';
  const TAU = Math.PI * 2;

  const WHISPERS = [
    "Eres mi punto favorito en el plano.",
    "Contigo, hasta el infinito se queda corto.",
    "Mi lugar favorito siempre va a ser a tu lado.",
    "Tú y yo: la ecuación perfecta."
  ];

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const DRAW_DURATION = 3100;
  const DRAW_DELAY = 420;

  const state = {
    contourPoints: [],
    pixelPoints: [],
    geometry: null,
    width: 0,
    height: 0,
    dpr: 1,
    heartCenter: { x: 0, y: 0 },
    rafId: 0,
    animationToken: 0,
    started: false,
    completed: false,
    whisperTimer: 0,
    whisperIndex: 0,
    resizeRaf: 0,
    resizeObserver: null
  };

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function prefersReducedMotion() {
    return reducedMotionQuery.matches;
  }

  function computeGeometry(size) {
    const margin = Math.max(23, size * 0.056);
    const unit = (size - margin * 2) / 4;
    const cx = size / 2;
    const cy = size / 2;

    return {
      size: size,
      margin: margin,
      unit: unit,
      cx: cx,
      cy: cy,
      toPixel: function (x, y) {
        return { x: cx + x * unit, y: cy - y * unit };
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Plano cartesiano: cuadrícula, ejes, marcas y etiquetas              */
  /* ------------------------------------------------------------------ */

  function drawGrid(ctx) {
    const g = state.geometry;
    const size = g.size;
    const left = g.margin;
    const right = size - g.margin;
    const top = g.margin;
    const bottom = size - g.margin;
    const inner = right - left;

    ctx.clearRect(0, 0, size, size);

    // Cuadrícula: una línea cada 0.5 unidades.
    for (let step = 0; step <= 8; step++) {
      if (step === 4) continue; // los ejes se dibujan aparte
      const offset = left + (step / 8) * inner;
      const major = step % 2 === 0;

      ctx.strokeStyle = major
        ? "rgba(236, 222, 214, 0.085)"
        : "rgba(236, 222, 214, 0.036)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(offset, top);
      ctx.lineTo(offset, bottom);
      ctx.moveTo(left, offset);
      ctx.lineTo(right, offset);
      ctx.stroke();
    }

    // Ejes x e y, con un pequeño margen para las flechas.
    const arrowExtend = Math.max(3, size * 0.012);
    const axisEndX = right + arrowExtend;
    const axisEndY = top - arrowExtend;

    ctx.strokeStyle = "rgba(232, 218, 210, 0.42)";
    ctx.lineWidth = 1.1;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(left, g.cy);
    ctx.lineTo(axisEndX - 3, g.cy);
    ctx.moveTo(g.cx, bottom);
    ctx.lineTo(g.cx, axisEndY + 3);
    ctx.stroke();

    const arrow = Math.max(6, size * 0.0155);
    const arrowHalf = arrow * 0.46;
    ctx.fillStyle = "rgba(232, 218, 210, 0.52)";
    ctx.beginPath();
    ctx.moveTo(axisEndX, g.cy);
    ctx.lineTo(axisEndX - arrow, g.cy - arrowHalf);
    ctx.lineTo(axisEndX - arrow, g.cy + arrowHalf);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(g.cx, axisEndY);
    ctx.lineTo(g.cx - arrowHalf, axisEndY + arrow);
    ctx.lineTo(g.cx + arrowHalf, axisEndY + arrow);
    ctx.closePath();
    ctx.fill();

    // Marcas pequeñas cada 0.5 unidades.
    const tiny = Math.max(2, size * 0.005);
    ctx.strokeStyle = "rgba(232, 218, 210, 0.3)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const value = -1.5 + k;
      const x = g.cx + value * g.unit;
      const y = g.cy - value * g.unit;
      ctx.moveTo(x, g.cy - tiny);
      ctx.lineTo(x, g.cy + tiny);
      ctx.moveTo(g.cx - tiny, y);
      ctx.lineTo(g.cx + tiny, y);
    }
    ctx.stroke();

    // Marcas y etiquetas de los enteros.
    const tickHalf = Math.max(3, size * 0.007);
    ctx.strokeStyle = "rgba(232, 218, 210, 0.44)";
    ctx.beginPath();
    for (let value = -2; value <= 2; value++) {
      if (value === 0) continue;
      const x = g.cx + value * g.unit;
      const y = g.cy - value * g.unit;
      ctx.moveTo(x, g.cy - tickHalf);
      ctx.lineTo(x, g.cy + tickHalf);
      ctx.moveTo(g.cx - tickHalf, y);
      ctx.lineTo(g.cx + tickHalf, y);
    }
    ctx.stroke();

    const fontSize = clamp(size * 0.0245, 11, 13.5);
    const xLabelOffset = Math.max(14, size * 0.03);
    const yLabelOffset = Math.max(9, size * 0.018);

    ctx.font = "500 " + fontSize.toFixed(1) + "px " + FONT_SANS;
    ctx.fillStyle = "rgba(232, 218, 210, 0.56)";
    ctx.textBaseline = "middle";

    for (let value = -2; value <= 2; value++) {
      if (value === 0) continue;
      const label = value < 0 ? "\u2212" + Math.abs(value) : String(value);
      const x = g.cx + value * g.unit;
      const y = g.cy - value * g.unit;

      ctx.textAlign = "center";
      ctx.fillText(label, x, g.cy + xLabelOffset);

      ctx.textAlign = "right";
      ctx.fillText(label, g.cx - yLabelOffset, y);
    }

    ctx.textAlign = "right";
    ctx.fillText("0", g.cx - yLabelOffset, g.cy + xLabelOffset);

    // Nombres de los ejes.
    ctx.font = "italic " + (fontSize * 1.36).toFixed(1) + "px " + FONT_DISPLAY;
    ctx.fillStyle = "rgba(242, 233, 226, 0.8)";
    ctx.textBaseline = "bottom";
    ctx.textAlign = "right";
    ctx.fillText("x", axisEndX + 1, g.cy - 7);
    ctx.textAlign = "left";
    ctx.fillText("y", g.cx + 9, axisEndY + 1);
  }

  /* ------------------------------------------------------------------ */
  /* Corazón: trazo suave, capas de brillo y punta luminosa              */
  /* ------------------------------------------------------------------ */

  function buildSmoothPath(points, count) {
    const path = new Path2D();
    if (!points.length || count <= 0) return path;

    const n = Math.min(points.length, Math.floor(count));
    path.moveTo(points[0].x, points[0].y);

    if (n === 1) {
      path.lineTo(points[0].x + 0.01, points[0].y);
      return path;
    }

    if (n === 2) {
      path.lineTo(points[1].x, points[1].y);
      return path;
    }

    // Curvas cuadráticas por los puntos medios: suaviza el contorno sin
    // alejarlo de la solución de la ecuación.
    for (let i = 1; i < n - 1; i++) {
      const current = points[i];
      const next = points[i + 1];
      path.quadraticCurveTo(
        current.x,
        current.y,
        (current.x + next.x) / 2,
        (current.y + next.y) / 2
      );
    }
    path.lineTo(points[n - 1].x, points[n - 1].y);
    return path;
  }

  function drawHeartFrame(progress, showTip) {
    const ctx = heartCanvas.getContext("2d");
    const width = state.width;

    if (!ctx || !width) return;

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.clearRect(0, 0, width, state.height);

    const points = state.pixelPoints;
    if (!points.length || !state.geometry || progress <= 0) return;

    const total = points.length;
    const count =
      progress >= 1
        ? total
        : Math.min(total, Math.max(2, Math.floor(progress * total)));
    const path = buildSmoothPath(points, count);
    const g = state.geometry;
    const mainWidth = clamp(g.unit * 0.026, 2.2, 3.2);

    // Rojo de tinta: profundo arriba, más oscuro en la punta.
    const red = ctx.createLinearGradient(
      g.cx,
      g.cy - 1.25 * g.unit,
      g.cx,
      g.cy + 1.1 * g.unit
    );
    red.addColorStop(0, "#c53242");
    red.addColorStop(0.5, "#b02032");
    red.addColorStop(1, "#8e1828");

    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // Trazo limpio, con una sombra mínima para darle peso sobre el plano.
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 1.5;
    ctx.strokeStyle = red;
    ctx.lineWidth = mainWidth;
    ctx.stroke(path);
    ctx.restore();

    // Punta de tinta mientras se está dibujando.
    if (showTip) {
      const tip = points[count - 1];
      ctx.fillStyle = "#f2e9e2";
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, clamp(width * 0.0052, 1.8, 3), 0, TAU);
      ctx.fill();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Tamaño y coordenadas                                                */
  /* ------------------------------------------------------------------ */

  function resize() {
    const rect = shell.getBoundingClientRect();
    const width = Math.round(rect.width);
    if (width < 120) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (width === state.width && dpr === state.dpr && state.geometry) return;

    state.width = width;
    state.height = width;
    state.dpr = dpr;
    state.geometry = computeGeometry(width);

    [gridCanvas, heartCanvas].forEach(function (canvas) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(width * dpr);
    });

    const gridCtx = gridCanvas.getContext("2d");
    gridCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGrid(gridCtx);

    state.pixelPoints = state.contourPoints.map(function (point) {
      return state.geometry.toPixel(point.x, point.y);
    });

    // Centro del corazón: se usa como origen del latido.
    const bounds = HeartCurve.contourBounds(state.pixelPoints);
    state.heartCenter.x = (bounds.minX + bounds.maxX) / 2;
    state.heartCenter.y = (bounds.minY + bounds.maxY) / 2;
    shell.style.setProperty("--heart-x", ((state.heartCenter.x / width) * 100).toFixed(2) + "%");
    shell.style.setProperty("--heart-y", ((state.heartCenter.y / state.height) * 100).toFixed(2) + "%");

    const heartCtx = heartCanvas.getContext("2d");
    heartCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (state.completed) {
      drawHeartFrame(1, false);
    } else if (!state.started) {
      heartCtx.clearRect(0, 0, width, state.height);
    }
    // Si la animación está en curso, el siguiente frame ya usará los puntos nuevos.
  }

  function requestResize() {
    if (state.resizeRaf) return;
    state.resizeRaf = window.requestAnimationFrame(function () {
      state.resizeRaf = 0;
      resize();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Animación del trazo                                                 */
  /* ------------------------------------------------------------------ */

  function finishDrawing(token) {
    if (token !== state.animationToken) return;

    state.rafId = 0;
    state.completed = true;
    drawHeartFrame(1, false);
    shell.classList.add("is-complete");
  }

  function startDrawing() {
    state.animationToken += 1;
    const token = state.animationToken;

    if (state.rafId) {
      window.cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }

    state.started = true;
    state.completed = false;
    shell.classList.remove("is-complete");

    if (prefersReducedMotion()) {
      finishDrawing(token);
      return;
    }

    const ctx = heartCanvas.getContext("2d");
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.clearRect(0, 0, state.width, state.height);

    if (!state.pixelPoints.length) return;

    const startAt = performance.now() + DRAW_DELAY;

    function tick(now) {
      if (token !== state.animationToken) return;

      const elapsed = now - startAt;
      if (elapsed < 0) {
        state.rafId = window.requestAnimationFrame(tick);
        return;
      }

      const t = Math.min(1, elapsed / DRAW_DURATION);
      // Suavizado cúbico de entrada y salida.
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      drawHeartFrame(eased, t < 1);

      if (t < 1) {
        state.rafId = window.requestAnimationFrame(tick);
      } else {
        finishDrawing(token);
      }
    }

    state.rafId = window.requestAnimationFrame(tick);
  }

  function startWhenVisible() {
    if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
      startDrawing();
      return;
    }

    let triggered = false;
    const observer = new IntersectionObserver(
      function (entries) {
        for (let i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            if (triggered) return;
            triggered = true;
            observer.disconnect();
            startDrawing();
          }
        }
      },
      { threshold: 0.28 }
    );

    observer.observe(wrap);
  }

  /* ------------------------------------------------------------------ */
  /* Mensajitos                                                          */
  /* ------------------------------------------------------------------ */

  function onLoveClick() {
    if (!whisper) return;

    whisper.textContent = WHISPERS[state.whisperIndex % WHISPERS.length];
    state.whisperIndex += 1;
    whisper.classList.add("is-visible");

    window.clearTimeout(state.whisperTimer);
    state.whisperTimer = window.setTimeout(function () {
      whisper.classList.remove("is-visible");
    }, 3900);
  }

  function onReplayClick() {
    if (whisper) {
      whisper.classList.remove("is-visible");
      window.clearTimeout(state.whisperTimer);
    }
    startDrawing();
  }

  function onMotionPreferenceChange() {
    if (!prefersReducedMotion()) return;

    state.animationToken += 1;
    if (state.rafId) {
      window.cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }

    if (state.started) {
      finishDrawing(state.animationToken);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Inicio                                                              */
  /* ------------------------------------------------------------------ */

  function init() {
    state.contourPoints = HeartCurve.buildHeartContour({ cells: 601 }).points;

    resize();

    if ("ResizeObserver" in window) {
      state.resizeObserver = new ResizeObserver(requestResize);
      state.resizeObserver.observe(shell);
    }
    window.addEventListener("resize", requestResize, { passive: true });

    if (replayButton) replayButton.addEventListener("click", onReplayClick);
    if (loveButton) loveButton.addEventListener("click", onLoveClick);

    if (typeof reducedMotionQuery.addEventListener === "function") {
      reducedMotionQuery.addEventListener("change", onMotionPreferenceChange);
    } else if (typeof reducedMotionQuery.addListener === "function") {
      reducedMotionQuery.addListener(onMotionPreferenceChange);
    }

    startWhenVisible();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
