import type { GitLabApiClient } from '../client';
import type { ETLConfig } from '../config';
import { type GroupInfo, isGroupGid } from '../groups/group_info';
import { GroupInfoClient } from '../groups/group_info_client';
import type { ProjectInfo } from '../projects/project_info';
import { ProjectInfoClient } from '../projects/project_info_client';
import type { Logger } from '../run/logger';
import { type Classifier, classify, type RecordFacts, type RecordKind, type Verdict } from './privacy';

export interface Lookup {
  projects(ids: readonly string[]): Promise<(ProjectInfo | undefined)[]>;
  group(ref: string): Promise<GroupInfo | undefined>;
}

const keyOf = (kind: RecordKind, { confidential, projectPath, projectId, groupRef }: RecordFacts): string =>
  JSON.stringify([kind.noun, confidential, projectPath, projectId, groupRef]);

export class Verdicts implements Classifier {
  readonly #projects: ProjectInfoClient;
  readonly #groups: GroupInfoClient;
  readonly #held = new Map<string, Promise<Verdict>>();

  constructor(client: GitLabApiClient, logger: Logger, config: ETLConfig) {
    this.#projects = new ProjectInfoClient(client, logger.prefixed('[Project Info Client]'), config);
    this.#groups = new GroupInfoClient(client, logger.prefixed('[Group Info Client]'), config);
  }

  async classifyAll(kind: RecordKind, facts: readonly RecordFacts[]): Promise<Verdict[]> {
    await this.#projects.prefetchProjectsByProjectId(facts.flatMap(({ projectId }) => projectId ?? []));

    return Promise.all(facts.map((one) => this.#classify(kind, one)));
  }

  #classify(kind: RecordKind, facts: RecordFacts): Promise<Verdict> {
    const key = keyOf(kind, facts);
    const held = this.#held.get(key) ?? classify(kind, facts, this.#projects, this.#groups);
    this.#held.set(key, held);
    return held;
  }

  readonly lookup: Lookup = {
    projects: async (ids) => {
      await this.#projects.prefetchProjectsByProjectId(ids);
      return Promise.all(ids.map((id) => this.#projects.getProjectInfoByProjectId(id)));
    },
    group: (ref) =>
      isGroupGid(ref) ? this.#groups.getGroupInfoByGroupId(ref) : this.#groups.getGroupInfoByFullPath(ref),
  };
}
