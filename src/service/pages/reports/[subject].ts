import type { APIRoute } from 'astro';
import { yearsFor } from '../../serving/reports';

/**
 * Which years a subject has a report here. Signing in tells a browser a username and no year, so
 * this is how the page that offers somebody their own report finds it without guessing.
 *
 * An endpoint rather than a list handed to the page: the whole index is every subject the service
 * holds a report for, and nobody asking about themselves needs to be told about everybody.
 */
export const GET: APIRoute = ({ params }) => {
  const subject = params.subject ?? '';

  return Response.json(
    { subject, years: yearsFor(subject) },
    // A year a subject has is public — the page it addresses answers to anyone — but it is one row
    // of a store that changes, so it is revalidated rather than kept.
    { headers: { 'cache-control': 'no-cache' } },
  );
};
