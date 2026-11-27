<script setup lang="ts">
import { computed } from 'vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedCard from '~/web/components/rebased/RebasedCard.vue';
import RebasedLabel from '~/web/components/rebased/RebasedLabel.vue';
import RebasedTable from '~/web/components/rebased/RebasedTable.vue';
import RebasedTextField from '~/web/components/rebased/RebasedTextField.vue';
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

const CHUNK_COLUMNS = [
  ...['Chunk', 'People', 'Stored', 'Going', 'Stopped', 'Not run', 'State'].map((text) => ({ text })),
  { text: 'Action', hidden: true },
];
const RUN_COLUMNS = ['Username', 'Year', 'Asked for', 'Ended', 'Sets', 'Why it stopped'].map((text) => ({ text }));

const card = 'gl-w-full gl-text-left';
const heading = 'gl-font-semibold text-[24px] leading-[1.15] tracking-[-0.03em] gl-text-strong';
const said = 'gl-font-monospace gl-font-[500] text-[13px] leading-[1.6]';
const lede = ['gl-mt-3', said, 'gl-text-subtle'];
const status = [said, 'gl-text-default'];
const refusal = [said, 'gl-text-danger'];
const cell = 'gl-px-3 gl-py-2-5 gl-align-top';
</script>

<template>
  <p v-if="outcome !== undefined && 'refused' in outcome" role="alert" :class="refusal">
    {{ outcome.refused }}
  </p>
  <p v-if="outcome !== undefined && 'asked' in outcome" role="status" :class="status">
    Of {{ outcome.asked }} runs asked for, {{ outcome.queued }} are queued or running, and {{ outcome.cooling }} were
    stored in the last ten minutes.
  </p>
  <p v-if="outcome !== undefined && 'chunkRun' in outcome" role="status" :class="status">
    Chunk {{ outcome.chunkRun }}: {{ outcome.queued }} runs queued.
  </p>
  <p v-if="outcome !== undefined && 'calledOff' in outcome" role="status" :class="status">
    Chunk {{ outcome.chunkStopped }}: {{ outcome.calledOff }} queued runs called off. Those already running finish.
  </p>

  <RebasedCard :class="card">
    <form method="POST" :action="runsPath">
      <h1 :class="heading">Queue runs</h1>
      <p :class="lede">
        Every username for every year, queued behind every signed-in subject’s own run. At most {{ mostRuns }} at once.
      </p>
      <RebasedLabel class="gl-mt-5" :for="usernamesField" text="Usernames" />
      <RebasedTextField :id="usernamesField" :name="usernamesField" :rows="4" required />
      <RebasedLabel class="gl-mt-5" :for="yearsField" text="Years" />
      <RebasedTextField :id="yearsField" :name="yearsField" type="text" required />
      <RebasedButton type="submit" variant="confirm" class="gl-mt-5">Queue</RebasedButton>
    </form>
  </RebasedCard>

  <RebasedCard :class="card">
    <h2 :class="heading">Team batch</h2>
    <p :class="lede">
      {{ batchYear }} for everyone in team.yml, read afresh each time, queued behind every signed-in subject’s own run.
      Each report is held until its subject asks for it. Run and Rerun skip anybody stored or going.
    </p>
    <p v-if="'unread' in batch" role="alert" :class="['gl-mt-5', refusal]">
      {{ batch.unread }} Nothing can be queued until it is read.
    </p>
    <RebasedTable v-else class="gl-mt-5" :columns="CHUNK_COLUMNS">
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
    </RebasedTable>
  </RebasedCard>

  <RebasedCard :class="card">
    <h2 :class="heading">Recent runs</h2>
    <p :class="lede">The last {{ mostRecent }} runs in the store, newest first, and why each stopped.</p>
    <p v-if="recent.runs.length === 0" role="status" :class="['gl-mt-5', status]">The store holds no runs.</p>
    <RebasedTable v-else class="gl-mt-5" :columns="RUN_COLUMNS">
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
    </RebasedTable>
  </RebasedCard>

  <RebasedCard :class="card">
    <form method="POST" :action="wipePath">
      <h2 :class="heading">Wipe the store</h2>
      <p :class="lede">
        Deletes every report, run, record set and session, and drops every queued and running run. Everybody is signed
        out, you included.
      </p>
      <RebasedButton type="submit" variant="danger" class="gl-mt-5">Wipe</RebasedButton>
    </form>
  </RebasedCard>
</template>
