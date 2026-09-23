import type { APIRoute } from 'astro';
import { alive } from '../up/probing';

export const GET: APIRoute = () => alive();
