import { Card, Skeleton, SkeletonRows } from '@/components/ui';

/**
 * Shown instantly when opening a tab whose page code isn't loaded yet (first visit / dev compile),
 * so a click never looks frozen. Revisited tabs come from the route cache and skip this entirely.
 */
export default function AppLoading() {
  return (
    <div className="tf-fade-in" aria-busy="true" aria-label="Loading page">
      <div className="px-4 sm:px-6 lg:px-8 pt-6 pb-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-64 mt-2" />
      </div>
      <div className="px-4 sm:px-6 lg:px-8 py-4 space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-24 rounded-2xl" />)}
        </div>
        <Card padding="none">
          <div className="px-5 py-4 border-b border-line-soft"><Skeleton className="h-5 w-40" /></div>
          <SkeletonRows rows={6} className="p-5" />
        </Card>
      </div>
    </div>
  );
}
