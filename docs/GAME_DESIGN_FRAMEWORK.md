# Game Design Framework

Estándar para diseñar cualquier juego de la plataforma: los que existen (superGMO, fightGMO, Quinto Asalto y los que viven en manuGames) y los nuevos.

**Estado:** propuesta, 30 de diciembre de 2026. Lo que dice *existe* se comprobó en el código de cada repositorio. Lo que dice *propuesto* no está construido.

## 1. El principio

> No hacemos juegos que nunca terminan. Hacemos juegos que siempre tienen un siguiente objetivo interesante.

La prueba para cualquier sistema nuevo: **si quitamos la recompensa, ¿la actividad sigue siendo divertida?** Si no, el sistema está tapando un problema del juego, y se arregla el juego primero.

## 2. Reglas que no se negocian

1. **Primero la diversión.** No se construye progresión sobre un juego que nadie ha pedido volver a jugar (ver la puerta 1 en la sección 8).
2. **En competencia, el progreso no da poder.** Entre personas que se enfrentan, solo desbloquea aspecto, títulos y retos. En cooperativo o en solitario sí puede dar poder, con tope.
3. **El servidor decide el progreso.** El navegador nunca reporta experiencia, monedas ni resultados.
4. **Faltar no castiga.** Sin rachas que se pierden ni recompensas que no vuelven. Un evento puede terminar, pero sus premios regresan.
5. **Puede haber menores.** Sin datos personales, sin texto libre entre desconocidos y sin cajas de premio al azar. manuGames ya sigue las dos primeras.
6. **Nada se pierde sin avisar.** Antes de reiniciar algo, la pantalla dice qué se va, qué se queda y qué se gana.

## 3. Los objetivos, por escala

Cada juego debe tener al menos un objetivo visible en cada escala que le aplique, **al mismo tiempo**.

| Escala | Duración | Pregunta del jugador | Ejemplo |
| --- | --- | --- | --- |
| Momento | Segundos | ¿Qué hago ahora? | Ganar este duelo |
| Sesión | 5 a 20 min | ¿Qué me llevo hoy? | Terminar una partida y un reto |
| Semana | 1 a 7 días | ¿Qué estoy por conseguir? | Subir la maestría de un arma |
| Temporada | Semanas o meses | ¿Hacia dónde voy? | Completar la campaña, una distinción |

La escala de momento no estaba en la propuesta original y es la más importante: si falla, las otras tres no la salvan.

## 4. Los cinco ciclos

| Ciclo | Qué aporta | Lo mínimo para decir que existe |
| --- | --- | --- |
| **Inmediato** | Algo que conseguir en cada sesión | Al terminar se ve qué ganó cada quien y qué sigue |
| **Personaje** | Sentir que evoluciono | Algo mío cambia y los demás lo ven |
| **Mundo** | Lugares y retos por abrir | Se ve lo bloqueado y cómo abrirlo |
| **Social** | Jugar con otros es distinto, no solo más | Una razón de juego para invitar a alguien |
| **Temporal** | Motivos para regresar | Algo cambia sin publicar una versión nueva |

No todos los juegos necesitan los cinco. Sí deben **conectarse**: lo que se gana en uno sirve en otro.

## 5. Rebirth

Alarga la progresión sin crear contenido, pero solo funciona donde el progreso son números. No es para todos los géneros.

| Se reinicia | Se conserva | Se gana |
| --- | --- | --- |
| Nivel y recursos de esa vuelta | Logros, aspectos, historia, amigos y récords | Multiplicador, distinción visible y **una regla nueva** |

**El multiplicador ×2 necesita cuidado.** Si los costos no cambian, la segunda vuelta dura la mitad, la tercera (×4) una cuarta parte, y el contenido se consume cada vez más rápido. Reglas:

- El multiplicador se suma, no se multiplica, y tiene tope. Punto de partida para probar: +10 % por vuelta, hasta +50 %.
- Solo acelera la **experiencia**. Nunca el daño, la vida ni la moneda compartida entre juegos.
- Cada vuelta cambia algo que se juega distinto. Si solo cambia el número, es repetición.
- Es voluntario.

En juegos competitivos se llama **distinción**: reinicia el nivel de un arma o personaje a cambio de un aspecto, sin multiplicador.

## 6. Qué lleva cada género

| Género | Progresión principal | Final | Rebirth | ¿El progreso da poder? |
| --- | --- | --- | --- | --- |
| RPG | Personaje, mundos, habilidades | Campaña y contenido adicional | Opcional, al terminar | Sí |
| Pelea | Dominio, rangos, torneos | Combates continuos | Distinción | No |
| Disparos por equipos | Maestría de armas, retos | Partidas continuas | Distinción | No |
| Simulador | Recursos y mejoras | Sin final | Sí, es el centro | Sí |
| Aventura | Historia y exploración | Historia y expansiones | Vuelta con reglas nuevas | Sí, con tope |
| Tycoon | Construcción y economía | Expansión continua | Sí | Sí |
| Supervivencia | Récords y retos | Partidas recurrentes | No: cada partida ya reinicia | Solo dentro de la partida |

## 7. La ficha: diez preguntas

Se llena **antes de programar** un juego nuevo. Una respuesta vaga cuenta como «no».

| # | Ciclo | Pregunta | La respuesta sirve si… |
| --- | --- | --- | --- |
| 1 | Juego base | ¿Qué hace divertido al juego? | Cabe en una frase con un verbo, sin mencionar premios |
| 2 | Sesión | ¿Qué consigue alguien en 10 minutos? | Nombra algo concreto, aun si pierde |
| 3 | Progresión | ¿Cómo mejora? | Separa lo que mejora la persona de lo que mejora el personaje |
| 4 | Desbloqueo | ¿Qué puede abrir? | Hay una lista con el costo en partidas |
| 5 | Social | ¿Por qué jugar con otros? | Describe algo imposible de hacer a solas |
| 6 | Regreso | ¿Por qué volvería mañana? | No depende de castigar a quien falta |
| 7 | Después del final | ¿Qué hace al completar todo? | Se juega distinto, no solo más difícil |
| 8 | Operación | ¿Cómo se mantiene actualizado? | Dice qué cambia, cada cuánto y quién lo hace |
| 9 | Monetización | ¿Qué es opcional y no rompe el equilibrio? | «Nada» es una respuesta válida |
| 10 | Escala | ¿Cómo se agrega contenido? | Es una entrada en una lista, sin tocar las reglas |

### Plantilla

```markdown
# Ficha: <juego>
Género:            Personas por partida:        Duración de una partida:

1. Juego base:
2. Sesión de 10 minutos:
3. Progresión (persona / personaje):
4. Desbloqueos y su costo en partidas:
5. Social:
6. Regreso:
7. Después del final:
8. Operación (qué, cada cuánto, quién):
9. Monetización:
10. Agregar contenido:

Objetivo visible por escala. Momento: · Sesión: · Semana: · Temporada:
Ciclos que NO lleva, y por qué:
Sistemas compartidos que usa:
```

## 8. Puertas: cuándo construir cada cosa

Cada puerta se cruza con evidencia. Los números son puntos de partida para ajustar, no datos medidos.

| Puerta | Se construye | Para cruzarla |
| --- | --- | --- |
| **1. Diversión** | Una partida completa, sin progresión | 10 personas ajenas al proyecto la prueban y al menos 6 piden otra sin que se les ofrezca |
| **2. Sesión** | Resumen al terminar y retos cortos | La mayoría juega dos partidas o más por visita |
| **3. Regreso** | Progresión semanal y desbloqueos | 1 de cada 5 personas vuelve en la semana |
| **4. Temporada** | Eventos, distinción, clasificaciones | Hay suficiente gente para que una clasificación no esté vacía |

Que los bots terminen un juego prueba que es posible, no que sea divertido.

## 9. Arquitectura: qué ya existe

La propuesta de seis módulos es correcta, y **buena parte ya está construida en manuGames**. Un juego nuevo se conecta ahí, no lo repite.

| Módulo | Dónde vive | Existe | Falta |
| --- | --- | --- | --- |
| **Perfil** | manuGames | Cuenta opcional sin datos personales, apodo, skin, favoritos | Que la cuenta guarde progreso de los juegos |
| **Moneda (GMUs)** | manuGames | 10 por terminar, 30 por ganar; compran skins del perfil | Solo la dan los juegos internos, y no pasa a otro equipo ni con cuenta |
| **Social** | manuGames | Grupos, Sala, invitaciones, frases, voz | Amigos permanentes, equipos |
| **Motor** | Cada juego | Todo lo propio de cada uno | No se comparte a propósito |
| **Progresión** | Cada juego | superGMO: experiencia, rango y mundos, firmados por el servidor. fightGMO: capítulos, en el navegador | Un formato común; Quinto Asalto no tiene |
| **Operación** | – | – | Retos y eventos |
| **Contenido** | Cada juego | Listas en código: `WORLDS` en superGMO, `MAP_IDS` y `LOOKS` en Quinto Asalto | Publicar contenido sin una versión nueva |

### Decisiones propuestas

- **Global o de cada juego.** Son globales la identidad, los amigos, los logros y las GMUs. Son de cada juego los niveles, las armas y el equipo. Un inventario global de objetos de juego no conviene: un rifle no significa nada en un juego de cartas.
- **Retos sin base de datos.** Se eligen de una lista con la fecha como semilla. Todos ven los mismos, y no hace falta un panel.
- **Contenido en código por ahora.** Un administrador de contenido se justifica cuando alguien que no programa necesite publicarlo.
- **Progreso guardado en el backend.** Pasa por el flujo PRD de posgmo-factory, con procedimientos almacenados. Mientras tanto sirve el patrón de superGMO: progreso firmado por el servidor y guardado en el navegador. Se pierde al borrar los datos, y restaurar una copia vieja deshace lo posterior.

### Las GMUs tienen un final cercano

Las 11 skins de pago suman 2,650 GMUs. A 30 por victoria son unas 89 victorias; después no hay en qué gastarlas. Antes de que más juegos den GMUs hay que agregar cosas que comprar, o se vuelven un número sin uso.

## 10. Cómo medir sin identificar a nadie

Las visitas de manuGames son anónimas y sin un identificador que siga a la persona, por decisión. Así que **hoy no se puede saber cuánta gente regresa**, que es lo que piden las puertas 2 y 3.

Propuesta que respeta esa decisión: el navegador recuerda la fecha de su última visita y solo envía un grupo, como `nueva`, `mismo día`, `1 día`, `2 a 7 días` o `más de 7 días`. No viaja la fecha exacta ni ningún identificador.

| Pregunta | Medida |
| --- | --- |
| ¿Se terminan las partidas? | Terminadas entre empezadas |
| ¿Quieren otra? | Revanchas entre partidas terminadas |
| ¿Cuánto dura una visita? | Partidas por visita |
| ¿Regresan? | Reparto de visitas por grupo |

No se usa el tiempo total de juego como meta: premia alargar, no divertir.

## 11. Aplicado a Quinto Asalto

| # | Ciclo | Hoy | |
| --- | --- | --- | --- |
| 1 | Juego base | Duelos por equipos con una sola vida por asalto | ✅ Sin registro de pruebas con personas |
| 2 | Sesión | Una partida; al final hay marcador, nada propio | ⚠️ |
| 3 | Progresión | Solo mejora la persona | ❌ |
| 4 | Desbloqueo | Todo abierto: 5 personajes, 12 arenas, 7 armas | ❌ |
| 5 | Social | Salas, invitaciones, equipos y revancha | ✅ |
| 6 | Regreso | Nada cambia entre un día y otro | ❌ |
| 7 | Después del final | No aplica: partidas continuas | – |
| 8 | Operación | No hay | ❌ |
| 9 | Monetización | Nada | ✅ |
| 10 | Escala | Una arena es un plano y un aspecto en listas | ✅ |

**Propuesta, en orden:**

1. **Resumen personal** al terminar: tu mejor asalto, tu arma con más bajas y tu puntería. No requiere guardar nada. El servidor ya emite cada baja con su arma y si fue a la cabeza; falta sumarlas por persona.
2. **Tres retos del día**, iguales para todos. Por ejemplo: «gana un asalto con el Mapache» o «cura 100 de vida». Se pueden completar perdiendo la partida.
3. **Maestría por arma**, de 1 a 20. Desbloquea acabados y adornos; el daño nunca cambia. Las bajas a bots cuentan menos, para que Práctica no sea el camino más rápido.
4. **Distinción:** al llegar a 20, reiniciar esa arma a cambio de una marca visible.

**No lleva** multiplicadores, armas por nivel ni botiquines mejorados: es un juego competitivo (regla 2).

Todas las armas y personajes que hoy son gratis **siguen gratis**. Bloquear lo que ya se tenía se siente como una pérdida.

## 12. Aplicado a superGMO

| # | Ciclo | Hoy | |
| --- | --- | --- | --- |
| 1 | Juego base | Correr y disparar en cooperativo | ✅ Dificultad probada solo con bots |
| 2 | Sesión | Un nivel, con experiencia y bandera | ✅ |
| 3 | Progresión | Experiencia y rango, pero el rango no abre nada | ⚠️ |
| 4 | Desbloqueo | 10 mundos en orden; cada uno da una mejora | ✅ |
| 5 | Social | Rescates y bonos para dos | ✅ |
| 6 | Regreso | Mejor tiempo del día en el entrenamiento | ⚠️ |
| 7 | Después del final | Nada después del nivel 50 | ❌ |
| 8 | Operación | No hay | ❌ |
| 9 | Monetización | Nada | ✅ |
| 10 | Escala | Un mundo es una entrada documentada en `docs/worlds.md` | ✅ |

Aquí **sí cabe el Rebirth**, porque es cooperativo:

1. **Que el rango sirva:** cada cierto número de rangos abre un aspecto o un título.
2. **Nueva vuelta**, al completar los 10 mundos. Se reinician los mundos y sus mejoras; se conservan rango, medallas y aspectos. Cada vuelta agrega una regla, como enemigos de un mundo en otro o peligros combinados, y +10 % de experiencia hasta +50 %.
3. **Nivel del día:** uno de los 50 con una regla especial, igual para todos.

Antes de eso va lo que ya pide su `ROADMAP.md`: probar con personas y confirmar que `PROGRESS_SECRET` está definido en el servidor publicado (ahí sigue pendiente). Sin esa llave, cada reinicio borra el progreso, y ninguna progresión sirve.

## 13. Orden recomendado

| Paso | Qué | Dónde |
| --- | --- | --- |
| 1 | Probar con personas y cruzar la puerta 1 | Quinto Asalto y superGMO |
| 2 | Medir regreso por grupos, sin identificar | manuGames |
| 3 | Resumen personal y retos del día | Quinto Asalto |
| 4 | Conectar al contrato de manuGames: apodo y aviso de partidas | Quinto Asalto y fightGMO |
| 5 | Maestría por arma, con progreso firmado | Quinto Asalto |
| 6 | Que los juegos externos den GMUs, con más cosas que comprar | manuGames |
| 7 | Nueva vuelta | superGMO |
| 8 | Progreso en la cuenta, con un PRD | Backend y manuGames |

Los pasos 1 y 2 van primero porque dicen si los demás valen la pena.

## 14. Por decidir

1. **Dónde vive este documento.** Está en Quinto Asalto, pero rige a todos los juegos. manuGames parece mejor lugar definitivo.
2. **Monetización.** Hoy las GMUs no se compran, por decisión escrita. Este framework la respeta; cambiarla con posibles menores requiere revisión legal.
3. **Clasificaciones.** Necesitan cuentas y suficiente gente; se dejan para la puerta 4.
