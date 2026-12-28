import { useEffect, useState } from 'react';
import { getStatus } from '../api.js';

export default function Footer() {
  const [updatedAt, setUpdatedAt] = useState(null);
  useEffect(() => {
    getStatus().then((s) => setUpdatedAt(s.updatedAt), () => {});
  }, []);
  return (
    <footer className="border-t border-line py-8 text-sm text-muted">
      <div className="mx-auto max-w-6xl space-y-1 px-4">
        <p>
          Combo data: <a className="link" href="https://commanderspellbook.com">Commander Spellbook</a>.{' '}
          Card data and prices: <a className="link" href="https://scryfall.com">Scryfall</a>.
          {updatedAt && ` Updated ${new Date(updatedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}.`}
        </p>
        <p>Prices are the cheapest listed paper printing and leave out shipping.</p>
        <p>Unofficial fan content, not endorsed by Wizards of the Coast. Version {__APP_VERSION__}</p>
      </div>
    </footer>
  );
}
