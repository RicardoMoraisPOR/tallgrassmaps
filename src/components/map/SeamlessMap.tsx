import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

import { getLocation, type Region } from '@/data/maps';
import { cn } from '@/lib/utils';
import { useSettingsStore } from '@/stores/settings';

import { toGlZoom, toLngLat } from './gl/glCoordinates';
import { GlFloorImages } from './gl/GlFloorImages';
import { addAnchors } from './gl/glLayers';
import './gl/glWorker';
import { GlZoomControls } from './gl/GlZoomControls';
import type { ZoomPosition } from './MapZoomControls';
import { DoorMarkers } from './seamless/DoorMarkers';
import {
  isMarkerLayerVisible,
  markerLayerAvailable,
  markerLayers,
  type MarkerLayerId,
  type ZoneMarker,
} from './seamless/markerLayers';
import { MarkerPins } from './seamless/MarkerPins';
import { FULL_LAYER } from './seamless/useZoneLayers';
import { ZoneCamera } from './seamless/ZoneCamera';
import { doorsOf } from './seamless/zoneDoors';
import { focusRect, type Zone } from './seamless/zoneGeometry';
import { ZoneShapes } from './seamless/ZoneShapes';
import { zoneLayerOf } from './zoneLayers';

const MAX_ZOOM = 3;
const TOOLTIP_GAP = 14;

type SeamlessMapProps = {
  region: Region;
  selected?: string;
  onSelect: (target: string) => void;
  rightInset?: number;
  zoomPosition?: ZoomPosition;
  markers?: Array<ZoneMarker>;
  activeLayer?: string;
  className?: string;
};

export const SeamlessMap = ({
  region,
  selected,
  onSelect,
  rightInset = 0,
  zoomPosition,
  markers = [],
  activeLayer,
  className,
}: SeamlessMapProps) => {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap>();
  const [crispZoom, setCrispZoom] = useState<number>();
  const [hover, setHover] = useState<{ name: string; x: number; y: number }>();
  const [seen, setSeen] = useState(selected);
  const savedLayers = useSettingsStore((state) => state.mapLayers);

  useEffect(() => {
    const element = container.current;

    if (!element) return undefined;

    const instance = new MapLibreMap({
      container: element,
      style: { version: 8, sources: {}, layers: [] },
      center: toLngLat(region.width / 2, region.height / 2),
      zoom: toGlZoom(0),
      maxZoom: toGlZoom(MAX_ZOOM),
      pitch: 0,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      renderWorldCopies: false,
      attributionControl: false,
      fadeDuration: 0,
    });

    instance.touchZoomRotate.disableRotation();
    instance.on('load', () => {
      addAnchors(instance);
      setMap(instance);
    });

    return () => {
      setMap(undefined);
      instance.remove();
    };
  }, [region.id, region.width, region.height]);

  const onMinZoom = useCallback(
    (zoom: number) =>
      setCrispZoom((current) =>
        current !== undefined && Math.abs(current - zoom) < 0.01
          ? current
          : zoom,
      ),
    [],
  );

  const zones = useMemo(
    () =>
      region.hotspots.flatMap((hotspot, index): Array<Zone> =>
        hotspot.shape
          ? [
              {
                index,
                target: hotspot.target,
                layer: zoneLayerOf(region, hotspot.target),
                name:
                  getLocation(region, hotspot.target)?.name ?? hotspot.target,
                hotspot: { ...hotspot, shape: hotspot.shape },
                focus: focusRect(hotspot, region),
              },
            ]
          : [],
      ),
    [region],
  );
  const current = zones.find((zone) => zone.target === selected);

  if (seen !== selected) {
    setSeen(selected);
    setHover(undefined);
  }

  const full = activeLayer === FULL_LAYER;
  const visibleZones = useMemo(
    () =>
      zones.filter(
        (zone) =>
          (!zone.layer ||
            zone.layer === activeLayer ||
            zone.target === selected) &&
          (!full || zone.target === selected),
      ),
    [zones, activeLayer, selected, full],
  );
  const doors = useMemo(() => doorsOf(region, selected), [region, selected]);

  const isShown = (id: MarkerLayerId) =>
    isMarkerLayerVisible(savedLayers, id) &&
    markerLayerAvailable(
      markerLayers.find((layer) => layer.id === id)!,
      activeLayer,
    );
  const shownMarkers = markers.filter((marker) => isShown(marker.layer));

  return (
    <div
      className={cn('relative isolate overflow-hidden', className)}
      style={{ background: 'var(--muted)' }}
    >
      <div ref={container} style={{ position: 'absolute', inset: 0 }} />
      {map && (
        <>
          {crispZoom !== undefined && (
            <GlFloorImages map={map} image={region} crispZoom={crispZoom} />
          )}
          <ZoneCamera
            map={map}
            region={region}
            zone={current}
            rightInset={rightInset}
            onMinZoom={onMinZoom}
          />
          <ZoneShapes
            map={map}
            zones={visibleZones}
            selected={selected}
            onSelect={onSelect}
            onHover={setHover}
          />
          <DoorMarkers map={map} doors={isShown('entrances') ? doors : []} />
          <MarkerPins map={map} markers={shownMarkers} />
          <GlZoomControls
            map={map}
            width={region.width}
            height={region.height}
            position={zoomPosition ?? 'topleft'}
          />
        </>
      )}
      {hover && (
        <div
          className="zone-tooltip pointer-events-none absolute z-1000"
          style={{
            left: hover.x,
            top: hover.y - TOOLTIP_GAP,
            transform: 'translate(-50%, -100%)',
          }}
        >
          <ZoneName name={hover.name} />
        </div>
      )}
    </div>
  );
};

const ZoneName = ({ name }: { name: string }) => {
  const [, text, number] = name.match(/^(.*?)\s*(\d+)$/) ?? [];

  return number ? (
    <>
      {text}
      <span className="zone-tooltip-number">{number}</span>
    </>
  ) : (
    name
  );
};
