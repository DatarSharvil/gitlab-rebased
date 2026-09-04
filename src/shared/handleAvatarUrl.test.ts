import { describe, expect, it } from 'vitest';
import { instanceAvatarUrl } from './handleAvatarUrl';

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
