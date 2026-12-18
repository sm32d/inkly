import { describe, expect, it } from 'vitest';
import { liveSessions, lockName, orphanSnapshots } from './recoveryrules';

describe('recovery rules', () => {
  it('reads live sessions from lock names and ignores other locks', () => {
    const live = liveSessions([lockName('a'), 'something-else', lockName('b')]);
    expect([...live].sort()).toEqual(['a', 'b']);
  });

  it('offers only snapshots from windows that are gone, oldest first', () => {
    const snaps = [
      { id: '1', sid: 'alive', at: 5 },
      { id: '2', sid: 'dead', at: 9 },
      { id: '3', sid: 'dead2', at: 2 },
    ];
    expect(orphanSnapshots(snaps, new Set(['alive'])).map((s) => s.id)).toEqual(['3', '2']);
  });

  it('offers nothing when every window is alive', () => {
    expect(orphanSnapshots([{ id: '1', sid: 'a', at: 1 }], new Set(['a']))).toEqual([]);
  });
});
