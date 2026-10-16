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
      class="group gl-relative gl-inline-flex gl-shrink-0 gl-w-[36px] gl-h-[20px] gl-rounded-full gl-cursor-pointer bg-(--gl-toggle-switch-track-color-unchecked-default) inset-ring inset-ring-(--gl-toggle-switch-track-border-color-unchecked-default) hover:bg-(--gl-toggle-switch-track-color-unchecked-hover) hover:inset-ring-(--gl-toggle-switch-track-border-color-unchecked-hover) focus-visible:bg-(--gl-toggle-switch-track-color-unchecked-focus) aria-checked:bg-(--gl-toggle-switch-track-color-checked-default) aria-checked:inset-ring-(--gl-toggle-switch-track-border-color-checked-default) aria-checked:hover:bg-(--gl-toggle-switch-track-color-checked-hover) aria-checked:hover:inset-ring-(--gl-toggle-switch-track-border-color-checked-hover) aria-checked:focus-visible:bg-(--gl-toggle-switch-track-color-checked-focus) focus-visible:gl-focus gl-transition-colors gl-duration-medium gl-ease"
      @click="on = !on"
    >
      <span
        class="gl-absolute gl-top-1 gl-left-1 gl-h-5 gl-w-5 gl-rounded-full bg-(--gl-toggle-switch-background-color-unchecked-default) gl-scale-75 group-hover:gl-scale-90 group-focus-visible:gl-scale-90 group-aria-checked:gl-translate-x-5 group-aria-checked:gl-scale-100 group-aria-checked:bg-(--gl-toggle-switch-background-color-checked-default) gl-transition-all gl-duration-medium gl-ease"
      ></span>
    </button>
    <span class="gl-text-base gl-leading-20 gl-font-semibold gl-text-default gl-whitespace-nowrap">{{ label }}</span>
  </label>
</template>
