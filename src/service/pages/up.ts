import type { APIRoute } from 'astro';
import { theStore } from '../serving/store';
import { upFor } from '../up/probing';

export const GET: APIRoute = () => upFor(theStore);
