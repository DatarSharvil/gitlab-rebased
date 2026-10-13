<script setup lang="ts">
defineProps<{ label: string }>();

const on = defineModel<boolean>({ required: true });
</script>

<template>
  <div class="gl-flex gl-items-center">
    <label class="gl-relative gl-inline-flex gl-items-center gl-cursor-pointer">
      <input v-model="on" type="checkbox" class="gl-sr-only peer" />
      <div
        class="gl-w-[36px] gl-h-[20px] bg-(--gl-toggle-switch-track-color-unchecked-default) inset-ring inset-ring-(--gl-toggle-switch-track-border-color-unchecked-default) hover:inset-ring-(--gl-toggle-switch-track-border-color-unchecked-hover) peer-focus-visible:gl-focus gl-rounded-full peer peer-checked:bg-(--gl-toggle-switch-track-color-checked-default) peer-checked:inset-ring-(--gl-toggle-switch-track-border-color-checked-default) peer-checked:hover:inset-ring-(--gl-toggle-switch-track-border-color-checked-hover) after:gl-absolute after:gl-top-1 after:gl-left-1 after:gl-h-5 after:gl-w-5 after:gl-scale-75 peer-checked:after:gl-scale-100 after:gl-rounded-full after:bg-(--gl-toggle-switch-background-color-unchecked-default) peer-checked:after:bg-(--gl-toggle-switch-background-color-checked-default) peer-checked:after:gl-translate-x-full rtl:peer-checked:after:-gl-translate-x-full after:gl-transition-all"
      ></div>
      <span class="gl-ml-4 gl-text-base gl-leading-20 gl-font-semibold gl-text-default gl-whitespace-nowrap">{{
        label
      }}</span>
    </label>
  </div>
</template>
