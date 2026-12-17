<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { Button, Separator } from '@/components/bcds';
import Card from '@/components/common/Card.vue';
import { useAuthNStore } from '@/store';
import { IdentityProviderKind } from '@/utils/enums';
import { findIdpConfig } from '@/utils/utils';

// State
const { t } = useI18n();

const publicProviders = computed(() =>
  [
    {
      kind: IdentityProviderKind.BCSC,
      dataTest: 'bcsc-login-button',
      login: t('views.oidcLogin.providers.bcsc.login'),
      register: t('views.oidcLogin.providers.bcsc.register'),
      registerUrl: 'https://id.gov.bc.ca/account/',
      requirement: t('views.oidcLogin.providers.bcsc.requirement')
    },
    {
      kind: IdentityProviderKind.BCEID,
      dataTest: 'bceid-login-button',
      login: t('views.oidcLogin.providers.basicBceid.login'),
      register: t('views.oidcLogin.providers.basicBceid.register'),
      registerUrl: 'https://www.bceid.ca/register/basic/account_details.aspx?type=regular&eServiceType=basic',
      requirement: t('views.oidcLogin.providers.basicBceid.requirement')
    },
    {
      kind: IdentityProviderKind.BCEIDBUSINESS,
      dataTest: 'bceid-business-login-button',
      login: t('views.oidcLogin.providers.businessBceid.login'),
      register: t('views.oidcLogin.providers.businessBceid.register'),
      registerUrl: 'https://www.bceid.ca/register/business/getting_started/getting_started.aspx',
      requirement: t('views.oidcLogin.providers.businessBceid.requirement')
    }
  ].filter(({ kind }) => findIdpConfig(kind))
);

const hasIdir = computed(() => !!findIdpConfig(IdentityProviderKind.AZUREIDIR));

// Actions
function login(kind: IdentityProviderKind) {
  const idpCfg = findIdpConfig(kind);
  if (idpCfg) useAuthNStore().login(idpCfg.idp);
}
</script>

<template>
  <div class="flex justify-center mt-7">
    <Card class="w-full max-w-[32rem]">
      <template #title>
        <h1 class="mx-2 my-0">{{ t('views.oidcLogin.title') }}</h1>
      </template>
      <template #content>
        <div class="flex flex-col justify-center mx-2">
          <Button
            v-for="provider in publicProviders"
            :key="provider.kind"
            class="mb-3"
            :data-test="provider.dataTest"
            :aria-label="provider.login"
            @click="login(provider.kind)"
          >
            {{ provider.login }}
          </Button>

          <template v-if="hasIdir">
            <Separator
              v-if="publicProviders.length"
              size="small"
            />

            <h2 class="mt-0 mb-3">{{ t('views.oidcLogin.headings.internalUsers') }}</h2>

            <Button
              variant="secondary"
              class="mb-3"
              data-test="idir-mfa-login-button"
              :aria-label="t('views.oidcLogin.providers.idir.login')"
              @click="login(IdentityProviderKind.AZUREIDIR)"
            >
              {{ t('views.oidcLogin.providers.idir.login') }}
            </Button>
          </template>

          <template v-if="publicProviders.length">
            <Separator size="small" />

            <h2 class="mt-0 mb-3">{{ t('views.oidcLogin.headings.register') }}</h2>
            <div
              v-for="provider in publicProviders"
              :key="provider.kind"
              class="outline outline-[var(--surface-color-border-default)] rounded-lg p-2 mb-3 last:mb-0"
            >
              <a
                class="mb-3 mr-1"
                :href="provider.registerUrl"
                target="_blank"
              >
                {{ provider.register }}
              </a>
              <span>{{ provider.requirement }}</span>
            </div>
          </template>
        </div>
      </template>
    </Card>
  </div>
</template>
