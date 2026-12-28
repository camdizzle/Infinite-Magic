import { useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import Footer from './components/Footer.jsx';
import SearchBox from './components/SearchBox.jsx';
import Card from './pages/Card.jsx';
import Home from './pages/Home.jsx';

function NotFound() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
      <h1 className="text-3xl font-bold">There is no page here</h1>
      <p className="mt-2"><Link to="/" className="link">Search for a card</Link></p>
    </main>
  );
}

export default function App() {
  const { pathname } = useLocation();
  // The braces matter: newer browsers return a promise, which React would take
  // for a clean-up function.
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="flex min-h-screen flex-col">
      <header className="on-mat bg-mat-deep py-3 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap px-4 items-center gap-x-8 gap-y-3">
          <Link to="/" className="font-display text-xl font-extrabold">Infinite Magic</Link>
          {pathname !== '/' && <div className="order-last w-full sm:order-none sm:w-auto sm:max-w-md sm:flex-1"><SearchBox /></div>}
        </div>
      </header>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/card/:oracleId" element={<Card key={pathname} />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Footer />
    </div>
  );
}
