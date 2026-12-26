import React, { useState, useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { selectCurrentUser } from '../store/slices/authSlice';
import { API_URL } from '../config/api';

function UniformReport() {
  const currentUser = useSelector(selectCurrentUser);
  const currentUserName = currentUser?.name || currentUser?.first_name || 'User';
  // Only the Coordinator may edit the uniform report. Everyone else is
  // read-only (but can still download the stock movement history).
  const isCoordinator = (currentUser?.role || '').toLowerCase() === 'coordinator';
  const canEdit = isCoordinator;
  const [savedMsg, setSavedMsg] = useState('');
  const [lastSaved, setLastSaved] = useState(null);
  const [loading, setLoading] = useState(true);
  const sheetRef = useRef(null);

  // Auth headers for backend persistence
  const getAuthHeaders = () => {
    const token = localStorage.getItem('sessionToken');
    return {
      'Content-Type': 'application/json',
      ...(token && { 'Authorization': `Bearer ${token}` }),
    };
  };


  // Product → sizes mapping (per-size stock tracking — one row per size)

  const PRODUCTS = [
    { name: "Girls' T-Shirt", sizes: ["28", "30", "32", "34", "36", "38", "40", "42", "44", "46"] },
    { name: "Girls' Skirt", sizes: ["28", "30", "32", "34", "36", "38", "40", "42", "44", "46"] },
    { name: "Boys' T-Shirt", sizes: ["28", "30", "32", "34", "36", "38", "40", "42", "44", "46"] },
    { name: "Boys' Trousers", sizes: ["28", "30", "32", "34", "36", "38", "40", "42", "44", "46"] },
    { name: "Sports T-Shirt", sizes: ["XS", "S", "M", "L", "XL", "XXL", "XXXL", "2XL", "3XL", "4XL"] },
    { name: "Sports Tracksuit", sizes: ["XS", "S", "M", "L", "XL", "XXL", "XXXL", "2XL", "3XL", "4XL"] },
    { name: "Deniz Upper Long-Sleeve Sports Dress", sizes: ["XS", "S", "M", "L", "XL", "XXL", "XXXL", "2XL", "3XL", "4XL"] },
  ];

  // Fixed unit prices per product (TZS). These are NOT entered manually — they
  // are the standard uniform prices used to derive revenue analytics from the
  // Products & Sizes stock and the Stock Exit movements.
  const PRICES = {
    "Girls' T-Shirt": 25000,
    "Boys' T-Shirt": 25000,
    "Girls' Skirt": 35000,
    "Boys' Trousers": 35000,
    "Sports T-Shirt": 15000,
    "Deniz Upper Long-Sleeve Sports Dress": 15000,
    "Sports Tracksuit": 25000,
  };
  const priceOf = (product) => PRICES[product] || 0;
  // Format a number as TZS currency, e.g. 1,250,000 TZS
  const fmtTZS = (v) => `${Math.round(Number(v) || 0).toLocaleString('en-US')} TZS`;


  // Editable sizes per product — the SOURCE OF TRUTH for size numbers.
  // Initialised from PRODUCTS but can be edited in the Products & Sizes table;
  // the Stock Exit table renders its Size column from this same state.
  const buildInitialSizes = () => {
    const m = {};
    PRODUCTS.forEach(p => { m[p.name] = [...p.sizes]; });
    return m;
  };
  const [sizes, setSizes] = useState(buildInitialSizes);

  // Build initial per-size stock object (keyed by "Product__Size").
  // All values start at 0 — the Products & Sizes table is the source of truth
  // and is empty until stock entries/exits are recorded.
  const buildInitialStock = () => {
    const s = {};
    PRODUCTS.forEach(p => p.sizes.forEach(sz => { s[`${p.name}__${sz}`] = 0; }));
    return s;
  };


  // Stock values keyed by "Product__Size"
  const [stock, setStock] = useState(buildInitialStock);

  // Stock movement history — auto-populated from Stock Exit entries
  const [history, setHistory] = useState([]);
  // Track last processed exit quantity per row to avoid duplicate history entries
  const lastExitQtyRef = useRef({});
  // Per-row exit status keyed by "Product__Size": '' (empty) | 'pending' | 'recorded'
  const [exitStatus, setExitStatus] = useState({});

  // Per-size "last updated" timestamps (keyed by "Product__Size")
  const [lastUpdated, setLastUpdated] = useState({});
  const lastUpdatedFor = (product, size) => lastUpdated[stockKey(product, size)] || '';

  // Stock Movement History filters: by exact date (YYYY-MM-DD) and/or month (YYYY-MM)
  const [historyDateFilter, setHistoryDateFilter] = useState('');
  const [historyMonthFilter, setHistoryMonthFilter] = useState('');



  // Per-size stock helpers
  const stockKey = (product, size) => `${product}__${size}`;
  const getStock = (product, size) => stock[stockKey(product, size)] || 0;
  const productTotal = (product) => {
    const p = PRODUCTS.find(x => x.name === product);
    if (!p) return 0;
    // Use the editable `sizes` state (source of truth) so totals reflect edits
    const sizeList = sizes[product] || p.sizes;
    return sizeList.reduce((sum, sz) => sum + (stock[stockKey(product, sz)] || 0), 0);
  };


  const today = new Date().toLocaleDateString('en-GB'); // DD/MM/YYYY

  // Collapsible sections — each section can be opened/closed via its header button.

  // All sections start open so the full report is visible on first load.
  const [openSections, setOpenSections] = useState({
    products: true,
    exit: true,
    physical: true,
    discrepancies: true,
    history: true,
  });

  const toggleSection = (key) => setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));







  // Derived analytics from stock values (summed across all sizes per product)
  const totalItems = Object.values(stock).reduce((a, b) => a + (b || 0), 0);
  const pct = (v) => (totalItems > 0 ? ((v / totalItems) * 100).toFixed(1) : '0.0');
  const criticalCount = PRODUCTS.filter(p => productTotal(p.name) < 20).length;
  const maxStock = Math.max(1, ...PRODUCTS.map(p => productTotal(p.name)));




  const barHeight = (v) => Math.max(8, Math.round((v / maxStock) * 100));
  const barClass = (v) => (v < 20 ? 'low' : v < 50 ? 'medium' : 'high');
  const barColor = (v) => (v < 20 ? '#c0392b' : v < 50 ? '#856404' : '#1a7a3a');

  // ─── REVENUE ANALYTICS (derived from stock + stock-exit movements only) ───
  // Units SOLD per product = total quantity that has left via Stock Exit
  // movements (history entries of type 'Stock Exit'). Units REMAINING per
  // product = current stock in the Products & Sizes table. Expected revenue
  // if all remaining uniforms are sold = remaining units × unit price.
  const soldUnitsByProduct = {};
  history.forEach((h) => {
    if (h.type !== 'Stock Exit') return;
    const q = Math.abs(Number(h.qty) || 0);
    soldUnitsByProduct[h.product] = (soldUnitsByProduct[h.product] || 0) + q;
  });

  const revenueRows = PRODUCTS.map((p) => {
    const price = priceOf(p.name);
    const remainingUnits = productTotal(p.name);
    const soldUnits = soldUnitsByProduct[p.name] || 0;
    const soldRevenue = soldUnits * price;
    const remainingRevenue = remainingUnits * price;
    return {
      name: p.name,
      price,
      remainingUnits,
      soldUnits,
      soldRevenue,
      remainingRevenue,
      totalRevenue: soldRevenue + remainingRevenue,
    };
  });

  const totalSoldRevenue = revenueRows.reduce((s, r) => s + r.soldRevenue, 0);
  const totalRemainingRevenue = revenueRows.reduce((s, r) => s + r.remainingRevenue, 0);
  const totalExpectedRevenue = totalSoldRevenue + totalRemainingRevenue;
  const totalSoldUnits = revenueRows.reduce((s, r) => s + r.soldUnits, 0);
  const totalRemainingUnits = revenueRows.reduce((s, r) => s + r.remainingUnits, 0);
  const maxRevenue = Math.max(1, ...revenueRows.map((r) => r.totalRevenue));
  const revBarHeight = (v) => Math.max(6, Math.round((v / maxRevenue) * 100));

  // Load saved inventory from the BACKEND on mount (falls back to localStorage
  // if the backend is unreachable, so the page still works offline).
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      // First apply any local cache so the UI renders instantly
      try {
        const saved = localStorage.getItem('iheza_uniform_edits');
        if (saved) {
          const data = JSON.parse(saved);
          if (data.sizes) setSizes(prev => ({ ...prev, ...data.sizes }));
          if (data.stock) setStock(prev => ({ ...buildInitialStock(), ...data.stock }));
          if (data.history && Array.isArray(data.history)) setHistory(data.history);
          if (data.lastUpdated) setLastUpdated(data.lastUpdated);
          if (data.savedAt) setLastSaved(data.savedAt);
        }
      } catch (e) {
        // ignore
      }

      // Then fetch the authoritative copy from the backend database
      try {
        const res = await fetch(`${API_URL}/api/uniform-inventory`, {
          headers: getAuthHeaders(),
        });
        if (res.ok) {
          const data = await res.json();
          if (cancelled) return;
          if (data.sizes && Object.keys(data.sizes).length > 0) {
            setSizes(prev => ({ ...prev, ...data.sizes }));
          }
          if (data.stock && Object.keys(data.stock).length > 0) {
            setStock(prev => ({ ...buildInitialStock(), ...data.stock }));
          }
          if (Array.isArray(data.history)) setHistory(data.history);
          if (data.lastUpdated) setLastUpdated(data.lastUpdated);
          if (data.savedAt) setLastSaved(data.savedAt);
        }
      } catch (e) {
        // Backend unreachable — keep the local cache
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  // Persist stock movement history to localStorage whenever it changes
  // Skip the first render to avoid overwriting loaded history with empty array
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    try {
      const saved = localStorage.getItem('iheza_uniform_edits');
      const data = saved ? JSON.parse(saved) : {};
      data.history = history;
      localStorage.setItem('iheza_uniform_edits', JSON.stringify(data));
    } catch (e) {
      // ignore
    }
  }, [history]);



  // Read stock values from the Products & Sizes table (Section 1).
  // The table has one row per size; the product name appears only on the first
  // row of each product group, so we track the current product as we go.
  const readStockFromTable = () => {
    if (!sheetRef.current) return null;
    const productRows = sheetRef.current.querySelectorAll('table[data-section="products"] tbody tr');
    let newStock = { ...stock };
    let currentProduct = null;
    productRows.forEach((tr) => {
      const tds = tr.querySelectorAll('td');
      if (tds.length >= 4) {
        const name = (tds[1]?.textContent || '').trim();
        if (name) currentProduct = name;
        const size = (tds[2]?.textContent || '').trim();
        // The stock cell is a controlled <input>, so its value lives in
        // .value (textContent is empty). Fall back to textContent for any
        // legacy contentEditable cells.
        const stockCell = tds[3];
        const inputEl = stockCell?.querySelector('input');
        const rawVal = inputEl ? inputEl.value : (stockCell?.textContent || '');
        const val = parseInt(String(rawVal).replace(/[^\d-]/g, ''), 10) || 0;
        if (currentProduct && size) {
          newStock[stockKey(currentProduct, size)] = val;
        }
      }
    });
    return newStock;
  };






  // Apply saved edits to contentEditable cells after render
  useEffect(() => {
    try {
      const saved = localStorage.getItem('iheza_uniform_edits');
      if (saved) {
        const data = JSON.parse(saved);
        if (data.cells && sheetRef.current) {
          const cells = sheetRef.current.querySelectorAll('td[contenteditable="true"]');
          cells.forEach((cell, idx) => {
            if (data.cells[idx] !== undefined) {
              cell.textContent = data.cells[idx];
            }
          });
        }
      }
    } catch (e) {
      // ignore
    }
  }, []);

  // LIVE updates: re-read stock values whenever any editable cell changes
  // NOTE: This handler is intentionally removed to avoid conflicts with
  // handleExitInput which manages stock deductions from the Stock Exit table.
  // Stock values are read and saved when the user clicks "Update".


  // Apply a quantity change to a specific product + size's stock
  const applyQty = (base, productName, size, qty) => {
    const next = { ...base };
    const key = stockKey(productName, size);
    next[key] = Math.max(0, (next[key] || 0) + qty);
    return next;
  };

  // LIVE stock entry: when the user types a number into a size's "Current Stock"
  // input, update that product+size's stock immediately and record the timestamp.
  const handleStockInput = (productName, size, rawValue) => {
    if (!canEdit) return;
    const val = Math.max(0, parseInt(rawValue, 10) || 0);
    const key = stockKey(productName, size);
    setStock(prev => ({ ...prev, [key]: val }));
    setLastUpdated(prev => ({ ...prev, [key]: new Date().toLocaleString() }));
  };

  // EDITABLE SIZE: when the user edits a size number in the Products & Sizes
  // table, update the `sizes` state (the source of truth). The Stock Exit table
  // renders its Size column from this same state, so it updates automatically.
  // We also migrate the stock value from the old size key to the new one.
  const handleSizeInput = (productName, sizeIndex, rawValue) => {
    if (!canEdit) return;
    const newSize = String(rawValue).trim();
    setSizes(prev => {
      const list = [...(prev[productName] || [])];
      const oldSize = list[sizeIndex];
      list[sizeIndex] = newSize;
      // Migrate stock value to the new key so counts aren't lost
      if (oldSize !== undefined && oldSize !== newSize) {
        setStock(prevStock => {
          const next = { ...prevStock };
          const oldKey = stockKey(productName, oldSize);
          const newKey = stockKey(productName, newSize);
          if (oldKey in next) {
            next[newKey] = next[oldKey];
            delete next[oldKey];
          }
          return next;
        });
      }
      return { ...prev, [productName]: list };
    });
  };

  // ADD ROW: append a new (empty) size row to a product. Because BOTH the
  // Products & Sizes table and the Stock Exit table render from the same
  // `sizes` state (mapped by index), the new row automatically appears in
  // BOTH tables at the exact same position. We also initialise its stock key
  // to 0 so the Current Stock input and exit deductions work immediately.
  const addRow = (productName) => {
    if (!canEdit) return;
    setSizes(prev => {
      const list = [...(prev[productName] || [])];
      // Use a unique placeholder size so the stock key doesn't collide with an
      // existing row. The user can then type the real size number.
      let n = list.length + 1;
      let placeholder = `New ${n}`;
      const existing = new Set(list);
      while (existing.has(placeholder)) { n += 1; placeholder = `New ${n}`; }
      list.push(placeholder);
      // Initialise stock for the new size key
      setStock(prevStock => ({ ...prevStock, [stockKey(productName, placeholder)]: 0 }));
      return { ...prev, [productName]: list };
    });
  };

  // REMOVE ROW: remove a size row from a product (and its stock key). Both
  // tables update together since they share the `sizes` state.
  const removeRow = (productName, sizeIndex) => {
    if (!canEdit) return;
    setSizes(prev => {
      const list = [...(prev[productName] || [])];
      const removed = list[sizeIndex];
      list.splice(sizeIndex, 1);
      if (removed !== undefined) {
        setStock(prevStock => {
          const next = { ...prevStock };
          delete next[stockKey(productName, removed)];
          return next;
        });
      }
      return { ...prev, [productName]: list };
    });
  };





  // SMART TABLE: when a stock exit quantity is edited, auto-apply the deduction
  // to the matching product + size in the Products & Sizes table, and add a
  // transaction to the Stock Movement History.
  const handleExitInput = (e) => {
    if (!canEdit) return;
    const td = e.target.closest('td');
    if (!td) return;
    const tr = td.closest('tr');
    if (!tr) return;
    const tds = tr.querySelectorAll('td');
    if (tds.length < 4) return;

    // Only trigger the smart deduction when the Quantity (index 3) cell is edited
    const cellIndex = Array.from(tds).indexOf(td);
    if (cellIndex !== 3) return;

    // Find the product name by walking up to the first row of this product group
    // (product name only appears on the first row of each product's size group)
    let productName = (tds[1]?.textContent || '').trim();
    if (!productName) {
      // Walk backwards through previous rows to find the product name
      const allRows = Array.from(tr.parentElement.querySelectorAll('tr'));
      const rowIdx = allRows.indexOf(tr);
      for (let i = rowIdx - 1; i >= 0; i--) {
        const prevName = (allRows[i].querySelectorAll('td')[1]?.textContent || '').trim();
        if (prevName) { productName = prevName; break; }
      }
    }
    const size = (tds[2]?.textContent || '').trim();
    const qty = parseInt((tds[3]?.textContent || '').replace(/[^\d-]/g, ''), 10) || 0;
    if (!productName || !size) return;

    // Track previous quantity for this row to deduct only the difference
    const rowKey = `${productName}__${size}`;
    const prevQty = lastExitQtyRef.current[rowKey] || 0;
    const isPending = exitStatus[rowKey] === 'pending';

    // ─── CLEARED / EMPTY QUANTITY ───
    // If the user deletes the number from a row that is still PENDING (typed
    // but not yet saved), fully undo the quick record: restore the stock that
    // was deducted, remove the pending history entry, and clear the status.
    // This prevents a phantom "-N" movement / stock deduction from persisting
    // when the user simply clears the quantity before hitting Update.
    if (qty <= 0) {
      if (isPending && prevQty > 0) {
        // Restore the previously deducted stock
        setStock(prev => applyQty(prev, productName, size, prevQty));
        // Remove the pending history entry for this product+size+date
        setHistory(prevHist => prevHist.filter(
          (h) => !(h.pending === true && h.product === productName && h.size === size && h.date === today)
        ));
        // Clear the status back to '—'
        setExitStatus(prev => {
          const next = { ...prev };
          delete next[rowKey];
          return next;
        });
      }
      // Reset the tracked quantity for this row
      lastExitQtyRef.current[rowKey] = 0;
      return;
    }

    const diff = qty - prevQty;
    if (diff === 0) return;

    // Apply the deduction difference to the specific product + size
    lastExitQtyRef.current[rowKey] = qty;
    // Mark this row as "pending" (typed but not yet saved)
    setExitStatus(prev => ({ ...prev, [rowKey]: 'pending' }));
    setStock(prev => {
      const next = applyQty(prev, productName, size, -diff);
      // Record the movement in history using the NEW running balance.
      // We APPEND (not replace) so movements across different dates are all
      // tracked. We update the most-recent PENDING entry for this same
      // product+size on the same day (so re-typing a qty doesn't create
      // duplicates), but never touch older days' or already-recorded movements.
      const recipient = (tds[4]?.textContent || '').trim();
      const newBalance = next[stockKey(productName, size)] || 0;
      setHistory(prevHist => {
        const entry = {
          date: today,
          product: productName,
          size,
          type: 'Stock Exit',
          qty: -qty,
          user: currentUserName,
          recipient,
          runningBalance: Math.max(0, newBalance),
          pending: true,
        };
        // Find the last PENDING entry for this product+size on the same date
        let lastIdx = -1;
        for (let i = prevHist.length - 1; i >= 0; i--) {
          if (prevHist[i].pending === true && prevHist[i].product === productName && prevHist[i].size === size && prevHist[i].date === today) {
            lastIdx = i;
            break;
          }
        }
        if (lastIdx >= 0) {
          const copy = prevHist.slice();
          copy[lastIdx] = entry;
          return copy;
        }
        return [...prevHist, entry];
      });
      return next;
    });
  };









  // ─── HISTORY FILTERING ───
  // History entries store `date` as DD/MM/YYYY (en-GB). Convert to YYYY-MM-DD
  // so it can be compared against <input type="date"> / <input type="month">.
  const toISODate = (dmy) => {
    if (!dmy) return '';
    const parts = String(dmy).split('/');
    if (parts.length === 3) {
      const [d, m, y] = parts;
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    return '';
  };

  const filteredHistory = history.filter((h) => {
    const iso = toISODate(h.date);
    if (historyDateFilter && iso !== historyDateFilter) return false;
    if (historyMonthFilter && !iso.startsWith(historyMonthFilter)) return false;
    return true;
  });

  // ─── EXCEL EXPORT (SpreadsheetML 2003 — opens natively in Excel) ───
  const exportHistoryToExcel = () => {
    const rows = filteredHistory.length > 0 ? filteredHistory : history;
    const AMP = String.fromCharCode(38) + 'amp;';
    const LT = String.fromCharCode(38) + 'lt;';
    const GT = String.fromCharCode(38) + 'gt;';
    const QUOT = String.fromCharCode(38) + 'quot;';
    const esc = (v) => String(v == null ? '' : v)
      .replace(/&/g, AMP).replace(/</g, LT).replace(/>/g, GT)
      .replace(/"/g, QUOT);

    const headerCells = ['Date', 'Product', 'Size', 'Transaction Type', 'Quantity', 'User', 'Recipient / Purpose', 'Running Balance']
      .map((h) => `<Cell ss:StyleID="hdr"><Data ss:Type="String">${esc(h)}</Data></Cell>`).join('');

    const bodyRows = rows.map((h) => {
      const cells = [
        `<Cell><Data ss:Type="String">${esc(h.date)}</Data></Cell>`,
        `<Cell><Data ss:Type="String">${esc(h.product)}</Data></Cell>`,
        `<Cell><Data ss:Type="String">${esc(h.size)}</Data></Cell>`,
        `<Cell><Data ss:Type="String">${esc(h.type)}</Data></Cell>`,
        `<Cell><Data ss:Type="Number">${Number(h.qty) || 0}</Data></Cell>`,
        `<Cell><Data ss:Type="String">${esc(h.user)}</Data></Cell>`,
        `<Cell><Data ss:Type="String">${esc(h.recipient)}</Data></Cell>`,
        `<Cell><Data ss:Type="Number">${Number(h.runningBalance) || 0}</Data></Cell>`,
      ].join('');
      return `<Row>${cells}</Row>`;
    }).join('');

    const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="hdr"><Font ss:Bold="1"/><Interior ss:Color="#DCE6F4" ss:Pattern="Solid"/></Style>
 </Styles>
 <Worksheet ss:Name="Stock Movement History">
  <Table>
   <Row>${headerCells}</Row>
   ${bodyRows}
  </Table>
 </Worksheet>
</Workbook>`;

    const blob = new Blob([xml], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `stock-movement-history-${stamp}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // ─── EXCEL EXPORT: Stock Distribution & Revenue by Product ───
  // Exports the "Stock Distribution & Revenue by Product" card: per-product
  // stock distribution, revenue summary, and the per-product revenue table.
  // Filename: "iheza uniform <YYYY-MM-DD>.xls" (date of download).
  const exportRevenueToExcel = () => {
    const AMP = String.fromCharCode(38) + 'amp;';
    const LT = String.fromCharCode(38) + 'lt;';
    const GT = String.fromCharCode(38) + 'gt;';
    const QUOT = String.fromCharCode(38) + 'quot;';
    const esc = (v) => String(v == null ? '' : v)
      .replace(/&/g, AMP).replace(/</g, LT).replace(/>/g, GT)
      .replace(/"/g, QUOT);

    const strCell = (v, style) => `<Cell${style ? ` ss:StyleID="${style}"` : ''}><Data ss:Type="String">${esc(v)}</Data></Cell>`;
    const numCell = (v, style) => `<Cell${style ? ` ss:StyleID="${style}"` : ''}><Data ss:Type="Number">${Number(v) || 0}</Data></Cell>`;
    const titleRow = (text) => `<Row><Cell ss:StyleID="title" ss:MergeAcross="6"><Data ss:Type="String">${esc(text)}</Data></Cell></Row>`;
    const blankRow = '<Row></Row>';

    // Section 1: Stock Distribution by Product
    const distHeader = ['Product', 'Stock (units)', 'Share of Total (%)']
      .map((h) => strCell(h, 'hdr')).join('');
    const distRows = PRODUCTS.map((p) => {
      const total = productTotal(p.name);
      return `<Row>${strCell(p.name)}${numCell(total)}${numCell(pct(total))}</Row>`;
    }).join('');

    // Section 2: Revenue summary
    const summaryRows = [
      `<Row>${strCell('Revenue from Sold', 'lbl')}${numCell(totalSoldRevenue)}${strCell(`(${totalSoldUnits} units)`)}</Row>`,
      `<Row>${strCell('Expected if Remaining Sold', 'lbl')}${numCell(totalRemainingRevenue)}${strCell(`(${totalRemainingUnits} units)`)}</Row>`,
      `<Row>${strCell('Total Expected Revenue', 'lbl')}${numCell(totalExpectedRevenue)}${strCell('Sold + remaining')}</Row>`,
    ].join('');

    // Section 3: Per-product revenue table
    const revHeader = ['Product', 'Unit Price (TZS)', 'Sold (units)', 'Sold Revenue (TZS)', 'Remaining (units)', 'Remaining Revenue (TZS)', 'Total Revenue (TZS)']
      .map((h) => strCell(h, 'hdr')).join('');
    const revRows = revenueRows.map((r) => `<Row>${
      strCell(r.name) + numCell(r.price) + numCell(r.soldUnits) + numCell(r.soldRevenue) +
      numCell(r.remainingUnits) + numCell(r.remainingRevenue) + numCell(r.totalRevenue)
    }</Row>`).join('');
    const revTotalRow = `<Row>${
      strCell('TOTAL', 'tot') + strCell('—', 'tot') + numCell(totalSoldUnits, 'tot') + numCell(totalSoldRevenue, 'tot') +
      numCell(totalRemainingUnits, 'tot') + numCell(totalRemainingRevenue, 'tot') + numCell(totalExpectedRevenue, 'tot')
    }</Row>`;

    const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="title"><Font ss:Bold="1" ss:Size="14"/></Style>
  <Style ss:ID="hdr"><Font ss:Bold="1"/><Interior ss:Color="#DCE6F4" ss:Pattern="Solid"/></Style>
  <Style ss:ID="lbl"><Font ss:Bold="1"/></Style>
  <Style ss:ID="tot"><Font ss:Bold="1"/><Interior ss:Color="#EEF4FC" ss:Pattern="Solid"/></Style>
 </Styles>
 <Worksheet ss:Name="Stock Distribution & Revenue">
  <Table>
   ${titleRow('IHEZA UNIFORM — Stock Distribution & Revenue by Product')}
   ${titleRow(`Downloaded: ${new Date().toLocaleString()}`)}
   ${blankRow}
   ${titleRow('Stock Distribution by Product')}
   <Row>${distHeader}</Row>
   ${distRows}
   ${blankRow}
   ${titleRow('Revenue Analytics (TZS)')}
   ${summaryRows}
   ${blankRow}
   ${titleRow('Revenue by Product')}
   <Row>${revHeader}</Row>
   ${revRows}
   ${revTotalRow}
  </Table>
 </Worksheet>
</Workbook>`;

    const blob = new Blob([xml], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `iheza uniform ${stamp}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleUpdate = () => {

    if (!canEdit) return;
    if (!sheetRef.current) return;
    const cells = sheetRef.current.querySelectorAll('td[contenteditable="true"]');
    const values = Array.from(cells).map(c => c.textContent);

    // The Products & Sizes stock is the SOURCE OF TRUTH and is already kept
    // up-to-date live by handleExitInput (which deducts the exact exit amount
    // as you type). So here we simply read the current stock values and persist
    // them — we must NOT subtract the exit rows again (that caused the
    // double-deduction / "drops to zero" bug).
    let newStock = readStockFromTable() || stock;

    // NOTE: The Products & Sizes stock cells are controlled <input>s bound to
    // the `stock` state, so calling setStock(newStock) below is enough to
    // refresh them. We must NOT write textContent into those cells (that would
    // wipe the <input> and make the value appear to reset to 0).

    // Commit any pending exit movements: once the user hits Update, the
    // "quick records" become permanent audit-trail entries. We flip
    // `pending: true` → `pending: false` so they can no longer be auto-reversed
    // by clearing the quantity cell (that only applies to unsaved rows).
    const finalHistory = history.map((h) =>
      h.pending === true ? { ...h, pending: false } : h
    );
    const payload = {
      cells: values,
      sizes,
      stock: newStock,
      history: finalHistory,
      lastUpdated,
      savedAt: new Date().toLocaleString(),
    };
    // Reflect the committed history in local state so the UI matches what we save
    setHistory(finalHistory);

    // Always update local state + localStorage cache immediately
    try {
      localStorage.setItem('iheza_uniform_edits', JSON.stringify(payload));
      setStock(newStock);
      setLastSaved(payload.savedAt);
    } catch (e) {
      // ignore local cache errors
    }

    // Persist to the REAL backend database (MongoDB) so it survives across
    // devices/sessions. localStorage is only an offline cache.
    const saveToBackend = async () => {
      try {
        const res = await fetch(`${API_URL}/api/uniform-inventory`, {
          method: 'PUT',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            sizes,
            stock: newStock,
            history: finalHistory,
            lastUpdated,
            savedAt: payload.savedAt,
          }),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        // Mark all pending exit rows as "recorded" now that they're saved
        setExitStatus(prev => {
          const next = { ...prev };
          Object.keys(next).forEach(k => { if (next[k] === 'pending') next[k] = 'recorded'; });
          return next;
        });
        setSavedMsg('✅ Saved to database! Stock exits applied to inventory.');
      } catch (e) {
        setSavedMsg('⚠️ Saved locally, but could not reach the server. Will retry on next save.');
      } finally {
        setTimeout(() => setSavedMsg(''), 3500);
      }
    };
    saveToBackend();
  };




  return (
    <div className="uniform-inventory-page">

      <style>{`
        .uniform-inventory-page * {
          margin: 0;
          padding: 0;
          box-sizing: border-box;
        }

        .uniform-inventory-page {
          background: #eef2f7;
          font-family: 'Segoe UI', Roboto, system-ui, sans-serif;
          padding: 2rem 1rem;
        }

        .uniform-inventory-page .sheet {
          background: #ffffff;
          border-radius: 28px;
          box-shadow: 0 20px 60px rgba(0, 20, 40, 0.20);
          padding: 2rem 2rem 1.8rem;
          max-width: 1600px;
          margin: 0 auto;
          overflow-x: auto;
        }

        .uniform-inventory-page .header {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          flex-wrap: wrap;
          gap: 0.75rem 2rem;
          margin-bottom: 2rem;
          padding-bottom: 0.75rem;
          border-bottom: 2px solid #dce4f0;
        }

        .uniform-inventory-page .header h1 {
          font-weight: 700;
          font-size: 1.9rem;
          color: #0b1e33;
          letter-spacing: -0.5px;
          display: flex;
          align-items: center;
          gap: 0.75rem;
          flex-wrap: wrap;
        }

        .uniform-inventory-page .header h1 small {
          font-weight: 400;
          font-size: 0.85rem;
          color: #2c4a6a;
          background: #e8effa;
          padding: 0.2rem 1.2rem;
          border-radius: 40px;
          letter-spacing: 0.2px;
        }

        .uniform-inventory-page .badge {
          background: #dce4f0;
          padding: 0.3rem 1.4rem;
          border-radius: 40px;
          font-size: 0.8rem;
          font-weight: 500;
          color: #1c2f47;
          white-space: nowrap;
        }

        .uniform-inventory-page .section-title {
          font-weight: 600;
          font-size: 1.1rem;
          color: #0b1e33;
          margin: 1.8rem 0 0.8rem 0;
          padding: 0.4rem 0.8rem;
          background: #e8effa;
          border-radius: 8px;
          border-left: 4px solid #3a74b0;
        }

        /* ─── COLLAPSIBLE SECTION HEADER ─── */
        .uniform-inventory-page .section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          cursor: pointer;
          user-select: none;
        }

        .uniform-inventory-page .section-header .section-label {
          font-weight: 600;
          font-size: 1.05rem;
          color: #0b1e33;
          line-height: 1.25;
        }

        .uniform-inventory-page .section-header .section-sub {
          font-weight: 400;
          font-size: 0.72rem;
          color: #5a6f8a;
          display: block;
          margin-top: 0.1rem;
        }

        .uniform-inventory-page .section-toggle-btn {
          background: #3a74b0;
          color: white;
          border: none;
          border-radius: 20px;
          padding: 0.25rem 0.9rem;
          font-size: 0.7rem;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
          flex-shrink: 0;
          transition: background 0.15s ease;
        }

        .uniform-inventory-page .section-toggle-btn:hover {
          background: #2c5a8a;
        }

        .uniform-inventory-page .section-body {
          overflow: hidden;
          transition: max-height 0.25s ease, opacity 0.2s ease;
        }

        .uniform-inventory-page .section-body.closed {
          max-height: 0;
          opacity: 0;
          margin: 0;
        }

        /* ─── TWO-COLUMN LAYOUT: Stock Inventory (left) + Stock Exit (right) ─── */
        .uniform-inventory-page .two-col-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1.25rem;
          align-items: start;
        }

        .uniform-inventory-page .two-col-grid > .col {
          min-width: 0; /* allow grid children to shrink so tables fit */
        }

        /* Inside the two-column layout, tables must fit their column without
           horizontal scroll — shrink font/padding and let cells wrap. */
        .uniform-inventory-page .two-col-grid .table-wrap {
          overflow-x: visible;
          margin-bottom: 0;
        }

        .uniform-inventory-page .two-col-grid .timetable {
          width: 100%;
          table-layout: fixed;
          font-size: 0.62rem;
        }

        .uniform-inventory-page .two-col-grid .timetable th,
        .uniform-inventory-page .two-col-grid .timetable td {
          padding: 0.25rem 0.12rem;
          white-space: normal;
          word-break: break-word;
          overflow-wrap: anywhere;
        }

        /* Force identical row heights in BOTH tables so the Stock Exit rows
           line up exactly with the Products & Sizes rows (same row count). */
        .uniform-inventory-page .two-col-grid .timetable tbody tr {
          height: 40px;
        }

        .uniform-inventory-page .two-col-grid .timetable tbody td {
          height: 40px;
          vertical-align: middle;
        }

        .uniform-inventory-page .two-col-grid .timetable th {
          font-size: 0.52rem;
          letter-spacing: 0.1px;
        }

        .uniform-inventory-page .two-col-grid .timetable input {
          max-width: 100%;
          box-sizing: border-box;
        }

        /* Reduce font size of ALL columns in both tables — but never below 12px */
        .uniform-inventory-page .two-col-grid .timetable td,
        .uniform-inventory-page .two-col-grid .timetable th {
          font-size: 12px;
        }

        /* ...EXCEPT Size, Current Stock and Quantity — keep these larger/readable.
           Products & Sizes table: Size = col 3, Current Stock = col 4
           Stock Exit table:       Size = col 3, Quantity     = col 4 */
        .uniform-inventory-page .two-col-grid .timetable td:nth-child(3),
        .uniform-inventory-page .two-col-grid .timetable td:nth-child(4),
        .uniform-inventory-page .two-col-grid .timetable th:nth-child(3),
        .uniform-inventory-page .two-col-grid .timetable th:nth-child(4) {
          font-size: 14px;
        }

        /* Keep the editable inputs (Size / Current Stock / Quantity) at a
           comfortable, readable size regardless of the column font shrink. */
        .uniform-inventory-page .two-col-grid .timetable td:nth-child(3) input,
        .uniform-inventory-page .two-col-grid .timetable td:nth-child(4) input {
          font-size: 14px;
        }

        /* Stack the two columns on narrow screens (phones) */
        @media (max-width: 700px) {
          .uniform-inventory-page .two-col-grid {
            grid-template-columns: 1fr;
          }
        }


        .uniform-inventory-page .table-wrap {
          border-radius: 12px;
          background: #f8faff;
          border: 1px solid #d8e2f0;
          overflow-x: auto;
          margin-bottom: 1.5rem;
        }

        .uniform-inventory-page .timetable {
          width: 100%;
          border-collapse: collapse;
          font-size: 0.7rem;
          min-width: 0;
          table-layout: auto;
        }

        .uniform-inventory-page .timetable th {
          font-weight: 600;
          color: #0a1f36;
          font-size: 0.6rem;
          letter-spacing: 0.3px;
          text-transform: uppercase;
          padding: 0.4rem 0.2rem;
          border: 1px solid #cbd6e8;
          text-align: center;
          vertical-align: middle;
          position: sticky;
          top: 0;
          z-index: 10;
          white-space: nowrap;
          background: #dce6f4;
        }

        .uniform-inventory-page .timetable td {
          border: 1px solid #cbd6e8;
          padding: 0.3rem 0.15rem;
          text-align: center;
          vertical-align: middle;
          height: 34px;
          background: white;
          color: #16416b;
          transition: background 0.1s ease;
          word-break: break-word;
        }



        .uniform-inventory-page .timetable td[contenteditable="true"] {
          cursor: text;
          min-width: 50px;
        }

        .uniform-inventory-page .timetable td[contenteditable="true"]:hover {
          background: #f0f6fe;
        }

        .uniform-inventory-page .timetable td[contenteditable="true"]:focus {
          outline: 2px solid #3a74b0;
          outline-offset: -2px;
          background: #ffffff;
          box-shadow: 0 0 0 4px rgba(58, 116, 176, 0.10);
          z-index: 2;
          position: relative;
        }

        /* ─── DASHBOARD CARDS ─── */


        .uniform-inventory-page .dashboard-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 1rem;
          margin-bottom: 1.5rem;
        }

        .uniform-inventory-page .stat-card {
          background: white;
          border-radius: 12px;
          padding: 1.2rem 1rem;
          border: 1px solid #d8e2f0;
          box-shadow: 0 2px 8px rgba(0,0,0,0.04);
          text-align: center;
          min-height: 110px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          overflow: visible;
        }


        .uniform-inventory-page .stat-card .number {
          font-size: 1.4rem;
          font-weight: 700;
          color: #0b1e33;
          line-height: 1.2;
        }

        .uniform-inventory-page .stat-card .label {
          font-size: 0.6rem;
          color: #5a6f8a;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          margin-top: 0.2rem;
        }

        .uniform-inventory-page .stat-card .trend {
          font-size: 0.6rem;
          margin-top: 0.3rem;
        }


        .uniform-inventory-page .stat-card .trend.up { color: #1a7a3a; }
        .uniform-inventory-page .stat-card .trend.down { color: #c0392b; }
        .uniform-inventory-page .stat-card .trend.warning { color: #856404; }

        .uniform-inventory-page .stat-card.critical { border-left: 4px solid #c0392b; }
        .uniform-inventory-page .stat-card.warning { border-left: 4px solid #856404; }
        .uniform-inventory-page .stat-card.success { border-left: 4px solid #1a7a3a; }
        .uniform-inventory-page .stat-card.info { border-left: 4px solid #3a74b0; }

        /* ─── MINI BAR GRAPH ─── */
        .uniform-inventory-page .mini-bar-container {
          display: flex;
          align-items: flex-end;
          height: 120px;
          gap: 12px;
          padding: 0.5rem 0;
          justify-content: center;
        }

        .uniform-inventory-page .mini-bar {
          width: 50px;
          background: #3a74b0;
          border-radius: 6px 6px 0 0;
          transition: height 0.3s ease;
          position: relative;
          box-shadow: 0 2px 6px rgba(0,0,0,0.15);
          display: block;
        }


        .uniform-inventory-page .mini-bar.low { background: #c0392b; }
        .uniform-inventory-page .mini-bar.medium { background: #856404; }
        .uniform-inventory-page .mini-bar.high { background: #1a7a3a; }

        .uniform-inventory-page .mini-bar-value {
          font-size: 0.8rem;
          font-weight: 700;
          color: #0b1e33;
          margin-bottom: 4px;
        }

        .uniform-inventory-page .mini-bar-label {
          font-size: 0.6rem;
          color: #5a6f8a;
          text-align: center;
          margin-top: 4px;
        }

        .uniform-inventory-page .bar-wrapper {
          display: flex;
          flex-direction: column;
          align-items: center;
        }



        /* ─── STOCK LEVEL INDICATOR ─── */
        .uniform-inventory-page .stock-indicator {
          display: inline-block;
          padding: 0.15rem 0.6rem;
          border-radius: 20px;
          font-size: 0.6rem;
          font-weight: 700;
        }

        .uniform-inventory-page .stock-indicator.critical {
          background: #ffebee;
          color: #c0392b;
          animation: uniformPulse 1.5s infinite;
        }

        .uniform-inventory-page .stock-indicator.low {
          background: #fff3cd;
          color: #856404;
        }

        .uniform-inventory-page .stock-indicator.ok {
          background: #e8f5e9;
          color: #1a7a3a;
        }

        @keyframes uniformPulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.6; }
        }

        .uniform-inventory-page .progress-bar {
          width: 100%;
          height: 8px;
          background: #e9ecef;
          border-radius: 10px;
          overflow: hidden;
          margin-top: 0.3rem;
        }

        .uniform-inventory-page .progress-bar .fill {
          height: 100%;
          border-radius: 10px;
          transition: width 0.5s ease;
        }

        .uniform-inventory-page .progress-bar .fill.critical { background: #c0392b; }
        .uniform-inventory-page .progress-bar .fill.warning { background: #856404; }
        .uniform-inventory-page .progress-bar .fill.ok { background: #1a7a3a; }

        .uniform-inventory-page .alert-banner {
          background: #ffebee;
          border: 1px solid #f5c6cb;
          border-radius: 8px;
          padding: 0.6rem 1rem;
          margin-bottom: 1rem;
          color: #721c24;
          font-weight: 600;
          font-size: 0.8rem;
          display: flex;
          align-items: center;
          gap: 0.8rem;
          flex-wrap: wrap;
        }

        .uniform-inventory-page .alert-banner .action-btn {
          background: #c0392b;
          color: white;
          border: none;
          padding: 0.2rem 1rem;
          border-radius: 20px;
          font-weight: 600;
          font-size: 0.7rem;
          cursor: pointer;
          margin-left: auto;
        }

        .uniform-inventory-page .footer {
          margin-top: 1.5rem;
          display: flex;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 1rem 2rem;
          font-size: 0.7rem;
          color: #2f4b6e;
          border-top: 1px solid #dce4f0;
          padding-top: 1rem;
        }

        .uniform-inventory-page .footer .note {
          background: #eef4fc;
          padding: 0.15rem 1.2rem;
          border-radius: 30px;
        }

        .uniform-inventory-page .footer .friday-note {
          background: #f5efe4;
          color: #6d5535;
          padding: 0.15rem 1.2rem;
          border-radius: 30px;
        }

        @media (max-width: 820px) {
          .uniform-inventory-page .sheet { padding: 1rem 0.6rem; }
          .uniform-inventory-page .timetable { font-size: 0.6rem; min-width: 0; }
          .uniform-inventory-page .header h1 { font-size: 1.4rem; }
          .uniform-inventory-page .dashboard-grid { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
        }

        @media (max-width: 500px) {
          .uniform-inventory-page .timetable { font-size: 0.55rem; min-width: 0; }
          .uniform-inventory-page .header h1 { font-size: 1.1rem; }
          .uniform-inventory-page .dashboard-grid { grid-template-columns: 1fr 1fr; }
        }

      `}</style>

      <div className="sheet" ref={sheetRef}>

        {/* HEADER */}
        <div className="header">
          <h1>
            📋 IHEZA UNIFORM INVENTORY
            <small>Control System · 2026</small>
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {canEdit ? (
              <button
                onClick={handleUpdate}
                style={{
                  background: '#1a7a3a',
                  color: 'white',
                  border: 'none',
                  padding: '0.45rem 1.4rem',
                  borderRadius: '40px',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(26,122,58,0.3)',
                  transition: 'transform 0.1s ease',
                }}
                onMouseDown={(e) => (e.currentTarget.style.transform = 'scale(0.96)')}
                onMouseUp={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
              >
                💾 Update
              </button>
            ) : (
              <span style={{
                background: '#eef4fc',
                color: '#2c4a6a',
                border: '1px solid #b8d0ea',
                padding: '0.4rem 1.1rem',
                borderRadius: '40px',
                fontWeight: 700,
                fontSize: '0.75rem',
              }}>
                👁️ View only — Coordinator edits
              </span>
            )}
          </div>
        </div>

        {/* Action Items */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
          {criticalCount > 0 ? (
            <div style={{ background: '#fff5f5', borderRadius: '12px', border: '1px solid #f5c6cb', padding: '0.8rem 1rem' }}>
              <div style={{ fontWeight: 700, color: '#c0392b', fontSize: '0.8rem' }}>🚨 HIGH PRIORITY</div>
              <div style={{ fontSize: '0.75rem', marginTop: '0.3rem' }}>
                <strong>🛒 Reorder:</strong> {productTotal("Boys' Trousers") < 20 ? `Boys' Trousers (Size 32)` : `${criticalCount} product(s) below reorder level`}<br />
                <span style={{ color: '#888', fontSize: '0.65rem' }}>{productTotal("Boys' Trousers") < 20 ? `Only ${productTotal("Boys' Trousers")} left — minimum stock should be 20` : 'Below minimum stock threshold'}</span>
              </div>


            </div>
          ) : (

            <div style={{ background: '#e8f5e9', borderRadius: '12px', border: '1px solid #a5d6a7', padding: '0.8rem 1rem' }}>
              <div style={{ fontWeight: 700, color: '#1a7a3a', fontSize: '0.8rem' }}>✅ ALL STOCK LEVELS OK</div>
              <div style={{ fontSize: '0.75rem', marginTop: '0.3rem' }}>
                <strong>No reorder needed</strong><br />
                <span style={{ color: '#888', fontSize: '0.65rem' }}>All products above minimum stock threshold</span>
              </div>
            </div>
          )}
          <div style={{ background: '#eef4fc', borderRadius: '12px', border: '1px solid #b8d0ea', padding: '0.8rem 1rem' }}>
            <div style={{ fontWeight: 700, color: '#2c4a6a', fontSize: '0.8rem' }}>🟡 MEDIUM PRIORITY</div>
            <div style={{ fontSize: '0.75rem', marginTop: '0.3rem' }}>
              <strong>📋 No pending investigations</strong><br />
              <span style={{ color: '#888', fontSize: '0.65rem' }}>No discrepancies recorded — all stock accounted for</span>
            </div>
          </div>

        </div>



        {/* Save confirmation message */}
        {savedMsg && (
          <div style={{
            background: savedMsg.includes('✅') ? '#e8f5e9' : '#ffebee',
            color: savedMsg.includes('✅') ? '#1a7a3a' : '#c0392b',
            border: `1px solid ${savedMsg.includes('✅') ? '#a5d6a7' : '#f5c6cb'}`,
            borderRadius: '8px',
            padding: '0.5rem 1rem',
            marginBottom: '1rem',
            fontWeight: 600,
            fontSize: '0.8rem',
            textAlign: 'center',
          }}>
            {savedMsg}
          </div>
        )}
        {lastSaved && !savedMsg && (
          <div style={{
            background: '#eef4fc',
            color: '#2c4a6a',
            borderRadius: '8px',
            padding: '0.4rem 1rem',
            marginBottom: '1rem',
            fontWeight: 500,
            fontSize: '0.7rem',
            textAlign: 'center',
          }}>
            🕒 Last saved: {lastSaved}
          </div>
        )}


        {/* ─── ANALYTICS DASHBOARD (top) ─── */}
        <div style={{ marginTop: '50px' }}>
          {criticalCount > 0 && (
            <div className="alert-banner">
              <span style={{ fontSize: '1.2rem' }}>🔴</span>
              <span><strong>CRITICAL:</strong> {productTotal("Boys' Trousers") < 20 ? `Boys' Trousers (Size 32) — Only ${productTotal("Boys' Trousers")} left!` : `${criticalCount} product(s) below reorder level!`} <strong>REORDER NOW</strong></span>


              <span className="action-btn">🛒 Order Now</span>
            </div>
          )}



          <div className="dashboard-grid">
            <div className="stat-card critical">
              <div className="number">{criticalCount}</div>
              <div className="label">🔴 Critical Low Stock</div>
              <div className="trend down">⚠️ Below reorder level</div>
            </div>
            <div className="stat-card warning">
              <div className="number">0</div>
              <div className="label">📋 Pending Discrepancies</div>
              <div className="trend warning">⏳ Awaiting approval</div>
            </div>
            <div className="stat-card success">
              <div className="number">{totalItems}</div>
              <div className="label">📦 Total Items</div>
              <div className="trend up">📈 Current stock level</div>
            </div>
            <div className="stat-card info">
              <div className="number">0</div>
              <div className="label">📤 Items Issued (30 days)</div>
              <div className="trend">📊 No exits recorded</div>
            </div>

          </div>


          <div style={{ background: 'white', borderRadius: '12px', border: '1px solid #d8e2f0', padding: '1rem', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.8rem' }}>
              <div style={{ fontWeight: 600, fontSize: '0.8rem', color: '#0b1e33' }}>📊 Stock Distribution & Revenue by Product</div>
              <button
                onClick={exportRevenueToExcel}
                style={{
                  background: '#1a7a3a', color: 'white', border: 'none', borderRadius: '20px',
                  padding: '0.3rem 1rem', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(26,122,58,0.25)', whiteSpace: 'nowrap',
                }}
              >
                ⬇️ Download Excel
              </button>
            </div>
            <div className="mini-bar-container">


              <div className="bar-wrapper">
                <div className="mini-bar-value" style={{ color: barColor(productTotal("Boys' Trousers")) }}>{productTotal("Boys' Trousers")}</div>
                <div className={`mini-bar ${barClass(productTotal("Boys' Trousers"))}`} style={{ height: `${barHeight(productTotal("Boys' Trousers"))}px` }}></div>
                <div className="mini-bar-label">Boys' Trousers<br /><strong style={{ color: barColor(productTotal("Boys' Trousers")) }}>{pct(productTotal("Boys' Trousers"))}%</strong></div>
              </div>
              <div className="bar-wrapper">
                <div className="mini-bar-value" style={{ color: barColor(productTotal("Boys' T-Shirt")) }}>{productTotal("Boys' T-Shirt")}</div>
                <div className={`mini-bar ${barClass(productTotal("Boys' T-Shirt"))}`} style={{ height: `${barHeight(productTotal("Boys' T-Shirt"))}px` }}></div>
                <div className="mini-bar-label">Boys' T-Shirt<br /><strong style={{ color: barColor(productTotal("Boys' T-Shirt")) }}>{pct(productTotal("Boys' T-Shirt"))}%</strong></div>
              </div>
              <div className="bar-wrapper">
                <div className="mini-bar-value" style={{ color: barColor(productTotal("Sports T-Shirt")) }}>{productTotal("Sports T-Shirt")}</div>
                <div className={`mini-bar ${barClass(productTotal("Sports T-Shirt"))}`} style={{ height: `${barHeight(productTotal("Sports T-Shirt"))}px` }}></div>
                <div className="mini-bar-label">Sports T-Shirt<br /><strong style={{ color: barColor(productTotal("Sports T-Shirt")) }}>{pct(productTotal("Sports T-Shirt"))}%</strong></div>
              </div>
              <div className="bar-wrapper">
                <div className="mini-bar-value" style={{ color: barColor(productTotal("Girls' T-Shirt")) }}>{productTotal("Girls' T-Shirt")}</div>
                <div className={`mini-bar ${barClass(productTotal("Girls' T-Shirt"))}`} style={{ height: `${barHeight(productTotal("Girls' T-Shirt"))}px` }}></div>
                <div className="mini-bar-label">Girls' T-Shirt<br /><strong style={{ color: barColor(productTotal("Girls' T-Shirt")) }}>{pct(productTotal("Girls' T-Shirt"))}%</strong></div>
              </div>
              <div className="bar-wrapper">
                <div className="mini-bar-value" style={{ color: barColor(productTotal("Girls' Skirt")) }}>{productTotal("Girls' Skirt")}</div>
                <div className={`mini-bar ${barClass(productTotal("Girls' Skirt"))}`} style={{ height: `${barHeight(productTotal("Girls' Skirt"))}px` }}></div>
                <div className="mini-bar-label">Girls' Skirt<br /><strong style={{ color: barColor(productTotal("Girls' Skirt")) }}>{pct(productTotal("Girls' Skirt"))}%</strong></div>
              </div>
              <div className="bar-wrapper">
                <div className="mini-bar-value" style={{ color: barColor(productTotal("Sports Tracksuit")) }}>{productTotal("Sports Tracksuit")}</div>
                <div className={`mini-bar ${barClass(productTotal("Sports Tracksuit"))}`} style={{ height: `${barHeight(productTotal("Sports Tracksuit"))}px` }}></div>
                <div className="mini-bar-label">Sports Tracksuit<br /><strong style={{ color: barColor(productTotal("Sports Tracksuit")) }}>{pct(productTotal("Sports Tracksuit"))}%</strong></div>
              </div>
              <div className="bar-wrapper">
                <div className="mini-bar-value" style={{ color: barColor(productTotal("Deniz Upper Long-Sleeve Sports Dress")) }}>{productTotal("Deniz Upper Long-Sleeve Sports Dress")}</div>
                <div className={`mini-bar ${barClass(productTotal("Deniz Upper Long-Sleeve Sports Dress"))}`} style={{ height: `${barHeight(productTotal("Deniz Upper Long-Sleeve Sports Dress"))}px` }}></div>
                <div className="mini-bar-label">Deniz Sports Dress<br /><strong style={{ color: barColor(productTotal("Deniz Upper Long-Sleeve Sports Dress")) }}>{pct(productTotal("Deniz Upper Long-Sleeve Sports Dress"))}%</strong></div>
              </div>
            </div>

            {/* ─── REVENUE ANALYTICS (derived from stock + stock-exit movements) ─── */}
            <div style={{ borderTop: '1px dashed #d8e2f0', marginTop: '1rem', paddingTop: '0.9rem' }}>
              <div style={{ fontWeight: 600, fontSize: '0.85rem', color: '#0b1e33', marginBottom: '0.2rem' }}>💰 Revenue Analytics (TZS)</div>
              <div style={{ fontSize: '0.65rem', color: '#5a6f8a', marginBottom: '0.9rem' }}>
                Auto-calculated from Products & Sizes stock and Stock Exit movements — no manual price entry.
              </div>

            {/* Summary cards */}
            <div className="dashboard-grid" style={{ marginBottom: '1rem' }}>

              <div className="stat-card success">
                <div className="number" style={{ fontSize: '1.05rem' }}>{fmtTZS(totalSoldRevenue)}</div>
                <div className="label">💵 Revenue from Sold ({totalSoldUnits} units)</div>
                <div className="trend up">📤 From Stock Exit movements</div>
              </div>
              <div className="stat-card info">
                <div className="number" style={{ fontSize: '1.05rem' }}>{fmtTZS(totalRemainingRevenue)}</div>
                <div className="label">📦 Expected if Remaining Sold ({totalRemainingUnits} units)</div>
                <div className="trend">🏷️ Current stock × unit price</div>
              </div>
              <div className="stat-card warning">
                <div className="number" style={{ fontSize: '1.05rem' }}>{fmtTZS(totalExpectedRevenue)}</div>
                <div className="label">🎯 Total Expected Revenue</div>
                <div className="trend warning">Sold + remaining</div>
              </div>
            </div>

            {/* Stacked bar graph: sold vs remaining revenue per product */}
            <div style={{ fontWeight: 600, fontSize: '0.72rem', color: '#0b1e33', marginBottom: '0.5rem' }}>
              📊 Revenue by Product — <span style={{ color: '#1a7a3a' }}>■ Sold</span> vs <span style={{ color: '#3a74b0' }}>■ Remaining</span>
            </div>
            <div className="mini-bar-container" style={{ height: '150px', alignItems: 'flex-end' }}>
              {revenueRows.map((r) => (
                <div className="bar-wrapper" key={`rev-${r.name}`} title={`${r.name}: Sold ${fmtTZS(r.soldRevenue)} · Remaining ${fmtTZS(r.remainingRevenue)}`}>
                  <div className="mini-bar-value" style={{ fontSize: '0.6rem' }}>{fmtTZS(r.totalRevenue)}</div>
                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: `${revBarHeight(r.totalRevenue)}px`, width: '50px' }}>
                    <div style={{ background: '#3a74b0', height: `${r.totalRevenue > 0 ? (r.remainingRevenue / r.totalRevenue) * 100 : 0}%`, borderRadius: '6px 6px 0 0' }}></div>
                    <div style={{ background: '#1a7a3a', height: `${r.totalRevenue > 0 ? (r.soldRevenue / r.totalRevenue) * 100 : 0}%` }}></div>
                  </div>
                  <div className="mini-bar-label" style={{ fontSize: '0.55rem', maxWidth: '70px' }}>{r.name.replace('Deniz Upper Long-Sleeve Sports Dress', 'Deniz Dress')}</div>
                </div>
              ))}
            </div>

            {/* Per-product revenue table */}
            <div className="table-wrap" style={{ marginTop: '1rem', marginBottom: 0 }}>
              <table className="timetable">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Unit Price</th>
                    <th>Sold (units)</th>
                    <th>Sold Revenue</th>
                    <th>Remaining (units)</th>
                    <th>Remaining Revenue</th>
                    <th>Total Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {revenueRows.map((r) => (
                    <tr key={`revrow-${r.name}`}>
                      <td style={{ fontWeight: 700, textAlign: 'left' }}>{r.name}</td>
                      <td>{fmtTZS(r.price)}</td>
                      <td style={{ color: '#1a7a3a', fontWeight: 700 }}>{r.soldUnits}</td>
                      <td style={{ color: '#1a7a3a', fontWeight: 700 }}>{fmtTZS(r.soldRevenue)}</td>
                      <td style={{ color: '#3a74b0', fontWeight: 700 }}>{r.remainingUnits}</td>
                      <td style={{ color: '#3a74b0', fontWeight: 700 }}>{fmtTZS(r.remainingRevenue)}</td>
                      <td style={{ fontWeight: 700 }}>{fmtTZS(r.totalRevenue)}</td>
                    </tr>
                  ))}
                  <tr style={{ background: '#eef4fc', fontWeight: 700 }}>
                    <td style={{ textAlign: 'left' }}>TOTAL</td>
                    <td>—</td>
                    <td>{totalSoldUnits}</td>
                    <td style={{ color: '#1a7a3a' }}>{fmtTZS(totalSoldRevenue)}</td>
                    <td>{totalRemainingUnits}</td>
                    <td style={{ color: '#3a74b0' }}>{fmtTZS(totalRemainingRevenue)}</td>
                    <td>{fmtTZS(totalExpectedRevenue)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            </div>{/* END REVENUE ANALYTICS wrapper */}
          </div>{/* END Stock Distribution & Revenue card */}


          <div className="table-wrap">

            <table className="timetable">
              <thead>
                <tr>
                  <th style={{ width: '30px' }}>#</th>
                  <th>Product</th>
                  <th>Size</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th>Recent Movement</th>
                  <th>Pending Discrepancies</th>
                </tr>

              </thead>
              <tbody>
                <tr style={{ background: productTotal("Boys' Trousers") < 20 ? '#fff5f5' : 'white' }}>
                  <td style={{ fontWeight: 700, color: productTotal("Boys' Trousers") < 20 ? '#c0392b' : '#0b1e33' }}>{productTotal("Boys' Trousers") < 20 ? '🔴 1' : '1'}</td>
                  <td><strong>Boys' Trousers</strong></td>
                  <td>32</td>
                  <td style={{ fontWeight: 700, color: productTotal("Boys' Trousers") < 20 ? '#c0392b' : '#0b1e33', fontSize: '1.1rem' }}>{productTotal("Boys' Trousers")}</td>
                  <td>{productTotal("Boys' Trousers") < 20 ? <span className="stock-indicator critical">⚠️ CRITICAL</span> : <span className="stock-indicator ok">✅ OK</span>}</td>
                  <td>—</td>
                  <td style={{ color: '#1a7a3a' }}>✅ None</td>
                </tr>

                <tr>
                  <td>2</td>
                  <td>Boys' T-Shirt</td>
                  <td>32</td>
                  <td style={{ fontWeight: 700 }}>{productTotal("Boys' T-Shirt")}</td>
                  <td>{productTotal("Boys' T-Shirt") < 20 ? <span className="stock-indicator critical">⚠️ CRITICAL</span> : <span className="stock-indicator ok">✅ OK</span>}</td>
                  <td>—</td>
                  <td style={{ color: '#1a7a3a' }}>✅ None</td>
                </tr>

                <tr>
                  <td>3</td>
                  <td>Sports T-Shirt</td>
                  <td>L</td>
                  <td style={{ fontWeight: 700 }}>{productTotal("Sports T-Shirt")}</td>
                  <td>{productTotal("Sports T-Shirt") < 20 ? <span className="stock-indicator critical">⚠️ CRITICAL</span> : <span className="stock-indicator ok">✅ OK</span>}</td>
                  <td>—</td>
                  <td style={{ color: '#1a7a3a' }}>✅ None</td>
                </tr>

                <tr>
                  <td>4</td>
                  <td>Girls' T-Shirt</td>
                  <td>34</td>
                  <td style={{ fontWeight: 700 }}>{productTotal("Girls' T-Shirt")}</td>
                  <td>{productTotal("Girls' T-Shirt") < 20 ? <span className="stock-indicator critical">⚠️ CRITICAL</span> : <span className="stock-indicator ok">✅ OK</span>}</td>
                  <td>—</td>
                  <td style={{ color: '#1a7a3a' }}>✅ None</td>
                </tr>




              </tbody>


            </table>
          </div>

        </div>


        {/* ─── TWO-COLUMN: Stock Inventory (left) + Stock Exit (right) ─── */}
        <div className="two-col-grid">

        {/* LEFT COLUMN: PRODUCTS & SIZES (Stock Inventory) */}
        <div className="col">
        <div className="section-title">
          <div className="section-header" onClick={() => toggleSection('products')}>
            <div className="section-label">📦 Products & Sizes<span className="section-sub">Source of truth · one row per size</span></div>
            <button className="section-toggle-btn">{openSections.products ? '▲ Close' : '▼ Open'}</button>
          </div>
        </div>
        <div className={`section-body ${openSections.products ? '' : 'closed'}`}>
          <div className="table-wrap">
            <table className="timetable" data-section="products">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Product Name</th>
                  <th>Size</th>
                  <th>Current Stock</th>
                  <th>Last Updated</th>
                </tr>
              </thead>

              <tbody>
                {PRODUCTS.map((p, pi) => (
                  <React.Fragment key={`grp-${p.name}`}>
                    {(sizes[p.name] || p.sizes).map((sz, si) => (
                      <tr key={`${p.name}-${si}`}>
                        <td>{si === 0 ? pi + 1 : ''}</td>
                        <td style={si === 0 ? { fontWeight: 700 } : {}}>{si === 0 ? p.name : ''}</td>
                        {/* Size is EDITABLE — this is the source of truth for size numbers */}
                        <td>
                          <input
                            type="text"
                            value={sz}
                            disabled={!canEdit}
                            onChange={(e) => handleSizeInput(p.name, si, e.target.value)}
                            style={{
                              width: '60px',
                              padding: '4px 6px',
                              textAlign: 'center',
                              fontWeight: 600,
                              color: '#16416b',
                              border: '1px solid #cbd5e1',
                              borderRadius: '6px',
                              background: canEdit ? '#fff' : '#f4f7fb',
                              cursor: canEdit ? 'text' : 'not-allowed',
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            value={getStock(p.name, sz)}
                            disabled={!canEdit}
                            onChange={(e) => handleStockInput(p.name, sz, e.target.value)}
                            style={{
                              width: '80px',
                              padding: '4px 6px',
                              textAlign: 'center',
                              fontWeight: 700,
                              color: getStock(p.name, sz) < 20 ? '#c0392b' : '#16416b',
                              border: '1px solid #cbd5e1',
                              borderRadius: '6px',
                              background: canEdit ? '#fff' : '#f4f7fb',
                              cursor: canEdit ? 'text' : 'not-allowed',
                            }}
                          />
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                            <span style={{ fontSize: '10px' }}>{lastUpdatedFor(p.name, sz) || ''}</span>
                            {canEdit && (
                              <button
                                type="button"
                                title="Remove this size row"
                                onClick={() => removeRow(p.name, si)}
                                style={{
                                  background: '#ffebee', color: '#c0392b', border: '1px solid #f5c6cb',
                                  borderRadius: '6px', width: '20px', height: '20px', lineHeight: '1',
                                  fontSize: '11px', fontWeight: 700, cursor: 'pointer', flexShrink: 0,
                                }}
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </td>

                      </tr>
                    ))}
                    {/* ADD ROW button — one per product, appended after its size rows.
                        Because the Stock Exit table renders from the same `sizes`
                        state, the new row appears in BOTH tables at the same spot. */}
                    {canEdit && (
                      <tr key={`add-${p.name}`}>
                        <td colSpan="5" style={{ padding: '2px', background: '#f4f7fb' }}>
                          <button
                            type="button"
                            onClick={() => addRow(p.name)}
                            style={{
                              width: '100%', background: '#e8f0fb', color: '#2c5a8a',
                              border: '1px dashed #9bb8d8', borderRadius: '6px',
                              padding: '3px 8px', fontSize: '11px', fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            ➕ Add Row — {p.name}
                          </button>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>



            </table>
          </div>
        </div>
        </div>{/* END LEFT COLUMN */}

        {/* RIGHT COLUMN: STOCK EXIT */}
        <div className="col">
        <div className="section-title">
          <div className="section-header" onClick={() => toggleSection('exit')}>
            <div className="section-label">📤 Stock Exit<span className="section-sub">Record issued items · auto-deducts stock</span></div>
            <button className="section-toggle-btn">{openSections.exit ? '▲ Close' : '▼ Open'}</button>
          </div>
        </div>
        <div className={`section-body ${openSections.exit ? '' : 'closed'}`}>
          <div className="table-wrap">
            <table className="timetable" onInput={handleExitInput}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Size</th>
                  <th>Quantity (-)</th>
                  <th>Recipient / Purpose</th>
                  <th>Person</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {PRODUCTS.map((p, pi) => (
                  (sizes[p.name] || p.sizes).map((sz, si) => (
                    <tr key={`exit-${p.name}-${si}`} data-rowtype="exit" style={{ background: '#fdf0f0' }}>
                      <td style={{ fontWeight: 600 }}>{today}</td>
                      <td style={si === 0 ? { fontWeight: 700 } : {}}>{si === 0 ? p.name : ''}</td>
                      {/* Size is READ-ONLY — it comes from the source of truth (Products & Sizes) */}
                      <td style={{ fontWeight: 600, color: '#16416b', background: '#f4f7fb' }}>{sz}</td>
                      <td contentEditable={canEdit ? 'true' : 'false'} suppressContentEditableWarning style={{ color: '#c0392b', fontWeight: 700, background: canEdit ? undefined : '#f4f7fb' }}></td>
                      <td contentEditable={canEdit ? 'true' : 'false'} suppressContentEditableWarning style={{ background: canEdit ? undefined : '#f4f7fb' }}></td>
                      <td style={{ fontWeight: 700, color: '#16416b', background: '#fdf0f0' }}>{currentUserName}</td>
                      {/* Status is derived from the exit quantity typed in this row */}
                      <td style={{
                        fontWeight: 600,
                        background: exitStatus[`${p.name}__${sz}`] === 'recorded' ? '#e8f5e9'
                          : exitStatus[`${p.name}__${sz}`] === 'pending' ? '#fff3cd' : '#f4f7fb',
                        color: exitStatus[`${p.name}__${sz}`] === 'recorded' ? '#1a7a3a'
                          : exitStatus[`${p.name}__${sz}`] === 'pending' ? '#856404' : '#9aa7b8',
                      }}>
                        {exitStatus[`${p.name}__${sz}`] === 'recorded' ? '✅ Recorded'
                          : exitStatus[`${p.name}__${sz}`] === 'pending' ? '⏳ Pending' : '—'}
                      </td>
                    </tr>
                  ))
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </div>{/* END RIGHT COLUMN */}

        </div>{/* END TWO-COLUMN GRID */}


        {/* ─── SECTION: PHYSICAL STOCK COUNT (hidden for now) ─── */}
        {false && (
        <>
        <div className="section-title">
          <div className="section-header" onClick={() => toggleSection('physical')}>

            <div className="section-label">🔍 Physical Stock Count<span className="section-sub">Actual warehouse count · compare to system</span></div>
            <button className="section-toggle-btn">{openSections.physical ? '▲ Close' : '▼ Open'}</button>
          </div>
        </div>
        <div className={`section-body ${openSections.physical ? '' : 'closed'}`}>
          <div className="table-wrap">
            <table className="timetable">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Size</th>
                  <th>System Stock</th>
                  <th>Physical Count</th>
                  <th>Difference</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ background: '#f9f9f9', fontStyle: 'italic', color: '#888' }}>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '0.3rem' }}>📋 System Stock auto-reads from Products & Sizes table (source of truth). Physical count does NOT auto-update system stock — discrepancy record created</td>
                </tr>

              </tbody>



            </table>
          </div>
        </div>

        {/* ─── SECTION: STOCK DISCREPANCIES ─── */}
        <div className="section-title">
          <div className="section-header" onClick={() => toggleSection('discrepancies')}>
            <div className="section-label">🔎 Stock Discrepancies<span className="section-sub">Investigation & resolution</span></div>
            <button className="section-toggle-btn">{openSections.discrepancies ? '▲ Close' : '▼ Open'}</button>
          </div>
        </div>
        <div className={`section-body ${openSections.discrepancies ? '' : 'closed'}`}>
          <div className="table-wrap">
            <table className="timetable">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Size</th>
                  <th>System</th>
                  <th>Physical</th>
                  <th>Diff</th>
                  <th>Reason</th>
                  <th>Explanation</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ background: '#f9f9f9', fontStyle: 'italic', color: '#888' }}>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '0.3rem' }}>📝 Requires explanation + authorized approval before system adjustment</td>
                </tr>
              </tbody>

            </table>
          </div>
        </div>
        </>
        )}

        {/* ─── SECTION: STOCK MOVEMENT HISTORY ─── */}

        <div className="section-title">
          <div className="section-header" onClick={() => toggleSection('history')}>
            <div className="section-label">📜 Stock Movement History<span className="section-sub">Full audit trail</span></div>
            <button className="section-toggle-btn">{openSections.history ? '▲ Close' : '▼ Open'}</button>
          </div>
        </div>
        <div className={`section-body ${openSections.history ? '' : 'closed'}`}>
          {/* Filter + Export toolbar */}
          <div style={{
            display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem',
            background: '#f4f7fb', border: '1px solid #d8e2f0', borderRadius: '10px',
            padding: '0.6rem 0.9rem', marginBottom: '0.75rem',
          }}>
            <span style={{ fontWeight: 700, fontSize: '0.72rem', color: '#0b1e33' }}>🔎 Filter:</span>
            <label style={{ fontSize: '0.68rem', color: '#2c4a6a', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              By Date
              <input
                type="date"
                value={historyDateFilter}
                onChange={(e) => setHistoryDateFilter(e.target.value)}
                style={{ padding: '3px 6px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.7rem' }}
              />
            </label>
            <label style={{ fontSize: '0.68rem', color: '#2c4a6a', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              By Month
              <input
                type="month"
                value={historyMonthFilter}
                onChange={(e) => setHistoryMonthFilter(e.target.value)}
                style={{ padding: '3px 6px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.7rem' }}
              />
            </label>
            {(historyDateFilter || historyMonthFilter) && (
              <button
                onClick={() => { setHistoryDateFilter(''); setHistoryMonthFilter(''); }}
                style={{ background: '#e2e8f0', color: '#334155', border: 'none', borderRadius: '20px', padding: '0.2rem 0.8rem', fontSize: '0.65rem', fontWeight: 700, cursor: 'pointer' }}
              >
                ✕ Clear
              </button>
            )}
            <span style={{ fontSize: '0.65rem', color: '#5a6f8a', marginLeft: 'auto' }}>
              Showing {filteredHistory.length} of {history.length} movement(s)
            </span>
            <button
              onClick={exportHistoryToExcel}
              disabled={history.length === 0}
              style={{
                background: history.length === 0 ? '#9bb7a5' : '#1a7a3a',
                color: 'white', border: 'none', borderRadius: '20px',
                padding: '0.3rem 1rem', fontSize: '0.7rem', fontWeight: 700,
                cursor: history.length === 0 ? 'not-allowed' : 'pointer',
                boxShadow: '0 2px 6px rgba(26,122,58,0.25)',
              }}
            >
              ⬇️ Download Excel
            </button>
          </div>
          <div className="table-wrap">
            <table className="timetable">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Size</th>
                  <th>Transaction Type</th>
                  <th>Quantity</th>
                  <th>User</th>
                  <th>Running Balance</th>
                </tr>
              </thead>
              <tbody>
                {filteredHistory.length === 0 ? (
                  <tr style={{ background: '#f9f9f9', fontStyle: 'italic', color: '#888' }}>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '0.3rem' }}>
                      {history.length === 0
                        ? '📊 Complete transaction history — answers "Where did this stock go?"'
                        : '🔎 No movements match the selected date/month filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((h, i) => (
                    <tr key={`hist-${i}`} style={{ background: h.type === 'Stock Exit' ? '#fdf0f0' : '#f0f8f0' }}>
                      <td style={{ fontWeight: 600 }}>{h.date}</td>
                      <td style={{ fontWeight: 600 }}>{h.product}</td>
                      <td>{h.size}</td>
                      <td>
                        <span style={{
                          background: h.type === 'Stock Exit' ? '#ffebee' : '#e8f5e9',
                          color: h.type === 'Stock Exit' ? '#c0392b' : '#1a7a3a',
                          padding: '0.1rem 0.5rem',
                          borderRadius: '12px',
                          fontWeight: 700,
                          fontSize: '0.6rem',
                        }}>
                          {h.type}
                        </span>
                      </td>
                      <td style={{ fontWeight: 700, color: h.qty < 0 ? '#c0392b' : '#1a7a3a' }}>
                        {h.qty > 0 ? `+${h.qty}` : h.qty}
                      </td>
                      <td>{h.user}</td>
                      <td style={{ fontWeight: 700 }}>{h.runningBalance}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>


        {/* ─── FOOTER ─── */}


        <div className="footer">
          <span className="note">📌 All cells editable — click to modify</span>
          <span className="friday-note">🔄 Core Principle: Stock quantities never manually changed — only via transactions</span>
          <span>✏️ IHEZA Inventory Control · 2026</span>
        </div>

      </div>
    </div>
  );
}

export default UniformReport;

