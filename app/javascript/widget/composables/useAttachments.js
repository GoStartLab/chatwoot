import { computed } from 'vue';
import { useStore } from 'vuex';

export function useAttachments() {
  const store = useStore();

  const shouldShowFilePicker = computed(
    () => store.getters['appConfig/getShouldShowFilePicker']
  );

  const shouldShowEmojiPicker = computed(
    () => store.getters['appConfig/getShouldShowEmojiPicker']
  );

  const hasAttachmentsEnabled = computed(() => {
    const channelConfig = window.chatwootWebChannel;
    return channelConfig?.enabledFeatures?.includes('attachments') || false;
  });

  const hasEmojiPickerEnabled = computed(() => {
    const channelConfig = window.chatwootWebChannel;
    return channelConfig?.enabledFeatures?.includes('emoji_picker') || false;
  });

  const canHandleAttachments = computed(() => {
    // If enableFileUpload was explicitly set via SDK, prioritize that
    if (shouldShowFilePicker.value !== undefined) {
      return shouldShowFilePicker.value;
    }

    // Otherwise, fall back to inbox settings only
    return hasAttachmentsEnabled.value;
  });

  // A boolean from the SDK (window.chatwootSettings) wins over the inbox value.
  const inboxFlag = (getter, channelKey) =>
    computed(() => {
      const sdkValue = store.getters[`appConfig/${getter}`];
      if (typeof sdkValue === 'boolean') return sdkValue;
      return !!window.chatwootWebChannel?.[channelKey];
    });

  const attachmentEditorEnabled = inboxFlag(
    'getAttachmentEditorEnabled',
    'attachmentEditorEnabled'
  );
  const screenCaptureEnabled = inboxFlag(
    'getScreenCaptureEnabled',
    'screenCaptureEnabled'
  );
  const screenCaptureEditorEnabled = inboxFlag(
    'getScreenCaptureEditorEnabled',
    'screenCaptureEditorEnabled'
  );
  const sendAttachmentsWithMessage = inboxFlag(
    'getSendAttachmentsWithMessage',
    'sendAttachmentsWithMessage'
  );

  return {
    shouldShowFilePicker,
    shouldShowEmojiPicker,
    hasAttachmentsEnabled,
    hasEmojiPickerEnabled,
    canHandleAttachments,
    attachmentEditorEnabled,
    screenCaptureEnabled,
    screenCaptureEditorEnabled,
    sendAttachmentsWithMessage,
  };
}
