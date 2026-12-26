import { describe, expect, it } from 'vitest';
import { parseJoinCode, resolveGameRoute } from '../games/gameSelection';
import { folderOf, invitePath, isInvitePath, routePath, sitePath } from './sitePath';

describe('site paths', () => {
  it('knows the folder of a build', () => {
    expect(['/', './', '/3d/', '/3d'].map(folderOf)).toEqual(['', '', '/3d', '/3d']);
  });

  it('changes nothing for a build at the root', () => {
    for (const path of ['/', '/briscola', '/join/SCOPA-AB12', '/3d/']) {
      expect(sitePath(path, '')).toBe(path);
      expect(routePath(path, '')).toBe(path);
    }
    expect(invitePath('SCOPA-AB12', '')).toBe('/join/SCOPA-AB12');
    expect(isInvitePath('SCOPA-AB12', { pathname: '/join/SCOPA-AB12', search: '?utm_source=x' }, '')).toBe(true);
    // The older query form is still turned into the path form
    expect(isInvitePath('SCOPA-AB12', { pathname: '/', search: '?join=SCOPA-AB12' }, '')).toBe(false);
  });

  it('puts paths into the folder and takes them out again', () => {
    expect(sitePath('/', '/3d')).toBe('/3d/');
    expect(sitePath('/briscola', '/3d')).toBe('/3d/briscola');
    expect(['/3d', '/3d/', '/3d/briscola', '/3dx', '/briscola'].map((path) => routePath(path, '/3d')))
      .toEqual(['/', '/', '/briscola', '/3dx', '/briscola']);
  });

  it('names an invitation in a folder by the query, which opens the right game', () => {
    const url = new URL(invitePath('BRISCOLA-AB12', '/3d'), 'https://playscopa.net');
    expect(url.pathname).toBe('/3d/');
    expect(isInvitePath('BRISCOLA-AB12', url, '/3d')).toBe(true);
    expect(isInvitePath('BRISCOLA-ZZ99', url, '/3d')).toBe(false);
    const pathname = routePath(url.pathname, '/3d');
    expect(parseJoinCode(pathname, url.search)).toBe('BRISCOLA-AB12');
    expect(resolveGameRoute({ pathname, search: url.search, stored: 'scopa', defaultGame: 'scopa' }))
      .toEqual({ game: 'briscola', source: 'invite' });
  });
});
