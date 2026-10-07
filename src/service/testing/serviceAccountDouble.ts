export const THE_INSTANCE_URL = 'https://gitlab.example.com';

export const A_SERVICE_ACCOUNT_TOKEN = 'the-service-accounts-own-token';

export const ROTATED_TOKEN = 'the-token-rotation-issued';

const SELF = '/api/v4/personal_access_tokens/self';

const anAnswer = (body: unknown, status = 200): Response => Response.json(body, { status });

export const instanceHolding = ({ expiresAt = '2027-12-31' as string | null, groups = 0, projects = 0 } = {}) => {
  const asked: { readonly url: string; readonly method: string; readonly body: string }[] = [];

  const send: typeof fetch = async (input, init) => {
    const { pathname, searchParams } = new URL(String(input));

    asked.push({ url: String(input), method: init?.method ?? 'GET', body: String(init?.body ?? '') });

    if (new Headers(init?.headers).get('private-token') !== A_SERVICE_ACCOUNT_TOKEN) return anAnswer({}, 401);
    if (pathname === `${SELF}/rotate`) return anAnswer({ token: ROTATED_TOKEN });
    if (pathname === `${SELF}/associations`) {
      if (searchParams.get('min_access_level') !== '10') return anAnswer({ message: '500 Internal Server Error' }, 500);
      return anAnswer({ groups: Array(groups).fill({ id: 1 }), projects: Array(projects).fill({ id: 1 }) });
    }
    return anAnswer({ expires_at: expiresAt });
  };

  return { asked, send };
};
