import { useSyncExternalStore } from 'react';

const key = 'rc_usage_v1';
const event = 'rc:usage';
type Choice = 'allow' | 'decline';
let temporary: Choice | undefined;

export function usageChoice(): Choice | null {
  if (temporary) return temporary;
  try {
    const choice = localStorage.getItem(key);
    if (choice === 'allow' || choice === 'decline') return choice;
  } catch { /* Storage can be disabled. */ }
  return null;
}

export function setUsageChoice(choice: Choice) {
  try {
    localStorage.removeItem('resumecraft_events_v1');
    localStorage.setItem(key, choice);
    temporary = undefined;
  } catch { temporary = choice; }
  window.dispatchEvent(new Event(event));
}

function subscribe(update: () => void) {
  window.addEventListener(event, update);
  window.addEventListener('storage', update);
  return () => {
    window.removeEventListener(event, update);
    window.removeEventListener('storage', update);
  };
}

export const useUsageChoice = () => useSyncExternalStore(subscribe, usageChoice, () => null);
