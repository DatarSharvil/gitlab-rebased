import type { APIRoute } from 'astro';
import { applicationOffered } from '../../authorising/registration';
import { keepARound } from '../../bugRun/scoring';
import { theReports } from '../../serving/reports';
import { theStore } from '../../serving/store';

export const POST: APIRoute = async ({ request }) =>
  keepARound(request, {
    application: applicationOffered(),
    sessions: theStore(),
    store: theStore(),
    reports: theReports(),
  });
