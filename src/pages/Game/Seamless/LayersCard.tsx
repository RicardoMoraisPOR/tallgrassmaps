import { type CSSProperties, useId } from 'react';

import type { LayerOption } from '@/components/map/layerOption';
import type { ZoneLayer } from '@/components/map/zoneLayers';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { useSettingsStore } from '@/stores/settings';

type LayersCardProps = {
  zoneLayers: Array<ZoneLayer>;
  activeZoneLayer?: string;
  onZoneLayerChange: (id: string) => void;
  markers: Array<LayerOption>;
};

export const LayersCard = ({
  zoneLayers,
  activeZoneLayer,
  onZoneLayerChange,
  markers,
}: LayersCardProps) => {
  const saved = useSettingsStore((state) => state.mapLayers);
  const setMapLayer = useSettingsStore((state) => state.setMapLayer);
  const headingId = useId();
  const areasId = useId();
  const markersId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col rounded-sm border bg-card"
    >
      <h2
        id={headingId}
        className="p-5 text-xs font-medium tracking-wider text-muted-foreground uppercase"
      >
        Layers
      </h2>
      <div className="flex flex-col gap-6 px-5 pb-5">
        {zoneLayers.length > 1 && (
          <div className="flex flex-col gap-2">
            <h3 id={areasId} className="text-sm font-medium">
              Areas
            </h3>
            <ToggleGroup
              type="single"
              size="sm"
              spacing={1}
              aria-labelledby={areasId}
              value={activeZoneLayer}
              onValueChange={(id) => id && onZoneLayerChange(id)}
              className="w-full rounded-sm border bg-card p-1"
            >
              {zoneLayers.map(({ id, label, count }) => (
                <ToggleGroupItem
                  key={id}
                  value={id}
                  disabled={count === 0}
                  title={count === 0 ? 'Nothing mapped here yet' : undefined}
                  className="flex-1 data-[state=on]:bg-foreground data-[state=on]:text-background"
                >
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        )}
        <div className="flex flex-col gap-4">
          <h3 id={markersId} className="text-sm font-medium">
            Markers
          </h3>
          {markers.map((layer) => (
            <LayerRow
              key={layer.key}
              layer={layer}
              checked={saved[layer.key] ?? layer.defaultVisible ?? true}
              onCheckedChange={(visible) => setMapLayer(layer.key, visible)}
            />
          ))}
        </div>
      </div>
    </section>
  );
};

const LayerRow = ({
  layer,
  checked,
  onCheckedChange,
}: {
  layer: LayerOption;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) => {
  const id = useId();
  const empty = layer.count === 0;

  return (
    <div
      title={empty ? 'Nothing mapped here yet' : undefined}
      className={cn(
        'flex items-center justify-between gap-4',
        empty && 'opacity-50',
      )}
    >
      <label htmlFor={id} className="flex items-center gap-2.5 text-sm">
        <span
          aria-hidden
          className="size-3 rounded-full border-2 border-(--layer) bg-(--layer)/30"
          style={{ '--layer': layer.color } as CSSProperties}
        />
        {layer.label}
        {layer.count !== undefined && (
          <span className="text-muted-foreground tabular-nums">
            {layer.count}
          </span>
        )}
      </label>
      <Switch
        id={id}
        disabled={empty}
        checked={checked && !empty}
        onCheckedChange={onCheckedChange}
      />
    </div>
  );
};
