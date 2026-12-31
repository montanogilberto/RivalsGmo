# Lógica del juego: Quinto Asalto

Cómo funciona una partida por dentro: reglas, combate, bots y red. Para instalar, controles y arenas, ver el [README](../README.md).

## En resumen

- Dos equipos, **Jade** y **Cempasúchil**, de 1 a 5 participantes cada uno.
- La partida se divide en asaltos de hasta 90 segundos, con **una sola vida por asalto**.
- Gana el asalto el equipo que elimina al otro. Gana la partida el primero que llega a **5 asaltos**.
- El servidor decide todo. El cliente solo envía teclas y dirección de la mirada.

## Dónde vive cada cosa

| Parte | Archivo |
| --- | --- |
| Números de las reglas (vida, tiempos, velocidades) | [`shared/src/config.ts`](../shared/src/config.ts) |
| Armas y daño | [`shared/src/weapons.ts`](../shared/src/weapons.ts) |
| Movimiento y manejo del arma, tick a tick | [`shared/src/sim.ts`](../shared/src/sim.ts) |
| Rayos e impactos | [`shared/src/geometry.ts`](../shared/src/geometry.ts) |
| Estado que se sincroniza | [`shared/src/state.ts`](../shared/src/state.ts) |
| Fases, disparos, curación y quién gana | [`server/src/Match.ts`](../server/src/Match.ts) |
| Salas, entradas, salidas y reconexión | [`server/src/DuelRoom.ts`](../server/src/DuelRoom.ts) |
| Bots y sus rutas | [`server/src/Bot.ts`](../server/src/Bot.ts), [`server/src/Nav.ts`](../server/src/Nav.ts) |
| Conexión, predicción y dibujo | [`Session.ts`](../client/src/net/Session.ts), [`Predictor.ts`](../client/src/game/Predictor.ts), [`Engine.ts`](../client/src/game/Engine.ts) |

El juego avanza en **ticks**: 30 por segundo. Todos los tiempos internos se cuentan en ticks.

## Fases de una partida

```mermaid
stateDiagram-v2
    [*] --> waiting
    waiting --> loadout: empieza la partida
    loadout --> countdown: 12 s, o todos listos
    countdown --> active: 3 s
    active --> roundEnd: equipo eliminado o 90 s
    roundEnd --> countdown: 4 s, siguiente asalto
    roundEnd --> results: 5 asaltos ganados o 15 jugados
    results --> loadout: todas las personas piden revancha
    results --> waiting: 25 s, sala privada
    results --> [*]: 25 s, los demás modos
```

| Fase | Qué pasa |
| --- | --- |
| `waiting` | Sala privada en espera del anfitrión. |
| `loadout` | Cada quien elige arma principal y secundaria. Solo ocurre al inicio de la partida. |
| `countdown` | Todos en su lugar, con vida y munición completas. Se puede mirar, pero no moverse ni disparar. |
| `active` | El combate. Es la única fase con daño y curación. |
| `roundEnd` | Se muestra el resultado. Todavía es posible moverse, pero ya nadie recibe daño. |
| `results` | Marcador final y revancha, que se juega en la misma arena. Nadie nuevo puede entrar. |

## Quién gana

**El asalto** se revisa en cada tick de la fase `active`:

1. Si un equipo se queda sin nadie vivo, gana el otro. Si ambos caen en el mismo tick, es empate.
2. Si se acaba el tiempo, gana el equipo con **más vida sumada**. Si es igual, es empate.

Un empate no da punto a nadie, pero cuenta como asalto jugado.

**La partida** termina cuando un equipo gana 5 asaltos. Por si hay muchos empates, también termina al asalto 15: gana quien vaya adelante o, con marcador igual, queda en empate.

## Modos y salas

| Modo | Tamaño | Bots | Cuándo empieza |
| --- | --- | --- | --- |
| Partida rápida | 5 vs 5 | Sí | De inmediato |
| Sala privada | 1 vs 1 a 5 vs 5 | Desde 3 vs 3 | Cuando el anfitrión la inicia |
| Práctica | 3 vs 3 a 5 vs 5 | Sí, tú eres la única persona | De inmediato |

- En 1 vs 1 y 2 vs 2 no hay bots al empezar: el anfitrión solo puede iniciar con la sala completa.
- La arena se elige en sala privada y práctica, o sale al azar. En partida rápida siempre es al azar.
- **Entrar tarde:** quien llega reemplaza a un bot, de preferencia en el equipo con menos personas. Hereda su posición, vida y estado, pero empieza con estadísticas en cero. El bot sigue jugando hasta que la persona se mueve, para que nadie muera mientras carga la arena.
- **Salir:** con la partida empezada, un bot ocupa el lugar, en cualquier tamaño. Si sale el anfitrión, otra persona toma su papel.
- **Perder la conexión:** el lugar se guarda 20 segundos. El personaje sigue en la arena, quieto, y puede recibir daño.

## Movimiento

| Estado | Velocidad máxima (m/s) |
| --- | --- |
| Caminar | 5.2 |
| Correr | 7.6 |
| Apuntar con la mira | 3.4 |
| Agacharse | 2.7 |
| Barrida (impulso inicial) | 10.4 |

- Solo se corre hacia adelante, y no mientras se apunta, dispara o recarga.
- **Barrida:** agacharse a velocidad de carrera. Dura hasta 0.6 s y necesita 0.9 s más para repetirse. Saltar o dejar de agacharse la corta.
- Los escalones de hasta 0.55 m se suben sin saltar.
- Para ponerse de pie hace falta espacio arriba.

## Armas

Cada participante lleva una principal, una secundaria, la obsidiana y una piñata por asalto.

| Arma | Tipo | Daño | Cabeza | Cargador / reserva | Disparos por segundo | Recarga |
| --- | --- | --- | --- | --- | --- | --- |
| **Cenzontle** | Principal, automática | 12 | ×1.6 | 30 / 120 | 10 | 2 s |
| **Mapache** | Principal, escopeta | 8 × 9 perdigones | ×1.25 | 6 / 30 | 1.2 | 2.4 s |
| **Tecolote** | Principal, francotirador | 50 | ×2 | 5 / 25 | 0.8 | 2.6 s |
| **Colibrí** | Secundaria, semiautomática | 16 | ×1.6 | 12 / 48 | 7.5 | 1.3 s |
| **Abejorro** | Secundaria, automática | 8 | ×1.4 | 22 / 88 | 15 | 1.6 s |
| **Obsidiana** | Cuerpo a cuerpo, 2.5 m | 50 | – | Sin límite | 1.8 | – |
| **Piñata** | Granada | Hasta 70 | – | 1 por asalto | – | – |

- **Distancia:** el daño es completo de cerca y baja poco a poco hasta un mínimo. El Tecolote no pierde daño dentro de su alcance de 200 m.
- **Dispersión:** aumenta al moverse o saltar, y baja al apuntar o agacharse. La mira en pantalla muestra la dispersión real.
- **Recarga:** empieza sola al vaciar el cargador. Cambiar de arma la cancela.
- **Cambio de equipo:** durante la partida se pide desde la pausa y llega en el siguiente asalto.

### Cómo se resuelve un disparo

1. El arma dispara si ya pasó su cadencia y hay munición.
2. El servidor lanza un rayo desde los ojos por cada perdigón.
3. Si choca primero con un bloque de la arena, se detiene ahí.
4. Si toca a un rival, se calcula el daño según la distancia y se multiplica si fue en la cabeza.
5. El daño de todos los perdigones se suma y se resta de la vida.

**No hay daño entre compañeros.** La asistencia es para quien más daño hizo sin dar el golpe final, con un mínimo de 25.

### Piñata

Rebota y estalla a los 1.7 s. Alcanza 5.5 m: 70 de daño en el centro y 14 en la orilla. Las paredes protegen de la explosión. No lastima a compañeros, pero sí a quien la lanzó, con la mitad del daño.

## Vida y curación

Cada asalto empieza con **100 de vida**, que no se regenera sola.

| Objeto | Cura | Cantidad por arena |
| --- | --- | --- |
| Botiquín | 40 | 2 |
| Esfera de sanación | 25 | 2 |

Se toman al pasar a menos de 1.1 m, solo si falta vida. Si hay varios heridos cerca, lo toma el más próximo. Cada uno vuelve a los 20 segundos, y todos están disponibles al empezar un asalto.

## Arenas

Hay 12. Los obstáculos y los objetos de curación son iguales para ambos lados, porque la mitad de la arena se gira alrededor del centro. Para las reglas todo obstáculo es una caja, aunque se dibuje como roca o árbol.

## Bots

Un bot produce **las mismas entradas que una persona**, así que respeta las mismas velocidades, cadencias y munición. En cada tick:

- **Si ve a un rival:** gira hacia él, espera su tiempo de reacción y dispara. Se mueve de lado y busca la distancia que conviene a su arma. A menos de 2 m usa la obsidiana y a veces lanza la piñata.
- **Si no ve a nadie:** con 55 de vida o menos busca el objeto de curación más cercano. Si no, camina casi siempre hacia la zona del rival más próximo, y otras veces a un punto al azar.

No ve a través de paredes. Tampoco ve lo que tiene a la espalda, salvo a menos de 5 m. Pero al patrullar sí usa la posición aproximada del rival más cercano, aunque no lo vea.

| Nivel | Reacción | Giro (rad/s) | Error al apuntar (rad) | Busca la cabeza |
| --- | --- | --- | --- | --- |
| Fácil | 0.7 s | 3.2 | 0.085 | Nunca |
| Normal | 0.6 s | 5.5 | 0.065 | 15 % |
| Difícil | 0.24 s | 9 | 0.022 | 35 % |

## Red: por qué se siente inmediato

```mermaid
sequenceDiagram
    participant C as Cliente
    participant S as Servidor
    C->>C: Lee teclas y predice su movimiento
    C->>S: Entrada numerada (teclas, mirada, tick visto)
    S->>S: Valida y simula movimiento, disparos y daño
    S->>C: Estado oficial y efectos (30 veces por segundo)
    C->>C: Corrige y repite las entradas pendientes
```

- **Predicción:** cliente y servidor usan el mismo código de `shared/`. El cliente mueve a su jugador al instante y, cuando llega el estado oficial, parte de él y repite lo que el servidor aún no procesa. Las diferencias pequeñas se suavizan.
- **Interpolación:** los demás se dibujan 3 ticks (100 ms) atrás para que se muevan con fluidez.
- **Compensación de latencia:** al juzgar un disparo, el servidor pone a los rivales donde el tirador los veía, hasta 9 ticks (300 ms) atrás. Por eso a veces te alcanza un tiro justo después de cubrirte.
- **Protección contra trampas:** el cliente nunca dice dónde está ni a quién le dio. Las entradas inválidas se descartan, y enviarlas más rápido no da ventaja.

## Cambiar las reglas

| Para cambiar | Editar |
| --- | --- |
| Asaltos para ganar y duración de las fases | `MATCH` en `config.ts` |
| Velocidades, salto y barrida | `MOVE` en `config.ts` |
| Curación | `KITS` y `KIT` en `config.ts` |
| Daño, cadencia y munición | `WEAPONS` en `weapons.ts` |
| Piñata | `PINATA` en `weapons.ts`; su daño está en `WEAPONS` |
| Dificultad de los bots | `SKILL` en `Bot.ts` |

Después de un cambio, `npm test` comprueba las reglas y juega partidas completas de bots. Algunos textos de la interfaz mencionan las reglas a mano, como «Gana quien tome cinco asaltos» en `Menu.tsx`: hay que actualizarlos aparte.
