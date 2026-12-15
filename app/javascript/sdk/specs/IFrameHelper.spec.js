import Cookies from 'js-cookie';
import { IFrameHelper } from '../IFrameHelper';
import { SET_USER_ERROR } from '../../widget/constants/errorTypes';

describe('IFrameHelper.events.error', () => {
  beforeEach(() => {
    window.$chatwoot = {
      websiteToken: 'website-token',
      baseDomain: 'example.com',
    };
    vi.spyOn(Cookies, 'remove').mockImplementation(() => {});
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
});
