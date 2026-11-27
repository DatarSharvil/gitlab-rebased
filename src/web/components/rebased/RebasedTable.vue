<script setup lang="ts">
const { columns } = defineProps<{ columns: readonly { text: string; hidden?: boolean }[] }>();
</script>

<template>
  <div class="gl-overflow-x-auto">
    <table
      class="gl-w-full gl-text-left gl-font-monospace gl-font-[500] text-[12px] leading-[1.3] tabular-nums gl-text-default"
    >
      <thead class="tile-label gl-text-subtle">
        <tr>
          <th v-for="column in columns" :key="column.text" class="gl-px-3 gl-py-2-5 gl-align-top">
            <span :class="{ 'gl-sr-only': column.hidden }">{{ column.text }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <slot />
      </tbody>
    </table>
  </div>
</template>
