import { useEffect, useState } from 'react';

export function createUrlManager() {
  const urls = new Set<string>();
  const revoke = (url: string) => {
    if (urls.delete(url)) URL.revokeObjectURL(url);
  };
  return {
    create(blob: Blob) {
      const url = URL.createObjectURL(blob);
      urls.add(url);
      return url;
    },
    revoke,
    revokeAll: () => urls.forEach(revoke),
  };
}

/** Object URLs that are revoked automatically on unmount. */
export function useObjectUrls() {
  const [manager] = useState(createUrlManager);
  useEffect(() => manager.revokeAll, [manager]);
  return manager;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
