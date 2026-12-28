# NÁUFRAGO

![Náufrago — aventura de supervivencia low-poly en isla tropical](assets/cover-banner.jpg)

> **Estado:** **Beta (`v0.9.0-beta`) — Jugable de principio a fin.**  
> **Demo en línea (GitHub Pages):** [kennywaddell.github.io/naufrago](https://kennywaddell.github.io/naufrago/)  
> La historia principal está completa, pero el juego sigue abierto a ajustes y feedback antes de `v1.0` definitiva.

**Náufrago** es un juego web de **supervivencia tropical realista y *bushcraft* en primera persona**, hecho en **JavaScript nativo + WebGL 1.0 puro** (sin bundlers, sin frameworks ni CDNs externos), pensado para funcionar fluido en navegador de escritorio y en móvil horizontal (*landscape*) como **PWA offline-first**.

---

## Qué incluye esta versión (`v0.9.0-beta`)

- **Gran isla tropical (`680 × 320 m` de tierra + océano profundo):**
  - Playa inicial, arroyo interior, cordillera norte con mirador, selva densa (`1.800` elementos sectorizados `4×2` con *culling* espacial), restos costeros arrastrados y dos claros de campamentos antiguos.
  - **Campamento de sobrevivientes (Oeste):** 3 refugios *A-frame* en pie, mesa con suministros, estante de secado, caja naranja de salvamento, poste señalizador, fogata viva con columna de humo guía, **radio VHF interactiva con estática** y 6 siluetas vigilando desde el borde del monte.
  - **Asentamiento de náufragos antiguos (Este, alejado a `287 m`):** 4 chozas con chapas oxidadas, 14 estacas perimetrales, 3 tótems de aviso, colgador ritual, gran hoguera + segundo brasero, humo oscuro, **6 siluetas oscuras** que se esconden al acercarse y **zumbido grave progresivo** por proximidad.
  - **Arrecife sumergible** con restos del *M/V Christine* en el horizonte, **cueva/abrigo natural** en la ladera norte (techo seco con carbón, piedra y bobina), **escollo oeste**, **risco sureste**, **3 mochilas de tripulantes** con suministros y **notas de historia** dentro de los dos campamentos.
- **Arco principal de rescate con final jugable (`6/6` piezas):**
  1. **Transmisor oxidado** en el asentamiento del Este (nervios y sigilo).
  2. **Batería marina sellada** sumergida en el arrecife profundo (buceo y `O₂`).
  3. **Antena de emergencia de cobre** en la cima norte (frío, viento y preparación).
  4. **Regulador estanco / caja de fusibles** en el escollo oeste (costa rocosa y marea).
  5. **Bobina de cable coaxial** en el interior de la cueva norte.
  6. **Micrófono VHF impermeable** en el risco sureste.
  - Al reunir las 6 piezas y volver a la **radio VHF del campamento oeste**, se activa la señal de rescate con bengala ascendente, pantalla de cierre y opción de **seguir sobreviviendo** o **volver a empezar**.
- **Fauna terrestre y marina reactiva:**
  - **4 especies de peces** (*Sardina*, *Pargo*, *Pez loro*, *Atún*) con **caña de pescar** crafteable y restricción realista de herramienta por especie.
  - **Cangrejos** y **18 tortugas** costeras con desplazamiento libre en 2D por arena y orilla (tortugas dan `+2 Carne cruda`), **22 jabalíes** tierra adentro (alerta → embestida → huyen heridos), **20 serpientes nocturnas** (siseo previo, huyen de la antorcha), **18 iguanas tropicales**, **14 monos capuchinos** (alarma en estéreo ante peligros), **24 aves** en 4 bandadas y **1 tiburón de arrecife** junto a la batería hundida (defendible con lanza).
- **Supervivencia manual y *bushcraft*:**
  - **7 climas tropicales:** *Soleado*, *Calor extremo*, *Nublado*, *Niebla densa*, *Viento fuerte*, *Lluvia* y *Tormenta* (con restos nuevos en la playa al despejar tormentas y lluvia visible fuera al resguardarte bajo techo seco).
  - **Ciclo día/noche y marea sutil (`±0.32 m`):** Día 1 **soleado y más calmado (~43 min reales)**; a partir del Día 2, ciclo fijo de **30 min reales** y climas dinámicos. Cada amanecer reaparecen también ramas de madera y piedras alejadas del campamento.
  - **Vitales, dieta realista y afecciones:** Salud, Energía, Hambre, Sed, `O₂`, Calor, Humedad y **Compostura / Moral** (baja en oscuridad, lluvia sin techo, enfermedad o tensión del Este; sube con refugio seco, fuego y comida caliente). Comer **más de 3 cocos en un mismo día** pierde eficacia y puede causar malestar estomacal, incentivando pescar, cazar y recolectar bayas.
  - **Conservación, salazón y ahumador:** la carne/pescado/cangrejo crudos se echan a perder cada día; el **Ahumador** (`2 Madera + 1 Cuerda`, **2 min reales con fogata encendida**) los conserva, y también puedes evaporar **agua de mar** al fuego para obtener **sal marina** y curar **Pez salado**. Dormir avanza los procesos pasivos y consume leña real.
  - **Flora educativa y huerto realista:** **bayas silvestres** (comestibles en claros) vs. **bayas oscuras** (tóxicas en selva profunda), **carbón activado** para aliviar malestar estomacal y un **huerto** paso a paso junto al arroyo (**arriate → sembrar 2 Bayas + 1 Aloe → regar → cosechar**).
  - **Equipo de expedición y desgaste:** **Sombrero de palma** (reduce a la mitad el golpe de `Calor extremo`), **Cantimplora** (4 tomas de agua segura), **Balsa improvisada** (`4 Madera + 2 Cuerda + 2 Hojas`, cruza el arrecife casi el doble de rápido y te protege del tiburón en superficie), **balizas de ruta (`N`)** y durabilidad real en **caña (`10`), lanza (`14`) y hacha (`18`)**.
  - **Agua segura y coco partido:** parte **1 Coco con 1 Piedra** desde Inventario (`I`) para conseguir un **Coco hueco** y recoger *Agua cruda* en el **arroyo y manantial de agua dulce**, construir el **Filtro de agua** (4 etapas, **2 min por toma**), hervirla en la fogata o armar un **Destilador solar** en la playa (3 etapas, condensa agua pura solo de día).
  - **Antorcha y cabaña mejoradas:** la **antorcha** tiene duración real (~4 min), aviso de llama baja y se apaga bajo lluvia/tormenta al aire libre; la **cabaña grande** incluye **ventanas (2 etapas)** y **fogón rústico ventilado (3 etapas con leña)** para cocinar, hervir y encender la antorcha a resguardo.
  - **Construcción progresiva, estaciones espaciadas y colocación libre (`B` ×2):** **Fogata**, **Choza de ramas**, **Toldo solar** (4 etapas), **Cabaña grande** (8 etapas con puerta y cama) —las 4 movibles libremente pulsando `B` dos veces para evitar reubicaciones accidentales—, más **Filtro de agua** (4 etapas), **Colector de lluvia** (2 etapas, se llena con lluvia/niebla), **Trampa de peces** en la orilla (2 etapas, `1 Pez` cada 3 min), **Cofre de madera** junto a la cabaña (2 etapas para guardar reservas), **Ahumador**, **Paravientos** (`3 Madera + 1 Cuerda`, protege la fogata del viento y la lluvia) y **Huerto básico**.
  - **Tensión nocturna sutil:** acechador solitario en la niebla (se desvanece al acercarte y desaparece al apartar la mirada), pisadas y ramas secas en estéreo (baja frecuencia), percusión grave posicional hacia el Este y antorcha lejana entre los árboles.
- **Interfaz, PWA y seguridad:**
  - **Pausa real en todos los menús:** el reloj, clima, fauna y vitales se congelan por completo al abrir **Pausa**, **Diario**, **Inventario** (con botones directos **Comer** / **Partir (+Cuenco)** / **Aplicar**), **Recetas**, **Mapa**, **Cofre** o **Controles**.
  - **Diario personal** en 3 pestañas (*Crónica*, *Pistas* y *Manual de campo* con **Regla de tres**, **Hipotermia vs. golpe de calor**, **Flora tóxica**, **Agua segura y coco hueco**, **Destilador solar**, **Colector de lluvia**, **Trampa de peces**, **Cofre**, **Cueva natural**, **Balsa**, **Sal marina**, **Fuego**, **Heridas**, **Pesca** y **Señales**).
  - **Inventario** con iconos SVG y partículas al comer, **Guía de recetas**, **Mapa** con niebla de exploración comprimida en base64 y **5 perfiles gráficos** (`Ultra bajo` a `Ultra alto`).
  - **Service Worker híbrido (`network-first` HTML + *cache-first* assets)** versionado (`v0.9.0-beta.27`) con **iconos PNG (`192×192` / `512×512`) y botón de instalación PWA**, actualización automática con internet, respuesta offline segura (`503` si no hay caché), juego offline sin red, **pantalla completa + orientación horizontal** en móvil y **auto-pausa** al cambiar de pestaña (`visibilitychange`).
  - **Exportar / Importar partida `.json`** con validación estricta de esquema, rangos, tamaño (`≤ 16 KB`) y bloqueo recursivo de claves peligrosas (`__proto__`, `constructor`, `prototype`).
  - **CSP estricta** (`default-src 'none'`, `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`), plantilla `_headers` para Netlify (`frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`), cero `innerHTML`/`eval()`/`document.write()` y cero rastreadores.
- **Inicio directo con micro-intro *M/V Christine*:** el juego arranca con una micro-intro atmosférica (transiciones con *fade*, señal *Mayday*, estática VHF, trueno y ola lejana; omitible con toque, clic, `Espacio`, `Enter` o `Esc`) antes de despertar en la playa. *(El prólogo jugable a bordo está oculto temporalmente hasta pulirlo mejor).*
- **Narrativa VHF y cierre visual:** subtítulo dedicado para transmisiones de radio (`CANAL 16 · VHF`) y **bengala ascendente** con audio al completar el rescate (`6/6`).
- **Arquitectura modular y motor WebGL 1.0 pulido (`~143 KB` gzipped total):** vistas de recetas, mapa e inventario en `js/ui.js`, fauna e IA en `js/fauna.js`, prólogo en `js/ship.js`, datos del mundo en `js/world.js`, renderizado en `js/render.js` (*frustum culling* + *batching* de recursos por tipo + espuma/cáusticas en la orilla) y vegetación extra sectorizada **`4×2`**.

---

## Controles principales

| Tecla / Acción | Función |
|---|---|
| `W A S D` / Flechas | Moverse |
| `Shift` | Correr |
| `C` | Agacharse / Bucear |
| `Espacio` | Subir al nadar |
| `Z` o Clic derecho | Zoom |
| `1` – `5` | Seleccionar ranura rápida |
| `E` | Interactuar con el mundo / Mantener en fogata o palmeras |
| `F` | Usar o consumir objeto seleccionado de la barra |
| Clic izquierdo | Lanza (estocada) / Caña de pescar (lanzar, esperar 8–13 s y tirar al picar) |
| `T` | Encender / apagar antorcha |
| `H` | Ocultar / mostrar mano |
| `X` | Soltar herramienta equipada |
| `B` (×2) | Confirmar y colocar estructura sin terminar aquí (`choza de ramas`, fogata, toldo, cabaña) |
| `N` | Colocar baliza de ruta (2 Piedra, máx. 12) |
| `G` o `R` | Guía de recetas |
| `I` | Inventario |
| `K` | Mapa de la isla (una vez trazado) |
| `J` o `Tab` | Diario personal |
| `M` | Silenciar / activar sonido |
| `Pantalla` | Pantalla completa y orientación horizontal en móvil |
| `P` o `Esc` | Pausa y opciones (recetas, diario, calidad, `.json`) |

*(En dispositivos táctiles se activan joystick virtual flotante en el lado izquierdo, área de cámara con doble toque para zoom, botones **`Bajar`/`Subir`** al entrar al agua —también puedes bucear mirando hacia abajo mientras avanzas—, barra rápida `1`–`5` con doble toque para usar/consumir y botón de acción).*

---

## Cómo probarlo en local

Sirve la carpeta con cualquier servidor HTTP estático (requerido por ES modules y el Service Worker):

```bash
python3 -m http.server 8080
```

Abre `http://localhost:8080/` en tu navegador.  
*(Utilidades de prueba en local o móvil: `?debug=1` o tecla `F2`, con guardado aislado).*

---

## Ideas futuras (post-`v1.0`)

- Pulir y reactivar el prólogo jugable a bordo del *M/V Christine* (hoy oculto por defecto mientras se mejora).
- Audio ambiental real opcional con **Howler.js** (`.ogg` cortos) complementando la síntesis Web Audio actual.

---

## Autor y créditos

- **Creado por:** **Kenny Waddell** — [github.com/KennyWaddell](https://github.com/KennyWaddell/)
- **Base de supervivencia realista:** mecánicas, prioridades de la regla de tres, obtención y potabilización de agua dulce, manejo térmico, conservación de alimentos y señalización de rescate diseñadas apoyándose en **manuales reales de supervivencia en entornos hostiles y técnicas de *bushcraft*** (integrados directamente dentro del *Manual de campo* del juego).

## Licencia

Distribuido bajo la licencia **GNU General Public License v3.0 (GPL-3.0)**.
