import type { APIRoute } from 'astro';

const ASKED = [
  'host',
  'origin',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-for',
  'forwarded',
  'x-real-ip',
  'cf-connecting-ip',
  'true-client-ip',
  'x-envoy-external-address',
];

const echoed: APIRoute = ({ request }) =>
  Response.json(
    {
      url: request.url,
      headers: Object.fromEntries(ASKED.map((name) => [name, request.headers.get(name)])),
      names: [...request.headers.keys()].sort(),
    },
    { headers: { 'cache-control': 'no-store' } },
  );

export const GET = echoed;
export const POST = echoed;
