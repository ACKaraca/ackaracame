// Kept free of Firebase imports: the public German journey page reads it before any SDK loads.

/** Set on a device where the owner signed in from the German journey page and stays signed in. */
const KEY = 'almanca-oturum';

/** A remembered sign-in ends this long after the owner last proved who they are. */
export const MAX_SESSION_MS = 7 * 24 * 60 * 60 * 1000;

export const isRemembered = () => {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

export const setRemembered = (on: boolean) => {
  try {
    if (on) window.localStorage.setItem(KEY, '1');
    else window.localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked: the sign-in simply lasts for this tab.
  }
};
