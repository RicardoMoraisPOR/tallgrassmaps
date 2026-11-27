import type { LayerOption } from '../layerOption';

export type MarkerLayerId = 'doors' | 'trainers' | 'items' | 'people';

export type MarkerLayer = {
  id: MarkerLayerId;
  label: string;
  color: string;
};

export type ZoneMarker = {
  id: string;
  layer: Exclude<MarkerLayerId, 'doors'>;
  x: number;
  y: number;
  label: string;
};

export const markerLayers: Array<MarkerLayer> = [
  { id: 'doors', label: 'Doors', color: 'var(--map-entrance)' },
  { id: 'trainers', label: 'Trainers', color: 'var(--map-trainer)' },
  { id: 'items', label: 'Items', color: 'var(--map-item)' },
  { id: 'people', label: 'People', color: 'var(--map-npc)' },
];

export const markerLayerKey = (id: MarkerLayerId) => `za-${id}`;

export const markerLayerOptions = (
  counts: Record<MarkerLayerId, number>,
): Array<LayerOption> =>
  markerLayers.map(({ id, label, color }) => ({
    key: markerLayerKey(id),
    label,
    color,
    count: counts[id],
  }));

export const isMarkerLayerVisible = (
  saved: Partial<Record<string, boolean>>,
  id: MarkerLayerId,
) => saved[markerLayerKey(id)] ?? true;
