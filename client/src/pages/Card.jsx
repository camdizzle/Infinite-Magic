import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getCard, getCombos } from '../api.js';
import CardImage from '../components/CardImage.jsx';
import Filters from '../components/Filters.jsx';
import Problem from '../components/Problem.jsx';
import Results from '../components/Results.jsx';
import { count, money } from '../format.js';
import { joinPages, useCombos } from '../useCombos.js';
import { useReveal } from '../useReveal.js';
import { readView, writeView } from '../viewState.js';

export default function Card({ owned }) {
  const { oracleId } = useParams();
  const [params, setParams] = useSearchParams();
  const ids = useMemo(() => owned.map((c) => c.oracleId), [owned]);
  const view = readView(params, ids);
  const [card, setCard] = useState(null);
  const load = useCallback((v, signal) => getCombos(oracleId, v, signal), [oracleId]);
  const { pages, error, busy, more, retry } = useCombos(load, view);
  const result = joinPages(pages);
  const results = useRef(null);
  useReveal(results, view.group);

  useEffect(() => {
    const controller = new AbortController();
    getCard(oracleId, controller.signal).then(setCard, () => {});
    return () => controller.abort();
  }, [oracleId, pages.length]);
  useEffect(() => {
    document.title = card ? `${card.name} infinite combos` : 'Infinite Magic';
  }, [card]);

  const change = (part) => setParams(writeView({ ...view, ...part }), { replace: true });
  const clear = () => change({ colors: '', cards: '', format: '' });

  if (error?.status === 404) {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <h1 className="text-3xl font-bold">This card is not in our data</h1>
        <p className="mt-2">It may be online-only or very new. Search for another card above.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-8 px-4 py-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div>
        {card && (
          <div className="mb-8 flex gap-5 lg:block">
            <CardImage card={card} lazy={false} className="w-32 shrink-0 self-start lg:mb-5 lg:w-full" />
            <div>
              <h1 className="text-2xl font-extrabold leading-tight">{card.name}</h1>
              {result && <p className="mt-1">{count(result.unfilteredTotal, 'recorded infinite combo')}</p>}
              <a href={card.buyUrl} target="_blank" rel="noopener noreferrer" className="button mt-3 inline-block">
                Buy on TCGplayer
              </a>
              {card.price !== null && <p className="mt-1.5">from {money(card.price)}</p>}
            </div>
          </div>
        )}
        {result?.unfilteredTotal > 0 && <Filters view={view} onChange={change} canFinish={owned.length > 0} />}
      </div>
      <div ref={results} tabIndex={-1} aria-busy={busy} className={`outline-none ${busy && result ? 'opacity-60' : ''}`}>
        {view.group && (
          <Link to={`?${writeView({ ...view, group: '' })}`} className="link mb-4 inline-block">Back to all groups</Link>
        )}
        {!result && busy && <p className="py-6 text-lg">Loading combos</p>}
        {result && (
          <>
            {!view.group && result.groups.length > 1 && (
              <div className="mb-8">
                <nav aria-label="Groups">
                  <ul className="flex flex-wrap gap-2">
                    {result.groups.map((g) => (
                      <li key={g.id}>
                        <a href={`#${g.id}`} className="block rounded bg-mat-light px-3 py-1.5 hover:bg-line">
                          {g.label} <span className="text-muted">{g.count.toLocaleString('en-US')}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
                <p className="mt-3 text-muted">
                  {result.total !== result.unfilteredTotal && `${count(result.total, 'combo')} match these filters. `}
                  A combo can appear in more than one group.
                </p>
              </div>
            )}
            <Results
              result={result} view={view} onMore={more} busy={busy} onClear={clear}
              empty="No recorded infinite combos for this card"
            />
          </>
        )}
        {error && <Problem error={error} onRetry={result ? () => more(result.groups[0].combos.length) : retry} />}
      </div>
    </main>
  );
}
