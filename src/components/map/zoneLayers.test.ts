import { describe, expect, it } from 'vitest';

import { getRegion } from '@/data/maps';
import { sectorZones } from '@/data/maps/lumiose-za/sectors';

import { zoneLayerOf, zoneLayersOf } from './zoneLayers';

const region = getRegion('lumiose-za')!;
const targets = region.locations.map(({ id }) => id);

const withoutSectors = {
  ...region,
  locations: region.locations.filter(({ kind }) => kind !== 'sector'),
};

describe('zone layers', () => {
  it('puts every Z-A zone in the layer of its kind', () => {
    expect(zoneLayerOf(region, 'wild-zone-1')).toBe('wild-zone');
    expect(zoneLayerOf(region, 'vert-sector-1')).toBe('sector');
  });

  it('counts the zones of each layer', () => {
    expect(zoneLayersOf(region, targets)).toEqual([
      { id: 'wild-zone', label: 'Wild Zones', count: 20 },
      { id: 'sector', label: 'Sector Zones', count: sectorZones.length },
    ]);
  });

  it('always lists the zone layers, empty ones with a zero count', () => {
    expect(
      zoneLayersOf(
        withoutSectors,
        withoutSectors.locations.map(({ id }) => id),
      ).map(({ count }) => count),
    ).toEqual([20, 0]);
  });

  it('has no layer for unknown targets', () => {
    expect(zoneLayerOf(region, 'nowhere')).toBeUndefined();
  });
});
