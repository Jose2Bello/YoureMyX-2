# YoureMyX-2

Una página romántica hecha a mano: un mensaje bonito y un corazón dibujado en
rojo sobre un plano cartesiano, calculado a partir de la ecuación

```text
(x² + y² − 1)³ − x²y³ = 0
```

No usa frameworks, ni fuentes externas, ni conexión a internet. Son solo HTML,
CSS y JavaScript; se puede abrir con doble clic en `index.html`.

## Qué incluye

- Plano cartesiano de −2 a 2 en ambos ejes, con cuadrícula, marcas y etiquetas.
- La curva se obtiene resolviendo la ecuación implícita con **marching squares**
  sobre una malla de 601 × 601; no es una silueta aproximada ni una imagen.
- Trazado animado en rojo, con una punta de tinta mientras se dibuja.
- Latido suave del corazón al terminar.
- Botón **Tócalo**: muestra un mensajito distinto cada vez que se pulsa.
- Botón para volver a dibujar el corazón.
- Diseño adaptable a escritorio, tableta y móvil.
- Respeto a `prefers-reduced-motion`: con movimiento reducido el corazón
  aparece completo y sin animaciones.
- Estética sobria: fondo vino mate, texto marfil, serif editorial y un rojo de
  tinta sin neones.

## Cómo verla

Opción 1: abre `index.html` directamente en el navegador.

Opción 2: levanta un servidor local (útil para probar en el móvil):

```bash
python -m http.server 8080
```

y entra a <http://localhost:8080>.

Para GitHub Pages: en el repositorio, abre **Settings → Pages**, elige la rama
`main` y la carpeta raíz (`/`). La página quedará en
<https://jose2bello.github.io/YoureMyX-2/>.

## Personalizarla

- **El mensaje y la firma:** están en `index.html`. Busca el `<h1>`, la sección
  `.love-note` y cambia el nombre de la firma (`— José`).
- **Los mensajitos del botón:** están en el arreglo `WHISPERS` al inicio de
  `script.js`.
- **Los colores:** los principales están en `:root` dentro de `styles.css`.
  El degradado rojo del corazón está en `drawHeartFrame`, en `script.js`.
- **El texto para lectores de pantalla:** es el `aria-label` de
  `#canvas-shell`, en `index.html`.

## Estructura

```text
YoureMyX-2/
├── index.html          Página y contenido del mensaje
├── styles.css          Diseño, animaciones y adaptación a pantallas
├── curve.js            Evaluación de la ecuación y contorno por marching squares
├── script.js           Dibujo en canvas, animación e interacción
├── favicon.svg         Icono de la pestaña
├── package.json        Script de pruebas (no hay dependencias)
├── tests/
│   └── curve.test.cjs  Pruebas del contorno con node:test
├── .nojekyll           Evita el procesamiento de Jekyll en GitHub Pages
└── .gitignore
```

## Pruebas

Requiere Node.js 20 o superior. No hay que instalar nada:

```bash
npm test
```

Las pruebas comprueban que:

- la ecuación devuelve los valores esperados en puntos conocidos;
- el contorno principal es un único contorno cerrado, simétrico y con varios
  cientos de puntos;
- los límites coinciden con el corazón de la ecuación (≈ ±1.14 en x, de ≈ −1 a
  ≈ 1.24 en y);
- todos los puntos del contorno cumplen la ecuación con un error menor que 0.01;
- ningún punto se sale del plano de −2 a 2.

## Nota matemática

La curva es el conjunto de puntos donde

```text
F(x, y) = (x² + y² − 1)³ − x²y³
```

vale cero. En cada celda de la malla se miran los signos de `F` en las cuatro
esquinas; cuando hay cambio de signo, marching squares interpola linealmente
el cruce por cero y genera un segmento. Después se encadenan los segmentos y se
toma el contorno cerrado más grande, que es el corazón. El error máximo medido
en los puntos del contorno es de aproximadamente `0.0002`.

El borde inferior es una cúspide en `(0, −1)` y la malla la aproxima a
centésimas; por eso el mínimo de `y` ronda `−0.989`, algo invisible a la escala
del dibujo.
