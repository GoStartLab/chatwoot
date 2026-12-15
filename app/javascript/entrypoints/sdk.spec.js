import Cookies from 'js-cookie';
import { IFrameHelper } from '../sdk/IFrameHelper';
import './sdk';

vi.mock('../sdk/IFrameHelper', () => ({
  IFrameHelper: {
    createFrame: vi.fn(),
    sendMessage: vi.fn(),
  },
}));

describe('$chatwoot.setUser', () => {
  beforeEach(() => {
    delete window.$chatwoot;
    window.chatwootSettings = {};
    vi.spyOn(Cookies, 'get').mockReturnValue(undefined);
    vi.spyOn(Cookies, 'set').mockImplementation(() => {});

    window.chatwootSDK.run({
      baseUrl: 'https://app.chatwoot.com',
      websiteToken: 'website-token',
    });
  });

  afterEach(() => {
    delete window.$chatwoot;
    delete window.chatwootSettings;
    vi.restoreAllMocks();
  });

  it('updates the SDK identity synchronously', () => {
    const user = { name: 'Pranav' };

    const result = window.$chatwoot.setUser('first-user', user);

    expect(result).toBeUndefined();
    expect(window.$chatwoot.identifier).toBe('first-user');
    expect(window.$chatwoot.user).toBe(user);
    expect(IFrameHelper.sendMessage).toHaveBeenCalledWith('set-user', {
      identifier: 'first-user',
      user,
    });
  });

  it('keeps the latest identity after consecutive calls', () => {
    const firstUser = { name: 'First user' };
    const secondUser = { name: 'Second user' };

    window.$chatwoot.setUser('first-user', firstUser);
    window.$chatwoot.setUser('second-user', secondUser);

    expect(window.$chatwoot.identifier).toBe('second-user');
    expect(window.$chatwoot.user).toBe(secondUser);
    expect(IFrameHelper.sendMessage).toHaveBeenLastCalledWith('set-user', {
      identifier: 'second-user',
      user: secondUser,
    });
  });
});

describe('$chatwoot.reset', () => {
  beforeEach(() => {
    delete window.$chatwoot;
    window.chatwootSettings = { baseDomain: 'example.com' };
    IFrameHelper.getAppFrame = vi.fn(() => document.createElement('iframe'));
    IFrameHelper.getUrl = vi.fn(() => 'https://app.chatwoot.com/widget');
    vi.spyOn(Cookies, 'remove').mockImplementation(() => {});

    window.chatwootSDK.run({
      baseUrl: 'https://app.chatwoot.com',
      websiteToken: 'website-token',
    });
  });

  afterEach(() => {
    delete window.$chatwoot;
    delete window.chatwootSettings;
    vi.restoreAllMocks();
  });

  it('removes the chat cookies also on the base domain', () => {
    vi.spyOn(Cookies, 'get').mockReturnValue({
      'cw_conversation_website-token': 'jwt',
      'cw_user_website-token': 'hash',
      cw_conversation: 'legacy',
    });

    window.$chatwoot.reset();

    [
      'cw_conversation_website-token',
      'cw_user_website-token',
      'cw_conversation',
    ].forEach(name => {
      expect(Cookies.remove).toHaveBeenCalledWith(name);
      expect(Cookies.remove).toHaveBeenCalledWith(name, {
        domain: 'example.com',
      });
    });
  });
});
