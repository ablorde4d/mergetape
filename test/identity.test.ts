import { describe, expect, it } from 'vitest';
import { isMe, type Identity } from '../src/identity.js';

const ada: Identity = { names: ['Ada Example'], emails: ['ADA@example.com'], githubLogins: ['ada-example'] };

describe('isMe', () => {
  it('matches on email, case-insensitively', () => {
    expect(isMe(ada, 'Someone Else', 'ada@EXAMPLE.com')).toBe(true);
  });

  it('matches on name when the email is a GitHub noreply address', () => {
    expect(isMe(ada, 'ada example', '12345+ada-example@users.noreply.github.com')).toBe(true);
  });

  it('matches a GitHub noreply address by login: one you gave, or the one in your own noreply email', () => {
    expect(isMe(ada, 'Another Name', '999+Ada-Example@users.noreply.github.com')).toBe(true);
    const viaEmail: Identity = { names: ['Ada Example'], emails: ['12345+ada-ex@users.noreply.github.com'], githubLogins: [] };
    expect(isMe(viaEmail, 'Another Name', 'ada-ex@users.noreply.github.com')).toBe(true);
    expect(isMe(viaEmail, 'Another Name', '777+someone-else@users.noreply.github.com')).toBe(false);
  });

  it('matches on name when the email is empty', () => {
    expect(isMe(ada, 'Ada Example', '')).toBe(true);
  });

  it('does not match a name alone when the email is a different real address', () => {
    expect(isMe(ada, 'Ada Example', 'ada@other.example')).toBe(false);
  });

  it('does not match a different person', () => {
    expect(isMe(ada, 'Bob Sample', 'bob@example.com')).toBe(false);
  });
});
