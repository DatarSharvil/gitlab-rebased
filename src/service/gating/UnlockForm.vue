<script setup lang="ts">
import RebasedButton from '~/web/components/RebasedButton/RebasedButton.vue';
import RebasedCard from '~/web/components/RebasedCard/RebasedCard.vue';

interface Props {
  returnTo: string;
  returnField: string;
  passwordField: string;
  refused?: boolean;
}

const { returnTo, returnField, passwordField, refused = false } = defineProps<Props>();
</script>

<template>
  <RebasedCard class="gl-w-full gl-text-left">
    <h1 class="gl-text-size-h2 gl-leading-28 gl-font-bold gl-text-strong">GitLab Rebased</h1>

    <form method="POST" class="gl-mt-5">
      <input type="hidden" :name="returnField" :value="returnTo" />
      <label class="gl-block gl-text-base gl-leading-20 gl-font-semibold gl-text-default" :for="passwordField">
        Password
      </label>
      <input
        :id="passwordField"
        :name="passwordField"
        type="password"
        autocomplete="current-password"
        required
        class="gl-mt-3 gl-w-full gl-rounded-lg gl-border-1 gl-border-control-default gl-bg-control gl-px-4 gl-py-3 gl-text-base gl-leading-20 gl-text-strong focus-visible:gl-focus"
      />
      <RebasedButton type="submit" variant="confirm" class="gl-mt-5">Unlock</RebasedButton>
    </form>

    <p v-if="refused" class="gl-mt-5 gl-text-sm gl-leading-16 gl-text-danger">That is not the password.</p>
  </RebasedCard>
</template>
