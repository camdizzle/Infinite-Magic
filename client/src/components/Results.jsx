import { writeView } from '../viewState.js';
import ComboGroup from './ComboGroup.jsx';

// One result: an overview of groups, or a single group with paging.
export default function Results({ result, view, extraParams = {}, idPrefix = '', onMore, busy, empty, onClear }) {
  if (!result.unfilteredTotal) return <p className="py-6 text-lg">{empty}</p>;
  if (!result.groups.length) {
    return (
      <div className="space-y-3 py-6">
        <p className="text-lg">No combos match these filters</p>
        <button type="button" className="button" onClick={onClear}>Clear filters</button>
      </div>
    );
  }
  const seeAll = (group) =>
    `?${new URLSearchParams({ ...Object.fromEntries(writeView({ ...view, group })), ...extraParams })}`;
  return result.groups.map((group) => (
    <ComboGroup
      key={group.id}
      group={group}
      id={idPrefix + group.id}
      nested={Boolean(idPrefix)}
      seeAll={view.group ? undefined : seeAll(group.id)}
      onMore={view.group ? onMore : undefined}
      busy={busy}
    />
  ));
}
