import { Gamepad2, Layers } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { useNavigate } from 'react-router';

import {
  markerLayerOptions,
  type ZoneMarker,
} from '@/components/map/seamless/markerLayers';
import { useZoneLayers } from '@/components/map/seamless/useZoneLayers';
import { doorsOf } from '@/components/map/seamless/zoneDoors';
import { SeamlessMap } from '@/components/map/SeamlessMap';
import { trainersFor } from '@/data/trainers';
import { useGameRoute } from '@/hooks/useGameRoute';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { DESKTOP_QUERY } from '@/lib/breakpoints';
import { easeOutSoft } from '@/lib/motion';
import { NotFoundPage } from '@/pages/NotFound/NotFoundPage';

import { AsideCard, GameAside } from '../GameAside';
import { Pokedex } from '../Pokedex/Pokedex';
import { GameInfoCard } from '../Region/GameInfoCard';
import { LayersCard } from './LayersCard';
import { ZonePanel } from './ZonePanel';

const ASIDE_INSET = 392;

const OFFSCREEN = { x: '115%', opacity: 0 };
const ENTER = { duration: 0.35, ease: easeOutSoft };
const EXIT = { duration: 0.25, ease: easeOutSoft };

type GameRoute = NonNullable<ReturnType<typeof useGameRoute>>;

export const SeamlessMapPage = () => {
  const route = useGameRoute();

  return route?.trail ? (
    <SeamlessMapView route={route} trail={route.trail} />
  ) : (
    <NotFoundPage />
  );
};

const SeamlessMapView = ({
  route,
  trail,
}: {
  route: GameRoute;
  trail: NonNullable<GameRoute['trail']>;
}) => {
  const navigate = useNavigate();
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const { game, region, href } = route;
  const zone = trail[0];
  const zoneLayers = useZoneLayers(region, zone?.id);
  const markers: Array<ZoneMarker> = [
    ...(trainersFor(region.versionGroup) ?? []).flatMap(
      ({ name, trainerClass, games, x, y }) =>
        games.includes(game.id) && x !== undefined && y !== undefined
          ? [
              {
                id: `trainer-${name}-${x}-${y}`,
                layer: 'trainers' as const,
                x,
                y,
                label: `${trainerClass} ${name}`,
              },
            ]
          : [],
    ),
  ];
  const countOf = (layer: ZoneMarker['layer']) =>
    markers.filter((marker) => marker.layer === layer).length;
  const layerOptions = markerLayerOptions(
    {
      entrances: doorsOf(region, zone?.id).length,
      trainers: countOf('trainers'),
      items: countOf('items'),
      people: countOf('people'),
    },
    zoneLayers.active,
  );

  return (
    <>
      <div className="relative h-[max(30rem,calc(100svh-3.5rem-1px))] overflow-x-clip">
        <div className="absolute inset-x-0 -top-[57px] bottom-0">
          <div className="absolute inset-0 overflow-hidden">
            <SeamlessMap
              region={region}
              selected={zone?.id}
              onSelect={(target) => navigate(href(target))}
              rightInset={desktop ? ASIDE_INSET : 0}
              zoomPosition="bottomleft"
              markers={markers}
              activeLayer={zoneLayers.active}
              className="size-full"
            />
          </div>
        </div>
        <GameAside>
          <AsideCard icon={Layers} label="Layers" defaultOpen>
            <LayersCard
              zoneLayers={zoneLayers.layers}
              activeZoneLayer={zoneLayers.active}
              onZoneLayerChange={(id) => {
                zoneLayers.choose(id);

                if (zone) navigate(href(''));
              }}
              markers={layerOptions}
            />
          </AsideCard>
          <AnimatePresence mode="wait" initial={false}>
            <m.div
              key={zone ? 'zone' : 'overview'}
              initial={OFFSCREEN}
              animate={{ x: 0, opacity: 1, transition: ENTER }}
              exit={{ ...OFFSCREEN, transition: EXIT }}
              className="flex min-h-0 flex-1 flex-col gap-3"
            >
              {zone ? (
                <ZonePanel
                  key={zone.id}
                  game={game}
                  region={region}
                  zone={zone}
                  href={href}
                />
              ) : (
                <>
                  <AsideCard icon={Gamepad2} label="Game info" drawer>
                    <GameInfoCard game={game} region={region} pageButton />
                  </AsideCard>
                </>
              )}
            </m.div>
          </AnimatePresence>
        </GameAside>
      </div>
      <Pokedex game={game} region={region} href={href} />
    </>
  );
};
