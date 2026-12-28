import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getCard } from '../api.js';
import CardImage from '../components/CardImage.jsx';
import SearchBox from '../components/SearchBox.jsx';

// Heliod, Sun-Crowned; Kiki-Jiki, Mirror Breaker; Ashnod's Altar
const EXAMPLES = [
  '63e596a2-9126-4af6-8782-c38687d664ad',
  'a34b7416-cfe3-4a1e-a8c1-a3056b747519',
  '4d18bcba-a346-445e-a182-6cc30b7e066d',
];
const FAN = ['-rotate-6 translate-y-3', 'z-10', 'rotate-6 translate-y-3'];

export default function Home() {
  const [cards, setCards] = useState([]);
  useEffect(() => {
    document.title = 'Infinite Magic';
    Promise.all(EXAMPLES.map((id) => getCard(id))).then(setCards, () => {});
  }, []);
  return (
    <main className="on-mat flex-1 bg-mat text-white">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 lg:min-h-[34rem] lg:grid-cols-[1.1fr_1fr]">
        <div>
          <h1 className="max-w-[14ch] text-5xl font-extrabold leading-[1.02] sm:text-6xl">
            Which infinite combos use your card?
          </h1>
          <p className="mb-6 mt-5 max-w-md text-lg text-mat-light">
            Pick a Magic card. See what it combos with, what you get, and what the other cards cost.
          </p>
          <div className="max-w-md"><SearchBox /></div>
        </div>
        <div className="min-h-[15rem]">
          {cards.length > 0 && (
            <ul aria-label="Cards to try" className="flex justify-center">
              {cards.map((card, i) => (
                <li key={card.oracleId} className={`-mx-4 w-36 transition-transform hover:z-20 hover:-translate-y-2 sm:w-48 ${FAN[i]}`}>
                  <Link to={`/card/${card.oracleId}`} className="block">
                    <CardImage card={card} lazy={false} className="w-full shadow-xl shadow-mat-deep" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  );
}
