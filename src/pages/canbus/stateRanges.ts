import type { TStates } from './types';

// [key, from, to] for each states key, in ascending order of `from`. JavaScript lists
// integer-like keys ("14") before range keys ("4-13"), so the object's own order is not usable.
export function stateRanges(states: TStates): [string, number, number][] {
  return Object.keys(states)
    .map((key): [string, number, number] => {
      const [from, to = from] = key.split('-').map(Number);
      return [key, from, to];
    })
    .sort((a, b) => a[1] - b[1]);
}
