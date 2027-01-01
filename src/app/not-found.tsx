export default function NotFound() {
  return (
    <div className="app-canvas flex min-h-screen items-center justify-center px-4">
      <div className="glass-panel max-w-md p-6 text-center">
        <h1 className="text-2xl font-bold text-[var(--th-text)]">Page not found</h1>
        <p className="mt-2 text-sm text-[var(--th-text-2)]">This page does not exist.</p>
      </div>
    </div>
  );
}
