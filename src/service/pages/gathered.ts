import type { APIRoute } from 'astro';
import { theSending } from '../serving/mode';

export const POST: APIRoute = ({ request }) => theSending().tell(request);
