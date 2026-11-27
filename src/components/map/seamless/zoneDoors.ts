import { getLocation, type Region } from '@/data/maps';

export const doorsOf = (region: Region, selected: string | undefined) =>
  getLocation(region, selected ?? '')?.doors ?? [];
