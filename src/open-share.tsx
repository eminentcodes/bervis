'use client';

import { useEffect } from 'react';
import { shareUrl, type RecordBundle } from './protocol';
import { rememberShort } from './short-share';

export function OpenShare({ record, token }: { record: RecordBundle; token: string }) {
  useEffect(() => {
    rememberShort(record, `/i/${token}`);
    location.replace(shareUrl(record, new URL('/app', location.origin).href));
  }, [record, token]);
  return <main className='doc-wrap'><h1>Opening invoice…</h1></main>;
}
