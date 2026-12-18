import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { LUCKY_LOGO_DATA_URL } from '../utils/luckyLogoData';
import {
  Wrench,
  Receipt,
  IndianRupee,
  Search,
  RefreshCw,
  Eye,
  Printer,
  FileSpreadsheet,
  FileText,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Car,
  Phone,
  RotateCcw,
  Wallet,
  CreditCard,
  Building2,
  Layers,
  Trash2,
  Paperclip,
  Edit,
  Plus
} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import api, { BASE_URL } from '../utils/api';
import { leftAlignWorksheet } from '../utils/exportUtils';

const ServiceBillView = () => {
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [timeFilter, setTimeFilter] = useState('all'); // 'all', 'today', 'week', 'month', 'custom'
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalBills, setTotalBills] = useState(0);

  // Expanded rows state and cache of items per bill
  const [expandedRows, setExpandedRows] = useState({});
  const [expandedItemsCache, setExpandedItemsCache] = useState({});
  const [loadingItems, setLoadingItems] = useState({});

  // Modal dialog state
  const [selectedBill, setSelectedBill] = useState(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [dialogLoading, setDialogLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const [deletingBillId, setDeletingBillId] = useState(null);
  const [successMsg, setSuccessMsg] = useState('');

  // Edit modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingBillData, setEditingBillData] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const rowsPerPage = 10;

  // Compute date range for quick time filters
  const getDateRange = useCallback(() => {
    const now = new Date();
    const formatDateYMD = (d) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    if (timeFilter === 'today') {
      const todayStr = formatDateYMD(now);
      return { from_date: todayStr, to_date: todayStr };
    } else if (timeFilter === 'week') {
      const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return { from_date: formatDateYMD(weekAgo), to_date: formatDateYMD(now) };
    } else if (timeFilter === 'month') {
      const monthAgo = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from_date: formatDateYMD(monthAgo), to_date: formatDateYMD(now) };
    } else if (timeFilter === 'custom' && fromDate && toDate) {
      return { from_date: fromDate, to_date: toDate };
    }
    return {};
  }, [timeFilter, fromDate, toDate]);

  // Fetch service bills from backend
  const fetchBills = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.append('page', page);
      params.append('per_page', rowsPerPage);
      params.append('bill_number', 'HPS'); // Ensure HPS service bills

      const dateRange = getDateRange();
      if (dateRange.from_date) {
        params.append('from_date', dateRange.from_date);
      }
      if (dateRange.to_date) {
        params.append('to_date', dateRange.to_date);
      }
      if (searchTerm.trim()) {
        params.append('customer_name', searchTerm.trim());
      }

      const response = await api.get(`/service-bills?${params.toString()}`);

      if (response.data) {
        let hpsBills = (response.data.bills || []).filter(
          (b) => b.billNumber && b.billNumber.startsWith('HPS')
        );

        // Apply client-side status filter if specified
        if (statusFilter !== 'all') {
          hpsBills = hpsBills.filter(
            (b) => (b.paymentStatus || 'pending').toLowerCase() === statusFilter.toLowerCase()
          );
        }

        setBills(hpsBills);
        setTotalBills(hpsBills.length);
        setTotalPages(Math.ceil(hpsBills.length / rowsPerPage) || 1);
        setLastUpdated(new Date());
      } else {
        setBills([]);
        setTotalBills(0);
        setTotalPages(1);
      }
    } catch (err) {
      console.error('Error fetching service bills:', err);
      setError(err.response?.data?.error || 'Failed to fetch service bills');
      setBills([]);
    } finally {
      setLoading(false);
    }
  }, [page, searchTerm, statusFilter, getDateRange]);

  useEffect(() => {
    fetchBills();
  }, [fetchBills]);

  // Reset page when filter changes
  useEffect(() => {
    setPage(1);
  }, [searchTerm, statusFilter, timeFilter, fromDate, toDate]);

  // Load service items for an expanded bill
  const toggleRowExpand = async (billId) => {
    const isCurrentlyExpanded = !!expandedRows[billId];
    setExpandedRows((prev) => ({
      ...prev,
      [billId]: !isCurrentlyExpanded,
    }));

    // If opening and not yet cached, fetch items
    if (!isCurrentlyExpanded && !expandedItemsCache[billId]) {
      setLoadingItems((prev) => ({ ...prev, [billId]: true }));
      try {
        const response = await api.get(`/bills/${billId}/service-items`);
        setExpandedItemsCache((prev) => ({
          ...prev,
          [billId]: response.data || [],
        }));
      } catch (err) {
        console.error('Error fetching service items:', err);
        setExpandedItemsCache((prev) => ({ ...prev, [billId]: [] }));
      } finally {
        setLoadingItems((prev) => ({ ...prev, [billId]: false }));
      }
    }
  };

  // Fetch single bill full details for modal
  const fetchBillDetails = async (billId) => {
    setDialogLoading(true);
    setOpenDialog(true);
    try {
      const response = await api.get(`/service-bills/${billId}`);
      if (response.data) {
        setSelectedBill(response.data);
      }
    } catch (err) {
      console.error('Error fetching bill details:', err);
      setError(err.response?.data?.error || 'Failed to fetch bill details');
    } finally {
      setDialogLoading(false);
    }
  };

  // Delete a service bill
  const handleDeleteBill = async (bill) => {
    const id = bill?.id;
    if (!id) return;
    const label = bill.billNumber || `#${id}`;
    if (!window.confirm(`Are you sure you want to delete service bill ${label}?`)) {
      return;
    }

    setDeletingBillId(id);
    setError(null);
    try {
      await api.delete(`/service-bills/${id}`);
      setBills((prev) => prev.filter((b) => b.id !== id));
      setTotalBills((prev) => Math.max(0, prev - 1));
      if (selectedBill?.bill?.id === id) {
        setOpenDialog(false);
        setSelectedBill(null);
      }
      setSuccessMsg(`Service bill ${label} deleted successfully.`);
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      console.error('Error deleting service bill:', err);
      setError(err.response?.data?.error || 'Failed to delete service bill');
    } finally {
      setDeletingBillId(null);
    }
  };

  // Open Edit Modal for a service bill
  const openEditModal = async (billOrBundle) => {
    setError(null);
    try {
      let billData = billOrBundle?.bill ? billOrBundle : null;
      const targetId = billOrBundle?.bill?.id || billOrBundle?.id;
      if (!billData && targetId) {
        const res = await api.get(`/service-bills/${targetId}`);
        billData = res.data;
      }
      if (!billData?.bill) return;

      const b = billData.bill;
      const mappedItems = (billData.items || []).map((it, idx) => ({
        tempId: it.id || `edit-${Date.now()}-${idx}`,
        serviceName: it.serviceName || '',
        serviceDescription: it.serviceDescription || '',
        entryType: it.entryType || 'service',
        model: it.model || '',
        type: it.type || '',
        warranty: it.warranty || '',
        buyPrice: parseFloat(it.buyPrice || 0),
        price: parseFloat(it.price || 0),
        quantity: parseInt(it.quantity || 1, 10),
        gstRate: parseFloat(it.gstRate || 0),
      }));

      setEditingBillData({
        id: b.id,
        billNumber: b.billNumber,
        customerName: b.customerName || '',
        customerPhone: b.customerPhone || '',
        customerEmail: b.customerEmail || '',
        customerGST: b.customerGST || '',
        customerAddress: b.customerAddress || '',
        customerType: b.customerType || 'regular',
        discount: parseFloat(b.discount || 0),
        discountType: b.discountType || 'percentage',
        paidAmount: parseFloat(b.paidAmount || 0),
        paymentMethod: b.paymentMethod || 'cash',
        attachment: b.attachment || '',
        newAttachmentFile: null,
        items: mappedItems.length > 0 ? mappedItems : [{
          tempId: `edit-${Date.now()}`,
          serviceName: '',
          serviceDescription: '',
          entryType: 'service',
          model: '',
          type: '',
          warranty: '',
          buyPrice: 0,
          price: 0,
          quantity: 1,
          gstRate: 18,
        }],
      });
      setOpenDialog(false);
      setShowEditModal(true);
    } catch (err) {
      console.error('Error loading bill for edit:', err);
      setError(err.response?.data?.error || 'Failed to load service bill for editing');
    }
  };

  const handleEditFieldChange = (field, value) => {
    setEditingBillData((prev) => ({ ...prev, [field]: value }));
  };

  const handleEditItemChange = (tempId, field, value) => {
    setEditingBillData((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.tempId === tempId ? { ...it, [field]: value } : it)),
    }));
  };

  const handleAddEditItemRow = (entryType = 'service') => {
    setEditingBillData((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          tempId: `edit-${Date.now()}-${Math.random()}`,
          serviceName: '',
          serviceDescription: '',
          entryType,
          model: '',
          type: '',
          warranty: '',
          buyPrice: 0,
          price: 0,
          quantity: 1,
          gstRate: entryType === 'service' ? 18 : 0,
        },
      ],
    }));
  };

  const handleRemoveEditItemRow = (tempId) => {
    setEditingBillData((prev) => {
      if (prev.items.length <= 1) return prev;
      return { ...prev, items: prev.items.filter((it) => it.tempId !== tempId) };
    });
  };

  const editTotals = useMemo(() => {
    if (!editingBillData) return { subtotal: 0, tax: 0, discountAmount: 0, total: 0, due: 0 };
    let subtotal = 0;
    let tax = 0;
    (editingBillData.items || []).forEach((it) => {
      const price = parseFloat(it.price) || 0;
      const qty = parseInt(it.quantity, 10) || 0;
      const gstRate = parseFloat(it.gstRate) || 0;
      subtotal += price * qty;
      tax += (price * gstRate / 100) * qty;
    });
    const disc = parseFloat(editingBillData.discount) || 0;
    const discountAmount = editingBillData.discountType === 'percentage'
      ? (subtotal * disc) / 100
      : Math.min(disc, subtotal);
    const total = Math.max(0, subtotal + tax - discountAmount);
    const paid = parseFloat(editingBillData.paidAmount) || 0;
    return { subtotal, tax, discountAmount, total, due: Math.max(0, total - paid) };
  }, [editingBillData]);

  const handleSaveEditBill = async () => {
    if (!editingBillData) return;
    if (!editingBillData.customerName.trim()) {
      setError('Customer name is required');
      return;
    }
    const validItems = editingBillData.items.filter((it) => it.serviceName.trim());
    if (validItems.length === 0) {
      setError('At least one service or item with a name is required');
      return;
    }

    setSavingEdit(true);
    setError(null);
    try {
      let attachmentPath = editingBillData.attachment || null;
      if (editingBillData.newAttachmentFile) {
        const fd = new FormData();
        fd.append('file', editingBillData.newAttachmentFile);
        const upRes = await api.post('/service-bills/upload-attachment', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        if (upRes.data?.attachmentPath) {
          attachmentPath = upRes.data.attachmentPath;
        }
      }

      const payload = {
        customerName: editingBillData.customerName.trim(),
        customerPhone: editingBillData.customerPhone.trim(),
        customerEmail: editingBillData.customerEmail.trim(),
        customerGST: editingBillData.customerGST.trim(),
        customerAddress: editingBillData.customerAddress.trim(),
        customerType: editingBillData.customerType || 'regular',
        discount: parseFloat(editingBillData.discount) || 0,
        discountType: editingBillData.discountType || 'percentage',
        paidAmount: parseFloat(editingBillData.paidAmount) || 0,
        paymentMethod: editingBillData.paymentMethod || 'cash',
        attachment: attachmentPath,
        items: validItems.map((it) => ({
          serviceName: it.serviceName.trim(),
          serviceDescription: it.serviceDescription || '',
          entryType: it.entryType || 'service',
          model: it.model || '',
          type: it.type || '',
          warranty: it.warranty || '',
          buyPrice: parseFloat(it.buyPrice) || 0,
          price: parseFloat(it.price) || 0,
          quantity: parseInt(it.quantity, 10) || 1,
          gstRate: parseFloat(it.gstRate) || 0,
        })),
      };

      const res = await api.put(`/service-bills/${editingBillData.id}`, payload);
      if (res.data?.success) {
        const updatedBill = res.data.bill;
        const updatedItems = res.data.items || [];
        setBills((prev) => prev.map((b) => (b.id === updatedBill.id ? { ...b, ...updatedBill } : b)));
        setExpandedItemsCache((prev) => ({ ...prev, [updatedBill.id]: updatedItems }));
        setSelectedBill({ bill: updatedBill, items: updatedItems });
        setShowEditModal(false);
        setEditingBillData(null);
        setSuccessMsg(`Service bill ${updatedBill.billNumber} updated successfully!`);
        setTimeout(() => setSuccessMsg(''), 4000);
      }
    } catch (err) {
      console.error('Error updating service bill:', err);
      setError(err.response?.data?.error || 'Failed to update service bill');
    } finally {
      setSavingEdit(false);
    }
  };

  // Compute stats from current bills list
  const stats = useMemo(() => {
    const totalSales = bills.reduce((sum, b) => sum + (parseFloat(b.total) || 0), 0);
    const totalPaid = bills.reduce((sum, b) => sum + (parseFloat(b.paidAmount) || 0), 0);
    const totalDue = totalSales - totalPaid;
    const billCount = totalBills || bills.length;

    return {
      billCount,
      totalSales,
      totalPaid,
      totalDue,
    };
  }, [bills, totalBills]);

  // Reset all filters
  const handleResetFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setTimeFilter('all');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  // Export to Excel
  const exportToExcel = () => {
    if (!bills || bills.length === 0) return;

    const exportData = bills.map((bill) => ({
      'Bill Number': bill.billNumber,
      'Customer Name': bill.customerName,
      'Customer Phone': bill.customerPhone || 'N/A',
      'Vehicle Number': bill.vehicleNumber || 'N/A',
      'Total Amount': bill.total || 0,
      'Paid Amount': bill.paidAmount || 0,
      'Due Balance': ((bill.total || 0) - (bill.paidAmount || 0)).toFixed(2),
      'Payment Status': (bill.paymentStatus || 'PENDING').toUpperCase(),
      'Created Date': bill.createdAt ? new Date(bill.createdAt).toLocaleString() : 'N/A',
    }));

    const ws = leftAlignWorksheet(XLSX.utils.json_to_sheet(exportData));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Service Bills');
    const dateStr = new Date().toISOString().split('T')[0];
    XLSX.writeFile(wb, `service_bills_hps_${dateStr}.xlsx`);
  };

  // Export to PDF
  const exportToPDF = () => {
    if (!bills || bills.length === 0) return;

    const doc = new jsPDF('landscape');
    doc.setFontSize(16);
    doc.setTextColor(30, 41, 59);
    doc.text('Service Bills Report (HPS Series)', 14, 15);

    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 22);

    const tableColumn = [
      'Bill #',
      'Customer',
      'Phone',
      'Vehicle',
      'Total',
      'Paid',
      'Due Balance',
      'Status',
      'Date',
    ];

    const tableRows = bills.map((bill) => [
      bill.billNumber || '-',
      bill.customerName || 'Walk-in',
      bill.customerPhone || '-',
      bill.vehicleNumber || '-',
      `Rs. ${parseFloat(bill.total || 0).toFixed(2)}`,
      `Rs. ${parseFloat(bill.paidAmount || 0).toFixed(2)}`,
      `Rs. ${(parseFloat(bill.total || 0) - parseFloat(bill.paidAmount || 0)).toFixed(2)}`,
      (bill.paymentStatus || 'PENDING').toUpperCase(),
      bill.createdAt ? new Date(bill.createdAt).toLocaleDateString() : '-',
    ]);

    autoTable(doc, {
      startY: 28,
      head: [tableColumn],
      body: tableRows,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'left' },
      styles: { fontSize: 8, cellPadding: 3, halign: 'left' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });

    const dateStr = new Date().toISOString().split('T')[0];
    doc.save(`service_bills_hps_${dateStr}.pdf`);
  };

  // Print single service bill
  const printServiceBill = (billData) => {
    if (!billData) return;
    const bill = billData.bill || billData;
    const items = billData.items || [];
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Please allow popups to print the bill.');
      return;
    }

    const billNum = bill.billNumber || 'N/A';
    const custName = bill.customerName || 'Customer';
    const custPhone = bill.customerPhone || 'N/A';
    const custGst = bill.customerGST || '';
    const dateFormatted = bill.createdAt ? new Date(bill.createdAt).toLocaleString() : new Date().toLocaleString();
    const subtotal = parseFloat(bill.subtotal || 0).toFixed(2);
    const discount = parseFloat(bill.discount || 0).toFixed(2);
    const tax = parseFloat(bill.tax || 0).toFixed(2);
    const total = parseFloat(bill.total || 0).toFixed(2);
    const paid = parseFloat(bill.paidAmount || 0).toFixed(2);
    const due = (parseFloat(total) - parseFloat(paid)).toFixed(2);

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Service Invoice - ${billNum}</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; }
            body { padding: 30px; color: #1e293b; background: #fff; max-width: 820px; margin: 0 auto; }
            .header { text-align: center; border-bottom: 2px dashed #cbd5e1; padding-bottom: 20px; margin-bottom: 20px; }
            .company-name { font-size: 26px; font-weight: 800; color: #0f172a; letter-spacing: 0.5px; }
            .company-meta { font-size: 13px; color: #64748b; margin-top: 4px; }
            .bill-badge { display: inline-block; background: #0284c7; color: #fff; padding: 6px 16px; border-radius: 20px; font-weight: 700; font-size: 14px; margin-top: 12px; }
            .grid-meta { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; background: #f8fafc; padding: 14px 18px; border-radius: 8px; font-size: 13px; border: 1px solid #e2e8f0; }
            .grid-meta strong { color: #0f172a; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 13px; }
            th { background: #f1f5f9; color: #334155; font-weight: 700; padding: 10px 12px; text-align: left; border-bottom: 2px solid #cbd5e1; }
            td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; }
            .text-right { text-align: right; }
            .totals-container { margin-left: auto; width: 300px; margin-bottom: 24px; }
            .totals-row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 13px; color: #475569; }
            .totals-row.grand-total { font-size: 16px; font-weight: 800; color: #0f172a; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; padding: 8px 0; margin-top: 4px; }
            .footer { text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px dashed #cbd5e1; padding-top: 16px; margin-top: 20px; }
            @media print {
              body { padding: 10px; }
              @page { margin: 15mm; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <img src="${LUCKY_LOGO_DATA_URL}" alt="Lucky Aquarium Logo" style="max-width: 72px; margin-bottom: 6px; border-radius: 6px;" />
            <div class="company-name">Lucky Aquarium</div>
            <div class="company-meta">Workshop & Maintenance Service Center</div>
            <div class="company-meta">No.71, M.T.H.road (Opp padi post office), Padi, Chennai - 600 050</div>
            <div class="bill-badge">SERVICE INVOICE: ${billNum}</div>
          </div>

          <div class="grid-meta">
            <div>
              <p><strong>Customer:</strong> ${custName}</p>
              <p><strong>Phone:</strong> ${custPhone}</p>
              ${custGst ? `<p><strong>GSTIN:</strong> ${custGst}</p>` : ''}
              ${bill.customerAddress ? `<p><strong>Address:</strong> ${bill.customerAddress}</p>` : ''}
            </div>
            <div style="text-align: right;">
              <p><strong>Date & Time:</strong> ${dateFormatted}</p>
              ${bill.vehicleNumber ? `<p><strong>Vehicle No:</strong> ${bill.vehicleNumber}</p>` : ''}
              <p><strong>Status:</strong> ${(bill.paymentStatus || 'PENDING').toUpperCase()}</p>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th style="width: 40px;">#</th>
                <th>Service Name</th>
                <th>Description</th>
                <th class="text-right">Price</th>
                <th class="text-right">Qty</th>
                <th class="text-right">GST %</th>
                <th class="text-right">GST Amt</th>
                <th class="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              ${items.length > 0 ? items.map((item, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td><strong>${item.serviceName || item.name || 'Service'}</strong></td>
                  <td>${item.serviceDescription || item.description || '-'}</td>
                  <td class="text-right">&#8377;${parseFloat(item.price || 0).toFixed(2)}</td>
                  <td class="text-right">${item.quantity || 1}</td>
                  <td class="text-right">${item.gstRate || 0}%</td>
                  <td class="text-right">&#8377;${parseFloat(item.gstAmount || 0).toFixed(2)}</td>
                  <td class="text-right"><strong>&#8377;${parseFloat(item.total || 0).toFixed(2)}</strong></td>
                </tr>
              `).join('') : `
                <tr><td colspan="8" style="text-align:center; padding: 20px; color:#94a3b8;">No service item details recorded</td></tr>
              `}
            </tbody>
          </table>

          <div class="totals-container">
            <div class="totals-row">
              <span>Subtotal:</span>
              <span>&#8377;${subtotal}</span>
            </div>
            ${parseFloat(tax) > 0 ? `
              <div class="totals-row">
                <span>Tax (GST):</span>
                <span>+&#8377;${tax}</span>
              </div>
            ` : ''}
            ${parseFloat(discount) > 0 ? `
              <div class="totals-row" style="color: #10b981;">
                <span>Discount:</span>
                <span>-&#8377;${discount}</span>
              </div>
            ` : ''}
            <div class="totals-row grand-total">
              <span>Grand Total:</span>
              <span>&#8377;${total}</span>
            </div>
            <div class="totals-row">
              <span>Amount Paid:</span>
              <span style="color: #10b981; font-weight: 600;">&#8377;${paid}</span>
            </div>
            <div class="totals-row">
              <span>Due Balance:</span>
              <span style="color: ${parseFloat(due) > 0 ? '#ef4444' : '#10b981'}; font-weight: 700;">&#8377;${due}</span>
            </div>
          </div>

          <div class="footer">
            <p>Thank you for choosing our service workshop!</p>
            <p>This is a computer generated invoice and does not require a physical signature.</p>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 400);
  };

  // Status badge styling helper
  const renderStatusBadge = (status) => {
    const s = (status || 'pending').toLowerCase();
    let bg = 'rgba(239, 68, 68, 0.15)';
    let color = '#f87171';
    let border = 'rgba(239, 68, 68, 0.3)';
    let text = 'Pending';

    if (s === 'paid') {
      bg = 'rgba(16, 185, 129, 0.15)';
      color = '#34d399';
      border = 'rgba(16, 185, 129, 0.3)';
      text = 'Paid';
    } else if (s === 'partial') {
      bg = 'rgba(245, 158, 11, 0.15)';
      color = '#fbbf24';
      border = 'rgba(245, 158, 11, 0.3)';
      text = 'Partial';
    }

    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '3px 10px',
          borderRadius: '9999px',
          fontSize: '11px',
          fontWeight: '700',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
          backgroundColor: bg,
          color: color,
          border: `1px solid ${border}`,
        }}
      >
        <span
          style={{
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            backgroundColor: color,
          }}
        />
        {text}
      </span>
    );
  };

  const styles = {
    container: {
      padding: '24px',
      color: '#f8fafc',
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      maxWidth: '1500px',
      margin: '0 auto',
    },
    header: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '24px',
      flexWrap: 'wrap',
      gap: '16px',
    },
    titleSection: {
      display: 'flex',
      alignItems: 'center',
      gap: '14px',
    },
    titleIconWrap: {
      width: '52px',
      height: '52px',
      borderRadius: '14px',
      background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.25), rgba(3, 105, 161, 0.15))',
      border: '1px solid rgba(2, 132, 199, 0.4)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#38bdf8',
      boxShadow: '0 8px 16px rgba(0, 0, 0, 0.25)',
    },
    title: {
      fontSize: '26px',
      fontWeight: '800',
      color: '#f8fafc',
      letterSpacing: '-0.02em',
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      margin: 0,
    },
    subtitle: {
      color: '#94a3b8',
      fontSize: '13px',
      marginTop: '4px',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
    },
    badgeLive: {
      background: 'rgba(2, 132, 199, 0.2)',
      color: '#38bdf8',
      border: '1px solid rgba(2, 132, 199, 0.4)',
      padding: '2px 9px',
      borderRadius: '20px',
      fontSize: '11px',
      fontWeight: '600',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
    },
    actionGroup: {
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      flexWrap: 'wrap',
    },
    btn: {
      padding: '9px 14px',
      borderRadius: '8px',
      fontWeight: '600',
      fontSize: '13px',
      border: 'none',
      cursor: 'pointer',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '8px',
      transition: 'all 0.2s ease',
      outline: 'none',
    },
    btnPrimary: {
      background: 'linear-gradient(135deg, #0284c7, #0369a1)',
      color: '#ffffff',
      boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)',
    },
    btnSecondary: {
      background: '#1e293b',
      color: '#e2e8f0',
      border: '1px solid #334155',
    },
    btnExcel: {
      background: '#1e293b',
      color: '#34d399',
      border: '1px solid rgba(52, 211, 153, 0.3)',
    },
    btnPdf: {
      background: '#1e293b',
      color: '#f87171',
      border: '1px solid rgba(248, 113, 113, 0.3)',
    },
    statsGrid: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
      gap: '16px',
      marginBottom: '24px',
    },
    statCard: {
      background: 'linear-gradient(145deg, #1e293b, #0f172a)',
      border: '1px solid #334155',
      borderRadius: '14px',
      padding: '18px 20px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      boxShadow: '0 10px 25px rgba(0, 0, 0, 0.25)',
    },
    statIconWrap: (color, bg) => ({
      width: '46px',
      height: '46px',
      borderRadius: '12px',
      background: bg,
      border: `1px solid ${color}`,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: color,
    }),
    statLabel: {
      fontSize: '12px',
      fontWeight: '600',
      color: '#94a3b8',
      textTransform: 'uppercase',
      letterSpacing: '0.5px',
      marginBottom: '4px',
    },
    statValue: {
      fontSize: '22px',
      fontWeight: '800',
      color: '#f8fafc',
    },
    filterCard: {
      background: 'linear-gradient(145deg, #1e293b, #0f172a)',
      borderRadius: '14px',
      border: '1px solid #334155',
      padding: '18px 20px',
      marginBottom: '20px',
      boxShadow: '0 8px 20px rgba(0, 0, 0, 0.2)',
    },
    filterRowTop: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: '12px',
      marginBottom: '16px',
    },
    timeFilters: {
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      flexWrap: 'wrap',
    },
    timePill: (active) => ({
      padding: '6px 12px',
      borderRadius: '8px',
      fontSize: '12px',
      fontWeight: '600',
      border: active ? '1px solid #0284c7' : '1px solid #334155',
      background: active ? 'rgba(2, 132, 199, 0.2)' : '#0f172a',
      color: active ? '#38bdf8' : '#94a3b8',
      cursor: 'pointer',
      transition: 'all 0.2s ease',
    }),
    filterGrid: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
      gap: '12px',
      alignItems: 'center',
    },
    inputWrapper: {
      position: 'relative',
      width: '100%',
    },
    inputIcon: {
      position: 'absolute',
      left: '12px',
      top: '50%',
      transform: 'translateY(-50%)',
      color: '#64748b',
    },
    input: {
      width: '100%',
      padding: '9px 12px 9px 36px',
      background: '#0f172a',
      color: '#f8fafc',
      border: '1px solid #334155',
      borderRadius: '8px',
      fontSize: '13px',
      outline: 'none',
      boxSizing: 'border-box',
    },
    select: {
      width: '100%',
      padding: '9px 12px',
      background: '#0f172a',
      color: '#f8fafc',
      border: '1px solid #334155',
      borderRadius: '8px',
      fontSize: '13px',
      outline: 'none',
      cursor: 'pointer',
      boxSizing: 'border-box',
    },
    dateInput: {
      width: '100%',
      padding: '8px 12px',
      background: '#0f172a',
      color: '#f8fafc',
      border: '1px solid #334155',
      borderRadius: '8px',
      fontSize: '12px',
      outline: 'none',
      boxSizing: 'border-box',
    },
    tableContainer: {
      background: 'linear-gradient(145deg, #1e293b, #0f172a)',
      borderRadius: '14px',
      border: '1px solid #334155',
      overflowX: 'auto',
      boxShadow: '0 12px 30px rgba(0, 0, 0, 0.3)',
      marginBottom: '20px',
    },
    table: {
      width: '100%',
      borderCollapse: 'collapse',
      fontSize: '13px',
      textAlign: 'left',
    },
    th: {
      padding: '12px 16px',
      background: '#0f172a',
      color: '#94a3b8',
      fontSize: '11px',
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: '0.6px',
      borderBottom: '1px solid #334155',
      whiteSpace: 'nowrap',
    },
    tr: {
      borderBottom: '1px solid #1e293b',
      transition: 'background-color 0.15s ease',
    },
    td: {
      padding: '13px 16px',
      color: '#f1f5f9',
      verticalAlign: 'middle',
    },
    actionBtn: {
      width: '32px',
      height: '32px',
      borderRadius: '6px',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      border: '1px solid #334155',
      background: '#0f172a',
      color: '#cbd5e1',
      cursor: 'pointer',
      transition: 'all 0.15s ease',
      marginRight: '6px',
    },
    subTableWrap: {
      background: 'rgba(15, 23, 42, 0.95)',
      padding: '16px 20px',
      borderRadius: '10px',
      margin: '8px 16px 16px 16px',
      border: '1px solid #334155',
      boxShadow: 'inset 0 2px 8px rgba(0, 0, 0, 0.3)',
    },
    pagination: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '12px 18px',
      borderTop: '1px solid #334155',
      background: '#0f172a',
      flexWrap: 'wrap',
      gap: '10px',
    },
    modalOverlay: {
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.8)',
      backdropFilter: 'blur(6px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '20px',
    },
    modalContent: {
      background: 'linear-gradient(145deg, #1e293b, #0f172a)',
      borderRadius: '16px',
      border: '1px solid #334155',
      width: '100%',
      maxWidth: '850px',
      maxHeight: '90vh',
      overflowY: 'auto',
      boxShadow: '0 25px 60px rgba(0, 0, 0, 0.6)',
      color: '#f8fafc',
    },
    modalHeader: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '20px 24px',
      borderBottom: '1px solid #334155',
      background: 'rgba(15, 23, 42, 0.6)',
    },
    modalBody: {
      padding: '24px',
    },
    modalFooter: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: '12px',
      padding: '16px 24px',
      borderTop: '1px solid #334155',
      background: 'rgba(15, 23, 42, 0.6)',
    },
  };

  return (
    <div style={styles.container}>
      {/* Top Header */}
      <div style={styles.header}>
        <div style={styles.titleSection}>
          <div style={styles.titleIconWrap}>
            <Wrench size={26} />
          </div>
          <div>
            <h1 style={styles.title}>
              Service Bills
              <span style={styles.badgeLive}>
                <Receipt size={12} /> HPS Series
              </span>
            </h1>
            <div style={styles.subtitle}>
              <span>Track, filter, and inspect workshop maintenance & service invoices</span>
              <span>•</span>
              <span>Updated: {lastUpdated.toLocaleTimeString()}</span>
            </div>
          </div>
        </div>

        <div style={styles.actionGroup}>
          <button
            style={{ ...styles.btn, ...styles.btnSecondary }}
            onClick={fetchBills}
            title="Reload service bills"
            disabled={loading}
          >
            <RefreshCw size={15} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            Refresh
          </button>

          <button
            style={{ ...styles.btn, ...styles.btnExcel }}
            onClick={exportToExcel}
            title="Export bills to Excel spreadsheet"
          >
            <FileSpreadsheet size={15} />
            Excel
          </button>

          <button
            style={{ ...styles.btn, ...styles.btnPdf }}
            onClick={exportToPDF}
            title="Export bills to PDF report"
          >
            <FileText size={15} />
            PDF
          </button>
        </div>
      </div>

      {/* Stats Summary Cards */}
      <div style={styles.statsGrid}>
        <div style={styles.statCard}>
          <div>
            <div style={styles.statLabel}>Total Service Bills</div>
            <div style={styles.statValue}>{stats.billCount.toLocaleString()}</div>
          </div>
          <div style={styles.statIconWrap('#38bdf8', 'rgba(2, 132, 199, 0.15)')}>
            <Receipt size={22} />
          </div>
        </div>

        <div style={styles.statCard}>
          <div>
            <div style={styles.statLabel}>Total Service Revenue</div>
            <div style={{ ...styles.statValue, color: '#34d399' }}>
              ₹{stats.totalSales.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div style={styles.statIconWrap('#34d399', 'rgba(16, 185, 129, 0.15)')}>
            <IndianRupee size={22} />
          </div>
        </div>

        <div style={styles.statCard}>
          <div>
            <div style={styles.statLabel}>Collected Amount</div>
            <div style={{ ...styles.statValue, color: '#60a5fa' }}>
              ₹{stats.totalPaid.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div style={styles.statIconWrap('#60a5fa', 'rgba(59, 130, 246, 0.15)')}>
            <Wallet size={22} />
          </div>
        </div>

        <div style={styles.statCard}>
          <div>
            <div style={styles.statLabel}>Outstanding Balance</div>
            <div style={{ ...styles.statValue, color: stats.totalDue > 0 ? '#f87171' : '#34d399' }}>
              ₹{stats.totalDue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div style={styles.statIconWrap(stats.totalDue > 0 ? '#f87171' : '#34d399', 'rgba(239, 68, 68, 0.15)')}>
            <CreditCard size={22} />
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div style={styles.filterCard}>
        <div style={styles.filterRowTop}>
          <div style={styles.timeFilters}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#94a3b8', marginRight: '4px' }}>
              RANGE:
            </span>
            {[
              { id: 'all', label: 'All Bills' },
              { id: 'today', label: 'Today' },
              { id: 'week', label: 'Last 7 Days' },
              { id: 'month', label: 'This Month' },
              { id: 'custom', label: 'Custom' },
            ].map((pill) => (
              <button
                key={pill.id}
                style={styles.timePill(timeFilter === pill.id)}
                onClick={() => setTimeFilter(pill.id)}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <button
            style={{
              ...styles.btn,
              ...styles.btnSecondary,
              padding: '6px 12px',
              fontSize: '12px',
            }}
            onClick={handleResetFilters}
            title="Clear all filters"
          >
            <RotateCcw size={13} />
            Reset Filters
          </button>
        </div>

        <div style={styles.filterGrid}>
          {/* Customer Search */}
          <div style={styles.inputWrapper}>
            <Search size={15} style={styles.inputIcon} />
            <input
              type="text"
              placeholder="Search by customer name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={styles.input}
            />
          </div>

          {/* Payment Status */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={styles.select}
            >
              <option value="all">All Payment Status</option>
              <option value="paid">Paid</option>
              <option value="partial">Partial</option>
              <option value="pending">Pending</option>
            </select>
          </div>

          {/* Custom Date Pickers */}
          {timeFilter === 'custom' && (
            <>
              <div>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  style={styles.dateInput}
                  title="From Date"
                />
              </div>
              <div>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  style={styles.dateInput}
                  title="To Date"
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Success alert */}
      {successMsg && (
        <div
          style={{
            backgroundColor: 'rgba(16, 185, 129, 0.15)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            color: '#34d399',
            padding: '12px 16px',
            borderRadius: '10px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px',
            fontWeight: '600',
          }}
        >
          <span>✅ {successMsg}</span>
        </div>
      )}

      {/* Error alert */}
      {error && (
        <div
          style={{
            backgroundColor: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#f87171',
            padding: '12px 16px',
            borderRadius: '10px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px',
          }}
        >
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Main Table */}
      <div style={styles.tableContainer}>
        <div style={{ overflowX: 'auto' }}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={{ ...styles.th, width: '40px', textAlign: 'center' }}></th>
                <th style={styles.th}>BILL NUMBER</th>
                <th style={styles.th}>CUSTOMER NAME</th>
                <th style={styles.th}>PHONE</th>
                <th style={{ ...styles.th, textAlign: 'right' }}>TOTAL</th>
                <th style={{ ...styles.th, textAlign: 'right' }}>PAID</th>
                <th style={{ ...styles.th, textAlign: 'right' }}>DUE</th>
                <th style={styles.th}>STATUS</th>
                <th style={styles.th}>ATTACHMENT</th>
                <th style={styles.th}>DATE</th>
                <th style={{ ...styles.th, textAlign: 'center' }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: 'center', padding: '60px 20px', color: '#94a3b8' }}>
                    <RefreshCw size={28} style={{ animation: 'spin 1s linear infinite', margin: '0 auto 12px' }} />
                    <div>Loading service bills...</div>
                  </td>
                </tr>
              ) : bills.length === 0 ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: 'center', padding: '60px 20px', color: '#94a3b8' }}>
                    <Receipt size={36} style={{ opacity: 0.4, margin: '0 auto 12px' }} />
                    <div style={{ fontSize: '15px', fontWeight: '600', color: '#e2e8f0', marginBottom: '4px' }}>
                      No service bills found
                    </div>
                    <div style={{ fontSize: '13px' }}>
                      No HPS series bills match your search criteria.
                    </div>
                  </td>
                </tr>
              ) : (
                bills.map((bill) => {
                  const billTotal = parseFloat(bill.total || 0);
                  const billPaid = parseFloat(bill.paidAmount || 0);
                  const due = billTotal - billPaid;
                  const isExpanded = !!expandedRows[bill.id];
                  const items = expandedItemsCache[bill.id] || [];
                  const isLoadingItems = !!loadingItems[bill.id];

                  return (
                    <React.Fragment key={bill.id}>
                      <tr
                        style={{
                          ...styles.tr,
                          backgroundColor: isExpanded ? 'rgba(2, 132, 199, 0.05)' : 'transparent',
                        }}
                        onMouseEnter={(e) => {
                          if (!isExpanded) e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.03)';
                        }}
                        onMouseLeave={(e) => {
                          if (!isExpanded) e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        {/* Expand Row Toggle */}
                        <td style={{ ...styles.td, textAlign: 'center', width: '40px' }}>
                          <button
                            style={styles.actionBtn}
                            onClick={() => openEditModal(bill)}
                            title="Edit Service Bill"
                            onMouseEnter={(e) => {
                              e.currentTarget.style.color = '#fbbf24';
                              e.currentTarget.style.borderColor = '#fbbf24';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.color = '#cbd5e1';
                              e.currentTarget.style.borderColor = '#334155';
                            }}
                          >
                            <Edit size={15} />
                          </button>

                          <button
                            style={{
                              ...styles.actionBtn,
                              marginRight: 0,
                              borderColor: isExpanded ? '#0284c7' : '#334155',
                              color: isExpanded ? '#38bdf8' : '#94a3b8',
                            }}
                            onClick={() => toggleRowExpand(bill.id)}
                            title={isExpanded ? 'Collapse service items' : 'Expand service items'}
                          >
                            {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          </button>
                        </td>

                        {/* Bill Number */}
                        <td style={styles.td}>
                          <div style={{ fontWeight: '700', color: '#38bdf8', fontSize: '13px' }}>
                            {bill.billNumber}
                          </div>
                          {bill.vehicleNumber && (
                            <div style={{ fontSize: '11px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '3px' }}>
                              <Car size={10} /> {bill.vehicleNumber}
                            </div>
                          )}
                        </td>

                        {/* Customer */}
                        <td style={styles.td}>
                          <div style={{ fontWeight: '600', color: '#f8fafc' }}>
                            {bill.customerName || 'Walk-in Customer'}
                          </div>
                        </td>

                        {/* Phone */}
                        <td style={styles.td}>
                          {bill.customerPhone ? (
                            <div style={{ fontSize: '12px', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Phone size={11} color="#64748b" /> {bill.customerPhone}
                            </div>
                          ) : (
                            <span style={{ color: '#64748b' }}>-</span>
                          )}
                        </td>

                        {/* Total */}
                        <td style={{ ...styles.td, textAlign: 'right', fontWeight: '700', color: '#f8fafc' }}>
                          ₹{billTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>

                        {/* Paid */}
                        <td style={{ ...styles.td, textAlign: 'right', color: '#34d399', fontWeight: '600' }}>
                          ₹{billPaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>

                        {/* Due */}
                        <td style={{ ...styles.td, textAlign: 'right', fontWeight: '600', color: due > 0 ? '#f87171' : '#94a3b8' }}>
                          ₹{due > 0 ? due.toFixed(2) : '0.00'}
                        </td>

                        {/* Status */}
                        <td style={styles.td}>
                          {renderStatusBadge(bill.paymentStatus)}
                        </td>

                        {/* Attachment */}
                        <td style={styles.td}>
                          {bill.attachment ? (
                            <a
                              href={bill.attachment.startsWith('http') ? bill.attachment : `${BASE_URL}${bill.attachment}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                color: '#38bdf8',
                                fontSize: '12px',
                                fontWeight: '600',
                                textDecoration: 'underline',
                              }}
                              title="View Attachment"
                            >
                              <Paperclip size={13} /> View
                            </a>
                          ) : (
                            <span style={{ color: '#64748b', fontSize: '12px' }}>-</span>
                          )}
                        </td>

                        {/* Date */}
                        <td style={styles.td}>
                          <div style={{ fontSize: '12px', color: '#e2e8f0' }}>
                            {bill.createdAt ? new Date(bill.createdAt).toLocaleDateString() : '-'}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>
                            {bill.createdAt ? new Date(bill.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                          </div>
                        </td>

                        {/* Actions */}
                        <td style={{ ...styles.td, textAlign: 'center' }}>
                          <button
                            style={styles.actionBtn}
                            onClick={() => fetchBillDetails(bill.id)}
                            title="View Full Bill Details"
                            onMouseEnter={(e) => {
                              e.currentTarget.style.color = '#38bdf8';
                              e.currentTarget.style.borderColor = '#38bdf8';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.color = '#cbd5e1';
                              e.currentTarget.style.borderColor = '#334155';
                            }}
                          >
                            <Eye size={15} />
                          </button>

                          <button
                            style={styles.actionBtn}
                            onClick={() => {
                              fetchBillDetails(bill.id).then(() => {
                                printServiceBill({ bill, items: expandedItemsCache[bill.id] || [] });
                              });
                            }}
                            title="Print Service Bill"
                            onMouseEnter={(e) => {
                              e.currentTarget.style.color = '#34d399';
                              e.currentTarget.style.borderColor = '#34d399';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.color = '#cbd5e1';
                              e.currentTarget.style.borderColor = '#334155';
                            }}
                          >
                            <Printer size={15} />
                          </button>

                          <button
                            style={styles.actionBtn}
                            onClick={() => openEditModal(bill)}
                            title="Edit Service Bill"
                            onMouseEnter={(e) => {
                              e.currentTarget.style.color = '#fbbf24';
                              e.currentTarget.style.borderColor = '#fbbf24';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.color = '#cbd5e1';
                              e.currentTarget.style.borderColor = '#334155';
                            }}
                          >
                            <Edit size={15} />
                          </button>

                          <button
                            style={{
                              ...styles.actionBtn,
                              marginRight: 0,
                              opacity: deletingBillId === bill.id ? 0.6 : 1,
                              cursor: deletingBillId === bill.id ? 'wait' : 'pointer',
                            }}
                            onClick={() => handleDeleteBill(bill)}
                            title="Delete Service Bill"
                            disabled={deletingBillId === bill.id}
                            onMouseEnter={(e) => {
                              if (deletingBillId !== bill.id) {
                                e.currentTarget.style.color = '#f87171';
                                e.currentTarget.style.borderColor = '#ef4444';
                              }
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.color = '#cbd5e1';
                              e.currentTarget.style.borderColor = '#334155';
                            }}
                          >
                            {deletingBillId === bill.id ? (
                              <RefreshCw size={15} style={{ animation: 'spin 1s linear infinite' }} />
                            ) : (
                              <Trash2 size={15} />
                            )}
                          </button>
                        </td>
                      </tr>

                      {/* Expanded Sub-Row showing Service Items */}
                      {isExpanded && (
                        <tr>
                          <td colSpan={11} style={{ padding: 0, backgroundColor: 'rgba(15, 23, 42, 0.4)' }}>
                            <div style={styles.subTableWrap}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                                <div style={{ fontSize: '13px', fontWeight: '700', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <Layers size={14} /> Billed Service Items for {bill.billNumber}
                                </div>
                                <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                                  {items.length} {items.length === 1 ? 'service item' : 'service items'}
                                </span>
                              </div>

                              {isLoadingItems ? (
                                <div style={{ textAlign: 'center', padding: '20px', color: '#94a3b8' }}>
                                  <RefreshCw size={18} style={{ animation: 'spin 1s linear infinite', margin: '0 auto 6px' }} />
                                  <div style={{ fontSize: '12px' }}>Loading services...</div>
                                </div>
                              ) : items.length > 0 ? (
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                                  <thead>
                                    <tr style={{ background: '#090d16', borderBottom: '1px solid #1e293b' }}>
                                      <th style={{ padding: '8px 12px', textAlign: 'left', color: '#94a3b8' }}>Service Name</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'left', color: '#94a3b8' }}>Description</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'right', color: '#94a3b8' }}>Price</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'right', color: '#94a3b8' }}>Qty</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'right', color: '#94a3b8' }}>GST %</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'right', color: '#94a3b8' }}>GST Amount</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'right', color: '#94a3b8' }}>Total</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {items.map((item) => (
                                      <tr key={item.id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.05)' }}>
                                        <td style={{ padding: '8px 12px', color: '#f8fafc', fontWeight: '600' }}>
                                          {item.serviceName}
                                          {item.entryType === 'item' && (
                                            <span style={{ marginLeft: '6px', fontSize: '10px', color: '#34d399', fontWeight: '700' }}>
                                              [ITEM]
                                            </span>
                                          )}
                                        </td>
                                        <td style={{ padding: '8px 12px', color: '#94a3b8' }}>
                                          {item.serviceDescription || [
                                            item.model ? `Model: ${item.model}` : '',
                                            item.type ? `Type: ${item.type}` : '',
                                            item.warranty ? `Warranty: ${item.warranty}` : ''
                                          ].filter(Boolean).join(' | ') || '-'}
                                        </td>
                                        <td style={{ padding: '8px 12px', textAlign: 'right', color: '#cbd5e1' }}>
                                          ₹{parseFloat(item.price || 0).toFixed(2)}
                                        </td>
                                        <td style={{ padding: '8px 12px', textAlign: 'right', color: '#f8fafc' }}>
                                          {item.quantity}
                                        </td>
                                        <td style={{ padding: '8px 12px', textAlign: 'right', color: '#cbd5e1' }}>
                                          {item.gstRate}%
                                        </td>
                                        <td style={{ padding: '8px 12px', textAlign: 'right', color: '#cbd5e1' }}>
                                          ₹{parseFloat(item.gstAmount || 0).toFixed(2)}
                                        </td>
                                        <td style={{ padding: '8px 12px', textAlign: 'right', color: '#34d399', fontWeight: '600' }}>
                                          ₹{parseFloat(item.total || 0).toFixed(2)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              ) : (
                                <div style={{ textAlign: 'center', padding: '14px', color: '#94a3b8', fontSize: '12px' }}>
                                  No service item records attached to this bill.
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Toolbar */}
        <div style={styles.pagination}>
          <div style={{ fontSize: '13px', color: '#94a3b8' }}>
            Showing <strong>{bills.length > 0 ? (page - 1) * rowsPerPage + 1 : 0}</strong> -{' '}
            <strong>{Math.min(page * rowsPerPage, totalBills)}</strong> of <strong>{totalBills}</strong> bills
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              style={{
                ...styles.btn,
                ...styles.btnSecondary,
                padding: '6px 12px',
                fontSize: '12px',
                opacity: page === 1 ? 0.5 : 1,
                cursor: page === 1 ? 'not-allowed' : 'pointer',
              }}
              onClick={() => setPage((p) => Math.max(p - 1, 1))}
              disabled={page === 1}
            >
              <ChevronLeft size={14} /> Previous
            </button>

            <span style={{ fontSize: '13px', color: '#cbd5e1', padding: '0 8px' }}>
              Page <strong>{page}</strong> of <strong>{totalPages || 1}</strong>
            </span>

            <button
              style={{
                ...styles.btn,
                ...styles.btnSecondary,
                padding: '6px 12px',
                fontSize: '12px',
                opacity: page >= totalPages ? 0.5 : 1,
                cursor: page >= totalPages ? 'not-allowed' : 'pointer',
              }}
              onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
              disabled={page >= totalPages}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Bill Details Modal */}
      {openDialog && selectedBill && (
        <div style={styles.modalOverlay} onClick={() => setOpenDialog(false)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div style={styles.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(2, 132, 199, 0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#38bdf8',
                  }}
                >
                  <Wrench size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '700', color: '#f8fafc' }}>
                    Service Bill: {selectedBill.bill?.billNumber}
                  </h3>
                  <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                    {selectedBill.bill?.createdAt ? new Date(selectedBill.bill.createdAt).toLocaleString() : ''}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {renderStatusBadge(selectedBill.bill?.paymentStatus)}
                <button
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                  onClick={() => setOpenDialog(false)}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div style={styles.modalBody}>
              {dialogLoading ? (
                <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                  <RefreshCw size={24} style={{ animation: 'spin 1s linear infinite', margin: '0 auto 8px' }} />
                  <div>Loading bill details...</div>
                </div>
              ) : (
                <>
                  {/* Customer Information Cards */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                      gap: '16px',
                      marginBottom: '20px',
                    }}
                  >
                    <div
                      style={{
                        background: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '10px',
                        padding: '14px 16px',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '12px',
                          fontWeight: '700',
                          color: '#38bdf8',
                          textTransform: 'uppercase',
                          marginBottom: '8px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <Building2 size={13} /> Customer Information
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: '600', color: '#f8fafc', marginBottom: '4px' }}>
                        {selectedBill.bill?.customerName || 'Walk-in Customer'}
                      </div>
                      <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '2px' }}>
                        Phone: {selectedBill.bill?.customerPhone || 'N/A'}
                      </div>
                      {selectedBill.bill?.customerEmail && (
                        <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '2px' }}>
                          Email: {selectedBill.bill.customerEmail}
                        </div>
                      )}
                      {selectedBill.bill?.customerGST && (
                        <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '2px' }}>
                          GSTIN: {selectedBill.bill.customerGST}
                        </div>
                      )}
                    </div>

                    <div
                      style={{
                        background: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '10px',
                        padding: '14px 16px',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '12px',
                          fontWeight: '700',
                          color: '#34d399',
                          textTransform: 'uppercase',
                          marginBottom: '8px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <Car size={13} /> Vehicle & Service Details
                      </div>
                      <div style={{ fontSize: '13px', color: '#f8fafc', marginBottom: '4px' }}>
                        Vehicle No: <strong>{selectedBill.bill?.vehicleNumber || 'N/A'}</strong>
                      </div>
                      <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '2px' }}>
                        Customer Type: {(selectedBill.bill?.customerType || 'Regular').toUpperCase()}
                      </div>
                      {selectedBill.bill?.customerAddress && (
                        <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '4px' }}>
                          Address: {selectedBill.bill.customerAddress}
                        </div>
                      )}
                      {selectedBill.bill?.attachment && (
                        <div style={{ fontSize: '12px', marginTop: '6px' }}>
                          <a
                            href={selectedBill.bill.attachment.startsWith('http') ? selectedBill.bill.attachment : `${BASE_URL}${selectedBill.bill.attachment}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              color: '#38bdf8',
                              fontWeight: '600',
                              textDecoration: 'underline',
                            }}
                          >
                            <Paperclip size={13} /> View Attachment
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Service Items Table */}
                  <div
                    style={{
                      background: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '10px',
                      overflow: 'hidden',
                      marginBottom: '20px',
                    }}
                  >
                    <div
                      style={{
                        padding: '10px 16px',
                        background: 'rgba(255, 255, 255, 0.03)',
                        borderBottom: '1px solid #334155',
                        fontSize: '12px',
                        fontWeight: '700',
                        color: '#94a3b8',
                        textTransform: 'uppercase',
                      }}
                    >
                      Service Items
                    </div>

                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                      <thead>
                        <tr style={{ background: '#0a0f1d', borderBottom: '1px solid #1e293b' }}>
                          <th style={{ padding: '8px 14px', textAlign: 'left', color: '#94a3b8' }}>Service</th>
                          <th style={{ padding: '8px 14px', textAlign: 'left', color: '#94a3b8' }}>Description</th>
                          <th style={{ padding: '8px 14px', textAlign: 'right', color: '#94a3b8' }}>Price</th>
                          <th style={{ padding: '8px 14px', textAlign: 'right', color: '#94a3b8' }}>Qty</th>
                          <th style={{ padding: '8px 14px', textAlign: 'right', color: '#94a3b8' }}>GST %</th>
                          <th style={{ padding: '8px 14px', textAlign: 'right', color: '#94a3b8' }}>GST Amt</th>
                          <th style={{ padding: '8px 14px', textAlign: 'right', color: '#94a3b8' }}>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedBill.items && selectedBill.items.length > 0 ? (
                          selectedBill.items.map((item, idx) => (
                            <tr key={item.id || idx} style={{ borderBottom: '1px solid #1e293b' }}>
                              <td style={{ padding: '9px 14px', color: '#f8fafc', fontWeight: '600' }}>
                                {item.serviceName}
                                {item.entryType === 'item' && (
                                  <span style={{ marginLeft: '6px', fontSize: '10px', color: '#34d399', fontWeight: '700' }}>
                                    [ITEM]
                                  </span>
                                )}
                              </td>
                              <td style={{ padding: '9px 14px', color: '#94a3b8' }}>
                                {item.serviceDescription || [
                                  item.model ? `Model: ${item.model}` : '',
                                  item.type ? `Type: ${item.type}` : '',
                                  item.warranty ? `Warranty: ${item.warranty}` : ''
                                ].filter(Boolean).join(' | ') || '-'}
                              </td>
                              <td style={{ padding: '9px 14px', textAlign: 'right', color: '#cbd5e1' }}>
                                ₹{parseFloat(item.price || 0).toFixed(2)}
                              </td>
                              <td style={{ padding: '9px 14px', textAlign: 'right', color: '#f8fafc' }}>
                                {item.quantity}
                              </td>
                              <td style={{ padding: '9px 14px', textAlign: 'right', color: '#cbd5e1' }}>
                                {item.gstRate}%
                              </td>
                              <td style={{ padding: '9px 14px', textAlign: 'right', color: '#cbd5e1' }}>
                                ₹{parseFloat(item.gstAmount || 0).toFixed(2)}
                              </td>
                              <td style={{ padding: '9px 14px', textAlign: 'right', color: '#34d399', fontWeight: '600' }}>
                                ₹{parseFloat(item.total || 0).toFixed(2)}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={7} style={{ textAlign: 'center', padding: '16px', color: '#64748b' }}>
                              No items found
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Summary Totals */}
                  <div
                    style={{
                      background: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '10px',
                      padding: '16px 20px',
                      maxWidth: '340px',
                      marginLeft: 'auto',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: '13px', color: '#94a3b8' }}>
                      <span>Subtotal:</span>
                      <span style={{ color: '#f8fafc' }}>₹{parseFloat(selectedBill.bill?.subtotal || 0).toFixed(2)}</span>
                    </div>
                    {parseFloat(selectedBill.bill?.tax || 0) > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: '13px', color: '#94a3b8' }}>
                        <span>Tax (GST):</span>
                        <span style={{ color: '#f8fafc' }}>+₹{parseFloat(selectedBill.bill.tax).toFixed(2)}</span>
                      </div>
                    )}
                    {parseFloat(selectedBill.bill?.discount || 0) > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: '13px', color: '#34d399' }}>
                        <span>Discount:</span>
                        <span>-₹{parseFloat(selectedBill.bill.discount).toFixed(2)}</span>
                      </div>
                    )}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '8px 0',
                        marginTop: '4px',
                        borderTop: '1px solid #334155',
                        borderBottom: '1px solid #334155',
                        fontSize: '16px',
                        fontWeight: '800',
                        color: '#f8fafc',
                      }}
                    >
                      <span>Grand Total:</span>
                      <span style={{ color: '#38bdf8' }}>₹{parseFloat(selectedBill.bill?.total || 0).toFixed(2)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0 2px 0', fontSize: '13px', color: '#34d399', fontWeight: '600' }}>
                      <span>Amount Paid:</span>
                      <span>₹{parseFloat(selectedBill.bill?.paidAmount || 0).toFixed(2)}</span>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '2px 0',
                        fontSize: '13px',
                        fontWeight: '700',
                        color:
                          parseFloat(selectedBill.bill?.total || 0) - parseFloat(selectedBill.bill?.paidAmount || 0) > 0
                            ? '#f87171'
                            : '#34d399',
                      }}
                    >
                      <span>Due Balance:</span>
                      <span>
                        ₹{(parseFloat(selectedBill.bill?.total || 0) - parseFloat(selectedBill.bill?.paidAmount || 0)).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div style={styles.modalFooter}>
              <button
                style={{
                  ...styles.btn,
                  background: '#f59e0b',
                  color: '#0f172a',
                }}
                onClick={() => selectedBill && openEditModal(selectedBill)}
              >
                <Edit size={15} />
                Edit
              </button>
              <button
                style={{
                  ...styles.btn,
                  background: '#ef4444',
                  color: '#ffffff',
                  opacity: deletingBillId === selectedBill?.bill?.id ? 0.6 : 1,
                  cursor: deletingBillId === selectedBill?.bill?.id ? 'wait' : 'pointer',
                }}
                onClick={() => selectedBill?.bill && handleDeleteBill(selectedBill.bill)}
                disabled={deletingBillId === selectedBill?.bill?.id}
              >
                <Trash2 size={15} />
                {deletingBillId === selectedBill?.bill?.id ? 'Deleting...' : 'Delete'}
              </button>
              <button
                style={{ ...styles.btn, ...styles.btnSecondary }}
                onClick={() => setOpenDialog(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Service Bill Modal */}
      {showEditModal && editingBillData && (
        <div style={styles.modalOverlay} onClick={() => setShowEditModal(false)}>
          <div style={{ ...styles.modalContent, maxWidth: '920px' }} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Edit size={20} color="#fbbf24" />
                <span style={{ fontSize: '18px', fontWeight: '800', color: '#f8fafc' }}>
                  Edit Service Bill: {editingBillData.billNumber}
                </span>
              </div>
              <button style={styles.actionBtn} onClick={() => setShowEditModal(false)}>
                <X size={18} />
              </button>
            </div>

            <div style={styles.modalBody}>
              {/* Customer Info */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px', marginBottom: '18px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Customer Name *</label>
                  <input
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBillData.customerName}
                    onChange={(e) => handleEditFieldChange('customerName', e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Phone</label>
                  <input
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBillData.customerPhone}
                    onChange={(e) => handleEditFieldChange('customerPhone', e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Email</label>
                  <input
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBillData.customerEmail}
                    onChange={(e) => handleEditFieldChange('customerEmail', e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Customer GST</label>
                  <input
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBillData.customerGST}
                    onChange={(e) => handleEditFieldChange('customerGST', e.target.value)}
                  />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Address</label>
                  <input
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBillData.customerAddress}
                    onChange={(e) => handleEditFieldChange('customerAddress', e.target.value)}
                  />
                </div>
              </div>

              {/* Items Table */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: '700', color: '#38bdf8', textTransform: 'uppercase' }}>
                  Services &amp; Items
                </span>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    style={{ ...styles.btn, ...styles.btnPrimary, padding: '6px 12px', fontSize: '12px' }}
                    onClick={() => handleAddEditItemRow('service')}
                  >
                    <Plus size={14} /> Add Service
                  </button>
                  <button
                    type="button"
                    style={{ ...styles.btn, ...styles.btnSuccess, padding: '6px 12px', fontSize: '12px' }}
                    onClick={() => handleAddEditItemRow('item')}
                  >
                    <Plus size={14} /> Add Item
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
                {editingBillData.items.map((item) => {
                  const rowGst = ((parseFloat(item.price) || 0) * (parseFloat(item.gstRate) || 0) / 100) * (parseInt(item.quantity, 10) || 0);
                  const rowTotal = ((parseFloat(item.price) || 0) * (parseInt(item.quantity, 10) || 0)) + rowGst;
                  return (
                    <div
                      key={item.tempId}
                      style={{
                        background: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        padding: '10px 12px',
                      }}
                    >
                      <div style={{ display: 'grid', gridTemplateColumns: '2fr 2fr 90px 70px 80px 90px 36px', gap: '8px', alignItems: 'center' }}>
                        <input
                          style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                          placeholder="Name *"
                          value={item.serviceName}
                          onChange={(e) => handleEditItemChange(item.tempId, 'serviceName', e.target.value)}
                        />
                        <input
                          style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                          placeholder="Description"
                          value={item.serviceDescription}
                          onChange={(e) => handleEditItemChange(item.tempId, 'serviceDescription', e.target.value)}
                        />
                        <input
                          type="number"
                          style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                          placeholder="Price"
                          min="0"
                          step="0.01"
                          value={item.price}
                          onChange={(e) => handleEditItemChange(item.tempId, 'price', e.target.value)}
                        />
                        <input
                          type="number"
                          style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                          placeholder="Qty"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => handleEditItemChange(item.tempId, 'quantity', e.target.value)}
                        />
                        <input
                          type="number"
                          style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                          placeholder="GST %"
                          min="0"
                          step="0.01"
                          value={item.gstRate}
                          onChange={(e) => handleEditItemChange(item.tempId, 'gstRate', e.target.value)}
                        />
                        <div style={{ color: '#34d399', fontWeight: '700', fontSize: '13px', textAlign: 'right' }}>
                          ₹{rowTotal.toFixed(2)}
                        </div>
                        <button
                          type="button"
                          style={{ ...styles.actionBtn, marginRight: 0, color: '#f87171', borderColor: '#ef4444' }}
                          onClick={() => handleRemoveEditItemRow(item.tempId)}
                          title="Remove row"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      {item.entryType === 'item' && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', marginTop: '8px' }}>
                          <input
                            style={{ ...styles.input, width: '100%', boxSizing: 'border-box', fontSize: '12px' }}
                            placeholder="Model"
                            value={item.model}
                            onChange={(e) => handleEditItemChange(item.tempId, 'model', e.target.value)}
                          />
                          <input
                            style={{ ...styles.input, width: '100%', boxSizing: 'border-box', fontSize: '12px' }}
                            placeholder="Type"
                            value={item.type}
                            onChange={(e) => handleEditItemChange(item.tempId, 'type', e.target.value)}
                          />
                          <input
                            style={{ ...styles.input, width: '100%', boxSizing: 'border-box', fontSize: '12px' }}
                            placeholder="Warranty"
                            value={item.warranty}
                            onChange={(e) => handleEditItemChange(item.tempId, 'warranty', e.target.value)}
                          />
                          <input
                            type="number"
                            style={{ ...styles.input, width: '100%', boxSizing: 'border-box', fontSize: '12px' }}
                            placeholder="Buy Price"
                            min="0"
                            step="0.01"
                            value={item.buyPrice}
                            onChange={(e) => handleEditItemChange(item.tempId, 'buyPrice', e.target.value)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Payment, Discount & Attachment */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Discount Type</label>
                  <select
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBillData.discountType}
                    onChange={(e) => handleEditFieldChange('discountType', e.target.value)}
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="amount">Fixed (₹)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Discount</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBillData.discount}
                    onChange={(e) => handleEditFieldChange('discount', e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Payment Method</label>
                  <select
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBillData.paymentMethod}
                    onChange={(e) => handleEditFieldChange('paymentMethod', e.target.value)}
                  >
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="upi">UPI</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Paid Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBillData.paidAmount}
                    onChange={(e) => handleEditFieldChange('paidAmount', e.target.value)}
                  />
                </div>
              </div>

              {/* Attachment update */}
              <div style={{ marginBottom: '16px', padding: '10px 12px', background: '#0f172a', borderRadius: '8px', border: '1px solid #334155' }}>
                <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '6px', fontWeight: '700' }}>
                  Attachment
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt"
                    onChange={(e) => handleEditFieldChange('newAttachmentFile', e.target.files?.[0] || null)}
                    style={{ color: '#cbd5e1', fontSize: '12px' }}
                  />
                  {editingBillData.attachment && !editingBillData.newAttachmentFile && (
                    <>
                      <a
                        href={editingBillData.attachment.startsWith('http') ? editingBillData.attachment : `${BASE_URL}${editingBillData.attachment}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: '#38bdf8', fontSize: '12px', textDecoration: 'underline' }}
                      >
                        Current Attachment
                      </a>
                      <button
                        type="button"
                        style={{ ...styles.btn, background: '#ef4444', color: '#fff', padding: '4px 10px', fontSize: '11px' }}
                        onClick={() => handleEditFieldChange('attachment', '')}
                      >
                        Remove Attachment
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Live Totals */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '18px', padding: '12px 16px', background: '#0f172a', borderRadius: '8px', border: '1px solid #334155', fontSize: '13px', flexWrap: 'wrap' }}>
                <span style={{ color: '#94a3b8' }}>Subtotal: <strong style={{ color: '#f8fafc' }}>₹{editTotals.subtotal.toFixed(2)}</strong></span>
                <span style={{ color: '#94a3b8' }}>GST: <strong style={{ color: '#f8fafc' }}>₹{editTotals.tax.toFixed(2)}</strong></span>
                <span style={{ color: '#94a3b8' }}>Discount: <strong style={{ color: '#f87171' }}>-₹{editTotals.discountAmount.toFixed(2)}</strong></span>
                <span style={{ color: '#94a3b8' }}>Total: <strong style={{ color: '#38bdf8', fontSize: '15px' }}>₹{editTotals.total.toFixed(2)}</strong></span>
                <span style={{ color: '#94a3b8' }}>Due: <strong style={{ color: editTotals.due > 0 ? '#f87171' : '#34d399' }}>₹{editTotals.due.toFixed(2)}</strong></span>
              </div>
            </div>

            <div style={styles.modalFooter}>
              <button
                style={{ ...styles.btn, ...styles.btnSecondary }}
                onClick={() => setShowEditModal(false)}
                disabled={savingEdit}
              >
                Cancel
              </button>
              <button
                style={{ ...styles.btn, ...styles.btnSuccess, opacity: savingEdit ? 0.6 : 1 }}
                onClick={handleSaveEditBill}
                disabled={savingEdit}
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ServiceBillView;
