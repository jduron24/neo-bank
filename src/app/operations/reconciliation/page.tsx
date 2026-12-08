import { currentUser } from '@/lib/auth';
import { getReconciliationView } from '@/lib/reconciliation';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import ReconciliationReview from './review';

export const instant = false;

export default function ReconciliationPage() {
  return <Suspense fallback={<main className="shell"><p>Loading reconciliation…</p></main>}><Content /></Suspense>;
}

async function Content() {
  const user = await currentUser();
  if (!user || user.role !== 'OPERATIONS') redirect('/');
  const view = await getReconciliationView();
  return <ReconciliationReview runs={view.runs} discrepancies={view.discrepancies} entries={view.entries} />;
}
