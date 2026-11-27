import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';

import {
  Check,
  ChevronDown,
  Circle,
  Copy,
  Crosshair,
  Eraser,
  Eye,
  EyeOff,
  Flag,
  Hexagon,
  MapPin,
  Magnet,
  MousePointerClick,
  Plus,
  Shapes,
  Spline,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  type GeoJSONSource,
  Map as MapLibreMap,
  type MapMouseEvent,
  Marker,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

import {
  BASE_ZOOM,
  fromLngLat,
  rectBounds,
  toGlZoom,
  toLngLat,
} from '@/components/map/gl/glCoordinates';
import { GlFloorImages } from '@/components/map/gl/GlFloorImages';
import { addAnchors } from '@/components/map/gl/glLayers';
import '@/components/map/gl/glWorker';
import { GlZoomControls } from '@/components/map/gl/GlZoomControls';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Toggle } from '@/components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { getLocation, getRegion } from '@/data/maps';

type Point = [number, number];
type Mode = 'polygon' | 'circle' | 'points';
type PointStyle = 'free' | 'snap';

const REGION_ID = 'lumiose-za';
const START_CENTER: Point = [2450, 3820];
const START_ZOOM = 0;
const MIN_ZOOM = -3;
const MAX_ZOOM = 4;
const SHAPE_COLOR = '#07b85e';
const ANCHOR_TOLERANCE_PX = 14;
const toolbarButton =
  'pointer-events-auto bg-background hover:bg-muted dark:bg-background dark:hover:bg-muted';
const activeToolbarButton = 'pointer-events-auto hover:bg-primary';
const activeToolItem =
  'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary data-[state=on]:hover:text-primary-foreground';
const CIRCLE_STEPS = 48;
const ARCH_STEPS = 32;
const FULL_TURN = Math.PI * 2;

const bendElement = () => {
  const element = document.createElement('span');

  element.className = 'map-maker-point';
  element.style.cssText =
    'display:block;width:14px;height:14px;border-radius:9999px;background:#f59e0b;border:2px solid #fff;box-shadow:0 0 0 1px #0006;cursor:grab';

  return element;
};

const pointElement = () => {
  const element = document.createElement('span');

  element.className = 'map-maker-point';
  element.style.cssText =
    'display:block;width:12px;height:12px;border-radius:9999px;background:#fff;border:2px solid #07b85e;box-shadow:0 0 0 1px #0004;cursor:grab';

  return element;
};

const MODES: Array<{ id: Mode; label: string; Icon: typeof Hexagon }> = [
  { id: 'polygon', label: 'Polygon', Icon: Hexagon },
  { id: 'circle', label: 'Circle', Icon: Circle },
  { id: 'points', label: 'Points', Icon: MapPin },
];

const POINT_STYLES: Array<{
  id: PointStyle;
  label: string;
  Icon: typeof Hexagon;
}> = [
  { id: 'snap', label: 'Snap to shapes', Icon: Magnet },
  { id: 'free', label: 'Place anywhere', Icon: MousePointerClick },
];

const radiusOf = ([cx, cy]: Point, [ex, ey]: Point) =>
  Math.round(Math.hypot(ex - cx, ey - cy));

const circleOutline = (center: Point, radius: number): Array<Point> =>
  Array.from({ length: CIRCLE_STEPS }, (_, step) => {
    const angle = (step / CIRCLE_STEPS) * Math.PI * 2;

    return [
      Math.round(center[0] + Math.cos(angle) * radius),
      Math.round(center[1] + Math.sin(angle) * radius),
    ];
  });

type Arch = { id: number; index: number; bend: Point };

const midpoint = ([ax, ay]: Point, [bx, by]: Point): Point => [
  Math.round((ax + bx) / 2),
  Math.round((ay + by) / 2),
];

const archOutline = (start: Point, end: Point, bend: Point): Array<Point> => {
  const [ax, ay] = start;
  const [bx, by] = bend;
  const [cx, cy] = end;
  const determinant = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));

  if (Math.abs(determinant) < 1e-6) return [start, end];

  const aa = ax * ax + ay * ay;
  const bb = bx * bx + by * by;
  const cc = cx * cx + cy * cy;
  const centerX =
    (aa * (by - cy) + bb * (cy - ay) + cc * (ay - by)) / determinant;
  const centerY =
    (aa * (cx - bx) + bb * (ax - cx) + cc * (bx - ax)) / determinant;
  const radius = Math.hypot(ax - centerX, ay - centerY);
  const angleOf = ([x, y]: Point) => Math.atan2(y - centerY, x - centerX);
  const wrap = (angle: number) => ((angle % FULL_TURN) + FULL_TURN) % FULL_TURN;
  const from = angleOf(start);
  const counterclockwise = wrap(angleOf(end) - from);
  const sweep =
    wrap(angleOf(bend) - from) <= counterclockwise
      ? counterclockwise
      : counterclockwise - FULL_TURN;

  const outline = Array.from({ length: ARCH_STEPS + 1 }, (_, step): Point => {
    const angle = from + (sweep * step) / ARCH_STEPS;

    return [
      Math.round(centerX + Math.cos(angle) * radius),
      Math.round(centerY + Math.sin(angle) * radius),
    ];
  });

  return outline.filter(
    ([x, y], index) =>
      index === 0 || x !== outline[index - 1][0] || y !== outline[index - 1][1],
  );
};

const archedPoints = (points: Array<Point>, { index, bend }: Arch) => {
  if (index >= points.length) return points;

  const curve = archOutline(
    points[index],
    points[(index + 1) % points.length],
    bend,
  ).slice(1, -1);

  return [...points.slice(0, index + 1), ...curve, ...points.slice(index + 1)];
};

const formatPoints = (points: Array<Point>) =>
  `[\n${points.map(([x, y]) => `  [${x}, ${y}],`).join('\n')}\n]`;

const nearestEdge = (points: Array<Point>, [px, py]: Point) => {
  const edges = points.length >= 3 ? points.length : points.length - 1;
  let best: { index: number; point: Point; distance: number } | undefined;

  for (let i = 0; i < edges; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[(i + 1) % points.length];
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    const t =
      lengthSquared === 0
        ? 0
        : Math.max(
            0,
            Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared),
          );
    const x = ax + t * dx;
    const y = ay + t * dy;
    const distance = Math.hypot(px - x, py - y);

    if (!best || distance < best.distance) {
      best = { index: i + 1, point: [Math.round(x), Math.round(y)], distance };
    }
  }

  return best;
};

const nearestBorder = (shapes: Array<Array<Point>>, point: Point) =>
  shapes
    .map((outline) => nearestEdge(outline, point))
    .reduce<ReturnType<typeof nearestEdge>>(
      (best, edge) =>
        !best || (edge && edge.distance < best.distance) ? edge : best,
      undefined,
    );

const nearestVertex = (shapes: Array<Array<Point>>, [px, py]: Point) =>
  shapes
    .flat()
    .reduce<{ point: Point; distance: number } | undefined>((best, point) => {
      const distance = Math.hypot(point[0] - px, point[1] - py);

      return !best || distance < best.distance ? { point, distance } : best;
    }, undefined);

type MakerMapProps = {
  region: NonNullable<ReturnType<typeof getRegion>>;
  points: Array<Point>;
  shape: Array<Point>;
  references: Array<{ target: string; outline: Array<Point> }>;
  showReference: boolean;
  onAdd: (point: Point, unitsPerPixel: number) => void;
  onMove: (index: number, point: Point) => void;
  onRemove: (index: number) => void;
  bend?: { id: number; point: Point };
  onBend: (point: Point) => void;
  deleting: boolean;
  picking: boolean;
};

const lineOf = (outline: Array<Point>) =>
  outline.map(([x, y]) => toLngLat(x, y));

const ringOf = (outline: Array<Point>) => [
  ...lineOf(outline),
  toLngLat(...outline[0]),
];

const MakerMap = ({
  region,
  points,
  shape,
  references,
  showReference,
  onAdd,
  onMove,
  onRemove,
  bend,
  onBend,
  deleting,
  picking,
}: MakerMapProps) => {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap>();

  const clickMap = useEffectEvent(
    (instance: MapLibreMap, event: MapMouseEvent) => {
      const { x, y } = fromLngLat(event.lngLat);

      onAdd(
        [Math.round(x), Math.round(y)],
        1 / 2 ** (instance.getZoom() - BASE_ZOOM),
      );
    },
  );
  const moveMarker = useEffectEvent((index: number, point: Point) =>
    onMove(index, point),
  );
  const removeMarker = useEffectEvent((index: number) => onRemove(index));
  const clickMarker = useEffectEvent((index: number) => {
    if (deleting) onRemove(index);
  });
  const moveBend = useEffectEvent((point: Point) => onBend(point));
  const startBend = useEffectEvent(() => bend?.point);
  const bendId = bend?.id;

  useEffect(() => {
    const element = container.current;

    if (!element) return undefined;

    const instance = new MapLibreMap({
      container: element,
      style: { version: 8, sources: {}, layers: [] },
      center: toLngLat(...START_CENTER),
      zoom: toGlZoom(START_ZOOM),
      minZoom: toGlZoom(MIN_ZOOM),
      maxZoom: toGlZoom(MAX_ZOOM),
      maxBounds: rectBounds(0, 0, region.width, region.height),
      pitch: 0,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      doubleClickZoom: false,
      renderWorldCopies: false,
      attributionControl: false,
      fadeDuration: 0,
    });

    instance.touchZoomRotate.disableRotation();
    instance.getCanvas().style.cursor = 'crosshair';
    instance.on('load', () => {
      addAnchors(instance);
      instance.addSource('references', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      instance.addSource('reference-vertices', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      instance.addSource('shape', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      instance.addLayer(
        {
          id: 'references-line',
          type: 'line',
          source: 'references',
          paint: {
            'line-color': '#e11d48',
            'line-width': 2,
            'line-dasharray': [3, 3],
          },
        },
        'z-shapes',
      );
      instance.addLayer(
        {
          id: 'references-vertices',
          type: 'circle',
          source: 'reference-vertices',
          layout: { visibility: 'none' },
          paint: {
            'circle-radius': 4.5,
            'circle-color': '#ffffff',
            'circle-stroke-color': '#e11d48',
            'circle-stroke-width': 2,
          },
        },
        'z-shapes',
      );
      instance.addLayer(
        {
          id: 'shape-fill',
          type: 'fill',
          source: 'shape',
          filter: ['==', ['geometry-type'], 'Polygon'],
          paint: { 'fill-color': SHAPE_COLOR, 'fill-opacity': 0.3 },
        },
        'z-shapes',
      );
      instance.addLayer(
        {
          id: 'shape-line',
          type: 'line',
          source: 'shape',
          paint: { 'line-color': SHAPE_COLOR, 'line-width': 2 },
        },
        'z-shapes',
      );
      instance.on('click', (event: MapMouseEvent) => {
        if (
          (event.originalEvent.target as HTMLElement | null)?.closest(
            '.map-maker-point',
          )
        )
          return;

        clickMap(instance, event);
      });
      setMap(instance);
    });

    return () => {
      setMap(undefined);
      instance.remove();
    };
  }, [region.id, region.width, region.height]);

  useEffect(() => {
    if (!map) return;

    (map.getSource('references') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: references.map(({ outline }, index) => ({
        type: 'Feature',
        properties: { index },
        geometry: { type: 'Polygon', coordinates: [ringOf(outline)] },
      })),
    });

    const vertices = new Map<string, Point>();

    references.forEach(({ outline }) =>
      outline.forEach((vertex) => vertices.set(vertex.join(','), vertex)),
    );

    (map.getSource('reference-vertices') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: [...vertices.values()].map(([x, y]) => ({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Point', coordinates: toLngLat(x, y) },
      })),
    });
  }, [map, references]);

  useEffect(() => {
    if (!map) return;

    map.setLayoutProperty(
      'references-vertices',
      'visibility',
      picking && showReference ? 'visible' : 'none',
    );
  }, [map, picking, showReference]);

  useEffect(() => {
    if (!map) return;

    const visibility = showReference ? 'visible' : 'none';

    map.setLayoutProperty('references-line', 'visibility', visibility);
  }, [map, showReference]);

  useEffect(() => {
    if (!map) return;

    const lines =
      shape.length > 2
        ? [
            {
              type: 'Feature' as const,
              properties: {},
              geometry: {
                type: 'Polygon' as const,
                coordinates: [ringOf(shape)],
              },
            },
          ]
        : shape.length > 1
          ? [
              {
                type: 'Feature' as const,
                properties: {},
                geometry: {
                  type: 'LineString' as const,
                  coordinates: lineOf(shape),
                },
              },
            ]
          : [];

    (map.getSource('shape') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: lines,
    });
  }, [map, shape]);

  useEffect(() => {
    if (!map) return undefined;

    const markers = points.map(([x, y], index) => {
      const element = pointElement();
      const marker = new Marker({ element, draggable: true })
        .setLngLat(toLngLat(x, y))
        .addTo(map);

      marker.on('dragend', () => {
        const { x: dx, y: dy } = fromLngLat(marker.getLngLat());

        moveMarker(index, [Math.round(dx), Math.round(dy)]);
      });
      if (deleting) element.style.cursor = 'pointer';

      element.addEventListener('click', () => clickMarker(index));
      element.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        removeMarker(index);
      });

      return marker;
    });

    return () => markers.forEach((marker) => marker.remove());
  }, [map, points, deleting]);

  useEffect(() => {
    const start = startBend();

    if (!map || bendId === undefined || !start) return undefined;

    const marker = new Marker({ element: bendElement(), draggable: true })
      .setLngLat(toLngLat(...start))
      .addTo(map);

    marker.on('drag', () => {
      const { x, y } = fromLngLat(marker.getLngLat());

      moveBend([Math.round(x), Math.round(y)]);
    });

    return () => {
      marker.remove();
    };
  }, [map, bendId]);

  return (
    <>
      <div ref={container} style={{ position: 'absolute', inset: 0 }} />
      {map && (
        <>
          <GlFloorImages map={map} image={region} />
          <GlZoomControls
            map={map}
            width={region.width}
            height={region.height}
            position="bottomleft"
          />
        </>
      )}
    </>
  );
};

export const MapMakerPage = () => {
  const region = getRegion(REGION_ID);
  const [mode, setMode] = useState<Mode>('polygon');
  const [points, setPoints] = useState<Array<Point>>([]);
  const [pointStyle, setPointStyle] = useState<PointStyle>('snap');
  const [anchorMode, setAnchorMode] = useState(false);
  const [archMode, setArchMode] = useState(false);
  const [deleteMode, setDeleteMode] = useState(false);
  const [pickMode, setPickMode] = useState(false);
  const [arch, setArch] = useState<Arch>();
  const archCount = useRef(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showReference, setShowReference] = useState(true);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const references = useMemo(
    () =>
      region?.hotspots.flatMap(({ target, shape, parts = [] }) => {
        const name = getLocation(region, target)?.name ?? target;

        return shape
          ? [shape, ...parts].map((outline, index) => ({
              target,
              label: index === 0 ? name : `${name} (part ${index + 1})`,
              outline,
            }))
          : [];
      }) ?? [],
    [region],
  );
  const shape = useMemo(
    () =>
      mode === 'points'
        ? []
        : mode === 'circle' && points.length === 2
          ? circleOutline(points[0], radiusOf(points[0], points[1]))
          : arch
            ? archedPoints(points, arch)
            : points,
    [mode, points, arch],
  );

  if (!region) return null;

  const circle =
    mode === 'circle' && points.length === 2
      ? { center: points[0], radius: radiusOf(points[0], points[1]) }
      : undefined;
  const anchoring = anchorMode && mode === 'polygon' && points.length >= 2;
  const picking = pickMode && mode === 'polygon' && showReference;
  const tool = deleteMode
    ? 'delete'
    : archMode
      ? 'arch'
      : anchoring
        ? 'anchor'
        : picking
          ? 'pick'
          : '';
  const CurrentMode = MODES.find(({ id }) => id === mode)!;
  const style: PointStyle = showReference ? pointStyle : 'free';
  const styles = POINT_STYLES.filter(
    ({ id }) => id !== 'snap' || showReference,
  );
  const CurrentStyle = POINT_STYLES.find(({ id }) => id === style)!;
  const editable = mode === 'polygon' && points.length >= 2;
  const complete = circle
    ? true
    : mode === 'points'
      ? points.length > 0
      : points.length >= 3;
  const data = circle
    ? `{\n  "center": [${circle.center.join(', ')}],\n  "radius": ${circle.radius},\n  "outline": ${formatPoints(shape).replaceAll('\n', '\n  ')}\n}`
    : formatPoints(arch ? shape : points);

  const commitArch = () => {
    if (!arch) return;

    setPoints(shape);
    setArch(undefined);
  };

  const addPoint = (point: Point, unitsPerPixel: number) => {
    if (deleteMode) return;

    if (picking) {
      const vertex = nearestVertex(
        references.map(({ outline }) => outline),
        point,
      );

      if (vertex && vertex.distance <= ANCHOR_TOLERANCE_PX * unitsPerPixel) {
        setPoints((current) => {
          const last = current.at(-1);

          return last &&
            last[0] === vertex.point[0] &&
            last[1] === vertex.point[1]
            ? current
            : [...current, vertex.point];
        });
      }

      return;
    }

    if (archMode) {
      const base = arch ? shape : points;
      const edge = nearestEdge(base, point);

      if (edge && edge.distance <= ANCHOR_TOLERANCE_PX * unitsPerPixel) {
        const index = edge.index - 1;

        archCount.current += 1;
        setPoints(base);
        setArch({
          id: archCount.current,
          index,
          bend: midpoint(base[index], base[(index + 1) % base.length]),
        });
      }

      return;
    }

    if (anchoring) {
      const edge = nearestEdge(points, point);

      if (edge && edge.distance <= ANCHOR_TOLERANCE_PX * unitsPerPixel) {
        setPoints((current) => [
          ...current.slice(0, edge.index),
          edge.point,
          ...current.slice(edge.index),
        ]);
      }

      return;
    }

    if (mode === 'points' && style === 'snap') {
      const edge = nearestBorder(
        references.map(({ outline }) => outline),
        point,
      );

      if (edge && edge.distance <= ANCHOR_TOLERANCE_PX * unitsPerPixel) {
        setPoints((current) => [...current, edge.point]);
      }

      return;
    }

    setPoints((current) =>
      mode === 'circle' && current.length >= 2 ? [point] : [...current, point],
    );
  };

  const copyShape = (outline: Array<Point>) => {
    setPickMode(false);
    setAnchorMode(false);
    setArchMode(false);
    setDeleteMode(false);
    setArch(undefined);
    setMode('polygon');
    setPoints(outline.map(([x, y]) => [x, y]));
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setPickMode(false);
    setAnchorMode(false);
    setArchMode(false);
    setDeleteMode(false);
    setArch(undefined);
    setPoints([]);
  };

  const chooseTool = (next: string) => {
    commitArch();
    setPickMode(next === 'pick');
    setAnchorMode(next === 'anchor');
    setArchMode(next === 'arch');
    setDeleteMode(next === 'delete');
  };

  const clearPoints = () => {
    setArch(undefined);
    setPoints([]);
    setConfirmClear(false);
  };

  const movePoint = (index: number, point: Point) =>
    setPoints((current) =>
      current.map((existing, i) => (i === index ? point : existing)),
    );

  const copy = async () => {
    await navigator.clipboard.writeText(data);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-40 bg-background">
      <div className="absolute inset-0 isolate overflow-hidden bg-muted">
        <MakerMap
          region={region}
          points={points}
          shape={shape}
          references={references}
          showReference={showReference}
          onAdd={addPoint}
          onMove={movePoint}
          onRemove={(index) => {
            setArch(undefined);
            setPoints((current) => current.filter((_, i) => i !== index));
          }}
          deleting={deleteMode}
          picking={picking}
          bend={arch && { id: arch.id, point: arch.bend }}
          onBend={(bend) =>
            setArch((current) => current && { ...current, bend })
          }
        />
      </div>
      <div className="pointer-events-none absolute top-14 right-3 z-[1100] flex flex-col items-end gap-2">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className={toolbarButton}>
                <CurrentMode.Icon /> {CurrentMode.label}
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuRadioGroup
                value={mode}
                onValueChange={(next) => switchMode(next as Mode)}
              >
                {MODES.map(({ id, label, Icon }) => (
                  <DropdownMenuRadioItem key={id} value={id}>
                    <Icon /> {label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          {mode === 'points' && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  className={toolbarButton}
                  disabled={points.length > 0}
                >
                  <CurrentStyle.Icon /> {CurrentStyle.label}
                  <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuRadioGroup
                  value={style}
                  onValueChange={(next) => setPointStyle(next as PointStyle)}
                >
                  {styles.map(({ id, label, Icon }) => (
                    <DropdownMenuRadioItem key={id} value={id}>
                      <Icon /> {label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <ToggleGroup
            type="single"
            variant="outline"
            spacing={0}
            value={tool}
            onValueChange={chooseTool}
            className="pointer-events-auto bg-background"
          >
            <ToggleGroupItem
              className={activeToolItem}
              value="pick"
              aria-label="Pick existing points"
              title="Pick existing points"
              disabled={mode !== 'polygon' || !showReference}
            >
              <Crosshair />
            </ToggleGroupItem>
            <ToggleGroupItem
              className={activeToolItem}
              value="anchor"
              aria-label="Add anchor point"
              title="Add anchor point"
              disabled={!editable}
            >
              <Plus />
            </ToggleGroupItem>
            <ToggleGroupItem
              className={activeToolItem}
              value="arch"
              aria-label="Arch an edge"
              title="Arch an edge"
              disabled={!editable}
            >
              <Spline />
            </ToggleGroupItem>
            <ToggleGroupItem
              className={activeToolItem}
              value="delete"
              aria-label="Delete anchor point"
              title="Delete anchor point"
              disabled={mode === 'circle' || points.length === 0}
            >
              <Trash2 />
            </ToggleGroupItem>
          </ToggleGroup>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className={toolbarButton}>
                <Shapes /> Existing shapes <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-96 w-56">
              {references.map(({ label, outline }) => (
                <DropdownMenuItem
                  key={label}
                  onSelect={() => {
                    setShowReference(true);
                    copyShape(outline);
                  }}
                >
                  <MousePointerClick /> {label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Toggle
            variant="outline"
            pressed={showReference}
            onPressedChange={setShowReference}
            aria-label="Show existing shapes"
            title={
              showReference ? 'Hide existing shapes' : 'Show existing shapes'
            }
            className="pointer-events-auto bg-background"
          >
            {showReference ? <Eye /> : <EyeOff />}
          </Toggle>
        </div>
        {arch && (
          <Button className={activeToolbarButton} onClick={commitArch}>
            <Check /> Apply arch
          </Button>
        )}
      </div>
      <div className="pointer-events-none absolute right-3 bottom-3 z-[1000] flex items-center gap-2">
        <Button
          variant="outline"
          className={toolbarButton}
          disabled={points.length === 0}
          onClick={() => {
            setArch(undefined);
            setPoints((current) => current.slice(0, -1));
          }}
        >
          <Undo2 /> Undo
        </Button>
        <Button
          variant="outline"
          className={toolbarButton}
          disabled={points.length === 0}
          onClick={() => setConfirmClear(true)}
        >
          <Eraser /> Clear
        </Button>
        <Button
          className={activeToolbarButton}
          disabled={!complete}
          onClick={() => setOpen(true)}
        >
          <Flag /> Finish
        </Button>
      </div>
      <Dialog open={confirmClear} onOpenChange={setConfirmClear}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Clear all points?</DialogTitle>
            <DialogDescription>
              This removes the {points.length} points of the shape you are
              drawing. Existing shapes are not affected.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmClear(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={clearPoints}>
              <Eraser /> Clear
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Shape data</DialogTitle>
            <DialogDescription>
              {circle
                ? `Circle with radius ${circle.radius}, plus its ${CIRCLE_STEPS}-point outline`
                : `${points.length} points`}{' '}
              in Lumiose Town Map pixels (x, y). Copy this and send it over.
            </DialogDescription>
          </DialogHeader>
          <textarea
            readOnly
            value={data}
            onFocus={(event) => event.currentTarget.select()}
            className="h-64 w-full resize-none rounded-sm border bg-muted/40 p-2 font-mono text-xs"
          />
          <Button onClick={copy}>
            {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy data'}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
};
