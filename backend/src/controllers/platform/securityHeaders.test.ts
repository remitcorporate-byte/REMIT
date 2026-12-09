import { describe, expect, it } from 'vitest';
import { platformRefreshCookie } from './auth.controller';

describe('platform refresh cookie', () => {
  it('is HttpOnly and scoped to platform routes', () => {
    const cookie = platformRefreshCookie('test-token', 28800, false, false);
    expect(cookie).toContain('Path=/api/v1/platform');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
  });
  it('is Secure in production and in cross-site mode', () => {
    expect(platformRefreshCookie('test', 28800, true, false)).toContain('; Secure');
    expect(platformRefreshCookie('test', 28800, false, true)).toContain('SameSite=None; Secure');
  });
});
