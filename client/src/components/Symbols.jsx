const NAMES = {
  W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green', C: 'colorless', T: 'tap', Q: 'untap', X: 'X', S: 'snow',
};
const COLOR_CLASS = {
  W: 'bg-[#F6EFC7]', U: 'bg-[#B5D8EE]', B: 'bg-[#C9C1BE]', R: 'bg-[#F2B49A]', G: 'bg-[#A9D3B0]',
};

export function Pip({ symbol }) {
  return (
    <span
      role="img"
      aria-label={NAMES[symbol] ?? symbol}
      className={`mx-px inline-flex h-[1.3em] min-w-[1.3em] items-center justify-center rounded-full px-[0.2em] align-[-0.15em] text-[0.8em] font-bold leading-none text-ink ${COLOR_CLASS[symbol] ?? 'bg-[#D5DCDB]'}`}
    >
      {symbol}
    </span>
  );
}

// Shows mana written as {2}{U} as symbols; everything else stays plain text.
export default function Symbols({ text }) {
  return text.split(/(\{[^{}]+\})/).map((part, i) =>
    (/^\{[^{}]+\}$/.test(part) ? <Pip key={i} symbol={part.slice(1, -1)} /> : part));
}
