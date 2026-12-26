export default function TableMenuLoading() {
  return (
    <div className="mx-auto min-h-screen w-full max-w-md px-4 py-6">
      <div className="h-16 animate-pulse rounded-2xl bg-line" />
      <div className="mt-6 flex gap-2">
        <div className="h-9 w-20 animate-pulse rounded-full bg-line" />
        <div className="h-9 w-24 animate-pulse rounded-full bg-line" />
        <div className="h-9 w-16 animate-pulse rounded-full bg-line" />
      </div>
      <div className="mt-6 space-y-4">
        <div className="h-36 animate-pulse rounded-3xl bg-line" />
        <div className="h-36 animate-pulse rounded-3xl bg-line" />
        <div className="h-36 animate-pulse rounded-3xl bg-line" />
      </div>
    </div>
  );
}
