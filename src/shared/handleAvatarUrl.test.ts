import { describe, expect, it } from 'vitest';
import { formatAvatarUrl, instanceAvatarUrl } from './handleAvatarUrl';

describe('formatAvatarUrl', () => {
  it('prepends gitlab.com to a relative path when no instance is given', () => {
    expect(formatAvatarUrl('/uploads/-/system/user/avatar/1/avatar.png')).toBe(
      'https://gitlab.com/uploads/-/system/user/avatar/1/avatar.png',
    );
  });

  it('prepends the instance to a relative path when one is given', () => {
    expect(formatAvatarUrl('/uploads/-/system/user/avatar/1/avatar.png', 'https://gitlab.example.com')).toBe(
      'https://gitlab.example.com/uploads/-/system/user/avatar/1/avatar.png',
    );
  });

  it('leaves a self-hosted absolute URL alone', () => {
    const absolute = 'https://gitlab.example.com/uploads/-/system/user/avatar/666/avatar.png';

    expect(formatAvatarUrl(absolute)).toBe(absolute);
    expect(formatAvatarUrl(absolute, 'https://gitlab.example.com')).toBe(absolute);
  });

  it('leaves an absolute URL alone even when it belongs to a different host than the instance', () => {
    const absolute = 'https://cdn.example.net/avatar.png';

    expect(formatAvatarUrl(absolute, 'https://gitlab.example.com')).toBe(absolute);
  });

  it('leaves Gravatar and gitlab.com URLs alone', () => {
    const gravatar = 'https://secure.gravatar.com/avatar/abc123';
    const dotCom = 'https://gitlab.com/uploads/-/system/user/avatar/1/avatar.png';

    expect(formatAvatarUrl(gravatar)).toBe(gravatar);
    expect(formatAvatarUrl(dotCom)).toBe(dotCom);
  });

  it('leaves a plain-http absolute URL alone', () => {
    const insecure = 'http://gitlab.internal/uploads/avatar.png';

    expect(formatAvatarUrl(insecure)).toBe(insecure);
  });

  it('returns null for a user with no avatar', () => {
    expect(formatAvatarUrl(null)).toBeNull();
    expect(formatAvatarUrl(null, 'https://gitlab.example.com')).toBeNull();
  });
});

describe('instanceAvatarUrl', () => {
  const instance = 'https://gitlab.example.com';

  it('resolves an upload the instance serves against the instance', () => {
    expect(instanceAvatarUrl('/uploads/-/system/user/avatar/2731/avatar.png', instance)).toBe(
      'https://gitlab.example.com/uploads/-/system/user/avatar/2731/avatar.png',
    );
  });

  it('keeps the cache-busting query an upload carries', () => {
    expect(instanceAvatarUrl('/uploads/-/system/user/avatar/1388762/avatar.png?v=1787915084', instance)).toBe(
      'https://gitlab.example.com/uploads/-/system/user/avatar/1388762/avatar.png?v=1787915084',
    );
  });

  it('keeps an absolute URL the instance itself serves', () => {
    const absolute = 'https://gitlab.example.com/uploads/-/system/user/avatar/666/avatar.png';

    expect(instanceAvatarUrl(absolute, instance)).toBe(absolute);
  });

  it.each([
    ['gravatar', 'https://secure.gravatar.com/avatar/2b2045861e8f3755438f420bda935dd0e35e77d2a?s=80&d=identicon'],
    ['libravatar', 'https://seccdn.libravatar.org/avatar/352640c402f5221fc7f0e4372926a324a75971c2?s=80&d=identicon'],
    ['plain-http gravatar', 'http://www.gravatar.com/avatar/2b2045861e8f3755438f420bda935dd0e35e77d2a?s=80'],
    ['a host holding the address in the clear', 'https://avatars.example.net/?email=someone%40example.com'],
    ['a scheme-relative third party', '//seccdn.libravatar.org/avatar/352640c402f5221fc7f0e4372926a324a75971c2'],
    ['an asset CDN', 'https://assets.example.net/uploads/-/system/user/avatar/2731/avatar.png'],
  ])('drops %s', (_name, url) => {
    expect(instanceAvatarUrl(url, instance)).toBeNull();
  });

  it('drops a scheme downgrade, because a different scheme is a different origin', () => {
    expect(instanceAvatarUrl('http://gitlab.example.com/uploads/avatar.png', instance)).toBeNull();
  });

  it('returns null for a user the instance has no avatar for', () => {
    expect(instanceAvatarUrl(null, instance)).toBeNull();
    expect(instanceAvatarUrl('', instance)).toBeNull();
  });

  it('fails closed when the instance URL is unusable', () => {
    expect(instanceAvatarUrl('/uploads/-/system/user/avatar/1/avatar.png', 'not a url')).toBeNull();
  });
});
