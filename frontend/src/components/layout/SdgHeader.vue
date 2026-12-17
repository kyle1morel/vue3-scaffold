<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import { useAuthNStore } from '@/store';
import { RouteName } from '@/utils/enums';

// Composables
const { t } = useI18n();
const router = useRouter();

// Store
const { getIsAuthenticated, getProfile } = storeToRefs(useAuthNStore());

// State
const loginHref = router.resolve({ name: RouteName.OIDC_LOGIN }).href;

const links = computed(() =>
  [
    { label: t('components.sdgHeader.home'), public: true, route: RouteName.HOME },
    { label: t('components.sdgHeader.demoForm'), route: RouteName.DEMO_FORM },
    { label: t('components.sdgHeader.submissions'), route: RouteName.SUBMISSIONS },
    { label: t('components.sdgHeader.components'), route: RouteName.COMPONENTS },
    { label: t('components.sdgHeader.developer'), route: RouteName.DEVELOPER }
  ].filter((link) => link.public || getIsAuthenticated.value)
);

// The header offers Log Out only beside a name, so a user without one still needs something to show.
const userName = computed(() =>
  getIsAuthenticated.value
    ? getProfile.value?.name || String(getProfile.value?.display_name || t('components.sdgHeader.account'))
    : undefined
);
</script>

<template>
  <!-- The page's own link styles and Tailwind's reset beat the header's, so its links set their look again here.
       They're closer together between md and lg, where the row is too narrow for all of them otherwise. -->
  <sdg-header
    fluid
    :login-href="getIsAuthenticated ? undefined : loginHref"
    :site-title="t('app.name')"
    :user-name="userName"
    @sdg-login.prevent="router.push({ name: RouteName.OIDC_LOGIN })"
    @sdg-logout="router.push({ name: RouteName.OIDC_LOGOUT })"
  >
    <router-link
      v-for="link in links"
      :key="link.route"
      slot="nav"
      class="px-4 max-md:mx-1 max-md:py-2 md:max-lg:px-2 text-[var(--typography-color-primary)] no-underline"
      :to="{ name: link.route }"
    >
      {{ link.label }}
    </router-link>
  </sdg-header>
</template>
