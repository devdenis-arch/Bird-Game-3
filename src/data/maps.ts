import { MapDefinition } from '../types/game';

export const MAPS: MapDefinition[] = [
  {
    id: 'jungle',
    name: 'Тропическое гнездо',
    subtitle: 'Прибрежные скалы, арки, водопады и джунгли',
    description:
      'Грандиозный тропический архипелаг в сияющем океане: высокие скалистые арки для пролётов насквозь, хвойные и пальмовые рощи, пляжи и водопад.',
    skyTopColor: '#0c4a9e',
    skyBottomColor: '#7dd3fc',
    fogColor: '#93d5f5',
    fogDensity: 0.0021,
    sunColor: '#fff5d6',
    groundColor: '#2d6a3e',
    accentColor: '#14b8a6',
    arenaRadius: 155,
  },
  {
    id: 'frozen',
    name: 'Ледяные пики',
    subtitle: 'Высокогорные хребты, ледяная арка и зеркальное озеро',
    description:
      'Суровый альпийский архипелаг с заснеженными скалами, гигантской ледяной аркой, светящимися кристаллами и замёрзшим озером в центре.',
    skyTopColor: '#0f2862',
    skyBottomColor: '#dbeafe',
    fogColor: '#cbdcf0',
    fogDensity: 0.0024,
    sunColor: '#e0f2fe',
    groundColor: '#e2e8f0',
    accentColor: '#38bdf8',
    arenaRadius: 155,
  },
  {
    id: 'urban',
    name: 'Городской хаос',
    subtitle: 'Небоскрёбы на закате, гавань и гигантский мост',
    description:
      'Сияющий в лучах заката мегаполис у океана: башни со светящимися окнами, вертолётные площадки, подвесной мост и воздушные каньоны.',
    skyTopColor: '#131836',
    skyBottomColor: '#fb923c',
    fogColor: '#d98c66',
    fogDensity: 0.0022,
    sunColor: '#fde68a',
    groundColor: '#334155',
    accentColor: '#f59e0b',
    arenaRadius: 155,
  },
  {
    id: 'sky',
    name: 'Небесные острова',
    subtitle: 'Парящие монолиты, руины храма и водопады в облака',
    description:
      'Величественный архипелаг над облачным морем: древние каменные арки, парящие террасы с водопадами, сияющие кристаллы и потоки ветра.',
    skyTopColor: '#1e3a8a',
    skyBottomColor: '#fbcfe8',
    fogColor: '#d4ccff',
    fogDensity: 0.002,
    sunColor: '#fef08a',
    groundColor: '#4ade80',
    accentColor: '#a855f7',
    arenaRadius: 160,
  },
];

export const MAP_BY_ID: Record<string, MapDefinition> = Object.fromEntries(
  MAPS.map((m) => [m.id, m]),
);
