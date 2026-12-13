import { useEffect } from 'react';

export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }

    let cancelled = false;
    let sentinel: WakeLockSentinel | null = null;

    const releaseSentinel = async () => {
      if (!sentinel) return;
      const target = sentinel;
      sentinel = null;
      if (!target.released) {
        try {
          await target.release();
        } catch (err) {
          console.warn('WakeLock serbest bırakılamadı:', err);
        }
      }
    };

    const requestWakeLock = async () => {
      if (cancelled || document.visibilityState === 'hidden') return;
      if (sentinel && !sentinel.released) return;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (cancelled) {
          await lock.release().catch((err) => {
            console.warn('İptal edilen WakeLock serbest bırakılamadı:', err);
          });
          return;
        }
        sentinel = lock;
        lock.addEventListener('release', () => {
          if (sentinel === lock) {
            sentinel = null;
          }
        });
      } catch (err) {
        console.warn('WakeLock alınamadı:', err);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
      }
    };

    void requestWakeLock();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      void releaseSentinel();
    };
  }, [active]);
}
