"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  heartEquation,
  buildHeartContour,
  contourBounds,
  DOMAIN
} = require("../curve.js");

test("heartEquation evalúa la fórmula implícita", () => {
  // Puntos conocidos de la curva: (0, ±1) y (±1, 0).
  assert.ok(Math.abs(heartEquation(0, 1)) < 1e-12);
  assert.ok(Math.abs(heartEquation(0, -1)) < 1e-12);
  assert.ok(Math.abs(heartEquation(1, 0)) < 1e-12);
  assert.ok(Math.abs(heartEquation(-1, 0)) < 1e-12);

  // El origen queda dentro del corazón: F(0, 0) = -1.
  assert.equal(heartEquation(0, 0), -1);

  // Fuera del corazón la función es positiva.
  assert.ok(heartEquation(2, 0) > 0);
  assert.ok(heartEquation(0, -1.5) > 0);
});

test("el contorno principal es un único corazón cerrado y bien acotado", () => {
  const contour = buildHeartContour({ cells: 601 });

  assert.ok(contour.points.length > 800, "debe tener suficientes puntos para verse suave");
  assert.equal(contour.closed, true);
  assert.equal(contour.loops.length, 1, "no deben aparecer contornos sueltos");

  const bounds = contourBounds(contour.points);
  assert.ok(bounds.minX > -1.2 && bounds.maxX < 1.2);
  assert.ok(Math.abs(bounds.minX + bounds.maxX) < 0.02, "debe ser simétrico en x");
  // La cúspide inferior está en (0, -1); la malla la aproxima a centésimas.
  assert.ok(bounds.minY > -1.005 && bounds.minY < -0.98, "la punta inferior llega a y ≈ -1");
  assert.ok(bounds.maxY > 1.15 && bounds.maxY < 1.3, "los pétalos suben un poco más de y = 1");
  assert.ok(bounds.minX < -1.1 && bounds.maxX > 1.1);
});

test("los puntos del contorno cumplen la ecuación con error pequeño", () => {
  const contour = buildHeartContour({ cells: 601 });
  let maxError = 0;

  for (const point of contour.points) {
    maxError = Math.max(maxError, Math.abs(heartEquation(point.x, point.y)));
  }

  // La interpolación lineal sobre celdas pequeñas deja un residuo mínimo.
  assert.ok(maxError < 0.01, `error máximo inesperado: ${maxError}`);
});

test("todos los puntos quedan dentro del dominio del plano", () => {
  const contour = buildHeartContour({ cells: 301 });
  for (const point of contour.points) {
    assert.ok(point.x >= DOMAIN.xMin && point.x <= DOMAIN.xMax);
    assert.ok(point.y >= DOMAIN.yMin && point.y <= DOMAIN.yMax);
  }
});
