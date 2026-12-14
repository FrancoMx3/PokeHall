import { useSyncExternalStore } from 'react';

/** Comparador: hasta 3 equipos guardados en localStorage como "reg/id". */
const KEY = 'pokehall:comparar';
const MAX = 3;
const listeners = new Set<() => void>();

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, MAX) : [];
  } catch {
    return [];
  }
}
let snapshot = typeof localStorage !== 'undefined' ? read() : [];

function write(list: string[]) {
  snapshot = list.slice(-MAX);
  localStorage.setItem(KEY, JSON.stringify(snapshot));
  listeners.forEach((l) => l());
}

export const compareStore = {
  toggle(ref: string) {
    write(snapshot.includes(ref) ? snapshot.filter((x) => x !== ref) : [...snapshot, ref]);
  },
  remove(ref: string) {
    write(snapshot.filter((x) => x !== ref));
  },
  set(list: string[]) {
    write(list);
  },
  max: MAX,
};

export function useCompare(): string[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
    () => snapshot,
  );
}
