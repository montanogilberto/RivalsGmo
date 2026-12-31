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

## Modos

- **Partida rápida:** botón **Jugar**. Entra de inmediato a una partida pública del mismo tamaño (3 vs 3 a 5 vs 5); los bots ocupan los lugares libres y cada persona que llega reemplaza a uno, también con la partida empezada.
- **Sala privada:** código de 6 caracteres; se invita por WhatsApp, SMS, el menú de compartir o copiando el mensaje. El enlace (`/#sala=CÓDIGO`) entra directo a la sala. El juego no manda mensajes por su cuenta: abre la app con el texto listo.
  Quien llega tarde entra con el mismo código y reemplaza a un bot. 1 vs 1 y 2 vs 2 empiezan solo con todos presentes.
- **Práctica:** solo contra bots, fácil, normal o difícil.

Con bots siempre hay al menos 5 participantes (`MIN_WITH_BOTS`), por eso el mínimo es 3 vs 3. Nadie entra mientras se muestran los resultados.

El menú muestra cuántas personas tienen el juego abierto (`GET /online`), con un identificador anónimo y al azar que solo vive en memoria.

## Controles

WASD mover · mouse apuntar · clic disparar · clic derecho mira · Shift correr · Espacio saltar · C agacharse (corriendo, barrerse) · R recargar · 1 2 3 o rueda cambiar de arma · Q obsidiana · G o 4 piñata · Tab marcador · Esc soltar el mouse

No se usa Ctrl: Ctrl+W cierra la pestaña y el navegador no permite evitarlo.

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

Cuentas, base de datos, progreso, aspectos, misiones, clasificaciones, repeticiones, panel de administración, tercer mapa, controles táctiles, WebGPU y despliegue. Nada se guarda en el servidor al terminar una partida.
