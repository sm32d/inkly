// Which saved recovery snapshots are left over from a window that no longer exists. Pure, so it is unit-tested.

/** Each window holds a Web Lock with this name for as long as it is alive; the browser frees it if the window crashes. */
export const LOCK_PREFIX = 'inkly-window:';
export const lockName = (sid: string) => LOCK_PREFIX + sid;

/** The session ids of the windows that are alive, from the names of the locks currently held. */
export const liveSessions = (heldLockNames: string[]): Set<string> =>
  new Set(heldLockNames.filter((n) => n.startsWith(LOCK_PREFIX)).map((n) => n.slice(LOCK_PREFIX.length)));

/** Snapshots whose window is gone (it crashed or was killed), oldest first. */
export const orphanSnapshots = <T extends { sid: string; at: number }>(snaps: T[], live: Set<string>): T[] =>
  snaps.filter((s) => !live.has(s.sid)).sort((a, b) => a.at - b.at);
