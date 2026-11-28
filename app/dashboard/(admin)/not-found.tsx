import Link from 'next/link';
import { Button } from '@/components/ui/button';

// Shown inside the dashboard when a page does not exist or the signed-in role cannot open it.
export default function DashboardNotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-start justify-center gap-3 p-6 md:p-10">
      <h1 className="text-xl font-semibold">This page isn&apos;t available</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        It may not exist, or your role may not include it. Ask the store owner if you need access.
      </p>
      <Button asChild className="mt-2">
        <Link href="/dashboard">Back to dashboard</Link>
      </Button>
    </div>
  );
}
