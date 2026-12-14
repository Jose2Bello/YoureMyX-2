/*
 * curve.js — corazón definido por la ecuación implícita
 *
 *     (x² + y² − 1)³ − x²y³ = 0
 *
 * La curva se obtiene con el algoritmo de marching squares sobre una malla
 * fina y luego se encadenan los segmentos para formar un único contorno
 * ordenado, listo para dibujarse o animarse.
 */
(function (root, factory) {
  "use strict";

  const api = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.HeartCurve = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DOMAIN = Object.freeze({
    xMin: -2,
    xMax: 2,
    yMin: -2,
    yMax: 2
  });

  /** Evalúa F(x, y) = (x² + y² − 1)³ − x²y³. */
  function heartEquation(x, y) {
    const base = x * x + y * y - 1;
    return base * base * base - x * x * y * y * y;
  }

  function pointKey(x, y) {
    return Math.round(x * 1e6) + "," + Math.round(y * 1e6);
  }

  /**
   * Calcula el contorno de la curva F(x, y) = 0.
   *
   * @param {{ cells?: number }} [options]
   * @returns {{
   *   points: Array<{x: number, y: number}>,
   *   closed: boolean,
   *   loops: Array<{ points: number, closed: boolean }>,
   *   domain: typeof DOMAIN,
   *   cells: number
   * }}
   */
  function buildHeartContour(options) {
    const cells = options && options.cells ? options.cells : 601;
    const cols = cells + 1;
    const stepX = (DOMAIN.xMax - DOMAIN.xMin) / cells;
    const stepY = (DOMAIN.yMax - DOMAIN.yMin) / cells;

    // 1. Muestrear la función en todos los vértices de la malla.
    const values = new Float64Array(cols * cols);
    for (let j = 0; j < cols; j++) {
      const y = DOMAIN.yMin + j * stepY;
      const row = j * cols;
      for (let i = 0; i < cols; i++) {
        const x = DOMAIN.xMin + i * stepX;
        values[row + i] = heartEquation(x, y);
      }
    }

    // 2. Marching squares: un segmento (o dos) por celda atravesada.
    const segments = [];
    const endpoints = new Map();

    function registerEndpoint(point) {
      let entry = endpoints.get(point.key);
      if (!entry) {
        entry = { x: point.x, y: point.y, neighbors: [] };
        endpoints.set(point.key, entry);
      }
      return entry;
    }

    function addSegment(p1, p2) {
      if (p1.key === p2.key) return;

      const id = segments.length;
      segments.push({ a: p1, b: p2 });
      registerEndpoint(p1);
      registerEndpoint(p2);
      endpoints.get(p1.key).neighbors.push({ key: p2.key, segment: id });
      endpoints.get(p2.key).neighbors.push({ key: p1.key, segment: id });
    }

    function interpolate(x1, y1, v1, x2, y2, v2) {
      let t = 0.5;
      if (v1 !== v2) {
        t = v1 / (v1 - v2);
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
      }
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      return { x: x, y: y, key: pointKey(x, y) };
    }

    for (let j = 0; j < cells; j++) {
      const y0 = DOMAIN.yMin + j * stepY;
      const y1 = y0 + stepY;

      for (let i = 0; i < cells; i++) {
        const x0 = DOMAIN.xMin + i * stepX;
        const x1 = x0 + stepX;

        // Vértices: abajo-izquierda, abajo-derecha, arriba-derecha, arriba-izquierda.
        const vBL = values[j * cols + i];
        const vBR = values[j * cols + i + 1];
        const vTR = values[(j + 1) * cols + i + 1];
        const vTL = values[(j + 1) * cols + i];

        let code = 0;
        if (vBL >= 0) code |= 1;
        if (vBR >= 0) code |= 2;
        if (vTR >= 0) code |= 4;
        if (vTL >= 0) code |= 8;

        if (code === 0 || code === 15) continue;

        // Puntos de cruce perezosos: solo se calculan los que hacen falta.
        const bottom = function () {
          return interpolate(x0, y0, vBL, x1, y0, vBR);
        };
        const right = function () {
          return interpolate(x1, y0, vBR, x1, y1, vTR);
        };
        const top = function () {
          return interpolate(x0, y1, vTL, x1, y1, vTR);
        };
        const left = function () {
          return interpolate(x0, y0, vBL, x0, y1, vTL);
        };

        switch (code) {
          case 1:
          case 14:
            addSegment(left(), bottom());
            break;
          case 2:
          case 13:
            addSegment(bottom(), right());
            break;
          case 3:
          case 12:
            addSegment(left(), right());
            break;
          case 4:
          case 11:
            addSegment(right(), top());
            break;
          case 6:
          case 9:
            addSegment(bottom(), top());
            break;
          case 7:
          case 8:
            addSegment(left(), top());
            break;
          case 5: {
            // Esquinas positivas BL y TR (o negativas BR y TL): caso ambiguo.
            const centerPositive = vBL + vBR + vTR + vTL >= 0;
            if (centerPositive) {
              addSegment(left(), top());
              addSegment(bottom(), right());
            } else {
              addSegment(left(), bottom());
              addSegment(right(), top());
            }
            break;
          }
          case 10: {
            // Esquinas positivas TL y BR (o negativas BL y TR): caso ambiguo.
            const centerPositive = vBL + vBR + vTR + vTL >= 0;
            if (centerPositive) {
              addSegment(left(), bottom());
              addSegment(right(), top());
            } else {
              addSegment(left(), top());
              addSegment(bottom(), right());
            }
            break;
          }
          default:
            break;
        }
      }
    }

    // 3. Encadenar segmentos en contornos ordenados.
    const visited = new Uint8Array(segments.length);
    const loops = [];

    function otherEnd(segment, key) {
      return segment.a.key === key ? segment.b : segment.a;
    }

    for (let s = 0; s < segments.length; s++) {
      if (visited[s]) continue;

      visited[s] = 1;
      const first = segments[s];
      const points = [
        { x: first.a.x, y: first.a.y },
        { x: first.b.x, y: first.b.y }
      ];
      const startKey = first.a.key;
      let currentKey = first.b.key;

      // Avanzar desde el extremo final.
      for (;;) {
        const entry = endpoints.get(currentKey);
        let next = null;
        for (let n = 0; n < entry.neighbors.length; n++) {
          if (!visited[entry.neighbors[n].segment]) {
            next = entry.neighbors[n];
            break;
          }
        }
        if (!next) break;
        visited[next.segment] = 1;
        const nextPoint = otherEnd(segments[next.segment], currentKey);
        points.push({ x: nextPoint.x, y: nextPoint.y });
        currentKey = next.key;
      }

      // Si el contorno quedó abierto, extenderlo por el otro extremo.
      let currentStartKey = startKey;
      for (;;) {
        const entry = endpoints.get(currentStartKey);
        let previous = null;
        for (let n = 0; n < entry.neighbors.length; n++) {
          if (!visited[entry.neighbors[n].segment]) {
            previous = entry.neighbors[n];
            break;
          }
        }
        if (!previous) break;
        visited[previous.segment] = 1;
        const previousPoint = otherEnd(segments[previous.segment], currentStartKey);
        points.unshift({ x: previousPoint.x, y: previousPoint.y });
        currentStartKey = previous.key;
      }

      const closed = currentStartKey === currentKey && points.length > 2;
      if (closed) points.pop(); // el último punto repite al primero

      loops.push({ points: points, closed: closed });
    }

    loops.sort(function (a, b) {
      return b.points.length - a.points.length;
    });

    const main = loops[0] || { points: [], closed: false };

    return {
      points: main.points,
      closed: main.closed,
      loops: loops.map(function (loop) {
        return { points: loop.points.length, closed: loop.closed };
      }),
      domain: DOMAIN,
      cells: cells
    };
  }

  /** Devuelve los límites { minX, maxX, minY, maxY } de una lista de puntos. */
  function contourBounds(points) {
    const bounds = {
      minX: Infinity,
      maxX: -Infinity,
      minY: Infinity,
      maxY: -Infinity
    };
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (p.x < bounds.minX) bounds.minX = p.x;
      if (p.x > bounds.maxX) bounds.maxX = p.x;
      if (p.y < bounds.minY) bounds.minY = p.y;
      if (p.y > bounds.maxY) bounds.maxY = p.y;
    }
    return bounds;
  }

  return {
    DOMAIN: DOMAIN,
    heartEquation: heartEquation,
    buildHeartContour: buildHeartContour,
    contourBounds: contourBounds
  };
});
