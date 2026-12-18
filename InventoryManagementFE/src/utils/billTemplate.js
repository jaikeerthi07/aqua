import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { LUCKY_LOGO_DATA_URL, LUCKY_LOGO_WIDTH, LUCKY_LOGO_HEIGHT } from './luckyLogoData';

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

/**
 * Converts a numeric rupee amount into Indian English words (e.g. Four Thousand Four Hundred and Twenty Five).
 */
export const numberToWords = (amount) => {
  const num = Math.round(toNum(amount));
  if (num === 0) return 'Zero';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (n) => {
    if (n < 20) return ones[n];
    return `${tens[Math.floor(n / 10)]}${n % 10 ? ' ' + ones[n % 10] : ''}`.trim();
  };

  const threeDigits = (n) => {
    if (n === 0) return '';
    if (n < 100) return twoDigits(n);
    const rem = n % 100;
    return `${ones[Math.floor(n / 100)]} Hundred${rem ? ' and ' + twoDigits(rem) : ''}`.trim();
  };

  const parts = [];
  let rem = num;

  const crore = Math.floor(rem / 10000000);
  rem %= 10000000;
  if (crore > 0) parts.push(`${twoDigits(crore)} Crore`);

  const lakh = Math.floor(rem / 100000);
  rem %= 100000;
  if (lakh > 0) parts.push(`${twoDigits(lakh)} Lakh`);

  const thousand = Math.floor(rem / 1000);
  rem %= 1000;
  if (thousand > 0) parts.push(`${twoDigits(thousand)} Thousand`);

  if (rem > 0) {
    if (parts.length > 0 && rem < 100) {
      parts.push(`and ${twoDigits(rem)}`);
    } else {
      parts.push(threeDigits(rem));
    }
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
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
        const sellPrice = toNum(it.sellPrice ?? it.sell_price ?? it.price ?? it.rate);
        const quantity = parseInt(it.quantity ?? it.qty ?? 0, 10) || 0;
        const grossTotal = toNum(it.grossTotal ?? sellPrice * quantity);
        const discPercent = toNum(it.discPercent ?? it.disc_percent);
        const discAmt = toNum(it.discAmt ?? it.disc_amt);
        const total = toNum(it.total ?? Math.max(0, grossTotal - discAmt));
        return {
          name: it.name || it.productName || it.product_name || 'Unknown',
          model: it.model || it.productModel || it.product_model || '',
          per: it.per || 'Nos',
          sellPrice,
          quantity,
          grossTotal,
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
  const grossFromItems = items.reduce((s, it) => s + it.grossTotal, 0);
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
      totalDiscount: productDiscountTotal + discountAmount,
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
 * Generates unified A4 print / download HTML following the aquabill.jpeg Estimate Bill template.
 */
export const buildBillSheetHTML = (rawData, { autoPrint = true } = {}) => {
  const d = normalizeBillPayload(rawData);
  const customerLocPhone = [d.customer.address, d.customer.phone]
    .filter(Boolean)
    .join('-');
  const billMode = d.payment.dueAmount > 0 ? 'CREDIT' : d.payment.method;
  const amountWords = numberToWords(d.summary.total);

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Estimate Bill - ${escapeHTML(d.billNumber)}</title>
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
            font-family: 'Times New Roman', Georgia, serif;
            font-size: 12px;
            line-height: 1.35;
            background: #fff;
            color: #000;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .bill-sheet {
            width: 100%;
            max-width: 190mm;
            margin: 0 auto;
            padding: 6mm 6mm;
            background: #fff;
          }
          .estimate-title {
            text-align: center;
            font-size: 14px;
            font-weight: bold;
            margin-bottom: 4px;
            letter-spacing: 0.3px;
          }
          .bill-frame {
            border: 1.5px solid #000;
          }
          .header-grid {
            display: grid;
            grid-template-columns: 1.25fr 1fr;
            border-bottom: 1.5px solid #000;
          }
          .shop-col {
            padding: 8px 10px;
            display: flex;
            align-items: flex-start;
            gap: 10px;
          }
          .shop-logo {
            width: 52px;
            height: 50px;
            object-fit: contain;
            border-radius: 4px;
            flex-shrink: 0;
          }
          .shop-col h1 {
            font-family: Arial, Helvetica, sans-serif;
            font-size: 20px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.4px;
            margin-bottom: 6px;
          }
          .shop-col p {
            font-size: 11px;
            font-weight: 700;
            margin: 1px 0;
          }
          .meta-col {
            padding: 8px 10px;
          }
          .meta-top {
            display: flex;
            justify-content: space-between;
            gap: 8px;
            font-size: 11.5px;
            margin-bottom: 4px;
          }
          .meta-party {
            font-size: 11.5px;
            line-height: 1.4;
          }
          .meta-party .party-name {
            font-weight: 700;
            text-transform: uppercase;
          }
          .vehicle-strip {
            padding: 4px 10px;
            border-bottom: 1px solid #000;
            font-size: 11px;
          }
          table.items-table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
          }
          table.items-table th,
          table.items-table td {
            border-right: 1px solid #000;
            padding: 4px 6px;
            font-size: 11.5px;
            vertical-align: top;
          }
          table.items-table th:last-child,
          table.items-table td:last-child {
            border-right: none;
          }
          table.items-table thead th {
            border-bottom: 1.5px solid #000;
            font-weight: 700;
            text-align: center;
            background: #fff;
            padding: 5px 5px;
          }
          table.items-table tbody tr.item-row td {
            border-bottom: none;
            padding-top: 3px;
            padding-bottom: 3px;
          }
          table.items-table tbody tr.filler-row td {
            height: 115mm;
          }
          .col-sno { width: 6%; text-align: center; }
          .col-desc { width: 34%; text-align: left; word-wrap: break-word; }
          .col-qty { width: 7%; text-align: right; }
          .col-rate { width: 10%; text-align: right; }
          .col-per { width: 7%; text-align: center; }
          .col-total { width: 10%; text-align: right; }
          .col-discp { width: 8%; text-align: right; }
          .col-disca { width: 8%; text-align: right; }
          .col-amt { width: 10%; text-align: right; }
          .net-bar {
            display: flex;
            justify-content: flex-end;
            align-items: center;
            gap: 24px;
            border-top: 1.5px solid #000;
            border-bottom: 1px solid #000;
            padding: 6px 10px;
            font-size: 13px;
            font-weight: 700;
          }
          .words-bar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 6px 10px;
            font-size: 12px;
            gap: 12px;
          }
          .words-bar .words-text {
            font-family: Arial, Helvetica, sans-serif;
          }
          .words-bar .note-text {
            font-weight: 700;
            white-space: nowrap;
          }
          .footer-area {
            padding: 6px 4px 0 4px;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 11.5px;
          }
          .terms-line {
            font-weight: 700;
            margin-bottom: 4px;
          }
          .ledger-grid {
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            gap: 16px;
          }
          .ledger-table {
            border-collapse: collapse;
          }
          .ledger-table td {
            padding: 1px 12px 1px 0;
            font-size: 11.5px;
          }
          .ledger-table td.val {
            text-align: right;
            font-weight: 600;
            min-width: 75px;
          }
          .meta-foot {
            text-align: right;
            font-size: 10.5px;
            color: #333;
          }
        </style>
      </head>
      <body>
        <div class="bill-sheet">
          <div class="estimate-title">Estimate Bill</div>

          <div class="bill-frame">
            <div class="header-grid">
              <div class="shop-col">
                <img src="${LUCKY_LOGO_DATA_URL}" alt="Lucky Aquarium Logo" class="shop-logo" />
                <div>
                  <h1>${escapeHTML(d.shop.name)}</h1>
                  ${d.shop.address ? `<p>${escapeHTML(d.shop.address)}</p>` : ''}
                  ${d.shop.city ? `<p>${escapeHTML(d.shop.city)}</p>` : ''}
                  ${d.shop.phone ? `<p>Phone : ${escapeHTML(d.shop.phone)}</p>` : ''}
                  ${d.shop.gst ? `<p>GST : ${escapeHTML(d.shop.gst)}</p>` : ''}
                </div>
              </div>

              <div class="meta-col">
                <div class="meta-top">
                  <span><strong>INV.No:</strong> ${escapeHTML(d.billNumber)}</span>
                  <span><strong>Date:</strong> ${escapeHTML(d.dateStr)}</span>
                </div>
                <div class="meta-party">
                  <div>${escapeHTML(billMode)}</div>
                  <div class="party-name">${escapeHTML(d.customer.name)}</div>
                  ${customerLocPhone ? `<div>${escapeHTML(customerLocPhone)}</div>` : ''}
                  ${d.customer.gst ? `<div>GST: ${escapeHTML(d.customer.gst)}</div>` : ''}
                </div>
              </div>
            </div>

            ${
              d.vehicle.name || d.vehicle.number
                ? `<div class="vehicle-strip">
                    ${d.vehicle.name ? `<strong>Vehicle:</strong> ${escapeHTML(d.vehicle.name)}` : ''}
                    ${d.vehicle.name && d.vehicle.number ? ' &nbsp;|&nbsp; ' : ''}
                    ${d.vehicle.number ? `<strong>Reg No:</strong> ${escapeHTML(d.vehicle.number)}` : ''}
                  </div>`
                : ''
            }

            <table class="items-table">
              <thead>
                <tr>
                  <th class="col-sno">Sno.</th>
                  <th class="col-desc" style="text-align:left;">Description of Goods.</th>
                  <th class="col-qty">Qty</th>
                  <th class="col-rate">Rate.</th>
                  <th class="col-per">Per</th>
                  <th class="col-total">Total</th>
                  <th class="col-discp">Disc%</th>
                  <th class="col-disca">DiscAmt</th>
                  <th class="col-amt">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${
                  d.items.length > 0
                    ? d.items
                        .map(
                          (item, idx) => `
                        <tr class="item-row">
                          <td class="col-sno">${idx + 1}</td>
                          <td class="col-desc">${escapeHTML(item.name)}${
                            item.model ? ` (${escapeHTML(item.model)})` : ''
                          }</td>
                          <td class="col-qty">${item.quantity}</td>
                          <td class="col-rate">${item.sellPrice.toFixed(2)}</td>
                          <td class="col-per">${escapeHTML(item.per)}</td>
                          <td class="col-total">${item.grossTotal.toFixed(2)}</td>
                          <td class="col-discp">${item.discPercent.toFixed(2)}</td>
                          <td class="col-disca">${item.discAmt.toFixed(2)}</td>
                          <td class="col-amt">${item.total.toFixed(2)}</td>
                        </tr>`
                        )
                        .join('')
                    : `<tr class="item-row"><td colspan="9" style="text-align:center; padding:12px;">No items in bill</td></tr>`
                }
                <tr class="filler-row">
                  <td class="col-sno"></td>
                  <td class="col-desc"></td>
                  <td class="col-qty"></td>
                  <td class="col-rate"></td>
                  <td class="col-per"></td>
                  <td class="col-total"></td>
                  <td class="col-discp"></td>
                  <td class="col-disca"></td>
                  <td class="col-amt"></td>
                </tr>
              </tbody>
            </table>

            <div class="net-bar">
              <span>P.Disc: &nbsp; ${d.summary.totalDiscount.toFixed(2)}</span>
              ${d.summary.taxAmount > 0 ? `<span>Tax: &nbsp; ${d.summary.taxAmount.toFixed(2)}</span>` : ''}
              <span>NET AMOUNT: &nbsp; ${d.summary.total.toFixed(2)}</span>
            </div>

            <div class="words-bar">
              <span class="words-text">Rs. ${escapeHTML(amountWords)} only</span>
              <span class="note-text">CR/DR NOTE-0</span>
            </div>
          </div>

          <div class="footer-area">
            <div class="terms-line">** Goods once sold cannot be taken back or exchanged **</div>
            <div class="ledger-grid">
              <table class="ledger-table">
                <tr>
                  <td>ESTIMATE AMT :</td>
                  <td class="val">${d.summary.total.toFixed(2)}</td>
                </tr>
                <tr>
                  <td>RECEIVED AMT :</td>
                  <td class="val">${d.payment.paidAmount.toFixed(2)}</td>
                </tr>
                <tr>
                  <td>${d.payment.changeAmount > 0 ? 'CHANGE AMT :' : 'TOTAL BALANCE :'}</td>
                  <td class="val">${(d.payment.changeAmount > 0 ? d.payment.changeAmount : d.payment.dueAmount).toFixed(2)}</td>
                </tr>
              </table>

              <div class="meta-foot">
                ${
                  d.payment.method !== 'CASH' && d.payment.transactionId
                    ? `<div>${escapeHTML(d.payment.method)}: ${escapeHTML(d.payment.transactionId)}</div>`
                    : ''
                }
                ${d.createdBy ? `<div>Bill created by: ${escapeHTML(d.createdBy)}</div>` : ''}
              </div>
            </div>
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
 * Generates an A4 jsPDF document matching the aquabill.jpeg Estimate Bill template.
 */
export const buildBillPdfDoc = (rawData) => {
  const d = normalizeBillPayload(rawData);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const contentW = pageW - margin * 2; // 190mm

  // Title above box
  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text('Estimate Bill', pageW / 2, 12, { align: 'center' });

  const frameTop = 14.5;
  const headerH = 29;
  const splitX = margin + contentW * 0.56;

  // Header outer box
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.rect(margin, frameTop, contentW, headerH);

  // Left: Shop details + Lucky Aquarium logo
  const logoW = 16;
  const logoH = (logoW * LUCKY_LOGO_HEIGHT) / LUCKY_LOGO_WIDTH;
  try {
    doc.addImage(LUCKY_LOGO_DATA_URL, 'JPEG', margin + 2.5, frameTop + 3, logoW, logoH);
  } catch (e) {
    // Fallback if image embedding fails
  }
  const shopTextX = margin + 21;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(d.shop.name.toUpperCase(), shopTextX, frameTop + 6.5);

  doc.setFont('times', 'bold');
  doc.setFontSize(8.5);
  let sy = frameTop + 12.5;
  if (d.shop.address) {
    const addrLines = doc.splitTextToSize(d.shop.address, splitX - shopTextX - 4);
    doc.text(addrLines[0] || '', shopTextX, sy);
    sy += 4;
  }
  if (d.shop.city) {
    doc.text(d.shop.city, shopTextX, sy);
    sy += 4;
  }
  if (d.shop.phone) {
    doc.text(`Phone : ${d.shop.phone}`, shopTextX, sy);
    sy += 4;
  }
  if (d.shop.gst) {
    doc.text(`GST : ${d.shop.gst}`, shopTextX, sy);
  }

  // Right: INV.No, Date, Party
  doc.setFont('times', 'bold');
  doc.setFontSize(9);
  doc.text(`INV.No: ${d.billNumber}`, splitX + 2, frameTop + 5.5);
  doc.text(`Date: ${d.dateStr}`, pageW - margin - 3, frameTop + 5.5, { align: 'right' });

  const billMode = d.payment.dueAmount > 0 ? 'CREDIT' : d.payment.method;
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.text(billMode, splitX + 2, frameTop + 10.5);

  doc.setFont('times', 'bold');
  doc.text(String(d.customer.name || '').toUpperCase(), splitX + 2, frameTop + 15);

  doc.setFont('times', 'normal');
  const customerLocPhone = [d.customer.address, d.customer.phone].filter(Boolean).join('-');
  if (customerLocPhone) {
    const cLines = doc.splitTextToSize(customerLocPhone, pageW - margin - splitX - 4);
    doc.text(cLines[0] || '', splitX + 2, frameTop + 19.5);
  }

  const tableStartY = frameTop + headerH;

  // Column widths summing to 190mm
  const colWidths = [10, 66, 12, 19, 13, 20, 15, 16, 19];

  autoTable(doc, {
    startY: tableStartY,
    theme: 'grid',
    head: [[
      'Sno.',
      'Description of Goods.',
      'Qty',
      'Rate.',
      'Per',
      'Total',
      'Disc%',
      'DiscAmt',
      'Amount',
    ]],
    body: d.items.map((p, idx) => [
      idx + 1,
      p.model ? `${p.name} (${p.model})` : p.name,
      p.quantity,
      p.sellPrice.toFixed(2),
      p.per || 'Nos',
      p.grossTotal.toFixed(2),
      p.discPercent.toFixed(2),
      p.discAmt.toFixed(2),
      p.total.toFixed(2),
    ]),
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      font: 'times',
      fontStyle: 'bold',
      fontSize: 8.5,
      lineColor: [0, 0, 0],
      lineWidth: 0.35,
      cellPadding: { top: 2, right: 2, bottom: 2, left: 2 },
    },
    bodyStyles: {
      font: 'times',
      fontSize: 8.5,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 2 },
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: colWidths[0] },
      1: { halign: 'left', cellWidth: colWidths[1] },
      2: { halign: 'right', cellWidth: colWidths[2] },
      3: { halign: 'right', cellWidth: colWidths[3] },
      4: { halign: 'center', cellWidth: colWidths[4] },
      5: { halign: 'right', cellWidth: colWidths[5] },
      6: { halign: 'right', cellWidth: colWidths[6] },
      7: { halign: 'right', cellWidth: colWidths[7] },
      8: { halign: 'right', cellWidth: colWidths[8] },
    },
    margin: { left: margin, right: margin },
  });

  // Draw vertical column lines down to summary bar if space remains
  let ty = doc.lastAutoTable?.finalY || tableStartY + 20;
  const minSummaryY = Math.max(ty + 4, pageH - 58);
  if (minSummaryY > ty && minSummaryY < pageH - 35) {
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.3);
    doc.rect(margin, ty, contentW, minSummaryY - ty);
    let cx = margin;
    for (let i = 0; i < colWidths.length - 1; i++) {
      cx += colWidths[i];
      doc.line(cx, ty, cx, minSummaryY);
    }
    ty = minSummaryY;
  }

  // Net Amount bar
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.rect(margin, ty, contentW, 8.5);
  doc.setFont('times', 'bold');
  doc.setFontSize(10);
  doc.text(`P.Disc:  ${d.summary.totalDiscount.toFixed(2)}`, pageW - margin - 52, ty + 5.7, { align: 'right' });
  doc.text(`NET AMOUNT:  ${d.summary.total.toFixed(2)}`, pageW - margin - 3, ty + 5.7, { align: 'right' });
  ty += 8.5;

  // Amount in words bar
  doc.rect(margin, ty, contentW, 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Rs. ${numberToWords(d.summary.total)} only`, margin + 3, ty + 5.3);
  doc.setFont('times', 'bold');
  doc.text('CR/DR NOTE-0', pageW - margin - 3, ty + 5.3, { align: 'right' });
  ty += 12;

  // Footer
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('** Goods once sold cannot be taken back or exchanged **', margin + 1, ty);
  ty += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const dueOrChangeLabel = d.payment.changeAmount > 0 ? 'CHANGE AMT :' : 'TOTAL BALANCE :';
  const dueOrChangeVal = d.payment.changeAmount > 0 ? d.payment.changeAmount : d.payment.dueAmount;

  doc.text('ESTIMATE AMT :', margin + 1, ty);
  doc.text(d.summary.total.toFixed(2), margin + 50, ty, { align: 'right' });
  ty += 4.5;
  doc.text('RECEIVED AMT :', margin + 1, ty);
  doc.text(d.payment.paidAmount.toFixed(2), margin + 50, ty, { align: 'right' });
  ty += 4.5;
  doc.text(dueOrChangeLabel, margin + 1, ty);
  doc.text(dueOrChangeVal.toFixed(2), margin + 50, ty, { align: 'right' });

  if (d.createdBy) {
    doc.setFontSize(8.5);
    doc.text(`Bill created by: ${d.createdBy}`, pageW - margin - 2, ty, { align: 'right' });
  }

  return doc;
};
