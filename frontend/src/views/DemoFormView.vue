<script setup lang="ts">
import { isAxiosError } from 'axios';
import { format, parseISO } from 'date-fns';
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { z } from 'zod';

import { Accordion, Button, Callout, Form, InlineAlert, Tag } from '@/components/bcds';
import Card from '@/components/common/Card.vue';
import {
  CancelButton,
  Checkbox,
  CheckboxGroup,
  ComboBox,
  DatePicker,
  MaskedField,
  NumberField,
  PasswordField,
  RadioGroup,
  SectionHeader,
  Select,
  Switch,
  TextArea,
  TextField,
  TimeField
} from '@/components/form';
import { Spinner } from '@/components/layout';
import { useBreadcrumb } from '@/composables/useBreadcrumb';
import { useFormNavigationGuard } from '@/composables/useFormNavigationGuard';
import { useSchemaForm } from '@/composables/useSchemaForm';
import { useToast } from '@/composables/useToast';
import { createSubmission, getSubmission } from '@/services';
import { RouteName } from '@/utils/enums';
import { formatDateLong } from '@/utils/formatters';
import { focusFirstError, rethrowAs } from '@/utils/utils';
import {
  blankOrOneOfSchema,
  notInFutureSchema,
  numberRangeSchema,
  optionalTextSchema,
  requiredMessage,
  requiredOneOf,
  requiredTextSchema
} from '@/utils/zodSchema';

import type { MessageSchema } from '@/i18n';
import type { Submission } from '@/types';

// Props
// A submission id shows that saved submission in the form, read only.
const { submissionId = undefined } = defineProps<{
  submissionId?: string;
}>();

// Constants
const CATEGORIES = ['feedback', 'question', 'request'] as const;
const CITIES = ['Kamloops', 'Kelowna', 'Nanaimo', 'Prince George', 'Vancouver', 'Victoria'] as const;
const CONTACT_METHODS = ['email', 'phone'] as const;
// The optional fields tucked into More details
const DETAIL_FIELDS = ['city', 'category', 'comments'];
// What the phone field's mask makes a full number
const PHONE = /^\(\d{3}\) \d{3}-\d{4}$/;
const PROVINCES = ['AB', 'BC', 'SK'] as const;
const TOPICS = ['events', 'news', 'services'] as const;

// Composables
const router = useRouter();
const { t } = useI18n();
const toast = useToast();

// Typed from the locale file, so a misspelled field name fails to compile.
const field = (name: keyof MessageSchema['views']['demoForm']['fields']) => t(`views.demoForm.fields.${name}`);

const schema = z
  .object({
    firstName: requiredTextSchema(field('firstName'), 255),
    email: z.email(t('views.demoForm.errors.email')),
    phone: optionalTextSchema(field('phone')).refine(
      (phone) => !phone || PHONE.test(phone),
      t('views.demoForm.errors.phone')
    ),
    password: z
      .string(requiredMessage(field('password')))
      .min(8, t('validation.minLength', { label: field('password'), min: 8 })),
    province: requiredOneOf(field('province'), PROVINCES),
    contactMethod: requiredOneOf(field('contactMethod'), CONTACT_METHODS),
    startDate: notInFutureSchema(field('startDate')),
    quantity: numberRangeSchema(field('quantity'), 1, 100),
    city: optionalTextSchema(field('city'), 255),
    category: blankOrOneOfSchema(field('category'), CATEGORIES),
    comments: optionalTextSchema(field('comments'), 1000),
    callTime: optionalTextSchema(field('callTime')),
    updates: z.boolean().optional(),
    topics: z.array(z.string(), requiredMessage(field('topics'))).min(1, t('views.demoForm.errors.topics')),
    agree: z.boolean().refine((agreed) => agreed, t('views.demoForm.errors.agree'))
  })
  // Phone is required only when it's the way to get in touch.
  .refine((values) => values.contactMethod !== 'phone' || !!values.phone, {
    message: requiredMessage(field('phone')),
    path: ['phone'],
    // Checked even while other fields are invalid, unless phone or contact method has its own error.
    when: ({ issues }) => !issues.some((issue) => ['phone', 'contactMethod'].includes(String(issue.path?.[0])))
  });

// A saved submission is shown with every field read only.
const readOnly = !!submissionId;
// Unticked terms and topics start empty, not missing, so they fail with their own message rather than a type error.
const { handleSubmit, meta, resetForm, values } = useSchemaForm(schema, {
  initialValues: { agree: false, topics: [] },
  readonly: readOnly
});

// State
const citySuggestions = ref<string[]>([]);
const loadError = ref<string>();
// A saved submission shows every detail; a new one starts with the optional ones tucked away.
const detailsOpen = ref(readOnly);
// A read-only form has nothing to lose, even when its fields unmount while the next submission loads.
useFormNavigationGuard(() => !readOnly && meta.value.dirty);
const submission = ref<Submission>();
// A saved submission's crumb is the submitter's name, with no trail while it loads and the route's label if it can't.
useBreadcrumb(() => submission.value?.firstName ?? (readOnly && !loadError.value ? null : undefined));

const categories = [
  { id: 'feedback', label: t('views.demoForm.options.categories.feedback') },
  { id: 'question', label: t('views.demoForm.options.categories.question') },
  { id: 'request', label: t('views.demoForm.options.categories.request') }
];
const contactMethods = [
  { label: t('views.demoForm.options.contactMethods.email'), value: 'email' },
  { label: t('views.demoForm.options.contactMethods.phone'), value: 'phone' }
];
const topics = TOPICS.map((topic) => ({ label: t(`views.demoForm.options.topics.${topic}`), value: topic }));
const provinces = [
  { id: 'AB', label: t('views.demoForm.options.provinces.alberta') },
  { id: 'BC', label: t('views.demoForm.options.provinces.britishColumbia') },
  { id: 'SK', label: t('views.demoForm.options.provinces.saskatchewan') }
];

// Actions
function filterCities(query: string) {
  citySuggestions.value = CITIES.filter((city) => city.toLowerCase().includes(query.toLowerCase()));
}

async function loadSubmission(id: string) {
  try {
    const loaded = await getSubmission(id);
    // A slower response for an earlier id mustn't replace the current one.
    if (id !== submissionId) return;
    submission.value = loaded;
  } catch (e) {
    if (id !== submissionId) return;
    loadError.value =
      isAxiosError(e) && e.response?.status === 404
        ? t('views.demoForm.errors.notFound')
        : t('views.demoForm.errors.load');
    return;
  }

  const s = submission.value;
  // The password isn't saved, and the terms were accepted to submit.
  resetForm({
    values: {
      firstName: s.firstName,
      email: s.email,
      phone: s.phone,
      province: s.province,
      contactMethod: s.contactMethod,
      // A date-only value arrives as midnight UTC, so parse its date part as a local date.
      startDate: s.startDate ? parseISO(s.startDate.slice(0, 10)) : null,
      quantity: s.quantity,
      city: s.city,
      category: s.category,
      comments: s.comments,
      agree: true
    }
  });
}

// The view stays mounted when the route only changes its id, so each new id loads afresh.
watch(
  () => submissionId,
  (id) => {
    submission.value = undefined;
    loadError.value = undefined;
    if (id) loadSubmission(id);
  },
  { immediate: true }
);

const onSubmit = handleSubmit(
  async (values) => {
    // The password and terms only demonstrate their components, so they aren't saved.
    await createSubmission({
      firstName: values.firstName,
      email: values.email,
      phone: values.phone,
      province: values.province,
      contactMethod: values.contactMethod,
      startDate: values.startDate ? format(values.startDate, 'yyyy-MM-dd') : null,
      quantity: values.quantity,
      city: values.city,
      category: values.category,
      comments: values.comments
    }).catch(rethrowAs(t('views.demoForm.errors.save')));

    toast.success(t('views.demoForm.submitted.title'), t('views.demoForm.submitted.detail'));
    // Clears the dirty state, so the navigation guard lets the user leave.
    resetForm();
    router.push({ name: RouteName.SUBMISSIONS });
  },
  ({ errors }) => {
    // A field in the collapsed details can't take focus, so they open when one has an error.
    if (Object.keys(errors).some((name) => DETAIL_FIELDS.includes(name))) detailsOpen.value = true;
    focusFirstError(errors as Record<string, string>);
  }
);
</script>

<template>
  <div class="flex items-center gap-4">
    <h1>{{ t('views.demoForm.title') }}</h1>
    <Tag
      v-if="readOnly"
      color="green"
    >
      {{ t('views.demoForm.status.submitted') }}
    </Tag>
    <Tag
      v-else-if="meta.dirty"
      color="yellow"
    >
      {{ t('views.demoForm.status.unsaved') }}
    </Tag>
    <Tag v-else>{{ t('views.demoForm.status.new') }}</Tag>
  </div>

  <InlineAlert
    v-if="loadError"
    :description="loadError"
    role="alert"
    variant="danger"
  />
  <Spinner v-else-if="readOnly && !submission" />
  <template v-else>
    <p v-if="submission">{{ t('views.demoForm.submittedOn', { date: formatDateLong(submission.createdAt) }) }}</p>
    <Callout
      v-else
      class="mb-4"
      :description="t('views.demoForm.intro.description')"
      :title="t('views.demoForm.intro.title')"
    />
  </template>

  <Card v-if="!readOnly || submission">
    <template #content>
      <Form
        class="grid grid-cols-12 gap-x-6 gap-y-2"
        validation-behavior="aria"
        @submit="onSubmit"
      >
        <SectionHeader
          class="col-span-12"
          :title="t('views.demoForm.sections.contact')"
        />
        <TextField
          class="col-span-12 md:col-span-6"
          autocomplete="given-name"
          name="firstName"
          :label="field('firstName')"
          :description="t('views.demoForm.help.firstName')"
        />
        <TextField
          class="col-span-12 md:col-span-6"
          autocomplete="email"
          name="email"
          :label="field('email')"
        />
        <MaskedField
          class="col-span-12 md:col-span-6"
          autocomplete="tel-national"
          name="phone"
          :label="field('phone')"
          :required="values.contactMethod === 'phone'"
          mask="(###) ###-####"
          type="tel"
          :placeholder="t('views.demoForm.placeholders.phone')"
        />
        <PasswordField
          v-if="!readOnly"
          class="col-span-12 md:col-span-6"
          name="password"
          :label="field('password')"
          :description="t('views.demoForm.help.password')"
        />
        <Select
          class="col-span-12 md:col-span-6"
          name="province"
          :label="field('province')"
          :items="provinces"
          :placeholder="t('views.demoForm.placeholders.province')"
        />
        <RadioGroup
          class="col-span-12 md:col-span-6"
          name="contactMethod"
          :label="field('contactMethod')"
          :options="contactMethods"
        />
        <TimeField
          v-if="!readOnly"
          class="col-span-12 md:col-span-6"
          name="callTime"
          :label="field('callTime')"
        />
        <Switch
          v-if="!readOnly"
          class="col-span-12 md:col-span-6 md:self-center"
          name="updates"
          :label="field('updates')"
        />

        <SectionHeader
          class="col-span-12"
          :title="t('views.demoForm.sections.details')"
        />
        <DatePicker
          class="col-span-12 md:col-span-6"
          name="startDate"
          :label="field('startDate')"
          :max-value="new Date()"
        />
        <NumberField
          class="col-span-12 md:col-span-6"
          name="quantity"
          :label="field('quantity')"
          :format-options="{ maximumFractionDigits: 0 }"
          :description="t('views.demoForm.help.quantity')"
        />
        <CheckboxGroup
          v-if="!readOnly"
          class="col-span-12"
          name="topics"
          :label="field('topics')"
          :options="topics"
          orientation="horizontal"
        />
        <Accordion
          v-model:open="detailsOpen"
          class="col-span-12 mt-2"
          :label="t('views.demoForm.sections.moreDetails')"
        >
          <div class="grid w-full grid-cols-12 gap-x-6 gap-y-2">
            <ComboBox
              class="col-span-12 md:col-span-6"
              allows-custom-value
              name="city"
              :label="field('city')"
              :placeholder="t('views.demoForm.placeholders.city')"
              :suggestions="citySuggestions"
              @complete="filterCities"
            />
            <Select
              class="col-span-12 md:col-span-6"
              name="category"
              :label="field('category')"
              :items="categories"
              :placeholder="t('views.demoForm.placeholders.category')"
            />
            <TextArea
              class="col-span-12"
              name="comments"
              :label="field('comments')"
              :description="t('views.demoForm.help.comments')"
            />
          </div>
        </Accordion>

        <Checkbox
          class="col-span-12 mt-4"
          name="agree"
          :label="field('agree')"
        />
        <div
          v-if="!readOnly"
          class="col-span-12 flex gap-2 mt-4"
        >
          <Button
            icon="fa-solid fa-check"
            :label="t('ui.actions.submit')"
            type="submit"
          />
          <CancelButton @click="resetForm()" />
        </div>
      </Form>
    </template>
  </Card>
</template>
