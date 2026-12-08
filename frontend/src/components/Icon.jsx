const paths = {
  pix: 'M12 2 2 12l10 10 10-10L12 2ZM7 7l5 5 5-5M7 17l5-5 5 5',
  qr: 'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM13 13h3v3h-3zM19 13h2v4h-2M13 19h4v2h-4M20 20h1v1h-1',
  barcode: 'M3 4v16M6 4v16M10 4v16M12 4v16M16 4v16M19 4v16M21 4v16',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
  grid: 'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h6v6h-6z',
  payment: 'M3 4h18v16H3zM3 9h18M7 15h4',
  school: 'M3 3h7a2 2 0 0 1 2 2v16a3 3 0 0 0-3-2H3V3Zm18 0h-7a2 2 0 0 0-2 2v16a3 3 0 0 1 3-2h6V3ZM6 7h3m-3 4h3m6-4h3m-3 4h3',
  account: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2',
  orders: 'm3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4M12 11v10M7.5 5l9 4',
  cart: 'M2 3h3l3 12h11l3-9H6M10 20h.01M18 20h.01M8 15l-1 3h13',
  arrow: 'M5 12h14m-5-5 5 5-5 5',
  search: 'm20 20-5-5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
  bag: 'M5 7h14v14H5zM9 7V4h6v3M9 11v6m6-6v6',
  suitcase: 'M8 5V2h8v3M7 5h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm2 4v8m6-8v8M8 21v1m8-1v1',
  backpack: 'M9 5V3h6v2M8 5h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a4 4 0 0 1 4-4Zm0 8h8v5H8zM8 9h8M4 11H2v7h2m16-7h2v7h-2',
  pillow: 'M12 3C6 3 3 7 3 12c0 4 2 8 5 8 2 0 3-1 3-3v-2c0-1-1-2-2-2s-2-1-2-3a5 5 0 0 1 10 0c0 2-1 3-2 3s-2 1-2 2v2c0 2 1 3 3 3 3 0 5-4 5-8 0-5-3-9-9-9Z',
  wallet: 'M20 8V5H6a3 3 0 0 0 0 6h15v9H6a3 3 0 0 1-3-3V8m18 5h-5a2 2 0 0 0 0 4h5m-4-2h.01M6 8h11',
  luggageTag: 'M14 4h6v6L9 21l-7-7L14 4Zm3 3h.01M6 14l4 4M17 4V2h5v5h-2',
  truck: 'M3 5h11v12H3zM14 10h4l3 4v3h-7M8 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  compass: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0m-6-3-2 4-4 2 2-4z',
  shield: 'M12 3 3 7v5c0 5 9 9 9 9s9-4 9-9V7zM8 12l3 3 5-6',
};
export function Icon({ name = 'bag', ...props }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor"
    strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d={paths[name] || paths.bag} />
  </svg>;
}
