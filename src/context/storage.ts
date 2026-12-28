export const load = (key: string) => {
  try { return localStorage.getItem(key); } catch { return null; }
};
export const save = (key: string, value: string) => {
  try { localStorage.setItem(key, value); } catch { /* storage blocked */ }
};
