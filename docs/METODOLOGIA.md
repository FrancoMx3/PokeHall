# Cómo leer las cifras

## Fase 5: estrategia y prestigio

**Prestigio PokeHall** es un índice propio: 5 puntos por primer puesto, 3 por segundo y 1 por tercero, cuarto o quinto. Todos los torneos publicados pesan igual y cada resultado puntúa una sola vez. No es un rating oficial. Los filtros de división, país y regulaciones vuelven a calcular el índice; Títulos continúa siendo el ranking predeterminado.

**Parejas, tríos y cuartetos** cuentan presencia simultánea de formas en cada equipo, no sinergias ni victorias garantizadas. La tarjeta enlaza al Top 5 filtrado para comprobar todos los equipos que contienen el núcleo.

En cada ficha de Champions y SV, **Repartos, velocidad y cobertura** indica cuántos sets respaldan cada distribución. Champions usa sus puntos publicados (hasta 32 por atributo y 66 en total); SV usa EV clásicos. No se convierten las escalas. La velocidad se calcula a nivel 50 sin habilidades, objetos ni modificadores: base + 20 + inversión en Champions, y fórmula clásica en SV. Las naturalezas inválidas o ausentes no se sustituyen. Referencia de Champions: [Showdown](https://github.com/smogon/pokemon-showdown/blob/master/data/mods/champions/scripts.ts).

En las **fichas de Meta**, la cobertura defensiva combina tipos de novena generación sin habilidades, objetos ni Tera. El cálculo integrado de SV usa sets publicados completos, nivel 50, PS completos, sin Tera ni campo inicial y ataques de un golpe con potencia positiva. No rellena datos ausentes.

En **Herramientas** se editan sets hipotéticos. Smogon Calc 0.12 usa la generación del juego (4–9) o el motor Champions (0). El intervalo es daño directo antes de limitar por los PS restantes: puede superar el 100 %. No estima precisión ni probabilidades de victoria. El usuario indica estados, etapas y campo. No se calculan ataques de estado o de golpes múltiples. Los juegos de una misma generación comparten mecánica de referencia; la selección no acredita la legalidad histórica de todas las combinaciones.

Champions fija nivel 50, hasta 32 puntos por atributo y 66 en total. El catálogo de referencia se ajusta según las [exclusiones de M-C](https://github.com/smogon/pokemon-showdown/blob/master/config/formats.ts) y las [marcas Future de M-B](https://github.com/smogon/pokemon-showdown/tree/master/data/mods/championsregmb). Se avisa que es una estimación: el catálogo de Calc es anterior a M-D y no reproduce todas las variantes. La opción explícita de novena generación transforma solo para el cálculo cada inversión positiva de `p` puntos en `8p − 4` EV a nivel 50 con IV 31; no altera el borrador.

La tabla defensiva utiliza la combinación de tipos de cada forma en la generación elegida. La columna ofensiva cuenta una vez por integrante si algún ataque seleccionado tiene un tipo supereficaz contra el monotipo de la fila. No aplica cambios de tipo contextuales, STAB, habilidades, objetos ni potencia.

El universo de Meta son los equipos del top 5 disponibles por regulación, incluidas todas las divisiones. La cobertura varía por torneo. Cada forma cuenta como máximo una vez por equipo. Un título equivale a un primer puesto publicado en una división. El uso indica presencia en listas, no victorias ni activaciones efectivas en combate.

Se emplea la forma declarada o la indicada por la piedra de esa especie. Para Rayquaza se respeta la mega declarada y se reconoce Ascenso Draco en VGC 2016 y 2019 (en 2019 se exige objeto conocido distinto de un cristal Z). Si faltan pruebas se conserva el nombre de la fuente. La separación incluye X, Y y Z y se aplica también a compañeros, búsquedas, parejas y perfiles.

Objetos, habilidades, teratipos y movimientos usan solo listas donde consta ese campo. Los movimientos pueden sumar más de 100 %. Se muestran secciones con cobertura global de al menos 20 %. La variación entre regulaciones compara porcentajes redondeados a una décima en puntos porcentuales y requiere fechas de inicio conocidas del mismo juego.

Se agrupan meses naturales, o semanas desde el lunes UTC cuando no hay tres meses suficientes. Se necesitan al menos 10 equipos y 5 % del total en cada periodo. Con menos de dos periodos se muestra el uso global sin inventar una tendencia. Los periodos omitidos no equivalen a cero. Con menos de 50 equipos se advierte que la muestra es pequeña.

## Comparación de muestras de uso · v8

La unidad del Top 5 es un equipo de las cinco primeras plazas. En Japón se divide el número de listas de clasificación que contienen la forma entre todas las listas publicadas con seis Pokémon identificados de esa regulación. Una fila incompleta no equivale a seis ausencias. Un informe suelto se consulta en Buscar y no aumenta ese denominador. Si completa una clasificación, se cuenta una vez. La procedencia de la publicación no indica la nacionalidad del jugador.

En partidas clasificatorias se conserva el porcentaje publicado para cada modalidad disponible. La tabla externa muestra una selección de las especies más utilizadas. Un Pokémon ausente de esa selección no tiene un uso conocido de cero. Una posición, un texto de legalidad y un porcentaje de victorias tampoco son uso. Las victorias publicadas corresponden a otra muestra de torneos y no se utilizan para el cálculo de uso.

Ladder ordena las filas por el mayor uso publicado de sus modalidades, sin convertirlo en porcentaje conjunto. Las victorias de Limitless son de torneos. En Top 5 un título es un torneo ganado, no una tasa por combate. Japón usa clasificaciones completas, no informes sueltos ni listas de VGCPastes.

Para la misma regulación y una forma comparable se muestra Δ = uso en Top 5 menos uso de la muestra, en puntos porcentuales, con ambos porcentajes redondeados a una décima. Por ejemplo, 49,6 % frente a 53,0 % da −3,4 puntos. Una raya indica falta de referencia o posible agrupación de formas. Sin denominadores compatibles y sin garantía de independencia no se calcula un promedio global. Las tarjetas de alquiler y las clasificaciones ampliadas no modifican los títulos.
