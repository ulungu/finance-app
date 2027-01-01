/**
 * What to do with the data on this device when a cloud account signs in. Pure rules, no database or network.
 * The main one: data of one account never goes to another account's cloud without asking.
 */

/** Whose data is on the device, compared with the account that has just signed in. */
export type DataOwner = 'same' | 'other' | 'unknown';

/** `merge`, `cloud` and `phone` as in syncService.link; null = the person must choose. */
export type LinkDecision = 'merge' | 'cloud' | null;

export interface LinkSituation {
  /** The site is a window onto the cloud and starts empty. */
  web: boolean;
  owner: DataOwner;
  /** Data of the other account on this device includes changes its cloud has not got. */
  unsent: boolean;
  /** Accounts, operations, debts, budgets. */
  cloudHasData: boolean;
  cloudHasCategories: boolean;
  deviceHasData: boolean;
}

export function decideLink(s: LinkSituation): LinkDecision {
  // Another account's changes that are nowhere else: neither erased nor uploaded silently.
  if (s.owner === 'other' && s.unsent && s.deviceHasData) return null;
  if (s.web) return s.owner === 'other' || s.cloudHasData || s.cloudHasCategories ? 'cloud' : 'merge';
  // Signed out and back in with the same address: the same rows, the newer edit wins.
  if (s.owner === 'same') return 'merge';
  if (s.deviceHasData) return null;
  // Nothing was entered here, but starter categories and settings may be another account's.
  return s.owner === 'other' || s.cloudHasData || s.cloudHasCategories ? 'cloud' : 'merge';
}
