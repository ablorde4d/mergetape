export type Identity = { names: string[]; emails: string[]; githubLogins: string[] };

const NOREPLY = /@users\.noreply\.github\.com$/i;

const norm = (s: string) => s.trim().toLowerCase();

/** True for GitHub's private commit address ("12345+ada@users.noreply.github.com"). */
export const isGithubNoreply = (email: string): boolean => NOREPLY.test(email.trim());

/** The GitHub login a noreply address carries, lowercased ("12345+Ada@users.noreply.github.com" → "ada"), or null. */
export function noreplyLogin(email: string): string | null {
  const e = norm(email);
  return NOREPLY.test(e) ? e.replace(/@.*$/, '').replace(/^\d+\+/, '') : null;
}

/**
 * True when a commit author (or co-author) is this person. An email match always wins.
 * A GitHub noreply address is also yours when it carries one of your logins: one you gave, or the one
 * in a noreply address of your own (the same account, in the older or newer address format).
 * A name alone only counts when there is no real email to go by (empty or GitHub noreply),
 * so two people who share a name are not merged.
 */
export function isMe(id: Identity, name: string, email: string): boolean {
  const e = norm(email);
  if (e && id.emails.some((x) => norm(x) === e)) return true;
  const login = noreplyLogin(e);
  if (login !== null) {
    if (id.githubLogins.some((l) => norm(l) === login) || id.emails.some((x) => noreplyLogin(x) === login)) return true;
  }
  if (e && login === null) return false;
  const n = norm(name);
  return n !== '' && id.names.some((x) => norm(x) === n);
}
