/**
 * Inline Blob Web Worker interval timer.
 * Immune to Chrome/Edge background-tab timer throttling so Host race clocks,
 * finish checks, and 3s heartbeats keep firing accurately even when testing
 * multiple tabs on a single PC.
 */
export interface WorkerTimerHandle {
  stop: () => void;
}

export function createWorkerInterval(intervalMs: number, onTick: () => void): WorkerTimerHandle {
  if (typeof window === 'undefined') {
    return { stop: () => {} };
  }

  if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
    try {
      const code = `
        let timer = null;
        self.onmessage = function(e) {
          if (e.data && e.data.cmd === 'start') {
            if (timer) clearInterval(timer);
            timer = setInterval(function() { self.postMessage(Date.now()); }, e.data.ms);
          } else if (e.data && e.data.cmd === 'stop') {
            if (timer) clearInterval(timer);
            timer = null;
          }
        };
      `;
      const blob = new Blob([code], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      const worker = new Worker(url);
      worker.onmessage = () => {
        onTick();
      };
      worker.postMessage({ cmd: 'start', ms: Math.max(50, intervalMs) });

      return {
        stop: () => {
          try {
            worker.postMessage({ cmd: 'stop' });
            worker.terminate();
          } catch {
            // Ignore worker shutdown errors
          }
          URL.revokeObjectURL(url);
        },
      };
    } catch {
      // Fallback below if CSP blocks blob workers
    }
  }

  const id = window.setInterval(onTick, intervalMs);
  return {
    stop: () => window.clearInterval(id),
  };
}
