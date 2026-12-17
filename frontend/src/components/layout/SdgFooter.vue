<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

// Composables
const { t } = useI18n();

// State
const links = computed(() => [
  { label: t('components.sdgFooter.home'), href: 'https://www2.gov.bc.ca/gov/content/home' },
  {
    label: t('components.sdgFooter.about'),
    href: 'https://www2.gov.bc.ca/gov/content?id=3C4F47288DFB454987435AB5EFEFBB7F'
  },
  {
    label: t('components.sdgFooter.disclaimer'),
    href: 'https://www2.gov.bc.ca/gov/content?id=79F93E018712422FBC8E674A67A70535'
  },
  {
    label: t('components.sdgFooter.privacy'),
    href: 'https://www2.gov.bc.ca/gov/content?id=9E890E16955E4FF4BF3B0E07B4722932'
  },
  {
    label: t('components.sdgFooter.accessibility'),
    href: 'https://www2.gov.bc.ca/gov/content?id=E08E79740F9C41B9B0C484685CC5E412'
  },
  {
    label: t('components.sdgFooter.copyright'),
    href: 'https://www2.gov.bc.ca/gov/content?id=1AAACC9C65754E4D89A118B875E0FBDA'
  },
  {
    label: t('components.sdgFooter.contactUs'),
    href: 'https://www2.gov.bc.ca/gov/content?id=6A77C17D0CCB48F897F8598CCC019111'
  }
]);
</script>

<template>
  <!-- The page's own link styles beat the footer's, so its links set their look again here. -->
  <sdg-footer fluid>
    <a
      v-for="link in links"
      :key="link.href"
      slot="links"
      class="text-[var(--typography-color-primary)] no-underline hover:underline"
      :href="link.href"
    >
      {{ link.label }}
    </a>
  </sdg-footer>
</template>
