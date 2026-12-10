import { actions } from '../../appConfig';

const commit = vi.fn();
describe('#actions', () => {
  beforeEach(() => {
    commit.mockClear();
  });

  describe('#setAppConfig', () => {
    const committed = () => commit.mock.calls[0][1];

    it('keeps the inbox flags undefined when the page sets none', () => {
      actions.setAppConfig({ commit }, {});
      expect(committed()).toMatchObject({
        attachmentEditorEnabled: undefined,
        screenCaptureEnabled: undefined,
        screenCaptureEditorEnabled: undefined,
        sendAttachmentsWithMessage: undefined,
      });
    });

    it('passes the inbox flags the page sets', () => {
      actions.setAppConfig(
        { commit },
        {
          attachmentEditorEnabled: false,
          screenCaptureEnabled: true,
          screenCaptureEditorEnabled: false,
          sendAttachmentsWithMessage: true,
        }
      );
      expect(committed()).toMatchObject({
        attachmentEditorEnabled: false,
        screenCaptureEnabled: true,
        screenCaptureEditorEnabled: false,
        sendAttachmentsWithMessage: true,
      });
    });
  });

  describe('#setReferrerHost', () => {
    it('creates actions properly', () => {
      actions.setReferrerHost({ commit }, 'www.chatwoot.com');
      expect(commit.mock.calls).toEqual([
        ['SET_REFERRER_HOST', 'www.chatwoot.com'],
      ]);
    });
  });

  describe('#setBubbleVisibility', () => {
    it('creates actions properly', () => {
      actions.setBubbleVisibility({ commit }, false);
      expect(commit.mock.calls).toEqual([['SET_BUBBLE_VISIBILITY', false]]);
    });
  });

  describe('#setWidgetColor', () => {
    it('creates actions properly', () => {
      actions.setWidgetColor({ commit }, '#eaeaea');
      expect(commit.mock.calls).toEqual([['SET_WIDGET_COLOR', '#eaeaea']]);
    });
  });

  describe('#setColorScheme', () => {
    it('creates actions for dark mode properly', () => {
      actions.setColorScheme({ commit }, 'dark');
      expect(commit.mock.calls).toEqual([['SET_COLOR_SCHEME', 'dark']]);
    });
  });

  describe('#setRouteTransitionState', () => {
    it('creates actions properly', () => {
      actions.setRouteTransitionState({ commit }, false);
      expect(commit.mock.calls).toEqual([['SET_ROUTE_UPDATE_STATE', false]]);
    });
  });
});
