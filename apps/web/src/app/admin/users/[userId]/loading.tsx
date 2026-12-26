import { Skeleton } from '@/components/ui/states';

// K.8: shown while the page loads. The page itself authorizes before reading anything.
export default function Loading() {
  return (
    <div className="flex flex-col gap-3 p-4" role="status" aria-busy="true">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
    </div>
  );
}
