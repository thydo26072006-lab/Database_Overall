const paths = {
  brand: 'M4 5h12v8a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M16 6h2a3 3 0 0 1 0 6h-2 M3 21h15',
  home: 'M3 10l9-7 9 7v10H3z M9 20v-6h6v6',
  menu: 'M4 4h16v16H4z M8 9h8 M8 14h8',
  report: 'M4 4v16h16 M8 15v-3 M13 15V7 M18 15V9',
  search: 'M16 16l4 4 M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
  plus: 'M12 5v14 M5 12h14',
  reload: 'M20 11a8 8 0 1 0-2 6 M20 5v6h-6',
  download: 'M12 3v12m-4-4 4 4 4-4 M4 15v5h16v-5',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  edit: 'm4 16 12-12 4 4L8 20H4z M13 7l4 4',
  delete: 'M4 6h16 M9 6V4h6v2 M6 6l1 14h10l1-14 M10 10v6 M14 10v6',
  power: 'M12 3v9 M7 6a8 8 0 1 0 10 0',
  filter: 'M3 5h18l-7 8v5l-4 2v-7z',
  database: 'M4 6c0-2 3.6-3 8-3s8 1 8 3v12c0 2-3.6 3-8 3s-8-1-8-3z M4 6c0 2 3.6 3 8 3s8-1 8-3 M4 12c0 2 3.6 3 8 3s8-1 8-3',
  close: 'm6 6 12 12 M18 6 6 18',
  layers: 'm3 8 9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  box: 'M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10 M7.5 5l9 4',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M4 21v-1a8 8 0 0 1 16 0v1',
  users: 'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M3 21v-1a7 7 0 0 1 14 0v1 M16 4a4 4 0 0 1 0 8 M19 15a5 5 0 0 1 3 5v1',
  receipt: 'M5 3l2 2 2-2 3 2 3-2 2 2 2-2v18l-2-2-2 2-3-2-3 2-2-2-2 2z M8 9h8 M8 13h8',
  star: 'm12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9z',
  dot: 'M12 12h.01',
};

export function Icon({ name }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'dot' ? 8 : 1.7}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
