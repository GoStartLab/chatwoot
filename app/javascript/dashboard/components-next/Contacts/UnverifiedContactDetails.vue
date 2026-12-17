<script setup>
// The email or phone number a visitor typed on the website widget or the API channel's public API
// and that was not saved on the contact (UnprovenContactMergeGuard keeps it in
// additional_attributes as claimed_email / claimed_phone_number). The agent confirms it, which
// makes it the contact's own, or, when another contact already holds it, opens that contact to
// merge the two after checking.
//
// claimed_login_email is different: the product sent it on a signed login. When the contact that
// holds it has another identifier, the person is a customer of another product of the account. The
// two contacts stay apart, so the panel names the inboxes of the other one and offers no merge.
//
// The contact page reads its contact through the store getter, which camelizes every key, nested
// ones included (additionalAttributes.claimedEmail); the conversation panel passes the raw
// payload. Both shapes are read.
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useStore } from 'dashboard/composables/store';
import { useAlert } from 'dashboard/composables';
import {
  CONTACT_FIELD_LABELS,
  requestErrorMessage,
} from 'dashboard/helper/requestErrorMessage';
import ContactAPI from 'dashboard/api/contacts';
import Button from 'dashboard/components-next/button/Button.vue';

const props = defineProps({
  contact: { type: Object, required: true },
});

// The contact page edits a local copy of the contact and posts all of it on save. `settled` hands
// it what changed (camelized, like that copy) so it can apply just that and keep unsaved edits;
// otherwise a later save would bring back what was just settled.
const emit = defineEmits(['settled']);

const { t } = useI18n();
const store = useStore();
const holders = ref({});
const updatingField = ref(null);

const CLAIMS = [
  {
    field: 'email',
    claimKey: 'claimed_email',
    camelKey: 'claimedEmail',
    camelField: 'email',
    label: t('CONTACT_PANEL.UNVERIFIED_DETAILS.EMAIL'),
  },
  {
    field: 'phone_number',
    claimKey: 'claimed_phone_number',
    camelKey: 'claimedPhoneNumber',
    camelField: 'phoneNumber',
    label: t('CONTACT_PANEL.UNVERIFIED_DETAILS.PHONE_NUMBER'),
  },
];

const attributes = computed(
  () =>
    props.contact.additional_attributes ||
    props.contact.additionalAttributes ||
    {}
);

const loginEmail = computed(
  () =>
    attributes.value.claimed_login_email || attributes.value.claimedLoginEmail
);

const claims = computed(() =>
  CLAIMS.map(claim => ({
    ...claim,
    value: attributes.value[claim.claimKey] || attributes.value[claim.camelKey],
  })).filter(claim => claim.value)
);

const isLoginEmail = claim =>
  claim.field === 'email' &&
  claim.value.toLowerCase() === loginEmail.value?.toLowerCase();

// The email claim and the login email are usually the same value: one lookup answers both.
const loginEmailClaim = computed(() => claims.value.find(isLoginEmail));

const lookups = computed(() =>
  loginEmail.value && !loginEmailClaim.value
    ? [
        ...claims.value,
        { key: 'login_email', field: 'email', value: loginEmail.value },
      ]
    : claims.value
);

const loginEmailHolder = computed(
  () => holders.value[loginEmailClaim.value ? 'email' : 'login_email']
);

const otherProduct = computed(() => {
  const holder = loginEmailHolder.value;
  if (!holder?.identifier) return null;

  // Inboxes of one product can share a name.
  const names = (holder.contact_inboxes || []).map(({ inbox }) => inbox?.name);
  return {
    id: holder.id,
    inboxes:
      [...new Set(names.filter(Boolean))].join(', ') || holder.name || '',
  };
});

// Replies go to the login email when the contact has no email, so the agent always sees it: here, or
// as a claim when both are the same value.
const showsLoginEmail = computed(
  () =>
    !!otherProduct.value ||
    (!!loginEmail.value && !loginEmailClaim.value && !props.contact.email)
);

// The login email waits for its lookup, so it does not show first as typed by the visitor.
const visibleClaims = computed(() =>
  claims.value.filter(
    claim =>
      !isLoginEmail(claim) ||
      (loginEmailHolder.value !== undefined && !otherProduct.value)
  )
);

// An exact match through the contacts filter (email compared case-insensitively there): a text
// search matches substrings of names and identifiers too and pages its results, so the holder can
// fall off the first page.
const findHolder = async claim => {
  try {
    const {
      data: { payload },
    } = await ContactAPI.filter(
      1,
      'name',
      {
        payload: [
          {
            attribute_key: claim.field,
            filter_operator: 'equal_to',
            values: [claim.value],
            query_operator: null,
          },
        ],
      },
      { includeContactInboxes: true }
    );
    return payload.find(other => other.id !== props.contact.id) || null;
  } catch {
    return null;
  }
};

// Lookups for a contact the panel has already moved away from are dropped: answering out of order,
// they would show the previous contact's holder on the current one.
let latestLookup = 0;
watch(
  () =>
    [
      props.contact.id,
      ...lookups.value.map(
        ({ key, field, value }) => `${key || field}:${value}`
      ),
    ].join('|'),
  async () => {
    latestLookup += 1;
    const lookup = latestLookup;
    holders.value = {};
    const entries = await Promise.all(
      lookups.value.map(async lookupItem => [
        lookupItem.key || lookupItem.field,
        await findHolder(lookupItem),
      ])
    );
    if (lookup === latestLookup) holders.value = Object.fromEntries(entries);
  },
  { immediate: true }
);

const settle = async (claim, changes, successMessage) => {
  updatingField.value = claim.field;
  // Settling the login email ends it as the address for replies too.
  const settlesLoginEmail = isLoginEmail(claim);
  try {
    await store.dispatch('contacts/update', {
      id: props.contact.id,
      ...changes,
      additional_attributes: {
        [claim.claimKey]: null,
        ...(settlesLoginEmail && { claimed_login_email: null }),
      },
    });
    useAlert(successMessage);
    emit('settled', {
      changes: changes[claim.field]
        ? { [claim.camelField]: changes[claim.field] }
        : {},
      claimKeys: [
        claim.camelKey,
        ...(settlesLoginEmail ? ['claimedLoginEmail'] : []),
      ],
    });
  } catch (error) {
    useAlert(
      requestErrorMessage(
        error,
        t,
        'CONTACT_PANEL.UNVERIFIED_DETAILS.ERROR',
        CONTACT_FIELD_LABELS
      )
    );
  } finally {
    updatingField.value = null;
  }
};

const confirmClaim = claim =>
  settle(
    claim,
    { [claim.field]: claim.value },
    t('CONTACT_PANEL.UNVERIFIED_DETAILS.CONFIRMED')
  );
const dismissClaim = claim =>
  settle(claim, {}, t('CONTACT_PANEL.UNVERIFIED_DETAILS.DISMISSED'));
</script>

<!-- eslint-disable-next-line vue/no-root-v-if -->
<template>
  <div
    v-if="showsLoginEmail || visibleClaims.length"
    class="flex flex-col w-full gap-3"
  >
    <div
      v-if="showsLoginEmail"
      class="flex flex-col gap-1 p-3 rounded-lg outline outline-1 outline-n-weak bg-n-alpha-1"
    >
      <router-link
        v-if="otherProduct"
        :to="{
          name: 'contacts_edit',
          params: { contactId: otherProduct.id },
        }"
        class="text-sm font-medium break-words text-n-blue-11 hover:underline"
      >
        {{
          t('CONTACT_PANEL.OTHER_PRODUCT.TITLE', {
            name: otherProduct.inboxes,
          })
        }}
      </router-link>
      <span class="text-xs break-all text-n-slate-11">
        {{ t('CONTACT_PANEL.OTHER_PRODUCT.LOGIN_EMAIL', { name: loginEmail }) }}
      </span>
    </div>
    <div
      v-if="visibleClaims.length"
      class="flex flex-col w-full gap-3 p-3 rounded-lg outline outline-1 outline-n-amber-6 bg-n-amber-2"
    >
      <div class="flex flex-col gap-1">
        <span class="text-sm font-medium text-n-amber-11">
          {{ t('CONTACT_PANEL.UNVERIFIED_DETAILS.TITLE') }}
        </span>
        <span class="text-xs text-n-slate-11">
          {{ t('CONTACT_PANEL.UNVERIFIED_DETAILS.DESCRIPTION') }}
        </span>
      </div>
      <div
        v-for="claim in visibleClaims"
        :key="claim.field"
        class="flex flex-col gap-1.5"
      >
        <span class="text-xs text-n-slate-11">
          {{ claim.label }}
        </span>
        <span class="text-sm break-all text-n-slate-12">{{ claim.value }}</span>
        <router-link
          v-if="holders[claim.field]"
          :to="{
            name: 'contacts_edit',
            params: { contactId: holders[claim.field].id },
          }"
          class="text-xs text-n-blue-11 hover:underline"
        >
          {{
            t('CONTACT_PANEL.UNVERIFIED_DETAILS.HELD_BY', {
              name: holders[claim.field].name,
            })
          }}
        </router-link>
        <div class="flex gap-2">
          <Button
            v-if="!holders[claim.field]"
            :label="t('CONTACT_PANEL.UNVERIFIED_DETAILS.CONFIRM')"
            size="xs"
            color="amber"
            :is-loading="updatingField === claim.field"
            :disabled="!!updatingField"
            @click="confirmClaim(claim)"
          />
          <Button
            :label="t('CONTACT_PANEL.UNVERIFIED_DETAILS.DISMISS')"
            size="xs"
            variant="faded"
            color="slate"
            :disabled="!!updatingField"
            @click="dismissClaim(claim)"
          />
        </div>
      </div>
    </div>
  </div>
</template>
