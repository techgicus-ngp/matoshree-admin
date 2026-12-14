/* =====================================================================
   exportPlotsExcel — the whole layout as one well-structured workbook.

   SHEETS
     1. Summary            project header, then live tables (formulas) by
                           status, by category, and the money position
     2. Plot Register      one row per plot: plot details + allotted
                           customer + payment, with totals, filters,
                           frozen header and coloured status
     3. Customers          only allotted plots, customer-wise — what the
                           sales and accounts team works from
     4. Available Plots    what is still for sale, ready to share
     5. All Fields         every field stored on every plot, so nothing
                           in the database is left out of the export

   Formulas are real Excel formulas (value = area × rate, balance =
   value − received, the summary tables), so editing a rate or a payment
   in the sheet updates every total.

   Needs:  npm i exceljs   (loaded only when someone exports)

   FIELD NAMES: plots are read through FIELDS below, which tries the
   common names in order. If a column comes out empty, add your field's
   name to the front of its list — nothing else needs changing.
   ===================================================================== */

/* ── where each value lives on a plot (first match wins) ───────────── */
const FIELDS = {
  srNo: ['srNo', 'sr', 'serialNo', 'serial'],
  plotNo: ['plotNo', 'plotNumber', 'plot_no', 'number', 'name', 'plot'],
  category: ['category', 'plotCategory', 'type'],
  status: ['status', 'plotStatus'],
  areaSqft: ['areaSqft', 'areaSqFt', 'area_sqft', 'sqft', 'areaInSqft'],
  areaSqm: ['areaSqm', 'areaSqMt', 'area_sqm', 'sqm', 'areaInSqm'],
  area: ['area'],                       // unit set by AREA_UNIT below
  facing: ['facing', 'direction', 'disha'],
  road: ['roadWidth', 'frontRoad', 'road', 'roadSize'],
  corner: ['corner', 'isCorner', 'cornerPlot'],
  rate: ['rate', 'plotRate', 'ratePerSqft', 'pricePerSqft', 'price_per_sqft'],
  price: ['price', 'totalPrice', 'plotValue', 'amount', 'totalAmount'],

  customerName: [
    'customerName', 'customer.name', 'customer.fullName', 'buyerName', 'clientName',
    'allottedTo', 'allotedTo', 'bookedBy', 'ownerName', 'purchaserName',
  ],
  mobile: [
    'customerMobile', 'customer.mobile', 'customer.phone', 'customer.contact',
    'mobile', 'phone', 'contactNo', 'contact',
  ],
  email: ['customerEmail', 'customer.email', 'email'],
  address: ['customerAddress', 'customer.address', 'address'],
  bookingDate: ['bookingDate', 'bookedOn', 'bookedAt', 'customer.bookingDate', 'allotmentDate'],
  registryDate: ['registryDate', 'saleDeedDate', 'registeredOn', 'registrationDate'],
  received: [
    'amountReceived', 'amountPaid', 'paidAmount', 'received', 'paid',
    'customer.paid', 'customer.amountPaid', 'bookingAmount', 'advance',
  ],
  agent: ['agent', 'agentName', 'broker', 'brokerName', 'salesPerson', 'executive'],
  remarks: ['remarks', 'remark', 'notes', 'note', 'comment'],
};

/* The unit of a bare `area` field (used only when neither areaSqft nor
   areaSqm is stored). */
const AREA_UNIT = 'sqft';            // 'sqft' | 'sqm'
const SQFT_PER_SQM = 10.7639;

/* Fields never copied to the All Fields sheet: drawing geometry. */
const SKIP_RAW = /^(pts|points|coords?|coordinates|polygon|geometry|path|latlngs?|vertices|holes|bounds|lp)$/i;

/* ── colours ───────────────────────────────────────────────────────── */
const BRAND = '5A2A3A';
const HEAD_FILL = 'F3ECEF';
const BAND = 'FBF8F9';
const LINE = 'E2D8DC';
const STATUS_STYLE = {
  Available: { fill: 'E6F4EA', font: '1E7B34' },
  Booked: { fill: 'FFF3DC', font: '9A5B00' },
  Sold: { fill: 'FDE4E4', font: 'B3261E' },
  'On Hold': { fill: 'ECEDEF', font: '4A4F57' },
};

/* Indian grouping (12,34,567) — Excel needs it spelled out by range */
const INR = '[>=10000000]"₹"##\\,##\\,##\\,##0;[>=100000]"₹"##\\,##\\,##0;"₹"#,##0';
const AREA = '#,##0.00';
const DATE = 'dd-mmm-yyyy';

/* ── reading a plot ────────────────────────────────────────────────── */
const at = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const get = (p, key) => {
  for (const path of FIELDS[key]) {
    const v = at(p, path);
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
};
const num = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : null;
};
const toDate = (v) => {
  if (!v) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v.toDate === 'function') return v.toDate();                 // Firestore Timestamp
  if (typeof v === 'object' && Number.isFinite(v.seconds)) return new Date(v.seconds * 1000);
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const yesNo = (v) => {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return /^(y|yes|true|1)$/i.test(String(v).trim()) ? 'Yes' : String(v);
};
/* "NE", "north east facing" → "North-East"; anything else as typed */
const DIR_NAME = {
  n: 'North', s: 'South', e: 'East', w: 'West',
  ne: 'North-East', nw: 'North-West', se: 'South-East', sw: 'South-West',
};
const facingName = (f) => {
  if (f === undefined || f === null || f === '') return '';
  const raw = String(f).toLowerCase().replace(/facing/g, '');
  const words = raw.match(/north|south|east|west/g);
  const short = raw.replace(/[^a-z]/g, '');
  let k = words ? words.map((w) => w[0]).join('') : short;
  if (k.length === 2 && 'ew'.includes(k[0])) k = k[1] + k[0];   // "east-north" → ne
  return DIR_NAME[k] || String(f);
};

const normStatus = (s) => {
  const t = String(s || '').toLowerCase();
  if (/sold|regist/.test(t)) return 'Sold';
  if (/book|allot|token/.test(t)) return 'Booked';
  if (/hold|reserv|block/.test(t)) return 'On Hold';
  return 'Available';
};
const rateFromCategory = (rates, cat) => {
  const r = rates && cat != null ? rates[cat] : undefined;
  if (r && typeof r === 'object') return num(r.rate ?? r.value ?? r.price);
  return num(r);
};

/* One plot, read once into plain values. */
function readPlot(p, rates) {
  let sqft = num(get(p, 'areaSqft'));
  let sqm = num(get(p, 'areaSqm'));
  const bare = num(get(p, 'area'));
  if (sqft == null && sqm == null && bare != null) {
    if (AREA_UNIT === 'sqm') sqm = bare; else sqft = bare;
  }
  if (sqft == null && sqm != null) sqft = sqm * SQFT_PER_SQM;
  if (sqm == null && sqft != null) sqm = sqft / SQFT_PER_SQM;

  const category = get(p, 'category') ?? '';
  const price = num(get(p, 'price'));
  let rate = num(get(p, 'rate')) ?? rateFromCategory(rates, category);
  if (rate == null && price != null && sqft) rate = price / sqft;
  const value = price ?? (rate != null && sqft != null ? sqft * rate : null);

  const customer = String(get(p, 'customerName') ?? '').trim();
  return {
    srNo: get(p, 'srNo') ?? '',
    plotNo: String(get(p, 'plotNo') ?? ''),
    category: String(category),
    status: normStatus(get(p, 'status')),
    sqft,
    sqm,
    facing: facingName(get(p, 'facing')),
    road: get(p, 'road') ?? '',
    corner: yesNo(get(p, 'corner')),
    rate,
    value,
    priceIsFixed: price != null,
    customer,
    mobile: String(get(p, 'mobile') ?? ''),
    email: String(get(p, 'email') ?? ''),
    address: String(get(p, 'address') ?? ''),
    bookingDate: toDate(get(p, 'bookingDate')),
    registryDate: toDate(get(p, 'registryDate')),
    received: num(get(p, 'received')),
    agent: String(get(p, 'agent') ?? ''),
    remarks: String(get(p, 'remarks') ?? ''),
    raw: p,
  };
}

const byPlotNo = (a, b) => a.plotNo.localeCompare(b.plotNo, 'en', { numeric: true, sensitivity: 'base' });

/* ── sheet helpers ─────────────────────────────────────────────────── */
const thin = { style: 'thin', color: { argb: `FF${LINE}` } };
const box = { top: thin, left: thin, bottom: thin, right: thin };

function headerRow(ws, rowNo) {
  const row = ws.getRow(rowNo);
  row.height = 30;
  row.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${BRAND}` } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = box;
  });
}

function styleBody(ws, from, to, cols) {
  for (let r = from; r <= to; r += 1) {
    const row = ws.getRow(r);
    row.height = 20;
    for (let c = 1; c <= cols; c += 1) {
      const cell = row.getCell(c);
      cell.border = box;
      cell.alignment = { vertical: 'middle', ...(cell.alignment || {}) };
      if ((r - from) % 2 === 1 && !cell.fill) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${BAND}` } };
      }
    }
  }
}

function paintStatus(cell) {
  const st = STATUS_STYLE[cell.value];
  if (!st) return;
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${st.fill}` } };
  cell.font = { bold: true, color: { argb: `FF${st.font}` } };
  cell.alignment = { horizontal: 'center', vertical: 'middle' };
}

function totalRow(ws, rowNo, cols) {
  const row = ws.getRow(rowNo);
  row.height = 24;
  for (let c = 1; c <= cols; c += 1) {
    const cell = row.getCell(c);
    cell.font = { bold: true, color: { argb: `FF${BRAND}` } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${HEAD_FILL}` } };
    cell.border = { ...box, top: { style: 'medium', color: { argb: `FF${BRAND}` } } };
    cell.alignment = { vertical: 'middle', ...(cell.alignment || {}) };
  }
}

function pageSetup(ws, landscape = true) {
  ws.pageSetup = {
    orientation: landscape ? 'landscape' : 'portrait',
    paperSize: 9,                       // A4
    fitToPage: true, fitToWidth: 1, fitToHeight: 0,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    printTitlesRow: '1:1',
  };
  ws.headerFooter.oddFooter = '&L&8&A&R&8Page &P of &N';
}

const colLetter = (n) => {
  let s = '';
  let x = n;
  while (x > 0) { const m = (x - 1) % 26; s = String.fromCharCode(65 + m) + s; x = Math.floor((x - 1) / 26); }
  return s;
};

/* ── 2. PLOT REGISTER ──────────────────────────────────────────────── */
const REG_COLS = [
  { key: 'srNo', header: 'Sr No', width: 7 },
  { key: 'plotNo', header: 'Plot No', width: 9 },
  { key: 'category', header: 'Category', width: 15 },
  { key: 'status', header: 'Status', width: 11 },
  { key: 'sqft', header: 'Area (sq.ft)', width: 13, fmt: AREA },
  { key: 'sqm', header: 'Area (sq.m)', width: 12, fmt: AREA },
  { key: 'facing', header: 'Facing', width: 12 },
  { key: 'road', header: 'Front Road', width: 11 },
  { key: 'corner', header: 'Corner', width: 8 },
  { key: 'rate', header: 'Rate (₹/sq.ft)', width: 13, fmt: INR },
  { key: 'value', header: 'Plot Value (₹)', width: 16, fmt: INR },
  { key: 'customer', header: 'Customer Name', width: 24 },
  { key: 'mobile', header: 'Mobile', width: 14 },
  { key: 'email', header: 'Email', width: 24 },
  { key: 'address', header: 'Address', width: 30 },
  { key: 'bookingDate', header: 'Booking Date', width: 13, fmt: DATE },
  { key: 'registryDate', header: 'Registry Date', width: 13, fmt: DATE },
  { key: 'received', header: 'Amount Received (₹)', width: 17, fmt: INR },
  { key: 'balance', header: 'Balance (₹)', width: 15, fmt: INR },
  { key: 'agent', header: 'Agent', width: 16 },
  { key: 'remarks', header: 'Remarks', width: 28 },
];
const C = Object.fromEntries(REG_COLS.map((c, i) => [c.key, colLetter(i + 1)]));

function buildRegister(wb, rows) {
  const ws = wb.addWorksheet('Plot Register', {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 1 }],
    properties: { tabColor: { argb: `FF${BRAND}` } },
  });
  ws.columns = REG_COLS.map((c) => ({ key: c.key, width: c.width, header: c.header }));
  headerRow(ws, 1);

  rows.forEach((p, i) => {
    const r = i + 2;
    const sold = p.status === 'Booked' || p.status === 'Sold' || !!p.customer;
    const row = ws.addRow({
      srNo: p.srNo === '' ? i + 1 : p.srNo,
      plotNo: p.plotNo,
      category: p.category,
      status: p.status,
      sqft: p.sqft,
      sqm: p.sqft != null ? { formula: `${C.sqft}${r}/${SQFT_PER_SQM}`, result: p.sqm } : p.sqm,
      facing: p.facing,
      road: p.road,
      corner: p.corner,
      rate: p.rate,
      /* a fixed price stays a number; otherwise it is area × rate, live */
      value: !p.priceIsFixed && p.rate != null && p.sqft != null
        ? { formula: `${C.sqft}${r}*${C.rate}${r}`, result: p.value }
        : p.value,
      customer: p.customer,
      mobile: p.mobile,
      email: p.email,
      address: p.address,
      bookingDate: p.bookingDate,
      registryDate: p.registryDate,
      received: p.received,
      balance: sold && p.value != null
        ? { formula: `${C.value}${r}-N(${C.received}${r})`, result: p.value - (p.received || 0) }
        : null,
      agent: p.agent,
      remarks: p.remarks,
    });
    paintStatus(row.getCell('status'));
  });

  const last = rows.length + 1;
  styleBody(ws, 2, last, REG_COLS.length);
  REG_COLS.forEach((c, i) => {
    if (c.fmt) ws.getColumn(i + 1).numFmt = c.fmt;
  });
  ['srNo', 'plotNo', 'corner', 'road'].forEach((k) => {
    ws.getColumn(k).alignment = { horizontal: 'center', vertical: 'middle' };
  });
  ws.getColumn('address').alignment = { wrapText: true, vertical: 'middle' };
  ws.getColumn('remarks').alignment = { wrapText: true, vertical: 'middle' };
  for (let r = 2; r <= last; r += 1) paintStatus(ws.getRow(r).getCell('status'));

  /* totals that follow the filter (SUBTOTAL ignores hidden rows) */
  const t = last + 1;
  const sum = (k) => ({ formula: `SUBTOTAL(109,${C[k]}2:${C[k]}${last})` });
  ws.getCell(`${C.srNo}${t}`).value = 'Total';
  ws.getCell(`${C.plotNo}${t}`).value = { formula: `SUBTOTAL(103,${C.plotNo}2:${C.plotNo}${last})` };
  ws.getCell(`${C.sqft}${t}`).value = sum('sqft');
  ws.getCell(`${C.sqm}${t}`).value = sum('sqm');
  ws.getCell(`${C.value}${t}`).value = sum('value');
  ws.getCell(`${C.received}${t}`).value = sum('received');
  ws.getCell(`${C.balance}${t}`).value = sum('balance');
  totalRow(ws, t, REG_COLS.length);
  ws.getCell(`${C.plotNo}${t}`).numFmt = '0" plots"';

  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: last, column: REG_COLS.length } };
  pageSetup(ws);
  return { last };
}

/* ── 1. SUMMARY ────────────────────────────────────────────────────── */
function buildSummary(ws, { project, rows, last }) {
  ws.columns = [{ width: 24 }, { width: 12 }, { width: 16 }, { width: 18 }, { width: 18 }, { width: 18 }];

  const R = `'Plot Register'!`;
  const rng = (k) => `${R}$${C[k]}$2:$${C[k]}$${last}`;

  ws.mergeCells('A1:F1');
  ws.getCell('A1').value = project.name || 'Plot Register';
  ws.getCell('A1').font = { bold: true, size: 18, color: { argb: `FF${BRAND}` } };
  ws.getRow(1).height = 30;
  ws.mergeCells('A2:F2');
  ws.getCell('A2').value = [project.developer, project.address].filter(Boolean).join(' · ') || ' ';
  ws.getCell('A2').font = { size: 11, color: { argb: 'FF6E655C' } };
  ws.mergeCells('A3:F3');
  ws.getCell('A3').value = `Exported on ${new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`;
  ws.getCell('A3').font = { size: 10, italic: true, color: { argb: 'FF8A8178' } };

  let r = 5;
  const section = (title) => {
    ws.mergeCells(`A${r}:F${r}`);
    ws.getCell(`A${r}`).value = title;
    ws.getCell(`A${r}`).font = { bold: true, size: 13, color: { argb: `FF${BRAND}` } };
    r += 1;
  };
  const table = (heads, lines, fmts) => {
    const h = r;
    heads.forEach((t, i) => { ws.getCell(h, i + 1).value = t; });
    headerRow(ws, h);
    lines.forEach((vals, j) => {
      vals.forEach((v, i) => {
        const cell = ws.getCell(h + 1 + j, i + 1);
        cell.value = v;
        if (fmts[i]) cell.numFmt = fmts[i];
      });
    });
    const end = h + lines.length;
    styleBody(ws, h + 1, end, heads.length);
    r = end + 1;
    return { first: h + 1, end };
  };

  /* by status */
  section('Plots by status');
  const statuses = ['Available', 'Booked', 'Sold', 'On Hold'];
  const s = table(
    ['Status', 'Plots', 'Area (sq.ft)', 'Value (₹)', '% of plots'],
    statuses.map((st, j) => {
      const rowNo = r + 1 + j;
      return [
        st,
        { formula: `COUNTIF(${rng('status')},A${rowNo})` },
        { formula: `SUMIF(${rng('status')},A${rowNo},${rng('sqft')})` },
        { formula: `SUMIF(${rng('status')},A${rowNo},${rng('value')})` },
        { formula: `IFERROR(B${rowNo}/SUM(B$${r + 1}:B$${r + statuses.length}),0)` },
      ];
    }),
    [null, '0', AREA, INR, '0.0%'],
  );
  for (let i = s.first; i <= s.end; i += 1) paintStatus(ws.getCell(`A${i}`));
  ws.getCell(`A${r}`).value = 'Total';
  ws.getCell(`B${r}`).value = { formula: `SUM(B${s.first}:B${s.end})` };
  ws.getCell(`C${r}`).value = { formula: `SUM(C${s.first}:C${s.end})` };
  ws.getCell(`D${r}`).value = { formula: `SUM(D${s.first}:D${s.end})` };
  ws.getCell(`E${r}`).value = { formula: `SUM(E${s.first}:E${s.end})` };
  ws.getCell(`C${r}`).numFmt = AREA;
  ws.getCell(`D${r}`).numFmt = INR;
  ws.getCell(`E${r}`).numFmt = '0.0%';
  totalRow(ws, r, 5);
  r += 2;

  /* by category */
  const cats = [...new Set(rows.map((p) => p.category || '—'))].sort();
  if (cats.length > 1 || (cats.length === 1 && cats[0] !== '—')) {
    section('Plots by category');
    const c = table(
      ['Category', 'Plots', 'Area (sq.ft)', 'Available', 'Booked / Sold', 'Value (₹)'],
      cats.map((cat, j) => {
        const rowNo = r + 1 + j;
        return [
          cat,
          { formula: `COUNTIF(${rng('category')},A${rowNo})` },
          { formula: `SUMIF(${rng('category')},A${rowNo},${rng('sqft')})` },
          { formula: `COUNTIFS(${rng('category')},A${rowNo},${rng('status')},"Available")` },
          { formula: `COUNTIFS(${rng('category')},A${rowNo},${rng('status')},"Booked")+COUNTIFS(${rng('category')},A${rowNo},${rng('status')},"Sold")` },
          { formula: `SUMIF(${rng('category')},A${rowNo},${rng('value')})` },
        ];
      }),
      [null, '0', AREA, '0', '0', INR],
    );
    ws.getCell(`A${r}`).value = 'Total';
    ['B', 'C', 'D', 'E', 'F'].forEach((L) => {
      ws.getCell(`${L}${r}`).value = { formula: `SUM(${L}${c.first}:${L}${c.end})` };
    });
    ws.getCell(`C${r}`).numFmt = AREA;
    ws.getCell(`F${r}`).numFmt = INR;
    totalRow(ws, r, 6);
    r += 2;
  }

  /* money */
  section('Collections (booked + sold plots)');
  const allotted = (k) => `SUMIF(${rng('status')},"Booked",${rng(k)})+SUMIF(${rng('status')},"Sold",${rng(k)})`;
  table(
    ['', 'Amount (₹)'],
    [
      ['Total value allotted', { formula: allotted('value') }],
      ['Amount received', { formula: allotted('received') }],
      ['Balance to collect', { formula: `SUM(${rng('balance')})` }],
    ],
    [null, INR],
  );
  ws.getColumn(2).width = 18;
  pageSetup(ws, false);
}

/* ── 3. CUSTOMERS ──────────────────────────────────────────────────── */
function buildCustomers(wb, rows) {
  const list = rows
    .filter((p) => p.customer || p.status === 'Booked' || p.status === 'Sold')
    .sort((a, b) => (a.customer || '~').localeCompare(b.customer || '~', 'en', { sensitivity: 'base' })
      || byPlotNo(a, b));

  const cols = [
    { key: 'customer', header: 'Customer Name', width: 26 },
    { key: 'mobile', header: 'Mobile', width: 14 },
    { key: 'email', header: 'Email', width: 24 },
    { key: 'plotNo', header: 'Plot No', width: 9 },
    { key: 'category', header: 'Category', width: 15 },
    { key: 'sqft', header: 'Area (sq.ft)', width: 13, fmt: AREA },
    { key: 'value', header: 'Plot Value (₹)', width: 16, fmt: INR },
    { key: 'received', header: 'Received (₹)', width: 15, fmt: INR },
    { key: 'balance', header: 'Balance (₹)', width: 15, fmt: INR },
    { key: 'status', header: 'Status', width: 11 },
    { key: 'bookingDate', header: 'Booking Date', width: 13, fmt: DATE },
    { key: 'agent', header: 'Agent', width: 16 },
  ];
  const ws = wb.addWorksheet('Customers', {
    views: [{ state: 'frozen', ySplit: 1, xSplit: 1 }],
    properties: { tabColor: { argb: 'FF9A5B00' } },
  });
  ws.columns = cols.map((c) => ({ key: c.key, width: c.width, header: c.header }));
  headerRow(ws, 1);
  const L = Object.fromEntries(cols.map((c, i) => [c.key, colLetter(i + 1)]));

  list.forEach((p, i) => {
    const r = i + 2;
    ws.addRow({
      customer: p.customer || '(not entered)',
      mobile: p.mobile,
      email: p.email,
      plotNo: p.plotNo,
      category: p.category,
      sqft: p.sqft,
      value: p.value,
      received: p.received,
      balance: p.value != null
        ? { formula: `${L.value}${r}-N(${L.received}${r})`, result: p.value - (p.received || 0) }
        : null,
      status: p.status,
      bookingDate: p.bookingDate,
      agent: p.agent,
    });
  });
  const last = Math.max(list.length + 1, 2);
  styleBody(ws, 2, last, cols.length);
  cols.forEach((c, i) => { if (c.fmt) ws.getColumn(i + 1).numFmt = c.fmt; });
  ws.getColumn('plotNo').alignment = { horizontal: 'center', vertical: 'middle' };
  for (let r = 2; r <= last; r += 1) paintStatus(ws.getRow(r).getCell('status'));
  if (!list.length) ws.getCell('A2').value = 'No plots are allotted yet.';

  const t = last + 1;
  ws.getCell(`A${t}`).value = 'Total';
  ws.getCell(`${L.plotNo}${t}`).value = { formula: `SUBTOTAL(103,${L.plotNo}2:${L.plotNo}${last})` };
  ['sqft', 'value', 'received', 'balance'].forEach((k) => {
    ws.getCell(`${L[k]}${t}`).value = { formula: `SUBTOTAL(109,${L[k]}2:${L[k]}${last})` };
  });
  totalRow(ws, t, cols.length);
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: last, column: cols.length } };
  pageSetup(ws);
}

/* ── 4. AVAILABLE PLOTS ────────────────────────────────────────────── */
function buildAvailable(wb, rows) {
  const list = rows.filter((p) => p.status === 'Available' && !p.customer);
  const cols = [
    { key: 'plotNo', header: 'Plot No', width: 9 },
    { key: 'category', header: 'Category', width: 15 },
    { key: 'sqft', header: 'Area (sq.ft)', width: 13, fmt: AREA },
    { key: 'sqm', header: 'Area (sq.m)', width: 12, fmt: AREA },
    { key: 'facing', header: 'Facing', width: 12 },
    { key: 'road', header: 'Front Road', width: 11 },
    { key: 'corner', header: 'Corner', width: 8 },
    { key: 'rate', header: 'Rate (₹/sq.ft)', width: 13, fmt: INR },
    { key: 'value', header: 'Plot Value (₹)', width: 16, fmt: INR },
  ];
  const ws = wb.addWorksheet('Available Plots', {
    views: [{ state: 'frozen', ySplit: 1 }],
    properties: { tabColor: { argb: 'FF1E7B34' } },
  });
  ws.columns = cols.map((c) => ({ key: c.key, width: c.width, header: c.header }));
  headerRow(ws, 1);
  const L = Object.fromEntries(cols.map((c, i) => [c.key, colLetter(i + 1)]));
  list.forEach((p, i) => {
    const r = i + 2;
    ws.addRow({
      plotNo: p.plotNo,
      category: p.category,
      sqft: p.sqft,
      sqm: p.sqm,
      facing: p.facing,
      road: p.road,
      corner: p.corner,
      rate: p.rate,
      value: !p.priceIsFixed && p.rate != null && p.sqft != null
        ? { formula: `${L.sqft}${r}*${L.rate}${r}`, result: p.value }
        : p.value,
    });
  });
  const last = Math.max(list.length + 1, 2);
  styleBody(ws, 2, last, cols.length);
  cols.forEach((c, i) => { if (c.fmt) ws.getColumn(i + 1).numFmt = c.fmt; });
  ['plotNo', 'road', 'corner'].forEach((k) => {
    ws.getColumn(k).alignment = { horizontal: 'center', vertical: 'middle' };
  });
  if (!list.length) ws.getCell('A2').value = 'No plots available.';
  const t = last + 1;
  ws.getCell(`A${t}`).value = { formula: `SUBTOTAL(103,A2:A${last})` };
  ws.getCell(`A${t}`).numFmt = '0" plots"';
  ['sqft', 'sqm', 'value'].forEach((k) => {
    ws.getCell(`${L[k]}${t}`).value = { formula: `SUBTOTAL(109,${L[k]}2:${L[k]}${last})` };
  });
  totalRow(ws, t, cols.length);
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: last, column: cols.length } };
  pageSetup(ws);
}

/* ── 5. ALL FIELDS ─────────────────────────────────────────────────── */
function flatten(obj, prefix = '', out = {}) {
  Object.entries(obj || {}).forEach(([k, v]) => {
    if (SKIP_RAW.test(k) || v === undefined) return;
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)
      && typeof v.toDate !== 'function' && !Number.isFinite(v.seconds)) {
      flatten(v, key, out);
    } else {
      out[key] = v;
    }
  });
  return out;
}
const rawCell = (v) => {
  if (v === undefined || v === null) return null;
  const d = typeof v === 'object' ? toDate(v) : null;
  if (d) return d;
  if (Array.isArray(v)) return v.every((x) => typeof x !== 'object') ? v.join(', ') : JSON.stringify(v);
  if (typeof v === 'object') return JSON.stringify(v);
  return v;
};

function buildRaw(wb, rows) {
  const flat = rows.map((p) => flatten(p.raw));
  const keys = [...new Set(flat.flatMap((f) => Object.keys(f)))];
  const first = FIELDS.plotNo.find((k) => keys.includes(k));
  if (first) keys.splice(keys.indexOf(first), 1);
  keys.sort((a, b) => a.localeCompare(b));
  if (first) keys.unshift(first);

  const ws = wb.addWorksheet('All Fields', {
    views: [{ state: 'frozen', ySplit: 1, xSplit: 1 }],
    properties: { tabColor: { argb: 'FF4A4F57' } },
  });
  ws.columns = keys.map((k) => ({ header: k, key: k, width: Math.min(Math.max(k.length + 4, 12), 32) }));
  headerRow(ws, 1);
  flat.forEach((f) => {
    const row = {};
    keys.forEach((k) => { row[k] = rawCell(f[k]); });
    ws.addRow(row);
  });
  const last = Math.max(flat.length + 1, 2);
  styleBody(ws, 2, last, keys.length);
  for (let r = 2; r <= last; r += 1) {
    ws.getRow(r).eachCell((c) => { if (c.value instanceof Date) c.numFmt = DATE; });
  }
  if (keys.length) {
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: last, column: keys.length } };
  }
  pageSetup(ws);
}

/* ── the export ────────────────────────────────────────────────────── */
const safeName = (s) => String(s || 'Layout').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Builds the workbook and downloads it.
 *
 * @param {object}  o
 * @param {Array}   o.plots     the plots to export (roads etc. already removed)
 * @param {object} [o.rates]    category rates, used where a plot has no rate
 * @param {object} [o.project]  { name, developer, address } for the summary
 * @param {string} [o.fileName] defaults to "<name> - Plot Register - <date>.xlsx"
 * @returns {Promise<{ plots: number, allotted: number, fileName: string }>}
 */
export async function exportPlotsToExcel({
  plots, rates = {}, project = {}, fileName,
}) {
  const { default: ExcelJS } = await import('exceljs');
  const rows = (plots || []).map((p) => readPlot(p, rates)).sort(byPlotNo);

  const wb = new ExcelJS.Workbook();
  wb.creator = project.developer || 'Plot Dashboard';
  wb.created = new Date();
  wb.title = `${project.name || 'Layout'} — Plot Register`;

  /* Summary is added first so it is the first tab, and filled after the
     register exists, because its formulas point into it. */
  const summary = wb.addWorksheet('Summary', {
    properties: { tabColor: { argb: 'FF1E7B34' } },
    views: [{ showGridLines: false }],
  });
  const { last } = buildRegister(wb, rows);
  buildSummary(summary, { project, rows, last });
  buildCustomers(wb, rows);
  buildAvailable(wb, rows);
  buildRaw(wb, rows);
  wb.views = [{ activeTab: 0, firstSheet: 0 }];

  const buf = await wb.xlsx.writeBuffer();
  const date = new Date().toISOString().slice(0, 10);
  const name = fileName || `${safeName(project.name)} - Plot Register - ${date}.xlsx`;

  const blob = new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);

  return {
    plots: rows.length,
    allotted: rows.filter((p) => p.customer || p.status !== 'Available').length,
    fileName: name,
  };
}

export default exportPlotsToExcel;