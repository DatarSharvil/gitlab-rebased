export const TEAM_YML = 'https://about.gitlab.com/company/team/team.yml';

export interface Member {
  readonly username: string;
  readonly coreTeam: boolean;
}

export const teamIn = (yml: string): Member[] =>
  yml.split(/^- /m).flatMap((entry) => {
    const username = /^ {0,2}gitlab: *["']?([^"'\s]+)/m.exec(entry)?.[1];

    return username === undefined ? [] : [{ username, coreTeam: /^ {2}- Core Team$/m.test(entry) }];
  });
