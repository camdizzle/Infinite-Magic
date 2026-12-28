import { Link } from 'react-router-dom';
import { count } from '../format.js';
import ComboCard from './ComboCard.jsx';

// `seeAll` is where the full group lives; left out when already there.
export default function ComboGroup({ group, seeAll, onMore, busy }) {
  const left = group.count - group.combos.length;
  return (
    <section id={group.id} aria-labelledby={`${group.id}-title`} className="mb-12 scroll-mt-4">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-4">
        <h2 id={`${group.id}-title`} className="text-3xl font-bold">{group.label}</h2>
        <p className="text-muted">{count(group.count, 'combo')}</p>
        {seeAll && left > 0 && (
          <Link to={seeAll} className="link ml-auto">
            See all {group.count.toLocaleString('en-US')}<span className="sr-only"> in {group.label}</span>
          </Link>
        )}
      </div>
      {group.combos.map((combo) => <ComboCard key={combo.id} combo={combo} groupId={group.id} />)}
      {onMore && left > 0 && (
        <button type="button" className="button-quiet" disabled={busy} onClick={() => onMore(group.combos.length)}>
          Show {Math.min(20, left)} more
        </button>
      )}
    </section>
  );
}
