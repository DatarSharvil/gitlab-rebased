import type { APIRoute } from 'astro';
import { theSides } from '../serving/sides';

export const POST: APIRoute = ({ request }) => theSides().sending.accept(request);
