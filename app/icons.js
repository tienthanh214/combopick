// Reusable symbols. A new menu only needs product names and prices.
const glyphs={
  share:'M12 15V2m-5 5 5-5 5 5M6 10H4v11h16V10h-2',
  down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12M6 18L18 6',
  book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  help:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2q-2 1-2 2.8M12 17h.01',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  all:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  chicken:'M8 13Q8 5 14 3a6 6 0 0 1 7 7q-1 6-10 6zM8 13l-3 3a2 2 0 1 0 0 4 2 2 0 1 0 4-1l3-3',
  burger:'M3 10a9 7 0 0 1 18 0zM3 14q2-2 5 0t5 0 5 0h3M3 17h18q0 4-4 4H7q-4 0-4-4',
  bowl:'M2 11h20q-1 9-10 9T2 11M9 21h6M6 10Q5 5 10 5q5-5 7 1 4 0 3 5',
  fries:'M4 11q8 5 16 0l-2 10H6zM6 12L4 5h4l1 6M9 12V3h5v9M14 12l2-7h4l-2 7',
  drink:'M5 8h14l-2 13H7zM4 8h16M12 8l2-5h4M7 13h10',
  bag:'M4 7h16l1 14H3zM8 10V7a4 4 0 0 1 8 0v3',
  expand:'M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5',
  collapse:'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5',
  undo:'M9 4L3 10l6 6M4 10h10a7 7 0 0 1 7 7v2',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',
  ticket:'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM9 15l6-6M9 9h.1M15 15h.1',
  sliders:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  copy:'M9 9h12v12H9zM15 5V3H3v12h2',check:'M4 12l5 5L20 6',
  receipt:'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 10h6M9 14h4'
};
function icon(key){
  return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+glyphs[key]+'"/></svg>';
}
const foodPaths={
  chicken:`<path fill="#fff8e4" d="M22 31l-9 8c-8-3-10 7-4 8 2 7 12 3 8-3l9-9z"/>
    <path fill="#faaa33" d="M15 31q-2-5 3-9C22 9 32 4 40 8q8 2 8 11 5 9-7 15l-12 4q-6 5-11-1z"/>
    <path fill="#ef7928" stroke="none" d="M47 20q4 8-8 13L28 37q-6 4-10-3 10 3 18-5 9-2 11-9"/>
    <path stroke="#ffe197" stroke-width="4" d="M24 21q3-8 11-9"/><path d="M36 18l1 1m-8 8 2 1m10-4 1-1"/> `,
  fries:`<g fill="#ffd25f"><path d="M14 31L7 13l7-3 8 19zM18 28L15 6l7-1 4 23M34 27l6-18 7 3-6 19M25 28l1-20h7l-1 20"/><path fill="#ffb02c" d="M19 27l3-14 7 2-2 14m3-1 3-24 7 1-4 22"/></g>
    <path fill="#ff6042" d="M8 21q20 12 40 0l-5 28H13z"/><path fill="#dd3823" stroke="none" d="M42 25l4-2-4 25h-4z"/><path stroke="#fff5c8" stroke-width="3.3" d="M21 35q7 10 14 0"/> `,
  drink:`<path fill="#ff664c" d="M26 19L32 4l12 1-1 4-8-1-4 12z"/><path fill="#67b5ef" d="M11 19h34l-4 31H15z"/>
    <path fill="#3683d6" stroke="none" d="M38 20h6l-4 29H16l-1-6q22 4 23-23"/>
    <path d="M10 17l3-5h30l3 5" fill="#fff"/><rect x="8" y="16" width="40" height="6" rx="2" fill="#fff9e9"/>
    <path fill="#fff" stroke="#fff" d="M30 28l-7 9h5l-2 6 8-10h-6z"/>`,
  burger:`<path fill="#ffb237" d="M6 37h44q0 12-10 12H16Q6 49 6 37"/><rect x="5" y="29" width="46" height="11" rx="5" fill="#a85831"/>
    <path fill="#ffd54c" d="M7 25l40 2-14 10-9-6H7z"/><path fill="#9ac84e" d="M8 20q-10 11 4 10 4-4 9 0t10-1q4-3 11 1t9-3l-5-8z"/>
    <path fill="#ffbb4c" d="M6 22C6 2 48 1 50 22q0 2-3 2H9q-3 0-3-2z"/><path stroke="#fff5ca" stroke-width="2.6" d="M18 17l2-2m7 0 1 1m7 0 2 1"/> `,
  bowl:`<path fill="#fff9e9" d="M8 27Q3 16 14 15q2-7 10-5 9-6 14 4 9 0 10 13"/><path fill="#ffb42f" d="M17 25q-1-9 7-8 9-6 14 0 7 1 7 9"/>
    <path fill="#fff4db" d="M19 43h18v7H19z"/><path fill="#fc7751" d="M4 25h48q-3 21-24 21T4 25"/><path stroke="#ffeec9" stroke-width="3" d="M12 31q3 7 10 8"/>`,
  pasta:`<path d="M25 26L46 5M34 27L52 10"/><path fill="#ffca52" d="M7 33c2-17 15-21 25-15q12-3 17 15z"/><path d="M14 32q3-14 18-14M21 32q5-12 19-12M31 32q4-7 12-8"/><path fill="#ff6941" d="M5 31h46q-4 16-23 16T5 31z"/><path stroke="#fff1cd" d="M14 37h28"/>`,
  side:`<path fill="#ffbe43" d="M6 28q-1-10 10-12 2-8 14-5 7-1 10 7 11 0 10 11"/><path d="M16 17l4 2m9 4 2-2m8 1 1-3"/><path fill="#ff6941" d="M5 27h46l-7 20H12z"/><path stroke="#fff6cd" stroke-width="4" d="M19 37h18"/>`,
  other:`<path d="M6 35a22 22 0 1 1 44 0z" fill="#ffc958"/><path d="M28 13V8m-4 0h8M4 35h48l-6 7H10z" fill="#ff6941"/><path d="M15 29q1-6 6-8" stroke="#fff"/> `
};
function food(key){
  return '<svg class="food" aria-hidden="true" viewBox="0 0 56 56" fill="none" stroke="#39251c" stroke-width="2.45" stroke-linejoin="round" stroke-linecap="round">'+(foodPaths[key]||foodPaths.other)+'</svg>';
}
