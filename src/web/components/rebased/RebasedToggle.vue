<script setup lang="ts">
defineProps<{ label: string }>();

const on = defineModel<boolean>({ required: true });
</script>

<template>
  <label class="gl-inline-flex gl-items-center gl-gap-4 gl-cursor-pointer">
    <button
      type="button"
      role="switch"
      :aria-checked="on"
      class="group gl-relative gl-inline-flex gl-shrink-0 gl-w-[36px] gl-h-[20px] rounded-none gl-cursor-pointer gl-border-1 border-(--kit-line) bg-(--kit-ground) hover:border-(--kit-line-strong) aria-checked:border-(--kit-acc) aria-checked:bg-(--kit-acc) aria-checked:hover:border-(--kit-acc-hover) aria-checked:hover:bg-(--kit-acc-hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--kit-acc) gl-transition-colors gl-duration-medium gl-ease"
      @click="on = !on"
    >
      <span
        class="gl-absolute gl-top-[3px] gl-left-[3px] gl-h-[12px] gl-w-[12px] bg-(--kit-fg2) group-aria-checked:translate-x-[16px] group-aria-checked:bg-(--kit-on-acc) gl-transition-all gl-duration-medium gl-ease"
      ></span>
    </button>
    <span
      class="gl-font-monospace gl-font-[500] text-[12px] leading-none tracking-[0.08em] text-(--kit-fg) gl-whitespace-nowrap"
      >{{
        label
      }}</span
    >
  </label>
</template>
