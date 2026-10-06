import type { APIRoute } from 'astro';
import { theSending } from '../serving/mode';

export const POST: APIRoute = ({ request }) => theSending().accept(request);
