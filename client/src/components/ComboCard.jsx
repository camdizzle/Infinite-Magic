import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { groupOf, isInfinite } from '../../../server/groups.js';
import { money } from '../format.js';
import CardImage from './CardImage.jsx';
import Symbols from './Symbols.jsx';

const ZONES = {
  B: 'on the battlefield', H: 'in your hand', G: 'in your graveyard',
  L: 'in your library', E: 'in exile', C: 'in the command zone',
};
const copies = (item) => (item.qty > 1 ? `${item.qty} × ${item.name}` : item.name);
const external = { target: '_blank', rel: 'noopener noreferrer' };
const slot = 'w-24 sm:w-28';

function startingPlace(card) {
  const places = card.zones.map((z) => ZONES[z]).filter(Boolean).join(' or ');
  return [
    `${copies(card)} ${places}`, card.state.trim(), card.commander && 'must be your commander',
  ].filter(Boolean).join(', ');
}

function Piece({ piece }) {
  const text = `Any ${copies(piece)}`;
  const box = `card-shape flex ${slot} items-center justify-center border-2 border-dashed border-ink/40 p-2 text-center text-sm`;
  return piece.url
    ? <a href={piece.url} {...external} className={`${box} link`}>{text}</a>
    : <span className={box}>{text}</span>;
}

function ownedText(combo) {
  const names = new Set(combo.cards.map((c) => c.oracleId)).size;
  if (combo.ownedCount === names) return 'You own every named card';
  const cost = combo.missingPrice === null ? 'cost to finish unknown' : `${money(combo.missingPrice)} to finish`;
  return `You own ${combo.ownedCount} of ${names}, ${cost}`;
}

export default function ComboCard({ combo, groupId }) {
  // What this group is about leads; everything else the combo does follows.
  const main = combo.results.filter((r) => isInfinite(r) && groupOf(r) === groupId);
  const rest = combo.results.filter((r) => !main.includes(r));
  const steps = combo.steps.split('\n').map((s) => s.trim()).filter(Boolean);
  const parts = [
    ...combo.cards.map((card) => ({
      key: card.oracleId,
      node: (
        <Link to={`/card/${card.oracleId}`} className="relative block">
          <CardImage card={card} className={slot} />
          {card.qty > 1 && (
            <span className="absolute -right-2 -top-2 rounded-full bg-ink px-2 py-0.5 text-sm font-bold text-white">×{card.qty}</span>
          )}
        </Link>
      ),
    })),
    ...combo.pieces.map((piece, i) => ({ key: `piece-${i}`, node: <Piece piece={piece} /> })),
  ];
  const label = combo.cards.map(copies).join(' + ');

  return (
    <article aria-label={label} className="grid gap-x-8 gap-y-4 border-t border-line py-6 xl:grid-cols-[auto_1fr]">
      <div className="flex flex-wrap items-center gap-2 self-start xl:w-[25rem]">
        {parts.map(({ key, node }, i) => (
          <Fragment key={key}>
            {i > 0 && <span aria-hidden="true" className="font-display text-2xl text-muted">+</span>}
            {node}
          </Fragment>
        ))}
      </div>
      <div className="min-w-0 space-y-3">
        <div>
          <ul aria-label="Results" className="font-display text-xl font-semibold leading-snug">
            {main.map((result) => <li key={result}><Symbols text={result} /></li>)}
          </ul>
          {rest.length > 0 && <p className="mt-1 max-w-prose text-muted">Also: <Symbols text={rest.join(', ')} /></p>}
        </div>
        <p>
          {combo.price === null
            ? 'Price incomplete: at least one card has no listed price'
            : `Total from ${money(combo.price)}`}
          {combo.pieces.length > 0 && ', not counting open-ended cards'}
        </p>
        {combo.ownedCount > 0 && <p className="font-bold text-owned">{ownedText(combo)}</p>}
        {combo.ownedCount > 0 && combo.pieces.length > 0 && (
          <p>Also needs: {combo.pieces.map(copies).join(', ')}</p>
        )}
        <details>
          <summary className="link w-fit cursor-pointer">Setup and steps</summary>
          <div className="mt-3 max-w-prose space-y-3">
            <ul aria-label="Setup" className="list-disc space-y-1 pl-5">
              {combo.cards.map((card) => <li key={card.oracleId}>{startingPlace(card)}</li>)}
              {combo.prerequisites.map((text, i) => <li key={i}><Symbols text={text} /></li>)}
              {combo.mana && <li>Mana needed: <Symbols text={combo.mana} /></li>}
            </ul>
            <ol aria-label="Steps" className="list-decimal space-y-1 pl-5">
              {steps.map((step, i) => <li key={i}><Symbols text={step} /></li>)}
            </ol>
          </div>
        </details>
        <ul aria-label="Buy on TCGplayer" className="flex flex-wrap gap-x-5 gap-y-1">
          <li aria-hidden="true">Buy on TCGplayer:</li>
          {combo.cards.map((card) => (
            <li key={card.oracleId}>
              <a href={card.buyUrl} {...external} className="link">
                {copies(card)}<span className="sr-only"> on TCGplayer</span>
              </a>
              {card.price !== null && ` ${money(card.price)}${card.qty > 1 ? ' each' : ''}`}
              {card.owned && <span className="font-bold text-owned"> owned</span>}
            </li>
          ))}
        </ul>
        <a href={combo.sourceUrl} {...external} className="link text-sm">View on Commander Spellbook</a>
      </div>
    </article>
  );
}
