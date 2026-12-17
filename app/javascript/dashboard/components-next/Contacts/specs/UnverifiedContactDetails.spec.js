import { flushPromises, mount } from '@vue/test-utils';
import { useStore } from 'dashboard/composables/store';
import { useAlert } from 'dashboard/composables';
import ContactAPI from 'dashboard/api/contacts';
import UnverifiedContactDetails from '../UnverifiedContactDetails.vue';

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key, params) => (params ? `${key}:${params.name}` : key),
  }),
}));
vi.mock('dashboard/composables/store');
vi.mock('dashboard/composables');
vi.mock('dashboard/api/contacts', () => ({ default: { filter: vi.fn() } }));

const dispatch = vi.fn();
const stubs = {
  RouterLink: {
    props: ['to'],
    template: '<a :data-contact="to.params.contactId"><slot /></a>',
  },
  Button: {
    props: ['label'],
    emits: ['click'],
    template: '<button @click="$emit(\'click\')">{{ label }}</button>',
  },
};

const mountWith = (contact, holderPayload = []) => {
  ContactAPI.filter.mockResolvedValue({ data: { payload: holderPayload } });
  return mount(UnverifiedContactDetails, {
    props: { contact },
    global: { stubs },
  });
};

const buttonLabeled = (wrapper, label) =>
  wrapper.findAll('button').find(button => button.text() === label);

describe('UnverifiedContactDetails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useStore.mockReturnValue({ dispatch });
    dispatch.mockResolvedValue();
  });

  it('renders nothing when the contact has no unverified value', async () => {
    const wrapper = mountWith({
      id: 7,
      additional_attributes: { city: 'Recife' },
    });
    await flushPromises();

    expect(wrapper.html()).toBe('<!--v-if-->');
  });

  it('looks the holder up by an exact match on the field', async () => {
    mountWith({
      id: 7,
      additional_attributes: { claimed_phone_number: '+5511977776666' },
    });
    await flushPromises();

    expect(ContactAPI.filter).toHaveBeenCalledWith(
      1,
      'name',
      {
        payload: [
          {
            attribute_key: 'phone_number',
            filter_operator: 'equal_to',
            values: ['+5511977776666'],
            query_operator: null,
          },
        ],
      },
      { includeContactInboxes: true }
    );
  });

  it('confirms a value nobody else holds onto the contact and clears the claim', async () => {
    const wrapper = mountWith(
      {
        id: 7,
        additional_attributes: { claimed_phone_number: '+5511977776666' },
      },
      [{ id: 7, phone_number: '+5511977776666' }]
    );
    await flushPromises();

    expect(wrapper.text()).toContain('+5511977776666');
    await buttonLabeled(
      wrapper,
      'CONTACT_PANEL.UNVERIFIED_DETAILS.CONFIRM'
    ).trigger('click');
    await flushPromises();

    expect(dispatch).toHaveBeenCalledWith('contacts/update', {
      id: 7,
      phone_number: '+5511977776666',
      additional_attributes: { claimed_phone_number: null },
    });
    expect(useAlert).toHaveBeenCalledWith(
      'CONTACT_PANEL.UNVERIFIED_DETAILS.CONFIRMED'
    );
    expect(wrapper.emitted('settled')).toEqual([
      [
        {
          changes: { phoneNumber: '+5511977776666' },
          claimKeys: ['claimedPhoneNumber'],
        },
      ],
    ]);
  });

  it('points to the contact that already holds the value instead of offering to confirm it', async () => {
    const wrapper = mountWith(
      {
        id: 7,
        additional_attributes: { claimed_email: 'Customer@Example.com' },
      },
      [{ id: 9, name: 'Customer', email: 'customer@example.com' }]
    );
    await flushPromises();

    const link = wrapper.find('a');
    expect(link.attributes('data-contact')).toBe('9');
    expect(link.text()).toBe(
      'CONTACT_PANEL.UNVERIFIED_DETAILS.HELD_BY:Customer'
    );
    expect(
      buttonLabeled(wrapper, 'CONTACT_PANEL.UNVERIFIED_DETAILS.CONFIRM')
    ).toBeUndefined();
  });

  it('reads the camelized contact the contact page gets from the store', async () => {
    const wrapper = mountWith({
      id: 7,
      additionalAttributes: { claimedPhoneNumber: '+5511977776666' },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('+5511977776666');
  });

  it('drops a lookup that answers after the panel moved to another contact', async () => {
    let answerFirst;
    ContactAPI.filter.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          answerFirst = resolve;
        })
    );
    const wrapper = mount(UnverifiedContactDetails, {
      props: {
        contact: {
          id: 7,
          additional_attributes: { claimed_email: 'same@example.com' },
        },
      },
      global: { stubs },
    });
    ContactAPI.filter.mockResolvedValueOnce({ data: { payload: [] } });
    await wrapper.setProps({
      contact: {
        id: 8,
        additional_attributes: { claimed_email: 'same@example.com' },
      },
    });
    await flushPromises();

    answerFirst({ data: { payload: [{ id: 9, name: 'Other' }] } });
    await flushPromises();

    expect(wrapper.find('a').exists()).toBe(false);
    expect(
      buttonLabeled(wrapper, 'CONTACT_PANEL.UNVERIFIED_DETAILS.CONFIRM')
    ).toBeDefined();
  });

  it('dismisses a claim without touching the contact field', async () => {
    const wrapper = mountWith({
      id: 7,
      additional_attributes: { claimed_email: 'someone@example.com' },
    });
    await flushPromises();

    await buttonLabeled(
      wrapper,
      'CONTACT_PANEL.UNVERIFIED_DETAILS.DISMISS'
    ).trigger('click');
    await flushPromises();

    expect(dispatch).toHaveBeenCalledWith('contacts/update', {
      id: 7,
      additional_attributes: { claimed_email: null },
    });
    expect(wrapper.emitted('settled')).toEqual([
      [{ changes: {}, claimKeys: ['claimedEmail'] }],
    ]);
  });

  describe('with the email of a signed login', () => {
    const contact = {
      id: 7,
      additional_attributes: {
        claimed_email: 'maria@example.com',
        claimed_login_email: 'maria@example.com',
      },
    };
    const inboxes = [
      { inbox: { id: 1, name: 'Rede Pesca' } },
      { inbox: { id: 2, name: 'Rede Pesca' } },
      { inbox: { id: 3, name: 'Inspekio' } },
    ];

    it('names each inbox of the other contact once and offers no merge', async () => {
      const wrapper = mountWith(contact, [
        { id: 9, name: 'Maria', identifier: 'b', contact_inboxes: inboxes },
      ]);
      expect(wrapper.html()).toBe('<!--v-if-->');
      await flushPromises();

      const link = wrapper.find('a');
      expect(link.attributes('data-contact')).toBe('9');
      expect(link.text()).toBe(
        'CONTACT_PANEL.OTHER_PRODUCT.TITLE:Rede Pesca, Inspekio'
      );
      expect(wrapper.text()).toContain(
        'CONTACT_PANEL.OTHER_PRODUCT.LOGIN_EMAIL:maria@example.com'
      );
      expect(wrapper.text()).not.toContain('UNVERIFIED_DETAILS');
      expect(ContactAPI.filter).toHaveBeenCalledTimes(1);
    });

    it('still points to the merge when the other contact has no identifier, and dismisses both emails', async () => {
      const wrapper = mountWith(contact, [
        { id: 9, name: 'Maria', identifier: null, contact_inboxes: inboxes },
      ]);
      await flushPromises();

      expect(wrapper.text()).toContain(
        'CONTACT_PANEL.UNVERIFIED_DETAILS.HELD_BY:Maria'
      );
      expect(wrapper.text()).not.toContain('OTHER_PRODUCT');

      await buttonLabeled(
        wrapper,
        'CONTACT_PANEL.UNVERIFIED_DETAILS.DISMISS'
      ).trigger('click');
      await flushPromises();

      expect(dispatch).toHaveBeenCalledWith('contacts/update', {
        id: 7,
        additional_attributes: {
          claimed_email: null,
          claimed_login_email: null,
        },
      });
      expect(wrapper.emitted('settled')).toEqual([
        [{ changes: {}, claimKeys: ['claimedEmail', 'claimedLoginEmail'] }],
      ]);
    });

    it('keeps the notice of another email the visitor typed', async () => {
      const wrapper = mountWith(
        {
          id: 7,
          additionalAttributes: {
            claimedEmail: 'typed@example.com',
            claimedLoginEmail: 'maria@example.com',
          },
        },
        [{ id: 9, name: 'Maria', identifier: 'b', contact_inboxes: inboxes }]
      );
      await flushPromises();

      expect(wrapper.text()).toContain('OTHER_PRODUCT.TITLE');
      expect(wrapper.text()).toContain('typed@example.com');
    });

    it('shows the login email that gets the replies next to another typed email', async () => {
      const wrapper = mountWith(
        {
          id: 7,
          additional_attributes: {
            claimed_email: 'typed@example.com',
            claimed_login_email: 'maria@example.com',
          },
        },
        [{ id: 9, name: 'Maria', identifier: null }]
      );
      await flushPromises();

      expect(wrapper.text()).toContain(
        'CONTACT_PANEL.OTHER_PRODUCT.LOGIN_EMAIL:maria@example.com'
      );
      expect(wrapper.text()).not.toContain('OTHER_PRODUCT.TITLE');
      expect(wrapper.text()).toContain('typed@example.com');
    });
  });
});
