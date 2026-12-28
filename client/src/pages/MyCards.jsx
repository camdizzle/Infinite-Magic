import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getOwnedCombos, matchCards } from '../api.js';
import Filters from '../components/Filters.jsx';
import Problem from '../components/Problem.jsx';
import Results from '../components/Results.jsx';
import { count } from '../format.js';
import { joinPages, useCombos } from '../useCombos.js';
import { useReveal } from '../useReveal.js';
import { readView, writeView } from '../viewState.js';

const SECTIONS = [
  { id: 'complete', title: 'You have every named card', empty: 'No complete combos yet' },
  { id: 'missingOne', title: 'Missing one card', empty: 'No combos are one card away' },
];

function CardList({ owned, onSave }) {
  const [text, setText] = useState(() => owned.map((c) => c.name).join('\n'));
  const [unmatched, setUnmatched] = useState([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setUnmatched([]);
    try {
      const result = await matchCards(text);
      setUnmatched(result.unmatched);
      if (!result.matched.length) {
        setMessage(result.unmatched.length ? 'None of these names were found' : 'Add at least one card name');
      } else if (!onSave(result.matched)) {
        setMessage('This browser would not keep your list, so it will be gone when you close the page');
      }
    } catch (error) {
      setMessage({
        400: 'Lists can hold up to 5,000 different cards',
        413: 'Lists can hold up to 5,000 different cards',
        503: 'Loading combo data, try again in a minute',
      }[error.status] ?? 'Your list could not be checked. Try again.');
    }
    setBusy(false);
  }
  function clear() {
    setText('');
    setUnmatched([]);
    setMessage('');
    onSave([]);
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <label className="block">
        <span className="mb-1.5 block font-bold">Your cards, one per line</span>
        <textarea
          rows="8" value={text} onChange={(event) => setText(event.target.value)}
          placeholder={'1 Sol Ring\n1 Spike Feeder'} spellCheck="false"
          className="w-full rounded border border-ink/40 bg-white px-3 py-2"
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="button" disabled={busy}>Save my cards</button>
        {owned.length > 0 && <button type="button" className="button-quiet" disabled={busy} onClick={clear}>Clear list</button>}
      </div>
      <div role="status" className="space-y-1">
        {owned.length > 0 && <p>{count(owned.length, 'card')} saved</p>}
        {message && <p className="font-bold">{message}</p>}
      </div>
      {unmatched.length > 0 && (
        <div>
          <p>{count(unmatched.length, 'name')} not found:</p>
          <ul aria-label="Names not found" className="max-h-40 overflow-auto break-words text-muted">
            {unmatched.map((name) => <li key={name}>{name}</li>)}
          </ul>
        </div>
      )}
      <p className="text-sm text-muted">
        Your list stays in this browser. It is sent to look up combos and is not stored.
      </p>
    </form>
  );
}

function OwnedCombos({ owned }) {
  const [params, setParams] = useSearchParams();
  const ids = useMemo(() => owned.map((c) => c.oracleId), [owned]);
  const view = readView(params, ids);
  const show = SECTIONS.find((s) => s.id === params.get('show'));
  const { pages, error, busy, more, retry } = useCombos(getOwnedCombos, view);
  const results = useRef(null);
  useReveal(results, `${view.group} ${show?.id}`);
  const sections = show && view.group ? [show] : SECTIONS;

  const change = (part) => {
    const next = writeView({ ...view, ...part });
    if (show) next.set('show', show.id);
    setParams(next, { replace: true });
  };

  return (
    <div className="grid gap-8">
      <Filters view={view} onChange={change} sortable={false} wide />
      <div ref={results} tabIndex={-1} aria-busy={busy} className={`outline-none ${busy && pages.length ? 'opacity-60' : ''}`}>
        {view.group && <Link to={`?${writeView({ ...view, group: '' })}`} className="link mb-4 inline-block">Back to all groups</Link>}
        {!pages.length && busy && <p className="py-6 text-lg">Loading combos</p>}
        {pages.length > 0 && sections.map((section) => {
          const result = joinPages(pages.map((page) => page[section.id]));
          return (
            <section key={section.id} aria-labelledby={`${section.id}-title`} className="mb-14">
              <div className="mb-8 rounded bg-mat px-5 py-4 text-white">
                <h2 id={`${section.id}-title`} className="text-2xl font-extrabold">{section.title}</h2>
                <p>{count(result.total, 'combo')}. A combo can appear in more than one group.</p>
              </div>
              <Results
                result={result} view={view} extraParams={{ show: section.id }} idPrefix={`${section.id}-`}
                onMore={more} busy={busy} empty={section.empty}
                onClear={() => change({ colors: '', cards: '', format: '' })}
              />
            </section>
          );
        })}
        {error && <Problem error={error} onRetry={retry} />}
      </div>
    </div>
  );
}

export default function MyCards({ owned, onSave }) {
  useEffect(() => { document.title = 'My cards, Infinite Magic'; }, []);
  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-8 px-4 py-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div>
        <h1 className="mb-4 text-3xl font-extrabold">My cards</h1>
        <CardList owned={owned} onSave={onSave} />
      </div>
      {owned.length > 0
        ? <OwnedCombos owned={owned} />
        : <p className="max-w-prose text-lg lg:pt-14">Paste the cards you own to see the infinite combos you can already build, and the ones you are a single card away from.</p>}
    </main>
  );
}
