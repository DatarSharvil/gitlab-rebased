import type { GraphData } from './graph';
import type { Positions } from './layout';
import LayoutWorker from './layout.worker?worker';

export const layOutInWorker = (graph: GraphData, signal: AbortSignal): Promise<Positions> =>
  new Promise((resolve, reject) => {
    signal.throwIfAborted();

    const worker = new LayoutWorker();
    const fail = () => {
      worker.terminate();
      reject(new Error('The layout worker failed.'));
    };

    signal.addEventListener('abort', () => worker.terminate(), { once: true });
    worker.addEventListener('message', ({ data }: MessageEvent<Positions>) => {
      worker.terminate();
      resolve(data);
    });
    worker.addEventListener('error', fail);
    worker.addEventListener('messageerror', fail);
    try {
      worker.postMessage(graph);
    } catch (error) {
      worker.terminate();
      throw error;
    }
  });
