import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const escapeHTML = (value) => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
};

const toNum = (val) => {
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : 0;
};

const formatCustomerTypeLabel = (rawType) => {
  const t = (rawType || 'regular').toString().trim().toLowerCase();
  if (t === 'internal') return 'INTERNAL';
  if (t === 'external') return 'REGULAR';
  return t.toUpperCase();
};

const normalizeBillPayload = (data = {}) => {
  const shop = {
    name: data.shopDetails?.name || 'Lucky Aquarium',
    address: data.shopDetails?.address || '',
    city: data.shopDetails?.city || '',
    phone: data.shopDetails?.phone || '',
    gst: data.shopDetails?.gst || '',
  };

  const items = Array.isArray(data.items)
    ? data.items.map((it) => {
        const sellPrice = toNum(it.sellPrice ?? it.sell_price ?? it.price);
        const quantity = parseInt(it.quantity ?? it.qty ?? 0, 10) || 0;
        const discPercent = toNum(it.discPercent ?? it.disc_percent);
        const discAmt = toNum(it.discAmt ?? it.disc_amt);
        const total = toNum(it.total ?? (sellPrice * quantity - discAmt));
        return {
          name: it.name || it.productName || it.product_name || 'Unknown',
          model: it.model || it.productModel || it.product_model || '',
          sellPrice,
          quantity,
          discPercent,
          discAmt,
          total,
        };
      })
    : [];

  const hasProductDiscount = items.some(
    (it) => it.discPercent > 0 || it.discAmt > 0
  );

  const productDiscountFromItems = items.reduce((s, it) => s + it.discAmt, 0);
  const grossFromItems = items.reduce(
    (s, it) => s + it.sellPrice * it.quantity,
    0
  );
  const subtotalFromItems = items.reduce((s, it) => s + it.total, 0);

  const subtotal =
    data.summary?.subtotal !== undefined
      ? toNum(data.summary.subtotal)
      : subtotalFromItems;
  const productDiscountTotal =
    data.summary?.productDiscountTotal !== undefined
      ? toNum(data.summary.productDiscountTotal)
      : productDiscountFromItems;
  const grossSubtotal =
    data.summary?.grossSubtotal !== undefined
      ? toNum(data.summary.grossSubtotal)
      : items.length > 0
      ? grossFromItems
      : subtotal + productDiscountTotal;

  const discountValue = toNum(data.summary?.discountValue);
  const discountType = data.summary?.discountType || 'amount';
  const discountAmount = toNum(data.summary?.discountAmount);
  const taxValue = toNum(data.summary?.taxValue);
  const taxType = data.summary?.taxType || 'percentage';
  const taxAmount = toNum(data.summary?.taxAmount);
  const total = toNum(data.summary?.total);

  const paidAmount = toNum(data.payment?.paidAmount);
  const changeAmount =
    data.payment?.changeAmount !== undefined
      ? toNum(data.payment.changeAmount)
      : Math.max(0, paidAmount - total);
  const dueAmount =
    data.payment?.dueAmount !== undefined
      ? toNum(data.payment.dueAmount)
      : Math.max(0, total - paidAmount);

  const rawCustomerType = (data.customer?.type || 'regular').toLowerCase();
  const isInternal = rawCustomerType === 'internal';

  return {
    shop,
    billNumber: data.billNumber || 'N/A',
    dateStr: data.dateStr || '',
    timeStr: data.timeStr || '',
    customer: {
      name: data.customer?.name || 'Walk-in Customer',
      phone: data.customer?.phone || '',
      email: data.customer?.email || '',
      address: data.customer?.address || '',
      gst: data.customer?.gst || '',
      typeLabel: formatCustomerTypeLabel(rawCustomerType),
      isInternal,
    },
    vehicle: {
      name: data.vehicle?.name || '',
      number: data.vehicle?.number || '',
    },
    items,
    hasProductDiscount,
    summary: {
      grossSubtotal,
      productDiscountTotal,
      subtotal,
      discountValue,
      discountType,
      discountAmount,
      taxValue,
      taxType,
      taxAmount,
      total,
    },
    payment: {
      method: (data.payment?.method || 'cash').toUpperCase(),
      paidAmount,
      changeAmount,
      dueAmount,
      transactionId: data.payment?.transactionId || '',
    },
    createdBy: data.createdBy || '',
  };
};

/**
 * Generates unified A4 print / download HTML matching the Lucky Aquarium Bill UI.
 */
export const buildBillSheetHTML = (rawData, { autoPrint = true } = {}) => {
  const d = normalizeBillPayload(rawData);
  const gridCols = d.hasProductDiscount
    ? '2.1fr 0.9fr 0.6fr 0.8fr 1fr 1.1fr'
    : '2.6fr 1fr 0.7fr 1.2fr';

  const discountLabel =
    d.summary.discountType === 'percentage' && d.summary.discountValue > 0
      ? `${d.summary.discountValue}% (₹${d.summary.discountAmount.toFixed(2)})`
      : `₹${d.summary.discountAmount.toFixed(2)}`;

  const taxLabel =
    d.summary.taxType === 'percentage' && d.summary.taxValue > 0
      ? `${d.summary.taxValue}%`
      : '₹';

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Bill - ${escapeHTML(d.billNumber)}</title>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          body {
            margin: 0 auto;
            padding: 0;
            width: 210mm;
            max-width: 100%;
            font-family: 'Inter', Arial, sans-serif;
            font-size: 12px;
            line-height: 1.45;
            background: #fff;
            color: #0f172a;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .bill-sheet {
            width: 100%;
            max-width: 190mm;
            min-height: 268mm;
            margin: 0 auto;
            padding: 8mm 10mm;
            display: flex;
            flex-direction: column;
            background: #fff;
          }
          .header {
            text-align: center;
            margin-bottom: 14px;
            padding-bottom: 10px;
            border-bottom: 2px solid #0f172a;
          }
          .header h1 {
            font-size: 22px;
            font-weight: 800;
            letter-spacing: 0.8px;
            text-transform: uppercase;
            color: #0f172a;
            margin-bottom: 4px;
          }
          .header p {
            margin: 2px 0;
            font-size: 12px;
            color: #475569;
          }
          .bill-label {
            margin-top: 6px !important;
            font-size: 12px !important;
            font-weight: 700 !important;
            letter-spacing: 1.5px;
            color: #0f172a !important;
            text-transform: uppercase;
          }
          .top-cards {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 14px;
            margin: 10px 0 14px 0;
          }
          .card-box {
            padding: 10px 14px;
            background: #f8fafc;
            border: 1px solid #cbd5e1;
            border-radius: 6px;
          }
          .card-title {
            font-size: 10px;
            font-weight: 700;
            color: #64748b;
            letter-spacing: 0.8px;
            text-transform: uppercase;
            margin-bottom: 6px;
          }
          .info-row {
            display: flex;
            justify-content: space-between;
            gap: 8px;
            font-size: 12px;
            margin-bottom: 4px;
            color: #0f172a;
          }
          .customer-type {
            padding: 2px 6px;
            border-radius: 3px;
            font-size: 10px;
            font-weight: bold;
            background: ${d.customer.isInternal ? '#cce5ff' : '#fff3cd'};
            color: ${d.customer.isInternal ? '#004085' : '#856404'};
          }
          .vehicle-bar {
            margin: 0 0 12px 0;
            padding: 7px 12px;
            background: #f8fafc;
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            font-size: 11px;
            color: #0f172a;
          }
          .items {
            margin: 10px 0 14px 0;
          }
          .item-header {
            display: grid;
            grid-template-columns: ${gridCols};
            gap: 8px;
            font-weight: bold;
            font-size: 11px;
            text-transform: uppercase;
            letter-spacing: 0.4px;
            padding: 9px 12px;
            background: #0f172a;
            color: #ffffff;
            border-radius: 5px 5px 0 0;
            align-items: center;
          }
          .item {
            display: grid;
            grid-template-columns: ${gridCols};
            gap: 8px;
            font-size: 11.5px;
            padding: 8px 12px;
            border-bottom: 1px solid #e2e8f0;
            color: #0f172a;
            align-items: center;
          }
          .item:nth-child(even) {
            background: #f8fafc;
          }
          .summary {
            margin: 12px 0;
            padding-top: 10px;
            border-top: 1.5px solid #0f172a;
          }
          .summary-row {
            display: flex;
            justify-content: space-between;
            padding: 4px 12px;
            font-size: 12px;
            margin-bottom: 3px;
            color: #334155;
          }
          .total {
            font-weight: 800;
            font-size: 15px;
            background: #f1f5f9;
            border-top: 1.5px solid #0f172a;
            border-bottom: 1.5px solid #0f172a;
            padding: 8px 12px;
            margin: 6px 0;
            color: #0f172a;
          }
          .amount-due {
            font-weight: bold;
            color: ${d.payment.dueAmount > 0 ? '#dc2626' : '#059669'};
          }
          .footer {
            text-align: center;
            margin-top: auto;
            padding-top: 14px;
            border-top: 1px dashed #94a3b8;
            font-size: 11px;
            color: #64748b;
          }
          .footer p {
            margin-bottom: 3px;
          }
        </style>
      </head>
      <body>
        <div class="bill-sheet">
          <div class="header">
            <h1>${escapeHTML(d.shop.name)}</h1>
            ${d.shop.address ? `<p>${escapeHTML(d.shop.address)}</p>` : ''}
            ${d.shop.city ? `<p>${escapeHTML(d.shop.city)}</p>` : ''}
            ${d.shop.phone ? `<p>Mobile: ${escapeHTML(d.shop.phone)}</p>` : ''}
            ${d.shop.gst ? `<p>GST: ${escapeHTML(d.shop.gst)}</p>` : ''}
            <p class="bill-label">BILL</p>
          </div>

          <div class="top-cards">
            <div class="card-box">
              <div class="card-title">Bill Details</div>
              <div class="info-row"><span>Bill No:</span><span><strong>${escapeHTML(d.billNumber)}</strong></span></div>
              <div class="info-row"><span>Date:</span><span>${escapeHTML(d.dateStr)}</span></div>
              <div class="info-row"><span>Time:</span><span>${escapeHTML(d.timeStr)}</span></div>
            </div>

            <div class="card-box">
              <div class="card-title">Bill To</div>
              <div class="info-row">
                <span>Customer Type:</span>
                <span class="customer-type">${escapeHTML(d.customer.typeLabel)}</span>
              </div>
              <div class="info-row">
                <span>Name:</span>
                <span><strong>${escapeHTML(d.customer.name)}</strong></span>
              </div>
              ${d.customer.phone ? `<div class="info-row"><span>Phone:</span><span>${escapeHTML(d.customer.phone)}</span></div>` : ''}
              ${d.customer.email ? `<div class="info-row"><span>Email:</span><span>${escapeHTML(d.customer.email)}</span></div>` : ''}
              ${d.customer.address ? `<div class="info-row"><span>Address:</span><span>${escapeHTML(d.customer.address)}</span></div>` : ''}
              ${d.customer.gst ? `<div class="info-row"><span>GST:</span><span>${escapeHTML(d.customer.gst)}</span></div>` : ''}
            </div>
          </div>

          ${
            d.vehicle.name || d.vehicle.number
              ? `<div class="vehicle-bar">
                  ${d.vehicle.name ? `<strong>Vehicle:</strong> ${escapeHTML(d.vehicle.name)}` : ''}
                  ${d.vehicle.name && d.vehicle.number ? ' &nbsp;|&nbsp; ' : ''}
                  ${d.vehicle.number ? `<strong>Reg No:</strong> ${escapeHTML(d.vehicle.number)}` : ''}
                </div>`
              : ''
          }

          <div class="items">
            <div class="item-header">
              <span>Item</span>
              <span style="text-align: right;">Price</span>
              <span style="text-align: center;">Qty</span>
              ${
                d.hasProductDiscount
                  ? `<span style="text-align: right;">Disc %</span>
                     <span style="text-align: right;">Disc Amt</span>`
                  : ''
              }
              <span style="text-align: right;">Total</span>
            </div>
            ${
              d.items.length > 0
                ? d.items
                    .map(
                      (item) => `
                  <div class="item">
                    <span><strong>${escapeHTML(item.name)}</strong>${
                        item.model
                          ? ` <small style="color:#64748b;">(${escapeHTML(item.model)})</small>`
                          : ''
                      }</span>
                    <span style="text-align: right;">₹${item.sellPrice.toFixed(2)}</span>
                    <span style="text-align: center;">${item.quantity}</span>
                    ${
                      d.hasProductDiscount
                        ? `<span style="text-align: right; color:#b45309;">${
                            item.discPercent > 0 ? `${item.discPercent}%` : '-'
                          }</span>
                           <span style="text-align: right; color:#dc2626;">${
                             item.discAmt > 0 ? `-₹${item.discAmt.toFixed(2)}` : '-'
                           }</span>`
                        : ''
                    }
                    <span style="text-align: right; font-weight: bold;">₹${item.total.toFixed(2)}</span>
                  </div>`
                    )
                    .join('')
                : `<div class="item"><span>No items found</span><span></span><span></span>${
                    d.hasProductDiscount ? '<span></span><span></span>' : ''
                  }<span></span></div>`
            }
          </div>

          <div class="summary">
            ${
              d.summary.productDiscountTotal > 0
                ? `<div class="summary-row"><span>Gross Amount:</span><span>₹${d.summary.grossSubtotal.toFixed(2)}</span></div>
                   <div class="summary-row"><span>Product Discount:</span><span style="color:#dc2626;">-₹${d.summary.productDiscountTotal.toFixed(2)}</span></div>`
                : ''
            }
            <div class="summary-row"><span>Subtotal:</span><span>₹${d.summary.subtotal.toFixed(2)}</span></div>
            ${
              d.summary.discountAmount > 0
                ? `<div class="summary-row"><span>Discount:</span><span style="color:#dc2626;">-${discountLabel}</span></div>`
                : ''
            }
            ${
              d.summary.taxAmount > 0
                ? `<div class="summary-row"><span>Tax (${taxLabel}):</span><span>+₹${d.summary.taxAmount.toFixed(2)}</span></div>`
                : ''
            }
            <div class="summary-row total"><span>Total:</span><span>₹${d.summary.total.toFixed(2)}</span></div>
            <div class="summary-row"><span>Payment Method:</span><span>${escapeHTML(d.payment.method)}</span></div>
            <div class="summary-row"><span>Paid:</span><span>₹${d.payment.paidAmount.toFixed(2)}</span></div>
            <div class="summary-row"><span>Change:</span><span>₹${d.payment.changeAmount.toFixed(2)}</span></div>
            <div class="summary-row"><span>Due:</span><span class="amount-due">₹${d.payment.dueAmount.toFixed(2)}</span></div>
          </div>

          <div class="footer">
            <p><strong>Thank you for your purchase!</strong></p>
            <p>Goods once sold will not be taken back | ** Computer generated bill **</p>
            ${
              d.payment.method !== 'CASH' && d.payment.transactionId
                ? `<p>${escapeHTML(d.payment.method)}: ${escapeHTML(d.payment.transactionId)}</p>`
                : ''
            }
            ${d.createdBy ? `<p>Bill created by: ${escapeHTML(d.createdBy)}</p>` : ''}
          </div>
        </div>

        ${
          autoPrint
            ? `<script>
                window.onload = function() {
                  setTimeout(function() {
                    window.print();
                    window.close();
                  }, 250);
                }
              </script>`
            : ''
        }
      </body>
    </html>
  `;
};

/**
 * Generates an A4 jsPDF document matching the unified Lucky Aquarium Bill UI
 * (used when uploading/sending the PDF over WhatsApp).
 */
export const buildBillPdfDoc = (rawData) => {
  const d = normalizeBillPayload(rawData);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentW = pageW - margin * 2; // 180mm

  // ── HEADER ────────────────────────────────────────────────
  let y = 16;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(d.shop.name.toUpperCase(), pageW / 2, y, { align: 'center' });
  y += 5.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const addrLine = [d.shop.address, d.shop.city]
    .filter(Boolean)
    .join(', ')
    .trim()
    .replace(/\s+/g, ' ');
  if (addrLine) {
    doc.text(addrLine, pageW / 2, y, { align: 'center' });
    y += 4.5;
  }

  const contacts = [];
  if (d.shop.phone) contacts.push(`Mobile: ${d.shop.phone}`);
  if (d.shop.gst) contacts.push(`GST: ${d.shop.gst}`);
  if (contacts.length) {
    doc.text(contacts.join('   |   '), pageW / 2, y, { align: 'center' });
    y += 5.5;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('BILL', pageW / 2, y, { align: 'center' });
  y += 3.5;

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.line(margin, y, pageW - margin, y);
  y += 6;

  // ── BILL DETAILS + BILL TO side-by-side cards ─────────────
  const gap = 6;
  const leftW = (contentW - gap) / 2;
  const rightX = margin + leftW + gap;
  const rightW = leftW;

  const billToRows = [
    { label: 'Name:', value: d.customer.name, bold: true },
    ...(d.customer.phone ? [{ label: 'Phone:', value: d.customer.phone }] : []),
    ...(d.customer.email ? [{ label: 'Email:', value: d.customer.email }] : []),
    ...(d.customer.address ? [{ label: 'Address:', value: d.customer.address }] : []),
    ...(d.customer.gst ? [{ label: 'GST:', value: d.customer.gst }] : []),
  ];
  const cardH = Math.max(30, 17 + billToRows.length * 5.8);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, leftW, cardH, 2, 2, 'FD');
  doc.roundedRect(rightX, y, rightW, cardH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('BILL DETAILS', margin + 4, y + 6);
  doc.text('BILL TO', rightX + 4, y + 6);

  // Left card key/value rows (value right-aligned)
  const leftRows = [
    { label: 'Bill No:', value: d.billNumber, bold: true },
    { label: 'Date:', value: d.dateStr },
    { label: 'Time:', value: d.timeStr },
  ];
  let ly = y + 12.5;
  leftRows.forEach((row) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(row.label, margin + 4, ly);
    doc.setFont('helvetica', row.bold ? 'bold' : 'normal');
    doc.text(String(row.value || ''), margin + leftW - 4, ly, { align: 'right' });
    ly += 6;
  });

  // Right card: Customer Type badge + Name/Phone/Address rows
  let ry = y + 12.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Customer Type:', rightX + 4, ry);

  const badgeText = d.customer.typeLabel;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  const badgeW = doc.getTextWidth(badgeText) + 4;
  const badgeX = rightX + rightW - 4 - badgeW;
  if (d.customer.isInternal) {
    doc.setFillColor(204, 229, 255);
    doc.setTextColor(0, 64, 133);
  } else {
    doc.setFillColor(255, 243, 205);
    doc.setTextColor(133, 100, 4);
  }
  doc.roundedRect(badgeX, ry - 3.6, badgeW, 4.8, 0.8, 0.8, 'F');
  doc.text(badgeText, badgeX + badgeW / 2, ry - 0.3, { align: 'center' });
  ry += 6;

  billToRows.forEach((row) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(row.label, rightX + 4, ry);
    doc.setFont('helvetica', row.bold ? 'bold' : 'normal');
    const maxValW = rightW - 26;
    const fitted = doc.splitTextToSize(String(row.value || ''), maxValW);
    doc.text(fitted[0] || '', rightX + rightW - 4, ry, { align: 'right' });
    ry += 5.8;
  });

  y += cardH + 6;

  if (d.vehicle.name || d.vehicle.number) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, y, contentW, 9.5, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(8.5);
    const vInfo = [
      d.vehicle.name && `Vehicle: ${d.vehicle.name}`,
      d.vehicle.number && `Reg No: ${d.vehicle.number}`,
    ]
      .filter(Boolean)
      .join('   |   ');
    doc.text(vInfo, margin + 4, y + 6.2);
    y += 13;
  }

  // ── ITEMS TABLE (Widths sum to exact 180mm = contentW) ────
  autoTable(doc, {
    startY: y,
    theme: 'plain',
    head: [
      d.hasProductDiscount
        ? ['ITEM', 'PRICE', 'QTY', 'DISC %', 'DISC AMT', 'TOTAL']
        : ['ITEM', 'PRICE', 'QTY', 'TOTAL'],
    ],
    body: d.items.map((p) =>
      d.hasProductDiscount
        ? [
            p.model ? `${p.name} (${p.model})` : p.name,
            `Rs.${p.sellPrice.toFixed(2)}`,
            p.quantity,
            p.discPercent > 0 ? `${p.discPercent}%` : '-',
            p.discAmt > 0 ? `-Rs.${p.discAmt.toFixed(2)}` : '-',
            `Rs.${p.total.toFixed(2)}`,
          ]
        : [
            p.model ? `${p.name} (${p.model})` : p.name,
            `Rs.${p.sellPrice.toFixed(2)}`,
            p.quantity,
            `Rs.${p.total.toFixed(2)}`,
          ]
    ),
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 9,
      cellPadding: { top: 3, right: 4, bottom: 3, left: 4 },
    },
    didParseCell: (data) => {
      if (data.section === 'head') {
        if (d.hasProductDiscount) {
          if (data.column.index === 2) data.cell.styles.halign = 'center';
          if ([1, 3, 4, 5].includes(data.column.index)) data.cell.styles.halign = 'right';
        } else {
          if (data.column.index === 2) data.cell.styles.halign = 'center';
          if (data.column.index === 1 || data.column.index === 3) data.cell.styles.halign = 'right';
        }
      }
      if (data.section === 'body' && data.column.index === 0) {
        data.cell.styles.fontStyle = 'bold';
      }
    },
    columnStyles: d.hasProductDiscount
      ? {
          0: { halign: 'left', cellWidth: 68 },
          1: { halign: 'right', cellWidth: 26 },
          2: { halign: 'center', cellWidth: 16 },
          3: { halign: 'right', cellWidth: 20, textColor: [180, 83, 9] },
          4: { halign: 'right', cellWidth: 24, textColor: [220, 38, 38] },
          5: { halign: 'right', cellWidth: 26, fontStyle: 'bold' },
        }
      : {
          0: { halign: 'left', cellWidth: 96 },
          1: { halign: 'right', cellWidth: 32 },
          2: { halign: 'center', cellWidth: 20 },
          3: { halign: 'right', cellWidth: 32, fontStyle: 'bold' },
        },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    bodyStyles: {
      fontSize: 9.5,
      textColor: [15, 23, 42],
      cellPadding: { top: 3, right: 4, bottom: 3, left: 4 },
      lineWidth: { bottom: 0.25 },
      lineColor: [226, 232, 240],
    },
    margin: { left: margin, right: margin },
  });

  // ── FULL-WIDTH SUMMARY & PAYMENT BLOCK (matches print UI) ───
  let ty = (doc.lastAutoTable?.finalY || y) + 7;
  if (ty > pageH - 72) {
    doc.addPage();
    ty = 20;
  }

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.line(margin, ty, pageW - margin, ty);
  ty += 6;

  const addFullRow = (label, value, bold = false, color = [51, 65, 85]) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 10 : 9.5);
    doc.setTextColor(...color);
    doc.text(label, margin + 4, ty);
    doc.text(value, pageW - margin - 4, ty, { align: 'right' });
    ty += 6.2;
  };

  if (d.summary.productDiscountTotal > 0) {
    addFullRow('Gross Amount:', `Rs.${d.summary.grossSubtotal.toFixed(2)}`);
    addFullRow(
      'Product Discount:',
      `-Rs.${d.summary.productDiscountTotal.toFixed(2)}`,
      false,
      [220, 38, 38]
    );
  }
  addFullRow('Subtotal:', `Rs.${d.summary.subtotal.toFixed(2)}`);

  if (d.summary.discountAmount > 0) {
    const discLabel =
      d.summary.discountType === 'percentage' && d.summary.discountValue > 0
        ? `Discount (${d.summary.discountValue}%):`
        : 'Discount:';
    addFullRow(
      discLabel,
      `-Rs.${d.summary.discountAmount.toFixed(2)}`,
      false,
      [220, 38, 38]
    );
  }

  if (d.summary.taxAmount > 0) {
    const taxText =
      d.summary.taxType === 'percentage' && d.summary.taxValue > 0
        ? `Tax (${d.summary.taxValue}%):`
        : 'Tax:';
    addFullRow(taxText, `+Rs.${d.summary.taxAmount.toFixed(2)}`);
  }

  // Full-width Total highlight bar
  ty += 1;
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, ty - 5, contentW, 9.5, 'F');
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.55);
  doc.line(margin, ty - 5, pageW - margin, ty - 5);
  doc.line(margin, ty + 4.5, pageW - margin, ty + 4.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Total:', margin + 4, ty + 1.2);
  doc.text(`Rs.${d.summary.total.toFixed(2)}`, pageW - margin - 4, ty + 1.2, {
    align: 'right',
  });
  ty += 11;

  // Payment breakdown rows (matching print UI)
  addFullRow('Payment Method:', d.payment.method);
  addFullRow('Paid:', `Rs.${d.payment.paidAmount.toFixed(2)}`);
  addFullRow('Change:', `Rs.${d.payment.changeAmount.toFixed(2)}`);
  addFullRow(
    'Due:',
    `Rs.${d.payment.dueAmount.toFixed(2)}`,
    true,
    d.payment.dueAmount > 0 ? [220, 38, 38] : [5, 150, 105]
  );

  // ── FOOTER ────────────────────────────────────────────────
  const footerY = pageH - 22;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.line(margin, footerY, pageW - margin, footerY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Thank you for your purchase!', pageW / 2, footerY + 6, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Goods once sold will not be taken back  |  ** Computer generated bill **',
    pageW / 2,
    footerY + 11.5,
    { align: 'center' }
  );
  if (d.createdBy) {
    doc.text(`Bill created by: ${d.createdBy}`, pageW / 2, footerY + 16.5, {
      align: 'center',
    });
  }

  return doc;
};
