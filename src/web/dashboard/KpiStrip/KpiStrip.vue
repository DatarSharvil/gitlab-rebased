<script setup lang="ts">
import type { Capability, RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../components/CapabilityNotice/CapabilityNotice.vue';
import RebasedStat from '../../components/RebasedStat/RebasedStat.vue';
import { statGridClasses } from '../../components/RebasedStat/stat';

defineProps<{
  kpis: { title: string; value: number; description?: string; needs?: Capability }[];
  capabilities: RunCapabilities;
}>();
</script>

<template>
  <div :class="statGridClasses(kpis.length > 5 ? 7 : 5)">
    <template v-for="kpi in kpis" :key="kpi.title">
      <RebasedStat v-if="kpi.needs && !capabilities[kpi.needs]" :title="kpi.title" value="—">
        <template #description><CapabilityNotice :capability="kpi.needs" layout="inline" /></template>
      </RebasedStat>
      <RebasedStat v-else :title="kpi.title" :value="kpi.value" :description="kpi.description" count-up />
    </template>
  </div>
</template>
