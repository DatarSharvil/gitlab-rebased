<script setup lang="ts">
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedCard from '~/web/components/rebased/RebasedCard.vue';
import RebasedLabel from '~/web/components/rebased/RebasedLabel.vue';
import RebasedTextField from '~/web/components/rebased/RebasedTextField.vue';

interface Props {
  passwordField: string;
  refused?: boolean;
}

const { passwordField, refused = false } = defineProps<Props>();
</script>

<template>
  <RebasedCard class="gl-w-full gl-text-left">
    <h1 class="gl-font-semibold text-[24px] leading-[1.15] tracking-[-0.03em] gl-text-strong">GitLab Rebased</h1>

    <form method="POST" class="gl-mt-5">
      <RebasedLabel :for="passwordField" text="Password" />
      <RebasedTextField
        :id="passwordField"
        :name="passwordField"
        type="password"
        autocomplete="current-password"
        required
      />
      <RebasedButton type="submit" variant="confirm" class="gl-mt-5">Unlock</RebasedButton>
    </form>

    <p v-if="refused" class="gl-mt-5 gl-font-monospace gl-font-[500] text-[12px] leading-[1.6] gl-text-danger">
      That is not the password.
    </p>
  </RebasedCard>
</template>
