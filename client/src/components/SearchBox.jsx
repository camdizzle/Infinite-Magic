import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { suggest } from '../api.js';

export default function SearchBox({ autoFocus = false }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState(null);
  const [message, setMessage] = useState('');
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const id = useId();

  useEffect(() => {
    setActive(-1);
    setMessage('');
    if (text.trim().length < 2) {
      setFound(null);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      suggest(text, controller.signal).then(
        (cards) => {
          setFound(cards);
          if (!cards.length) setMessage('No cards found');
        },
        (error) => {
          if (controller.signal.aborted) return;
          setFound(null);
          setMessage(error.status === 503
            ? 'Loading combo data, try again in a minute' : 'Search is not working right now');
        },
      );
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);

  const cards = found ?? [];
  const showList = open && cards.length > 0;

  function choose(card) {
    setText('');
    setOpen(false);
    navigate(`/card/${card.oracleId}`);
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') setOpen(false);
    if (!cards.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((n) => (n < 0 && step < 0 ? cards.length - 1 : (n + step + cards.length) % cards.length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(cards[Math.max(active, 0)]);
    }
  }

  return (
    <div className="relative w-full text-ink">
      <input
        type="text"
        role="combobox"
        aria-label="Search for a card"
        aria-expanded={showList}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${id}-${active}` : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder="Search for a card"
        value={text}
        onChange={(event) => { setText(event.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="w-full rounded border-2 border-white bg-white px-4 py-2.5 text-lg placeholder:text-muted"
      />
      <ul
        id={id}
        role="listbox"
        aria-label="Cards"
        hidden={!showList}
        className="absolute z-20 mt-1 w-full overflow-hidden rounded border border-line bg-white shadow-lg"
      >
        {cards.map((card, i) => (
          <li
            key={card.oracleId}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            // Keeps focus in the box, so blur does not close the list first.
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => setActive(i)}
            onClick={() => choose(card)}
            className={`cursor-pointer px-4 py-2 ${i === active ? 'bg-mat-light' : ''}`}
          >
            {card.name}
          </li>
        ))}
      </ul>
      <p
        role="status"
        className={message && open ? 'absolute z-20 mt-1 w-full rounded border border-line bg-white px-4 py-2 shadow-lg' : 'sr-only'}
      >
        {message}
      </p>
    </div>
  );
}
