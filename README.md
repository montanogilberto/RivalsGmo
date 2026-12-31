# Quinto Asalto (RivalsGmo)

FPS por equipos para navegador, de 1 vs 1 a 5 vs 5. Cada asalto se juega con una sola vida y gana el equipo que llegue primero a **5 asaltos**. Es un juego original: nombre, mapas, armas, personajes, texturas y sonidos son propios.

## Correr en local

Requiere Node 22.12 o superior.

```bash
npm install
```

```bash
npm run dev
```

Abre http://localhost:5180. El servidor de juego usa el puerto 2570.

| Comando | Qué hace |
| --- | --- |
| `npm run typecheck` | Revisa los tipos de los tres paquetes |
| `npm test` | Reglas, partidas completas de bots y pruebas de red |
| `npm run build` | Compila cliente y servidor |
| `npm start` | Sirve el juego compilado (`PORT` cambia el puerto) |

## Regreso al Home

El botón **Inicio** (menú principal, pausa y resultados) cierra la partida, si hay una, y abre el menú de juegos manuGames en la misma pestaña. La dirección se define en `client/src/utils/home.ts` y no lleva datos de la partida.

| Variable | Qué hace | Si falta |
| --- | --- | --- |
| `VITE_HOME_URL` | Dirección del menú de juegos | `http://localhost:5194` en desarrollo; `https://manugames.azurewebsites.net` en producción |

Se lee al compilar el cliente, no al arrancar el servidor: `VITE_HOME_URL=https://… npm run build`, o `docker build --build-arg VITE_HOME_URL=https://… .`

## Modos

- **Partida rápida:** botón **Jugar**. Entra de inmediato a la partida pública, que es la misma para todos: de 1 a 10 personas (`PUBLIC_SIZE`), y si se llena se abre otra. No se elige tamaño; los bots ocupan los lugares libres y cada persona que llega reemplaza a uno, también con la partida empezada.
- **Sala privada:** código de 6 caracteres; se invita con QR, WhatsApp, SMS (en teléfono), el menú de compartir o copiando el enlace. El enlace (`/#sala=CÓDIGO`) entra directo a la sala. El juego no manda mensajes por su cuenta: abre la app con el texto listo.
  **Se escanea una sola vez:** cada aparato tiene su sala, siempre con el mismo código, y recuerda la última sala privada en la que estuvo (`client/src/utils/rooms.ts`, en el navegador). El menú muestra **Volver a la sala**: entra si está abierta y, si no, la abre con ese mismo código, llegue quien llegue primero. Al terminar una partida, si no hay revancha, todos regresan a la sala. **Cambiar código**, en Sala privada, deja fuera a quien tenía el anterior.
  Quien llega tarde entra con el mismo código y reemplaza a un bot. 1 vs 1 y 2 vs 2 empiezan solo con todos presentes.
- **Invitar:** el botón del menú abre tu sala, de 3 vs 3, y muestra la invitación, con el mismo orden que las salas de manuGames: código, QR, WhatsApp y enlace. A un lado está **Tengo un código**. `/#invitar` hace lo mismo al abrir la página: es la dirección para el botón Invitar de manuGames. Durante la partida está en la pausa (Esc), también en la pública, que tiene su propio código. En desarrollo, desde `localhost`, el enlace usa la IP de la red local.
- **Práctica:** solo contra bots, fácil, normal o difícil.

Con bots siempre hay al menos 5 participantes (`MIN_WITH_BOTS`), por eso el mínimo es 3 vs 3. Nadie entra mientras se muestran los resultados.

El menú muestra cuántas personas tienen el juego abierto (`GET /online`), con un identificador anónimo y al azar que solo vive en memoria.

## Personajes

Gael, Gilbertito, Trol, Chamán y Robot. Se eligen en el menú o dentro de la sala privada antes de empezar; los bots usan máscaras de animales. Solo cambia el aspecto: la velocidad y el área de impacto (`BODY` en `shared/src/config.ts`) son iguales para todos. Es la única elección de aspecto: la cara del personaje es también la imagen junto al nombre en la sala, el marcador y la partida; los bots muestran su animal.

Los modelos están en `client/src/assets/characters`. Se generan con Blender: `tools/rig_robot.py` (robot), `tools/lighten.py` (los otros cuatro), `tools/portraits.py` (retratos) y `tools/heroes.py` (cuerpo completo del menú, en `heroes/`).

## Vida y botiquines

Cada quien empieza el asalto con 100 de vida. La tarjeta de abajo a la izquierda muestra la barra: verde, y roja con 30 o menos. En cada mapa hay dos **botiquines** (+40) y dos **esferas de sanación** (+25), en lugares simétricos para ambos equipos. Se toman al pasar por encima, solo si falta vida, y vuelven a los 20 segundos (`KITS` y `KIT` en `shared/src/config.ts`; lugares en `kits` de cada mapa). Los bots heridos también los buscan.

## Controles

WASD mover · mouse apuntar · clic disparar · clic derecho mira · Shift correr · Espacio saltar · C agacharse (corriendo, barrerse) · R recargar · 1 2 3 o rueda cambiar de arma · Q obsidiana · G o 4 piñata · Tab marcador · Esc soltar el mouse

No se usa Ctrl: Ctrl+W cierra la pestaña y el navegador no permite evitarlo.

En teléfono y tableta: palanca izquierda para moverse (a los lados también gira la vista; empujarla más allá del borde corre), palanca derecha o arrastrar para apuntar, y botones a la derecha; en pantallas de menos de 640 px de ancho no cabe la segunda palanca y se apunta arrastrando; el dedo que dispara también apunta. **Mira** y **Agachar** se quedan puestos hasta tocarlos otra vez. La calidad empieza en Baja. **F** o el botón de Ajustes abre pantalla completa; al girar un Android se abre sola, y en iPhone el navegador no la ofrece.

## Arenas

Astillero y Cantera, y los diez mundos de Super GMO: Selva, Playa, Ciudad, Desierto, Nieve, Volcán, Fábrica, Océano, Planeta Alien y Espacio. Cielo, luz, clima y escenario vienen de allá (`client/src/game/worlds`); los planos son nuevos y simétricos, porque allá eran recorridos para dos.

La Selva es abierta (`open` en su plano): 76 × 50 m, sin cerca; el límite es invisible y lo marca la maleza de la orilla. Su bosque viene de Super GMO (`worlds/jungle.ts`, `worlds/foliage.ts`). Rocas, troncos y árboles se dibujan con `look`, pero para las reglas siguen siendo cajas. Dentro solo hay plantas bajas, para que nadie se esconda en algo que otra calidad gráfica no muestra.

Para agregar una: su nombre en `MAP_IDS` y su plano en `shared/src/maps.ts`, y su aspecto en `LOOKS` (`client/src/game/worlds/looks.ts`). `npm test` comprueba que sea justa, que ningún equipo se vea al empezar y que los bots la terminen.

## Gráficos

Todo se genera en código; no se descarga ninguna textura. Nada de esto participa en las reglas: los choques siguen siendo cajas.

| Qué | Dónde | Notas |
| --- | --- | --- |
| Geometría procedural | `solids.ts`, `worlds/terrain.ts`, `worlds/generators.ts` | Bordes gastados, terreno alrededor (`relief` en `LOOKS`), grúas de celosía, palmeras |
| Texturas PBR | `textures.ts`, `materials.ts` | Color, normal y una textura con oclusión, rugosidad y metal. `wrap` cubre formas sin coordenadas |
| Dispersión atmosférica | `sky/scattering.ts`, `sky/aerial.ts` | El cielo, y el aire entre el ojo y las cosas (reemplaza la niebla de three.js) |
| Olas de Gerstner | `worlds/water.ts` | El mar de Playa y la superficie vista desde abajo en Océano |
| Cáusticas | `caustics.ts` | Rayos trazados una vez al cargar; solo donde llega el sol |
| Partículas en GPU | `Effects.ts`, `worlds/weather.ts` | La CPU solo escribe cómo nace cada una |
| Luz volumétrica | `Volume.ts` | Rayos de sol, bruma y halos (`volume` en `LOOKS`). Apagada en calidad Baja |

## Estructura

| Carpeta | Contenido |
| --- | --- |
| `shared/` | Reglas, armas, mapas, geometría y simulación; las usan cliente y servidor |
| `server/` | Servidor autoritativo (Colyseus, 30 Hz), bots y salas |
| `client/` | Three.js (WebGL2) y React |
| `docs/` | Propuesta `gameMatch/`: PRD, SQL y sus pruebas locales (sin aplicar a ninguna base) para guardar el resumen de cada partida |
| `base/` | Copia de referencia de Super GMO; el juego no la importa ni la compila |

El cliente solo envía teclas y dirección de la mirada. El servidor decide movimiento, disparos, daño y marcador. El cliente predice su propio movimiento y se corrige con la respuesta del servidor; al juzgar un disparo, el servidor retrocede hasta 9 ticks (300 ms) para compensar la latencia.

## Todavía no existe

Cuentas, base de datos, progreso, aspectos, misiones, clasificaciones, repeticiones, panel de administración, WebGPU y despliegue. Nada se guarda en el servidor al terminar una partida.
