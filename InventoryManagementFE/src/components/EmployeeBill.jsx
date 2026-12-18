import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Receipt,
  TrendingUp,
  IndianRupee,
  Users,
  Search,
  RefreshCw,
  Eye,
  Printer,
  FileSpreadsheet,
  FileText,
  Clock,
  X,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Car,
  User,
  Phone,
  CreditCard,
  Wallet,
  Building2,
  RotateCcw,
  Trash2,
  Edit,
  Plus
} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import api from '../utils/api';
import { leftAlignWorksheet } from '../utils/exportUtils';

const EmployeeBill = () => {
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [customerTypeFilter, setCustomerTypeFilter] = useState('all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
  const [timeFilter, setTimeFilter] = useState('48h'); // '48h', 'today', 'week', 'all', 'custom'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalBills, setTotalBills] = useState(0);
  const [selectedBill, setSelectedBill] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const [deletingBillId, setDeletingBillId] = useState(null);
  const [successMsg, setSuccessMsg] = useState('');
  const refreshTimerRef = useRef(null);

  // Edit modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingBill, setEditingBill] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [productSearchResults, setProductSearchResults] = useState([]);

  const rowsPerPage = 15;

  // Calculate date range based on timeFilter
  const getDateRange = useCallback(() => {
    const now = new Date();
    if (timeFilter === '48h') {
      const fortyEightHoursAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000);
      return {
        start_date: fortyEightHoursAgo.toISOString(),
        end_date: now.toISOString()
      };
    } else if (timeFilter === 'today') {
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
      return {
        start_date: startOfDay.toISOString(),
        end_date: now.toISOString()
      };
    } else if (timeFilter === 'week') {
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return {
        start_date: sevenDaysAgo.toISOString(),
        end_date: now.toISOString()
      };
    } else if (timeFilter === 'custom' && startDate && endDate) {
      return {
        start_date: new Date(startDate).toISOString(),
        end_date: new Date(`${endDate}T23:59:59`).toISOString()
      };
    }
    return {};
  }, [timeFilter, startDate, endDate]);

  // Delete a sales bill
  const handleDeleteBill = async (bill) => {
    const id = bill?.id;
    if (!id) return;
    const label = bill.billNumber || bill.bill_number || `#${id}`;
    if (!window.confirm(`Are you sure you want to delete bill ${label}?`)) {
      return;
    }

    setDeletingBillId(id);
    setError(null);
    try {
      await api.delete(`/billing/bills/${id}`);
      setBills((prev) => prev.filter((b) => b.id !== id));
      setTotalBills((prev) => Math.max(0, prev - 1));
      if (selectedBill?.id === id) {
        setDialogOpen(false);
        setSelectedBill(null);
      }
      setSuccessMsg(`Bill ${label} deleted successfully.`);
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      console.error('Error deleting bill:', err);
      setError(err.response?.data?.error || 'Failed to delete bill');
    } finally {
      setDeletingBillId(null);
    }
  };

  // Fetch bills from backend
  const fetchBills = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const dateRange = getDateRange();
      let url = `/billing/bills?page=${page}&per_page=${rowsPerPage}&_t=${Date.now()}`;

      if (dateRange.start_date) {
        url += `&start_date=${encodeURIComponent(dateRange.start_date)}`;
      }
      if (dateRange.end_date) {
        url += `&end_date=${encodeURIComponent(dateRange.end_date)}`;
      }
      if (searchTerm.trim()) {
        url += `&customer=${encodeURIComponent(searchTerm.trim())}`;
      }
      if (customerTypeFilter !== 'all') {
        url += `&customer_type=${encodeURIComponent(customerTypeFilter)}`;
      }
      if (paymentMethodFilter !== 'all') {
        url += `&payment_method=${encodeURIComponent(paymentMethodFilter)}`;
      }
      if (paymentStatusFilter !== 'all') {
        url += `&payment_status=${encodeURIComponent(paymentStatusFilter)}`;
      }

      const response = await api.get(url);

      if (response.data && response.data.bills) {
        setBills(response.data.bills);
        setTotalPages(response.data.pages || 1);
        setTotalBills(response.data.total || 0);
      } else {
        setBills([]);
        setTotalPages(1);
        setTotalBills(0);
      }
      setLastUpdated(new Date());
    } catch (err) {
      console.error('Error fetching bills:', err);
      setError(err.response?.data?.error || 'Failed to fetch sales bills');
      setBills([]);
    } finally {
      setLoading(false);
    }
  }, [page, searchTerm, customerTypeFilter, paymentMethodFilter, paymentStatusFilter, getDateRange]);

  // Compute stats from current bills list
  const stats = useMemo(() => {
    const totalSales = bills.reduce((sum, b) => sum + (parseFloat(b.total) || 0), 0);
    const billCount = totalBills || bills.length;
    const averageBill = bills.length > 0 ? totalSales / bills.length : 0;
    const uniqueCustomers = new Set(bills.map(b => b.customerPhone || b.customerName).filter(Boolean)).size;
    const totalPaid = bills.reduce((sum, b) => sum + (parseFloat(b.paidAmount) || 0), 0);
    const totalDue = totalSales - totalPaid;

    return {
      totalSales,
      billCount,
      averageBill,
      uniqueCustomers,
      totalPaid,
      totalDue
    };
  }, [bills, totalBills]);

  // Auto-refresh interval (every 30s)
  useEffect(() => {
    fetchBills();

    let interval;
    if (autoRefresh) {
      interval = setInterval(() => {
        fetchBills();
      }, 30000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [fetchBills, autoRefresh]);

  // Reset to page 1 on filter changes
  useEffect(() => {
    setPage(1);
  }, [searchTerm, customerTypeFilter, paymentMethodFilter, paymentStatusFilter, timeFilter, startDate, endDate]);

  // Cleanup refresh timer on unmount
  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  // Manual refresh with visible spin feedback
  const handleManualRefresh = async () => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
    }
    setRefreshing(true);
    try {
      await fetchBills();
    } finally {
      refreshTimerRef.current = setTimeout(() => {
        setRefreshing(false);
      }, 400);
    }
  };

  // Normalize bill response from /billing/bills/:id (supports both flat and nested to_dict)
  const normalizeSalesBill = (billData) => {
    if (!billData) return null;
    const summary = billData.summary || {};
    const payment = billData.payment || {};
    const customer = billData.customer || {};
    const vehicle = billData.vehicle || {};

    return {
      ...billData,
      billNumber: billData.billNumber || billData.bill_number,
      customerName: billData.customerName || billData.customer_name || customer.name || 'Walk-in Customer',
      customerPhone: billData.customerPhone || billData.customer_phone || customer.phone || '',
      customerEmail: billData.customerEmail || billData.customer_email || customer.email || '',
      customerGST: billData.customerGST || billData.customer_gst || customer.gst || '',
      customerAddress: billData.customerAddress || billData.customer_address || customer.address || '',
      customerType: billData.customerType || billData.customer_type || customer.type || 'regular',
      vehicleName: billData.vehicleName || billData.vehicle_name || vehicle.name || '',
      vehicleNumber: billData.vehicleNumber || billData.vehicle_number || vehicle.number || '',
      subtotal: parseFloat(billData.subtotal ?? summary.subtotal ?? 0) || 0,
      discount: parseFloat(billData.discount ?? summary.discount ?? 0) || 0,
      discountType: billData.discountType || billData.discount_type || summary.discountType || 'amount',
      tax: parseFloat(billData.tax ?? summary.tax ?? 0) || 0,
      taxType: billData.taxType || billData.tax_type || summary.taxType || 'percentage',
      total: parseFloat(billData.total ?? summary.total ?? 0) || 0,
      paidAmount: parseFloat(billData.paidAmount ?? billData.paid_amount ?? payment.paidAmount ?? 0) || 0,
      paymentMethod: billData.paymentMethod || billData.payment_method || payment.method || 'cash',
      paymentStatus: billData.paymentStatus || billData.payment_status || payment.status || 'pending',
    };
  };

  // View bill details
  const viewBillDetails = async (billId) => {
    try {
      const response = await api.get(`/billing/bills/${billId}`);
      if (response.data) {
        setSelectedBill(normalizeSalesBill(response.data));
        setDialogOpen(true);
      }
    } catch (err) {
      console.error('Error fetching bill details:', err);
      const fallbackBill = bills.find(b => b.id === billId);
      if (fallbackBill) {
        setSelectedBill(normalizeSalesBill(fallbackBill));
        setDialogOpen(true);
      }
    }
  };

  // Open Edit Modal for a sales bill
  const openEditModal = async (billOrId) => {
    setError(null);
    try {
      const id = typeof billOrId === 'object' ? billOrId?.id : billOrId;
      if (!id) return;

      let fullBill = typeof billOrId === 'object' && Array.isArray(billOrId.items)
        ? normalizeSalesBill(billOrId)
        : null;

      if (!fullBill) {
        const res = await api.get(`/billing/bills/${id}`);
        fullBill = normalizeSalesBill(res.data);
      }
      if (!fullBill) return;

      setEditingBill({
        id: fullBill.id,
        billNumber: fullBill.billNumber,
        customerName: fullBill.customerName || '',
        customerPhone: fullBill.customerPhone || '',
        customerEmail: fullBill.customerEmail || '',
        customerGST: fullBill.customerGST || '',
        customerAddress: fullBill.customerAddress || '',
        customerType: fullBill.customerType || 'regular',
        vehicleName: fullBill.vehicleName || '',
        vehicleNumber: fullBill.vehicleNumber || '',
        discount: parseFloat(fullBill.discount || 0),
        discountType: fullBill.discountType || 'amount',
        tax: parseFloat(fullBill.tax || 0),
        taxType: fullBill.taxType || 'percentage',
        paidAmount: parseFloat(fullBill.paidAmount || 0),
        paymentMethod: fullBill.paymentMethod || 'cash',
        items: (fullBill.items || []).map((it, idx) => ({
          tempId: it.id || `sales-edit-${Date.now()}-${idx}`,
          productId: it.product_id || it.productId,
          productName: it.product_name || it.productName || it.name || 'Product',
          productModel: it.product_model || it.productModel || it.model || '',
          productType: it.product_type || it.productType || it.type || '',
          sellPrice: parseFloat(it.sell_price ?? it.sellPrice ?? it.price ?? 0) || 0,
          quantity: parseInt(it.quantity || 1, 10) || 1,
          itemStatus: it.item_status || it.itemStatus || 'pending',
        })),
      });
      setProductSearch('');
      setProductSearchResults([]);
      setDialogOpen(false);
      setShowEditModal(true);
    } catch (err) {
      console.error('Error loading sales bill for edit:', err);
      setError(err.response?.data?.error || 'Failed to load bill for editing');
    }
  };

  const handleEditFieldChange = (field, value) => {
    setEditingBill((prev) => ({ ...prev, [field]: value }));
  };

  const handleEditItemChange = (tempId, field, value) => {
    setEditingBill((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.tempId === tempId ? { ...it, [field]: value } : it)),
    }));
  };

  const handleRemoveEditItem = (tempId) => {
    setEditingBill((prev) => {
      if (prev.items.length <= 1) return prev;
      return { ...prev, items: prev.items.filter((it) => it.tempId !== tempId) };
    });
  };

  const handleSearchProductsForEdit = async (q) => {
    setProductSearch(q);
    if (!q.trim()) {
      setProductSearchResults([]);
      return;
    }
    try {
      const res = await api.get(`/billing/search-products?q=${encodeURIComponent(q.trim())}`);
      setProductSearchResults(Array.isArray(res.data) ? res.data : (res.data?.products || []));
    } catch (err) {
      console.error('Product search error:', err);
      setProductSearchResults([]);
    }
  };

  const handleAddProductToEditBill = (product) => {
    setEditingBill((prev) => {
      const existing = prev.items.find((it) => it.productId === product.id);
      if (existing) {
        return {
          ...prev,
          items: prev.items.map((it) =>
            it.productId === product.id
              ? { ...it, quantity: (parseInt(it.quantity, 10) || 0) + 1 }
              : it
          ),
        };
      }
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            tempId: `sales-new-${Date.now()}-${product.id}`,
            productId: product.id,
            productName: product.name,
            productModel: product.model || '',
            productType: product.type || '',
            sellPrice: parseFloat(product.sellPrice ?? product.sell_price ?? 0) || 0,
            quantity: 1,
            itemStatus: 'pending',
          },
        ],
      };
    });
    setProductSearch('');
    setProductSearchResults([]);
  };

  const editSalesTotals = useMemo(() => {
    if (!editingBill) return { subtotal: 0, discountAmount: 0, taxAmount: 0, total: 0, due: 0 };
    const subtotal = (editingBill.items || []).reduce(
      (sum, it) => sum + ((parseFloat(it.sellPrice) || 0) * (parseInt(it.quantity, 10) || 0)),
      0
    );
    const disc = parseFloat(editingBill.discount) || 0;
    const discountAmount = editingBill.discountType === 'percentage'
      ? (subtotal * disc) / 100
      : Math.min(disc, subtotal);
    const taxVal = parseFloat(editingBill.tax) || 0;
    const taxAmount = editingBill.taxType === 'percentage'
      ? ((subtotal - discountAmount) * taxVal) / 100
      : taxVal;
    const total = Math.max(0, subtotal - discountAmount + taxAmount);
    const paid = parseFloat(editingBill.paidAmount) || 0;
    return { subtotal, discountAmount, taxAmount, total, due: Math.max(0, total - paid) };
  }, [editingBill]);

  const handleSaveEditBill = async () => {
    if (!editingBill) return;
    if (!editingBill.customerName.trim()) {
      setError('Customer name is required');
      return;
    }
    if (!editingBill.items || editingBill.items.length === 0) {
      setError('At least one item is required');
      return;
    }

    setSavingEdit(true);
    setError(null);
    try {
      const payload = {
        customerName: editingBill.customerName.trim(),
        customerPhone: editingBill.customerPhone.trim(),
        customerEmail: editingBill.customerEmail.trim(),
        customerGST: editingBill.customerGST.trim(),
        customerAddress: editingBill.customerAddress.trim(),
        customerType: editingBill.customerType || 'regular',
        vehicleName: editingBill.vehicleName.trim(),
        vehicleNumber: editingBill.vehicleNumber.trim(),
        discount: parseFloat(editingBill.discount) || 0,
        discountType: editingBill.discountType || 'amount',
        tax: parseFloat(editingBill.tax) || 0,
        taxType: editingBill.taxType || 'percentage',
        paidAmount: parseFloat(editingBill.paidAmount) || 0,
        paymentMethod: editingBill.paymentMethod || 'cash',
        items: editingBill.items.map((it) => ({
          productId: it.productId,
          productName: it.productName,
          productModel: it.productModel,
          productType: it.productType,
          sellPrice: parseFloat(it.sellPrice) || 0,
          quantity: parseInt(it.quantity, 10) || 1,
          itemStatus: it.itemStatus || 'pending',
        })),
      };

      const res = await api.put(`/billing/bills/${editingBill.id}`, payload);
      if (res.data?.success && res.data?.bill) {
        const normalized = normalizeSalesBill(res.data.bill);
        setBills((prev) => prev.map((b) => (b.id === normalized.id ? { ...b, ...normalized } : b)));
        setSelectedBill(normalized);
        setShowEditModal(false);
        setEditingBill(null);
        setSuccessMsg(`Bill ${normalized.billNumber} updated successfully!`);
        setTimeout(() => setSuccessMsg(''), 4000);
      }
    } catch (err) {
      console.error('Error updating sales bill:', err);
      setError(err.response?.data?.error || 'Failed to update sales bill');
    } finally {
      setSavingEdit(false);
    }
  };

  // Reset all filters
  const handleResetFilters = () => {
    setSearchTerm('');
    setCustomerTypeFilter('all');
    setPaymentMethodFilter('all');
    setPaymentStatusFilter('all');
    setTimeFilter('48h');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  // Export to Excel
  const exportToExcel = () => {
    if (!bills || bills.length === 0) return;

    const exportData = bills.map(bill => ({
      'Bill Number': bill.billNumber || bill.bill_number,
      'Customer Name': bill.customerName || bill.customer_name,
      'Customer Phone': bill.customerPhone || bill.customer_phone || 'N/A',
      'Customer Type': bill.customerType || bill.customer_type || 'N/A',
      'Vehicle Number': bill.vehicleNumber || bill.vehicle_number || 'N/A',
      'Subtotal': bill.subtotal || 0,
      'Discount': bill.discount || 0,
      'Tax': bill.tax || 0,
      'Total Amount': bill.total || 0,
      'Paid Amount': bill.paidAmount || bill.paid_amount || 0,
      'Balance Due': ((bill.total || 0) - (bill.paidAmount || bill.paid_amount || 0)).toFixed(2),
      'Payment Method': (bill.paymentMethod || bill.payment_method || 'CASH').toUpperCase(),
      'Payment Status': (bill.paymentStatus || bill.payment_status || 'PENDING').toUpperCase(),
      'Date': bill.createdAt ? new Date(bill.createdAt).toLocaleString() : 'N/A',
      'Created By': bill.createdByName || bill.created_by || 'System'
    }));

    const ws = leftAlignWorksheet(XLSX.utils.json_to_sheet(exportData));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sales Bills (Emp)');
    const dateStr = new Date().toISOString().split('T')[0];
    XLSX.writeFile(wb, `sales_bills_emp_${dateStr}.xlsx`);
  };

  // Export to PDF
  const exportToPDF = () => {
    if (!bills || bills.length === 0) return;

    const doc = new jsPDF('landscape');
    doc.setFontSize(16);
    doc.setTextColor(30, 41, 59);
    doc.text('Sales Bills (Employee Report)', 14, 15);
    
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`Generated on: ${new Date().toLocaleString()} | Filter: ${timeFilter.toUpperCase()}`, 14, 22);

    const tableColumn = [
      'Bill #',
      'Customer',
      'Phone',
      'Vehicle',
      'Total',
      'Paid',
      'Balance',
      'Method',
      'Status',
      'Date'
    ];

    const tableRows = bills.map(bill => [
      bill.billNumber || bill.bill_number || '-',
      bill.customerName || bill.customer_name || 'Walk-in',
      bill.customerPhone || bill.customer_phone || '-',
      bill.vehicleNumber || bill.vehicle_number || '-',
      `Rs. ${bill.total || 0}`,
      `Rs. ${bill.paidAmount || bill.paid_amount || 0}`,
      `Rs. ${((bill.total || 0) - (bill.paidAmount || bill.paid_amount || 0)).toFixed(2)}`,
      (bill.paymentMethod || bill.payment_method || 'CASH').toUpperCase(),
      (bill.paymentStatus || bill.payment_status || 'PENDING').toUpperCase(),
      bill.createdAt ? new Date(bill.createdAt).toLocaleDateString() : '-'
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
    doc.save(`sales_bills_emp_${dateStr}.pdf`);
  };

  // Print Bill
  const printBill = (bill) => {
    if (!bill) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Please allow popups to print the bill.');
      return;
    }

    const items = bill.items || [];
    const billNum = bill.billNumber || bill.bill_number || 'N/A';
    const custName = bill.customerName || bill.customer_name || 'Customer';
    const custPhone = bill.customerPhone || bill.customer_phone || 'N/A';
    const dateFormatted = bill.createdAt ? new Date(bill.createdAt).toLocaleString() : new Date().toLocaleString();
    const subtotal = parseFloat(bill.subtotal || 0).toFixed(2);
    const discount = parseFloat(bill.discount || 0).toFixed(2);
    const tax = parseFloat(bill.tax || 0).toFixed(2);
    const total = parseFloat(bill.total || 0).toFixed(2);
    const paid = parseFloat(bill.paidAmount || bill.paid_amount || 0).toFixed(2);
    const balance = (parseFloat(total) - parseFloat(paid)).toFixed(2);
    const companyName = bill.company?.name || 'Lucky Aquarium';
    const companyAddress = bill.company?.address || 'No.71, M.T.H.road (Opp padi post office), Padi, Chennai - 600 050';
    const companyGst = bill.company?.gst_number || bill.company?.gst || '';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Sales Bill - ${billNum}</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; }
            body { padding: 30px; color: #1e293b; background: #fff; max-width: 800px; margin: 0 auto; }
            .header { text-align: center; border-bottom: 2px dashed #cbd5e1; padding-bottom: 20px; margin-bottom: 20px; }
            .company-name { font-size: 26px; font-weight: 800; color: #0f172a; letter-spacing: 0.5px; }
            .company-meta { font-size: 13px; color: #64748b; margin-top: 4px; }
            .bill-badge { display: inline-block; background: #0f172a; color: #fff; padding: 6px 16px; border-radius: 20px; font-weight: 700; font-size: 14px; margin-top: 12px; }
            .grid-meta { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; background: #f8fafc; padding: 14px 18px; border-radius: 8px; font-size: 13px; border: 1px solid #e2e8f0; }
            .grid-meta strong { color: #0f172a; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 13px; }
            th { background: #f1f5f9; color: #334155; font-weight: 700; padding: 10px 12px; text-align: left; border-bottom: 2px solid #cbd5e1; }
            td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; }
            .text-right { text-align: right; }
            .totals-container { margin-left: auto; width: 280px; margin-bottom: 24px; }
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
            <div class="company-name">${companyName}</div>
            <div class="company-meta">${companyAddress}</div>
            ${companyGst ? `<div class="company-meta">GST: <strong>${companyGst}</strong></div>` : ''}
            <div class="bill-badge">INVOICE: ${billNum}</div>
          </div>

          <div class="grid-meta">
            <div>
              <p><strong>Customer:</strong> ${custName}</p>
              <p><strong>Phone:</strong> ${custPhone}</p>
              ${bill.customerType ? `<p><strong>Type:</strong> ${bill.customerType.toUpperCase()}</p>` : ''}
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
                <th>Item Description</th>
                <th>Model</th>
                <th class="text-right">Qty</th>
                <th class="text-right">Unit Price</th>
                <th class="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              ${items.length > 0 ? items.map((item, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td><strong>${item.product_name || item.name || 'Product'}</strong></td>
                  <td>${item.product_model || item.model || '-'}</td>
                  <td class="text-right">${item.quantity || 1}</td>
                  <td class="text-right">&#8377;${parseFloat(item.sell_price || item.price || 0).toFixed(2)}</td>
                  <td class="text-right"><strong>&#8377;${parseFloat(item.total || 0).toFixed(2)}</strong></td>
                </tr>
              `).join('') : `
                <tr><td colspan="6" style="text-align:center; padding: 20px; color:#94a3b8;">No item details recorded</td></tr>
              `}
            </tbody>
          </table>

          <div class="totals-container">
            <div class="totals-row">
              <span>Subtotal:</span>
              <span>&#8377;${subtotal}</span>
            </div>
            ${parseFloat(discount) > 0 ? `
              <div class="totals-row" style="color: #10b981;">
                <span>Discount:</span>
                <span>-&#8377;${discount}</span>
              </div>
            ` : ''}
            ${parseFloat(tax) > 0 ? `
              <div class="totals-row">
                <span>Tax:</span>
                <span>+&#8377;${tax}</span>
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
              <span>Balance Due:</span>
              <span style="color: ${parseFloat(balance) > 0 ? '#ef4444' : '#10b981'}; font-weight: 700;">&#8377;${balance}</span>
            </div>
          </div>

          <div class="footer">
            <p>Thank you for your business!</p>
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

  // Helper for Payment Status badge styling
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
      <span style={{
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
      }}>
        <span style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          backgroundColor: color,
        }} />
        {text}
      </span>
    );
  };

  // Helper for Payment Method badge styling
  const renderMethodBadge = (method) => {
    const m = (method || 'cash').toLowerCase();
    let icon = <Wallet size={12} />;
    let label = 'Cash';

    if (m === 'card') {
      icon = <CreditCard size={12} />;
      label = 'Card';
    } else if (m === 'upi') {
      icon = <IndianRupee size={12} />;
      label = 'UPI';
    } else if (m === 'cheque') {
      icon = <Building2 size={12} />;
      label = 'Cheque';
    }

    return (
      <span style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '3px 9px',
        borderRadius: '6px',
        fontSize: '11px',
        fontWeight: '600',
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        color: '#cbd5e1',
        border: '1px solid rgba(255, 255, 255, 0.12)',
      }}>
        {icon}
        {label}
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
      background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.2), rgba(37, 99, 235, 0.1))',
      border: '1px solid rgba(59, 130, 246, 0.3)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#60a5fa',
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
      background: 'rgba(16, 185, 129, 0.15)',
      color: '#34d399',
      border: '1px solid rgba(16, 185, 129, 0.3)',
      padding: '2px 8px',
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
      background: 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
      color: '#ffffff',
      boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)',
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
      position: 'relative',
      overflow: 'hidden',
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
      border: active ? '1px solid #3b82f6' : '1px solid #334155',
      background: active ? 'rgba(59, 130, 246, 0.2)' : '#0f172a',
      color: active ? '#60a5fa' : '#94a3b8',
      cursor: 'pointer',
      transition: 'all 0.2s ease',
    }),
    filterGrid: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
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
      cursor: 'pointer',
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
      maxWidth: '820px',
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
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      {/* Top Header */}
      <div style={styles.header}>
        <div style={styles.titleSection}>
          <div style={styles.titleIconWrap}>
            <Receipt size={26} />
          </div>
          <div>
            <h1 style={styles.title}>
              Sales Bill (Emp)
              <span style={styles.badgeLive}>
                <Clock size={12} />
                {timeFilter === '48h' ? 'Last 48 Hours' : timeFilter.toUpperCase()}
              </span>
            </h1>
            <div style={styles.subtitle}>
              <span>Monitor real-time sales bills, customer invoices and settlement status</span>
              <span>•</span>
              <span>Updated: {lastUpdated.toLocaleTimeString()}</span>
            </div>
          </div>
        </div>

        <div style={styles.actionGroup}>
          {/* Auto Refresh Toggle */}
          <button
            style={{
              ...styles.btn,
              ...styles.btnSecondary,
              borderColor: autoRefresh ? 'rgba(16, 185, 129, 0.4)' : '#334155',
            }}
            onClick={() => setAutoRefresh(!autoRefresh)}
            title="Toggle 30-second automatic refresh"
          >
            <span style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: autoRefresh ? '#10b981' : '#64748b',
              boxShadow: autoRefresh ? '0 0 8px #10b981' : 'none',
            }} />
            Auto-refresh: {autoRefresh ? 'ON' : 'OFF'}
          </button>

          {/* Manual Refresh */}
          <button
            type="button"
            style={{
              ...styles.btn,
              ...styles.btnSecondary,
              opacity: (loading || refreshing) ? 0.65 : 1,
              cursor: (loading || refreshing) ? 'not-allowed' : 'pointer',
            }}
            onClick={handleManualRefresh}
            title="Reload bills"
            disabled={loading || refreshing}
          >
            <RefreshCw size={15} style={{ animation: (loading || refreshing) ? 'spin 1s linear infinite' : 'none' }} />
            {(loading || refreshing) ? 'Refreshing...' : 'Refresh'}
          </button>

          {/* Export Excel */}
          <button
            style={{ ...styles.btn, ...styles.btnExcel }}
            onClick={exportToExcel}
            title="Export bills to Excel spreadsheet"
          >
            <FileSpreadsheet size={15} />
            Excel
          </button>

          {/* Export PDF */}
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
            <div style={styles.statLabel}>Total Bills</div>
            <div style={styles.statValue}>{stats.billCount.toLocaleString()}</div>
          </div>
          <div style={styles.statIconWrap('#60a5fa', 'rgba(59, 130, 246, 0.15)')}>
            <Receipt size={22} />
          </div>
        </div>

        <div style={styles.statCard}>
          <div>
            <div style={styles.statLabel}>Total Revenue</div>
            <div style={{ ...styles.statValue, color: '#34d399' }}>
              ₹{stats.totalSales.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div style={styles.statIconWrap('#34d399', 'rgba(16, 185, 129, 0.15)')}>
            <IndianRupee size={22} />
          </div>
        </div>

        <div style={styles.statCard}>
          <div>
            <div style={styles.statLabel}>Average Ticket</div>
            <div style={{ ...styles.statValue, color: '#fbbf24' }}>
              ₹{stats.averageBill.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
            </div>
          </div>
          <div style={styles.statIconWrap('#fbbf24', 'rgba(245, 158, 11, 0.15)')}>
            <TrendingUp size={22} />
          </div>
        </div>

        <div style={styles.statCard}>
          <div>
            <div style={styles.statLabel}>Unique Customers</div>
            <div style={{ ...styles.statValue, color: '#c084fc' }}>
              {stats.uniqueCustomers.toLocaleString()}
            </div>
          </div>
          <div style={styles.statIconWrap('#c084fc', 'rgba(168, 85, 247, 0.15)')}>
            <Users size={22} />
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div style={styles.filterCard}>
        <div style={styles.filterRowTop}>
          {/* Quick Date Range Pills */}
          <div style={styles.timeFilters}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#94a3b8', marginRight: '4px' }}>
              TIME:
            </span>
            {[
              { id: '48h', label: 'Last 48 Hours' },
              { id: 'today', label: 'Today' },
              { id: 'week', label: 'This Week' },
              { id: 'all', label: 'All Bills' },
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

          {/* Reset button */}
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

        {/* Detailed Filter Inputs */}
        <div style={styles.filterGrid}>
          {/* Search Box */}
          <div style={{ ...styles.inputWrapper, gridColumn: 'span 1' }}>
            <Search size={15} style={styles.inputIcon} />
            <input
              type="text"
              placeholder="Search customer, phone, bill#..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={styles.input}
            />
          </div>

          {/* Customer Type */}
          <div>
            <select
              value={customerTypeFilter}
              onChange={(e) => setCustomerTypeFilter(e.target.value)}
              style={styles.select}
            >
              <option value="all">All Customer Types</option>
              <option value="regular">Regular</option>
              <option value="wholesale">Wholesale</option>
              <option value="corporate">Corporate</option>
              <option value="external">External</option>
              <option value="internal">Internal</option>
            </select>
          </div>

          {/* Payment Method */}
          <div>
            <select
              value={paymentMethodFilter}
              onChange={(e) => setPaymentMethodFilter(e.target.value)}
              style={styles.select}
            >
              <option value="all">All Payment Methods</option>
              <option value="cash">Cash</option>
              <option value="card">Card</option>
              <option value="upi">UPI</option>
              <option value="cheque">Cheque</option>
            </select>
          </div>

          {/* Payment Status */}
          <div>
            <select
              value={paymentStatusFilter}
              onChange={(e) => setPaymentStatusFilter(e.target.value)}
              style={styles.select}
            >
              <option value="all">All Payment Status</option>
              <option value="paid">Paid</option>
              <option value="partial">Partial</option>
              <option value="pending">Pending</option>
            </select>
          </div>

          {/* Custom Date Pickers (visible if custom selected) */}
          {timeFilter === 'custom' && (
            <>
              <div>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  style={styles.dateInput}
                  title="Start Date"
                />
              </div>
              <div>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  style={styles.dateInput}
                  title="End Date"
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Success message */}
      {successMsg && (
        <div style={{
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
        }}>
          <span>✅ {successMsg}</span>
        </div>
      )}

      {/* Error message */}
      {error && (
        <div style={{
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
        }}>
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Main Bills Table */}
      <div style={styles.tableContainer}>
        <div style={{ overflowX: 'auto' }}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>BILL NUMBER</th>
                <th style={styles.th}>CUSTOMER</th>
                <th style={styles.th}>VEHICLE</th>
                <th style={{ ...styles.th, textAlign: 'right' }}>TOTAL AMOUNT</th>
                <th style={{ ...styles.th, textAlign: 'right' }}>PAID</th>
                <th style={{ ...styles.th, textAlign: 'right' }}>BALANCE</th>
                <th style={styles.th}>METHOD</th>
                <th style={styles.th}>STATUS</th>
                <th style={styles.th}>DATE & TIME</th>
                <th style={{ ...styles.th, textAlign: 'center' }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '60px 20px', color: '#94a3b8' }}>
                    <RefreshCw size={28} style={{ animation: 'spin 1s linear infinite', margin: '0 auto 12px' }} />
                    <div>Loading sales bills...</div>
                  </td>
                </tr>
              ) : bills.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '60px 20px', color: '#94a3b8' }}>
                    <Receipt size={36} style={{ opacity: 0.4, margin: '0 auto 12px' }} />
                    <div style={{ fontSize: '15px', fontWeight: '600', color: '#e2e8f0', marginBottom: '4px' }}>
                      No bills found
                    </div>
                    <div style={{ fontSize: '13px' }}>
                      No bills match the selected time range or filter criteria.
                    </div>
                  </td>
                </tr>
              ) : (
                bills.map((bill) => {
                  const billTotal = parseFloat(bill.total || 0);
                  const billPaid = parseFloat(bill.paidAmount || bill.paid_amount || 0);
                  const balance = billTotal - billPaid;

                  return (
                    <tr
                      key={bill.id}
                      style={styles.tr}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.04)'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                      onClick={() => viewBillDetails(bill.id)}
                    >
                      {/* Bill Number */}
                      <td style={styles.td}>
                        <div style={{ fontWeight: '700', color: '#60a5fa', fontSize: '13px' }}>
                          {bill.billNumber || bill.bill_number}
                        </div>
                        {bill.createdByName && (
                          <div style={{ fontSize: '11px', color: '#64748b' }}>
                            By: {bill.createdByName}
                          </div>
                        )}
                      </td>

                      {/* Customer */}
                      <td style={styles.td}>
                        <div style={{ fontWeight: '600', color: '#f8fafc' }}>
                          {bill.customerName || bill.customer_name || 'Walk-in Customer'}
                        </div>
                        {bill.customerPhone && (
                          <div style={{ fontSize: '12px', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Phone size={11} /> {bill.customerPhone}
                          </div>
                        )}
                      </td>

                      {/* Vehicle */}
                      <td style={styles.td}>
                        {bill.vehicleNumber ? (
                          <span style={{
                            background: '#0f172a',
                            border: '1px solid #334155',
                            padding: '3px 8px',
                            borderRadius: '5px',
                            fontSize: '11px',
                            fontWeight: '600',
                            color: '#e2e8f0',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}>
                            <Car size={11} />
                            {bill.vehicleNumber}
                          </span>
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

                      {/* Balance */}
                      <td style={{ ...styles.td, textAlign: 'right', fontWeight: '600', color: balance > 0 ? '#f87171' : '#94a3b8' }}>
                        ₹{balance > 0 ? balance.toFixed(2) : '0.00'}
                      </td>

                      {/* Method */}
                      <td style={styles.td}>
                        {renderMethodBadge(bill.paymentMethod || bill.payment_method)}
                      </td>

                      {/* Status */}
                      <td style={styles.td}>
                        {renderStatusBadge(bill.paymentStatus || bill.payment_status)}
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
                      <td style={{ ...styles.td, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                        <button
                          style={styles.actionBtn}
                          onClick={() => viewBillDetails(bill.id)}
                          title="View Bill Details"
                          onMouseEnter={(e) => { e.currentTarget.style.color = '#60a5fa'; e.currentTarget.style.borderColor = '#60a5fa'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.color = '#cbd5e1'; e.currentTarget.style.borderColor = '#334155'; }}
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          style={styles.actionBtn}
                          onClick={() => printBill(bill)}
                          title="Print Bill Receipt"
                          onMouseEnter={(e) => { e.currentTarget.style.color = '#34d399'; e.currentTarget.style.borderColor = '#34d399'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.color = '#cbd5e1'; e.currentTarget.style.borderColor = '#334155'; }}
                        >
                          <Printer size={15} />
                        </button>
                        <button
                          style={styles.actionBtn}
                          onClick={() => openEditModal(bill)}
                          title="Edit Bill"
                          onMouseEnter={(e) => { e.currentTarget.style.color = '#fbbf24'; e.currentTarget.style.borderColor = '#fbbf24'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.color = '#cbd5e1'; e.currentTarget.style.borderColor = '#334155'; }}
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
                          title="Delete Bill"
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
      {dialogOpen && selectedBill && (
        <div style={styles.modalOverlay} onClick={() => setDialogOpen(false)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div style={styles.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(59, 130, 246, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#60a5fa',
                }}>
                  <Receipt size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '700', color: '#f8fafc' }}>
                    Bill Details: {selectedBill.billNumber || selectedBill.bill_number}
                  </h3>
                  <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                    {selectedBill.createdAt ? new Date(selectedBill.createdAt).toLocaleString() : ''}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {renderStatusBadge(selectedBill.paymentStatus || selectedBill.payment_status)}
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
                  onClick={() => setDialogOpen(false)}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div style={styles.modalBody}>
              {/* Info Cards Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: '16px',
                marginBottom: '20px',
              }}>
                {/* Customer Information */}
                <div style={{
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '10px',
                  padding: '14px 16px',
                }}>
                  <div style={{ fontSize: '12px', fontWeight: '700', color: '#60a5fa', textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <User size={13} /> Customer Information
                  </div>
                  <div style={{ fontSize: '14px', fontWeight: '600', color: '#f8fafc', marginBottom: '4px' }}>
                    {selectedBill.customerName || selectedBill.customer_name || 'Walk-in Customer'}
                  </div>
                  <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '2px' }}>
                    Phone: {selectedBill.customerPhone || selectedBill.customer_phone || 'N/A'}
                  </div>
                  {selectedBill.customerEmail && (
                    <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '2px' }}>
                      Email: {selectedBill.customerEmail}
                    </div>
                  )}
                  <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                    Type: {(selectedBill.customerType || selectedBill.customer_type || 'Regular').toUpperCase()}
                  </div>
                </div>

                {/* Vehicle & Bill Info */}
                <div style={{
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '10px',
                  padding: '14px 16px',
                }}>
                  <div style={{ fontSize: '12px', fontWeight: '700', color: '#34d399', textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Car size={13} /> Vehicle & Operator Info
                  </div>
                  <div style={{ fontSize: '13px', color: '#f8fafc', marginBottom: '4px' }}>
                    Vehicle: <strong>{selectedBill.vehicleNumber || selectedBill.vehicle_number || 'N/A'}</strong>
                    {selectedBill.vehicleName ? ` (${selectedBill.vehicleName})` : ''}
                  </div>
                  <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '2px' }}>
                    Created By: {selectedBill.createdByName || selectedBill.created_by || 'Staff'}
                  </div>
                  <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                    Payment: {(selectedBill.paymentMethod || selectedBill.payment_method || 'CASH').toUpperCase()}
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div style={{
                background: '#0f172a',
                border: '1px solid #334155',
                borderRadius: '10px',
                overflow: 'hidden',
                marginBottom: '20px',
              }}>
                <div style={{
                  padding: '10px 16px',
                  background: 'rgba(255, 255, 255, 0.03)',
                  borderBottom: '1px solid #334155',
                  fontSize: '12px',
                  fontWeight: '700',
                  color: '#94a3b8',
                  textTransform: 'uppercase',
                }}>
                  Billed Items
                </div>

                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead>
                    <tr style={{ background: '#0a0f1d', borderBottom: '1px solid #1e293b' }}>
                      <th style={{ padding: '8px 14px', textAlign: 'left', color: '#94a3b8' }}>#</th>
                      <th style={{ padding: '8px 14px', textAlign: 'left', color: '#94a3b8' }}>Item</th>
                      <th style={{ padding: '8px 14px', textAlign: 'left', color: '#94a3b8' }}>Model</th>
                      <th style={{ padding: '8px 14px', textAlign: 'right', color: '#94a3b8' }}>Qty</th>
                      <th style={{ padding: '8px 14px', textAlign: 'right', color: '#94a3b8' }}>Price</th>
                      <th style={{ padding: '8px 14px', textAlign: 'right', color: '#94a3b8' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedBill.items && selectedBill.items.length > 0 ? (
                      selectedBill.items.map((item, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #1e293b' }}>
                          <td style={{ padding: '9px 14px', color: '#64748b' }}>{idx + 1}</td>
                          <td style={{ padding: '9px 14px', color: '#f8fafc', fontWeight: '600' }}>
                            {item.product_name || item.name || 'Product'}
                          </td>
                          <td style={{ padding: '9px 14px', color: '#94a3b8' }}>
                            {item.product_model || item.model || '-'}
                          </td>
                          <td style={{ padding: '9px 14px', textAlign: 'right', color: '#f8fafc' }}>
                            {item.quantity}
                          </td>
                          <td style={{ padding: '9px 14px', textAlign: 'right', color: '#cbd5e1' }}>
                            ₹{parseFloat(item.sell_price || item.price || 0).toFixed(2)}
                          </td>
                          <td style={{ padding: '9px 14px', textAlign: 'right', color: '#34d399', fontWeight: '600' }}>
                            ₹{parseFloat(item.total || 0).toFixed(2)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '16px', color: '#64748b' }}>
                          No item records attached to this invoice.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Totals Summary */}
              <div style={{
                background: '#0f172a',
                border: '1px solid #334155',
                borderRadius: '10px',
                padding: '16px 20px',
                maxWidth: '340px',
                marginLeft: 'auto',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: '13px', color: '#94a3b8' }}>
                  <span>Subtotal:</span>
                  <span style={{ color: '#f8fafc' }}>₹{parseFloat(selectedBill.subtotal || 0).toFixed(2)}</span>
                </div>
                {parseFloat(selectedBill.discount || 0) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: '13px', color: '#34d399' }}>
                    <span>Discount:</span>
                    <span>-₹{parseFloat(selectedBill.discount || 0).toFixed(2)}</span>
                  </div>
                )}
                {parseFloat(selectedBill.tax || 0) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: '13px', color: '#94a3b8' }}>
                    <span>Tax:</span>
                    <span style={{ color: '#f8fafc' }}>+₹{parseFloat(selectedBill.tax || 0).toFixed(2)}</span>
                  </div>
                )}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '8px 0',
                  marginTop: '4px',
                  borderTop: '1px solid #334155',
                  borderBottom: '1px solid #334155',
                  fontSize: '16px',
                  fontWeight: '800',
                  color: '#f8fafc',
                }}>
                  <span>Total Amount:</span>
                  <span style={{ color: '#60a5fa' }}>₹{parseFloat(selectedBill.total || 0).toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0 2px 0', fontSize: '13px', color: '#34d399', fontWeight: '600' }}>
                  <span>Paid:</span>
                  <span>₹{parseFloat(selectedBill.paidAmount || selectedBill.paid_amount || 0).toFixed(2)}</span>
                </div>
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '2px 0',
                  fontSize: '13px',
                  fontWeight: '700',
                  color: (parseFloat(selectedBill.total || 0) - parseFloat(selectedBill.paidAmount || selectedBill.paid_amount || 0)) > 0 ? '#f87171' : '#34d399',
                }}>
                  <span>Balance Due:</span>
                  <span>
                    ₹{(parseFloat(selectedBill.total || 0) - parseFloat(selectedBill.paidAmount || selectedBill.paid_amount || 0)).toFixed(2)}
                  </span>
                </div>
              </div>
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
                  opacity: deletingBillId === selectedBill?.id ? 0.6 : 1,
                  cursor: deletingBillId === selectedBill?.id ? 'wait' : 'pointer',
                }}
                onClick={() => handleDeleteBill(selectedBill)}
                disabled={deletingBillId === selectedBill?.id}
              >
                <Trash2 size={15} />
                {deletingBillId === selectedBill?.id ? 'Deleting...' : 'Delete'}
              </button>
              <button
                style={{ ...styles.btn, ...styles.btnSecondary }}
                onClick={() => setDialogOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Sales Bill Modal */}
      {showEditModal && editingBill && (
        <div style={styles.modalOverlay} onClick={() => setShowEditModal(false)}>
          <div style={{ ...styles.modalContent, maxWidth: '900px' }} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Edit size={20} color="#fbbf24" />
                <span style={{ fontSize: '18px', fontWeight: '800', color: '#f8fafc' }}>
                  Edit Sales Bill: {editingBill.billNumber}
                </span>
              </div>
              <button
                style={{ ...styles.actionBtn, marginRight: 0 }}
                onClick={() => setShowEditModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div style={styles.modalBody}>
              {/* Customer & Vehicle Info */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px', marginBottom: '18px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Customer Name *</label>
                  <input
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.customerName}
                    onChange={(e) => handleEditFieldChange('customerName', e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Phone</label>
                  <input
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.customerPhone}
                    onChange={(e) => handleEditFieldChange('customerPhone', e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Email</label>
                  <input
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.customerEmail}
                    onChange={(e) => handleEditFieldChange('customerEmail', e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Customer Type</label>
                  <select
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.customerType}
                    onChange={(e) => handleEditFieldChange('customerType', e.target.value)}
                  >
                    <option value="regular">Regular</option>
                    <option value="internal">Internal</option>
                    <option value="external">External</option>
                    <option value="wholesale">Wholesale</option>
                    <option value="vip">VIP</option>
                    <option value="corporate">Corporate</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Vehicle Number</label>
                  <input
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.vehicleNumber}
                    onChange={(e) => handleEditFieldChange('vehicleNumber', e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Vehicle Name</label>
                  <input
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.vehicleName}
                    onChange={(e) => handleEditFieldChange('vehicleName', e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Customer GST</label>
                  <input
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.customerGST}
                    onChange={(e) => handleEditFieldChange('customerGST', e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Address</label>
                  <input
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.customerAddress}
                    onChange={(e) => handleEditFieldChange('customerAddress', e.target.value)}
                  />
                </div>
              </div>

              {/* Add Product Search */}
              <div style={{ marginBottom: '12px', position: 'relative' }}>
                <label style={{ display: 'block', fontSize: '11px', color: '#38bdf8', marginBottom: '4px', fontWeight: '700', textTransform: 'uppercase' }}>
                  + Add Product to Bill
                </label>
                <input
                  style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                  placeholder="Search product by name or model to add..."
                  value={productSearch}
                  onChange={(e) => handleSearchProductsForEdit(e.target.value)}
                />
                {productSearchResults.length > 0 && (
                  <div style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: '100%',
                    zIndex: 50,
                    background: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    maxHeight: '180px',
                    overflowY: 'auto',
                  }}>
                    {productSearchResults.map((prod) => (
                      <div
                        key={prod.id}
                        style={{
                          padding: '8px 12px',
                          cursor: 'pointer',
                          borderBottom: '1px solid #1e293b',
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '12px',
                          color: '#f8fafc',
                        }}
                        onClick={() => handleAddProductToEditBill(prod)}
                      >
                        <span>
                          <strong>{prod.name}</strong> {prod.model ? `(${prod.model})` : ''} — Stock: {prod.quantity}
                        </span>
                        <span style={{ color: '#34d399', fontWeight: '700' }}>₹{prod.sellPrice ?? prod.sell_price}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Items List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '18px' }}>
                {editingBill.items.map((item) => {
                  const rowTotal = (parseFloat(item.sellPrice) || 0) * (parseInt(item.quantity, 10) || 0);
                  return (
                    <div
                      key={item.tempId}
                      style={{
                        background: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        padding: '10px 12px',
                        display: 'grid',
                        gridTemplateColumns: '2fr 1.2fr 100px 80px 100px 36px',
                        gap: '8px',
                        alignItems: 'center',
                      }}
                    >
                      <div style={{ color: '#f8fafc', fontSize: '13px', fontWeight: '600' }}>
                        {item.productName}
                      </div>
                      <div style={{ color: '#94a3b8', fontSize: '12px' }}>
                        {item.productModel || '-'}
                      </div>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                        value={item.sellPrice}
                        onChange={(e) => handleEditItemChange(item.tempId, 'sellPrice', e.target.value)}
                      />
                      <input
                        type="number"
                        min="1"
                        style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                        value={item.quantity}
                        onChange={(e) => handleEditItemChange(item.tempId, 'quantity', e.target.value)}
                      />
                      <div style={{ color: '#34d399', fontWeight: '700', fontSize: '13px', textAlign: 'right' }}>
                        ₹{rowTotal.toFixed(2)}
                      </div>
                      <button
                        type="button"
                        style={{ ...styles.actionBtn, marginRight: 0, color: '#f87171', borderColor: '#ef4444' }}
                        onClick={() => handleRemoveEditItem(item.tempId)}
                        title="Remove item"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Discount, Tax, Payment */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Discount Type</label>
                  <select
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.discountType}
                    onChange={(e) => handleEditFieldChange('discountType', e.target.value)}
                  >
                    <option value="amount">Fixed (₹)</option>
                    <option value="percentage">Percentage (%)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Discount</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.discount}
                    onChange={(e) => handleEditFieldChange('discount', e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Payment Method</label>
                  <select
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.paymentMethod}
                    onChange={(e) => handleEditFieldChange('paymentMethod', e.target.value)}
                  >
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="upi">UPI</option>
                    <option value="cheque">Cheque</option>
                    <option value="credit">Credit</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Tax Type</label>
                  <select
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.taxType}
                    onChange={(e) => handleEditFieldChange('taxType', e.target.value)}
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="amount">Fixed (₹)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Tax</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.tax}
                    onChange={(e) => handleEditFieldChange('tax', e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: '700' }}>Paid Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
                    value={editingBill.paidAmount}
                    onChange={(e) => handleEditFieldChange('paidAmount', e.target.value)}
                  />
                </div>
              </div>

              {/* Live Totals */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '18px', padding: '12px 16px', background: '#0f172a', borderRadius: '8px', border: '1px solid #334155', fontSize: '13px', flexWrap: 'wrap' }}>
                <span style={{ color: '#94a3b8' }}>Subtotal: <strong style={{ color: '#f8fafc' }}>₹{editSalesTotals.subtotal.toFixed(2)}</strong></span>
                <span style={{ color: '#94a3b8' }}>Discount: <strong style={{ color: '#f87171' }}>-₹{editSalesTotals.discountAmount.toFixed(2)}</strong></span>
                <span style={{ color: '#94a3b8' }}>Tax: <strong style={{ color: '#f8fafc' }}>+₹{editSalesTotals.taxAmount.toFixed(2)}</strong></span>
                <span style={{ color: '#94a3b8' }}>Total: <strong style={{ color: '#60a5fa', fontSize: '15px' }}>₹{editSalesTotals.total.toFixed(2)}</strong></span>
                <span style={{ color: '#94a3b8' }}>Due: <strong style={{ color: editSalesTotals.due > 0 ? '#f87171' : '#34d399' }}>₹{editSalesTotals.due.toFixed(2)}</strong></span>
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

export default EmployeeBill;
