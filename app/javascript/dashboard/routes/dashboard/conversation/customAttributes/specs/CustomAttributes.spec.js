import { flushPromises, mount } from '@vue/test-utils';
import { computed, ref } from 'vue';
import CustomAttributes from '../CustomAttributes.vue';

const definitions = ref([]);
const contactAttributes = ref({});
const uiSettings = ref({});
const conversationId = ref(1);
const updateUISettings = vi.fn();

vi.mock('vue-router', () => ({ useRoute: () => ({ params: {} }) }));
vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key, params) => (params ? `${key} ${params.count}` : key),
  }),
}));
vi.mock('dashboard/composables', () => ({ useAlert: vi.fn() }));
vi.mock('dashboard/composables/useAdmin', () => ({
  useAdmin: () => ({ isAdmin: ref(false) }),
}));
vi.mock('dashboard/composables/useUISettings', () => ({
  useUISettings: () => ({ uiSettings, updateUISettings }),
}));
vi.mock('dashboard/composables/store', () => ({
  useStore: () => ({ dispatch: vi.fn() }),
  useStoreGetters: () => ({
    getSelectedChat: computed(() => ({
      id: conversationId.value,
      meta: { sender: { id: 7 } },
    })),
    'attributes/getAttributesByModel': computed(() => () => definitions.value),
    'contacts/getContact': computed(() => () => ({
      custom_attributes: contactAttributes.value,
    })),
  }),
}));

const define = (...keys) =>
  keys.map((key, index) => ({
    id: index + 1,
    attribute_key: key,
    attribute_display_name: key,
    attribute_display_type: 'text',
    attribute_values: [],
  }));

const DraggableStub = {
  name: 'Draggable',
  props: ['list', 'disabled'],
  emits: ['start', 'end'],
  template:
    '<div><slot v-for="element in list" name="item" :element="element" /></div>',
};
const CustomAttributeStub = {
  name: 'CustomAttribute',
  props: ['attributeKey', 'value'],
  template: '<p data-test="attribute">{{ attributeKey }}</p>',
};
// The panel sends every click to the prompt, which checks links from unverified visitors.
const UnverifiedLinkPromptStub = {
  name: 'UnverifiedLinkPrompt',
  methods: { interceptClick: () => {} },
  template: '<div />',
};
const mountPanel = () =>
  mount(CustomAttributes, {
    props: {
      attributeType: 'contact_attribute',
      attributeFrom: 'conversation_contact_panel',
      contactId: 7,
    },
    global: {
      stubs: {
        Draggable: DraggableStub,
        CustomAttribute: CustomAttributeStub,
        NextButton: false,
        RouterLink: true,
        UnverifiedLinkPrompt: UnverifiedLinkPromptStub,
      },
    },
  });

const shownKeys = wrapper =>
  wrapper.findAll('[data-test="attribute"]').map(item => item.text());
const findButton = (wrapper, label) =>
  wrapper.findAll('button').find(button => button.text().startsWith(label));

describe('CustomAttributes', () => {
  beforeEach(() => {
    definitions.value = define('plan', 'onboarding', 'language');
    contactAttributes.value = { plan: 'pro', onboarding: '' };
    uiSettings.value = {};
    conversationId.value = 1;
    updateUISettings.mockClear();
  });

  it('shows only the attributes with a value', () => {
    expect(shownKeys(mountPanel())).toEqual(['plan']);
  });

  it('keeps false and 0, which are values', () => {
    contactAttributes.value = { plan: false, onboarding: 0, language: null };
    expect(shownKeys(mountPanel())).toEqual(['plan', 'onboarding']);
  });

  it('shows and hides the empty attributes with the button', async () => {
    const wrapper = mountPanel();
    const show = findButton(wrapper, 'CUSTOM_ATTRIBUTES.SHOW_EMPTY');
    expect(show.text()).toBe('CUSTOM_ATTRIBUTES.SHOW_EMPTY 2');

    await show.trigger('click');
    expect(shownKeys(wrapper)).toEqual(['plan', 'onboarding', 'language']);

    await findButton(wrapper, 'CUSTOM_ATTRIBUTES.HIDE_EMPTY').trigger('click');
    expect(shownKeys(wrapper)).toEqual(['plan']);
  });

  it('hides the empty attributes again in another conversation', async () => {
    const wrapper = mountPanel();
    await findButton(wrapper, 'CUSTOM_ATTRIBUTES.SHOW_EMPTY').trigger('click');

    conversationId.value = 2;
    await flushPromises();
    expect(shownKeys(wrapper)).toEqual(['plan']);
  });

  it('counts only the attributes with a value for the show more button', () => {
    definitions.value = define('a', 'b', 'c', 'd', 'e', 'f');
    contactAttributes.value = { a: '1', f: '6' };
    const wrapper = mountPanel();
    expect(shownKeys(wrapper)).toEqual(['a', 'f']);
    expect(findButton(wrapper, 'CUSTOM_ATTRIBUTES.SHOW_MORE')).toBeUndefined();
  });

  it('shows the empty attributes that come after the first five', async () => {
    definitions.value = define('a', 'b', 'c', 'd', 'e', 'f', 'empty');
    contactAttributes.value = { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1 };
    const wrapper = mountPanel();
    expect(shownKeys(wrapper)).toHaveLength(5);
    expect(findButton(wrapper, 'CUSTOM_ATTRIBUTES.SHOW_MORE')).toBeDefined();

    await findButton(wrapper, 'CUSTOM_ATTRIBUTES.SHOW_EMPTY').trigger('click');
    expect(shownKeys(wrapper)).toContain('empty');
    expect(findButton(wrapper, 'CUSTOM_ATTRIBUTES.SHOW_MORE')).toBeUndefined();
  });

  it('does not say there are no attributes when all of them are empty', () => {
    contactAttributes.value = {};
    const wrapper = mountPanel();
    expect(shownKeys(wrapper)).toEqual([]);
    expect(wrapper.text()).not.toContain('NO_RECORDS_FOUND');
    expect(findButton(wrapper, 'CUSTOM_ATTRIBUTES.SHOW_EMPTY')).toBeDefined();
  });

  describe('when the agent drags an attribute', () => {
    const ORDER_KEY = 'conversation_elements_order_conversation_contact_panel';

    const dragLastToFirst = savedOrder => {
      uiSettings.value = {
        [ORDER_KEY]: savedOrder,
        show_all_attributes_conversation_contact_panel: true,
      };
      const draggable = mountPanel().findComponent(DraggableStub);
      const { list } = draggable.props();
      // vuedraggable moves the item inside the list it gets.
      list.splice(0, 0, list.pop());
      draggable.vm.$emit('end');
    };

    it('keeps the place of the hidden attributes', () => {
      definitions.value = define('a', 'hidden', 'b', 'c');
      contactAttributes.value = { a: '1', b: '2', c: '3' };
      dragLastToFirst(['a', 'hidden', 'b', 'c']);

      expect(updateUISettings).toHaveBeenLastCalledWith({
        [ORDER_KEY]: ['c', 'a', 'hidden', 'b'],
      });
    });

    it('keeps the hidden attributes that the saved order does not have', () => {
      definitions.value = define('a', 'b', 'newHidden', 'c');
      contactAttributes.value = { a: '1', b: '2' };
      dragLastToFirst(['a', 'b']);

      expect(updateUISettings).toHaveBeenLastCalledWith({
        [ORDER_KEY]: ['b', 'a', 'newHidden', 'c'],
      });
    });
  });
});
