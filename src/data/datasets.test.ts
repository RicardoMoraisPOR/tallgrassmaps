import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { getGame } from './games';
import { rbyItems } from './items/rby';
import { getRegion } from './maps';
import { rbyNpcs } from './npcs/rby';
import { rbyPokedex } from './pokedex/rby';
import { zaPokedex } from './pokedex/za';
import { rbySigns } from './signs/rby';
import { rbyStaticPokemon } from './static-pokemon/rby';
import { rbyTrainers } from './trainers/rby';

const hash = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 12);

describe('RBY datasets', () => {
  it.each([
    ['items', rbyItems],
    ['npcs', rbyNpcs],
    ['pokedex', rbyPokedex],
    ['signs', rbySigns],
    ['static pokemon', rbyStaticPokemon],
    ['trainers', rbyTrainers],
  ])('keeps the %s data unchanged', (_name, data) => {
    expect(data.length).toBeGreaterThan(0);
    expect(hash(data)).toMatchSnapshot();
  });
});

describe('RBY pokedex size', () => {
  it('matches the Pokédex size of the region', () => {
    const species = new Set(rbyPokedex.map((entry) => entry.id));

    expect(getRegion('kanto-rby')?.pokedexSize).toBe(species.size);
  });
});

describe('Legends Z-A obtainable count', () => {
  it('matches the species with a source other than trading or Mystery Gift', () => {
    const base = zaPokedex.filter((entry) => entry.id <= 232);
    const forms = new Map<number, Array<(typeof base)[number]>>();

    base.forEach((entry) =>
      forms.set(entry.number, [...(forms.get(entry.number) ?? []), entry]),
    );
    const obtainable = (number: number): boolean =>
      forms
        .get(number)
        ?.some(
          (entry) =>
            entry.encounters.some(
              (encounter) =>
                encounter.method !== 'trade' &&
                encounter.method !== 'mystery-gift',
            ) ||
            (entry.evolvesFrom &&
              entry.evolvesFrom.method !== 'trade' &&
              obtainable(entry.evolvesFrom.number)),
        ) ?? false;
    const count = [...forms.keys()].filter(obtainable).length;

    expect(count).toBe(getGame('legends-za')?.obtainableWithoutTrading);
  });
});

const FACINGS = ['down', 'up', 'left', 'right'];

const spritesOf = (): Array<string> => [
  ...rbyItems.flatMap(({ sprite }) => (sprite ? [sprite] : [])),
  ...rbyNpcs.flatMap(({ sprite, dialog }) => [
    sprite,
    ...dialog.flatMap(({ gift }) => (gift ? [gift.sprite] : [])),
  ]),
  ...rbySigns.flatMap(({ sprite }) => (sprite ? [sprite] : [])),
  ...rbyStaticPokemon.flatMap(({ sprite }) => (sprite ? [sprite] : [])),
  ...rbyTrainers.flatMap(({ sprite, partner, dialog = [] }) => [
    ...(sprite ? [sprite] : []),
    ...(partner ? [partner.sprite] : []),
    ...dialog.flatMap(({ gift }) => (gift ? [gift.sprite] : [])),
  ]),
];

describe('RBY dataset shape', () => {
  it('points every sprite at an existing overworld sprite', () => {
    const missing = spritesOf().filter(
      (sprite) =>
        !sprite.startsWith('/sprites/rby/overworld/') ||
        !existsSync(join(process.cwd(), 'public', sprite)),
    );

    expect([...new Set(missing)]).toEqual([]);
  });

  it('uses known facings', () => {
    const facings = [
      ...rbyNpcs.map(({ facing }) => facing),
      ...rbyTrainers.flatMap(({ facing, partner }) => [
        ...(facing ? [facing] : []),
        ...(partner ? [partner.facing] : []),
      ]),
    ];

    expect(facings.filter((facing) => !FACINGS.includes(facing))).toEqual([]);
  });
});

describe('Legends Z-A pokedex', () => {
  it('matches the Pokédex size of the region', () => {
    const species = new Set(zaPokedex.map((entry) => entry.id));

    expect(getRegion('lumiose-za')?.pokedexSize).toBe(species.size);
  });

  it('explains how to get every Pokémon', () => {
    const unexplained = zaPokedex
      .filter((entry) => entry.encounters.length === 0 && !entry.evolvesFrom)
      .map((entry) => entry.name);

    expect(unexplained).toEqual([]);
  });

  it('only evolves from Pokémon that are in the Pokédex', () => {
    const numbers = new Set(zaPokedex.map((entry) => entry.number));
    const missing = zaPokedex.filter(
      (entry) => entry.evolvesFrom && !numbers.has(entry.evolvesFrom.number),
    );

    expect(missing.map((entry) => entry.name)).toEqual([]);
  });
});
