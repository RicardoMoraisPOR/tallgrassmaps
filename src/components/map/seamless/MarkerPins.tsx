import { useEffect, useEffectEvent } from 'react';

import { Map as MapLibreMap, Marker } from 'maplibre-gl';

import { toLngLat } from '../gl/glCoordinates';
import { markerLayers, type ZoneMarker } from './markerLayers';

const PIN_SIZE = 16;

export const MarkerPins = ({
  map,
  markers,
}: {
  map: MapLibreMap;
  markers: Array<ZoneMarker>;
}) => {
  const markersKey = markers.map(({ id }) => id).join('|');

  const placePins = useEffectEvent(() => {
    const pins = markers.map(({ layer, x, y, label }) => {
      const color = markerLayers.find(({ id }) => id === layer)?.color;
      const element = document.createElement('div');

      element.title = label;
      element.style.cssText = `width:${PIN_SIZE}px;height:${PIN_SIZE}px;border-radius:9999px;border:2px solid ${color};background:color-mix(in oklch, ${color} 35%, transparent)`;

      return new Marker({ element, anchor: 'center' })
        .setLngLat(toLngLat(x, y))
        .addTo(map);
    });

    return () => pins.forEach((pin) => pin.remove());
  });

  useEffect(() => placePins(), [map, markersKey]);

  return null;
};
