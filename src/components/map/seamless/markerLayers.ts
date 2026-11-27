import type { LayerOption } from '../layerOption';

export type MarkerLayerId = 'entrances' | 'trainers' | 'items' | 'people';

export type MarkerLayer = {
  id: MarkerLayerId;
  label: string;
  color: string;
  areas?: Array<string>;
};

export type ZoneMarker = {
  id: string;
  layer: Exclude<MarkerLayerId, 'entrances'>;
  x: number;
  y: number;
  label: string;
};

export const markerLayers: Array<MarkerLayer> = [
  {
    id: 'entrances',
    label: 'Entrances',
    color: 'var(--map-entrance)',
    areas: ['wild-zone'],
  },
  { id: 'trainers', label: 'Trainers', color: 'var(--map-trainer)' },
  { id: 'items', label: 'Items', color: 'var(--map-item)' },
  { id: 'people', label: 'People', color: 'var(--map-npc)' },
];

export const markerLayerKey = (id: MarkerLayerId) => `za-${id}`;

export const markerLayerAvailable = (
  { areas }: MarkerLayer,
  area: string | undefined,
) => !areas || (area !== undefined && areas.includes(area));

export const markerLayerOptions = (
  counts: Record<MarkerLayerId, number>,
  area: string | undefined,
): Array<LayerOption> =>
  markerLayers
    .filter((layer) => markerLayerAvailable(layer, area))
    .map(({ id, label, color }) => ({
      key: markerLayerKey(id),
      label,
      color,
      count: counts[id],
    }));

export const isMarkerLayerVisible = (
  saved: Partial<Record<string, boolean>>,
  id: MarkerLayerId,
) => saved[markerLayerKey(id)] ?? true;
