import { useEffect, useRef } from 'react';
import { useNavigationType } from 'react-router-dom';

// After following a link that changes `key`, moves to the start of the results.
// Back and Forward are left to the browser, which restores the old position.
export function useReveal(ref, key) {
  const last = useRef(key);
  const type = useNavigationType();
  useEffect(() => {
    if (last.current === key) return;
    last.current = key;
    if (type === 'POP') return;
    ref.current.focus({ preventScroll: true });
    ref.current.scrollIntoView();
  }, [ref, key, type]);
}
