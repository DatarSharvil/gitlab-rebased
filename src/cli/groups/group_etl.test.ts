import { describe, expect, it } from 'vitest';
import { askedFor } from '../testing/asked_for';
import { permissiveDependencies } from '../testing/etl_harness';
import { gitlabDouble } from '../testing/gitlab_double';
import { WORLD, type WorldGroup } from '../testing/world';
import { GroupETLProcessor } from './group_etl';

const gathering = async (readable: string[], ...belongs: string[]) => {
  const groups = readable.map(
    (fullPath, at): WorldGroup => ({ ...WORLD.openGroup, id: at, gid: `gid://gitlab/Group/${at}`, fullPath }),
  );
  const memberships = groups.filter(({ fullPath }) => belongs.includes(fullPath));
  const { transport, urls } = askedFor(gitlabDouble({}, { ...WORLD, groups, memberships }));
  const gathered = await new GroupETLProcessor(permissiveDependencies({}, transport)).process();

  return { fullPaths: gathered.groups.map(({ fullPath }) => fullPath), urls };
};

describe('the groups a run gathers', () => {
  it('walks up to every ancestor, an epic being readable only where its whole line is', async () => {
    const { fullPaths } = await gathering(['top', 'top/middle', 'top/middle/child'], 'top/middle/child');

    expect(fullPaths).toEqual(['top/middle/child', 'top/middle', 'top']);
  });

  it('names an ancestor two lines share once, and asks no REST for any group', async () => {
    const { fullPaths, urls } = await gathering(['top', 'top/one', 'top/another'], 'top/one', 'top/another');

    expect(fullPaths.sort()).toEqual(['top', 'top/another', 'top/one']);
    expect(urls).toEqual([]);
  });

  it('leaves out an ancestor the instance answers nothing for, rather than a group with no visibility', async () => {
    const { fullPaths } = await gathering(['hidden/a-group'], 'hidden/a-group');

    expect(fullPaths).toEqual(['hidden/a-group']);
  });
});
