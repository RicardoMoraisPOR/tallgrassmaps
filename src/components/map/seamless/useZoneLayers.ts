import { useMemo, useState } from 'react';

import type { Region } from '@/data/maps';

import { zoneLayerOf, zoneLayersOf } from '../zoneLayers';

export const FULL_LAYER = 'full';

export const useZoneLayers = (region: Region, selected?: string) => {
  const layers = useMemo(() => {
    const targets = region.hotspots.flatMap((hotspot) =>
      hotspot.shape ? [hotspot.target] : [],
    );

    return [
      ...zoneLayersOf(region, targets),
      { id: FULL_LAYER, label: 'Full', count: targets.length },
    ];
  }, [region]);
  const [chosen, setChosen] = useState<string>();
  const [seen, setSeen] = useState(selected);

  if (seen !== selected) {
    setSeen(selected);

    const layer = selected ? zoneLayerOf(region, selected) : undefined;

    if (layer && chosen !== FULL_LAYER) setChosen(layer);
  }

  const active =
    chosen ??
    (selected ? zoneLayerOf(region, selected) : undefined) ??
    (layers.find(({ count }) => count > 0) ?? layers[0])?.id;

  return { layers, active, choose: setChosen };
};
