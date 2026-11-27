import { useMemo, useState } from 'react';

import type { Region } from '@/data/maps';

import { zoneLayerOf, zoneLayersOf } from '../zoneLayers';

export const useZoneLayers = (region: Region, selected?: string) => {
  const layers = useMemo(
    () =>
      zoneLayersOf(
        region,
        region.hotspots.flatMap((hotspot) =>
          hotspot.shape ? [hotspot.target] : [],
        ),
      ),
    [region],
  );
  const [chosen, setChosen] = useState<string>();
  const [seen, setSeen] = useState(selected);

  if (seen !== selected) {
    setSeen(selected);

    const layer = selected ? zoneLayerOf(region, selected) : undefined;

    if (layer) setChosen(layer);
  }

  const active =
    chosen ?? (layers.find(({ count }) => count > 0) ?? layers[0])?.id;

  return { layers, active, choose: setChosen };
};
