export default function OrdersLoading() {
  return (
    <div className="flex-1 flex flex-col px-4 py-6 max-w-lg mx-auto w-full animate-pulse">
      <div className="h-7 w-40 bg-slate-200 rounded-md mb-4" />
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-lg bg-slate-200" />
        ))}
      </div>
    </div>
  );
}
