# myCoach como entrenador: análisis de NUA y plan

_Septiembre 2026. Complementa `ARCHITECTURE.md`._

## 1. Resumen

- **NUA** es un entrenador de IA (sobre todo de ciclismo) que funciona **por WhatsApp o Telegram**, lee Garmin, Wahoo, Strava, COROS, Polar e Intervals.icu, y cambia tu plan cada día. Cuesta **19,95 $/mes, o 12,50 $/mes pagando el año**, con 14 días de prueba. No tiene app ni gráficas: todo es conversación.
- Su ventaja no está en el modelo de IA. Está en tres cosas que ellos mismos dicen que a "Claude con un conector" le faltan: **escribe primero** (proactividad), **se acuerda de ti** (estado del atleta vivo) y **sigue un método** (no cambia de criterio cada vez que le preguntas).
- **Usar el Claude Pro o Free de cada usuario *dentro* de myCoach no está permitido.** Desde enero y febrero de 2026, Anthropic prohíbe que una app de terceros use el login o los tokens de los planes de consumo. **Lo que sí se puede es lo contrario:** myCoach es un **conector** que cada uno añade a *su* Claude (también en el plan Free, que admite 1 conector personalizado), y puede mostrar pantallas de myCoach dentro del chat (**MCP Apps**). Eso ya lo tenéis a medias con `app_leer` y `app_guardar`.
- **El mayor riesgo no es la IA, son los datos.** El login no oficial de Garmin se rompió en marzo de 2026. El programa oficial de desarrolladores de Garmin **no acepta solicitudes** desde septiembre de 2026. Desde junio de 2026, **Strava prohíbe meter sus datos en IA**. Para abrirlo al público hace falta otra fuente: Intervals.icu, Apple Health o Health Connect, o esperar a Garmin.
- **Propuesta:** un motor propio que **decide** (carga, plan, límites), con reglas y sin IA, y un LLM que **explica y negocia**. Encima, tres formas de usarlo: **sin IA** (gratis), **con tu Claude** (gratis, por el conector) y **myCoach Coach** (de pago, con nuestra IA, por Telegram o WhatsApp y proactivo). Precio de 5 a 7 €/mes: la mitad que NUA y multideporte de verdad.

---

## 2. Qué hace NUA exactamente

| Caso de uso | Cómo lo hace NUA |
|---|---|
| **Crear el plan con una conversación** | Sin descargar nada: le escribes tu objetivo, tu rutina y tus dispositivos, y te va preguntando. |
| **Ajustar el día a día** | "No puedo entrenar mañana, tengo cena" → mueve las series al jueves, retoca el viernes para llegar fresco al sábado y te da un consejo para la cena. |
| **Adaptarse a cómo estás** | Usa VFC, sueño y fatiga para rehacer la sesión en pocas horas si cambia tu estado. |
| **Medir tu nivel sin test** | Saca el FTP de la curva de potencia o de los umbrales de pulso. Si no hay potenciómetro, usa pulso, ritmo o sensación (RPE). |
| **Periodizar** | Temporada, semana y día, con puesta a punto para la carrera. Si cambia la fecha o te lesionas, rehace el plan. |
| **Varios deportes** | El núcleo es la bici, pero también cubre correr, nadar, fuerza y triatlón con **un único modelo de carga**. |
| **Comida** | Plan de comidas semanal ligado a los entrenamientos (dicen haber hecho más de 1.000). |
| **Analizar cada actividad** | Te la comenta sola y guarda el histórico para ver tu progresión. |
| **Motivar y hacerte cumplir** | Mensajes diarios según tu contexto. Dicen que se cumple el plan 3 veces más. |
| **Idiomas** | 7 u 8 idiomas, incluidos español y catalán, y detecta el tuyo solo. |
| **Escala** (lo que publican) | Más de 15 países, más de 500.000 entrenos creados y más de 5 millones de mensajes. Montan "más de 60 agentes especializados". |

**Lo que aprendieron** (lo cuentan los fundadores en Merkabici): su primera versión falló porque **quien decidía no era quien explicaba**, y las explicaciones no cuadraban con las decisiones. Hoy mezclan un algoritmo que da la estructura con IA que decide y explica, y todo en ciclo cerrado: planificar → observar → replanificar. Y lo más importante: *"si el deportista no entiende **por qué** cambia algo, deja de creer en el proceso"*.

**Puntos débiles** (competidores y reseñas):
- **Solo chat.** No hay dónde ver tu semana, tu forma o tu progresión. Ellos lo presentan como decisión, pero hay gente que quiere ver las cosas.
- **Caro** para quien no compite: de 150 a 240 $ al año.
- **La bici primero.** Correr, montaña o raquetas son secundarios. Esquí de montaña o pádel ni aparecen.
- **Depende de WhatsApp.** Desde el 15 de enero de 2026, Meta prohíbe los chatbots de IA "de propósito general". Un entrenador especializado sí se permite, pero es una dependencia más.

---

## 3. Casos de NUA: cómo está myCoach y cómo replicarlo

| Caso de NUA | Qué hay hoy en myCoach | Cómo replicarlo (y mejorarlo) |
|---|---|---|
| Plan conversacional | Onboarding con pasos y `generarSemana()` con reglas. Chat en el artifact (`sample`) con la herramienta `proponer_cambios`. | Onboarding que se puede **hablar o tocar**. El plan sale de un motor determinista y el LLM solo propone cambios dentro de sus límites (ya se hace con `validarPropuesta`). |
| Ajuste diario | Mover una sesión, límites por semana, aviso si la semana está sin plan. | **Replanificar solo** tras cada actividad o cambio de readiness, en un cron diario del Worker. Mensaje proactivo del tipo "he movido X porque Y". |
| Adaptación a VFC, sueño y readiness | Se leen (`garmin_dia`: sueño, VFC y readiness) y se aplica "nada intenso con readiness < 40". | Regla de semáforo para cada sesión (verde, ámbar, rojo) con **la razón en una frase**. Y aprender del usuario: si dice "estaba reventado", ajustar su umbral. |
| Nivel sin test | W/kg estimado por física de las subidas, test de 20 min, VO2máx y Endurance de Garmin. | Añadir la curva de potencia (si hay potenciómetro) y umbrales de pulso y ritmo por deporte a partir del historial. |
| Periodización | Objetivo por "modo" y semanas sueltas. | **Temporada**: fecha del objetivo, bloques de base, construcción, pico y descarga, y descarga cada 3 o 4 semanas. Motor en `packages/domain`. |
| Carga multideporte | Horas, zonas de pulso y resumen semanal. | **Un modelo de carga para todo** (TRIMP por pulso → forma, fatiga y frescura) que incluya el esquí de montaña, la montaña, el pádel y la fuerza. **Es vuestra ventaja**: NUA es de bici. |
| Comida | Cuartos del plato, foto con Claude y sin calorías. | Consejo **según la carga del día** ("mañana fondo de 3 h: cena con más hidratos") y avituallamiento para sesiones largas. Mantener la regla de no hablar de calorías. |
| Análisis de la actividad | Detalle, pueblos, rutas y zonas. | Un **comentario de 2 o 3 frases** tras cada actividad: ¿se cumplió lo previsto? ¿qué cambia? Lo manda el Worker cuando entra la actividad. |
| Memoria | Estado en `estado/app` (plan, comidas, objetivo) y notas. | Documento **`atleta/perfil`** con lesiones, preferencias, disponibilidad, días fijos, material, lo que no le gusta y el historial de decisiones con su porqué. Lo leen la web, tu Claude y el bot. |
| Proactividad | Ninguna: la app espera a que la abras. | Cron diario en el Worker → **Web Push (PWA)** y **Telegram**, y luego WhatsApp. Ver el apartado 5. |
| Mandar sesiones al reloj | Guardar recorridos en Garmin (`garmin_save_course`). | **Mandar entrenos estructurados** a Garmin por el conector (API no oficial, como los recorridos) o por Intervals.icu, que es socio oficial de Garmin. |
| Idiomas | Castellano. | Castellano primero, luego catalán e inglés. El LLM traduce solo, pero los textos de la app van a i18n. |

**Lo que NUA no tiene y myCoach sí:** una **app visual** (semana, forma, mapa), los **pueblos** como juego de exploración, **huecos reales de tu calendario** (iCal), **esquí de montaña, montaña y pádel**, comida **sin calorías** y **usar tu propio Claude sin pagar dos veces**.

---

## 4. "Con el Claude de cada uno": qué se puede y qué no

### Lo que NO se puede
- **"Entrar con Claude" en myCoach y gastar la cuota Pro o Free del usuario desde nuestra web o nuestro bot.** Anthropic lo prohíbe expresamente en sus condiciones desde febrero de 2026, y desde enero bloquea esos tokens en herramientas de terceros. Si lo intentamos, nos cierran el acceso y dejamos tirados a los usuarios. **Descartado.**

### Lo que SÍ se puede (y es gratis para nosotros)
1. **myCoach como conector de Claude.** Ya existe: el conector de Garmin con `app_leer` y `app_guardar`. Funciona en claude.ai, en escritorio y en el **móvil**, y en **todos los planes**. El Free admite **1 conector personalizado**, así que **tiene que ser uno solo**: Garmin y myCoach juntos, como ahora.
2. **MCP Apps.** El conector puede devolver **pantallas interactivas dentro del chat de Claude** (tarjeta de la semana, semáforo de hoy, botón "aceptar cambios"). Funciona en Free, Pro y Max, en web, escritorio y móvil. Así el usuario de Claude ve lo mismo que en la web, sin salir del chat.
3. **Artifact de Claude.** `npm run build:claude` ya hace una versión que usa `sample`, que gasta la cuota del propio usuario. Sirve para ti y para quien lo use dentro de Claude.
4. **Instrucciones del entrenador en el propio conector.** El conector trae sus propias instrucciones y el método va dentro de las herramientas (ver el apartado 6). Así tu Claude habla y decide como el entrenador de myCoach, no "a su manera".

### Los límites de este modo (hay que decirlos claro)
- **Claude no escribe primero.** Las tareas programadas y las Routines solo están en los planes de pago, y Pro tiene unas 5 ejecuciones al día. En Free no hay nada. **La proactividad la tiene que poner myCoach:** un aviso (push o Telegram) que diga "tu semana está lista" y abra la app o Claude con el encargo ya preparado.
- **Da más trabajo:** hay que añadir un conector personalizado a mano. Sirve para gente técnica y amigos. Para el público general es una barrera.
- **Quien más lo aprovecha es quien ya paga Claude Pro.** Es un buen gancho ("no pagues dos veces") y un diferenciador, pero **no puede ser la única forma de tener IA**.

### Conclusión: tres modos, un solo motor
| Modo | IA | Coste para el usuario | Coste para nosotros | Para quién |
|---|---|---|---|---|
| **Sin IA** | Reglas: plan, semáforo, avisos, balance | 0 € | Casi 0 | Todos. El núcleo tiene que gustar por sí solo. |
| **Con tu Claude** | Tu Claude con el conector y las MCP Apps | 0 € (ya pagas Claude o usas Free) | 0 € | Tú, amigos técnicos, usuarios de Claude |
| **myCoach Coach** | Nuestra IA (API de Anthropic), proactiva, por Telegram, WhatsApp y dentro de la app | 5–7 €/mes | ~1–3 €/mes (ver abajo) | Público general |
| _(opcional)_ Clave propia | Tu clave de la API | Lo que gastes | 0 € | Frikis. Lo hacen otras apps (ICU Coach). |

**Cuánto nos costaría la IA en el modo de pago** (precios de la API a septiembre de 2026: Sonnet 5.5 a 2 $ entrada y 10 $ salida por millón de tokens, con lecturas de caché a 0,20 $; Haiku 4.5 a 1 $ y 5 $):
- Mensaje típico: unos 8.000 tokens de contexto en caché (perfil, semana y método), 500 nuevos y 400 de respuesta ≈ **0,007 $ con Sonnet 5.5**.
- Mensaje proactivo diario (resumen de la mañana y comentario de la actividad): unos 2 al día ≈ 0,4–0,6 $/mes.
- Usuario normal (unos 3 mensajes al día más los proactivos) ≈ **1–1,5 $/mes**. Usuario muy activo (unos 10 al día) ≈ 3 $/mes.
- A **5–7 €/mes** el margen es bueno aunque se sume Stripe (~0,30 € + 1,5 %) y WhatsApp (0,0166 € por mensaje proactivo de utilidad en España; las respuestas dentro de las 24 h son gratis). Hay que ponerle **tope de uso** para que un usuario no se coma el margen.
- Truco de coste: **el motor decide y el LLM solo escribe.** Los mensajes proactivos pueden salir de plantillas con datos y usar el LLM solo cuando aportan algo, o ir por Batch API (-50 %) la noche anterior.

---

## 5. El canal: cómo te habla el entrenador

| Canal | Pros | Contras | Cuándo |
|---|---|---|---|
| **Web Push (PWA)** | Gratis, ya tenemos PWA y service worker | En iOS solo con la PWA instalada; es un aviso, no una conversación | **Fase 1** |
| **Telegram** | Bot gratis, sin aprobación, API muy simple, texto y fotos (comidas) | Menos gente lo usa en España | **Fase 1–2** (tú y tus amigos) |
| **WhatsApp** | Todo el mundo lo usa; es lo que da fuerza a NUA | Cuenta de empresa, verificación en Meta, plantillas aprobadas, 0,0166 € por mensaje proactivo y la regla contra chatbots genéricos (el nuestro es especializado, así que se permite) | **Fase 3** |
| **Chat dentro de la app** | Control total, UI rica (proponer y aceptar cambios) | Hay que abrir la app | Siempre (modo de pago) |
| **Tu Claude** | Gratis, potente | No es proactivo | Siempre (modo Claude) |

**Recomendación:** no copiar el "solo chat" de NUA. **La app es donde se ve y se decide; el chat es donde se avisa y se habla.** Cada mensaje proactivo lleva un enlace a la pantalla exacta: "Tu semana está lista → [Ver y aceptar]".

---

## 6. Cómo habla myCoach (voz y método)

### Arquitectura: "el motor decide y el LLM explica"
Es la lección de NUA, y **vuestro código ya va por ahí** (`proponer_cambios` + `validarPropuesta` + topes):
1. **El motor determinista** (`packages/domain`) calcula la carga, la frescura, el semáforo del día, el plan de la semana y los límites. Siempre da el mismo resultado con los mismos datos.
2. **Las herramientas del coach** (en el conector, las usan tu Claude, el bot y la web): `coach_hoy`, `coach_semana`, `coach_proponer(cambios)` (el motor valida y devuelve la versión corregida y el porqué), `coach_registrar(sensacion|comida|lesion|disponibilidad)` y `coach_perfil`.
3. **El LLM** traduce, negocia y explica. **Nunca inventa una sesión fuera del motor.** Si el usuario insiste en algo contra las reglas, lo dice claro ("puedo, pero te lo desaconsejo por X").

Así da igual que hables con tu Claude o con el nuestro: **el método es el mismo** y se acaba la queja de "cada respuesta sigue una lógica distinta".

### Personalidad
- **Un compañero que sabe**, no un sargento ni un animador. Tutea, en castellano de España y con frases cortas.
- **Siempre el porqué, en una frase.** "Hoy suave: dormiste 5 h y la VFC está baja."
- **Da la respuesta, no un abanico de opciones.** Si hay alternativa, una sola: "Si te ves bien, alarga 20 min."
- **Confirma antes de tocar el plan** y avisa de lo que hizo solo ("He movido la fuerza al jueves porque el martes tienes reunión hasta las 20:00").
- **Honesto con los datos:** dice si una cifra es estimada ("tu W/kg es estimado; con el test de 20 min lo afino").
- **Sin calorías ni culpa con la comida:** cuartos de plato y ajustes según la carga del día.
- **Seguridad:** si hay dolor, lesión o síntomas raros, bajar la carga y recomendar un profesional. Nunca diagnostica.
- **Poco y bien:** máximo 1 o 2 mensajes proactivos al día y un modo silencio. Mejor echarle de menos que hartarse.

### Los mensajes clave (borradores)
- **Domingo por la tarde, la semana:** "Semana lista: 7 h 30. Martes series de bici, jueves fuerza y sábado fondo de 3 h hacia Vic. El miércoles lo dejo libre, que tienes la cena. [Ver y aceptar]"
- **Por la mañana, el semáforo:** "🟢 Hoy toca tempo 60 min. Dormiste bien y la VFC está normal. Sal antes de las 8:30, que luego tienes reuniones."
- **Tras la actividad:** "Fondo hecho: 2 h 50 y 85 % en zona suave, como tocaba. Pueblo nuevo: Collsuspina (el 214). Mañana descanso de verdad."
- **Si algo cambia:** "Readiness 32 y has dormido mal. Cambio las series de hoy por 45 min suaves y las paso al jueves. ¿Te va bien?"
- **Comida:** "Mañana fondo largo: esta noche medio plato de hidratos. Para la salida, 60 g por hora a partir de la primera hora."
- **Revisión del domingo:** "Semana: 6 h 40 de 7 h 30 (89 %). Tu frescura sube; la próxima semana toca descarga."

---

## 7. Plan por fases

### Fase 1: la app perfecta para ti (4–6 semanas)
Objetivo: que la uses cada día sin tener que pensar en ella.
1. **Motor de dominio** en `packages/domain` (ya estaba previsto en `ARCHITECTURE.md`), con tests:
   - carga TRIMP multideporte → forma, fatiga y frescura, y semáforo del día;
   - plan semanal y temporada (objetivo con fecha, bloques y descargas) respetando los huecos del calendario;
   - replanificación: sesión perdida, readiness bajo o actividad no planificada.
2. **Perfil del atleta** (`atleta/perfil`) y **registro de decisiones** (qué cambió y por qué).
3. **Herramientas `coach_*`** en el conector (`apps/conector`) e **instrucciones del entrenador** en el conector.
4. **Cron diario del Worker** (Cron Triggers): sincroniza Garmin, calcula y deja preparado el resumen del día. **Web Push** con el aviso de la mañana y el de "semana lista".
5. **Bot de Telegram solo para ti**, en modo "tu Claude"; o, para probar ya la voz, con una clave de API tuya y un tope de gasto de pocos euros al mes.
6. **Mandar entrenos estructurados a Garmin** (como `garmin_save_course`, con la API no oficial).
7. Medir: % de sesiones hechas, días que abres la app y cuántas veces el entrenador acierta o lo corriges.

### Fase 2: amigos (5–20 personas, 2–3 meses)
Objetivo: que funcione sin ti delante y aprender qué enamora.
1. **Multiusuario sólido:** tokens de Garmin cifrados en KV, borrado de cuenta, exportar tus datos y límites de uso por usuario.
2. **Onboarding en 3 minutos**, hablado o tocando: deportes, objetivo, disponibilidad, calendario y lesiones.
3. **Segunda fuente de datos: Intervals.icu** (socio oficial de Garmin, con API por clave personal u OAuth). Quita el riesgo del login de Garmin y trae COROS, Polar, Wahoo y Suunto.
4. **Telegram para todos** y **MCP App** (pantallas de myCoach dentro de Claude) para quien use Claude.
5. **Evals del entrenador:** 30–50 situaciones reales (lesión, semana imposible, readiness bajo, viaje) para comprobar que el motor y la voz responden bien antes de cada cambio.
6. **Feedback en la app** (ya existe el panel `?proto`): una pregunta semanal, "¿te ha ayudado esta semana?".
7. **Sin cobrar.** Solo medir: ¿vuelven a las 4 semanas? ¿lo recomiendan?

### Fase 3: público (cuando la fase 2 retenga más del 40 % a las 8 semanas)
1. **Datos legales:** Intervals.icu + **Apple Health / Health Connect** (app con Capacitor) + subir archivos FIT. Pedir el **Garmin Connect Developer Program** cuando vuelva a abrir. **No abrir al público** con la API no oficial de Garmin.
2. **Cumplimiento:** RGPD art. 9 (datos de salud), consentimiento explícito, evaluación de impacto (DPIA), política de privacidad, aviso de que no es consejo médico y datos alojados en la UE.
3. **Suscripción** (Stripe o las tiendas): gratis (sin IA) / Claude (gratis) / **Coach 5–7 €/mes** o ~50 €/año, con 14 días de prueba **sin tarjeta** (como NUA).
4. **WhatsApp** como canal de pago (cuenta de empresa + plantillas de "semana lista", "resumen del día" y "actividad analizada").
5. **Apps en las tiendas** con Capacitor: push nativo, cámara para las comidas, HealthKit.
6. **Marca y comunidad:** comprobar que el nombre está libre, clubs (retos de pueblos por grupos) y compartir el mapa de pueblos (es viral).
7. **Idiomas:** catalán e inglés.

---

## 8. Riesgos principales

| Riesgo | Probabilidad | Mitigación |
|---|---|---|
| Garmin rompe o bloquea la API no oficial | **Alta** (ya pasó en marzo de 2026) | Intervals.icu y Health como alternativas; que el motor no dependa de la fuente. |
| Garmin no reabre el programa de desarrolladores, o lo reabre con restricciones para IA | Media | Intervals.icu (socio oficial) y Health. No construir el negocio sobre Garmin directo. |
| Strava | Ya pasó: su API prohíbe la IA desde junio de 2026 | **No usar Strava** como fuente para la IA. |
| Anthropic cambia las condiciones de los conectores | Baja | El modo "Tu Claude" es un extra. El núcleo funciona sin IA y el de pago usa la API oficial. |
| Meta endurece la política de WhatsApp | Media | Telegram, push y app como canales principales. |
| Mal consejo → lesión | Media | El motor tiene límites fijos, avisos de seguridad y evals. El LLM no decide solo. |
| Coste de la IA descontrolado | Baja | Tope por usuario, caché, plantillas y Batch API. |

---

## 9. Decisiones tomadas (29 de septiembre)
1. **Deportes que planifica el entrenador:** solo los que se miden con pulso, ritmo, potencia o cadencia. Se empieza con **bici (carretera, gravel, MTB, rodillo), correr (asfalto y trail) y skimo**, más **fuerza como complemento**. Después, natación. El esquí de pista, el pádel o la montaña **cuentan como carga** (cansan igual), pero no se planifican.
2. **Sin Telegram ni bot proactivo** por ahora. Se habla dentro de la app o dentro de Claude. Los avisos llegarán más adelante como **push de la PWA**.
3. **Amigos: se mantiene el login no oficial de Garmin.** Intervals.icu queda como plan B si Garmin lo rompe, y como vía para abrirlo al público.
4. **Nombre del entrenador configurable**, por defecto "myCoach": en Ajustes o diciéndoselo a Claude. Se guarda en `atleta/perfil`.
5. **Un solo bloque en Hoy**: el semáforo junto con los datos que lo explican (lo que antes era "Cómo estás hoy").
6. **Siguiente gran pieza: myCoach dentro de Claude** con MCP Apps (pantallas interactivas servidas por el conector).
7. **Cuenta propia de myCoach; Garmin es una fuente que se vincula.** Entras en myCoach (y conectas tu Claude) con email y contraseña de myCoach. Garmin e Intervals.icu se vinculan en Ajustes › Conexiones. Motivo: Garmin empezó a pedir captcha al login desde nuestro servidor y eso dejaba sin poder reconectar Claude. Así solo falla la fuente, no la app ni Claude, y el día que haya API oficial de Garmin solo cambia cómo se vincula. Más adelante: passkeys y "Entrar con Google".

### Decisiones del 4 de octubre: todo lo de Garmin, en el motor
8. **El entrenador usa todo lo que Garmin calcula y ayuda a decidir.** En el semáforo entran tres señales nuevas, leves (suman 1):
   - la carga de 7 días de Garmin por encima de su franja óptima (o el ratio aguda/crónica "muy alto");
   - el estado de entreno "sobrecargado" o "en sobreesfuerzo";
   - el estrés medio de ayer por encima de 50.
   Son otro modelo distinto de la frescura (TSB), por eso suman aparte. `coach_semana` avisa de qué tipo de trabajo falta según el Load Focus y de si la carga se sale de la franja.
9. **Sin datos de descanso, no se enseñan huecos.** Si en dos semanas no llega sueño, VFC ni pulso (solo un Edge):
   - el semáforo decide con la carga y con lo que el usuario cuente;
   - la app y Claude le preguntan cómo se encuentra.
10. **Claude no está ciego:** lo que myCoach no tenga se pide a Garmin con `garmin_api` (solo lectura, con catálogo). Ver `docs/GARMIN-API.md`.
11. **Las skills se quedan como la capa de criterio** (4 de octubre). Cómo analizar, cómo diseñar una sesión, la nutrición, el tono y el onboarding son criterio y no se pueden convertir en reglas del conector. El conector se queda con lo que es regla o dato: validar, preguntar lo que falta en el perfil y guardar preferencias. Retirar una skill necesita una decisión aparte, con pruebas de conversaciones reales.

12. **Conocer a la persona antes de recomendar** (4 de octubre).
   - El perfil guarda el tono (`entrenador.tono`: estilo, humor de 0 a 3 y emojis), la experiencia por deporte y lo que no le gusta (`no_le_gusta`: ejercicio, motivo y alternativa).
   - `coach_perfil` devuelve lo que falta por saber, por orden (`por_conocer`): tono, objetivo, tiempo, molestias, experiencia y material. `coach_hoy` devuelve solo la siguiente pregunta, para hacerla una por conversación.
   - `entrenos` no deja proponer fuerza nueva sin saber el nivel, el material, las molestias y el tiempo (`antes_de_proponer`).
   - Si algo no le gusta, no se quita sin más: se pregunta por qué, se explica para qué sirve y se ofrecen dos alternativas. Si es porque duele, es un dolor.
   - La skill `primeros-pasos` lleva el criterio de cómo hacerlo; el conector, qué falta y dónde se guarda.
13. **Las instrucciones del conector, por debajo de 4.096 caracteres** (Claude corta a partir de ahí). Lo importante va primero (voz, tirar de la persona, preguntar antes de recomendar, método) y lo de cada herramienta, en su descripción. Un test vigila que no vuelvan a crecer y que no se pierda ninguna regla.

### Decisiones del 5 de octubre: myLuv ve los entrenos planificados, sin detalle

- myLuv (la app de pareja) se vincula con OAuth pidiendo `scope=plan:leer`. Ese token solo abre `GET /compartido/plan`: día, deporte, tipo y minutos. Ni descripción de la sesión, ni salud, ni sueño, ni peso, ni comida.
- Un token con ese permiso no abre `/mcp`, `/cuenta` ni la app. Sin permiso (o con otro), el OAuth es el de siempre: Claude entra igual que antes.
- No es una herramienta MCP: el conector no gana ninguna herramienta y nadie ve nada de myLuv.

### Decisiones del 5 de octubre: plan de comidas
14. **Plan semanal de comidas, como el de entrenos.** Cambia la decisión del 4 de octubre ("sin plan semanal por ahora"), a petición del usuario. Se hace todo lo de la fase "Comidas I" de `docs/PROPUESTA-AGENDA-COMIDA-HOGAR.md` **menos la base de datos de alimentos** (CIQUAL/BEDCA): los nutrientes de un plato los estima Claude o los da el usuario, y lo que no se sabe queda como **desconocido**, nunca inventado.
    - El motor (conector) pone la carga de cada día a partir del plan de entrenos y el **código de hidrato** de cada comida: alto el día duro (2 h o más, o series), medio el moderado (1 h o más), bajo el suave; la cena de la víspera de un día duro, alta; la merienda, un punto por debajo. En cuartos de plato, sin calorías.
    - Herramientas: `comida_plan` (la semana, con `lista_compra`), `comida_proponer` (sin guardar por defecto; guarda con su sí), `comida_platos`, `comida_plato_guardar`. `comida_registrar` acepta `plato_id`, `del_plan` y `guardar_como_plato`. El perfil gana `nutricion` (alergias, no_gustos, gustos, tiempo_min, para_cuantos, quien_cocina, tupper).
    - Reglas: una alergia o algo que no le gusta **no se guarda**; si un plato no dice lo que lleva y hay alergias, se avisa para confirmarlo. Avisos: hidrato fuera del código, mismo plato en menos de tres días (las sobras de tupper al día siguiente, no), menos de 2 legumbres o 2 pescados con la semana casi planeada, y comidas que caen fuera de casa según la agenda.
    - Web: en Comer, "Menús de esta semana" (y la que viene) con la hoja de cada día y la lista de la compra; en Hoy, "Tu día" enseña lo previsto y el hidrato del motor. Los menús los propone tu Claude.

### Decisiones del 6 de octubre: el conector, también en ChatGPT
15. **El conector funciona en cualquier cliente MCP, no solo en Claude.** `server/discover` (MCP 2026-07-28) no se implementa y contesta -32601, como antes del 29 de septiembre: así Claude y ChatGPT van por `initialize`. Motivo: contestarlo anunciando solo versiones viejas hacía que ChatGPT se parara tras el login sin ver las herramientas; anunciar 2026-07-28 hacía que Claude rechazara las respuestas. Se vuelve a implementar cuando el servidor cumpla 2026-07-28 entero y se pruebe en los dos.

### Decisiones del 8 de octubre: Insights
16. **La pestaña Progreso pasa a llamarse Insights**, a petición del usuario (el nombre en inglés lo eligió él; la clave interna sigue siendo `progreso`, así `mycoach_abrir` no cambia). Responde a "¿dónde estoy y cómo voy?":
    - **Un solo selector de periodo** (4 semanas, 3 meses, 6 meses, 1 año) para toda la pestaña. No hay tarjetas de "antes → ahora": se enseñan los números del periodo y las gráficas.
    - **General:** arriba, "Dónde estás", las notas de 1 a 10 que ya existían (VO2máx, Endurance, subida en bici, volumen, equilibrio) en una barra con las marcas de aficionado medio (5) y fuerte (7), para compararse con otra gente; después, la evolución de Endurance Score, VO2máx y Hill Score (semanal, de `garmin_forma`), las horas por semana de todos los deportes, el peso, la frescura y la carga.
    - **El peso se mueve de Comer a Insights** (un dato, un sitio); Comer deja un enlace.
    - **Por deporte:** "Tus números" por terreno (llano, subida y bajada: velocidad o ritmo, pulso, metros por latido, VAM, W/kg estimados en bici); arriba, las gráficas fáciles (velocidad en llano, VAM, horas por semana); en "Para profundizar", plegado, lo de los frikis: eficiencia (metros por latido, la idea del EF de Intervals.icu sin potenciómetro), velocidad frente a pulso, desacople (Friel), mejor pulso sostenido 5/20/60 min, bajadas, disciplina en los fondos, zonas y la misma ruta.
    - **La bajada se enseña pero no se puntúa:** depende de la pendiente, el tráfico y la técnica, no de la forma.
    - **Sin "Forma bici" combinado todavía.** No se ha encontrado literatura que valide la velocidad a pulso fijo sin potenciómetro; antes de puntuarla hay que probarla con el histórico (o con GoldenCheetah OpenData). Intervals.icu no está conectado, así que todo sale de Garmin.
17. **El conector calcula el terreno de toda la salida** (`garmin_activity_detail` → `analisis.por_terreno`): tramos de 500 m, llano por debajo del 1,5 %, subida desde el 3 % y bajada desde el −3 %, medias por tiempo; y `analisis.bajadas`, con las mismas reglas que las subidas. Antes solo se medía el puerto más largo, y en salidas rompepiernas no salía ninguna subida. La web guarda el detalle del último año de bici, carrera y skimo (antes, 60 días) y vuelve a pedir el que se guardó con la versión anterior, de 15 en 15 por sincronización.

18. **Velocidad según la pendiente.** El conector suma cada salida por pendiente en tramos de 2 puntos (`por_terreno.por_pendiente`, de −10 % a +12 %) y Insights dibuja la curva del periodo frente a la del periodo anterior, con una frase: "en llano, un X % más rápido; en subida, un Y %", a igual pendiente. Es la comparación más limpia sin potenciómetro, porque no depende de haber hecho rutas más llanas o más duras.
19. **Lo que dicen los estudios y los datos (8 de octubre).**
    - Literatura: el índice pulso-velocidad en carrera (Vesterinen y otros, 2014) sigue la mejora de forma con correlaciones moderadas (r = 0,43-0,61), medido en llano y en carrera continua. El modelo físico de potencia en bici (Martin y otros, 1998) acierta mucho (R² = 0,97) con viento, aerodinámica y rozamiento medidos; sin ellos, el error lo ponen esos supuestos, sobre todo en llano. El factor de eficiencia (EF) es una convención de entrenadores sin validación publicada.
    - Con las 16 salidas de bici del usuario (junio a octubre): a igual pulso, la velocidad en llano sube 1,2 km/h al mes en los fondos (±1,1, al límite de lo significativo); de una salida a otra el ruido es de 1,2-2 km/h; en la misma ruta repetida, los metros por latido salen casi iguales (3,32 y 3,31) aunque cambie la intensidad; el desacople fuera de salidas constantes da cifras sin sentido (de −15 % a +18 %).
    - Decisión: la eficiencia y el desacople solo se enseñan con fondos; los vatios por kilo, solo en subida; y no hay nota "Forma bici" hasta tener más histórico o validarla con datos de potencia (GoldenCheetah OpenData, bloqueado ahora por la red del entorno: hay que permitir `api.osf.io` y `files.osf.io`).
    - Intervals.icu (conectado el 8 de octubre) no trae viento ni potencia para este usuario: sin potenciómetro aporta lo mismo que Garmin (curva de pulso, carga, metros por latido). El viento sí sale de Garmin (`/activity-service/activity/{id}/weather`), pero de una estación al empezar, sin dirección respecto a la ruta (y en la Cerdanya, la de Perpiñán).
    - Con viento y temperatura en el modelo, el ruido baja (de 2,0 a 1,7 km/h), pero la temperatura va de la mano del calendario (verano caluroso, otoño fresco: r = −0,68) y la "mejora" a igual pulso deja de distinguirse (−0,05 ± 1,5 km/h al mes). Con estos datos no se puede separar "he mejorado" de "hace menos calor". Por eso la temperatura de cada salida sale en los detalles de las gráficas de llano y eficiencia.
20. **Este cambio va directo a `main`** cuando el usuario lo dé por bueno, sin pasar por `mycoach-pruebas` (lo pidió él).
21. **Insights, segunda vuelta (9 de octubre).**
    - **Quién calcula qué:** el conector calcula cada actividad (terreno, pendiente, ritmo ajustado, VAM sostenida) cuando la app la pide al sincronizar; la web solo suma por periodo y dibuja. Claude no interviene ni gasta tokens en eso.
    - **Métricas por deporte** (research): carrera, ritmo ajustado a pendiente con el coste de Minetti y otros (2002), fiable entre −10 % y +10 %, y metros por latido sobre ese ritmo (la idea del índice pulso-velocidad de Vesterinen y otros, 2014). Skimo, lo que explica el rendimiento en los estudios es el VO2máx y el umbral (r = 0,7-0,9): sin laboratorio se mide con la VAM de subida, la mejor VAM sostenida de 10, 20 y 60 min, el desnivel por 100 latidos y el desnivel por semana. La bajada en skimo no se mide.
    - **General sin cosas de un deporte:** "Dónde estás" y la nota general ya no usan la subida en bici (la nota general pasa a ser motor, fondo, volumen y equilibrio para todo el mundo).
    - **Gráficas por actividad:** puntos, recta de tendencia y la media del periodo, que es la misma cifra que la tabla. Se quita la "media de las 3 últimas", que no cuadraba con la tabla.
    - **Ejes con unidad** en todas las gráficas; el ritmo de carrera se dibuja en min/km con marcas redondas.
    - **Filtros:** deporte con botones (cambia la pantalla) y periodo con un desplegable discreto al lado; antes eran dos filas de botones iguales.
    - **Peso a mano** en Insights → Peso → "Apuntar peso": se enseña lo que se guardará y se sube a Garmin con `peso_registrar` (la web ya puede llamarla). Para borrar un error, en Garmin Connect.

22. **Medidas corporales (9 de octubre).** Pecho, cintura, cadera, brazo derecho e izquierdo (cm), entrepierna (cm) y talla de pie (EU). Garmin no guarda perímetros, así que viven en myCoach (`cuerpo/medidas`), un registro por día con solo lo que se midió. Herramientas `medidas` y `medidas_registrar` (vista previa sin confirm, como el resto de escrituras); la web las puede llamar. En Insights → General, junto al peso: cada perímetro con su cifra, su cambio en el periodo y una gráfica; entrepierna y pie, en una línea (casi no cambian). Sin juicios: número y cambio, nunca "bien" o "mal". Cuesta unos 300 tokens más por conversación con Claude (dos herramientas más en la lista).

23. **Avisos (Web Push), 9 de octubre.** Cambia lo que estaba "sin decidir" (notificaciones push), a petición del usuario. Solo en la web instalada o abierta en el navegador (en Claude no hay avisos). En iPhone, solo con la app en la pantalla de inicio (iOS 16.4+).
    - **Tres avisos, ninguno pregunta a Garmin:** cada mañana el semáforo del día (el cron de las 5:30 UTC, que ya existía); el domingo a las 17:00 UTC (19 h en verano, 18 h en invierno), si la semana que viene no tiene plan o no tiene menús. Cada uno se puede apagar.
    - **Descartado:** el aviso de actividad nueva. Garmin no avisa a apps como esta y habría que preguntarle cada pocos minutos; el usuario no quiere gastar llamadas.
    - **Cómo va:** push sin contenido firmado con VAPID (las claves las crea el conector la primera vez y se guardan en el KV); el aviso queda en `aviso:<id>` dos días y el service worker lo lee en `/avisos/<id>` (el id es el hash del endpoint). Solo se manda a servicios de push conocidos (Google, Mozilla, Apple, Microsoft). Herramientas `avisos` y `avisos_guardar`, solo para la app (Claude no las ve).
    - **Instalar:** botón "Instalar myCoach" en Ajustes cuando Chrome lo ofrece; iconos PNG para Android e iPhone.

24. **Análisis de cada salida, 10 de octubre.** Lo que calcula el conector (cada actividad) y lo que concluye Claude se juntan en la pantalla de la actividad.
    - **`salida_guardar`** (por fin; estaba en `PLAN-V1.md` sin hacer): resumen de 1-3 frases, hidratos, agua y sodio por hora, RPE, sensaciones y qué cambiar la próxima vez, en `salidas/analisis`. Claude lo relee en `garmin_activity_detail` (`analisis_entrenador`). La skill `analista` la llama siempre al cerrar.
    - **Pantalla de actividad:** "Lo que dijo tu entrenador" (o "Analizar con Claude" si aún no está), "Por terreno" con el tiempo en llano, ondulado, subida y bajada, la tabla con tu media de los 3 meses anteriores y la velocidad según la pendiente frente a tu curva, y "Esfuerzos" (VAM y pulso sostenidos, desacople si fue un fondo, stamina y temperatura).
    - **Insights:** "Durabilidad y combustible" deja de estar pendiente: hidrato por hora frente a la stamina al acabar, en salidas de 90 min o más.
    - **Arreglos del análisis:** las subidas tras un tramo ondulado se perdían (el inicio quedaba antes de tiempo y la media bajaba del 3 %); ahora el pie del puerto se busca bien. Y "ondulado" (1,5-3 %) entra en el reparto, así el tiempo por terreno suma la salida entera. El desnivel sale del barómetro suavizado: en una salida real, el reparto por pendiente da unos 860 m de 1.061 m de Garmin.
    - El detalle de cada actividad se vuelve a pedir una vez (versión 4), de 15 en 15 al sincronizar o al abrir una actividad.

25. **Comparar actividades a elección, 10 de octubre.** En Insights, por deporte, "Comparar actividades": eliges hasta 3 del periodo (por defecto, la misma ruta repetida si la hay; si no, las dos últimas) y salen lado a lado (por terreno, esfuerzos, stamina, temperatura, con "↑ mejor" por fila) y su velocidad según la pendiente con trazos distintos. Sustituye a "Misma ruta", que elegía la app sola. Desde la lista se abre cualquier actividad del periodo (hasta un año atrás).
26. **Resumen de actividad completo y récords, 10 de octubre.** Por terreno, todas las filas traen lo mismo (velocidad, pendiente, pulso y lo que rinde cada latido). Lo último cambia según quién manda: metros por latido en llano y ondulado (el aire), metros de desnivel por 100 latidos en subida (la gravedad; km/h por latido solo diría lo empinada que era) y nada en bajada (no depende de la forma). Los vatios estimados por latido en todo terreno se descartan: en llano necesitan resistencia al aire y viento, que no tenemos. La actividad suma perfil con las subidas numeradas y el pulso debajo (dos gráficas alineadas, no una con dos ejes), todas las subidas (sustituye a "Lo mejor de la salida"), pulso según la pendiente frente a tu media de 3 meses (sin decir "mejoras" hasta medir cuánto varía entre salidas iguales), tiempo en movimiento y parado, velocidad media y máxima, efecto de Garmin, rampa más dura en 200 m y agua perdida estimada. En Insights, por deporte, "Tus récords" de siempre (distancia, tiempo, desnivel, velocidad máxima o ritmo en carrera, rampa, subida más grande, VAM 20 min, calor); cada uno abre su clasificación y desde ahí la actividad.
27. **El pulso a igual pendiente se compara con salidas parecidas, 10 de octubre.** Medido con 15 salidas en bici (jun-oct 2026): a la misma pendiente el pulso varía ±7-12 ppm entre salidas y sigue sobre todo a lo fuerte que vas (r = 0,82 con el pulso medio de la salida; en las duras, +6 ppm en llano y +16 al 4 % sin ir más rápido). Por eso en la actividad se compara solo con salidas del mismo tipo (suaves o duras) de los 6 meses anteriores, en pendientes con 3 o más, y solo se dice "más" o "menos" si la diferencia pasa de 10 ppm; si no, "dentro de lo normal". Para saber si mejoras manda la tendencia de metros por latido en salidas suaves ("¿Mejoras?", arriba en Insights), que solo habla de cambio con 6 salidas suaves en 6 semanas o más y más de un 5 % en el periodo.
    - El reanálisis de las actividades viejas va de 30 en 30 por sincronización (antes 15): las mismas llamadas a Garmin, en la mitad de actualizaciones.
    - `garmin_api` trae las listas grandes por trozos (`desde`, `cantidad`): ya no hay datos de Garmin fuera de alcance por tamaño.
28. **Rodillo aparte en Insights, 30 de octubre.** A petición del usuario, que va a tener potenciómetro en el rodillo. Insights gana la pestaña **Rodillo**, al lado de Bici, solo si hay sesiones en interior en el último año; **Bici pasa a ser solo lo de fuera** (sus totales, gráficas, comparar y récords dejan de contar el rodillo). Para el plan, la carga y General el rodillo sigue siendo bici.
    - El usuario aún no sabe con qué grabará (Zwift, MyWhoosh, la app de Elite, el reloj o el ciclocomputador), así que se cubren todos. Cuenta como rodillo: `indoor_cycling` (el reloj y el ciclocomputador en modo interior), `virtual_ride` (Zwift y MyWhoosh), cualquier bici sin trazado GPS (`gps: false` en la lista de `garmin_activities`, de `hasPolyline`; por si una app la sube como `cycling`) y cualquier bici con menos de 1 km (la estática del gimnasio). En rodillo el conector no calcula terreno aunque haya distancia: en Zwift y MyWhoosh la velocidad y el desnivel son inventados.
    - El conector analiza las sesiones sin distancia por tiempo (antes, sin "tiempo en movimiento", se perdían el pulso y sus zonas) y, si hay potencia (dentro o fuera), da `analisis.potencia`: media y normalizada, mejores vatios de 1, 5, 20 y 60 min (sin 5 s: las series llegan cada pocos segundos), FTP estimado (95 % de 20 min), vatios por latido, desacople potencia-pulso y minutos por cubos de 20 W.
    - La pestaña enseña: dentro frente a fuera solo en lo comparable (horas, pulso medio y carga de Garmin por hora; nunca velocidad ni km), "¿Mejoras? Vatios por latido" en sesiones suaves (la misma regla: 6 sesiones en 6 semanas y más de un 5 %), la curva de potencia frente al periodo anterior con el FTP estimado y el de Garmin, horas por semana y, en "Para profundizar", desacople en fondos de 40 min o más, tiempo en zonas de Coggan (con el FTP de Garmin o, si no, el estimado) y el pulso de cada sesión. Sin potencia, lo dice y enseña lo de pulso.
    - Solo se vuelven a pedir a Garmin los detalles de las sesiones de rodillo (versión 6 del detalle); el resto vale con el que ya hay.
    - Comprobado con la sesión real del 23 de octubre (45 min, Garmin: media 119 W, normalizada 125, mejores 20 min 131,7). La potencia se pasa a una rejilla de 1 s (las series llegan irregulares) y las pausas de más de 30 s se quitan, como hace Garmin. Con las series de esa sesión (una muestra cada 14 s) sale media 120, normalizada 128 y 20 min 136; por eso, cuando Garmin da la media, la normalizada y los mejores 20 min, mandan sus cifras y el conector solo calcula el resto (1, 5 y 60 min, desacople, cubos).
    - El "FTP estimado" (95 % de los mejores 20 min) solo se enseña si esos 20 min fueron a tope: con FTP de Garmin, si llega al 90 % de él; sin él, si salen de una sesión de tempo o intensa. Si no, se dice que hace falta un test o una sesión de umbral (la del 23 era suave: daba 125 W frente a los 220 de Garmin). Las zonas usan el FTP de Garmin o, si no, el estimado válido.
29. **Entrenos a Intervals.icu (y de ahí a Zwift o MyWhoosh), 11 de noviembre.** A petición del usuario, que usa Zwift en el rodillo. Cambia lo acordado de que myCoach solo escribe en Garmin: ahora también escribe en el calendario de Intervals.icu, con vista previa y su sí, igual que en Garmin.
    - Herramienta `entreno_enviar_intervals` (un entreno de bici o correr ya guardado + fecha) y botón "Enviar a Intervals" junto a "Enviar al reloj" en el día del plan y en Tus entrenos, solo si Intervals.icu está conectado. Claude también la ve (unos 200 tokens más por conversación).
    - Va en el formato de texto de Intervals (`- Serie 10m 195-210w`, bloques `3x`). En bici se marca de interior (`indoor`), que es lo que Zwift exige; Intervals la sube a Zwift (y, según su foro, a MyWhoosh) en los 7 días antes. El pulso en ppm se escribe en % del umbral de Intervals; lo que Intervals no tiene (hasta pulsar vuelta, velocidad) se avisa en la vista previa. Se guarda el id del evento y volver a mandarlo actualiza ese mismo: la búsqueda por `external_id` no vale con una clave personal.
    - El FTP estimado de Insights también vale si los 20 min salen de una sesión de tempo o intensa (un test), aunque quede por debajo del 90 % del FTP de Garmin: el test del 3 de noviembre (206 W) quedaba a 0,1 W.
30. **FTP de rodillo automático, 11 de noviembre.** A petición del usuario (test de Zwift del 3 de noviembre: 206 W; Garmin tenía 229 e Intervals 250). Un solo FTP en myCoach, el de interior (`atleta/ftp`):
    - Un **test lo fija**, suba o baje: el de 20 min, el 95 % de esos 20 min; el de rampa, el 75 % del mejor minuto. Se reconoce por el nombre ("FTP Test", "Ramp Test").
    - Una **sesión de rodillo solo lo sube**, si el 95 % de sus mejores 20 min lo supera, y nunca una anterior al último test. **No baja solo**: a las 8 semanas del último test se propone repetirlo (`coach_hoy` → `ftp_rodillo.repetir_test`).
    - Se puede poner a mano (`coach_perfil_guardar` con `ftp_rodillo`; cuenta como un test de hoy).
    - Cada cambio se **copia a Intervals.icu como FTP de interior** (`indoor_ftp`, sin recalcular zonas de pulso), para que los entrenos lleguen a Zwift o MyWhoosh con los mismos vatios. El FTP de Garmin no se toca (el Edge tiene su propia detección).
    - Se calcula al analizar cada sesión (`garmin_activity_detail`); la web avisa al sincronizar ("Tu FTP de rodillo: 206 → 212 W") y lo enseña en Insights → Rodillo, que lo usa para las zonas de potencia.
31. **Recorrido en relieve (prototipo de la fase 1), 12 de noviembre.** A petición del usuario, que quería ver sus rutas como en Strava de pago. **Cambia una cosa de cómo estaba hecha la app:** hasta ahora no cargaba nada de terceros salvo las fuentes; el mapa en relieve usa una librería de mapas y dos servidores de teselas.
    - **Qué hace:** en la pantalla de actividad, el trazado plano es ahora un botón, "Ver en relieve". Abre el mapa 3D a pantalla completa con el recorrido pintado por **pendiente, velocidad (ritmo al correr) o pulso** (solo las que tenga la actividad), el perfil de altitud con el mismo color y un cursor que mueve el punto en el mapa y enseña las cifras de ese punto. Con teclado: flechas sobre el perfil, Esc cierra.
    - **Piezas:** MapLibre GL JS 5 (libre; 277 kB comprimido, servido desde la propia web y descargado solo al abrir un mapa), relieve de **Mapterhorn** y mapa base de **OpenFreeMap** (datos de OpenStreetMap), los dos gratis y sin clave. Ninguno recibe el recorrido: solo ven la zona que se mira. Mapterhorn no publica condiciones de uso; si cambian, la alternativa es MapTiler (plan gratuito limitado).
    - **Quién calcula qué:** el conector da el trazado punto a punto (`garmin_activity_track`, solo para la app: Claude no la ve ni gasta tokens): posición, km, altitud suavizada, pendiente en 200 m, velocidad y pulso, como mucho 2.000 puntos (eran 1.200 hasta el 14 de noviembre; en un día de esquí cada giro cuenta). La web solo dibuja. No se guarda en el navegador; se pide al abrir.
    - **En el ejemplo (demo):** no hay datos punto a punto; la altitud se lee del propio relieve y solo se pinta la pendiente, marcado como "Ejemplo".
    - **Sin comprobar:** que funcione dentro de Claude (el marco tiene que permitir WebGL, el worker del mapa y los dos servidores, ya añadidos a su lista). Si no puede dibujar el relieve, lo dice y enseña el trazado plano.
    - **Fase 2, 13 de noviembre: repasar la ruta.** Botón "Repasar la ruta" sobre el mapa: el punto recorre el trazado, la cámara lo sigue mirando hacia delante y las cifras y el cursor del perfil van con él. Se puede pausar, seguir, cambiar la velocidad (1×, 2×, 4× y, desde el 16 de noviembre, 0,5×; la ruta entera dura de 45 s a 2 min y medio a 1×) y arrastrar por el perfil para seguir desde otro punto. Si mueves el mapa con el dedo, se pausa. Con "reducir movimiento" activado, la cámara no se mueve: solo avanza el punto. Solo cambia la web.
    - **16 de noviembre: repaso más ágil.** El punto echa a andar al instante mientras la cámara baja (antes esperaba a que se colocara); si el móvil va justo, el repaso salta imágenes en vez de ir a cámara lenta; los botones de acercar y alejar funcionan durante el repaso (antes el seguimiento los anulaba) y el pellizco con dos dedos ya no lo pausa.
    - **16 de noviembre: ver una ruta de Garmin antes de hacerla.** A petición del usuario. En Más → Rutas, cada ruta guardada abre el mismo mapa en relieve: trazado pintado por pendiente, perfil, "Repasar la ruta" (para ver por dónde pasa) y "Medir un tramo" (distancia, subida, bajada y pendiente media). No hay velocidad, pulso ni tiempo: aún no se ha hecho. El conector da el trazado con `garmin_course_track` (solo la app); si Garmin guarda la ruta sin altitud, se lee del relieve del mapa y se dice ("altitud del mapa"). De paso, la lista de rutas vuelve a enseñar kilómetros y desnivel, que no salían porque la web buscaba esos datos con otros nombres.
    - **14 de noviembre: medir un tramo.** A petición del usuario. "Medir un tramo" pone dos asas sobre el perfil; lo que queda entre ellas se marca en el mapa y da distancia, tiempo, velocidad (o ritmo) media, subida, bajada, pendiente media, pulso medio, potencia media si hay potenciómetro y velocidad de subida (VAM) si el tramo sube al 3 % o más. Con teclado, dos controles (inicio y final). Se elige en el perfil y no tocando el mapa: el dedo en el mapa ya mueve y gira, y en una ida y vuelta no se sabría qué pasada es.
        - **Quién calcula qué:** `garmin_activity_track` manda ahora, en cada punto, los acumulados desde la salida (segundos en movimiento, metros subidos y bajados, latidos y julios), calculados con todas las muestras. La web solo resta dos puntos. El desnivel sale de la altitud suavizada, así que puede quedar algo por debajo del de Garmin.
    - **14 de noviembre: tipo de mapa (fase 3).** Selector sobre el mapa, que se recuerda: **Mapa** (el de siempre), **Satélite** y **Topo** (curvas de nivel). La foto y el topográfico solo se piden al elegirlos.
        - **Satélite: Esri World Imagery.** Es la única foto gratuita y sin clave que cubre todo sin costuras. Lo oficial y abierto (PNOA del IGN en España, IGN francés) se corta en la frontera: en una salida por la Cerdanya, medio mapa salía en blanco. **Riesgo:** Esri pide cuenta y clave para usar sus teselas en aplicaciones propias; para uso personal funciona, pero si myCoach se abre a más gente hay que pasar a PNOA (solo España) o a un proveedor de pago.
        - **Topo: OpenTopoMap** (CC-BY-SA, datos de OpenStreetMap), con la condición de un uso moderado.
        - Los dos servidores nuevos están en la lista permitida de la pantalla dentro de Claude.
    - **14 de noviembre: la montaña, lo más real posible, y los días de esquí.** A petición del usuario, con una captura de referencia (foto aérea sobre relieve con las pistas dibujadas).
        - **La foto aérea pasa a ser el mapa por defecto** para quien no haya elegido otro. Sobre ella solo quedan los nombres de pueblos, agua y cumbres, en blanco; carreteras, escudos y comercios se quitan.
        - **Cumbres con su altitud** (datos de OpenStreetMap), en Mapa y en Satélite. Cielo y calima en el horizonte al inclinar la vista (hasta 80°), un sombreado suave sobre la foto y la foto un punto más clara.
        - **Esquí y skimo: pistas y remontes** de OpenSnowMap (CC-BY-SA) encima del mapa. Los días de esquí de pista y las caminatas ya piden su recorrido al abrirlos, así que también tienen "Ver en relieve".
        - **"Calles y sitios", quitado el 16 de noviembre.** Era un interruptor para ver también calles y lugares sobre la foto; el usuario lo probó y no le servía. Sobre la foto quedan solo pueblos, agua y cumbres.
        - **Vista previa de la actividad**: el trazado va sobre la foto aérea (teselas de Esri como imágenes, sin cargar el motor del mapa) en vez de sobre un fondo liso. Cada actividad con recorrido que se abre pide esas pocas imágenes a Esri.
        - **Límites:** la foto es de verano (sin nieve) y su nitidez es la que tenga Esri en cada zona. Las pistas son las de OpenStreetMap: en estaciones poco cartografiadas pueden faltar.
    - **13 de noviembre: mapa base en color.** El gris (app en claro) y el negro (app en oscuro) no dejaban leer el terreno. Ahora es el mismo mapa en color en los dos temas (estilo "liberty" de OpenFreeMap), con sombras más suaves.
32. **Calendario y Más: cuatro pestañas fijas, 13 de noviembre.** A petición del usuario, que echaba en falta mirar hacia atrás ("qué días hice qué") y no quiere que la barra siga engordando. **Cambia lo acordado en `PLAN-V1.md`**: allí Pueblos era "el sitio del histórico" con su lista de actividades, y había cinco pestañas.
    - **La barra:** Hoy, **Calendario** (antes Plan), Comer, Insights y **Más**. Lo que se añada a partir de ahora va a Más, no a la barra.
    - **Calendario:** abre en **Semana**, igual que Plan (lo hecho frente a lo previsto, preparar y cambiar la semana). Gana **Mes**: una rejilla con cada día y el icono del deporte hecho (o un cuadro hueco si está previsto), con flechas hasta tu primera actividad guardada. Tocar un día enseña sus actividades; sin día elegido, la lista del mes. Cada actividad lleva a su pantalla. En móvil se elige Semana o Mes; en escritorio se ven las dos.
    - **Más:** Entrenos, Rutas (pantalla nueva con las guardadas en Garmin y "Trazar una con Claude") y Pueblos, que queda como estaba, con sus totales, el año día a día y el mapa. Salen de Calendario los bloques "Tus rutas" y "Tus entrenos".
    - **Lo que no cambia por dentro:** las pantallas se siguen llamando `plan` y `pueblos` para los avisos y para `mycoach_abrir`; "pueblos" abre Más → Pueblos.
    - **Límite:** la app guarda las últimas 300 actividades; al llegar al mes más antiguo lo dice. Para ir más atrás habría que ampliarlo en el conector.
    - **Coste:** solo la web; ni conector nuevo ni tokens. Cambian dos textos: la descripción de `mycoach_abrir` y la skill `primeros-pasos` (hay que volver a subirla con `npm run skills`).

33. **Diseño nuevo ("v2") y app de Android para el widget, 15 de noviembre.** A petición del usuario, que veía la app demasiado técnica y quería un aspecto de app nativa. **Cambia dos cosas acordadas en la v1 de octubre:** la identidad "tinta sobre papel" con esquinas rectas y reglas finas pasa a superficies agrupadas y redondeadas con el texto en la fuente del sistema (se quedan la tinta en las acciones, el color solo como dato y Archivo en cifras y títulos); y "un solo estilo para iOS y Android" pasa a un solo juego de tokens con cuatro comportamientos propios por sistema (barra de pestañas, Claude, título y hojas).
    - **Se puede volver atrás.** El diseño nuevo es una capa aparte: `apps/web/src/app-v2.css` y los módulos `7x-v2-*.js`. La v1 no se ha tocado. En **Ajustes › Avanzado › Diseño** se elige Nuevo o Anterior (se guarda en el dispositivo, `S.diseno`); por defecto, Nuevo. Para quitarlo del todo basta borrar esos archivos y la línea de `build.mjs` que añade el CSS.
    - **Tres niveles en cada pantalla:** la respuesta al abrir, el porqué a un toque (hoja) y los datos en su pantalla.
    - **La barra:** las cinco pestañas de la decisión 32 no cambian. En iPhone flota y Claude es el botón redondo de su derecha; en Android va a lo ancho con el indicador en pastilla y Claude es un botón flotante con texto. En escritorio, Claude sigue arriba. El botón de actualizar desaparece: se tira hacia abajo o se toca "Actualizado hace… · Actualizar" al final de Hoy.
    - **Hoy:** el titular es la frase ("Hoy toca…", con las razones que da `coach_hoy`), la sesión en tres datos y una acción. Los datos de la noche pasan a la hoja "Por qué" (con el nombre en llano delante: "Variabilidad (VFC)"), "Carga de hoy" a la hoja "Ajustar la sesión" y "Tu día" se queda solo en Comer (en Hoy sale lo siguiente que toca comer). La preferencia "Tu forma en Hoy" no aplica en el diseño nuevo.
    - **Insights:** General es un resumen de teselas (forma, fondo, motor, cuestas, horas, peso, frescura, carga) y cada una abre su pantalla con la gráfica, **qué es** y **cómo se mejora** (cierra lo que estaba sin decidir en `PRODUCT.md`: la explicación vive en la app, no en enlaces). Las pestañas por deporte siguen como en la v1, con el estilo nuevo.
    - **Comer, Calendario, Más, Actividad y Ajustes:** una acción principal por pantalla y el detalle en subpantallas (menús, lista de la compra, histórico; por terreno, esfuerzos, todos los datos; cada grupo de Ajustes). Lo que es método o prueba va en Ajustes › Avanzado.
    - **Funciones nuevas (solo en el diseño nuevo):** apuntar el esfuerzo al acabar con un toque (`salida_guardar`, rpe 3/5/7/9); modo entreno de fuerza, una serie por pantalla, que guarda con `fuerza_registrar` tras enseñar el resumen; historial de cambios del plan (lee `coach/decisiones`); seguir una molestia hasta que digas que ya está (lee `atleta/diario`, anota con `coach_anotar`); resumen de la semana el domingo; lo que falta para el reto si el objetivo tiene fecha; y buscar actividades, pueblos y entrenos.
    - **Coste:** el conector, sus herramientas y las skills no cambian, así que no cuesta tokens ni cambia lo que hace Claude. Lo único fuera de la web: la API de la web (`apps/worker/src/index.js`) deja llamar a `salida_guardar` y `fuerza_registrar`, que antes solo usaba Claude.
    - **Lo que se pierde:** ver las seis cifras de la noche y todas las gráficas de General sin tocar nada, y el botón de actualizar a la vista.
    - **Pendiente:** el titular de Hoy lo compone la web con los campos del motor; si se quiere una frase más cuidada, hay que cambiar `mensajeDelDia` en el conector (cambiaría también lo que dice Claude). Sin test con usuarios todavía.
    - **Android (`apps/android`):** una app mínima, sin dependencias, que es la web en una vista web más el **widget de Hoy** (pide `coach_hoy` con la sesión de la app y enseña estado, frase y porqué). No replica la web ni calcula nada. El APK lo genera el workflow **Android**; no está en Google Play. Compila, pero no se ha probado en un teléfono. Detalle y límites en `apps/android/LEEME.md`.

34. **Plan a futuro (temporada) y dónde estás frente a lo esperado, 15 de noviembre.** A petición del usuario. **Cambia dos cosas apuntadas:** hasta ahora myCoach solo guardaba esta semana y la siguiente; y en la tabla del apartado 3 la temporada iba a generarla el motor (`packages/domain`). El usuario eligió que **la monte y la reajuste solo su Claude**; el motor guarda, compara y enseña.
    - **Qué es un plan:** semanas (por su lunes) con su objetivo: horas, días intensos, sesión larga, fuerza, fase y una nota. Y, aparte, **sesiones concretas en días lejanos** (una marcha, una salida quedada), que quedan **pre-programadas, sin confirmar y sin pasar por las reglas** (lo pidió así el usuario). Se guarda en `coach/temporada`.
    - **Confirmar:** cuando la semana de una sesión pre-programada pasa a ser esta o la siguiente, `coach_temporada` la marca con `toca_confirmar` y `coach_semana` la trae en `preprogramadas_sin_confirmar` junto al `objetivo_temporada` de esa semana. Se confirma (o se descarta) con `coach_proponer`, que es donde pasan las reglas; al guardar, deja de estar pendiente. Si su día pasa sin confirmarse, se descarta sola en el siguiente guardado.
    - **Dónde estás:** lo calcula el conector (`coach_temporada`), no la web. Por cada semana cerrada o en curso, lo hecho con las mismas medidas que lo esperado (horas de todo lo que haces; intensos; la sesión más larga de bici, correr o skimo; fuerza). Con al menos dos semanas cerradas dice `en_linea`, `por_detras` (menos del 85 % de las horas) o `por_delante` (más del 115 %): el mismo margen que las reglas de la semana. Con menos, `empezando`. Una sesión larga cuenta si llega al 85 % de lo previsto.
    - **Reajustar:** el motor no cambia nada solo. Da `que_hacer` a quien habla: por detrás, **no se recupera lo perdido**, se reajusta lo que queda desde lo que se hace de verdad; por delante, se mira cómo llega antes de subir. El reajuste es `coach_temporada_guardar` solo con las semanas que cambian, con antes → después y guardado con el sí. **Lo esperado de una semana pasada no se cambia** (falsearía la comparación). Cada cambio queda en `coach/decisiones`.
    - **En la app (diseño nuevo):** Calendario › "Tu plan a futuro": dónde estás, el acumulado, semana a semana y las pre-programadas con su etiqueta "Sin confirmar". La app solo lee; montar, reajustar y dejar una sesión se encargan a Claude desde ahí. Sin Claude no se puede crear el plan: es consecuencia de la elección.
    - **Coste, medido:** dos herramientas más (de 54 a 56; Claude ve 48). Su definición ocupa 2,9 kB en la lista de herramientas, unos 800 tokens más por conversación con el conector (estimado a 3,5 caracteres por token). Las instrucciones del conector no cambian. `coach_semana` hace una lectura más de KV. Cambian las skills `planificador` y `mycoach-uso`: hay que volver a subirlas con `npm run skills`.
    - **Límites:** 60 semanas vista y 120 sesiones pre-programadas. El plan no tiene en cuenta la agenda ni el semáforo hasta que cada semana se concreta. No hay previsión de forma (carga esperada): solo horas, sesiones clave y fuerza.

35. **Editor de rutas en la app, 16 de noviembre.** A petición del usuario, que quería lo de Garmin "pero mejorado": coger una ruta y cambiarle solo un trozo. **Cambia dos cosas acordadas:** en la decisión 32, Rutas era una lista de solo lectura con "Trazar una con Claude"; y la web no podía guardar rutas en Garmin (lo decía la lista de herramientas del Worker). Ahora Rutas tiene editor y guarda, con confirmación en la app.
    - **Qué hace:** Más → Rutas → "Crear una ruta" (de cero o a partir de una salida tuya) o tocar una ruta guardada. Dos maneras de tocar el mapa: **Cambiar un tramo** (marcas su principio y su final sobre la ruta o con las asas del perfil, tocas por dónde pasar y ves antes → después del tramo y de la ruta entera; "Aplicar el cambio" o "Descartar") y **Alargar la ruta** (cada toque añade un trozo; "Volver a la salida" cierra el circuito). Deshacer paso a paso. "Ver el resumen" abre el mapa en relieve de siempre (pendiente, repasar, medir un tramo) con "Guardar en Garmin".
    - **Con las rutas en relieve (mismo día, otra sesión):** tocar una ruta guardada sigue abriendo su mapa en relieve; desde ahí, "Cambiar un tramo" la lleva al editor.
    - **Quitar un tramo (17 de noviembre):** con el tramo marcado, "Quitar este tramo". En un extremo, la ruta se recorta ahí; en medio, sus dos puntas se unen por el camino más directo. Es una vista previa como las demás (antes → después, "Aplicar el cambio", deshacer).
    - **Lo de fuera del tramo no se toca:** no se vuelve a trazar; queda punto por punto igual (hay prueba).
    - **Por dónde deja pasar:** el trazador (BRouter, el mismo de `garmin_plan_route`) nunca va por autopistas ni autovías, y se le prohíben escaleras y ferris. Bici: Carretera (evita lo no asfaltado; si no hay otra, lo marca a rayas y avisa de cuántos metros y en qué km) o Gravel; "Evitar carreteras con tráfico" da rodeo por secundarias. Correr y skimo: senderos, pistas y calles. Un punto a más de 400 m de cualquier camino no se acepta, y lo dice. **A mano** (rectas, con la altitud del relieve) solo en correr y skimo, para ir fuera de sendero: ahí no se comprueba nada, ni dice nada de nieve o aludes.
    - **Capas:** "Por donde ya has pasado" (tus salidas, en lila) y lo señalizado (rutas ciclistas y senderos de Waymarked Trails; pistas de OpenSnowMap en skimo). Un servidor de terceros nuevo: `tile.waymarkedtrails.org`.
    - **Límites conocidos:** (1) el lila son las líneas reducidas que ya guarda la app (unos 120 puntos por salida): de lejos orientan; de cerca atajarían, así que se apagan al acercar. Para tenerlas finas habría que guardar más puntos por salida al sincronizar (unas 5 veces más datos): **pendiente de decidir**. (2) El mapa de popularidad de Garmin (su lila) no se ha conseguido: no conocemos la dirección de esas teselas; haría falta copiarla del navegador con Garmin Connect abierto. (3) Guardar crea siempre una ruta nueva; borrar, en Garmin Connect. (4) El tipo de recorrido que se manda a Garmin en correr (1) y skimo (3, senderismo) no está probado contra Garmin; el de bici de carretera (10) es el que llevan las rutas del usuario. (5) Poner puntos de paso pide tocar el mapa; el tramo y las acciones sí van con teclado. (6) Con datos de ejemplo no hay editor.
    - **Quién calcula qué:** el conector traza, empalma, mide (igual que una actividad: altitud suavizada y pendiente a 200 m) y clasifica el firme (`ruta_abrir`, `ruta_editar`, `ruta_guardar`, solo para la app: Claude no las ve ni gasta tokens). La web elige y dibuja; lo único que lee por su cuenta es la altitud del relieve al trazar a mano.
    - **Coste:** un trazado por cambio (medido: 0,2 a 1,4 s); BRouter es un servidor público sin garantía. Una ruta de 60 km viaja en unos 70 kB por cambio. Nada cambia para Claude.

36. **Sesiones con título y detalle, 17 de noviembre.** A petición del usuario, que veía el título de la sesión cortado y quería ver cómo hacerla. **Cambia cómo escribe Claude el plan.** Antes cada sesión tenía una sola descripción (`d`) que el conector cortaba a 120 caracteres: Claude metía ahí condiciones, series y vatios, y se guardaba a medias ("3 × 10' a 185-1").
    - **Ahora:** `d` es el título corto (lo que se lee en el calendario) y `detalle` (hasta 800 caracteres) lleva cómo hacerla: calentamiento, series con vatios o pulso, recuperaciones, condiciones y alternativas. Si llega todo junto en `d` y pasa de 80 caracteres, el conector lo parte por el primer corte natural (dos puntos, punto, paréntesis): nada se corta.
    - **Dónde se ve:** al abrir un día (debajo del título) y en la tarjeta de Hoy (tres líneas; entero en "Ver la sesión"). La fuerza ya enseñaba sus ejercicios con series, repeticiones y peso; las series de bici o correr paso a paso se ven si el entreno está enlazado (`entreno_enviar_garmin tipo=cardio`).
    - **Coste:** unos cientos de caracteres más por semana en lo que lee Claude (`coach_semana`, `coach_hoy`). Cambian el esquema de `coach_proponer` y las skills `planificador` y `mycoach-uso`: hay que volver a subirlas con `npm run skills`.
    - **Límite:** las sesiones ya guardadas cortadas no se recuperan solas; se arreglan cuando Claude las vuelva a guardar.
    - **De paso:** "Hoy toca Bellver." ya no pone en minúscula un nombre propio.

37. **Repaso de todas las pantallas, 17 de noviembre.** A petición del usuario: revisar cada pantalla, subpantalla y hoja, y corregir lo encontrado. Lo que cambia de comportamiento:
    - **Hoy, una sola puerta para "no estoy bien".** Antes había tres entradas (el enlace "No estoy al 100 %", la fila "Ajustar duración o intensidad" y la fila "Cuéntame cómo te encuentras"). Ahora todo está en "No estoy al 100 %": los tres motivos de siempre, "Quiero ajustarla yo" y "Contarte cómo me encuentro". La fila de cómo te encuentras solo se queda si ya has contado algo ese día, si tu Garmin no mide el descanso o si no hay sesión pendiente.
    - **"Prepararla"** (la semana que viene) pasa a botón secundario: en Hoy la acción principal es la sesión. Para la semana en curso sin plan sigue siendo principal.
    - **Cambios del plan, antes → después.** El conector guarda también lo que había en cada día (`antes`) al aplicar un cambio; los cambios anteriores a hoy solo enseñan cómo quedó.
    - **Comer:** la nota de qué llevar en una sesión larga sale solo en la línea del entreno; la tarjeta "Durante el entreno" se queda para avisar de que con menos de 90 min basta agua.
    - **Tu plan a futuro:** cada semana con "Previsto" y "Hecho" (o "Llevas") en dos líneas y el porcentaje rotulado "de las horas"; la frase de arriba ya no repite lo que dice la etiqueta.
    - **Insights:** las teselas dicen con qué se miden (Endurance Score, VO2máx, Hill Score) y su unidad; "Tus números" (umbrales) pasa a llamarse "Umbrales y predicciones"; en la tabla por terreno no se pinta la casilla sin dato; el rodillo con menos de tres semanas dice la cifra en vez de una gráfica de una barra.
    - **Estados vacíos con salida:** entrenos, avisos y "Poner un entreno de fuerza" con datos de ejemplo dicen qué hace falta y traen el botón "Entrar en myCoach" (antes, texto sin salida o "Cargando…" para siempre). Fuera la palabra "conector" de lo que lee el usuario.
    - **Buscar** enseña lo último que has hecho antes de escribir. **Primera pantalla** con un ejemplo de lo que se ve cada mañana.
    - **Pequeños:** el botón de cerrar de las hojas se toca en 44 px; las cuatro intensidades de "Ajustar la sesión" caben; "Cuánto" pasa a dos filas; las filas de filtros se difuminan por la derecha cuando siguen; la leyenda de deportes de Pueblos junta los menores en "Otros"; en la actividad, "Distinto del plan" y lo que tocaba van en líneas separadas; el nombre de la ruta en el editor va en su línea; rótulos de pestañas a 11 px en iPhone.
    - **Revisado y sin cambio** (eran efecto de las capturas o del estado de prueba): tamaño de los rótulos de las gráficas y de la tira de la semana, casillas de "Comparar actividades" (la fila entera ya se toca), "Deportes: Ninguno" y la etiqueta "Ejemplo" repetida.

38. **La nieve en el mapa: inclinación de la ladera, 12 de diciembre.** A petición del usuario, que quería ver su salida de skimo en Tignes en 3D y saber lo empinado que era cada sitio para entender su límite. **Cambia una cosa acordada:** "la web enseña, no recalcula" (y la decisión 31, "la web solo dibuja"). La inclinación de la ladera la calcula la web, porque sale de las imágenes del relieve que ya descarga el mapa y el conector no puede leerlas (son WebP; en el Worker haría falta una librería). No es parte del método ni la usan el semáforo ni el plan; Claude no la ve.
    - **Qué es:** la inclinación de la ladera donde estás, en grados, no la pendiente del recorrido. Al bajar en zetas o subir con vueltas maría el recorrido va mucho más tendido que la ladera (antes, además, la pendiente se cortaba en ±30 %, unos 17°: en la nieve casi todo salía igual). Se mide con la altitud del relieve de Mapterhorn (teselas a la zoom 13, unos 7 m por píxel en los Alpes) y los vecinos a unos 13 m (método de Horn, el habitual en los mapas de inclinación). Es una estimación: el relieve no tiene nieve y el GPS se desvía unos metros.
    - **En el relieve de una salida de skimo o esquí** (también una ruta de Garmin o del editor si es de skimo): el trazado y el perfil se pintan por inclinación (menos de 30°, 30-35, 35-40, 40-45, más de 45; los cortes de siempre en los mapas de nieve, colores en tokens `--ladera-*`). "Inclinación" sustituye a "Pendiente" en las cifras y en los modos. Debajo, **"Máx. bajando" y "Máx. subiendo"**: lo más empinado que dura **30 m seguidos** (un punto suelto puede ser el GPS rozando una roca), y al tocarlo el mapa va a ese punto. Y los **metros de bajada por inclinación**. Lo que sube a más de 1.500 m/h es un remonte y no cuenta como subida. "Medir un tramo" añade la inclinación máxima del tramo.
    - **Capa "Laderas"** sobre el mapa (relieve de skimo y esquí, y el editor de rutas en skimo): las laderas de 30° o más pintadas con los mismos colores, con su leyenda. Encendida por defecto; se recuerda. Solo se pinta de cerca (zoom 12 o más): de lejos un píxel abarca tanto que la ladera sale más tendida, y lo dice ("Acerca el mapa para verlas"). No dice nada del riesgo de aludes: solo de la inclinación.
    - **Coste:** ningún servidor nuevo (Mapterhorn ya estaba). Al abrir una salida de nieve se descargan unas 4 teselas más del relieve (unos 150 kB cada una); la capa calcula cada tesela en el navegador (unos milisegundos).
    - **De paso:** en el relieve, el mapa "Topo" no se veía (la capa estaba dentro de un comentario); ya sale.
    - **Pendiente de decidir:** guardar el máximo de cada salida para ver la evolución del límite a lo largo de la temporada (haría falta que lo calculara el conector o guardarlo desde la web) y que Claude lo use al analizar una salida.

## 10. Próximos pasos concretos (2 semanas)
1. Sacar `packages/domain` con carga TRIMP, semáforo y tests.
2. Documento `atleta/perfil` más registro de decisiones.
3. Cron del Worker más Web Push ("semana lista" y el semáforo de la mañana).
4. Herramientas `coach_hoy`, `coach_semana` y `coach_proponer` en el conector, con instrucciones del entrenador en el conector.
5. Escribir las 20 primeras situaciones de evaluación con la voz de arriba.

---

### Fuentes
- NUA: [producto](https://nua.coach/es/product), [precios](https://nua.coach/en/pricing), [inicio](https://nua.coach/en), [Strava MCP + Claude vs entrenador](https://nua.coach/en/learn/strava-mcp-claude), [los fundadores en Merkabici](https://merkabici.es/entrenador-de-ciclismo-con-ia-nua-coach/), [comparativa de un competidor](https://cyclingcoachai.com/nua-coach-alternative/)
- Claude: [conectores personalizados (Free: 1)](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp), [MCP Apps en Claude](https://claude.com/blog/interactive-tools-in-claude), [prohibición del OAuth de consumo en terceros](https://winbuzzer.com/2026/02/19/anthropic-bans-claude-subscription-oauth-in-third-party-apps-xcxwbn/), [tareas programadas en Cowork](https://support.claude.com/en/articles/13854387-schedule-recurring-tasks-in-claude-cowork)
- Datos: [Garmin congela el programa de desarrolladores](https://the5krunner.com/2026/09/14/garmin-developer-api-access-paused/), [Terra sobre la pausa de Garmin](https://tryterra.co/blog/garmin-connect-developer-program-pause), [login de garminconnect roto (marzo de 2026)](https://github.com/cyberjunky/python-garminconnect/issues/332), [política de la API de Strava 2026](https://www.strava.com/legal/api_policy), [Intervals.icu ↔ Garmin](https://stas.run/en/guides/intervals-icu-garmin-sync)
- Canales: [precios de WhatsApp en España](https://whautomate.com/whatsapp-business-api-pricing-spain), [política de IA de WhatsApp 2026](https://respond.io/blog/whatsapp-general-purpose-chatbots-ban)
- Competidores: [comparativa de apps de IA para triatlón](https://www.triathlete.com/gear/tech-wearables/ai-triathlon-training-apps/), [apps de IA para correr](https://therunninggenie.com/blog/best-ai-running-coach-apps)
