import { FORMATS } from '../../../server/view.js';
import { Pip } from './Symbols.jsx';

const COLOR_NAMES = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };
const COUNTS = [['', 'Any'], ['2', '2'], ['3', '3'], ['4', '4+']];
const SORTS = [['popular', 'Most popular'], ['cheapest', 'Cheapest']];
const capitalize = (word) => word[0].toUpperCase() + word.slice(1);

const legend = 'mb-1.5 text-sm font-bold';
const select = 'w-full rounded border border-ink/40 bg-white px-3 py-2';

export default function Filters({ view, onChange, canFinish = false, sortable = true, wide = false }) {
  const sorts = canFinish ? [...SORTS, ['finish', 'Cheapest to finish']] : SORTS;
  const toggleColor = (color) => onChange({
    colors: Object.keys(COLOR_NAMES)
      .filter((c) => view.colors.includes(c) !== (c === color)).join(''),
  });
  return (
    <form aria-label="Filters" className={`grid grid-cols-2 gap-x-6 gap-y-4 ${wide ? 'lg:grid-cols-[auto_12rem_10rem]' : 'lg:grid-cols-1'}`} onSubmit={(e) => e.preventDefault()}>
      <fieldset className="col-span-2 lg:col-span-1">
        <legend className={legend}>Fits in these colors</legend>
        <div className="flex gap-2">
          {Object.entries(COLOR_NAMES).map(([color, name]) => (
            <button
              key={color}
              type="button"
              aria-label={name}
              aria-pressed={view.colors.includes(color)}
              onClick={() => toggleColor(color)}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-ink/40 bg-white text-xl hover:border-ink aria-pressed:border-mat aria-pressed:bg-mat aria-pressed:ring-2 aria-pressed:ring-mat"
            >
              <Pip symbol={color} />
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="col-span-2 lg:col-span-1">
        <legend className={legend}>Cards in the combo</legend>
        <div className="flex max-w-xs overflow-hidden rounded border border-ink/40 bg-white">
          {COUNTS.map(([value, label]) => (
            <label key={value} className="relative flex-1 cursor-pointer border-l border-ink/20 py-2 text-center first:border-l-0 hover:bg-mat-light has-[:checked]:bg-mat has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-plum">
              <input type="radio" name="cards" className="absolute inset-0 cursor-pointer opacity-0" checked={view.cards === value} onChange={() => onChange({ cards: value })} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className={`${legend} block`}>Format</span>
        <select className={select} value={view.format} onChange={(e) => onChange({ format: e.target.value })}>
          <option value="">Any</option>
          {Object.keys(FORMATS).map((f) => <option key={f} value={f}>{capitalize(f)}</option>)}
        </select>
      </label>
      {sortable && <label className="block">
        <span className={`${legend} block`}>Sort by</span>
        <select className={select} value={view.sort} onChange={(e) => onChange({ sort: e.target.value })}>
          {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>}
    </form>
  );
}
