import { Container } from "@/components/ui/container";

export default function AdminLoading() {
  return (
    <div
      className="min-h-screen bg-[#FAF7F2] py-8 sm:py-12"
      aria-label="Loading admin dashboard"
    >
      <Container>
        {/* Header Skeleton */}
        <div className="mb-8">
          <div className="h-4 w-32 animate-pulse rounded-md bg-[#EAE3D6]" />
          <div className="mt-2 h-9 w-64 animate-pulse rounded-md bg-[#EAE3D6]" />
          <div className="mt-2 h-4 w-96 animate-pulse rounded-md bg-[#EAE3D6]" />
        </div>

        {/* Search & Filter Toolbar Skeleton */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="h-10 w-full max-w-sm animate-pulse rounded-xl border border-[#EAE3D6] bg-white" />
          <div className="h-10 w-52 animate-pulse rounded-xl border border-[#EAE3D6] bg-white" />
        </div>

        {/* Content Cards / Table Rows Skeleton */}
        <div className="space-y-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-[#EAE3D6] bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <div className="h-5 w-48 rounded bg-[#FAF7F2]" />
                  <div className="h-4 w-28 rounded bg-[#FAF7F2]" />
                </div>
                <div className="h-9 w-24 rounded-lg bg-[#FAF7F2]" />
              </div>
            </div>
          ))}
        </div>
      </Container>
    </div>
  );
}
