import Cookies from 'js-cookie';
import { IFrameHelper } from '../IFrameHelper';
import { SET_USER_ERROR } from '../../widget/constants/errorTypes';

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
