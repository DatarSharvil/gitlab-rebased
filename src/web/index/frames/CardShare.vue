<script setup lang="ts">
import { onUnmounted, ref } from 'vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import type { ArchetypeKey } from '../archetype';
import { cardImage } from './cardImage';
import { browserDevice, cardFileName, SAVE_MESSAGES, shareableUrl, shareCard } from './cardShare';
import type { CardFace } from './yourCardFrame';
import type { CardArt } from './yourCardStage';

const { face, art, year, archetype } = defineProps<{
  face: CardFace;
  art: CardArt;
  year: string;
  archetype: ArchetypeKey | null;
}>();

const SAID_FOR_MS = 2800;
const REVOKE_AFTER_MS = 1500;

const status = ref('');
const busy = ref(false);
let quieting = 0;

const say = (message: string) => {
  clearTimeout(quieting);
  status.value = message;
  if (message) quieting = window.setTimeout(() => (status.value = ''), SAID_FOR_MS);
};

const working = async (action: () => Promise<string>) => {
  if (busy.value) return;
  busy.value = true;
  try {
    say(await action());
  } finally {
    busy.value = false;
  }
};

const save = () =>
  working(async () => {
    const image = await cardImage(face, art, year);
    if (!image) return SAVE_MESSAGES.failed;
    const href = URL.createObjectURL(image);
    const link = Object.assign(document.createElement('a'), { href, download: cardFileName(year, archetype) });
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), REVOKE_AFTER_MS);
    return SAVE_MESSAGES.saved;
  });

const share = () =>
  working(async () =>
    shareCard({
      device: browserDevice(),
      image: await cardImage(face, art, year),
      fileName: cardFileName(year, archetype),
      url: shareableUrl(window.location.href),
      year,
    }),
  );

onUnmounted(() => clearTimeout(quieting));
</script>

<template>
  <div>
    <div class="gl-flex gl-flex-wrap gl-gap-3">
      <RebasedButton category="tertiary" :disabled="busy" @click="share">Share</RebasedButton>
      <RebasedButton category="tertiary" :disabled="busy" @click="save">Save image</RebasedButton>
    </div>
    <p
      class="gl-mt-4 min-h-[1.5em] gl-font-monospace gl-text-sm leading-[1.5] text-(--mute)"
      role="status"
      aria-live="polite"
    >
      {{ status }}
    </p>
  </div>
</template>
