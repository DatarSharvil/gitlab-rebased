<script setup lang="ts">
import { computed } from 'vue';
import { cardClasses } from '~/web/components/rebased/card';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import type { Outcome, Recent } from './operating';
import type { Batch, Chunk } from './teamBatch';

interface Props {
  outcome?: Outcome;
  recent: Recent;
  batch: Batch;
  runsPath: string;
  wipePath: string;
  teamPath: string;
  usernamesField: string;
  yearsField: string;
  chunkField: string;
  actionField: string;
  mostRuns: number;
  mostRecent: number;
  batchYear: number;
}

const {
  outcome = undefined,
  recent,
  batch,
  runsPath,
  wipePath,
  teamPath,
  usernamesField,
  yearsField,
  chunkField,
  actionField,
  mostRuns,
  mostRecent,
  batchYear,
} = defineProps<Props>();

const ACTIONS = {
  'not run': { action: 'run', label: 'Run', variant: 'confirm' },
  running: { action: 'stop', label: 'Stop', variant: 'default' },
  done: undefined,
  stopped: { action: 'run', label: 'Rerun', variant: 'confirm' },
} as const;

const rows = computed(() =>
  'chunks' in batch
    ? batch.chunks.map((chunk: Chunk) => ({
        ...chunk,
        shown: chunk.state === 'stopped' ? `done, ${chunk.stopped} stopped` : chunk.state,
        next: ACTIONS[chunk.state],
      }))
    : [],
);

const card = `gl-w-full gl-text-left ${cardClasses({ variant: 'default', padding: 'default' })}`;
const label = 'gl-mt-5 gl-block gl-text-base gl-leading-20 gl-font-semibold gl-text-default';
const input =
  'gl-mt-3 gl-w-full gl-rounded-lg gl-border-1 gl-border-control-default gl-bg-control gl-px-4 gl-py-3 gl-text-base gl-leading-20 gl-text-strong focus-visible:gl-focus';
const said = 'gl-text-base gl-leading-20 gl-text-default';
const cell = 'gl-px-3 gl-py-2-5 gl-align-top';
</script>

<template>
  <p
    v-if="outcome !== undefined && 'refused' in outcome"
    role="alert"
    class="gl-text-base gl-leading-20 gl-text-danger"
  >
    {{ outcome.refused }}
  </p>
  <p v-if="outcome !== undefined && 'asked' in outcome" role="status" :class="said">
    Of {{ outcome.asked }} runs asked for, {{ outcome.queued }} are queued or running, and {{ outcome.cooling }} were
    stored in the last ten minutes.
  </p>
  <p v-if="outcome !== undefined && 'chunkRun' in outcome" role="status" :class="said">
    Chunk {{ outcome.chunkRun }}: {{ outcome.queued }} runs queued.
  </p>
  <p v-if="outcome !== undefined && 'calledOff' in outcome" role="status" :class="said">
    Chunk {{ outcome.chunkStopped }}: {{ outcome.calledOff }} queued runs called off. Those already running finish.
  </p>

  <form method="POST" :action="runsPath" :class="card">
    <h1 class="gl-text-size-h2 gl-leading-28 gl-font-bold gl-text-strong">Queue runs</h1>
    <p class="gl-mt-3 gl-text-base gl-leading-20 gl-text-subtle">
      Every username for every year, queued behind every signed-in subject’s own run. At most {{ mostRuns }} at once.
    </p>
    <label :class="label" :for="usernamesField">Usernames</label>
    <textarea :id="usernamesField" :name="usernamesField" rows="4" required :class="input"></textarea>
    <label :class="label" :for="yearsField">Years</label>
    <input :id="yearsField" :name="yearsField" type="text" required :class="input" />
    <RebasedButton type="submit" variant="confirm" class="gl-mt-5">Queue</RebasedButton>
  </form>

  <section :class="card">
    <h2 class="gl-text-size-h2 gl-leading-28 gl-font-bold gl-text-strong">Team batch</h2>
    <p class="gl-mt-3 gl-text-base gl-leading-20 gl-text-subtle">
      {{ batchYear }} for everyone in team.yml, read afresh each time, queued behind every signed-in subject’s own run.
      Each report is held until its subject asks for it. Run and Rerun skip anybody stored or going.
    </p>
    <p v-if="'unread' in batch" role="alert" class="gl-mt-5 gl-text-base gl-leading-20 gl-text-danger">
      {{ batch.unread }} Nothing can be queued until it is read.
    </p>
    <div v-else class="gl-mt-5 gl-overflow-x-auto">
      <table class="gl-w-full gl-text-left gl-text-sm gl-leading-16 gl-text-default">
        <thead class="gl-font-semibold gl-text-strong">
          <tr>
            <th :class="cell">Chunk</th>
            <th :class="cell">People</th>
            <th :class="cell">Stored</th>
            <th :class="cell">Going</th>
            <th :class="cell">Stopped</th>
            <th :class="cell">Not run</th>
            <th :class="cell">State</th>
            <th :class="cell"><span class="gl-sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="chunk in rows" :key="chunk.chunk" class="gl-border-t-1 gl-border-default">
            <td :class="cell">{{ chunk.chunk }}</td>
            <td :class="cell">{{ chunk.people }}</td>
            <td :class="cell">{{ chunk.stored }}</td>
            <td :class="cell">{{ chunk.going }}</td>
            <td :class="cell">{{ chunk.stopped }}</td>
            <td :class="cell">{{ chunk.notRun }}</td>
            <td :class="cell">{{ chunk.shown }}</td>
            <td :class="cell">
              <form v-if="chunk.next !== undefined" method="POST" :action="teamPath">
                <input type="hidden" :name="chunkField" :value="chunk.chunk" />
                <input type="hidden" :name="actionField" :value="chunk.next.action" />
                <RebasedButton type="submit" size="small" :variant="chunk.next.variant">
                  {{ chunk.next.label }}
                </RebasedButton>
              </form>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <section :class="card">
    <h2 class="gl-text-size-h2 gl-leading-28 gl-font-bold gl-text-strong">Recent runs</h2>
    <p class="gl-mt-3 gl-text-base gl-leading-20 gl-text-subtle">
      The last {{ mostRecent }} runs in the store, newest first, and why each stopped.
    </p>
    <p v-if="recent.runs.length === 0" role="status" :class="['gl-mt-5', said]">The store holds no runs.</p>
    <div v-else class="gl-mt-5 gl-overflow-x-auto">
      <table class="gl-w-full gl-text-left gl-text-sm gl-leading-16 gl-text-default">
        <thead class="gl-font-semibold gl-text-strong">
          <tr>
            <th :class="cell">Username</th>
            <th :class="cell">Year</th>
            <th :class="cell">Asked for</th>
            <th :class="cell">Ended</th>
            <th :class="cell">Sets</th>
            <th :class="cell">Why it stopped</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="run in recent.runs" :key="run.id" class="gl-border-t-1 gl-border-default">
            <td :class="cell">{{ run.username }}</td>
            <td :class="cell">{{ run.year }}</td>
            <td :class="cell">
              <time :datetime="run.startedAt">{{ run.startedAt }}</time>
            </td>
            <td :class="cell">
              <template v-if="run.endedAt === undefined">Not yet</template>
              <time v-else :datetime="run.endedAt">{{ run.endedAt }}</time>
            </td>
            <td :class="cell">{{ run.sets }} of {{ recent.of }}</td>
            <td :class="cell">{{ run.failure }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <form method="POST" :action="wipePath" :class="card">
    <h2 class="gl-text-size-h2 gl-leading-28 gl-font-bold gl-text-strong">Wipe the store</h2>
    <p class="gl-mt-3 gl-text-base gl-leading-20 gl-text-subtle">
      Deletes every report, run, record set and session, and drops every queued and running run. Everybody is signed
      out, you included.
    </p>
    <RebasedButton type="submit" variant="danger" class="gl-mt-5">Wipe</RebasedButton>
  </form>
</template>
