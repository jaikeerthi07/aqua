import { BASE_URL as _API_ORIGIN } from '../utils/api';
import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  PhoneCall,
  UserCheck,
  Calendar,
  Clock,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  Phone,
  Mail,
  Briefcase,
  RotateCcw,
  Bell,
  Edit,
  Eye,
  Trash2,
  Check,
  Ban,
  CalendarDays,
  FileSpreadsheet,
  FileText,
  AlertTriangle
} from "lucide-react";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { leftAlignWorksheet } from "../utils/exportUtils";
import { ActionButton, ActionGroup } from "./ActionButtons";

const API = `${_API_ORIGIN}/api`;

const formatDate = (d) => {
  if (!d) return "—";
  try {
    const dt = new Date(d + "T00:00:00");
    return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return d;
  }
};

const BLANK_FORM = {
  customer_name: "",
  contact_number: "",
  email: "",
  work_interest: "",
  meetup_date: "",
  is_coming_today: false,
  notes: "",
};

// ─────────────────────── Main Component ───────────────────────
const EnquiryPage = () => {
  const [enquiries, setEnquiries] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [dismissed, setDismissed] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(BLANK_FORM);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");
  const [loading, setLoading] = useState(false);
  const [acceptingId, setAcceptingId] = useState(null);
  const [updatingCalled, setUpdatingCalled] = useState(null);
  const [showFollowupModal, setShowFollowupModal] = useState(false);
  const [selectedEnquiry, setSelectedEnquiry] = useState(null);
  const [newFollowupDate, setNewFollowupDate] = useState("");
  const [updatingFollowup, setUpdatingFollowup] = useState(null);
  const [showViewModal, setShowViewModal] = useState(false);
  const [viewingEnquiry, setViewingEnquiry] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [toast, setToast] = useState({ show: false, message: "" });
  const [lastUpdated, setLastUpdated] = useState(new Date());

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [eq, nf] = await Promise.all([
        fetch(`${API}/enquiries`).then((r) => r.json()),
        fetch(`${API}/enquiries/notifications`).then((r) => r.json()),
      ]);
      setEnquiries(Array.isArray(eq) ? eq : []);
      setNotifications(Array.isArray(nf) ? nf : []);
      setLastUpdated(new Date());
    } catch (err) {
      console.error("Fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const openAddModal = () => {
    setForm(BLANK_FORM);
    setEditTarget(null);
    setShowModal(true);
  };

  const openViewModal = (enq) => {
    setViewingEnquiry(enq);
    setShowViewModal(true);
  };

  const openEditModal = (enq) => {
    setForm({
      customer_name: enq.customer_name || "",
      contact_number: (enq.contact_number || "").replace(/\D/g, "").slice(0, 10),
      email: enq.email || "",
      work_interest: enq.work_interest || "",
      meetup_date: enq.meetup_date || "",
      is_coming_today: !!enq.is_coming_today,
      notes: enq.notes || "",
    });
    setEditTarget(enq);
    setShowModal(true);
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (!form.customer_name.trim() || !form.contact_number.trim()) {
      alert("Customer Name and Contact Number are required.");
      return;
    }
    if (!/^\d{10}$/.test(form.contact_number.trim())) {
      alert("Contact Number must be exactly 10 digits.");
      return;
    }

    const method = editTarget ? "PUT" : "POST";
    const url = editTarget ? `${API}/enquiries/${editTarget.id}` : `${API}/enquiries`;
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, called: false, status: editTarget ? editTarget.status : "Pending" }),
      });
      if (!res.ok) {
        const d = await res.json();
        alert(d.error || "Error saving enquiry");
        return;
      }
      setShowModal(false);
      setEditTarget(null);
      fetchAll();
    } catch (err) {
      alert("Server error. Please try again.");
    }
  };

  const handleAccept = async (enq) => {
    if (enq.status === "Visited") return;
    setAcceptingId(enq.id);
    try {
      await fetch(`${API}/enquiries/${enq.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...enq, status: "Visited" }),
      });
      setToast({ show: true, message: `${enq.customer_name} marked as visited!` });
      setTimeout(() => setToast({ show: false, message: "" }), 3000);
      fetchAll();
    } catch (err) {
      alert("Error updating status.");
    } finally {
      setAcceptingId(null);
    }
  };

  const handleCancel = async (enq) => {
    if (enq.status === "Cancelled") return;
    if (!window.confirm(`Cancel enquiry for ${enq.customer_name}?`)) return;
    try {
      await fetch(`${API}/enquiries/${enq.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...enq, status: "Cancelled" }),
      });
      fetchAll();
    } catch (err) {
      alert("Error cancelling enquiry.");
    }
  };

  const handleDelete = async (enq) => {
    if (!window.confirm(`Delete enquiry for ${enq.customer_name}?`)) return;
    setDeletingId(enq.id);
    try {
      const res = await fetch(`${API}/enquiries/${enq.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        alert(d.error || "Error deleting enquiry.");
        return;
      }
      setToast({ show: true, message: `${enq.customer_name} enquiry deleted!` });
      setTimeout(() => setToast({ show: false, message: "" }), 3000);
      fetchAll();
    } catch (err) {
      alert("Error deleting enquiry.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleCalled = async (enq) => {
    setUpdatingCalled(enq.id);
    try {
      await fetch(`${API}/enquiries/${enq.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...enq, called: !enq.called }),
      });
      fetchAll();
    } catch (err) {
      alert("Error updating called status.");
    } finally {
      setUpdatingCalled(null);
    }
  };

  const handleUpdateFollowup = async () => {
    if (!newFollowupDate) {
      alert("Please select a follow-up date");
      return;
    }
    setUpdatingFollowup(selectedEnquiry.id);
    try {
      await fetch(`${API}/enquiries/${selectedEnquiry.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...selectedEnquiry, next_followup_date: newFollowupDate }),
      });
      setShowFollowupModal(false);
      setSelectedEnquiry(null);
      setNewFollowupDate("");
      fetchAll();
    } catch (err) {
      alert("Error updating follow-up date.");
    } finally {
      setUpdatingFollowup(null);
    }
  };

  const openFollowupModal = (enq) => {
    setSelectedEnquiry(enq);
    setNewFollowupDate(enq.next_followup_date || "");
    setShowFollowupModal(true);
  };

  const handleDismiss = (id) => setDismissed((p) => [...p, id]);

  const visibleNotifs = notifications.filter((n) => !dismissed.includes(n.id));

  const filtered = useMemo(() => {
    return enquiries.filter((e) => {
      const q = search.toLowerCase();
      const matchSearch =
        e.customer_name.toLowerCase().includes(q) ||
        e.contact_number.includes(q) ||
        (e.email || "").toLowerCase().includes(q) ||
        (e.work_interest || "").toLowerCase().includes(q);
      const matchStatus = filterStatus === "All" || e.status === filterStatus;
      return matchSearch && matchStatus;
    });
  }, [enquiries, search, filterStatus]);

  const stats = useMemo(() => {
    return {
      total: enquiries.length,
      pending: enquiries.filter((e) => e.status === "Pending").length,
      visited: enquiries.filter((e) => e.status === "Visited").length,
      today: enquiries.filter((e) => e.is_today).length,
    };
  }, [enquiries]);

  // Export to Excel
  const exportToExcel = () => {
    if (!enquiries.length) return;
    const data = filtered.map((e) => ({
      Customer: e.customer_name,
      Phone: e.contact_number,
      Email: e.email || "N/A",
      "Work Interest": e.work_interest || "N/A",
      "Meetup Date": e.meetup_date || "N/A",
      "Coming Today": e.is_coming_today ? "Yes" : "No",
      Status: e.status || "Pending",
      Called: e.called ? "Yes" : "No",
      "Next Follow-up": e.next_followup_date || "N/A",
      Notes: e.notes || "",
    }));
    const ws = leftAlignWorksheet(XLSX.utils.json_to_sheet(data));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Enquiries");
    XLSX.writeFile(wb, `crm_enquiries_${new Date().toISOString().split("T")[0]}.xlsx`);
  };

  // Export to PDF
  const exportToPDF = () => {
    if (!enquiries.length) return;
    const doc = new jsPDF("landscape");
    doc.setFontSize(16);
    doc.setTextColor(30, 41, 59);
    doc.text("CRM Customer Enquiries Report", 14, 15);
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 22);

    const headers = [["Customer", "Contact", "Email", "Interest", "Meet Date", "Status", "Called", "Next Follow-up"]];
    const rows = filtered.map((e) => [
      e.customer_name,
      e.contact_number,
      e.email || "-",
      e.work_interest || "-",
      formatDate(e.meetup_date),
      e.status || "Pending",
      e.called ? "Yes" : "No",
      formatDate(e.next_followup_date),
    ]);

    autoTable(doc, {
      startY: 28,
      head: headers,
      body: rows,
      theme: "grid",
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: "bold", halign: "left" },
      styles: { fontSize: 8, cellPadding: 3, halign: "left" },
    });

    doc.save(`crm_enquiries_${new Date().toISOString().split("T")[0]}.pdf`);
  };

  const renderStatusBadge = (status) => {
    const s = (status || "Pending").toLowerCase();
    let bg = "rgba(245, 158, 11, 0.15)";
    let color = "#fbbf24";
    let border = "rgba(245, 158, 11, 0.3)";
    let label = "Pending";

    if (s === "visited") {
      bg = "rgba(16, 185, 129, 0.15)";
      color = "#34d399";
      border = "rgba(16, 185, 129, 0.3)";
      label = "Visited";
    } else if (s === "cancelled") {
      bg = "rgba(239, 68, 68, 0.15)";
      color = "#f87171";
      border = "rgba(239, 68, 68, 0.3)";
      label = "Cancelled";
    }

    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "4px",
          padding: "3px 10px",
          borderRadius: "9999px",
          fontSize: "11px",
          fontWeight: "700",
          textTransform: "uppercase",
          letterSpacing: "0.5px",
          backgroundColor: bg,
          color: color,
          border: `1px solid ${border}`,
        }}
      >
        <span style={{ width: "6px", height: "6px", borderRadius: "50%", backgroundColor: color }} />
        {label}
      </span>
    );
  };

  const styles = {
    container: {
      padding: "24px",
      color: "#f8fafc",
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      maxWidth: "1500px",
      margin: "0 auto",
    },
    header: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: "24px",
      flexWrap: "wrap",
      gap: "16px",
    },
    titleSection: {
      display: "flex",
      alignItems: "center",
      gap: "14px",
    },
    titleIconWrap: {
      width: "52px",
      height: "52px",
      borderRadius: "14px",
      background: "linear-gradient(135deg, rgba(59, 130, 246, 0.25), rgba(37, 99, 235, 0.15))",
      border: "1px solid rgba(59, 130, 246, 0.4)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "#60a5fa",
      boxShadow: "0 8px 16px rgba(0, 0, 0, 0.25)",
    },
    title: {
      fontSize: "26px",
      fontWeight: "800",
      color: "#f8fafc",
      letterSpacing: "-0.02em",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      margin: 0,
    },
    subtitle: {
      color: "#94a3b8",
      fontSize: "13px",
      marginTop: "4px",
      display: "flex",
      alignItems: "center",
      gap: "8px",
    },
    badgeLive: {
      background: "rgba(59, 130, 246, 0.2)",
      color: "#60a5fa",
      border: "1px solid rgba(59, 130, 246, 0.4)",
      padding: "2px 9px",
      borderRadius: "20px",
      fontSize: "11px",
      fontWeight: "600",
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
    },
    actionGroup: {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      flexWrap: "wrap",
    },
    btn: {
      padding: "9px 14px",
      borderRadius: "8px",
      fontWeight: "600",
      fontSize: "13px",
      border: "none",
      cursor: "pointer",
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      transition: "all 0.2s ease",
      outline: "none",
    },
    btnPrimary: {
      background: "linear-gradient(135deg, #3b82f6, #1d4ed8)",
      color: "#ffffff",
      boxShadow: "0 4px 12px rgba(59, 130, 246, 0.3)",
    },
    btnSecondary: {
      background: "#1e293b",
      color: "#e2e8f0",
      border: "1px solid #334155",
    },
    btnExcel: {
      background: "#1e293b",
      color: "#34d399",
      border: "1px solid rgba(52, 211, 153, 0.3)",
    },
    btnPdf: {
      background: "#1e293b",
      color: "#f87171",
      border: "1px solid rgba(248, 113, 113, 0.3)",
    },
    statsGrid: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
      gap: "16px",
      marginBottom: "24px",
    },
    statCard: {
      background: "linear-gradient(145deg, #1e293b, #0f172a)",
      border: "1px solid #334155",
      borderRadius: "14px",
      padding: "18px 20px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      boxShadow: "0 10px 25px rgba(0, 0, 0, 0.25)",
    },
    statIconWrap: (color, bg) => ({
      width: "46px",
      height: "46px",
      borderRadius: "12px",
      background: bg,
      border: `1px solid ${color}`,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: color,
    }),
    statLabel: {
      fontSize: "12px",
      fontWeight: "600",
      color: "#94a3b8",
      textTransform: "uppercase",
      letterSpacing: "0.5px",
      marginBottom: "4px",
    },
    statValue: {
      fontSize: "22px",
      fontWeight: "800",
      color: "#f8fafc",
    },
    alertBanner: {
      background: "linear-gradient(135deg, rgba(245, 158, 11, 0.15), rgba(15, 23, 42, 0.95))",
      border: "1px solid rgba(245, 158, 11, 0.4)",
      borderRadius: "14px",
      padding: "16px 20px",
      marginBottom: "20px",
      boxShadow: "0 8px 25px rgba(245, 158, 11, 0.15)",
    },
    filterCard: {
      background: "linear-gradient(145deg, #1e293b, #0f172a)",
      borderRadius: "14px",
      border: "1px solid #334155",
      padding: "18px 20px",
      marginBottom: "20px",
      boxShadow: "0 8px 20px rgba(0, 0, 0, 0.2)",
    },
    filterRowTop: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: "12px",
      marginBottom: "16px",
    },
    timeFilters: {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      flexWrap: "wrap",
    },
    timePill: (active) => ({
      padding: "6px 14px",
      borderRadius: "8px",
      fontSize: "12px",
      fontWeight: "600",
      border: active ? "1px solid #3b82f6" : "1px solid #334155",
      background: active ? "rgba(59, 130, 246, 0.2)" : "#0f172a",
      color: active ? "#60a5fa" : "#94a3b8",
      cursor: "pointer",
      transition: "all 0.2s ease",
    }),
    filterGrid: {
      display: "grid",
      gridTemplateColumns: "1fr auto",
      gap: "12px",
      alignItems: "center",
    },
    inputWrapper: {
      position: "relative",
      width: "100%",
    },
    inputIcon: {
      position: "absolute",
      left: "12px",
      top: "50%",
      transform: "translateY(-50%)",
      color: "#64748b",
    },
    input: {
      width: "100%",
      padding: "9px 12px 9px 36px",
      background: "#0f172a",
      color: "#f8fafc",
      border: "1px solid #334155",
      borderRadius: "8px",
      fontSize: "13px",
      outline: "none",
      boxSizing: "border-box",
    },
    tableContainer: {
      background: "linear-gradient(145deg, #1e293b, #0f172a)",
      borderRadius: "14px",
      border: "1px solid #334155",
      overflowX: "auto",
      boxShadow: "0 12px 30px rgba(0, 0, 0, 0.3)",
      marginBottom: "20px",
    },
    table: {
      width: "100%",
      borderCollapse: "collapse",
      fontSize: "13px",
      textAlign: "left",
    },
    th: {
      padding: "12px 16px",
      background: "#0f172a",
      color: "#94a3b8",
      fontSize: "11px",
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: "0.6px",
      borderBottom: "1px solid #334155",
      whiteSpace: "nowrap",
    },
    tr: {
      borderBottom: "1px solid #1e293b",
      transition: "background-color 0.15s ease",
    },
    td: {
      padding: "13px 16px",
      color: "#f1f5f9",
      verticalAlign: "middle",
    },
    actionBtn: {
      padding: "5px 10px",
      borderRadius: "6px",
      border: "1px solid #334155",
      background: "#0f172a",
      color: "#cbd5e1",
      cursor: "pointer",
      transition: "all 0.15s ease",
      fontSize: "12px",
      fontWeight: "600",
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
    },
    modalOverlay: {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(0, 0, 0, 0.8)",
      backdropFilter: "blur(6px)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 9999,
      padding: "20px",
    },
    modalContent: {
      background: "linear-gradient(145deg, #1e293b, #0f172a)",
      borderRadius: "16px",
      border: "1px solid #334155",
      width: "100%",
      maxWidth: "680px",
      maxHeight: "90vh",
      overflowY: "auto",
      boxShadow: "0 25px 60px rgba(0, 0, 0, 0.6)",
      color: "#f8fafc",
    },
    modalHeader: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "20px 24px",
      borderBottom: "1px solid #334155",
      background: "rgba(15, 23, 42, 0.6)",
    },
    modalBody: {
      padding: "24px",
    },
    modalFooter: {
      display: "flex",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: "12px",
      padding: "16px 24px",
      borderTop: "1px solid #334155",
      background: "rgba(15, 23, 42, 0.6)",
    },
    formGroup: {
      display: "flex",
      flexDirection: "column",
      gap: "6px",
      marginBottom: "14px",
    },
    formLabel: {
      fontSize: "12px",
      fontWeight: "700",
      color: "#94a3b8",
      textTransform: "uppercase",
    },
    formInput: {
      padding: "9px 12px",
      background: "#0f172a",
      color: "#f8fafc",
      border: "1px solid #334155",
      borderRadius: "8px",
      fontSize: "13px",
      outline: "none",
    },
  };

  return (
    <div style={styles.container}>
      {/* Page Header */}
      <div style={styles.header}>
        <div style={styles.titleSection}>
          <div style={styles.titleIconWrap}>
            <PhoneCall size={26} />
          </div>
          <div>
            <h1 style={styles.title}>
              Customer Enquiries
              <span style={styles.badgeLive}>CRM Management</span>
            </h1>
            <div style={styles.subtitle}>
              <span>Track prospective customer leads, schedule meetups and record follow-ups</span>
              <span>•</span>
              <span>Updated: {lastUpdated.toLocaleTimeString()}</span>
            </div>
          </div>
        </div>

        <div style={styles.actionGroup}>
          <button style={{ ...styles.btn, ...styles.btnPrimary }} onClick={openAddModal}>
            <Plus size={15} />
            New Enquiry
          </button>
          <button style={{ ...styles.btn, ...styles.btnSecondary }} onClick={fetchAll} disabled={loading}>
            <RotateCcw size={15} style={{ animation: loading ? "spin 1s linear infinite" : "none" }} />
            Refresh
          </button>
          <button style={{ ...styles.btn, ...styles.btnExcel }} onClick={exportToExcel}>
            <FileSpreadsheet size={15} />
            Excel
          </button>
          <button style={{ ...styles.btn, ...styles.btnPdf }} onClick={exportToPDF}>
            <FileText size={15} />
            PDF
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div style={styles.statsGrid}>
        <div style={styles.statCard}>
          <div>
            <div style={styles.statLabel}>Total Enquiries</div>
            <div style={styles.statValue}>{stats.total.toLocaleString()}</div>
          </div>
          <div style={styles.statIconWrap("#60a5fa", "rgba(59, 130, 246, 0.15)")}>
            <PhoneCall size={22} />
          </div>
        </div>

        <div style={styles.statCard}>
          <div>
            <div style={styles.statLabel}>Pending Actions</div>
            <div style={{ ...styles.statValue, color: "#fbbf24" }}>{stats.pending.toLocaleString()}</div>
          </div>
          <div style={styles.statIconWrap("#fbbf24", "rgba(245, 158, 11, 0.15)")}>
            <Clock size={22} />
          </div>
        </div>

        <div style={styles.statCard}>
          <div>
            <div style={styles.statLabel}>Converted / Visited</div>
            <div style={{ ...styles.statValue, color: "#34d399" }}>{stats.visited.toLocaleString()}</div>
          </div>
          <div style={styles.statIconWrap("#34d399", "rgba(16, 185, 129, 0.15)")}>
            <UserCheck size={22} />
          </div>
        </div>

        <div style={styles.statCard}>
          <div>
            <div style={styles.statLabel}>Scheduled Today</div>
            <div style={{ ...styles.statValue, color: "#c084fc" }}>{stats.today.toLocaleString()}</div>
          </div>
          <div style={styles.statIconWrap("#c084fc", "rgba(168, 85, 247, 0.15)")}>
            <Calendar size={22} />
          </div>
        </div>
      </div>

      {/* Alerts / Notifications Banner */}
      {visibleNotifs.length > 0 && (
        <div style={styles.alertBanner}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#fbbf24", fontWeight: "700", fontSize: "14px" }}>
              <Bell size={16} />
              <span>{visibleNotifs.length} Active Customer Alerts</span>
            </div>
            <span style={{ fontSize: "11px", color: "#94a3b8" }}>Requires immediate attention</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {visibleNotifs.map((n) => (
              <div
                key={n.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  background: "rgba(15, 23, 42, 0.6)",
                  padding: "10px 14px",
                  borderRadius: "8px",
                  border: "1px solid rgba(245, 158, 11, 0.25)",
                }}
              >
                <div>
                  <span style={{ fontWeight: "700", color: "#f8fafc", marginRight: "10px" }}>{n.customer_name}</span>
                  <span style={{ fontSize: "12px", color: "#fbbf24", marginRight: "12px" }}>
                    {n.is_today
                      ? n.is_coming_today
                        ? "📍 Coming TODAY — be ready!"
                        : "⚠️ Scheduled today — not confirmed yet"
                      : n.is_followup_today
                      ? "📅 Follow-up scheduled for TODAY!"
                      : `⏰ Overdue since ${formatDate(n.meetup_date)}`}
                  </span>
                  <span style={{ fontSize: "12px", color: "#94a3b8" }}>📞 {n.contact_number}</span>
                </div>
                <button
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "#94a3b8",
                    cursor: "pointer",
                    padding: "4px",
                  }}
                  onClick={() => handleDismiss(n.id)}
                  title="Dismiss alert"
                >
                  <X size={15} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div style={styles.filterCard}>
        <div style={styles.filterRowTop}>
          <div style={styles.timeFilters}>
            <span style={{ fontSize: "12px", fontWeight: "700", color: "#94a3b8", marginRight: "4px" }}>
              STATUS:
            </span>
            {["All", "Pending", "Visited", "Cancelled"].map((s) => (
              <button
                key={s}
                style={styles.timePill(filterStatus === s)}
                onClick={() => setFilterStatus(s)}
              >
                {s}
              </button>
            ))}
          </div>

          <button
            style={{ ...styles.btn, ...styles.btnSecondary, padding: "6px 12px", fontSize: "12px" }}
            onClick={() => {
              setSearch("");
              setFilterStatus("All");
            }}
          >
            <RotateCcw size={13} />
            Reset Filters
          </button>
        </div>

        <div style={styles.filterGrid}>
          <div style={styles.inputWrapper}>
            <Search size={15} style={styles.inputIcon} />
            <input
              type="text"
              placeholder="Search enquiries by name, phone, email, work interest..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={styles.input}
            />
          </div>
          <span style={{ fontSize: "12px", color: "#94a3b8", whiteSpace: "nowrap" }}>
            Showing <strong>{filtered.length}</strong> of <strong>{enquiries.length}</strong> enquiries
          </span>
        </div>
      </div>

      {/* Main Table */}
      <div style={styles.tableContainer}>
        <div style={{ overflowX: "auto" }}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>CUSTOMER</th>
                <th style={styles.th}>CONTACT</th>
                <th style={styles.th}>EMAIL</th>
                <th style={styles.th}>WORK INTEREST</th>
                <th style={styles.th}>MEETUP DATE</th>
                <th style={{ ...styles.th, textAlign: "center" }}>COMING TODAY</th>
                <th style={styles.th}>STATUS</th>
                <th style={{ ...styles.th, textAlign: "center" }}>CALLED</th>
                <th style={styles.th}>NEXT FOLLOW-UP</th>
                <th style={{ ...styles.th, textAlign: "center" }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", padding: "60px 20px", color: "#94a3b8" }}>
                    <RotateCcw size={28} style={{ animation: "spin 1s linear infinite", margin: "0 auto 12px" }} />
                    <div>Loading enquiries...</div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", padding: "60px 20px", color: "#94a3b8" }}>
                    <PhoneCall size={36} style={{ opacity: 0.4, margin: "0 auto 12px" }} />
                    <div style={{ fontSize: "15px", fontWeight: "600", color: "#e2e8f0", marginBottom: "4px" }}>
                      No enquiries found
                    </div>
                    <div style={{ fontSize: "13px" }}>No enquiries match the current filters or search query.</div>
                  </td>
                </tr>
              ) : (
                filtered.map((e) => {
                  const isTodayAlert = e.is_today || e.is_overdue;
                  return (
                    <tr
                      key={e.id}
                      style={{
                        ...styles.tr,
                        borderLeft: isTodayAlert ? "3px solid #fbbf24" : "3px solid transparent",
                      }}
                      onMouseEnter={(evt) => (evt.currentTarget.style.backgroundColor = "rgba(255, 255, 255, 0.03)")}
                      onMouseLeave={(evt) => (evt.currentTarget.style.backgroundColor = "transparent")}
                    >
                      <td style={styles.td}>
                        <div style={{ fontWeight: "700", color: "#f8fafc", fontSize: "13px" }}>{e.customer_name}</div>
                        <div style={{ display: "flex", gap: "6px", marginTop: "3px" }}>
                          {e.is_today && (
                            <span style={{ fontSize: "10px", fontWeight: "800", color: "#c084fc", background: "rgba(168, 85, 247, 0.2)", padding: "1px 6px", borderRadius: "4px" }}>
                              TODAY
                            </span>
                          )}
                          {e.is_overdue && !e.is_today && (
                            <span style={{ fontSize: "10px", fontWeight: "800", color: "#f87171", background: "rgba(239, 68, 68, 0.2)", padding: "1px 6px", borderRadius: "4px" }}>
                              OVERDUE
                            </span>
                          )}
                        </div>
                      </td>

                      <td style={styles.td}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#60a5fa", fontWeight: "500" }}>
                          <Phone size={12} />
                          <span>{e.contact_number}</span>
                        </div>
                      </td>

                      <td style={styles.td}>
                        {e.email ? (
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#cbd5e1" }}>
                            <Mail size={12} color="#94a3b8" />
                            <span>{e.email}</span>
                          </div>
                        ) : (
                          <span style={{ color: "#64748b" }}>—</span>
                        )}
                      </td>

                      <td style={styles.td}>
                        {e.work_interest ? (
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#34d399" }}>
                            <Briefcase size={12} />
                            <span>{e.work_interest}</span>
                          </div>
                        ) : (
                          <span style={{ color: "#64748b" }}>—</span>
                        )}
                      </td>

                      <td style={styles.td}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#fbbf24" }}>
                          <Calendar size={12} />
                          <span>{formatDate(e.meetup_date)}</span>
                        </div>
                      </td>

                      <td style={{ ...styles.td, textAlign: "center" }}>
                        {e.is_coming_today ? (
                          <span style={{ color: "#34d399", display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "11px", fontWeight: "700" }}>
                            <CheckCircle2 size={15} /> Yes
                          </span>
                        ) : (
                          <span style={{ color: "#64748b", display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "11px" }}>
                            <Clock size={14} /> Pending
                          </span>
                        )}
                      </td>

                      <td style={styles.td}>
                        {renderStatusBadge(e.status)}
                      </td>

                      <td style={{ ...styles.td, textAlign: "center" }}>
                        <button
                          style={{
                            ...styles.actionBtn,
                            borderColor: e.called ? "rgba(16, 185, 129, 0.4)" : "#334155",
                            color: e.called ? "#34d399" : "#94a3b8",
                            background: e.called ? "rgba(16, 185, 129, 0.15)" : "#0f172a",
                          }}
                          onClick={() => handleToggleCalled(e)}
                          disabled={updatingCalled === e.id}
                        >
                          <Check size={12} />
                          {e.called ? "Called" : "Not Called"}
                        </button>
                      </td>

                      <td style={styles.td}>
                        {e.next_followup_date ? (
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#c084fc", fontSize: "12px" }}>
                            <CalendarDays size={13} />
                            <span>{formatDate(e.next_followup_date)}</span>
                          </div>
                        ) : (
                          <span style={{ color: "#64748b" }}>—</span>
                        )}
                      </td>

                      <td style={{ ...styles.td, textAlign: "center" }}>
                        <ActionGroup>
                          <ActionButton
                            variant="view"
                            onClick={() => openViewModal(e)}
                            title="View Enquiry"
                          >
                            <Eye size={15} />
                          </ActionButton>

                          {e.status !== "Visited" && (
                            <ActionButton
                              variant="visit"
                              loading={acceptingId === e.id}
                              onClick={() => handleAccept(e)}
                              title="Mark as Visited"
                            >
                              <UserCheck size={15} />
                            </ActionButton>
                          )}

                          <ActionButton
                            variant="followup"
                            onClick={() => openFollowupModal(e)}
                            title="Set Follow-up Date"
                          >
                            <CalendarDays size={15} />
                          </ActionButton>

                          <ActionButton
                            variant="edit"
                            onClick={() => openEditModal(e)}
                            title="Edit Enquiry"
                          >
                            <Edit size={15} />
                          </ActionButton>

                          {e.status !== "Cancelled" && e.status !== "Visited" && (
                            <ActionButton
                              variant="cancel"
                              onClick={() => handleCancel(e)}
                              title="Cancel Enquiry"
                            >
                              <Ban size={15} />
                            </ActionButton>
                          )}

                          <ActionButton
                            variant="delete"
                            loading={deletingId === e.id}
                            onClick={() => handleDelete(e)}
                            title="Delete Enquiry"
                          >
                            <Trash2 size={15} />
                          </ActionButton>
                        </ActionGroup>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Enquiry Modal */}
      {showViewModal && viewingEnquiry && (
        <div
          style={styles.modalOverlay}
          onClick={() => {
            setShowViewModal(false);
            setViewingEnquiry(null);
          }}
        >
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h3 style={{ margin: 0, fontSize: "17px", fontWeight: "700", color: "#f8fafc", display: "flex", alignItems: "center", gap: "8px" }}>
                <Eye size={18} color="#60a5fa" />
                Enquiry Details
              </h3>
              <button
                style={{ background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer" }}
                onClick={() => {
                  setShowViewModal(false);
                  setViewingEnquiry(null);
                }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={styles.modalBody}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "14px" }}>
                <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", padding: "12px" }}>
                  <div style={{ fontSize: "11px", color: "#94a3b8", marginBottom: "4px" }}>Customer Name</div>
                  <div style={{ fontWeight: "600", color: "#f8fafc" }}>{viewingEnquiry.customer_name || "—"}</div>
                </div>
                <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", padding: "12px" }}>
                  <div style={{ fontSize: "11px", color: "#94a3b8", marginBottom: "4px" }}>Contact Number</div>
                  <div style={{ fontWeight: "600", color: "#38bdf8" }}>{viewingEnquiry.contact_number || "—"}</div>
                </div>
                <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", padding: "12px" }}>
                  <div style={{ fontSize: "11px", color: "#94a3b8", marginBottom: "4px" }}>Email Address</div>
                  <div style={{ fontWeight: "500", color: "#e2e8f0" }}>{viewingEnquiry.email || "—"}</div>
                </div>
                <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", padding: "12px" }}>
                  <div style={{ fontSize: "11px", color: "#94a3b8", marginBottom: "4px" }}>Work Interest / Requirement</div>
                  <div style={{ fontWeight: "500", color: "#e2e8f0" }}>{viewingEnquiry.work_interest || "—"}</div>
                </div>
                <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", padding: "12px" }}>
                  <div style={{ fontSize: "11px", color: "#94a3b8", marginBottom: "4px" }}>Scheduled Meetup Date</div>
                  <div style={{ fontWeight: "500", color: "#e2e8f0" }}>{formatDate(viewingEnquiry.meetup_date)}</div>
                </div>
                <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", padding: "12px" }}>
                  <div style={{ fontSize: "11px", color: "#94a3b8", marginBottom: "4px" }}>Next Follow-up Date</div>
                  <div style={{ fontWeight: "500", color: "#c084fc" }}>{formatDate(viewingEnquiry.next_followup_date)}</div>
                </div>
                <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", padding: "12px" }}>
                  <div style={{ fontSize: "11px", color: "#94a3b8", marginBottom: "4px" }}>Status</div>
                  <div>{renderStatusBadge(viewingEnquiry.status)}</div>
                </div>
                <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", padding: "12px" }}>
                  <div style={{ fontSize: "11px", color: "#94a3b8", marginBottom: "4px" }}>Call Status</div>
                  <div style={{ fontWeight: "600", color: viewingEnquiry.called ? "#34d399" : "#94a3b8" }}>
                    {viewingEnquiry.called ? "Called" : "Not Called"}
                  </div>
                </div>
              </div>

              <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", padding: "12px" }}>
                <div style={{ fontSize: "11px", color: "#94a3b8", marginBottom: "4px" }}>Notes & Instructions</div>
                <div style={{ fontSize: "13px", color: "#e2e8f0", whiteSpace: "pre-wrap" }}>
                  {viewingEnquiry.notes || "—"}
                </div>
              </div>
            </div>

            <div style={styles.modalFooter}>
              <button
                type="button"
                style={{ ...styles.btn, ...styles.btnSecondary }}
                onClick={() => {
                  setShowViewModal(false);
                  setViewingEnquiry(null);
                }}
              >
                Close
              </button>
              <button
                type="button"
                style={{ ...styles.btn, ...styles.btnPrimary }}
                onClick={() => {
                  const target = viewingEnquiry;
                  setShowViewModal(false);
                  setViewingEnquiry(null);
                  openEditModal(target);
                }}
              >
                <Edit size={15} /> Edit Enquiry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Enquiry Modal */}
      {showModal && (
        <div style={styles.modalOverlay} onClick={() => setShowModal(false)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h3 style={{ margin: 0, fontSize: "17px", fontWeight: "700", color: "#f8fafc" }}>
                {editTarget ? "Edit Enquiry" : "New Customer Enquiry"}
              </h3>
              <button
                style={{ background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer" }}
                onClick={() => setShowModal(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div style={styles.modalBody}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                  <div style={styles.formGroup}>
                    <label style={styles.formLabel}>Customer Name *</label>
                    <input
                      style={styles.formInput}
                      value={form.customer_name}
                      onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                      placeholder="e.g. Rajesh Kumar"
                      required
                    />
                  </div>

                  <div style={styles.formGroup}>
                    <label style={styles.formLabel}>Contact Number *</label>
                    <input
                      style={styles.formInput}
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      pattern="\d{10}"
                      value={form.contact_number}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          contact_number: e.target.value.replace(/\D/g, "").slice(0, 10),
                        })
                      }
                      placeholder="10-digit mobile number"
                      required
                    />
                  </div>

                  <div style={styles.formGroup}>
                    <label style={styles.formLabel}>Email Address</label>
                    <input
                      style={styles.formInput}
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="rajesh@example.com"
                    />
                  </div>

                  <div style={styles.formGroup}>
                    <label style={styles.formLabel}>Work Interest / Requirement</label>
                    <input
                      style={styles.formInput}
                      value={form.work_interest}
                      onChange={(e) => setForm({ ...form, work_interest: e.target.value })}
                      placeholder="e.g. Car Audio / Battery"
                    />
                  </div>

                  <div style={styles.formGroup}>
                    <label style={styles.formLabel}>Scheduled Meetup Date</label>
                    <input
                      style={styles.formInput}
                      type="date"
                      value={form.meetup_date}
                      onChange={(e) => setForm({ ...form, meetup_date: e.target.value })}
                    />
                  </div>

                  <div style={{ ...styles.formGroup, justifyContent: "center" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", marginTop: "16px", fontSize: "13px", color: "#f8fafc" }}>
                      <input
                        type="checkbox"
                        checked={form.is_coming_today}
                        onChange={(e) => setForm({ ...form, is_coming_today: e.target.checked })}
                        style={{ width: "16px", height: "16px", accentColor: "#3b82f6" }}
                      />
                      <span>Customer confirmed coming today</span>
                    </label>
                  </div>
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Notes & Instructions</label>
                  <textarea
                    style={{ ...styles.formInput, minHeight: "80px", resize: "vertical" }}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="Enter additional background or customer requests..."
                  />
                </div>
              </div>

              <div style={styles.modalFooter}>
                <button type="button" style={{ ...styles.btn, ...styles.btnSecondary }} onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" style={{ ...styles.btn, ...styles.btnPrimary }}>
                  {editTarget ? "Update Enquiry" : "Save Enquiry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Follow-up Date Modal */}
      {showFollowupModal && selectedEnquiry && (
        <div style={styles.modalOverlay} onClick={() => setShowFollowupModal(false)}>
          <div style={{ ...styles.modalContent, maxWidth: "440px" }} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "700", color: "#f8fafc" }}>
                Next Follow-up Date
              </h3>
              <button
                style={{ background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer" }}
                onClick={() => setShowFollowupModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div style={styles.modalBody}>
              <div style={{ fontSize: "13px", color: "#94a3b8", marginBottom: "14px" }}>
                Customer: <strong style={{ color: "#f8fafc" }}>{selectedEnquiry.customer_name}</strong>
              </div>
              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Select Follow-up Date</label>
                <input
                  type="date"
                  style={styles.formInput}
                  value={newFollowupDate}
                  onChange={(e) => setNewFollowupDate(e.target.value)}
                />
              </div>
            </div>

            <div style={styles.modalFooter}>
              <button style={{ ...styles.btn, ...styles.btnSecondary }} onClick={() => setShowFollowupModal(false)}>
                Cancel
              </button>
              <button
                style={{ ...styles.btn, ...styles.btnPrimary }}
                onClick={handleUpdateFollowup}
                disabled={updatingFollowup}
              >
                {updatingFollowup ? "Updating..." : "Save Date"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast.show && (
        <div
          style={{
            position: "fixed",
            bottom: "24px",
            right: "24px",
            zIndex: 9999,
            backgroundColor: "#10b981",
            color: "#ffffff",
            padding: "12px 20px",
            borderRadius: "10px",
            fontWeight: "600",
            fontSize: "13px",
            boxShadow: "0 10px 25px rgba(16, 185, 129, 0.4)",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <CheckCircle2 size={16} />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};

export default EnquiryPage;
