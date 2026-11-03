import type { APIRoute } from 'astro';
import { theStore } from '../serving/store';
import { statsFor, statsToken } from '../stats/tallying';

export const POST: APIRoute = ({ request }) => statsFor(request, { token: statsToken(), store: theStore() });
