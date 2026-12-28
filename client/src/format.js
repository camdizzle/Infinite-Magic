const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const money = (value) => usd.format(value);
export const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
