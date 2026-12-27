# NÁUFRAGO

> **Estado:** **Beta (`v1.4.0-beta`) — Jugable de principio a fin.**  
> **Demo en línea (GitHub Pages):** [kennywaddell.github.io/naufrago](https://kennywaddell.github.io/naufrago/)  
> La historia principal está completa, pero el juego sigue abierto a ajustes y feedback antes de `v1.0` definitiva.

**Náufrago** es un juego web de **supervivencia tropical realista y *bushcraft* en primera persona**, hecho en **JavaScript nativo + WebGL 1.0 puro** (sin bundlers, sin frameworks ni CDNs externos), pensado para funcionar fluido en navegador de escritorio y en móvil horizontal (*landscape*) como **PWA offline-first**.

---

## Qué incluye esta versión (`v1.4.0-beta`)

- **Gran isla tropical (`680 × 320 m` de tierra + océano profundo):**
  - Playa inicial, arroyo interior, cordillera norte con mirador, selva densa (`1.800` elementos en un solo *draw call*), restos costeros arrastrados y dos claros de campamentos antiguos.
  - **Campamento de sobrevivientes (Oeste):** 3 refugios *A-frame* en pie, mesa con suministros, estante de secado, caja naranja de salvamento, poste señalizador, fogata viva con columna de humo guía, **radio VHF interactiva con estática** y 6 siluetas vigilando desde el borde del monte.
  - **Asentamiento de náufragos antiguos (Este, alejado a `286 m`):** 4 chozas con chapas oxidadas, 14 estacas perimetrales, 3 tótems de aviso, colgador ritual, gran hoguera + segundo brasero, humo oscuro, **6 siluetas oscuras** que se esconden al acercarse y **zumbido grave progresivo** por proximidad.
  - **Arrecife sumergible** con restos del *M/V Christine* en el horizonte.
- **Arco principal de rescate con final jugable (`3/3` piezas):**
  1. **Transmisor oxidado** en el asentamiento del Este (nervios y sigilo).
  2. **Batería marina sellada** sumergida en el arrecife (buceo y `O₂`).
  3. **Antena de emergencia de cobre** en la cima norte (frío, viento y preparación).
  - Al reunir las 3 piezas y volver a la **radio VHF del campamento oeste**, se activa la señal de rescate con pantalla de cierre y opción de **seguir sobreviviendo** o **volver a empezar**.
- **Fauna terrestre y marina reactiva:**
  - **4 especies de peces** (*Sardina*, *Pargo*, *Pez loro*, *Atún*) con **caña de pescar** crafteable y restricción realista de herramienta por especie.
  - **Cangrejos** defensivos, **22 jabalíes** (embisten si te acercas), **18 tortugas** costeras, **20 serpientes nocturnas** (huyen de la antorcha), **18 iguanas tropicales**, **14 monos capuchinos** (actúan como alarma en estéreo ante peligros y a veces tiran coco/hoja) y **24 aves** en 4 bandadas.
- **Supervivencia manual y *bushcraft*:**
  - **7 climas tropicales:** *Soleado*, *Calor extremo*, *Nublado*, *Niebla densa*, *Viento fuerte*, *Lluvia* y *Tormenta* (con restos nuevos en la playa al despejar tormentas).
  - **Ciclo día/noche y marea sutil (`±0.32 m`):** ritmo de reloj configurable (**Clásico ~18 min** / **Extremo ~28 min**) y acción **`Esperar 2 h`** junto a fogata o refugio.
  - **Vitales y afecciones:** Salud, Energía, Hambre, Sed, `O₂`, Calor, Humedad y **Compostura / Moral** (baja en oscuridad, lluvia sin techo, enfermedad o tensión del Este; sube con refugio seco, fuego y comida caliente).
  - **Conservación y ahumador:** la carne/pescado/cangrejo crudos se echan a perder cada día; el **Ahumador** (`2 Madera + 1 Cuerda`) junto a la fogata los conserva como *Pez/Carne ahumada*.
  - **Flora educativa y huerto básico:** **bayas silvestres** (comestibles en claros) vs. **bayas oscuras** (tóxicas en selva profunda, documentadas en *Manual de campo*), y un **huerto** de 3 etapas cerca del arroyo (plantar, regar o lluvia, cosechar bayas y aloe).
  - **Equipo de expedición:** **Sombrero de palma** (reduce a la mitad el golpe de `Calor extremo`), **Cantimplora** (4 tomas de agua segura) y **balizas de ruta (`N`)** con pilas de piedra visibles en el mundo y en el mapa (máx. 12).
  - **Agua segura:** recoger *Agua cruda* en el arroyo, construir el **Filtro de agua** (4 etapas visuales) y hervirla en la fogata.
  - **Construcción progresiva y colocación libre (`B`):** **Fogata**, **Refugio *lean-to***, **Toldo solar** (4 etapas), **Cabaña grande** (8 etapas con puerta y cama) —las 4 colocables libremente por toda la isla antes de terminarlas—, más **Filtro de agua** (4 etapas), **Ahumador**, **Paravientos** (`3 Madera + 1 Cuerda`, protege la fogata del viento y la lluvia) y **Huerto básico** (3 etapas).
  - **Tensión nocturna sutil:** acechador solitario en la niebla (se desvanece al acercarte y desaparece al apartar la mirada), pisadas y ramas secas en estéreo (baja frecuencia), percusión grave posicional hacia el Este y antorcha lejana entre los árboles.
- **Interfaz, PWA y seguridad:**
  - **Diario personal** en 3 pestañas (*Crónica*, *Pistas* y *Manual de campo* con **Regla de tres**, **Hipotermia vs. golpe de calor**, **Flora tóxica**, **Agua segura**, **Fuego**, **Heridas**, **Pesca** y **Señales**).
  - **Inventario** con iconos SVG, **Guía de recetas**, **Mapa** con niebla de exploración comprimida en base64 y **5 perfiles gráficos** (`Ultra bajo` a `Ultra alto`).
  - **Service Worker *cache-first*** versionado (`v1.4.0-beta`) para juego 100 % offline y **auto-pausa** al cambiar de pestaña (`visibilitychange`).
  - **Exportar / Importar partida `.json`** con validación estricta de esquema, rangos, tamaño (`≤ 16 KB`) y bloqueo recursivo de claves peligrosas (`__proto__`, `constructor`, `prototype`).
  - **CSP estricta** (`default-src 'none'`, `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`), plantilla `_headers` para Netlify (`frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`), cero `innerHTML`/`eval()`/`document.write()` y cero rastreadores.
- **Prólogo *M/V Christine* (opcional):** accesible al iniciar partida nueva; al pulsar *Ir directo a la isla* o *Saltar prólogo* se reproduce una **micro-intro atmosférica** con señal *Mayday* y estática VHF (omitible con clic, `Espacio` o `Enter`).
- **Narrativa VHF y cierre visual:** subtítulo dedicado para transmisiones de radio (`CANAL 16 · VHF`) y **bengala ascendente** con audio al completar el rescate (`3/3`).
- **Arquitectura modular (`~115 KB` gzipped total):** vistas de recetas, mapa e inventario extraídas a `js/ui.js` y prólogo del *M/V Christine* extraído a `js/ship.js`.

---

## Controles principales

| Tecla / Acción | Función |
|---|---|
| `W A S D` / Flechas | Moverse |
| `Shift` | Correr |
| `C` | Agacharse / Bucear |
| `Espacio` | Subir al nadar |
| `Z` o Clic derecho | Zoom |
| `1` – `6` | Seleccionar ranura rápida |
| `E` | Interactuar con el mundo / Mantener en fogata o palmeras |
| `F` | Usar o consumir objeto seleccionado de la barra |
| Clic izquierdo | Usar herramienta equipada (p. ej. lanza) |
| `T` | Encender / apagar antorcha |
| `H` | Ocultar / mostrar mano |
| `X` | Soltar herramienta equipada |
| `B` | Mover / colocar estructura sin terminar aquí (`lean-to`, fogata, toldo, cabaña) |
| `Q` | Esperar 2 h (cerca de fogata, refugio, toldo o cabaña) |
| `N` | Colocar baliza de ruta (2 Piedra, máx. 12) |
| `G` o `R` | Guía de recetas |
| `I` | Inventario |
| `K` | Mapa de la isla (una vez trazado) |
| `J` o `Tab` | Diario personal |
| `M` | Silenciar / activar sonido |
| `P` o `Esc` | Pausa y opciones (ritmo de día, calidad, `.json`) |

*(En dispositivos táctiles se activan joystick virtual, área de cámara y botón de acción).*

---

## Cómo probarlo en local

Sirve la carpeta con cualquier servidor HTTP estático (requerido por ES modules y el Service Worker):

```bash
python3 -m http.server 8080
```

Abre `http://localhost:8080/` en tu navegador.  
*(Utilidades de prueba en local: `?debug=1` o tecla `F2`, con guardado aislado).*

---

## Ideas futuras (post-`v1.0`)

- Ahumador y deterioro de alimentos crudos.
- Sistema de **Compostura / Moral** ligado a oscuridad, clima y la presencia del Este.
- Flora comestible vs. tóxica con más entradas en el *Manual de campo* y huerto básico.
- Colocación libre (`B`) extendida a fogata, toldo solar y cabaña.
- Sectorización espacial de la vegetación (`4×2`) si se sigue ampliando el detalle en el futuro.

---

## Autor y créditos

- **Creado por:** **Kenny Waddell** — [github.com/KennyWaddell](https://github.com/KennyWaddell/)

## Licencia

Distribuido bajo la licencia **GNU General Public License v3.0 (GPL-3.0)**.
