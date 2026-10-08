import type { GraphData } from './graph';
import { layOut } from './layout';

addEventListener('message', ({ data }: MessageEvent<GraphData>) => postMessage(layOut(data)));
