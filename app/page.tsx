'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Chat } from '@/components/chat';

function ChatPage() {
  const params = useSearchParams();
  const continueId = params.get('c') ?? undefined;
  return <Chat key={continueId ?? 'new'} continueId={continueId} />;
}

export default function Home() {
  return (
    <Suspense>
      <ChatPage />
    </Suspense>
  );
}
