<script setup lang="ts">
import { cardClasses } from '~/web/components/rebased/card';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import type { GatherRun } from '../serving/store';
import type { Outcome } from './operating';

interface Props {
  outcome?: Outcome;
  recent?: { readonly runs: readonly GatherRun[]; readonly of: number };
  runsPath: string;
  recentPath: string;
  wipePath: string;
  usernamesField: string;
  yearsField: string;
  passwordField: string;
  mostRuns: number;
  mostRecent: number;
}

const {
  outcome = undefined,
  recent = undefined,
  runsPath,
  recentPath,
  wipePath,
  usernamesField,
  yearsField,
  passwordField,
  mostRuns,
  mostRecent,
} = defineProps<Props>();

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
  <p v-if="outcome !== undefined && 'wiped' in outcome" role="status" :class="said">
    Wiped {{ outcome.wiped.reports }} reports, {{ outcome.wiped.gathers }} runs, {{ outcome.wiped.runSets }} record sets
    and {{ outcome.wiped.sessions }} sessions, and dropped {{ outcome.dropped }} runs from the queue. Everybody is
    signed out.
  </p>
  <p v-if="outcome !== undefined && 'asked' in outcome" role="status" :class="said">
    Of {{ outcome.asked }} runs asked for, {{ outcome.queued }} are queued or running, and {{ outcome.cooling }} were
    stored in the last ten minutes.
  </p>

  <form method="POST" :action="runsPath" :class="card">
    <h1 class="gl-text-size-h2 gl-leading-28 gl-font-bold gl-text-strong">Queue runs</h1>
    <p class="gl-mt-3 gl-text-base gl-leading-20 gl-text-subtle">
      Every username for every year, on the queue a signed-in subject’s own run goes on. At most {{ mostRuns }} at once.
    </p>
    <label :class="label" :for="usernamesField">Usernames</label>
    <textarea :id="usernamesField" :name="usernamesField" rows="4" required :class="input"></textarea>
    <label :class="label" :for="yearsField">Years</label>
    <input :id="yearsField" :name="yearsField" type="text" required :class="input" />
    <label :class="label" for="queue-password">Password</label>
    <input
      id="queue-password"
      :name="passwordField"
      type="password"
      autocomplete="current-password"
      required
      :class="input"
    />
    <RebasedButton type="submit" variant="confirm" class="gl-mt-5">Queue</RebasedButton>
  </form>

  <form method="POST" :action="recentPath" :class="card">
    <h2 class="gl-text-size-h2 gl-leading-28 gl-font-bold gl-text-strong">Recent runs</h2>
    <p class="gl-mt-3 gl-text-base gl-leading-20 gl-text-subtle">
      The last {{ mostRecent }} runs in the store, newest first, and why each stopped.
    </p>
    <label :class="label" for="recent-password">Password</label>
    <input
      id="recent-password"
      :name="passwordField"
      type="password"
      autocomplete="current-password"
      required
      :class="input"
    />
    <RebasedButton type="submit" variant="confirm" class="gl-mt-5">List</RebasedButton>
    <p v-if="recent !== undefined && recent.runs.length === 0" role="status" :class="['gl-mt-5', said]">
      The store holds no runs.
    </p>
    <div v-if="recent !== undefined && recent.runs.length > 0" class="gl-mt-5 gl-overflow-x-auto">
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
            <td :class="cell">{{ run.graph ? `${run.year}, its graph` : run.year }}</td>
            <td :class="cell">
              <time :datetime="run.startedAt">{{ run.startedAt }}</time>
            </td>
            <td :class="cell">
              <template v-if="run.endedAt === undefined">Not yet</template>
              <time v-else :datetime="run.endedAt">{{ run.endedAt }}</time>
            </td>
            <td :class="cell">{{ run.sets }} of {{ run.graph ? 1 : recent.of }}</td>
            <td :class="[cell, 'gl-whitespace-pre-wrap gl-wrap-break-word']">{{ run.failure }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </form>

  <form method="POST" :action="wipePath" :class="card">
    <h2 class="gl-text-size-h2 gl-leading-28 gl-font-bold gl-text-strong">Wipe the store</h2>
    <p class="gl-mt-3 gl-text-base gl-leading-20 gl-text-subtle">
      Deletes every report, run, record set and session, and drops every queued and running run. Everybody is signed
      out, you included.
    </p>
    <label :class="label" for="wipe-password">Password</label>
    <input
      id="wipe-password"
      :name="passwordField"
      type="password"
      autocomplete="current-password"
      required
      :class="input"
    />
    <RebasedButton type="submit" variant="danger" class="gl-mt-5">Wipe</RebasedButton>
  </form>
</template>
