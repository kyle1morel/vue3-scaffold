<script setup lang="ts">
import { useI18n } from 'vue-i18n';

import SdgFooter from './SdgFooter.vue';
import SdgHeader from './SdgHeader.vue';

// Composables
const { t } = useI18n();

// Actions

// A plain #main-content link would go through the router and leave focus where it was, so focus moves directly.
function skipToMain() {
  document.getElementById('main-content')?.focus();
}
</script>

<template>
  <div class="flex flex-col h-screen">
    <!-- The SDG header has no skip link, so this comes before it, hidden until focused -->
    <a
      class="skip-link sr-only focus:not-sr-only"
      href="#main-content"
      @click.prevent="skipToMain"
    >
      {{ t('components.appLayout.skipToMain') }}
    </a>

    <SdgHeader class="shrink-0" />

    <!-- Main views; focusable so the skip link can move focus here. Its margin lines up with the header's contents. -->
    <main
      id="main-content"
      class="m-4 flex-auto focus:outline-none"
      tabindex="-1"
    >
      <slot name="main" />
    </main>

    <SdgFooter class="mt-8 shrink-0" />
  </div>
</template>

<style scoped>
.skip-link:focus {
  position: fixed;
  top: var(--layout-margin-xsmall);
  left: var(--layout-margin-medium);
  z-index: 1000;
  padding: var(--layout-padding-xsmall) var(--layout-padding-medium);
  background-color: var(--surface-color-forms-default);
}
</style>
