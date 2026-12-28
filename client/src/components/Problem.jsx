export default function Problem({ error, onRetry }) {
  const loading = error.status === 503;
  return (
    <div role="alert" className="space-y-3 py-6">
      <p className="text-lg">
        {loading ? 'Loading combo data, try again in a minute' : 'Combos could not be loaded. Check your connection.'}
      </p>
      <button type="button" className="button" onClick={onRetry}>Try again</button>
    </div>
  );
}
