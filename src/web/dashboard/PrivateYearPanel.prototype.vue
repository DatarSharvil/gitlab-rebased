<script setup lang="ts">
// PROTOTYPE, not for merging: the dashboard of a private year, one personal panel instead of the card grid.
import { PAGE_CONTAINER } from '../components/pageContainer';
import ArchetypeEmblem from '../components/readerCard/ArchetypeEmblem.vue';
import RebasedAvatar from '../components/rebased/RebasedAvatar.vue';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import RebasedIcon from '../components/rebased/RebasedIcon.vue';
import { FORK_HREF, type PrivateFacts } from '../index/privateYear.prototype';

const { facts, name, username, avatarUrl, year } = defineProps<{
  facts: PrivateFacts;
  name: string;
  username: string;
  avatarUrl: string | null;
  year: string;
}>();
</script>

<template>
  <div :class="`gl-min-h-screen gl-pb-11 ${PAGE_CONTAINER}`">
    <section class="gl-grid gl-grid-cols-1 gl-items-center gl-gap-7 gl-py-9 md:gl-grid-cols-2">
      <ArchetypeEmblem archetype="artisan" class="gl-mx-auto gl-block gl-w-full gl-max-w-62" />
      <div>
        <h1 class="archetype-headline gl-text-strong">
          You’re <span class="gl-text-brand-orange-02p">the Artisan</span>.
        </h1>
        <p class="archetype-body gl-mb-4 max-w-[36ch] gl-text-subtle">An Artisan gives every line a purpose.</p>
        <p class="archetype-body gl-mb-0 max-w-[36ch] gl-text-strong">Your {{ facts.ordinal }} year on GitLab.</p>
      </div>
    </section>

    <header class="gl-pb-5">
      <h2 class="gl-heading-display gl-mb-0">Your year <span class="gl-text-brand-orange-02p">at a glance</span></h2>
    </header>

    <RebasedCard :title="`Your ${year}`" :description="`Your ${facts.ordinal} year on GitLab`">
      <div class="gl-grid gl-grid-cols-1 gl-gap-7 lg:gl-grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div class="gl-flex gl-items-center gl-gap-5">
          <RebasedAvatar :entity-name="name" :src="avatarUrl" :size="64" />
          <div class="gl-min-w-0">
            <p class="gl-m-0 gl-text-lg gl-leading-24 gl-font-bold gl-text-strong">{{ name }}</p>
            <p class="gl-m-0 gl-font-monospace gl-text-sm gl-text-subtle">@{{ username }}</p>
            <p class="gl-mt-2 gl-mb-0 gl-text-base gl-leading-20 gl-text-default">
              On GitLab since {{ facts.joinedOn }}
            </p>
          </div>
        </div>

        <dl class="gl-m-0 gl-grid gl-grid-cols-1 gl-gap-5 sm:gl-grid-cols-3">
          <div class="gl-flex gl-flex-col-reverse">
            <dt class="gl-font-monospace gl-text-sm gl-font-normal gl-text-subtle">joined</dt>
            <dd class="gl-m-0 gl-text-size-h2 gl-leading-28 gl-font-semibold gl-text-strong">
              {{ facts.joinedShort }}
            </dd>
          </div>
          <div class="gl-flex gl-flex-col-reverse">
            <dt class="gl-font-monospace gl-text-sm gl-font-normal gl-text-subtle">on GitLab</dt>
            <dd class="gl-m-0 gl-text-size-h2 gl-leading-28 gl-font-semibold gl-text-strong">
              Year {{ facts.yearWord }}
            </dd>
          </div>
          <div class="gl-flex gl-flex-col-reverse">
            <dt class="gl-font-monospace gl-text-sm gl-font-normal gl-text-subtle">awarded</dt>
            <dd class="gl-m-0 gl-text-size-h2 gl-leading-28 gl-font-semibold gl-text-strong">
              {{ facts.award.name }}
            </dd>
          </div>
        </dl>
      </div>

      <div class="gl-mt-7 gl-flex gl-items-start gl-gap-3 gl-rounded-base gl-bg-subtle gl-p-4">
        <RebasedAvatar :entity-name="facts.award.name" :size="48" />
        <div class="gl-min-w-0">
          <span class="gl-text-base gl-leading-20 gl-font-semibold gl-text-strong">{{ facts.award.name }}</span>
          <p class="gl-mt-1 gl-mb-0 gl-text-sm gl-leading-16 gl-text-subtle">
            Awarded {{ facts.award.on }} by {{ facts.award.group }}
          </p>
        </div>
      </div>

      <p class="gl-mt-7 gl-mb-0 gl-border-t gl-border-t-default gl-pt-5 gl-text-base gl-leading-20 gl-text-subtle">
        Your {{ year }} work is in private projects, and Rebased reads public work only. Run Rebased in your own fork
        with <code>GITLAB_PRIVATE_WORK=true</code> and this page counts it too.
        <a :href="FORK_HREF" target="_blank" rel="noopener noreferrer" class="gl-text-link hover:gl-underline">
          How to run your own <RebasedIcon name="external-link" :size="12" />
        </a>
      </p>
    </RebasedCard>
  </div>
</template>
