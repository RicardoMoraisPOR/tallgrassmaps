import type { Hotspot, Location, MapSource, Region } from '../types';
import { wildZoneDoors } from './doors';
import { type Point, wildZoneOutlines } from './outlines';
import { sectorZones } from './sectors';

const spritersResource: MapSource = {
  name: 'The Spriters Resource',
  url: 'https://www.spriters-resource.com/nintendo_switch/pokemonlegendsza/asset/497784/',
  credit: 'Random Talking Bush',
  note: 'The Lumiose City Town Map art',
};

const WILD_ZONE_COLOR = '#49ea82';
const SECTOR_COLOR = '#5bb8ff';

const hotspotFor = (
  target: string,
  outline: Array<Point>,
  color: string,
  parts: Array<Array<Point>> = [],
): Hotspot => {
  const corners = [outline, ...parts].flat();
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);

  return {
    x,
    y,
    width: Math.max(...xs) - x,
    height: Math.max(...ys) - y,
    shape: outline,
    parts: parts.length > 0 ? parts : undefined,
    display: 'always',
    color,
    target,
  };
};

const MAP_IMAGE = '/maps/za/town-map.webp';
const MAP_SIZE = 4096;

const wildZoneId = (number: number) => `wild-zone-${number}`;

const sectorId = (name: string) =>
  name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const zoneLocation = (
  id: string,
  name: string,
  kind: Location['kind'],
  doors?: Array<Point>,
): Location => ({
  id,
  name,
  kind,
  image: MAP_IMAGE,
  width: MAP_SIZE,
  height: MAP_SIZE,
  pixelated: false,
  source: spritersResource,
  doors,
  locations: [],
  hotspots: [],
  markers: [],
});

const wildZoneLocation = (number: number): Location =>
  zoneLocation(
    wildZoneId(number),
    `Wild Zone ${number}`,
    'wild-zone',
    wildZoneDoors[number],
  );

export const lumioseZa: Region = {
  id: 'lumiose-za',
  name: 'Lumiose City',
  partOf: 'Kalos',
  titleFont: "'Michroma', sans-serif",
  versionGroup: 'ZA',
  pokedexSize: 364,
  navigation: 'seamless',
  placeGroups: {
    groups: [
      {
        id: 'wild-zone',
        label: 'Wild Zones',
        singular: 'Wild Zone',
        icon: 'circle',
        kinds: ['wild-zone'],
      },
      {
        id: 'building',
        label: 'Buildings',
        singular: 'Building',
        icon: 'square',
        kinds: ['building', 'landmark'],
      },
      {
        id: 'sector',
        label: 'Sector Zones',
        singular: 'Sector Zone',
        icon: 'diamond',
        kinds: ['sector'],
      },
    ],
  },
  image: MAP_IMAGE,
  width: MAP_SIZE,
  height: MAP_SIZE,
  pixelated: false,
  source: spritersResource,
  locations: [
    ...wildZoneOutlines.map((_, index) => wildZoneLocation(index + 1)),
    ...sectorZones.map(({ name }) =>
      zoneLocation(sectorId(name), name, 'sector'),
    ),
  ],
  hotspots: [
    ...wildZoneOutlines.map((outline, index) =>
      hotspotFor(wildZoneId(index + 1), outline, WILD_ZONE_COLOR),
    ),
    ...sectorZones.map(({ name, outline, parts }) =>
      hotspotFor(sectorId(name), outline, SECTOR_COLOR, parts),
    ),
  ],
};
