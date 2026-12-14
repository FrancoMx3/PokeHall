/** Definición de los slash commands (se registran con scripts/register-commands.ts). */

// Tipos de opción de Discord: 3 = STRING, 4 = INTEGER.
const STRING = 3;
const INTEGER = 4;

const puestoChoices = [1, 2, 3, 4, 5].map((n) => ({
  name: ['🥇 Campeón', '🥈 Subcampeón', '🥉 3.º', '4.º', '5.º'][n - 1]!,
  name_localizations: { 'en-US': ['🥇 Champion', '🥈 Runner-up', '🥉 3rd', '4th', '5th'][n - 1]!, 'en-GB': ['🥇 Champion', '🥈 Runner-up', '🥉 3rd', '4th', '5th'][n - 1]! },
  value: n,
}));

export const COMMANDS = [
  {
    name: 'buscar',
    name_localizations: { 'en-US': 'search', 'en-GB': 'search' },
    description: 'Busca equipos del top 5 de los torneos (máx. 5 resultados)',
    description_localizations: { 'en-US': 'Search top 5 tournament teams (max 5 results)', 'en-GB': 'Search top 5 tournament teams (max 5 results)' },
    options: [
      { type: STRING, name: 'pokemon', description: 'Pokémon que debe estar en el equipo', autocomplete: true },
      {
        type: STRING,
        name: 'regulacion',
        name_localizations: { 'en-US': 'regulation' },
        description: 'Regulación o juego entero (M-D, Reg H, VGC 2014…)',
        description_localizations: { 'en-US': 'Regulation or whole game (M-D, Reg H, VGC 2014…)' },
        autocomplete: true,
      },
      { type: STRING, name: 'jugador', name_localizations: { 'en-US': 'player' }, description: 'Nombre (o parte) del jugador' },
      { type: INTEGER, name: 'puesto', name_localizations: { 'en-US': 'placement' }, description: 'Puesto en el torneo', choices: puestoChoices },
    ],
  },
  {
    name: 'equipo',
    name_localizations: { 'en-US': 'team', 'en-GB': 'team' },
    description: 'Muestra el equipo de un puesto concreto de un torneo',
    description_localizations: { 'en-US': 'Show the team of a given placement in a tournament' },
    options: [
      { type: STRING, name: 'torneo', name_localizations: { 'en-US': 'tournament' }, description: 'Torneo', required: true, autocomplete: true },
      { type: INTEGER, name: 'puesto', name_localizations: { 'en-US': 'placement' }, description: 'Puesto (1 por defecto)', choices: puestoChoices },
    ],
  },
  {
    name: 'jugador',
    name_localizations: { 'en-US': 'player', 'en-GB': 'player' },
    description: 'Placa de honor de un jugador',
    description_localizations: { 'en-US': "A player's plaque of honor" },
    options: [{ type: STRING, name: 'nombre', name_localizations: { 'en-US': 'name' }, description: 'Nombre del jugador', required: true, autocomplete: true }],
  },
  {
    name: 'meta',
    description: 'Pokémon más usados en el top 5 de una regulación',
    description_localizations: { 'en-US': 'Most used Pokémon in the top 5 of a regulation' },
    options: [{ type: STRING, name: 'regulacion', name_localizations: { 'en-US': 'regulation' }, description: 'Regulación', autocomplete: true }],
  },
  {
    name: 'estado',
    name_localizations: { 'en-US': 'status', 'en-GB': 'status' },
    description: 'Última actualización de los datos de PokeHall',
    description_localizations: { 'en-US': 'Last PokeHall data update' },
  },
] as const;
