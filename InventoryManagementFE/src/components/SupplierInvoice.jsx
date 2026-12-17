import React, { useState, useEffect, useRef } from "react";
import { Eye, Printer, Edit, Trash2 } from "lucide-react";
import api from "../utils/api";
import { ActionButton, ActionGroup } from "./ActionButtons";

const PRODUCT_TYPES = [
  "Food",
  "Toys",
  "Motor",
  "Light",
  "Filter",
  "Plant",
  "Stone",
  "Net",
  "Acid",
  "Bowl",
  "Tank",
  "Cabinet",
  "Scrubber",
  "Magnet Cleaner",
  "Syfun",
  "Sponge",
];

const SupplierInvoice = ({ selectedSupplier = null, suppliers = [], onStockUpdated }) => {
  // State for invoices list
  const [invoices, setInvoices] = useState([]);
  const [filteredInvoices, setFilteredInvoices] = useState([]);
  const [invoicesLoading, setInvoicesLoading] = useState(true);
  const [pagination, setPagination] = useState({
    page: 1,
    per_page: 10,
    total: 0,
    pages: 1,
  });
  const [viewingInvoice, setViewingInvoice] = useState(null);
  const [showViewModal, setShowViewModal] = useState(false);

  // Search and filter states
  const [searchTerm, setSearchTerm] = useState("");
  const [dateRange, setDateRange] = useState({ start: "", end: "" });
  const [filterStatus, setFilterStatus] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [modalStep, setModalStep] = useState(1);
  const [editingInvoiceId, setEditingInvoiceId] = useState(null);

  // Form data (Supplier Issuer + Store Buyer + Estimate Bill fields)
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [billType, setBillType] = useState("CREDIT");
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [supplierInfo, setSupplierInfo] = useState({
    name: "",
    company: "",
    address: "",
    phone: "",
  });
  const [defaultStoreInfo, setDefaultStoreInfo] = useState({
    name: "",
    address: "",
    phone: "",
  });
  const [storeInfo, setStoreInfo] = useState({
    name: "",
    address: "",
    phone: "",
  });

  const [search, setSearch] = useState("");
  const [products, setProducts] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split("T")[0]);
  const [notes, setNotes] = useState("** Goods once sold cannot be taken back or exchanged **");
  const [formErrors, setFormErrors] = useState({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Balance & Payment details
  const [crDrNote, setCrDrNote] = useState(0);
  const [oldBalance, setOldBalance] = useState(0);
  const [receivedAmt, setReceivedAmt] = useState(0);
  const [totalBalanceOverride, setTotalBalanceOverride] = useState(null);
  const [paymentStatus, setPaymentStatus] = useState("unpaid");

  const searchRef = useRef(null);
  const modalRef = useRef(null);
  const viewModalRef = useRef(null);

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return "Invalid Date";
      return date.toLocaleDateString("en-IN");
    } catch {
      return "Invalid Date";
    }
  };

  const safeNumber = (value, defaultValue = 0) => {
    if (value === null || value === undefined) return defaultValue;
    const num = Number(value);
    return isNaN(num) ? defaultValue : num;
  };

  useEffect(() => {
    fetchDefaultStoreInfo();
  }, []);

  useEffect(() => {
    fetchInvoices();
  }, [pagination.page, selectedSupplier?.id]);

  useEffect(() => {
    applyFilters();
  }, [invoices, searchTerm, dateRange, filterStatus, sortBy]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (modalRef.current && !modalRef.current.contains(event.target) && showModal) {
        if (items.length > 0 || supplierInfo.name || supplierInfo.phone) {
          if (window.confirm("Are you sure you want to close? Your progress will be lost.")) {
            resetForm();
            setShowModal(false);
          }
        } else {
          setShowModal(false);
          resetForm();
        }
      }
      if (viewModalRef.current && !viewModalRef.current.contains(event.target) && showViewModal) {
        setShowViewModal(false);
        setViewingInvoice(null);
      }
    };

    if (showModal || showViewModal) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showModal, showViewModal, items, supplierInfo]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setProducts([]);
        setSearchError("");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (search.length >= 2) {
        fetchProducts();
      } else {
        setProducts([]);
        setSearchError("");
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchDefaultStoreInfo = async () => {
    try {
      const res = await api.get("/companies");
      const companies = res.data?.companies || res.data || [];
      const active = Array.isArray(companies)
        ? companies.find((c) => c.is_active) || companies[0]
        : null;
      if (active) {
        const info = {
          name: active.name || "",
          address: active.address || "",
          phone: active.phone || "",
        };
        setDefaultStoreInfo(info);
        setStoreInfo(info);
      }
    } catch {
      // Optional company settings; user can type store details manually
    }
  };

  const fetchInvoices = async () => {
    setInvoicesLoading(true);
    setError("");
    try {
      const supParam = selectedSupplier?.id ? `&supplier_id=${selectedSupplier.id}` : "";
      const response = await api.get(
        `/supplier-invoice?page=${pagination.page}&per_page=${pagination.per_page}${supParam}`
      );
      if (response.data && response.data.success) {
        setInvoices(response.data.items || []);
        setFilteredInvoices(response.data.items || []);
        setPagination({
          page: response.data.page || 1,
          per_page: response.data.per_page || 10,
          total: response.data.total || 0,
          pages: response.data.pages || 1,
        });
      } else {
        setError(response.data?.error || "Failed to load supplier invoices");
      }
    } catch (err) {
      console.error("Error fetching supplier invoices:", err);
      setError(err.response?.data?.error || err.message || "Failed to load supplier invoices");
    } finally {
      setInvoicesLoading(false);
    }
  };

  const applyFilters = () => {
    let filtered = [...invoices];

    if (searchTerm) {
      const term = searchTerm.toLowerCase().trim();
      filtered = filtered.filter(
        (inv) =>
          inv.invoice_number?.toLowerCase().includes(term) ||
          inv.supplier_name?.toLowerCase().includes(term) ||
          inv.supplier_company?.toLowerCase().includes(term) ||
          inv.supplier_phone?.toLowerCase().includes(term) ||
          inv.store_name?.toLowerCase().includes(term)
      );
    }

    if (dateRange.start && dateRange.end) {
      const start = new Date(dateRange.start);
      start.setHours(0, 0, 0, 0);
      const end = new Date(dateRange.end);
      end.setHours(23, 59, 59, 999);
      filtered = filtered.filter((inv) => {
        const invDate = new Date(inv.invoice_date);
        return invDate >= start && invDate <= end;
      });
    }

    if (filterStatus !== "all") {
      filtered = filtered.filter(
        (inv) => (inv.payment_status || inv.paymentStatus) === filterStatus
      );
    }

    filtered.sort((a, b) => {
      switch (sortBy) {
        case "newest":
          return new Date(b.invoice_date) - new Date(a.invoice_date);
        case "oldest":
          return new Date(a.invoice_date) - new Date(b.invoice_date);
        case "highest":
          return (b.net_amount || b.total || 0) - (a.net_amount || a.total || 0);
        case "lowest":
          return (a.net_amount || a.total || 0) - (b.net_amount || b.total || 0);
        default:
          return 0;
      }
    });

    setFilteredInvoices(filtered);
  };

  const resetFilters = () => {
    setSearchTerm("");
    setDateRange({ start: "", end: "" });
    setFilterStatus("all");
    setSortBy("newest");
    setFilteredInvoices(invoices);
  };

  const fetchProducts = async () => {
    setSearchLoading(true);
    setSearchError("");
    try {
      const response = await api.get(
        `/supplier-invoice/search-products?q=${encodeURIComponent(search)}`
      );
      if (Array.isArray(response.data)) {
        setProducts(response.data);
        if (response.data.length === 0) {
          setSearchError("No products found matching your search");
        }
      } else {
        setProducts([]);
        setSearchError("Unexpected response from server");
      }
    } catch (err) {
      console.error("Search error:", err);
      setSearchError("Failed to search products");
      setProducts([]);
    } finally {
      setSearchLoading(false);
    }
  };

  const fetchInvoiceDetails = async (id) => {
    try {
      const response = await api.get(`/supplier-invoice/${id}`);
      if (response.data && response.data.success) {
        setViewingInvoice(response.data.invoice);
        setShowViewModal(true);
      }
    } catch (err) {
      console.error("Error fetching supplier invoice details:", err);
      setError("Failed to load supplier invoice details");
      setTimeout(() => setError(""), 3000);
    }
  };

  const computeLineItem = (rawItem, changedField = null) => {
    const qty = Math.max(1, parseInt(rawItem.qty ?? rawItem.quantity, 10) || 1);
    const rate = Math.max(0, parseFloat(rawItem.rate ?? rawItem.price) || 0);
    const total = +(qty * rate).toFixed(2);
    let discPercent = Math.min(100, Math.max(0, parseFloat(rawItem.discPercent ?? 0) || 0));
    let discAmt = Math.max(0, parseFloat(rawItem.discAmt ?? 0) || 0);

    if (changedField === "discAmt") {
      discAmt = Math.min(discAmt, total);
      discPercent = total > 0 ? +((discAmt / total) * 100).toFixed(2) : 0;
    } else {
      discAmt = +((total * discPercent) / 100).toFixed(2);
    }

    const amount = +Math.max(0, total - discAmt).toFixed(2);
    return {
      ...rawItem,
      qty,
      rate,
      per: rawItem.per || "Nos",
      total,
      discPercent: changedField === "discPercent" ? rawItem.discPercent : discPercent,
      discAmt: changedField === "discAmt" ? rawItem.discAmt : discAmt,
      amount,
    };
  };

  const handleSelectExistingSupplier = (supId) => {
    setSelectedSupplierId(supId);
    if (!supId) return;
    const found = suppliers.find((s) => String(s.id) === String(supId));
    if (found) {
      setSupplierInfo({
        name: found.name || "",
        company: found.company || "",
        address: found.address || "",
        phone: (found.phone || "").replace(/\D/g, "").slice(0, 15),
      });
      setFormErrors((prev) => ({ ...prev, name: undefined }));
    }
  };

  const openEditInvoice = async (invoice) => {
    try {
      setLoading(true);
      const response = await api.get(`/supplier-invoice/${invoice.id}`);
      const inv = response.data?.invoice || invoice;

      const toInputDate = (val, fallback) => {
        if (!val) return fallback;
        const d = new Date(val);
        return isNaN(d.getTime()) ? fallback : d.toISOString().split("T")[0];
      };

      setInvoiceNumber(inv.invoice_number || inv.invoiceNumber || "");
      setBillType(inv.bill_type || inv.billType || "CREDIT");
      setSelectedSupplierId(inv.supplier_id ? String(inv.supplier_id) : "");
      setSupplierInfo({
        name: inv.supplier_name || inv.supplierName || "",
        company: inv.supplier_company || inv.supplierCompany || "",
        address: inv.supplier_address || inv.supplierAddress || "",
        phone: (inv.supplier_phone || inv.supplierPhone || "").replace(/\D/g, "").slice(0, 15),
      });
      setStoreInfo({
        name: inv.store_name || inv.storeName || defaultStoreInfo.name || "",
        address: inv.store_address || inv.storeAddress || defaultStoreInfo.address || "",
        phone: inv.store_phone || inv.storePhone || defaultStoreInfo.phone || "",
      });

      const mappedItems = (inv.items || []).map((item, idx) =>
        computeLineItem({
          productId: item.product_id || item.productId || 0,
          sno: item.sno || idx + 1,
          description: item.description || "",
          type: item.type || item.product_type || item.productType || "",
          qty: safeNumber(item.qty ?? item.quantity, 1),
          rate: safeNumber(item.rate, 0),
          per: item.per || "Nos",
          discPercent: safeNumber(item.disc_percent ?? item.discPercent, 0),
          discAmt: safeNumber(item.disc_amt ?? item.discAmt, 0),
        })
      );

      setItems(mappedItems);
      setCrDrNote(safeNumber(inv.cr_dr_note ?? inv.crDrNote, 0));
      setOldBalance(safeNumber(inv.old_balance ?? inv.oldBalance, 0));
      setReceivedAmt(safeNumber(inv.received_amt ?? inv.receivedAmt, 0));
      setTotalBalanceOverride(inv.total_balance ?? inv.totalBalance ?? null);
      setNotes(inv.notes || "** Goods once sold cannot be taken back or exchanged **");
      setInvoiceDate(
        toInputDate(inv.invoice_date || inv.invoiceDate, new Date().toISOString().split("T")[0])
      );
      setPaymentStatus(inv.payment_status || inv.paymentStatus || "unpaid");
      setFormErrors({});
      setEditingInvoiceId(inv.id);
      setModalStep(1);
      setShowModal(true);
    } catch (err) {
      console.error("Error loading supplier invoice for edit:", err);
      setError("Failed to load supplier invoice for editing");
      setTimeout(() => setError(""), 3000);
    } finally {
      setLoading(false);
    }
  };

  const deleteInvoice = async (id, invNumber) => {
    if (
      !window.confirm(
        `Are you sure you want to delete Supplier Invoice "${invNumber}"? Linked product stock additions will also be reversed.`
      )
    )
      return;
    try {
      await api.delete(`/supplier-invoice/${id}`);
      setSuccess("Supplier invoice deleted successfully");
      fetchInvoices();
      if (onStockUpdated) onStockUpdated();
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      console.error("Error deleting supplier invoice:", err);
      setError("Failed to delete supplier invoice");
      setTimeout(() => setError(""), 3000);
    }
  };

  const updatePaymentStatus = async (id, status, method = null) => {
    try {
      const response = await api.patch(`/supplier-invoice/${id}/payment`, {
        paymentStatus: status,
        paymentMethod: method,
      });
      if (response.data && response.data.success) {
        setSuccess("Payment status updated successfully");
        fetchInvoices();
        if (viewingInvoice) {
          fetchInvoiceDetails(id);
        }
        setTimeout(() => setSuccess(""), 3000);
      }
    } catch (err) {
      console.error("Error updating payment status:", err);
      setError("Failed to update payment status");
      setTimeout(() => setError(""), 3000);
    }
  };

  const validateStep1 = () => {
    const errors = {};
    if (!supplierInfo.name.trim() && !supplierInfo.company.trim()) {
      errors.name = "Supplier name or company is required";
    }
    if (supplierInfo.phone && !/^\d{7,15}$/.test(supplierInfo.phone.replace(/\D/g, ""))) {
      errors.phone = "Enter a valid phone number";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNextStep = () => {
    if (modalStep === 1 && validateStep1()) {
      setModalStep(2);
    } else if (modalStep === 2 && items.length > 0) {
      const invalid = items.some((it) => !(it.description || "").trim());
      if (invalid) {
        setError("Description of Goods is required for all line items");
        setTimeout(() => setError(""), 3000);
        return;
      }
      setModalStep(3);
    }
  };

  const handleBackStep = () => {
    setModalStep(modalStep - 1);
  };

  const resetForm = () => {
    setEditingInvoiceId(null);
    setInvoiceNumber("");
    setBillType("CREDIT");
    if (selectedSupplier) {
      setSelectedSupplierId(String(selectedSupplier.id || ""));
      setSupplierInfo({
        name: selectedSupplier.name || "",
        company: selectedSupplier.company || "",
        address: selectedSupplier.address || "",
        phone: (selectedSupplier.phone || "").replace(/\D/g, "").slice(0, 15),
      });
    } else {
      setSelectedSupplierId("");
      setSupplierInfo({ name: "", company: "", address: "", phone: "" });
    }
    setStoreInfo({ ...defaultStoreInfo });
    setItems([]);
    setCrDrNote(0);
    setOldBalance(0);
    setReceivedAmt(0);
    setTotalBalanceOverride(null);
    setNotes("** Goods once sold cannot be taken back or exchanged **");
    setInvoiceDate(new Date().toISOString().split("T")[0]);
    setPaymentStatus("unpaid");
    setModalStep(1);
    setFormErrors({});
    setSearch("");
    setProducts([]);
    setSearchError("");
    setError("");
    setSuccess("");
  };

  const addProduct = (product) => {
    const desc = product.description || product.name || "";
    const existing = items.find((i) => i.productId && i.productId === product.id);
    if (existing) {
      setItems(
        items.map((i) =>
          i.productId === product.id
            ? computeLineItem({ ...i, qty: (parseInt(i.qty, 10) || 1) + 1 })
            : i
        )
      );
      setSuccess(`${desc} quantity increased`);
    } else {
      const newItem = computeLineItem({
        productId: product.id,
        sno: items.length + 1,
        description: desc,
        type: product.type || "",
        qty: 1,
        rate: parseFloat(product.rate ?? product.sellPrice ?? 0) || 0,
        per: product.per || "Nos",
        discPercent: parseFloat(product.discPercent ?? 0) || 0,
        discAmt: 0,
      });
      setItems([...items, newItem]);
      setSuccess(`${desc} added`);
    }
    setSearch("");
    setProducts([]);
    setSearchError("");
    setTimeout(() => setSuccess(""), 2000);
  };

  const addCustomItem = () => {
    const newItem = computeLineItem({
      productId: 0,
      sno: items.length + 1,
      description: "",
      type: "",
      qty: 1,
      rate: 0,
      per: "Nos",
      discPercent: 0,
      discAmt: 0,
    });
    setItems([...items, newItem]);
  };

  const updateItemField = (index, field, value) => {
    const updated = [...items];
    const nextItem = { ...updated[index], [field]: value };
    updated[index] = computeLineItem(nextItem, field);
    setItems(updated);
  };

  const removeItem = (index) => {
    const updated = [...items];
    const removedItem = updated[index];
    updated.splice(index, 1);
    setItems(updated.map((it, idx) => ({ ...it, sno: idx + 1 })));
    setSuccess(`${removedItem.description || "Item"} removed`);
    setTimeout(() => setSuccess(""), 2000);
  };

  const subtotal = items.reduce((sum, item) => sum + (parseFloat(item.total) || 0), 0);
  const pDisc = items.reduce((sum, item) => sum + (parseFloat(item.discAmt) || 0), 0);
  const netAmount = items.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
  const estimateAmt = netAmount;
  const computedTotalBalance =
    (parseFloat(oldBalance) || 0) + estimateAmt - (parseFloat(receivedAmt) || 0);
  const totalBalance =
    totalBalanceOverride !== null
      ? parseFloat(totalBalanceOverride) || 0
      : computedTotalBalance;

  const saveInvoice = async () => {
    if (items.length === 0) {
      setError("Add at least one item first");
      setTimeout(() => setError(""), 3000);
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    const payload = {
      invoiceNumber: invoiceNumber.trim(),
      billType: billType.trim().toUpperCase() || "CREDIT",
      supplierId: selectedSupplierId ? parseInt(selectedSupplierId, 10) : null,
      supplierName: (supplierInfo.name || supplierInfo.company).trim(),
      supplierCompany: supplierInfo.company.trim(),
      supplierAddress: supplierInfo.address.trim(),
      supplierPhone: supplierInfo.phone.replace(/\D/g, ""),
      storeName: storeInfo.name.trim(),
      storeAddress: storeInfo.address.trim(),
      storePhone: storeInfo.phone.trim(),
      invoiceDate,
      crDrNote: parseFloat(crDrNote) || 0,
      oldBalance: parseFloat(oldBalance) || 0,
      receivedAmt: parseFloat(receivedAmt) || 0,
      totalBalance: totalBalance,
      notes: notes.trim(),
      paymentMethod: billType.toLowerCase(),
      paymentStatus,
      items: items.map((item, idx) => ({
        productId: item.productId || 0,
        sno: idx + 1,
        description: (item.description || "").trim(),
        type: (item.type || "").trim(),
        qty: parseInt(item.qty, 10) || 1,
        rate: parseFloat(item.rate) || 0,
        per: (item.per || "Nos").trim() || "Nos",
        discPercent: parseFloat(item.discPercent) || 0,
        discAmt: parseFloat(item.discAmt) || 0,
      })),
    };

    try {
      const res = editingInvoiceId
        ? await api.put(`/supplier-invoice/${editingInvoiceId}`, payload)
        : await api.post("/supplier-invoice", payload);

      if (res.data && res.data.success) {
        if (onStockUpdated) onStockUpdated();
        if (editingInvoiceId) {
          setSuccess("Supplier Invoice Updated Successfully!");
          fetchInvoices();
          resetForm();
          setShowModal(false);
          setTimeout(() => setSuccess(""), 3000);
        } else {
          setSuccess(`Supplier Invoice Created! INV.No: ${res.data.invoiceNumber}`);
          fetchInvoices();
          setTimeout(() => {
            if (
              window.confirm(
                `Supplier Invoice ${res.data.invoiceNumber} saved!\n\nDo you want to print it?`
              )
            ) {
              handlePrintInvoice(res.data.invoice);
            }
            resetForm();
            setShowModal(false);
            setSuccess("");
          }, 800);
        }
      } else {
        setError(res.data?.error || "Failed to save supplier invoice");
      }
    } catch (err) {
      console.error("Error saving supplier invoice:", err);
      setError(err.response?.data?.error || "Failed to save supplier invoice");
      setTimeout(() => setError(""), 5000);
    } finally {
      setLoading(false);
    }
  };

  const numberToWords = (num) => {
    const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
    const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    const teens = [
      "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen",
      "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
    ];

    const convertLessThanThousand = (n) => {
      if (n === 0) return "";
      if (n < 10) return ones[n];
      if (n < 20) return teens[n - 10];
      if (n < 100) return tens[Math.floor(n / 10)] + " " + ones[n % 10];
      return ones[Math.floor(n / 100)] + " Hundred " + convertLessThanThousand(n % 100);
    };

    let amount = Math.floor(num);
    const paise = Math.round((num - amount) * 100);

    let words = "";
    if (amount >= 10000000) {
      words += convertLessThanThousand(Math.floor(amount / 10000000)) + " Crore ";
      amount %= 10000000;
    }
    if (amount >= 100000) {
      words += convertLessThanThousand(Math.floor(amount / 100000)) + " Lakh ";
      amount %= 100000;
    }
    if (amount >= 1000) {
      words += convertLessThanThousand(Math.floor(amount / 1000)) + " Thousand ";
      amount %= 1000;
    }
    words += convertLessThanThousand(amount);

    if (paise > 0) {
      words += " and " + convertLessThanThousand(paise) + " Paise";
    }

    return words.trim() || "Zero Rupees";
  };

  const handlePrintInvoice = (invoice) => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      alert("Please allow pop-ups to print the supplier invoice");
      return;
    }

    const safeNum = (val) => {
      const num = parseFloat(val);
      return isNaN(num) ? 0 : num;
    };

    const invNo = invoice.invoice_number || invoice.invoiceNumber || "";
    const invDate = formatDate(invoice.invoice_date || invoice.invoiceDate);
    const bType = (invoice.bill_type || invoice.billType || "CREDIT").toUpperCase();

    // Top-left: Supplier (Bill Issuer)
    const supTitle =
      invoice.supplier_company ||
      invoice.supplierCompany ||
      invoice.supplier_name ||
      invoice.supplierName ||
      "";
    const supName = invoice.supplier_name || invoice.supplierName || "";
    const supAddr = invoice.supplier_address || invoice.supplierAddress || "";
    const supPhone = invoice.supplier_phone || invoice.supplierPhone || "";

    // Top-right: Our Store / Buyer
    const buyerName = invoice.store_name || invoice.storeName || "";
    const buyerAddr = invoice.store_address || invoice.storeAddress || "";
    const buyerPhone = invoice.store_phone || invoice.storePhone || "";
    const buyerAddrPhone = [buyerAddr, buyerPhone].filter(Boolean).join("-");

    const pDiscVal = safeNum(invoice.p_disc ?? invoice.pDisc);
    const netAmtVal = safeNum(invoice.net_amount ?? invoice.netAmount ?? invoice.total);
    const crDrVal = safeNum(invoice.cr_dr_note ?? invoice.crDrNote);
    const oldBalVal = safeNum(invoice.old_balance ?? invoice.oldBalance);
    const estAmtVal = safeNum(invoice.estimate_amt ?? invoice.estimateAmt ?? netAmtVal);
    const recAmtVal = safeNum(invoice.received_amt ?? invoice.receivedAmt);
    const totBalVal = safeNum(
      invoice.total_balance ?? invoice.totalBalance ?? oldBalVal + estAmtVal - recAmtVal
    );
    const billNotes = invoice.notes || "** Goods once sold cannot be taken back or exchanged **";

    const itemsList = invoice.items || [];
    const itemsHtml = itemsList
      .map((item, idx) => {
        const qty = safeNum(item.qty ?? item.quantity);
        const rate = safeNum(item.rate);
        const lineTotal = safeNum(item.total ?? qty * rate);
        const discPct = safeNum(item.disc_percent ?? item.discPercent);
        const discAmt = safeNum(item.disc_amt ?? item.discAmt);
        const amount = safeNum(item.amount ?? lineTotal - discAmt);
        return `
          <tr>
            <td style="text-align: center;">${item.sno || idx + 1}</td>
            <td style="text-align: left;">${item.description || ""}</td>
            <td style="text-align: left;">${item.type || item.product_type || item.productType || "-"}</td>
            <td style="text-align: right;">${qty}</td>
            <td style="text-align: right;">${rate.toFixed(2)}</td>
            <td style="text-align: center;">${item.per || "Nos"}</td>
            <td style="text-align: right;">${lineTotal.toFixed(2)}</td>
            <td style="text-align: right;">${discPct.toFixed(2)}</td>
            <td style="text-align: right;">${discAmt.toFixed(2)}</td>
            <td style="text-align: right;">${amount.toFixed(2)}</td>
          </tr>
        `;
      })
      .join("");

    const emptyRowsCount = Math.max(0, 18 - itemsList.length);
    const fillerRowsHtml = Array.from({ length: emptyRowsCount })
      .map(
        () => `
        <tr class="filler-row">
          <td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td>
        </tr>
      `
      )
      .join("");

    const printContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Supplier Invoice ${invNo}</title>
        <style>
          @page { size: A4 portrait; margin: 10mm; }
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            font-family: 'Times New Roman', Georgia, serif;
            color: #000000;
            font-size: 12px;
            background: #ffffff;
            padding: 8px;
          }
          .bill-box { border: 1.5px solid #000000; width: 100%; }
          .bill-title {
            text-align: center;
            font-weight: bold;
            font-size: 14px;
            padding: 4px 0;
            border-bottom: 1px solid #000000;
          }
          .header-grid {
            display: flex;
            justify-content: space-between;
            padding: 8px 12px;
            border-bottom: 1.5px solid #000000;
          }
          .seller-block { width: 54%; }
          .seller-name {
            font-size: 18px;
            font-weight: bold;
            margin-bottom: 4px;
            letter-spacing: 0.4px;
            text-transform: uppercase;
          }
          .seller-line { font-size: 11px; font-weight: bold; line-height: 1.35; }
          .meta-block { width: 44%; font-size: 11.5px; line-height: 1.45; }
          .meta-top {
            display: flex;
            justify-content: space-between;
            font-weight: bold;
            margin-bottom: 2px;
          }
          .bill-type { font-weight: bold; text-transform: uppercase; }
          .customer-line { font-weight: bold; text-transform: uppercase; }
          table.items-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
          table.items-table th {
            border-bottom: 1.5px solid #000000;
            border-right: 1px solid #000000;
            padding: 4px 5px;
            font-size: 11.5px;
            font-weight: bold;
            text-align: center;
          }
          table.items-table th:last-child,
          table.items-table td:last-child { border-right: none; }
          table.items-table td {
            border-right: 1px solid #000000;
            padding: 3px 6px;
            font-size: 11.5px;
            vertical-align: top;
          }
          table.items-table tbody tr:not(.filler-row) td { border-bottom: 1px solid #cbd5e1; }
          table.items-table tr.filler-row td { height: 18px; }
          .summary-strip {
            border-top: 1.5px solid #000000;
            border-bottom: 1px solid #000000;
            display: flex;
            justify-content: flex-end;
            gap: 32px;
            padding: 6px 12px;
            font-weight: bold;
            font-size: 12.5px;
          }
          .words-strip {
            border-bottom: 1px solid #000000;
            display: flex;
            justify-content: space-between;
            padding: 6px 12px;
            font-size: 12px;
          }
          .words-text { font-size: 13px; }
          .crdr-text { font-weight: bold; min-width: 160px; text-align: right; }
          .footer-section { padding: 8px 12px; font-size: 12px; line-height: 1.45; }
          .terms-line { font-weight: bold; margin-bottom: 4px; }
          .balance-row { display: flex; width: 260px; justify-content: space-between; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="bill-box">
          <div class="bill-title">Supplier Estimate Bill</div>
          <div class="header-grid">
            <div class="seller-block">
              <div class="seller-name">${supTitle}</div>
              ${supName && supName !== supTitle ? `<div class="seller-line">Contact: ${supName}</div>` : ""}
              ${supAddr ? `<div class="seller-line">${supAddr}</div>` : ""}
              ${supPhone ? `<div class="seller-line">Phone : ${supPhone}</div>` : ""}
            </div>
            <div class="meta-block">
              <div class="meta-top">
                <span>INV.No: ${invNo}</span>
                <span>Date: ${invDate}</span>
              </div>
              <div class="bill-type">${bType}</div>
              ${buyerName ? `<div class="customer-line">${buyerName}</div>` : ""}
              ${buyerAddrPhone ? `<div class="customer-line">${buyerAddrPhone}</div>` : ""}
            </div>
          </div>

          <table class="items-table">
            <thead>
              <tr>
                <th style="width: 5%;">Sno.</th>
                <th style="width: 28%; text-align: left;">Description of Goods.</th>
                <th style="width: 11%; text-align: left;">Type</th>
                <th style="width: 6%;">Qty</th>
                <th style="width: 9%;">Rate.</th>
                <th style="width: 6%;">Per</th>
                <th style="width: 10%;">Total</th>
                <th style="width: 7%;">Disc%</th>
                <th style="width: 8%;">DiscAmt</th>
                <th style="width: 10%;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml || `<tr><td colspan="10" style="text-align:center; padding: 12px;">No items</td></tr>`}
              ${fillerRowsHtml}
            </tbody>
          </table>

          <div class="summary-strip">
            <span>P.Disc: &nbsp; ${pDiscVal.toFixed(2)}</span>
            <span>NET AMOUNT: &nbsp; ${netAmtVal.toFixed(2)}</span>
          </div>

          <div class="words-strip">
            <span class="words-text">Rs. ${numberToWords(netAmtVal)} only</span>
            <span class="crdr-text">CR/DR NOTE-${crDrVal}</span>
          </div>

          <div class="footer-section">
            <div class="terms-line">${billNotes}</div>
            <div class="balance-row"><span>OLD BALANCE :</span><span>${oldBalVal.toFixed(2)}</span></div>
            <div class="balance-row"><span>ESTIMATE AMT:</span><span>${estAmtVal.toFixed(2)}</span></div>
            <div class="balance-row"><span>RECEIVED AMT:</span><span>${recAmtVal.toFixed(2)}</span></div>
            <div class="balance-row"><span>TOTAL BALANCE :</span><span>${totBalVal.toFixed(2)}</span></div>
          </div>
        </div>
      </body>
      </html>
    `;

    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 500);
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h2 style={styles.title}>Supplier Invoices</h2>
        <button
          style={styles.createButton}
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
        >
          + Create Supplier Invoice
        </button>
      </div>

      {error && (
        <div style={{ ...styles.alert, ...styles.alertError, marginBottom: "20px", whiteSpace: "pre-wrap" }}>
          ⚠️ {error}
        </div>
      )}

      {success && (
        <div style={{ ...styles.alert, ...styles.alertSuccess, marginBottom: "20px", whiteSpace: "pre-wrap" }}>
          ✅ {success}
        </div>
      )}

      {/* Search and Filter Bar */}
      <div style={styles.filterBar}>
        <div style={styles.searchBox}>
          <input
            type="text"
            style={styles.searchInput}
            placeholder="Search by INV.No, supplier, phone, store..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button style={styles.clearSearch} onClick={() => setSearchTerm("")}>
              ×
            </button>
          )}
        </div>

        <input
          type="date"
          style={styles.filterInput}
          value={dateRange.start}
          onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
        />

        <input
          type="date"
          style={styles.filterInput}
          value={dateRange.end}
          onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
        />

        <select
          style={styles.filterSelect}
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="all">All Status</option>
          <option value="paid">Paid</option>
          <option value="unpaid">Unpaid</option>
          <option value="partial">Partial</option>
        </select>

        <select
          style={styles.filterSelect}
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="highest">Highest Amount</option>
          <option value="lowest">Lowest Amount</option>
        </select>

        <button style={styles.resetButton} onClick={resetFilters}>
          Reset Filters
        </button>
      </div>

      {!invoicesLoading && (
        <div style={styles.resultsCount}>
          Showing {filteredInvoices.length} of {invoices.length} supplier invoices
        </div>
      )}

      <div style={styles.tableContainer}>
        {invoicesLoading ? (
          <div style={styles.loadingState}>Loading supplier invoices...</div>
        ) : filteredInvoices.length === 0 ? (
          <div style={styles.emptyState}>
            <p>No supplier invoices found. Click "Create Supplier Invoice" to get started.</p>
          </div>
        ) : (
          <>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>INV.No</th>
                  <th style={styles.th}>Date</th>
                  <th style={styles.th}>Type</th>
                  <th style={styles.th}>Supplier</th>
                  <th style={styles.th}>Address / Phone</th>
                  <th style={styles.th}>P.Disc</th>
                  <th style={styles.th}>Net Amount</th>
                  <th style={styles.th}>Received</th>
                  <th style={styles.th}>Total Balance</th>
                  <th style={styles.th}>Payment</th>
                  <th style={{ ...styles.th, textAlign: "center" }}>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td style={styles.td}>{invoice.invoice_number || invoice.invoiceNumber}</td>
                    <td style={styles.td}>{formatDate(invoice.invoice_date || invoice.invoiceDate)}</td>
                    <td style={styles.td}>{(invoice.bill_type || invoice.billType || "CREDIT").toUpperCase()}</td>
                    <td style={styles.td}>
                      {invoice.supplier_company || invoice.supplierCompany || invoice.supplier_name || invoice.supplierName}
                    </td>
                    <td style={styles.td}>
                      {[
                        invoice.supplier_address || invoice.supplierAddress,
                        invoice.supplier_phone || invoice.supplierPhone,
                      ]
                        .filter(Boolean)
                        .join(" - ") || "-"}
                    </td>
                    <td style={styles.td}>₹{safeNumber(invoice.p_disc ?? invoice.pDisc).toFixed(2)}</td>
                    <td style={styles.td}>₹{safeNumber(invoice.net_amount ?? invoice.netAmount ?? invoice.total).toFixed(2)}</td>
                    <td style={styles.td}>₹{safeNumber(invoice.received_amt ?? invoice.receivedAmt).toFixed(2)}</td>
                    <td style={styles.td}>₹{safeNumber(invoice.total_balance ?? invoice.totalBalance).toFixed(2)}</td>
                    <td style={styles.td}>
                      <span
                        style={{
                          ...styles.statusBadge,
                          backgroundColor:
                            (invoice.payment_status || invoice.paymentStatus) === "paid"
                              ? "#10b981"
                              : (invoice.payment_status || invoice.paymentStatus) === "partial"
                              ? "#f59e0b"
                              : "#ef4444",
                        }}
                      >
                        {invoice.payment_status || invoice.paymentStatus || "unpaid"}
                      </span>
                    </td>
                    <td style={{ ...styles.td, textAlign: "center" }}>
                      <ActionGroup>
                        <ActionButton
                          variant="view"
                          onClick={() => fetchInvoiceDetails(invoice.id)}
                          title="View Supplier Invoice"
                        >
                          <Eye size={15} />
                        </ActionButton>
                        <ActionButton
                          variant="print"
                          onClick={() => handlePrintInvoice(invoice)}
                          title="Print Supplier Invoice"
                        >
                          <Printer size={15} />
                        </ActionButton>
                        <ActionButton
                          variant="edit"
                          onClick={() => openEditInvoice(invoice)}
                          title="Edit Supplier Invoice"
                        >
                          <Edit size={15} />
                        </ActionButton>
                        <ActionButton
                          variant="delete"
                          onClick={() => deleteInvoice(invoice.id, invoice.invoiceNumber)}
                          title="Delete Supplier Invoice"
                        >
                          <Trash2 size={15} />
                        </ActionButton>
                      </ActionGroup>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {pagination.pages > 1 && (
              <div style={styles.pagination}>
                <button
                  style={styles.pageButton}
                  onClick={() => setPagination({ ...pagination, page: pagination.page - 1 })}
                  disabled={pagination.page === 1}
                >
                  Previous
                </button>
                <span style={styles.pageInfo}>
                  Page {pagination.page} of {pagination.pages}
                </span>
                <button
                  style={styles.pageButton}
                  onClick={() => setPagination({ ...pagination, page: pagination.page + 1 })}
                  disabled={pagination.page === pagination.pages}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* View Supplier Invoice Modal */}
      {showViewModal && viewingInvoice && (
        <div style={styles.modalOverlay}>
          <div style={{ ...styles.modal, maxWidth: "1050px" }} ref={viewModalRef}>
            <div style={styles.modalHeader}>
              <h3 style={styles.modalTitle}>
                Supplier Estimate Bill - {viewingInvoice.invoice_number || viewingInvoice.invoiceNumber}
              </h3>
              <button
                style={styles.closeButton}
                onClick={() => {
                  setShowViewModal(false);
                  setViewingInvoice(null);
                }}
              >
                ×
              </button>
            </div>

            <div style={styles.modalContent}>
              {/* Top Header Preview */}
              <div style={styles.viewTwoColumn}>
                <div style={styles.viewColumn}>
                  <div style={styles.viewSection}>
                    <h4 style={styles.viewSectionTitle}>Supplier (Bill Issuer)</h4>
                    <div style={styles.viewCard}>
                      <p>
                        <strong>
                          {viewingInvoice.supplier_company ||
                            viewingInvoice.supplierCompany ||
                            viewingInvoice.supplier_name ||
                            viewingInvoice.supplierName}
                        </strong>
                      </p>
                      {(viewingInvoice.supplier_name || viewingInvoice.supplierName) && (
                        <p>Contact: {viewingInvoice.supplier_name || viewingInvoice.supplierName}</p>
                      )}
                      {(viewingInvoice.supplier_address || viewingInvoice.supplierAddress) && (
                        <p>Address: {viewingInvoice.supplier_address || viewingInvoice.supplierAddress}</p>
                      )}
                      {(viewingInvoice.supplier_phone || viewingInvoice.supplierPhone) && (
                        <p>Phone: {viewingInvoice.supplier_phone || viewingInvoice.supplierPhone}</p>
                      )}
                    </div>
                  </div>
                </div>

                <div style={styles.viewColumn}>
                  <div style={styles.viewSection}>
                    <h4 style={styles.viewSectionTitle}>Bill & Store Details</h4>
                    <div style={styles.viewCard}>
                      <p><strong>INV.No:</strong> {viewingInvoice.invoice_number || viewingInvoice.invoiceNumber}</p>
                      <p><strong>Date:</strong> {formatDate(viewingInvoice.invoice_date || viewingInvoice.invoiceDate)}</p>
                      <p><strong>Type:</strong> {(viewingInvoice.bill_type || viewingInvoice.billType || "CREDIT").toUpperCase()}</p>
                      {(viewingInvoice.store_name || viewingInvoice.storeName) && (
                        <p><strong>Store:</strong> {viewingInvoice.store_name || viewingInvoice.storeName}</p>
                      )}
                      {(viewingInvoice.store_address || viewingInvoice.storeAddress || viewingInvoice.store_phone || viewingInvoice.storePhone) && (
                        <p>
                          {[
                            viewingInvoice.store_address || viewingInvoice.storeAddress,
                            viewingInvoice.store_phone || viewingInvoice.storePhone,
                          ]
                            .filter(Boolean)
                            .join(" - ")}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Status Update */}
              <div style={styles.statusUpdateSection}>
                <h4 style={styles.viewSectionTitle}>Update Payment Status</h4>
                <div style={styles.statusUpdateRow}>
                  <div style={styles.statusUpdateField}>
                    <label style={styles.label}>Payment Status</label>
                    <select
                      style={styles.statusSelect}
                      value={viewingInvoice.payment_status || viewingInvoice.paymentStatus || "unpaid"}
                      onChange={(e) =>
                        updatePaymentStatus(
                          viewingInvoice.id,
                          e.target.value,
                          viewingInvoice.payment_method || viewingInvoice.paymentMethod
                        )
                      }
                    >
                      <option value="paid">Paid</option>
                      <option value="unpaid">Unpaid</option>
                      <option value="partial">Partial</option>
                    </select>
                  </div>
                  <div style={styles.statusUpdateField}>
                    <label style={styles.label}>Bill / Payment Type</label>
                    <select
                      style={styles.statusSelect}
                      value={viewingInvoice.payment_method || viewingInvoice.paymentMethod || "credit"}
                      onChange={(e) =>
                        updatePaymentStatus(
                          viewingInvoice.id,
                          viewingInvoice.payment_status || viewingInvoice.paymentStatus,
                          e.target.value
                        )
                      }
                    >
                      <option value="credit">CREDIT</option>
                      <option value="cash">CASH</option>
                      <option value="upi">UPI</option>
                      <option value="card">CARD</option>
                      <option value="bank_transfer">BANK TRANSFER</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div style={styles.viewSection}>
                <h4 style={styles.viewSectionTitle}>Items</h4>
                <div style={styles.tableContainer}>
                  <table style={styles.table}>
                    <thead>
                      <tr>
                        <th style={styles.th}>Sno.</th>
                        <th style={styles.th}>Description of Goods.</th>
                        <th style={styles.th}>Type</th>
                        <th style={styles.th}>Qty</th>
                        <th style={styles.th}>Rate.</th>
                        <th style={styles.th}>Per</th>
                        <th style={styles.th}>Total</th>
                        <th style={styles.th}>Disc%</th>
                        <th style={styles.th}>DiscAmt</th>
                        <th style={styles.th}>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewingInvoice.items?.map((item, index) => {
                        const qty = safeNumber(item.qty ?? item.quantity);
                        const rate = safeNumber(item.rate);
                        const lineTotal = safeNumber(item.total ?? qty * rate);
                        const discPct = safeNumber(item.disc_percent ?? item.discPercent);
                        const discAmt = safeNumber(item.disc_amt ?? item.discAmt);
                        const amount = safeNumber(item.amount ?? lineTotal - discAmt);
                        return (
                          <tr key={index}>
                            <td style={styles.td}>{item.sno || index + 1}</td>
                            <td style={styles.td}>{item.description}</td>
                            <td style={styles.td}>{item.type || item.product_type || item.productType || "-"}</td>
                            <td style={styles.td}>{qty}</td>
                            <td style={styles.td}>₹{rate.toFixed(2)}</td>
                            <td style={styles.td}>{item.per || "Nos"}</td>
                            <td style={styles.td}>₹{lineTotal.toFixed(2)}</td>
                            <td style={styles.td}>{discPct.toFixed(2)}</td>
                            <td style={styles.td}>₹{discAmt.toFixed(2)}</td>
                            <td style={styles.td}>₹{amount.toFixed(2)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div style={styles.viewSummary}>
                <div style={styles.viewSummaryItem}>
                  <strong>P.Disc:</strong> ₹{safeNumber(viewingInvoice.p_disc ?? viewingInvoice.pDisc).toFixed(2)}
                </div>
                <div style={{ ...styles.viewSummaryItem, ...styles.viewTotal }}>
                  <strong>NET AMOUNT:</strong> ₹
                  {safeNumber(viewingInvoice.net_amount ?? viewingInvoice.netAmount ?? viewingInvoice.total).toFixed(2)}
                </div>
                <div style={styles.viewAmountWords}>
                  Rs.{" "}
                  {numberToWords(
                    safeNumber(viewingInvoice.net_amount ?? viewingInvoice.netAmount ?? viewingInvoice.total)
                  )}{" "}
                  only
                </div>
                <hr style={styles.divider} />
                <div style={styles.viewSummaryItem}>
                  <strong>CR/DR NOTE:</strong> {safeNumber(viewingInvoice.cr_dr_note ?? viewingInvoice.crDrNote).toFixed(2)}
                </div>
                <div style={styles.viewSummaryItem}>
                  <strong>OLD BALANCE:</strong> ₹{safeNumber(viewingInvoice.old_balance ?? viewingInvoice.oldBalance).toFixed(2)}
                </div>
                <div style={styles.viewSummaryItem}>
                  <strong>ESTIMATE AMT:</strong> ₹
                  {safeNumber(viewingInvoice.estimate_amt ?? viewingInvoice.estimateAmt ?? viewingInvoice.total).toFixed(2)}
                </div>
                <div style={styles.viewSummaryItem}>
                  <strong>RECEIVED AMT:</strong> ₹{safeNumber(viewingInvoice.received_amt ?? viewingInvoice.receivedAmt).toFixed(2)}
                </div>
                <div style={{ ...styles.viewSummaryItem, fontWeight: "700", color: "#38bdf8" }}>
                  <strong>TOTAL BALANCE:</strong> ₹
                  {safeNumber(viewingInvoice.total_balance ?? viewingInvoice.totalBalance).toFixed(2)}
                </div>
              </div>

              {viewingInvoice.notes && (
                <div style={styles.viewSection}>
                  <h4 style={styles.viewSectionTitle}>Terms & Conditions</h4>
                  <div style={styles.viewCard}>
                    <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{viewingInvoice.notes}</p>
                  </div>
                </div>
              )}

              <div style={styles.viewActions}>
                <button
                  style={styles.printButton}
                  onClick={() => handlePrintInvoice(viewingInvoice)}
                >
                  🖨️ Print Supplier Invoice
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Supplier Invoice Modal */}
      {showModal && (
        <div style={styles.modalOverlay}>
          <div style={styles.modal} ref={modalRef}>
            <div style={styles.modalHeader}>
              <h3 style={styles.modalTitle}>
                {modalStep === 1
                  ? "Supplier & Store Details"
                  : modalStep === 2
                  ? "Add Purchased Goods (Increases Product Stock)"
                  : "Balances & Summary"}
              </h3>
              <div style={styles.stepIndicator}>Step {modalStep} of 3</div>
              <button
                style={styles.closeButton}
                onClick={() => {
                  if (items.length > 0 || supplierInfo.name || supplierInfo.phone) {
                    if (window.confirm("Are you sure you want to close? Your progress will be lost.")) {
                      resetForm();
                      setShowModal(false);
                    }
                  } else {
                    resetForm();
                    setShowModal(false);
                  }
                }}
              >
                ×
              </button>
            </div>

            <div style={styles.modalContent}>
              {error && (
                <div style={{ ...styles.alert, ...styles.alertError, marginBottom: "20px" }}>
                  ⚠️ {error}
                </div>
              )}
              {success && (
                <div style={{ ...styles.alert, ...styles.alertSuccess, marginBottom: "20px" }}>
                  ✅ {success}
                </div>
              )}

              {/* Step 1: Supplier & Store Details */}
              {modalStep === 1 && (
                <div style={styles.stepContent}>
                  <div style={styles.paymentSection}>
                    <h4 style={styles.sectionTitle}>Supplier (Bill Issuer)</h4>
                    {!selectedSupplier && (
                      <div style={{ ...styles.formField, marginBottom: "14px" }}>
                        <label style={styles.label}>Select Existing Supplier (or enter manually below)</label>
                        <select
                          style={styles.select}
                          value={selectedSupplierId}
                          onChange={(e) => handleSelectExistingSupplier(e.target.value)}
                        >
                          <option value="">-- Enter Supplier Manually --</option>
                          {suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.company ? `${s.company} (${s.name})` : s.name}
                              {s.phone ? ` - ${s.phone}` : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div style={styles.formGrid}>
                      <div style={styles.formField}>
                        <label style={styles.label}>Supplier Name / Company *</label>
                        <input
                          style={{
                            ...styles.input,
                            borderColor: formErrors.name ? "#ef4444" : "#334155",
                          }}
                          value={supplierInfo.name}
                          onChange={(e) => setSupplierInfo({ ...supplierInfo, name: e.target.value })}
                          placeholder="e.g. THE AQUA BAZAAR"
                        />
                        {formErrors.name && <span style={styles.errorText}>{formErrors.name}</span>}
                      </div>

                      <div style={styles.formField}>
                        <label style={styles.label}>Supplier Company</label>
                        <input
                          style={styles.input}
                          value={supplierInfo.company}
                          onChange={(e) => setSupplierInfo({ ...supplierInfo, company: e.target.value })}
                          placeholder="Company name"
                        />
                      </div>

                      <div style={styles.formField}>
                        <label style={styles.label}>Supplier Address</label>
                        <input
                          style={styles.input}
                          value={supplierInfo.address}
                          onChange={(e) => setSupplierInfo({ ...supplierInfo, address: e.target.value })}
                          placeholder="Supplier address"
                        />
                      </div>

                      <div style={styles.formField}>
                        <label style={styles.label}>Supplier Phone</label>
                        <input
                          type="tel"
                          inputMode="numeric"
                          style={{
                            ...styles.input,
                            borderColor: formErrors.phone ? "#ef4444" : "#334155",
                          }}
                          value={supplierInfo.phone}
                          onChange={(e) => {
                            const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 15);
                            setSupplierInfo({ ...supplierInfo, phone: digitsOnly });
                          }}
                          placeholder="Phone number"
                          maxLength="15"
                        />
                        {formErrors.phone && <span style={styles.errorText}>{formErrors.phone}</span>}
                      </div>
                    </div>
                  </div>

                  <div style={styles.paymentSection}>
                    <h4 style={styles.sectionTitle}>Bill & Your Store Details (Top-Right Header)</h4>
                    <div style={styles.formGrid}>
                      <div style={styles.formField}>
                        <label style={styles.label}>INV.No (Auto-generated if blank)</label>
                        <input
                          style={styles.input}
                          value={invoiceNumber}
                          onChange={(e) => setInvoiceNumber(e.target.value)}
                          placeholder="e.g. A014774"
                        />
                      </div>

                      <div style={styles.formField}>
                        <label style={styles.label}>Date</label>
                        <input
                          type="date"
                          style={styles.dateInput}
                          value={invoiceDate}
                          onChange={(e) => setInvoiceDate(e.target.value)}
                        />
                      </div>

                      <div style={styles.formField}>
                        <label style={styles.label}>Bill Type</label>
                        <select
                          style={styles.select}
                          value={billType}
                          onChange={(e) => setBillType(e.target.value)}
                        >
                          <option value="CREDIT">CREDIT</option>
                          <option value="CASH">CASH</option>
                          <option value="UPI">UPI</option>
                          <option value="CARD">CARD</option>
                          <option value="BANK TRANSFER">BANK TRANSFER</option>
                        </select>
                      </div>

                      <div style={styles.formField}>
                        <label style={styles.label}>Your Store Name</label>
                        <input
                          style={styles.input}
                          value={storeInfo.name}
                          onChange={(e) => setStoreInfo({ ...storeInfo, name: e.target.value })}
                          placeholder="e.g. SRI LUCKY NEW"
                        />
                      </div>

                      <div style={styles.formField}>
                        <label style={styles.label}>Store Address / Place</label>
                        <input
                          style={styles.input}
                          value={storeInfo.address}
                          onChange={(e) => setStoreInfo({ ...storeInfo, address: e.target.value })}
                          placeholder="e.g. KOLATHUR"
                        />
                      </div>

                      <div style={styles.formField}>
                        <label style={styles.label}>Store Phone</label>
                        <input
                          style={styles.input}
                          value={storeInfo.phone}
                          onChange={(e) => setStoreInfo({ ...storeInfo, phone: e.target.value })}
                          placeholder="e.g. 9941525069"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 2: Add Goods */}
              {modalStep === 2 && (
                <div style={styles.stepContent}>
                  <div ref={searchRef} style={styles.searchWrapper}>
                    <div style={styles.searchContainer}>
                      <input
                        style={{ ...styles.searchInput, flex: 1 }}
                        placeholder="Search existing product to restock (+Qty)... (min 2 chars)"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                      <button
                        type="button"
                        style={{
                          ...styles.nextButton,
                          backgroundColor: "#475569",
                          padding: "10px 14px",
                          whiteSpace: "nowrap",
                        }}
                        onClick={addCustomItem}
                      >
                        + Custom Item
                      </button>
                      {searchLoading && <span style={styles.loadingText}>Searching...</span>}
                    </div>

                    {searchError && <div style={styles.searchError}>{searchError}</div>}

                    {products.length > 0 && (
                      <div style={styles.dropdown}>
                        {products.map((p) => (
                          <div key={p.id} style={styles.dropdownItem} onClick={() => addProduct(p)}>
                            <div style={styles.productInfo}>
                              <strong>{p.description || p.name}</strong>
                              <span style={styles.productType}>
                                {p.type ? `Type: ${p.type} | ` : ""}Per: {p.per || "Nos"}
                              </span>
                            </div>
                            <div style={styles.productPrice}>
                              ₹{p.rate ?? p.sellPrice ?? 0}
                              {p.quantity !== undefined && (
                                <span
                                  style={{
                                    ...styles.stockInfo,
                                    color: p.quantity < 5 ? "#f59e0b" : "#94a3b8",
                                  }}
                                >
                                  Current Stock: {p.quantity}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {items.length > 0 && (
                    <div style={styles.tableContainer}>
                      <table style={styles.table}>
                        <thead>
                          <tr>
                            <th style={styles.th}>Sno.</th>
                            <th style={styles.th}>Description of Goods.</th>
                            <th style={styles.th}>Type</th>
                            <th style={styles.th}>Qty</th>
                            <th style={styles.th}>Rate.</th>
                            <th style={styles.th}>Per</th>
                            <th style={styles.th}>Total</th>
                            <th style={styles.th}>Disc%</th>
                            <th style={styles.th}>DiscAmt</th>
                            <th style={styles.th}>Amount</th>
                            <th style={{ ...styles.th, textAlign: "center" }}>ACTION</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((item, index) => (
                            <tr key={index}>
                              <td style={styles.td}>{index + 1}</td>
                              <td style={styles.td}>
                                <input
                                  style={{ ...styles.input, padding: "6px 8px", width: "170px" }}
                                  value={item.description || ""}
                                  onChange={(e) => updateItemField(index, "description", e.target.value)}
                                  placeholder="Description of Goods"
                                />
                              </td>
                              <td style={styles.td}>
                                <input
                                  style={{ ...styles.input, padding: "6px 8px", width: "120px" }}
                                  list="supplier-inv-type-options"
                                  value={item.type || ""}
                                  onChange={(e) => updateItemField(index, "type", e.target.value)}
                                  placeholder="Type"
                                />
                              </td>
                              <td style={styles.td}>
                                <input
                                  type="number"
                                  style={styles.qtyInput}
                                  value={item.qty}
                                  min="1"
                                  onChange={(e) => updateItemField(index, "qty", e.target.value)}
                                />
                              </td>
                              <td style={styles.td}>
                                <input
                                  type="number"
                                  style={{ ...styles.qtyInput, width: "75px" }}
                                  value={item.rate}
                                  min="0"
                                  step="0.01"
                                  onChange={(e) => updateItemField(index, "rate", e.target.value)}
                                />
                              </td>
                              <td style={styles.td}>
                                <input
                                  style={{ ...styles.qtyInput, width: "60px" }}
                                  value={item.per || "Nos"}
                                  list="supplier-inv-per-options"
                                  onChange={(e) => updateItemField(index, "per", e.target.value)}
                                />
                              </td>
                              <td style={styles.td}>₹{safeNumber(item.total).toFixed(2)}</td>
                              <td style={styles.td}>
                                <input
                                  type="number"
                                  style={{ ...styles.qtyInput, width: "65px" }}
                                  value={item.discPercent}
                                  min="0"
                                  max="100"
                                  step="0.01"
                                  onChange={(e) => updateItemField(index, "discPercent", e.target.value)}
                                />
                              </td>
                              <td style={styles.td}>
                                <input
                                  type="number"
                                  style={{ ...styles.qtyInput, width: "75px" }}
                                  value={item.discAmt}
                                  min="0"
                                  step="0.01"
                                  onChange={(e) => updateItemField(index, "discAmt", e.target.value)}
                                />
                              </td>
                              <td style={styles.td}>₹{safeNumber(item.amount).toFixed(2)}</td>
                              <td style={{ ...styles.td, textAlign: "center" }}>
                                <ActionButton
                                  variant="delete"
                                  onClick={() => removeItem(index)}
                                  title="Remove Item"
                                >
                                  <Trash2 size={15} />
                                </ActionButton>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <datalist id="supplier-inv-per-options">
                        <option value="Nos" />
                        <option value="Pcs" />
                        <option value="Kg" />
                        <option value="Gm" />
                        <option value="Ltr" />
                        <option value="Box" />
                        <option value="Pack" />
                        <option value="Set" />
                      </datalist>
                      <datalist id="supplier-inv-type-options">
                        {PRODUCT_TYPES.map((t) => (
                          <option key={t} value={t} />
                        ))}
                      </datalist>
                    </div>
                  )}

                  {items.length === 0 && !searchLoading && !searchError && (
                    <div style={styles.emptyState}>
                      <p>No items added yet. Search existing products or click "+ Custom Item" — saving will automatically increase stock or add new items to the Products page.</p>
                    </div>
                  )}
                </div>
              )}

              {/* Step 3: Summary & Balances */}
              {modalStep === 3 && (
                <div style={styles.stepContent}>
                  <div style={styles.paymentSection}>
                    <h4 style={styles.sectionTitle}>Balances & Payment</h4>
                    <div style={styles.formGrid}>
                      <div style={styles.formField}>
                        <label style={styles.label}>CR/DR NOTE</label>
                        <input
                          type="number"
                          step="0.01"
                          style={styles.input}
                          value={crDrNote}
                          onChange={(e) => setCrDrNote(e.target.value)}
                        />
                      </div>

                      <div style={styles.formField}>
                        <label style={styles.label}>Payment Status</label>
                        <select
                          style={styles.select}
                          value={paymentStatus}
                          onChange={(e) => setPaymentStatus(e.target.value)}
                        >
                          <option value="unpaid">Unpaid</option>
                          <option value="partial">Partial</option>
                          <option value="paid">Paid</option>
                        </select>
                      </div>

                      <div style={styles.formField}>
                        <label style={styles.label}>OLD BALANCE (₹)</label>
                        <input
                          type="number"
                          step="0.01"
                          style={styles.input}
                          value={oldBalance}
                          onChange={(e) => {
                            setTotalBalanceOverride(null);
                            setOldBalance(e.target.value);
                          }}
                        />
                      </div>

                      <div style={styles.formField}>
                        <label style={styles.label}>RECEIVED AMT (₹)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          style={styles.input}
                          value={receivedAmt}
                          onChange={(e) => {
                            setTotalBalanceOverride(null);
                            setReceivedAmt(e.target.value);
                          }}
                        />
                      </div>

                      <div style={styles.formField}>
                        <label style={styles.label}>TOTAL BALANCE (₹)</label>
                        <input
                          type="number"
                          step="0.01"
                          style={styles.input}
                          value={
                            totalBalanceOverride !== null
                              ? totalBalanceOverride
                              : computedTotalBalance.toFixed(2)
                          }
                          onChange={(e) => setTotalBalanceOverride(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>

                  {items.length > 0 && (
                    <div style={styles.summarySection}>
                      <h4 style={styles.summaryTitle}>Estimate Summary</h4>
                      <div style={styles.summaryRow}>
                        <span>Total (Before Discount):</span>
                        <span>₹{subtotal.toFixed(2)}</span>
                      </div>
                      <div style={styles.summaryRow}>
                        <span>P.Disc:</span>
                        <span style={styles.discountAmount}>₹{pDisc.toFixed(2)}</span>
                      </div>
                      <div style={styles.totalRow}>
                        <span>NET AMOUNT / ESTIMATE AMT:</span>
                        <span style={styles.totalAmount}>₹{netAmount.toFixed(2)}</span>
                      </div>
                      <div style={styles.amountWords}>
                        Rs. {numberToWords(netAmount)} only
                      </div>
                      <hr style={styles.divider} />
                      <div style={styles.summaryRow}>
                        <span>OLD BALANCE:</span>
                        <span>₹{(parseFloat(oldBalance) || 0).toFixed(2)}</span>
                      </div>
                      <div style={styles.summaryRow}>
                        <span>ESTIMATE AMT:</span>
                        <span>₹{estimateAmt.toFixed(2)}</span>
                      </div>
                      <div style={styles.summaryRow}>
                        <span>RECEIVED AMT:</span>
                        <span>₹{(parseFloat(receivedAmt) || 0).toFixed(2)}</span>
                      </div>
                      <div style={{ ...styles.summaryRow, fontWeight: "700", color: "#38bdf8" }}>
                        <span>TOTAL BALANCE:</span>
                        <span>₹{totalBalance.toFixed(2)}</span>
                      </div>
                    </div>
                  )}

                  <div style={styles.notesSection}>
                    <label style={styles.label}>Terms / Note:</label>
                    <textarea
                      style={styles.notesInput}
                      rows="2"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="** Goods once sold cannot be taken back or exchanged **"
                    />
                  </div>
                </div>
              )}
            </div>

            <div style={styles.modalFooter}>
              {modalStep > 1 && (
                <button style={styles.backButton} onClick={handleBackStep}>
                  Back
                </button>
              )}
              {modalStep < 3 ? (
                <button
                  style={styles.nextButton}
                  onClick={handleNextStep}
                  disabled={modalStep === 2 && items.length === 0}
                >
                  Next
                </button>
              ) : (
                <button
                  style={styles.saveButton}
                  onClick={saveInvoice}
                  disabled={loading || items.length === 0}
                >
                  {loading
                    ? editingInvoiceId
                      ? "Updating..."
                      : "Saving..."
                    : editingInvoiceId
                    ? "Update Supplier Invoice"
                    : "Save Supplier Invoice"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const styles = {
  container: {
    padding: "10px 0",
    color: "#fff",
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "20px",
  },
  title: {
    fontSize: "24px",
    fontWeight: "600",
    color: "#fff",
    margin: 0,
  },
  createButton: {
    background: "#3b82f6",
    color: "#fff",
    padding: "10px 20px",
    border: "none",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "600",
    cursor: "pointer",
  },
  filterBar: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: "12px",
    marginBottom: "20px",
    padding: "16px",
    backgroundColor: "#1e293b",
    borderRadius: "8px",
    border: "1px solid #334155",
  },
  searchBox: { position: "relative" },
  searchInput: {
    width: "100%",
    padding: "10px 12px",
    paddingRight: "35px",
    backgroundColor: "#0f172a",
    border: "1px solid #334155",
    color: "#fff",
    borderRadius: "6px",
    fontSize: "14px",
    outline: "none",
    boxSizing: "border-box",
  },
  clearSearch: {
    position: "absolute",
    right: "8px",
    top: "50%",
    transform: "translateY(-50%)",
    background: "none",
    border: "none",
    color: "#94a3b8",
    fontSize: "20px",
    cursor: "pointer",
    padding: "0 4px",
  },
  filterInput: {
    padding: "10px",
    backgroundColor: "#0f172a",
    border: "1px solid #334155",
    color: "#fff",
    borderRadius: "6px",
    fontSize: "14px",
    outline: "none",
  },
  filterSelect: {
    padding: "10px",
    backgroundColor: "#0f172a",
    border: "1px solid #334155",
    color: "#fff",
    borderRadius: "6px",
    fontSize: "14px",
    outline: "none",
    cursor: "pointer",
  },
  resetButton: {
    padding: "10px 16px",
    backgroundColor: "#475569",
    border: "none",
    color: "#fff",
    borderRadius: "6px",
    fontSize: "14px",
    fontWeight: "500",
    cursor: "pointer",
  },
  resultsCount: { marginBottom: "12px", color: "#94a3b8", fontSize: "14px" },
  modalOverlay: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 9999,
    padding: "20px",
    boxSizing: "border-box",
  },
  modal: {
    background: "#1e293b",
    borderRadius: "12px",
    width: "100%",
    maxWidth: "1050px",
    maxHeight: "90vh",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.5)",
  },
  modalHeader: {
    padding: "18px 24px",
    borderBottom: "1px solid #334155",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalTitle: { fontSize: "18px", fontWeight: "600", color: "#fff", margin: 0 },
  stepIndicator: { color: "#94a3b8", fontSize: "14px" },
  closeButton: {
    background: "none",
    border: "none",
    color: "#94a3b8",
    fontSize: "24px",
    cursor: "pointer",
    padding: "0 8px",
  },
  modalContent: { padding: "24px", overflowY: "auto", flex: 1 },
  modalFooter: {
    padding: "16px 24px",
    borderTop: "1px solid #334155",
    display: "flex",
    justifyContent: "flex-end",
    gap: "12px",
  },
  stepContent: { display: "flex", flexDirection: "column", gap: "20px" },
  formGrid: { display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "14px" },
  formField: { display: "flex", flexDirection: "column", gap: "4px" },
  label: { color: "#e2e8f0", fontSize: "13px", fontWeight: "500" },
  input: {
    padding: "10px 12px",
    borderRadius: "6px",
    border: "1px solid #334155",
    backgroundColor: "#0f172a",
    color: "#fff",
    fontSize: "14px",
    outline: "none",
  },
  select: {
    padding: "10px 12px",
    borderRadius: "6px",
    border: "1px solid #334155",
    backgroundColor: "#0f172a",
    color: "#fff",
    fontSize: "14px",
    outline: "none",
  },
  dateInput: {
    padding: "10px 12px",
    borderRadius: "6px",
    border: "1px solid #334155",
    backgroundColor: "#0f172a",
    color: "#fff",
    fontSize: "14px",
  },
  alert: { padding: "12px", borderRadius: "5px", fontWeight: "bold" },
  alertError: { background: "#f8d7da", color: "#721c24", border: "1px solid #f5c6cb" },
  alertSuccess: { background: "#d4edda", color: "#155724", border: "1px solid #c3e6cb" },
  errorText: { color: "#ef4444", fontSize: "12px", marginTop: "4px" },
  searchWrapper: { position: "relative" },
  searchContainer: { display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" },
  loadingText: { color: "#94a3b8", fontSize: "14px" },
  searchError: {
    color: "#ef4444",
    fontSize: "14px",
    padding: "8px 12px",
    backgroundColor: "rgba(239, 68, 68, 0.1)",
    borderRadius: "6px",
    marginBottom: "8px",
  },
  dropdown: {
    position: "absolute",
    background: "#1e293b",
    color: "#fff",
    width: "100%",
    marginTop: "4px",
    borderRadius: "6px",
    border: "1px solid #334155",
    maxHeight: "280px",
    overflowY: "auto",
    zIndex: 1001,
    boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.5)",
  },
  dropdownItem: {
    padding: "12px 16px",
    cursor: "pointer",
    borderBottom: "1px solid #334155",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  productInfo: { display: "flex", flexDirection: "column" },
  productType: { fontSize: "12px", color: "#94a3b8" },
  productPrice: { fontWeight: "600", color: "#22c55e", display: "flex", alignItems: "center", gap: "8px" },
  stockInfo: { fontSize: "12px", marginLeft: "8px" },
  tableContainer: {
    overflowX: "auto",
    marginTop: "12px",
    maxHeight: "420px",
    overflowY: "auto",
    border: "1px solid #334155",
    borderRadius: "6px",
  },
  table: { width: "100%", borderCollapse: "collapse", fontSize: "13.5px" },
  th: {
    textAlign: "left",
    padding: "10px 8px",
    borderBottom: "2px solid #334155",
    color: "#94a3b8",
    fontWeight: "600",
    position: "sticky",
    top: 0,
    backgroundColor: "#1e293b",
  },
  td: { padding: "10px 8px", borderBottom: "1px solid #334155" },
  qtyInput: {
    width: "60px",
    padding: "6px",
    borderRadius: "4px",
    border: "1px solid #334155",
    backgroundColor: "#0f172a",
    color: "#fff",
    textAlign: "center",
  },
  paymentSection: { background: "#0f172a", padding: "16px", borderRadius: "8px" },
  sectionTitle: { color: "#e2e8f0", fontSize: "15px", fontWeight: "600", margin: "0 0 12px 0" },
  summarySection: { background: "#0f172a", padding: "16px", borderRadius: "8px" },
  summaryTitle: { color: "#e2e8f0", fontSize: "16px", fontWeight: "600", margin: "0 0 12px 0" },
  summaryRow: { display: "flex", justifyContent: "space-between", marginBottom: "8px", color: "#e2e8f0" },
  discountAmount: { color: "#ef4444" },
  totalRow: {
    display: "flex",
    justifyContent: "space-between",
    marginTop: "12px",
    paddingTop: "12px",
    borderTop: "2px solid #334155",
    fontSize: "16px",
    fontWeight: "600",
    color: "#fff",
  },
  totalAmount: { color: "#22c55e" },
  divider: { border: "none", borderTop: "1px solid #334155", margin: "12px 0" },
  notesSection: { display: "flex", flexDirection: "column", gap: "8px" },
  notesInput: {
    padding: "12px",
    borderRadius: "6px",
    border: "1px solid #334155",
    backgroundColor: "#0f172a",
    color: "#fff",
    fontSize: "14px",
    resize: "vertical",
    outline: "none",
  },
  emptyState: {
    textAlign: "center",
    padding: "40px",
    color: "#94a3b8",
    backgroundColor: "#0f172a",
    borderRadius: "8px",
  },
  loadingState: { textAlign: "center", padding: "40px", color: "#94a3b8" },
  nextButton: {
    background: "#3b82f6",
    color: "#fff",
    padding: "10px 24px",
    border: "none",
    borderRadius: "6px",
    fontSize: "14px",
    fontWeight: "600",
    cursor: "pointer",
  },
  backButton: {
    background: "#64748b",
    color: "#fff",
    padding: "10px 24px",
    border: "none",
    borderRadius: "6px",
    fontSize: "14px",
    fontWeight: "600",
    cursor: "pointer",
  },
  saveButton: {
    background: "#22c55e",
    color: "#fff",
    padding: "10px 24px",
    border: "none",
    borderRadius: "6px",
    fontSize: "14px",
    fontWeight: "600",
    cursor: "pointer",
  },
  printButton: {
    background: "#64748b",
    color: "#fff",
    border: "none",
    padding: "8px 16px",
    borderRadius: "4px",
    fontSize: "14px",
    cursor: "pointer",
  },
  pagination: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    gap: "20px",
    marginTop: "20px",
    padding: "10px",
  },
  pageButton: {
    background: "#334155",
    color: "#fff",
    border: "none",
    padding: "8px 16px",
    borderRadius: "4px",
    fontSize: "14px",
    cursor: "pointer",
  },
  pageInfo: { color: "#94a3b8", fontSize: "14px" },
  statusBadge: {
    padding: "4px 8px",
    borderRadius: "4px",
    fontSize: "12px",
    fontWeight: "500",
    color: "#fff",
    display: "inline-block",
  },
  viewTwoColumn: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px", marginBottom: "20px" },
  viewColumn: { width: "100%" },
  viewSection: { marginBottom: "16px" },
  viewSectionTitle: { color: "#e2e8f0", fontSize: "15px", fontWeight: "600", marginBottom: "8px" },
  viewCard: {
    background: "#0f172a",
    padding: "14px",
    borderRadius: "8px",
    border: "1px solid #334155",
  },
  viewSummary: {
    background: "#0f172a",
    padding: "18px",
    borderRadius: "8px",
    marginBottom: "16px",
    border: "1px solid #334155",
  },
  viewSummaryItem: { display: "flex", justifyContent: "space-between", marginBottom: "8px", color: "#e2e8f0" },
  viewTotal: {
    marginTop: "10px",
    paddingTop: "10px",
    borderTop: "2px solid #334155",
    fontSize: "17px",
    fontWeight: "600",
    color: "#22c55e",
  },
  viewAmountWords: { marginTop: "10px", color: "#94a3b8", fontSize: "13.5px", fontStyle: "italic" },
  viewActions: { display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "16px" },
  statusUpdateSection: {
    background: "#0f172a",
    padding: "14px",
    borderRadius: "8px",
    marginBottom: "16px",
    border: "1px solid #334155",
  },
  statusUpdateRow: { display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "16px" },
  statusUpdateField: { display: "flex", flexDirection: "column", gap: "4px" },
  statusSelect: {
    padding: "8px",
    borderRadius: "4px",
    border: "1px solid #334155",
    backgroundColor: "#1e293b",
    color: "#fff",
    fontSize: "14px",
    outline: "none",
  },
  amountWords: { marginTop: "8px", color: "#94a3b8", fontSize: "14px", fontStyle: "italic" },
};

export default SupplierInvoice;
