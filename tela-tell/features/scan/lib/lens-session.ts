let lensAttachedForSession = false;

export function isLensAttachedForSession(): boolean {
  return lensAttachedForSession;
}

export function setLensAttachedForSession(attached: boolean): void {
  lensAttachedForSession = attached;
}
