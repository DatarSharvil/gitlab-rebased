import type { APIRoute } from 'astro';
import { applicationOffered } from '../authorising/registration';
import { theStore } from '../serving/store';
import { type Signing, signIn, signOut, whoIsSignedIn } from '../session/signing';

const signing = (): Signing => ({ application: applicationOffered(), sessions: theStore() });

export const POST: APIRoute = ({ request }) => signIn(request, signing());

export const GET: APIRoute = ({ request }) => whoIsSignedIn(request, signing());

export const DELETE: APIRoute = ({ request }) => signOut(request, signing());
