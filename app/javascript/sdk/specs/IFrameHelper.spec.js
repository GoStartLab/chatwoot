import Cookies from 'js-cookie';
import { IFrameHelper } from '../IFrameHelper';
import { SET_USER_ERROR } from '../../widget/constants/errorTypes';
import { popoutChatWindow } from '../../widget/helpers/popoutHelper';

vi.mock('../../widget/helpers/popoutHelper', () => ({
  popoutChatWindow: vi.fn(),
}));

const buildMessage = payload => `chatwoot-widget:${JSON.stringify(payload)}`;

describe('IFrameHelper', () => {
  let iframe;
  let otherFrame;

  const postFrom = (source, payload) => {
    window.onmessage({ data: buildMessage(payload), source });
  };

  beforeEach(() => {
    iframe = document.createElement('iframe');
    iframe.id = 'chatwoot_live_chat_widget';
    otherFrame = document.createElement('iframe');
    document.body.appendChild(iframe);
    document.body.appendChild(otherFrame);

    window.$chatwoot = {
      baseUrl: 'https://app.chatwoot.com',
      websiteToken: 'website-token',
      toggle: vi.fn(),
    };
    IFrameHelper.initPostMessageCommunication();
  });

  afterEach(() => {
    iframe.remove();
    otherFrame.remove();
    window.onmessage = null;
    delete window.$chatwoot;
    vi.restoreAllMocks();
    popoutChatWindow.mockClear();
  });

  describe('#initPostMessageCommunication', () => {
    it('handles events sent by the widget frame', () => {
      const closeChat = vi
        .spyOn(IFrameHelper.events, 'closeChat')
        .mockImplementation(() => {});

      postFrom(iframe.contentWindow, { event: 'closeChat' });

      expect(closeChat).toHaveBeenCalledTimes(1);
    });

    it('ignores events sent by other frames', () => {
      const closeChat = vi
        .spyOn(IFrameHelper.events, 'closeChat')
        .mockImplementation(() => {});

      postFrom(otherFrame.contentWindow, { event: 'closeChat' });

      expect(closeChat).not.toHaveBeenCalled();
    });

    it('ignores events sent by the host window', () => {
      const setAuthCookie = vi
        .spyOn(IFrameHelper.events, 'setAuthCookie')
        .mockImplementation(() => {});

      postFrom(window, {
        event: 'setAuthCookie',
        data: { widgetAuthToken: 'other-token' },
      });

      expect(setAuthCookie).not.toHaveBeenCalled();
    });

    it('ignores events without a source', () => {
      const closeChat = vi
        .spyOn(IFrameHelper.events, 'closeChat')
        .mockImplementation(() => {});

      postFrom(null, { event: 'closeChat' });

      expect(closeChat).not.toHaveBeenCalled();
    });

    it('ignores events when the widget frame is missing', () => {
      const closeChat = vi
        .spyOn(IFrameHelper.events, 'closeChat')
        .mockImplementation(() => {});
      const frameWindow = iframe.contentWindow;
      iframe.remove();

      postFrom(frameWindow, { event: 'closeChat' });

      expect(closeChat).not.toHaveBeenCalled();
    });
  });

  describe('events.popoutChatWindow', () => {
    it('opens the popout using the SDK configuration', () => {
      vi.spyOn(Cookies, 'get').mockReturnValue('conversation-token');

      postFrom(iframe.contentWindow, {
        event: 'popoutChatWindow',
        baseUrl: 'https://example.com',
        websiteToken: 'other-token',
        locale: 'fr',
      });

      expect(window.$chatwoot.toggle).toHaveBeenCalledWith('close');
      expect(popoutChatWindow).toHaveBeenCalledWith(
        'https://app.chatwoot.com',
        'website-token',
        'fr',
        'conversation-token'
      );
    });
  });
});

describe('IFrameHelper.events', () => {
  beforeEach(() => {
    window.$chatwoot = {
      websiteToken: 'website-token',
      baseDomain: 'example.com',
    };
    vi.spyOn(Cookies, 'remove').mockImplementation(() => {});
    vi.spyOn(Cookies, 'set').mockImplementation(() => {});
  });

  afterEach(() => {
    delete window.$chatwoot;
    vi.restoreAllMocks();
  });

  it('removes the identity cookie with and without the base domain on a refused setUser', () => {
    IFrameHelper.events.error({ errorType: SET_USER_ERROR, data: {} });

    expect(Cookies.remove).toHaveBeenCalledWith('cw_user_website-token');
    expect(Cookies.remove).toHaveBeenCalledWith('cw_user_website-token', {
      domain: 'example.com',
    });
  });

  it('writes only the conversation cookie of this inbox on setAuthCookie', () => {
    IFrameHelper.events.setAuthCookie({ data: { widgetAuthToken: 'jwt' } });

    expect(Cookies.set).toHaveBeenCalledWith(
      'cw_conversation_website-token',
      'jwt',
      { expires: 365, sameSite: 'Lax', domain: 'example.com' }
    );
    expect(Cookies.remove).not.toHaveBeenCalled();
  });
});
