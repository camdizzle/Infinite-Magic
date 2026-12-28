import { useState } from 'react';

// Falls back to the card's name when there is no picture or it fails to load.
export default function CardImage({ card, className = '', lazy = true }) {
  const [failed, setFailed] = useState(null);
  if (!card.image || failed === card.image) {
    return (
      <span className={`card-shape flex items-center justify-center bg-mat-deep p-2 text-center text-sm text-white ${className}`}>
        {card.name}
      </span>
    );
  }
  return (
    <img
      src={card.image}
      alt={card.name}
      width="488"
      height="680"
      loading={lazy ? 'lazy' : 'eager'}
      onError={() => setFailed(card.image)}
      className={`card-shape bg-mat-light object-cover ${className}`}
    />
  );
}
