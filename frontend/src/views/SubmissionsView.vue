<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { Button, TextField, Tooltip } from '@/components/bcds';
import Column from '@/components/common/Column';
import DataTable from '@/components/common/DataTable.vue';
import { useConfirm } from '@/composables/useConfirm';
import { usePagedList } from '@/composables/usePagedList';
import { useToast } from '@/composables/useToast';
import { deleteSubmission, listSubmissions } from '@/services';
import { RouteName } from '@/utils/enums';
import { formatDateShort } from '@/utils/formatters';
import { rethrowAs } from '@/utils/utils';

import type { SortOrder } from '@/components/common/DataTable.vue';
import type { QueryParams, Submission } from '@/types';

// Composables
const { confirm } = useConfirm();
const { t } = useI18n();
const toast = useToast();

// State
const search = ref('');
const sortField = ref<string>();
const sortOrder = ref<SortOrder>(null);

const {
  load,
  loading,
  page,
  pageSize,
  reloadAfterRemove,
  rows: submissions,
  total
} = usePagedList((request, signal) =>
  listSubmissions(
    {
      ...request,
      ...(search.value.trim() && { search: search.value.trim() }),
      ...(sortOrder.value && {
        // The columns' sort fields are the API's
        sortField: sortField.value as QueryParams<'listSubmissions'>['sortField'],
        sortOrder: sortOrder.value === 1 ? 'asc' : 'desc'
      })
    },
    signal
  ).catch(rethrowAs(t('views.submissions.errors.load')))
);

// Waits for a pause in typing, then loads the first page of matches.
const searchFirstPage = useDebounceFn(() => {
  page.value = 1;
  return load();
}, 300);
watch(search, () => searchFirstPage());

// Actions

async function removeSubmission(submission: Submission) {
  await deleteSubmission(submission.id).catch(rethrowAs(t('views.submissions.errors.delete')));

  toast.success(t('views.submissions.deleted'));
  await reloadAfterRemove();
}

async function confirmDelete(submission: Submission) {
  const accepted = await confirm({
    acceptLabel: t('ui.actions.delete'),
    danger: true,
    message: t('views.submissions.confirmDelete.message', { name: submission.firstName }),
    rejectLabel: t('ui.actions.cancel'),
    title: t('views.submissions.confirmDelete.title')
  });
  if (accepted) await removeSubmission(submission);
}

onMounted(() => load());
// VueUse leaves a pending search running after unmount
onBeforeUnmount(searchFirstPage.cancel);
</script>

<template>
  <h1>{{ t('views.submissions.title') }}</h1>

  <DataTable
    v-model:page="page"
    v-model:page-size="pageSize"
    v-model:sort-field="sortField"
    v-model:sort-order="sortOrder"
    :label="t('views.submissions.title')"
    lazy
    :loading
    paginator
    row-key="id"
    :rows="submissions"
    :total
    @page="load"
    @sort="load"
  >
    <template #header>
      <TextField
        v-model="search"
        class="max-w-sm"
        :description="t('views.submissions.search.description')"
        icon-left="fa-solid fa-magnifying-glass"
        :label="t('views.submissions.search.label')"
        type="search"
      />
    </template>
    <template #empty>{{ search.trim() ? t('views.submissions.noMatches') : t('views.submissions.empty') }}</template>
    <Column
      :header="t('views.submissions.columns.submitted')"
      sortable
      sort-field="createdAt"
    >
      <template #body="{ data }">{{ formatDateShort(data.createdAt) }}</template>
    </Column>
    <Column
      field="firstName"
      frozen
      :header="t('views.submissions.columns.firstName')"
      sortable
    />
    <Column
      field="email"
      :header="t('views.submissions.columns.email')"
      sortable
    />
    <Column
      field="province"
      :header="t('views.submissions.columns.province')"
      sortable
    />
    <Column
      field="city"
      :header="t('views.submissions.columns.city')"
      sortable
    />
    <Column
      field="quantity"
      :header="t('views.submissions.columns.quantity')"
      sortable
    />
    <Column
      align-frozen="right"
      frozen
      :header="t('views.submissions.columns.actions')"
    >
      <template #body="{ data }">
        <div class="flex gap-2">
          <Tooltip
            placement="bottom"
            :close-delay="0"
            :delay="0"
            :text="t('ui.actions.view')"
          >
            <Button
              icon="fa-solid fa-eye"
              icon-only
              :label="t('views.submissions.actions.view', { name: data.firstName })"
              :to="{ name: RouteName.SUBMISSION, params: { submissionId: data.id } }"
              variant="tertiary"
            />
          </Tooltip>
          <Tooltip
            placement="bottom"
            :close-delay="0"
            :delay="0"
            :text="t('ui.actions.delete')"
          >
            <Button
              danger
              icon="fa-solid fa-trash"
              icon-only
              :label="t('views.submissions.actions.delete', { name: data.firstName })"
              variant="tertiary"
              @click="confirmDelete(data)"
            />
          </Tooltip>
        </div>
      </template>
    </Column>
  </DataTable>
</template>
