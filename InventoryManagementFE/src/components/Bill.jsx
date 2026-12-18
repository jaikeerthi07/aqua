// Bill.jsx
import React, { useState, useEffect, useRef } from 'react';
import api, { BASE_URL } from '../utils/api';
import { formatDate, formatTime, formatDateTime, parseDateTime } from '../utils/dateUtils';
import { buildBillSheetHTML, buildBillPdfDoc, numberToWords } from '../utils/billTemplate';

const Bill = () => {
  // State management
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [barcode, setBarcode] = useState('');

  // Bill information
  const [billNumber, setBillNumber] = useState('');
  const [currentDate, setCurrentDate] = useState('');
  const [currentTime, setCurrentTime] = useState('');

  // Customer information
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerGST, setCustomerGST] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerType, setCustomerType] = useState('external'); // 'internal' or 'external'
  const [customerDiscount, setCustomerDiscount] = useState(0); // Default discount for customer type

  // Vehicle information
  const [vehicleName, setVehicleName] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');

  // Company information (from selected company)
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [showCompanySelector, setShowCompanySelector] = useState(false);

  // User information (bill created by)
  const [createdBy, setCreatedBy] = useState('');

  // Discount information
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState('percentage'); // 'percentage' or 'fixed'
  const [manualDiscount, setManualDiscount] = useState(false); // Track if discount is manually set

  // Tax information
  const [tax, setTax] = useState(0);
  const [taxType, setTaxType] = useState('percentage'); // 'percentage' or 'fixed'

  // Payment information
  const [paidAmount, setPaidAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentStatus, setPaymentStatus] = useState('pending');

  // Payment details for different methods
  const [cashReceived, setCashReceived] = useState(0);
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolderName, setCardHolderName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [bankName, setBankName] = useState('');
  const [chequeNumber, setChequeNumber] = useState('');

  // UI states
  const [loading, setLoading] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [billSaved, setBillSaved] = useState(false);
  const [showPaymentDetails, setShowPaymentDetails] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(true);
  const [showDiscountInput, setShowDiscountInput] = useState(false);
  const [lastGeneratedBill, setLastGeneratedBill] = useState(null);
  const [showWhatsApp, setShowWhatsApp] = useState(false);
  const [savedBillId, setSavedBillId] = useState(null);
  const [fetchingCustomer, setFetchingCustomer] = useState(false);
  const [isDraftInitialized, setIsDraftInitialized] = useState(false);

  // Shop details (default: Lucky Aquarium; overridden if a company is selected)
  const defaultShopDetails = {
    name: 'Lucky Aquarium',
    address: 'Kolathur',
    city: '',
    phone: '9941525069',
    gst: '',
  };

  const [shopDetails, setShopDetails] = useState(defaultShopDetails);

  // Refs
  const billPaperRef = useRef(null);
  const downloadLinkRef = useRef(null);



  // Base styles (without dynamic values)
  // Base styles (without dynamic values)
  const baseStyles = {
    container: {
      display: 'grid',
      gridTemplateColumns: '1fr 520px',
      gap: '24px',
      padding: '24px 20px',
      minHeight: '100vh',
      background: 'transparent',
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    },
    productPanel: {
      background: 'linear-gradient(145deg, #1e293b, #0f172a)',
      padding: '24px',
      borderRadius: '16px',
      border: '1px solid rgba(255, 255, 255, 0.08)',
      boxShadow: '0 20px 50px rgba(0, 0, 0, 0.4)',
      overflow: 'auto',
      maxHeight: 'calc(100vh - 95px)',
    },
    productPanelTitle: {
      marginBottom: '20px',
      color: '#f8fafc',
      borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
      paddingBottom: '12px',
      fontSize: '22px',
      fontWeight: '700',
      letterSpacing: '0.5px',
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
    },
    toastContainer: {
      position: 'fixed',
      bottom: '24px',
      right: '24px',
      zIndex: 9999,
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      pointerEvents: 'none',
    },
    alert: {
      padding: '10px 16px',
      borderRadius: '8px',
      fontWeight: '600',
      fontSize: '13px',
      boxShadow: '0 10px 30px rgba(0, 0, 0, 0.45)',
      pointerEvents: 'auto',
      maxWidth: '320px',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      backdropFilter: 'blur(8px)',
      transition: 'all 0.2s ease',
    },
    alertError: {
      background: 'linear-gradient(135deg, #ef4444, #dc2626)',
      color: '#ffffff',
      border: '1px solid rgba(255, 255, 255, 0.2)',
    },
    alertSuccess: {
      background: 'linear-gradient(135deg, #10b981, #059669)',
      color: '#ffffff',
      border: '1px solid rgba(255, 255, 255, 0.2)',
    },
    searchSection: {
      background: 'rgba(15, 23, 42, 0.7)',
      padding: '20px',
      borderRadius: '12px',
      marginBottom: '20px',
      border: '1px solid rgba(99, 102, 241, 0.2)',
    },
    searchBox: {
      marginBottom: '16px',
      position: 'relative',
    },
    searchLabel: {
      display: 'block',
      marginBottom: '8px',
      fontWeight: '700',
      color: '#94a3b8',
      fontSize: '12px',
      letterSpacing: '1px',
      textTransform: 'uppercase',
    },
    searchInput: {
      width: '100%',
      padding: '12px 14px',
      background: '#0f172a',
      color: '#f8fafc',
      border: '1.5px solid #334155',
      borderRadius: '8px',
      fontSize: '14px',
      fontFamily: "'Inter', sans-serif",
      transition: 'all 0.2s ease',
      outline: 'none',
      boxSizing: 'border-box',
    },
    searchLoading: {
      position: 'absolute',
      right: '12px',
      top: '38px',
      color: '#60a5fa',
      fontSize: '13px',
      fontWeight: '600',
    },
    barcodeInput: {
      display: 'flex',
      gap: '10px',
    },
    barcodeField: {
      flex: 1,
      padding: '12px 14px',
      background: '#0f172a',
      color: '#f8fafc',
      border: '1.5px solid #334155',
      borderRadius: '8px',
      fontSize: '14px',
      fontFamily: "'Courier New', monospace",
      outline: 'none',
      transition: 'all 0.2s ease',
      boxSizing: 'border-box',
    },
    barcodeButton: {
      padding: '12px 22px',
      background: 'linear-gradient(135deg, #10b981, #059669)',
      color: 'white',
      border: 'none',
      borderRadius: '8px',
      cursor: 'pointer',
      fontWeight: '700',
      fontSize: '14px',
      boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
      transition: 'all 0.2s ease',
    },
    barcodeButtonDisabled: {
      background: '#475569',
      boxShadow: 'none',
      cursor: 'not-allowed',
      opacity: 0.6,
    },
    searchResults: {
      background: '#1e293b',
      border: '1px solid #334155',
      borderRadius: '10px',
      maxHeight: '300px',
      overflowY: 'auto',
      marginTop: '4px',
      boxShadow: '0 15px 35px rgba(0, 0, 0, 0.7)',
      position: 'absolute',
      top: '100%',
      left: 0,
      right: 0,
      width: '100%',
      zIndex: 1000,
    },
    searchResultItem: {
      padding: '12px 16px',
      borderBottom: '1px solid #334155',
      cursor: 'pointer',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      transition: 'background 0.2s',
    },
    resultInfo: {
      flex: 1,
    },
    resultName: {
      fontWeight: '600',
      color: '#f8fafc',
      fontSize: '14px',
    },
    resultDetails: {
      fontSize: '12px',
      color: '#94a3b8',
      marginTop: '2px',
    },
    resultPrice: {
      fontWeight: '700',
      color: '#34d399',
      fontSize: '16px',
    },
    selectedProducts: {
      marginTop: '24px',
    },
    selectedProductsTitle: {
      marginBottom: '16px',
      color: '#f8fafc',
      borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
      paddingBottom: '10px',
      fontSize: '16px',
      fontWeight: '700',
    },
    noItems: {
      textAlign: 'center',
      color: '#64748b',
      padding: '36px 20px',
      fontStyle: 'normal',
      fontSize: '14px',
      background: 'rgba(15, 23, 42, 0.5)',
      border: '1px dashed #334155',
      borderRadius: '12px',
    },
    selectedItemsList: {
      maxHeight: '400px',
      overflowY: 'auto',
    },
    selectedItem: {
      display: 'grid',
      gridTemplateColumns: '2fr 1fr 120px 90px 36px',
      gap: '10px',
      padding: '12px 14px',
      background: '#0f172a',
      marginBottom: '10px',
      borderRadius: '10px',
      alignItems: 'center',
      border: '1px solid #334155',
      transition: 'all 0.2s ease',
    },
    itemInfo: {
      display: 'flex',
      flexDirection: 'column',
    },
    itemName: {
      fontWeight: '600',
      color: '#f8fafc',
      fontSize: '14px',
    },
    itemModel: {
      fontSize: '11px',
      color: '#94a3b8',
      marginTop: '2px',
    },
    itemPrice: {
      fontWeight: '600',
      color: '#cbd5e1',
      fontSize: '13px',
    },
    itemTotal: {
      fontWeight: '700',
      color: '#34d399',
      fontSize: '14px',
    },
    qtyStepper: {
      display: 'inline-flex',
      alignItems: 'center',
      background: '#1e293b',
      border: '1px solid #334155',
      borderRadius: '8px',
      padding: '2px',
      gap: '2px',
    },
    qtyBtnMinus: {
      width: '26px',
      height: '26px',
      borderRadius: '6px',
      border: 'none',
      background: '#334155',
      color: '#f8fafc',
      fontWeight: '700',
      fontSize: '16px',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      transition: 'all 0.15s ease',
    },
    qtyBtnPlus: {
      width: '26px',
      height: '26px',
      borderRadius: '6px',
      border: 'none',
      background: 'linear-gradient(135deg, #10b981, #059669)',
      color: '#ffffff',
      fontWeight: '700',
      fontSize: '16px',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: '0 2px 6px rgba(16, 185, 129, 0.4)',
      transition: 'all 0.15s ease',
    },
    qtyValue: {
      minWidth: '30px',
      textAlign: 'center',
      color: '#f8fafc',
      fontFamily: "'Inter', sans-serif",
      fontSize: '14px',
      fontWeight: '700',
      userSelect: 'none',
    },
    removeBtn: {
      background: 'linear-gradient(135deg, #ef4444, #dc2626)',
      color: 'white',
      border: 'none',
      width: '32px',
      height: '32px',
      borderRadius: '50%',
      cursor: 'pointer',
      fontSize: '16px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      transition: 'all 0.2s ease',
      boxShadow: '0 2px 8px rgba(239, 68, 68, 0.4)',
    },
    billPanel: {
      background: 'white',
      borderRadius: '10px',
      boxShadow: '0 2px 10px rgba(0,0,0,0.1)',
      position: 'sticky',
      top: '80px',
      height: 'fit-content',
      maxHeight: 'calc(100vh - 95px)',
      overflow: 'auto',
    },
    billContainer: {
      padding: '15px',
    },
    billPaper: {
      background: '#ffffff',
      padding: '18px 16px',
      border: '1px solid #e2e8f0',
      boxShadow: '0 4px 20px rgba(15, 23, 42, 0.08)',
      position: 'relative',
      marginBottom: '15px',
      borderRadius: '10px',
      width: '100%',
      maxWidth: '490px',
      margin: '0 auto',
      boxSizing: 'border-box',
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      fontSize: '10.5px',
      lineHeight: '1.45',
      color: '#1e293b',
      fontVariantNumeric: 'tabular-nums',
      display: 'flex',
      flexDirection: 'column',
    },
    billHeader: {
      textAlign: 'center',
      marginBottom: '12px',
      paddingBottom: '10px',
      borderBottom: '2px solid #0f172a',
    },
    billHeaderH1: {
      fontSize: '18px',
      letterSpacing: '0.6px',
      marginBottom: '3px',
      color: '#0f172a',
      fontWeight: '800',
      textTransform: 'uppercase',
    },
    billHeaderP: {
      fontSize: '10.5px',
      color: '#475569',
      margin: '1px 0',
      lineHeight: '1.35',
    },
    billInfo: {
      margin: '10px 0',
      padding: '8px 10px',
      background: '#f8fafc',
      borderRadius: '6px',
      border: '1px solid #e2e8f0',
    },
    billInfoRow: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '3px',
      fontSize: '10.5px',
      color: '#475569',
    },
    billNumber: {
      fontWeight: '700',
      color: '#0f172a',
      letterSpacing: '0.3px',
    },
    customerSection: {
      margin: '10px 0',
      padding: '10px',
      background: '#f8fafc',
      borderRadius: '6px',
      border: '1px solid #e2e8f0',
    },
    customerRow: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: '8px',
      marginBottom: '4px',
      fontSize: '10px',
    },
    customerLabel: {
      fontWeight: 'bold',
      color: '#475569',
      flexShrink: 0,
    },
    customerValue: {
      color: '#0f172a',
      maxWidth: '185px',
      textAlign: 'right',
      wordBreak: 'break-word',
    },
    customerTypeBadge: {
      padding: '2px 6px',
      borderRadius: '3px',
      fontSize: '9px',
      fontWeight: 'bold',
      textTransform: 'uppercase',
    },
    internalBadge: {
      background: '#cce5ff',
      color: '#004085',
    },
    externalBadge: {
      background: '#fff3cd',
      color: '#856404',
    },
    customerInput: {
      width: '100%',
      padding: '6px 8px',
      marginBottom: '6px',
      border: '1px solid #cbd5e1',
      borderRadius: '5px',
      fontFamily: "'Inter', sans-serif",
      fontSize: '11px',
      color: '#0f172a',
      background: '#ffffff',
      transition: 'border-color 0.2s',
      boxSizing: 'border-box',
    },
    customerTypeSelect: {
      width: '100%',
      padding: '6px 8px',
      marginBottom: '6px',
      border: '1px solid #cbd5e1',
      borderRadius: '5px',
      fontFamily: "'Inter', sans-serif",
      fontSize: '11px',
      color: '#0f172a',
      background: '#ffffff',
      boxSizing: 'border-box',
    },
    billItems: {
      margin: '12px 0',
    },
    billItemsHeader: {
      display: 'grid',
      gridTemplateColumns: '2.6fr 1fr 0.7fr 1.2fr',
      gap: '5px',
      fontWeight: '700',
      padding: '7px 8px',
      borderRadius: '5px 5px 0 0',
      fontSize: '9.5px',
      textTransform: 'uppercase',
      letterSpacing: '0.3px',
      background: '#0f172a',
      color: '#ffffff',
      alignItems: 'center',
    },
    billItem: {
      display: 'grid',
      gridTemplateColumns: '2.6fr 1fr 0.7fr 1.2fr',
      gap: '5px',
      padding: '6px 8px',
      borderBottom: '1px solid #e2e8f0',
      fontSize: '10px',
      alignItems: 'center',
    },
    billItemEmpty: {
      textAlign: 'center',
      color: '#999',
      padding: '10px',
      fontStyle: 'italic',
      fontSize: '10px',
    },
    billItemName: {
      display: 'flex',
      flexDirection: 'column',
    },
    billItemSmall: {
      fontSize: '9px',
      color: '#64748b',
      marginTop: '1px',
    },
    billSummary: {
      margin: '12px 0',
      padding: '8px 0 0 0',
      borderTop: '1.5px solid #cbd5e1',
    },
    summaryRow: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '3px 8px',
      fontSize: '11px',
      color: '#334155',
    },
    summaryRowTotal: {
      fontWeight: '800',
      fontSize: '13px',
      background: '#f1f5f9',
      borderTop: '2px solid #0f172a',
      borderBottom: '2px solid #0f172a',
      padding: '8px',
      marginTop: '6px',
      color: '#0f172a',
      borderRadius: '3px',
    },
    discountSection: {
      margin: '8px 0',
      padding: '6px',
      background: '#f0f7ff',
      borderRadius: '3px',
      border: '1px solid #b8daff',
    },
    discountHeader: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '5px',
      cursor: 'pointer',
    },
    discountTitle: {
      fontWeight: 'bold',
      color: '#004085',
      fontSize: '11px',
    },
    discountToggle: {
      color: '#007bff',
      fontSize: '12px',
    },
    discountControls: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: '5px',
      marginTop: '5px',
    },
    discountInput: {
      padding: '4px',
      border: '1px solid #ddd',
      borderRadius: '3px',
      fontFamily: "'Courier New', monospace",
      fontSize: '10px',
      width: '100%',
    },
    discountTypeSelect: {
      padding: '4px',
      border: '1px solid #ddd',
      borderRadius: '3px',
      fontFamily: "'Courier New', monospace",
      fontSize: '10px',
      width: '100%',
    },
    discountAmount: {
      fontSize: '10px',
      color: '#28a745',
      fontWeight: 'bold',
      marginTop: '3px',
    },
    summaryInput: {
      width: '50px',
      padding: '2px',
      border: '1px solid #ddd',
      borderRadius: '2px',
      textAlign: 'right',
      fontFamily: "'Courier New', monospace",
      fontSize: '9px',
      marginLeft: '3px',
    },
    paymentSection: {
      margin: '12px 0',
      padding: '10px',
      background: '#f8fafc',
      borderRadius: '6px',
      border: '1px solid #e2e8f0',
      fontSize: '10.5px',
      color: '#334155',
    },
    paymentRow: {
      display: 'flex',
      justifyContent: 'space-between',
      marginBottom: '6px',
      alignItems: 'center',
    },
    paymentSelect: {
      padding: '4px 6px',
      width: '110px',
      border: '1px solid #cbd5e1',
      borderRadius: '4px',
      fontFamily: "'Inter', sans-serif",
      fontSize: '10.5px',
      background: '#ffffff',
      color: '#0f172a',
    },
    paymentInput: {
      width: '86px',
      padding: '4px 6px',
      border: '1px solid #cbd5e1',
      borderRadius: '4px',
      textAlign: 'right',
      fontFamily: "'Inter', sans-serif",
      fontSize: '10.5px',
      background: '#ffffff',
      color: '#0f172a',
    },
    paymentDetails: {
      marginTop: '8px',
      marginBottom: '8px',
      padding: '8px',
      background: '#ffffff',
      borderRadius: '5px',
      border: '1px solid #e2e8f0',
    },
    paymentDetailsInput: {
      width: '100%',
      padding: '5px 7px',
      marginBottom: '5px',
      border: '1px solid #cbd5e1',
      borderRadius: '4px',
      fontFamily: "'Inter', sans-serif",
      fontSize: '10px',
      boxSizing: 'border-box',
    },
    billFooter: {
      textAlign: 'center',
      marginTop: 'auto',
      paddingTop: '14px',
      borderTop: '1px dashed #cbd5e1',
      fontSize: '10.5px',
    },
    billFooterP: {
      marginBottom: '2px',
      color: '#64748b',
    },
    actionButtons: {
      display: 'grid',
      gridTemplateColumns: 'repeat(2, 1fr)',
      gap: '8px',
      marginTop: '15px',
    },
    whatsappButton: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '8px',
      padding: '10px',
      marginTop: '10px',
      background: '#25D366',
      color: 'white',
      border: 'none',
      borderRadius: '5px',
      fontWeight: 'bold',
      cursor: 'pointer',
      fontSize: '14px',
      transition: 'background 0.3s',
      textDecoration: 'none',
      width: '100%',
    },
    btn: {
      padding: '10px',
      border: 'none',
      borderRadius: '3px',
      fontWeight: 'bold',
      cursor: 'pointer',
      fontSize: '12px',
      transition: 'all 0.3s',
      fontFamily: "'Courier New', monospace",
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '3px',
    },
    btnDisabled: {
      opacity: 0.5,
      cursor: 'not-allowed',
    },
    btnPrimary: {
      background: '#007bff',
      color: 'white',
    },
    btnSuccess: {
      background: '#28a745',
      color: 'white',
    },
    btnDanger: {
      background: '#dc3545',
      color: 'white',
    },
    btnSecondary: {
      background: '#6c757d',
      color: 'white',
    },
    btnInfo: {
      background: '#17a2b8',
      color: 'white',
    },
    btnWarning: {
      background: '#ffc107',
      color: '#333',
    },
    downloadLink: {
      display: 'none',
    },
    companySelector: {
      marginBottom: '16px',
      padding: '12px 14px',
      background: 'rgba(15, 23, 42, 0.65)',
      border: '1px solid rgba(99, 102, 241, 0.25)',
      borderRadius: '10px',
      cursor: 'pointer',
      color: '#f8fafc',
    },
    companyName: {
      fontWeight: '700',
      color: '#60a5fa',
      fontSize: '14px',
    },
    companyDropdown: {
      marginTop: '8px',
      padding: '6px',
      background: '#1e293b',
      border: '1px solid #334155',
      borderRadius: '8px',
      maxHeight: '200px',
      overflowY: 'auto',
      boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
    },
    companyOption: {
      padding: '8px 12px',
      cursor: 'pointer',
      borderBottom: '1px solid #334155',
      color: '#f8fafc',
      borderRadius: '4px',
      transition: 'background 0.2s',
    },
    companyOptionHover: {
      background: '#334155',
    },
  };

  // Check authentication on mount
  useEffect(() => {
    const user = localStorage.getItem('user');
    if (user) {
      try {
        const userData = JSON.parse(user);
        // Set the name for display and the ID for saving
        setCreatedBy(userData.full_name || userData.name || userData.username || 'System');
      } catch (e) {
        setCreatedBy('System');
      }
    } else {
      setIsAuthenticated(false);
      setError('Please login first');
      setTimeout(() => {
        window.location.href = '/login';
      }, 2000);
    }
  }, []);

  // Fetch companies on mount
  useEffect(() => {
    fetchCompanies();
  }, []);

  // Fetch companies from API
  const fetchCompanies = async () => {
    try {
      const response = await api.get('/companies/list');
      if (response.data && response.data.length > 0) {
        setCompanies(response.data);
        // Auto-select first company if available
        const firstCompany = response.data[0];
        setSelectedCompany(firstCompany);
        fetchCompanyDetails(firstCompany.id);
      }
    } catch (err) {
      console.error('Error fetching companies:', err);
      setError('Failed to fetch companies');
    }
  };

  // Fetch company details by ID
  const fetchCompanyDetails = async (companyId) => {
    try {
      const response = await api.get(`/companies/${companyId}`);
      if (response.data) {
        const company = response.data;
        setShopDetails({
          name: company.name || defaultShopDetails.name,
          address: company.address || defaultShopDetails.address,
          city: company.city || defaultShopDetails.city,
          phone: company.phone || defaultShopDetails.phone,
          gst: company.gst_number || '',
        });
      }
    } catch (err) {
      console.error('Error fetching company details:', err);
    }
  };

  // Handle company selection
  const handleCompanySelect = async (company) => {
    setSelectedCompany(company);
    setShowCompanySelector(false);
    await fetchCompanyDetails(company.id);
    setSuccess(`Switched to ${company.name}`);
    setTimeout(() => setSuccess(''), 2000);
  };

  // Generate random bill number (for display only, backend will generate unique)
  const generateBillNumber = () => {
    const now = new Date();
    const year = now.getFullYear().toString().slice(-2);
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    const randomChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let random = '';
    for (let i = 0; i < 8; i++) {
      random += randomChars.charAt(Math.floor(Math.random() * randomChars.length));
    }

    setBillNumber(`BT-${year}${month}${day}-${random}`);
  };

  // Update date and time
  const updateDateTime = () => {
    const now = new Date();
    setCurrentDate(formatDate(now));
    setCurrentTime(formatTime(now));
  };

  // Initialize and restore draft bill on mount
  useEffect(() => {
    generateBillNumber();
    updateDateTime();

    const savedDraft = localStorage.getItem('active_draft_bill');
    if (savedDraft) {
      try {
        const draft = JSON.parse(savedDraft);
        if (draft.selectedProducts && Array.isArray(draft.selectedProducts) && draft.selectedProducts.length > 0) {
          setSelectedProducts(draft.selectedProducts);
          if (draft.customerName !== undefined) setCustomerName(draft.customerName);
          if (draft.customerPhone !== undefined) setCustomerPhone(draft.customerPhone);
          if (draft.customerEmail !== undefined) setCustomerEmail(draft.customerEmail);
          if (draft.customerGST !== undefined) setCustomerGST(draft.customerGST);
          if (draft.customerAddress !== undefined) setCustomerAddress(draft.customerAddress);
          if (draft.customerType !== undefined) setCustomerType(draft.customerType);
          if (draft.customerDiscount !== undefined) setCustomerDiscount(draft.customerDiscount);
          if (draft.vehicleName !== undefined) setVehicleName(draft.vehicleName);
          if (draft.vehicleNumber !== undefined) setVehicleNumber(draft.vehicleNumber);
          if (draft.discount !== undefined) setDiscount(draft.discount);
          if (draft.discountType !== undefined) setDiscountType(draft.discountType);
          if (draft.manualDiscount !== undefined) setManualDiscount(draft.manualDiscount);
          if (draft.tax !== undefined) setTax(draft.tax);
          if (draft.taxType !== undefined) setTaxType(draft.taxType);
          if (draft.paidAmount !== undefined) setPaidAmount(draft.paidAmount);
          if (draft.paymentMethod !== undefined) setPaymentMethod(draft.paymentMethod);
          if (draft.paymentStatus !== undefined) setPaymentStatus(draft.paymentStatus);
          if (draft.cashReceived !== undefined) setCashReceived(draft.cashReceived);
          if (draft.cardNumber !== undefined) setCardNumber(draft.cardNumber);
          if (draft.cardHolderName !== undefined) setCardHolderName(draft.cardHolderName);
          if (draft.upiId !== undefined) setUpiId(draft.upiId);
          if (draft.transactionId !== undefined) setTransactionId(draft.transactionId);
          if (draft.bankName !== undefined) setBankName(draft.bankName);
          if (draft.chequeNumber !== undefined) setChequeNumber(draft.chequeNumber);
          if (draft.billNumber) setBillNumber(draft.billNumber);

          setSuccess('Restored active draft bill!');
          setTimeout(() => setSuccess(''), 2500);
        }
      } catch (err) {
        console.error('Failed to restore draft bill:', err);
      }
    }

    setIsDraftInitialized(true);

    const interval = setInterval(updateDateTime, 60000);
    return () => clearInterval(interval);
  }, []);

  // Save active draft bill to localStorage on state changes
  useEffect(() => {
    if (!isDraftInitialized) return;

    if (selectedProducts.length > 0 || customerPhone || vehicleNumber || (customerName && customerName !== 'Walk-in Customer')) {
      const draftData = {
        selectedProducts,
        customerName,
        customerPhone,
        customerEmail,
        customerGST,
        customerAddress,
        customerType,
        customerDiscount,
        vehicleName,
        vehicleNumber,
        discount,
        discountType,
        manualDiscount,
        tax,
        taxType,
        paidAmount,
        paymentMethod,
        paymentStatus,
        cashReceived,
        cardNumber,
        cardHolderName,
        upiId,
        transactionId,
        bankName,
        chequeNumber,
        billNumber
      };
      localStorage.setItem('active_draft_bill', JSON.stringify(draftData));
    } else {
      localStorage.removeItem('active_draft_bill');
    }
  }, [
    isDraftInitialized, selectedProducts, customerName, customerPhone, customerEmail,
    customerGST, customerAddress, customerType, customerDiscount, vehicleName,
    vehicleNumber, discount, discountType, manualDiscount, tax, taxType,
    paidAmount, paymentMethod, paymentStatus, cashReceived, cardNumber,
    cardHolderName, upiId, transactionId, bankName, chequeNumber, billNumber
  ]);

  // Search products with debounce (triggers immediately after typing 1 letter)
  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      if (searchQuery.trim().length >= 1) {
        searchProducts();
      } else {
        setSearchResults([]);
      }
    }, 200);

    return () => clearTimeout(delayDebounce);
  }, [searchQuery]);

  // Update payment status when paid amount changes
  useEffect(() => {
    const total = calculateTotal();
    if (paidAmount === 0) {
      setPaymentStatus('pending');
    } else if (paidAmount < total) {
      setPaymentStatus('partial');
    } else if (paidAmount >= total) {
      setPaymentStatus('paid');
    }
  }, [paidAmount, selectedProducts, discount, tax, discountType, taxType]);

  // Set discount based on customer type (only if not manually set)
  useEffect(() => {
    if (!manualDiscount) {
      if (customerType === 'internal') {
        setCustomerDiscount(10); // 10% discount for internal customers
        setDiscount(10);
        setDiscountType('percentage');
      } else {
        setCustomerDiscount(0);
        setDiscount(0);
        setDiscountType('percentage');
      }
    }
  }, [customerType, manualDiscount]);

  // Add A4 print styles
  useEffect(() => {
    const style = document.createElement('style');
    style.innerHTML = `
      @media print {
        body * {
          visibility: hidden !important;
          margin: 0 !important;
          padding: 0 !important;
          border: none !important;
          box-shadow: none !important;
          background: transparent !important;
        }
        
        #billPaper, #billPaper * {
          visibility: visible !important;
          background: white !important;
          border: none !important;
          box-shadow: none !important;
          outline: none !important;
        }
        
        #billPaper {
          position: absolute !important;
          left: 0 !important;
          top: 0 !important;
          width: 210mm !important;
          max-width: 100% !important;
          min-height: 277mm !important;
          margin: 0 !important;
          padding: 12mm !important;
          border: none !important;
          box-shadow: none !important;
          background: white !important;
        }
        
        #billPaper div,
        #billPaper span,
        #billPaper p,
        #billPaper h1,
        #billPaper h2,
        #billPaper h3,
        #billPaper table,
        #billPaper tr,
        #billPaper td,
        #billPaper th {
          border: none !important;
          box-shadow: none !important;
          outline: none !important;
          background: white !important;
        }
        
        #billPaper .bill-header {
          border-bottom: 2px solid #000 !important;
        }
        
        #billPaper .bill-info {
          border-top: 1px dashed #000 !important;
          border-bottom: 1px dashed #000 !important;
        }
        
        #billPaper .bill-items-header {
          border-bottom: 1.5px solid #000 !important;
        }
        
        #billPaper .bill-item {
          border-bottom: 1px dotted #999 !important;
        }
        
        #billPaper .bill-summary {
          border-top: 1.5px solid #000 !important;
        }
        
        #billPaper .bill-footer {
          border-top: 1px dashed #000 !important;
        }
        
        #billPaper * {
          background: white !important;
          color: black !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        
        #billPaper input,
        #billPaper select,
        #billPaper button,
        #billPaper .no-print {
          display: none !important;
        }
        
        #billPaper .payment-section {
          display: none !important;
        }
        
        #billPaper .customer-section input,
        #billPaper .customer-section select,
        #billPaper .customer-section button {
          display: none !important;
        }
        
        #billPaper .customer-section {
          border: 1px solid #cbd5e1 !important;
          padding: 8px 12px !important;
          margin: 10px 0 !important;
        }
        
        #billPaper .discount-section {
          display: none !important;
        }
        
        @page {
          size: A4 portrait !important;
          margin: 10mm !important;
        }
        
        .no-print {
          display: none !important;
        }
      }
      
      @media screen {
        #billPaper input,
        #billPaper select,
        #billPaper button {
          display: block;
        }
      }
    `;
    document.head.appendChild(style);

    return () => {
      document.head.removeChild(style);
    };
  }, []);

  // Clear payment method specific fields when method changes
  useEffect(() => {
    setShowPaymentDetails(true);
    switch (paymentMethod) {
      case 'cash':
        setCardNumber('');
        setCardHolderName('');
        setUpiId('');
        setTransactionId('');
        setBankName('');
        setChequeNumber('');
        break;
      case 'card':
        setCashReceived(0);
        setUpiId('');
        setTransactionId('');
        setBankName('');
        setChequeNumber('');
        break;
      case 'upi':
        setCashReceived(0);
        setCardNumber('');
        setCardHolderName('');
        setBankName('');
        setChequeNumber('');
        break;
      case 'cheque':
        setCashReceived(0);
        setCardNumber('');
        setCardHolderName('');
        setUpiId('');
        setTransactionId('');
        break;
      default:
        break;
    }
  }, [paymentMethod]);

  // Fetch customer by phone
  const fetchCustomerByPhone = async (phone) => {
    if (phone.length < 10) return;

    setFetchingCustomer(true);
    try {
      const response = await api.get(`/billing/customer/${phone}`);
      if (response.data && response.data.exists) {
        const customer = response.data.customer;
        setCustomerName(customer.name || 'Walk-in Customer');
        setCustomerEmail(customer.email || '');
        setCustomerAddress(customer.address || '');
        setCustomerGST(customer.gst || '');
        setCustomerType(customer.type || 'external');
        setSuccess('Customer found! Details auto-filled.');
        setTimeout(() => setSuccess(''), 3000);
      }
    } catch (err) {
      console.error('Error fetching customer:', err);
    } finally {
      setFetchingCustomer(false);
    }
  };

  // Auto-fetch customer when phone reaches 10 digits
  useEffect(() => {
    const cleanPhone = customerPhone.replace(/\D/g, '');
    if (cleanPhone.length === 10) {
      fetchCustomerByPhone(cleanPhone);
    }
  }, [customerPhone]);




  // Search products API call
  const searchProducts = async () => {
    if (!isAuthenticated) return;

    setSearchLoading(true);
    setError('');

    try {
      const response = await api.get(`/billing/search-products?q=${encodeURIComponent(searchQuery)}`);
      setSearchResults(response.data);
    } catch (err) {
      console.error('Search error:', err);
      if (err.response?.status === 401) {
        setError('Session expired. Please login again.');
      } else {
        setError(err.response?.data?.error || 'Failed to search products');
      }
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  };

  // Get product by barcode
  const getProductByBarcode = async () => {
    if (!isAuthenticated) return;
    if (!barcode.trim()) return;

    setLoading(true);
    setError('');

    try {
      const response = await api.get(`/billing/product/barcode/${barcode}`);
      addProductToBill(response.data);
      setBarcode('');
    } catch (err) {
      console.error('Barcode error:', err);
      if (err.response?.status === 401) {
        setError('Session expired. Please login again.');
      } else {
        setError(err.response?.data?.error || 'Product not found');
      }
    } finally {
      setLoading(false);
    }
  };

  // Compute item discount & net total based on product's configured Disc% / DiscAmt
  const computeItemDiscountAndTotal = (product, qty) => {
    const rate = parseFloat(product.sellPrice ?? product.rate ?? 0) || 0;
    const quantity = parseInt(qty, 10) || 0;
    const gross = Math.round(rate * quantity * 100) / 100;
    let discPercent = parseFloat(product.discPercent ?? product.disc_percent ?? 0) || 0;
    let unitDiscAmt = parseFloat(product.unitDiscAmt ?? 0) || 0;

    if (unitDiscAmt === 0 && discPercent === 0 && (parseFloat(product.discAmt) || 0) > 0) {
      const stockQty = parseFloat(product.maxQuantity ?? product.quantity ?? 0) || 0;
      const rawDiscAmt = parseFloat(product.discAmt) || 0;
      unitDiscAmt = stockQty > 0 ? rawDiscAmt / stockQty : rawDiscAmt;
    }

    let discAmt = 0;
    if (discPercent > 0) {
      discAmt = Math.round(((gross * discPercent) / 100) * 100) / 100;
    } else if (unitDiscAmt > 0) {
      discAmt = Math.round(Math.min(gross, unitDiscAmt * quantity) * 100) / 100;
      discPercent = gross > 0 ? Math.round(((discAmt / gross) * 100) * 100) / 100 : 0;
    }

    discAmt = Math.round(Math.min(Math.max(0, discAmt), gross) * 100) / 100;
    const total = Math.round(Math.max(0, gross - discAmt) * 100) / 100;
    return {
      discPercent: Math.round(discPercent * 100) / 100,
      discAmt,
      unitDiscAmt: quantity > 0 ? Math.round((discAmt / quantity) * 100) / 100 : unitDiscAmt,
      grossTotal: gross,
      total,
    };
  };

  // Add product to bill
  const addProductToBill = (product) => {
    const existingProduct = selectedProducts.find(p => p.id === product.id);

    if (existingProduct) {
      if (existingProduct.quantity < product.quantity) {
        const updatedProducts = selectedProducts.map(p => {
          if (p.id !== product.id) return p;
          const nextQty = p.quantity + 1;
          const calc = computeItemDiscountAndTotal(
            {
              ...p,
              discPercent: product.discPercent ?? p.discPercent ?? 0,
              unitDiscAmt: product.unitDiscAmt ?? p.unitDiscAmt ?? 0,
              maxQuantity: product.quantity ?? p.maxQuantity,
            },
            nextQty
          );
          return {
            ...p,
            type: product.type ?? p.type ?? '',
            quantity: nextQty,
            discPercent: calc.discPercent,
            discAmt: calc.discAmt,
            unitDiscAmt: calc.unitDiscAmt,
            grossTotal: calc.grossTotal,
            total: calc.total,
          };
        });
        setSelectedProducts(updatedProducts);
        setSuccess(`Added another ${product.name}`);
        setTimeout(() => setSuccess(''), 2000);
      } else {
        setError(`Insufficient stock! Max available: ${product.quantity}`);
        setTimeout(() => setError(''), 3000);
      }
    } else {
      if (product.quantity > 0) {
        const calc = computeItemDiscountAndTotal(product, 1);
        setSelectedProducts([
          ...selectedProducts,
          {
            id: product.id,
            name: product.name,
            model: product.model || '',
            type: product.type || '',
            per: product.per || 'Nos',
            sellPrice: product.sellPrice,
            quantity: 1,
            discPercent: calc.discPercent,
            discAmt: calc.discAmt,
            unitDiscAmt: calc.unitDiscAmt,
            grossTotal: calc.grossTotal,
            total: calc.total,
            maxQuantity: product.quantity
          }
        ]);
        setSuccess(`${product.name} added to bill`);
        setTimeout(() => setSuccess(''), 2000);
      } else {
        setError('Out of stock!');
        setTimeout(() => setError(''), 3000);
      }
    }

    setSearchQuery('');
    setSearchResults([]);
  };

  // Update quantity - Triggers floating toast notification at bottom-right without shifting page layout
  const updateQuantity = (productId, newQuantity) => {
    const product = selectedProducts.find(p => p.id === productId);

    if (product) {
      newQuantity = parseInt(newQuantity) || 0;

      // Allow quantity to be 0
      if (newQuantity >= 0 && newQuantity <= product.maxQuantity) {
        const calc = computeItemDiscountAndTotal(product, newQuantity);
        const updatedProducts = selectedProducts.map(p =>
          p.id === productId
            ? {
                ...p,
                quantity: newQuantity,
                discPercent: calc.discPercent,
                discAmt: calc.discAmt,
                grossTotal: calc.grossTotal,
                total: calc.total,
              }
            : p
        );
        setSelectedProducts(updatedProducts);

        // Show floating bottom-right toast notification (zero layout shifting!)
        if (newQuantity === 0) {
          setSuccess(`Qty set to 0: ${product.name}`);
        } else {
          setSuccess(`Qty updated: ${newQuantity} × ${product.name}`);
        }
        setTimeout(() => setSuccess(''), 1500);
      } else if (newQuantity > product.maxQuantity) {
        setError(`Max stock reached! (${product.maxQuantity} available)`);
        setTimeout(() => setError(''), 2500);
      }
    }
  };

  // Update item sell price manually
  const updatePrice = (productId, newPrice) => {
    const isBlank = newPrice === '' || newPrice === null || newPrice === undefined;
    const numericPrice = isBlank ? 0 : Math.max(0, parseFloat(newPrice) || 0);

    setSelectedProducts(prev =>
      prev.map(p => {
        if (p.id !== productId) return p;
        const calc = computeItemDiscountAndTotal({ ...p, sellPrice: numericPrice }, p.quantity);
        return {
          ...p,
          sellPrice: isBlank ? '' : numericPrice,
          discPercent: calc.discPercent,
          discAmt: calc.discAmt,
          grossTotal: calc.grossTotal,
          total: calc.total,
        };
      })
    );
  };

  const normalizePriceOnBlur = (productId) => {
    setSelectedProducts(prev =>
      prev.map(p => {
        if (p.id !== productId) return p;
        const numericPrice = Math.max(0, parseFloat(p.sellPrice) || 0);
        const calc = computeItemDiscountAndTotal({ ...p, sellPrice: numericPrice }, p.quantity);
        return {
          ...p,
          sellPrice: numericPrice,
          discPercent: calc.discPercent,
          discAmt: calc.discAmt,
          grossTotal: calc.grossTotal,
          total: calc.total,
        };
      })
    );
  };

  // Remove product - Only for complete removal (separate function)
  const removeProduct = (productId) => {
    const product = selectedProducts.find(p => p.id === productId);
    setSelectedProducts(selectedProducts.filter(p => p.id !== productId));
    setSuccess(`${product.name} removed from bill`);
    setTimeout(() => setSuccess(''), 2000);
  };

  // Calculate gross subtotal (before per-product discounts)
  const calculateGrossSubtotal = () => {
    return selectedProducts
      .filter(p => p.quantity > 0)
      .reduce((sum, p) => sum + ((parseFloat(p.sellPrice) || 0) * (parseInt(p.quantity, 10) || 0)), 0);
  };

  // Calculate total per-product discount amount
  const calculateProductDiscountTotal = () => {
    return selectedProducts
      .filter(p => p.quantity > 0)
      .reduce((sum, p) => sum + (parseFloat(p.discAmt) || 0), 0);
  };

  // Calculate subtotal (only items with quantity > 0, net after item discounts)
  const calculateSubtotal = () => {
    return selectedProducts
      .filter(p => p.quantity > 0)
      .reduce((sum, p) => sum + p.total, 0);
  };

  // Calculate discount amount
  const calculateDiscountAmount = () => {
    const subtotal = calculateSubtotal();
    if (subtotal === 0) return 0;

    if (discountType === 'percentage') {
      return (subtotal * discount) / 100;
    }
    return Math.min(discount, subtotal); // Fixed amount cannot exceed subtotal
  };

  // Calculate tax amount (applied after discount)
  const calculateTaxAmount = () => {
    const subtotal = calculateSubtotal();
    const discountAmount = calculateDiscountAmount();
    const afterDiscount = subtotal - discountAmount;

    if (afterDiscount <= 0) return 0;

    if (taxType === 'percentage') {
      return (afterDiscount * tax) / 100;
    }
    return Math.min(tax, afterDiscount); // Fixed tax cannot exceed after discount amount
  };

  // Calculate total (subtotal - discount + tax)
  const calculateTotal = () => {
    const subtotal = calculateSubtotal();
    const discountAmount = calculateDiscountAmount();
    const taxAmount = calculateTaxAmount();
    return Math.max(0, subtotal - discountAmount + taxAmount);
  };

  // Calculate change
  const calculateChange = () => {
    const total = calculateTotal();
    return Math.max(0, paidAmount - total);
  };

  // Calculate due amount
  const calculateDue = () => {
    const total = calculateTotal();
    return Math.max(0, total - paidAmount);
  };

  // Handle discount change
  const handleDiscountChange = (value) => {
    setManualDiscount(true); // Mark as manually set
    const numValue = parseFloat(value) || 0;
    const subtotal = calculateSubtotal();

    // Validate based on discount type
    if (discountType === 'percentage') {
      if (numValue > 100) {
        setError('Percentage discount cannot exceed 100%');
        setDiscount(100);
      } else if (numValue < 0) {
        setDiscount(0);
      } else {
        setDiscount(numValue);
      }
    } else {
      if (numValue > subtotal) {
        setError('Fixed discount cannot exceed subtotal');
        setDiscount(subtotal);
      } else if (numValue < 0) {
        setDiscount(0);
      } else {
        setDiscount(numValue);
      }
    }

    // Clear error after 3 seconds
    setTimeout(() => setError(''), 3000);
  };

  // Handle discount type change
  const handleDiscountTypeChange = (type) => {
    setManualDiscount(true); // Mark as manually set
    const subtotal = calculateSubtotal();
    setDiscountType(type);

    // Convert discount value when type changes
    if (type === 'percentage') {
      // If switching to percentage, convert fixed amount to percentage
      if (discountType === 'fixed' && subtotal > 0) {
        const percentage = (discount / subtotal) * 100;
        setDiscount(Math.min(100, Math.round(percentage * 100) / 100));
      } else if (discount > 100) {
        setDiscount(100);
      }
    } else {
      // If switching to fixed, convert percentage to fixed amount
      if (discountType === 'percentage' && subtotal > 0) {
        const fixed = (subtotal * discount) / 100;
        setDiscount(Math.min(subtotal, Math.round(fixed * 100) / 100));
      } else if (discount > subtotal) {
        setDiscount(subtotal);
      }
    }
  };

  // Reset discount to customer default
  const resetDiscountToDefault = () => {
    setManualDiscount(false);
    if (customerType === 'internal') {
      setDiscount(10);
      setDiscountType('percentage');
    } else {
      setDiscount(0);
      setDiscountType('percentage');
    }
  };

  // Handle cash payment
  const handleCashPayment = (received) => {
    const amount = parseFloat(received) || 0;
    setCashReceived(amount);
    setPaidAmount(amount);
  };

  // Handle exact payment
  const handleExactPayment = () => {
    const total = calculateTotal();
    setPaidAmount(total);
    if (paymentMethod === 'cash') {
      setCashReceived(total);
    }
  };

  // Save bill to database
  const saveBillToDatabase = async () => {
    const activeProducts = selectedProducts.filter(p => p.quantity > 0);

    if (activeProducts.length === 0) {
      setError('No items with quantity > 0 to save!');
      return null;
    }

    setLoading(true);
    setError('');

    try {
      // Prepare bill data for API
      const billData = {
        customerName: customerName,
        customerPhone: customerPhone,
        customerEmail: customerEmail,
        customerGST: customerGST,
        customerAddress: customerAddress,
        customerType: customerType === 'internal' ? 'internal' : 'regular',
        vehicleName: vehicleName,
        vehicleNumber: vehicleNumber,
        companyId: selectedCompany?.id,
        discount: discount,
        discountType: discountType === 'percentage' ? 'percentage' : 'amount',
        tax: tax,
        taxType: taxType === 'percentage' ? 'percentage' : 'amount',
        paidAmount: paidAmount,
        paymentMethod: paymentMethod,
        createdBy: JSON.parse(localStorage.getItem('user'))?.id,
        createdByName: createdBy, // Using the state variable which now has the correct name
        items: activeProducts.map(p => ({
          productId: p.id,
          quantity: p.quantity,
          sellPrice: parseFloat(p.sellPrice) || 0
        }))
      };

      console.log('Saving bill:', billData);

      const response = await api.post('/billing/bills', billData);

      if (response.data.success) {
        setSuccess('Bill saved successfully!');
        setSavedBillId(response.data.billId);
        setBillNumber(response.data.billNumber); // Update with actual bill number from backend
        setLastGeneratedBill({
          billNumber: response.data.billNumber,
          customerPhone: customerPhone,
          customerName: customerName
        });
        setShowWhatsApp(true);
        setBillSaved(true);
        localStorage.removeItem('active_draft_bill');

        return {
          billId: response.data.billId,
          billNumber: response.data.billNumber
        };
      } else {
        throw new Error(response.data.error || 'Failed to save bill');
      }
    } catch (err) {
      console.error('Save bill error:', err);
      setError(err.response?.data?.error || err.message || 'Failed to save bill');
      return null;
    } finally {
      setLoading(false);
    }
  };

  // Build unified A4 Bill payload for Print, HTML download, and WhatsApp PDF
  const getBillTemplateData = (activeBillNumber = billNumber) => {
    const activeItems = selectedProducts.filter(p => p.quantity > 0);
    return {
      shopDetails,
      billNumber: activeBillNumber,
      dateStr: currentDate,
      timeStr: currentTime,
      customer: {
        name: customerName,
        phone: customerPhone,
        email: customerEmail,
        address: customerAddress,
        gst: customerGST,
        type: customerType,
      },
      vehicle: {
        name: vehicleName,
        number: vehicleNumber,
      },
      items: activeItems.map(p => ({
        name: p.name,
        model: p.model,
        per: p.per || 'Nos',
        sellPrice: parseFloat(p.sellPrice) || 0,
        quantity: p.quantity,
        grossTotal: p.grossTotal,
        discPercent: p.discPercent || 0,
        discAmt: p.discAmt || 0,
        total: p.total,
      })),
      summary: {
        grossSubtotal: calculateGrossSubtotal(),
        productDiscountTotal: calculateProductDiscountTotal(),
        subtotal: calculateSubtotal(),
        discountValue: discount,
        discountType,
        discountAmount: calculateDiscountAmount(),
        taxValue: tax,
        taxType,
        taxAmount: calculateTaxAmount(),
        total: calculateTotal(),
      },
      payment: {
        method: paymentMethod,
        paidAmount,
        changeAmount: calculateChange(),
        dueAmount: calculateDue(),
        status: paymentStatus,
        transactionId,
      },
      createdBy,
    };
  };

  // Generate HTML content for bill with updated shop details
  const generateBillHTML = () => {
    return buildBillSheetHTML(getBillTemplateData(billNumber), { autoPrint: false });
  };

  // Download bill as HTML file
  const downloadBill = () => {
    const subtotal = calculateSubtotal();
    if (subtotal === 0) {
      setError('No items with quantity > 0 to download!');
      setTimeout(() => setError(''), 3000);
      return;
    }

    const billHTML = generateBillHTML();
    const blob = new Blob([billHTML], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Bill_${billNumber.replace(/[\/\\]/g, '-')}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setSuccess('Bill downloaded successfully!');
    setTimeout(() => setSuccess(''), 3000);
  };

  // Handle payment completion - Save to DB then download/print
  const handlePaymentComplete = async () => {
    const subtotal = calculateSubtotal();
    if (subtotal === 0) {
      setError('No items with quantity > 0 in bill!');
      setTimeout(() => setError(''), 3000);
      return;
    }

    // Save to database first if not already saved
    const savedData = billSaved ? { billNumber } : await saveBillToDatabase();

    if (savedData) {
      // Then download the bill
      downloadBill();

      // If no phone number (no WhatsApp share needed), auto-reset for next customer
      if (!customerPhone.trim()) {
        clearBill(false);
        setSuccess('Bill downloaded & ready for next customer!');
        setTimeout(() => setSuccess(''), 4000);
      }
    }
  };

  // Handle print - Save to DB then print unified A4 Bill layout
  const handlePrint = async () => {
    const subtotal = calculateSubtotal();
    if (subtotal === 0) {
      setError('No items with quantity > 0 to print!');
      setTimeout(() => setError(''), 3000);
      return;
    }

    // Save to database first if not already saved
    const savedData = billSaved ? { billNumber } : await saveBillToDatabase();

    if (savedData) {
      const printWindow = window.open('', '_blank');

      if (printWindow) {
        const activeBillNo = savedData.billNumber || billNumber;
        printWindow.document.open();
        printWindow.document.write(
          buildBillSheetHTML(getBillTemplateData(activeBillNo), { autoPrint: true })
        );
        printWindow.document.close();

        // If no phone number (no WhatsApp share needed), auto-reset for next customer
        if (!customerPhone.trim()) {
          clearBill(false);
          setSuccess('Bill printed & ready for next customer!');
          setTimeout(() => setSuccess(''), 4000);
        }
      } else {
        setError('Pop-up blocked! Please allow pop-ups for this site to print.');
        setTimeout(() => setError(''), 3000);
      }
    }
  };

  // Generate professional A4 PDF matching the unified Bill layout
  const generateBillPDF = (currentBillNumber) => {
    return buildBillPdfDoc(getBillTemplateData(currentBillNumber));
  };

  // Handle WhatsApp share — upload PDF for link + open WhatsApp (no auto-download)
const handleWhatsAppShare = async () => {

  if (!customerPhone) {
    setError('Please provide a phone number before sharing via WhatsApp.');
    setTimeout(() => setError(''), 4000);
    return;
  }
  if (selectedProducts.length === 0) {
    setError('Add at least one product before sharing the bill.');
    setTimeout(() => setError(''), 3000);
    return;
  }

  // ----- Auto‑save if needed -----
  let currentBillNumber = billNumber;
  if (!billSaved) {
    const savedData = await saveBillToDatabase();
    if (savedData) {
      currentBillNumber = savedData.billNumber;
      setBillSaved(true);
    } else {
      // Clear save error so WhatsApp share proceeds smoothly without red error banner
      setError('');
    }
  }

  // ----- Generate PDF and upload to server to get a downloadable link -----
  const safeBillNo = (currentBillNumber || 'bill').replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileName = `Bill_${safeBillNo}.pdf`;
  let pdfUrl = `${BASE_URL}/bill/${fileName}`;
  try {
    const doc = generateBillPDF(currentBillNumber);
    const pdfBlob = doc.output('blob');
    const formData = new FormData();
    formData.append('pdf', pdfBlob, fileName);
    formData.append('billNumber', currentBillNumber || 'bill');

    const uploadRes = await api.post('/billing/bills/upload-pdf', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    if (uploadRes.data?.pdfPath) {
      pdfUrl = `${BASE_URL}${uploadRes.data.pdfPath}`;
    }
  } catch (uploadErr) {
    console.error('Error uploading bill PDF for link:', uploadErr);
  }

  // ----- Build WhatsApp message -----
  const cleanPhone = customerPhone.replace(/\D/g, '');
  const whatsappNumber = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
  const due = calculateDue();
  const billDetailsBlock = [
    `Bill No        : ${currentBillNumber || '—'}`,
    `Date           : ${formatDateTime(new Date())}`,
    `Total Amount   : Rs.${calculateTotal().toFixed(2)}`,
    `Payment Status : ${paymentStatus?.toUpperCase() || '—'}`,
    ...(due > 0 ? [`Balance Due    : Rs.${due.toFixed(2)}`] : []),
  ];
  const msgLines = [
    `Hello ${customerName || 'Customer'},`,
    '',
    `Thank you for shopping at *${shopDetails.name}*!`,
    '',
    '```',
    ...billDetailsBlock,
    '```',
    '',
    'If you need the bill, click this link to download:',
    pdfUrl,
    '',
    `For any queries, contact us at ${shopDetails.name}${shopDetails.phone ? ` (${shopDetails.phone})` : ''}.`,
  ];
  const encodedMessage = encodeURIComponent(msgLines.join('\n'));
  const waUrl = `https://api.whatsapp.com/send?phone=${whatsappNumber}&text=${encodedMessage}`;
  window.open(waUrl, '_blank');

  // Auto-reset to a fresh New Bill for the next customer
  clearBill(false);

  setSuccess(
    pdfUrl
      ? 'WhatsApp opened with bill & PDF link. Ready for next bill!'
      : 'WhatsApp opened with bill details. Ready for next bill!'
  );
  setTimeout(() => setSuccess(''), 6000);
};

  





  // Clear/delete draft bill
  const clearBill = (confirmUser = true) => {
    if (!confirmUser || window.confirm('Are you sure you want to delete this draft bill? All added items and quantities will be removed.')) {
      localStorage.removeItem('active_draft_bill');
      setSelectedProducts([]);
      setCustomerName('Walk-in Customer');
      setCustomerPhone('');
      setCustomerEmail('');
      setCustomerGST('');
      setCustomerAddress('');
      setCustomerType('external');
      setCustomerDiscount(0);
      setVehicleName('');
      setVehicleNumber('');
      setDiscount(0);
      setDiscountType('percentage');
      setManualDiscount(false);
      setTax(0);
      setTaxType('percentage');
      setPaidAmount(0);
      setCashReceived(0);
      setPaymentMethod('cash');
      setPaymentStatus('pending');
      setCardNumber('');
      setCardHolderName('');
      setUpiId('');
      setTransactionId('');
      setBankName('');
      setChequeNumber('');
      setError('');
      if (confirmUser) {
        setSuccess('Draft bill deleted');
        setTimeout(() => setSuccess(''), 2000);
      }
      setBillSaved(false);
      setShowWhatsApp(false);
      setLastGeneratedBill(null);
      setSavedBillId(null);
      generateBillNumber();
    }
  };

  // Handle new bill
  const handleNewBill = () => {
    clearBill(true);
  };

  // Handle key press for barcode
  const handleBarcodeKeyPress = (e) => {
    if (e.key === 'Enter') {
      getProductByBarcode();
    }
  };

  // Test API connection
  const testAPIConnection = async () => {
    try {
      const response = await api.get('/health');
      console.log('API Health:', response.data);
    } catch (err) {
      console.error('API Health Check Failed:', err);
    }
  };

  // Run API test on mount
  useEffect(() => {
    testAPIConnection();
  }, []);

  // Filter out items with quantity 0 for display in bill summary
  const activeProducts = selectedProducts.filter(p => p.quantity > 0);
  const grossSubtotal = calculateGrossSubtotal();
  const productDiscountTotal = calculateProductDiscountTotal();
  const hasProductDiscount = activeProducts.some(p => (p.discPercent || 0) > 0 || (p.discAmt || 0) > 0);
  const billItemGridCols = hasProductDiscount ? '2.1fr 0.9fr 0.6fr 0.8fr 1fr 1.1fr' : '2.6fr 1fr 0.7fr 1.2fr';
  const subtotal = calculateSubtotal();
  const discountAmount = calculateDiscountAmount();
  const taxAmount = calculateTaxAmount();
  const total = calculateTotal();
  const due = calculateDue();
  const change = calculateChange();

  // Dynamic styles that depend on state
  const dynamicStyles = {
    changeAmount: {
      fontWeight: 'bold',
      color: paidAmount >= total ? '#34d399' : '#f87171',
      fontSize: '11px',
    },
    zeroQuantity: {
      opacity: 0.6,
      background: 'rgba(245, 158, 11, 0.15)',
      border: '1px solid rgba(245, 158, 11, 0.4)',
    }
  };

  // Show login required message if not authenticated
  if (!isAuthenticated) {
    return (
      <div style={{ ...baseStyles.container, justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ background: 'white', padding: '40px', borderRadius: '10px', textAlign: 'center' }}>
          <h2>🔒 Authentication Required</h2>
          <p style={{ color: '#dc3545', margin: '20px 0' }}>{error || 'Please login to access billing'}</p>
          <button
            style={{ ...baseStyles.btn, ...baseStyles.btnPrimary, padding: '10px 30px' }}
            onClick={() => window.location.href = '/login'}
          >
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  // Handle phone number input change
  const handlePhoneChange = (e) => {
    const value = e.target.value.replace(/\D/g, ''); // Only allow digits
    if (value.length <= 10) {
      setCustomerPhone(value);
    }
  };

  return (
    <div style={baseStyles.container}>
      {/* Left Panel - Product Selection */}
      <div style={baseStyles.productPanel} className="no-print">
        <h2 style={baseStyles.productPanelTitle}>🧾 Create New Bill</h2>

        {/* Company Selector */}
        {companies.length > 0 && (
          <div style={baseStyles.companySelector}>
            <div
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              onClick={() => setShowCompanySelector(!showCompanySelector)}
            >
              <span>
                🏢 <span style={baseStyles.companyName}>
                  {selectedCompany ? selectedCompany.name : 'Select Company'}
                </span>
              </span>
              <span style={{ fontSize: '12px' }}>{showCompanySelector ? '▲' : '▼'}</span>
            </div>
            {showCompanySelector && (
              <div style={baseStyles.companyDropdown}>
                {companies.map(company => (
                  <div
                    key={company.id}
                    style={baseStyles.companyOption}
                    onClick={() => handleCompanySelect(company)}
                    onMouseEnter={(e) => e.currentTarget.style.background = '#334155'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    {company.name}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Floating Toast Notification Container (Prevents page layout shifting) */}
        <div style={baseStyles.toastContainer}>
          {error && (
            <div style={{ ...baseStyles.alert, ...baseStyles.alertError }}>
              ⚠️ {error}
            </div>
          )}
          {success && (
            <div style={{ ...baseStyles.alert, ...baseStyles.alertSuccess }}>
              ✅ {success}
            </div>
          )}
        </div>

        {/* Customer Details Entry (outside the bill sheet) */}
        <div
          className="no-print"
          style={{
            marginBottom: '20px',
            padding: '16px',
            backgroundColor: '#0f172a',
            borderRadius: '10px',
            border: '1px solid #334155',
          }}
        >
          <div style={{ color: '#f8fafc', fontSize: '14px', fontWeight: '600', marginBottom: '12px' }}>
            👤 Customer Details
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <select
              style={{
                width: '100%',
                padding: '9px 10px',
                borderRadius: '6px',
                border: '1px solid #334155',
                backgroundColor: '#1e293b',
                color: '#f8fafc',
                fontSize: '13px',
                boxSizing: 'border-box',
              }}
              value={customerType}
              onChange={(e) => {
                setCustomerType(e.target.value);
                setManualDiscount(false);
              }}
            >
              <option value="external">👤 External Customer</option>
              <option value="internal">🏢 Internal (Staff)</option>
            </select>

            <input
              type="text"
              style={{
                width: '100%',
                padding: '9px 10px',
                borderRadius: '6px',
                border: '1px solid #334155',
                backgroundColor: '#1e293b',
                color: '#f8fafc',
                fontSize: '13px',
                boxSizing: 'border-box',
              }}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer Name"
            />

            <input
              type="text"
              style={{
                width: '100%',
                padding: '9px 10px',
                borderRadius: '6px',
                border: `1px solid ${fetchingCustomer ? '#3b82f6' : '#334155'}`,
                backgroundColor: '#1e293b',
                color: '#f8fafc',
                fontSize: '13px',
                boxSizing: 'border-box',
              }}
              value={customerPhone}
              onChange={handlePhoneChange}
              placeholder={fetchingCustomer ? "Searching..." : "Phone Number"}
              maxLength="10"
            />

            <input
              type="email"
              style={{
                width: '100%',
                padding: '9px 10px',
                borderRadius: '6px',
                border: '1px solid #334155',
                backgroundColor: '#1e293b',
                color: '#f8fafc',
                fontSize: '13px',
                boxSizing: 'border-box',
              }}
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="Email Address"
            />

            <input
              type="text"
              style={{
                width: '100%',
                padding: '9px 10px',
                borderRadius: '6px',
                border: '1px solid #334155',
                backgroundColor: '#1e293b',
                color: '#f8fafc',
                fontSize: '13px',
                boxSizing: 'border-box',
              }}
              value={customerAddress}
              onChange={(e) => setCustomerAddress(e.target.value)}
              placeholder="Address"
            />

            <input
              type="text"
              style={{
                width: '100%',
                padding: '9px 10px',
                borderRadius: '6px',
                border: '1px solid #334155',
                backgroundColor: '#1e293b',
                color: '#f8fafc',
                fontSize: '13px',
                boxSizing: 'border-box',
              }}
              value={customerGST}
              onChange={(e) => setCustomerGST(e.target.value)}
              placeholder="GST Number (if applicable)"
            />
          </div>
        </div>

        <div style={baseStyles.searchSection}>
          <div style={baseStyles.searchBox}>
            <label style={baseStyles.searchLabel}>🔍 Search Products:</label>
            <input
              type="text"
              style={baseStyles.searchInput}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Type product name, model, or type..."
              autoComplete="off"
              onFocus={(e) => {
                e.target.style.borderColor = '#60a5fa';
                if (searchQuery.trim().length >= 1) searchProducts();
              }}
              onBlur={(e) => e.target.style.borderColor = '#334155'}
            />
            {searchLoading && <div style={baseStyles.searchLoading}>Searching...</div>}

            {/* Search Dropdown Floating overlay directly under input */}
            {searchQuery.trim().length >= 1 && (
              <div style={baseStyles.searchResults}>
                {searchLoading ? (
                  <div style={{ padding: '14px', textAlign: 'center', color: '#60a5fa', fontSize: '13px' }}>
                    Searching products...
                  </div>
                ) : searchResults.length > 0 ? (
                  searchResults.map(product => (
                    <div
                      key={product.id}
                      style={baseStyles.searchResultItem}
                      onClick={() => addProductToBill(product)}
                      onMouseEnter={(e) => e.currentTarget.style.background = '#334155'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <div style={baseStyles.resultInfo}>
                        <div style={{ ...baseStyles.resultName, display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span>{product.name}</span>
                          {product.type && (
                            <span style={{
                              fontSize: '11px',
                              fontWeight: '600',
                              padding: '2px 7px',
                              borderRadius: '4px',
                              background: 'rgba(59, 130, 246, 0.18)',
                              color: '#93c5fd',
                              border: '1px solid rgba(59, 130, 246, 0.35)',
                            }}>
                              {product.type}
                            </span>
                          )}
                        </div>
                        <div style={baseStyles.resultDetails}>
                          {product.type ? `Type: ${product.type} | ` : ''}
                          {product.model ? `${product.model} | ` : ''}
                          Stock: <span style={{ color: product.quantity > 0 ? '#34d399' : '#f87171', fontWeight: 'bold' }}>{product.quantity}</span>
                          {(product.discPercent > 0 || product.unitDiscAmt > 0) && (
                            <span style={{ color: '#fbbf24', marginLeft: '6px' }}>
                              | Disc: {product.discPercent}% (₹{(product.unitDiscAmt ?? ((product.sellPrice * product.discPercent) / 100)).toFixed(2)}/unit)
                            </span>
                          )}
                        </div>
                      </div>
                      <div style={baseStyles.resultPrice}>₹{product.sellPrice}</div>
                    </div>
                  ))
                ) : (
                  <div style={{ padding: '14px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
                    No products found matching "{searchQuery}"
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={baseStyles.barcodeInput}>
            <input
              type="text"
              style={baseStyles.barcodeField}
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              onKeyPress={handleBarcodeKeyPress}
              placeholder="📱 Scan barcode..."
              onFocus={(e) => e.target.style.borderColor = '#34d399'}
              onBlur={(e) => e.target.style.borderColor = '#334155'}
            />
            <button
              style={{
                ...baseStyles.barcodeButton,
                ...(loading ? baseStyles.barcodeButtonDisabled : {})
              }}
              onClick={getProductByBarcode}
              disabled={loading}
            >
              {loading ? 'Adding...' : 'Add'}
            </button>
          </div>
        </div>

        <div style={baseStyles.selectedProducts}>
          <h3 style={baseStyles.selectedProductsTitle}>
            🛒 Current Bill Items ({activeProducts.length} active / {selectedProducts.length} total)
          </h3>
          <div style={baseStyles.selectedItemsList}>
            {selectedProducts.length === 0 ? (
              <p style={baseStyles.noItems}>No items added yet. Search or scan products to add.</p>
            ) : (
              selectedProducts.map(product => (
                <div
                  key={product.id}
                  style={baseStyles.selectedItem}
                >
                  <div style={baseStyles.itemInfo}>
                    <span style={baseStyles.itemName}>{product.name}</span>
                    <span style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
                      {product.type ? `Type: ${product.type} • ` : ''}
                      {product.model ? `${product.model} • ` : ''}
                      Stock: {product.maxQuantity}
                    </span>
                    {((product.discPercent || 0) > 0 || (product.discAmt || 0) > 0) && (
                      <span style={{ fontSize: '11px', color: '#fbbf24', marginTop: '2px' }}>
                        Disc: {product.discPercent || 0}% (-₹{(product.discAmt || 0).toFixed(2)})
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span style={{ color: '#94a3b8', fontSize: '12px', fontWeight: '600' }}>₹</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={product.sellPrice}
                      onChange={(e) => updatePrice(product.id, e.target.value)}
                      onBlur={() => normalizePriceOnBlur(product.id)}
                      title="Edit unit price manually"
                      style={{
                        width: '78px',
                        padding: '5px 7px',
                        background: '#0f172a',
                        color: '#f8fafc',
                        border: '1px solid #475569',
                        borderRadius: '6px',
                        fontSize: '13px',
                        fontWeight: '600',
                        textAlign: 'right',
                        outline: 'none',
                      }}
                    />
                  </div>

                  {/* Clean Modern Quantity Stepper without legacy spinners or badges */}
                  <div style={baseStyles.qtyStepper}>
                    <button
                      type="button"
                      style={baseStyles.qtyBtnMinus}
                      onClick={() => {
                        if (product.quantity <= 1) {
                          removeProduct(product.id);
                        } else {
                          updateQuantity(product.id, product.quantity - 1);
                        }
                      }}
                      title={product.quantity <= 1 ? "Remove item" : "Decrease quantity"}
                    >
                      −
                    </button>
                    <span style={baseStyles.qtyValue}>{product.quantity}</span>
                    <button
                      type="button"
                      style={{
                        ...baseStyles.qtyBtnPlus,
                        opacity: product.quantity >= product.maxQuantity ? 0.4 : 1,
                        cursor: product.quantity >= product.maxQuantity ? 'not-allowed' : 'pointer'
                      }}
                      onClick={() => updateQuantity(product.id, Math.min(product.maxQuantity, product.quantity + 1))}
                      disabled={product.quantity >= product.maxQuantity}
                      title="Increase quantity"
                    >
                      +
                    </button>
                  </div>

                  <div style={baseStyles.itemTotal}>₹{product.total.toFixed(2)}</div>
                  <button
                    type="button"
                    style={baseStyles.removeBtn}
                    onClick={() => removeProduct(product.id)}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'linear-gradient(135deg, #f43f5e, #e11d48)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'linear-gradient(135deg, #ef4444, #dc2626)'}
                    title="Remove item"
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </div>
          {selectedProducts.length > 0 && (
            <p style={{ fontSize: '11px', color: '#666', marginTop: '10px', textAlign: 'center' }}>
              💡 Set quantity to 0 to keep item in list (will not be billed)
            </p>
          )}
        </div>
      </div>

      {/* Right Panel - A4 Bill */}
      <div style={baseStyles.billPanel} className="no-print">
        <div style={baseStyles.billContainer}>
          <div
            style={baseStyles.billPaper}
            id="billPaper"
            ref={billPaperRef}
          >
            {/* Estimate Bill Title */}
            <div style={{ textAlign: 'center', fontWeight: 'bold', fontSize: '12px', marginBottom: '4px', fontFamily: "'Times New Roman', Georgia, serif", color: '#000' }}>
              Estimate Bill
            </div>

            {/* Main Estimate Bill Bordered Frame (matches aquabill.jpeg) */}
            <div style={{ border: '1.5px solid #000', color: '#000', fontFamily: "'Times New Roman', Georgia, serif" }}>
              {/* Header Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', borderBottom: '1.5px solid #000' }}>
                <div style={{ padding: '6px 8px', display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  <img
                    src="/lucky-aquarium-logo.jpg"
                    alt="Lucky Aquarium Logo"
                    style={{ width: '42px', height: '40px', objectFit: 'contain', borderRadius: '4px', flexShrink: 0 }}
                  />
                  <div>
                    <div style={{ fontFamily: 'Arial, Helvetica, sans-serif', fontSize: '14px', fontWeight: '700', textTransform: 'uppercase', marginBottom: '3px', lineHeight: 1.15 }}>
                      {shopDetails.name}
                    </div>
                    {shopDetails.address && <div style={{ fontSize: '9px', fontWeight: '700' }}>{shopDetails.address}</div>}
                    {shopDetails.city && <div style={{ fontSize: '9px', fontWeight: '700' }}>{shopDetails.city}</div>}
                    {shopDetails.phone && <div style={{ fontSize: '9px', fontWeight: '700' }}>Phone : {shopDetails.phone}</div>}
                    {shopDetails.gst && <div style={{ fontSize: '9px', fontWeight: '700' }}>GST : {shopDetails.gst}</div>}
                  </div>
                </div>

                <div style={{ padding: '6px 8px', fontSize: '9.5px', lineHeight: 1.35 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '4px', marginBottom: '3px' }}>
                    <span><strong>INV.No:</strong> {billNumber}</span>
                    <span><strong>Date:</strong> {currentDate}</span>
                  </div>
                  <div>{due > 0 ? 'CREDIT' : paymentMethod.toUpperCase()}</div>
                  <div style={{ fontWeight: '700', textTransform: 'uppercase' }}>{customerName}</div>
                  {(customerAddress || customerPhone) && (
                    <div>{[customerAddress, customerPhone].filter(Boolean).join('-')}</div>
                  )}
                  {customerGST && <div>GST: {customerGST}</div>}
                </div>
              </div>

              {(vehicleName || vehicleNumber) && (
                <div style={{ padding: '3px 8px', borderBottom: '1px solid #000', fontSize: '9px' }}>
                  {vehicleName && <span><strong>Vehicle:</strong> {vehicleName}</span>}
                  {vehicleName && vehicleNumber && ' | '}
                  {vehicleNumber && <span><strong>Reg No:</strong> {vehicleNumber}</span>}
                </div>
              )}

              {/* 9-Column Items Table */}
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: '8.8px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1.5px solid #000' }}>
                      <th style={{ width: '6%', padding: '3px 2px', borderRight: '1px solid #000', textAlign: 'center' }}>Sno.</th>
                      <th style={{ width: '31%', padding: '3px 3px', borderRight: '1px solid #000', textAlign: 'left' }}>Description of Goods.</th>
                      <th style={{ width: '7%', padding: '3px 2px', borderRight: '1px solid #000', textAlign: 'right' }}>Qty</th>
                      <th style={{ width: '11%', padding: '3px 2px', borderRight: '1px solid #000', textAlign: 'right' }}>Rate.</th>
                      <th style={{ width: '7%', padding: '3px 2px', borderRight: '1px solid #000', textAlign: 'center' }}>Per</th>
                      <th style={{ width: '11%', padding: '3px 2px', borderRight: '1px solid #000', textAlign: 'right' }}>Total</th>
                      <th style={{ width: '8%', padding: '3px 2px', borderRight: '1px solid #000', textAlign: 'right' }}>Disc%</th>
                      <th style={{ width: '8%', padding: '3px 2px', borderRight: '1px solid #000', textAlign: 'right' }}>DiscAmt</th>
                      <th style={{ width: '11%', padding: '3px 2px', textAlign: 'right' }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeProducts.length === 0 ? (
                      <tr>
                        <td colSpan="9" style={{ textAlign: 'center', padding: '18px 4px', color: '#64748b' }}>
                          --- No items in bill ---
                        </td>
                      </tr>
                    ) : (
                      activeProducts.map((product, idx) => {
                        const rate = parseFloat(product.sellPrice) || 0;
                        const gross = rate * (parseInt(product.quantity, 10) || 0);
                        return (
                          <tr key={product.id}>
                            <td style={{ padding: '2.5px 2px', borderRight: '1px solid #000', textAlign: 'center' }}>{idx + 1}</td>
                            <td style={{ padding: '2.5px 3px', borderRight: '1px solid #000', textAlign: 'left', wordBreak: 'break-word' }}>
                              {product.name}{product.model ? ` (${product.model})` : ''}
                            </td>
                            <td style={{ padding: '2.5px 2px', borderRight: '1px solid #000', textAlign: 'right' }}>{product.quantity}</td>
                            <td style={{ padding: '2.5px 2px', borderRight: '1px solid #000', textAlign: 'right' }}>{rate.toFixed(2)}</td>
                            <td style={{ padding: '2.5px 2px', borderRight: '1px solid #000', textAlign: 'center' }}>{product.per || 'Nos'}</td>
                            <td style={{ padding: '2.5px 2px', borderRight: '1px solid #000', textAlign: 'right' }}>{gross.toFixed(2)}</td>
                            <td style={{ padding: '2.5px 2px', borderRight: '1px solid #000', textAlign: 'right' }}>{(product.discPercent || 0).toFixed(2)}</td>
                            <td style={{ padding: '2.5px 2px', borderRight: '1px solid #000', textAlign: 'right' }}>{(product.discAmt || 0).toFixed(2)}</td>
                            <td style={{ padding: '2.5px 2px', textAlign: 'right', fontWeight: '700' }}>{product.total.toFixed(2)}</td>
                          </tr>
                        );
                      })
                    )}
                    {/* Tall spacer row keeping vertical column lines like aquabill.jpeg */}
                    <tr style={{ height: '70px' }}>
                      <td style={{ borderRight: '1px solid #000' }} />
                      <td style={{ borderRight: '1px solid #000' }} />
                      <td style={{ borderRight: '1px solid #000' }} />
                      <td style={{ borderRight: '1px solid #000' }} />
                      <td style={{ borderRight: '1px solid #000' }} />
                      <td style={{ borderRight: '1px solid #000' }} />
                      <td style={{ borderRight: '1px solid #000' }} />
                      <td style={{ borderRight: '1px solid #000' }} />
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Net Amount Bar */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '16px', padding: '5px 8px', borderTop: '1.5px solid #000', borderBottom: '1px solid #000', fontSize: '10.5px', fontWeight: '700' }}>
                <span>P.Disc: {(productDiscountTotal + discountAmount).toFixed(2)}</span>
                {taxAmount > 0 && <span>Tax: {taxAmount.toFixed(2)}</span>}
                <span>NET AMOUNT: {total.toFixed(2)}</span>
              </div>

              {/* Amount in Words Bar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 8px', fontSize: '9.5px', gap: '8px' }}>
                <span style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
                  Rs. {numberToWords(total)} only
                </span>
                <span style={{ fontWeight: '700', whiteSpace: 'nowrap' }}>CR/DR NOTE-0</span>
              </div>
            </div>

            {/* Footer Ledger Block */}
            <div style={{ padding: '5px 2px 6px 2px', fontFamily: 'Arial, Helvetica, sans-serif', fontSize: '9.5px', color: '#000' }}>
              <div style={{ fontWeight: '700', marginBottom: '3px' }}>
                ** Goods once sold cannot be taken back or exchanged **
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <div>
                  <div>ESTIMATE AMT : &nbsp; <strong>{total.toFixed(2)}</strong></div>
                  <div>RECEIVED AMT : &nbsp; <strong>{paidAmount.toFixed(2)}</strong></div>
                  <div>{change > 0 ? 'CHANGE AMT' : 'TOTAL BALANCE'} : &nbsp; <strong>{(change > 0 ? change : due).toFixed(2)}</strong></div>
                </div>
                <div style={{ textAlign: 'right', fontSize: '8.5px', color: '#475569' }}>
                  {createdBy && <div>Bill created by: {createdBy}</div>}
                </div>
              </div>
            </div>

            {/* Discount Section - Interactive Controls (no-print) */}
            <div style={baseStyles.discountSection} className="no-print">
              <div
                style={baseStyles.discountHeader}
                onClick={() => setShowDiscountInput(!showDiscountInput)}
              >
                <span style={baseStyles.discountTitle}>
                  {manualDiscount ? '✏️ Manual Discount' : '💰 Default Discount'}
                </span>
                <span style={baseStyles.discountToggle}>
                  {showDiscountInput ? '▼' : '▶'}
                </span>
              </div>

              {showDiscountInput && (
                <div style={baseStyles.discountControls}>
                  <select
                    style={baseStyles.discountTypeSelect}
                    value={discountType}
                    onChange={(e) => handleDiscountTypeChange(e.target.value)}
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (₹)</option>
                  </select>

                  <input
                    type="number"
                    style={baseStyles.discountInput}
                    value={discount}
                    onChange={(e) => handleDiscountChange(e.target.value)}
                    min="0"
                    max={discountType === 'percentage' ? 100 : subtotal}
                    step={discountType === 'percentage' ? '1' : '0.01'}
                    placeholder={discountType === 'percentage' ? 'Enter %' : 'Enter amount'}
                  />
                </div>
              )}

              <div style={baseStyles.discountAmount}>
                Discount Amount: -₹{discountAmount.toFixed(2)}
                {!manualDiscount && customerType === 'internal' && (
                  <span style={{ fontSize: '8px', marginLeft: '5px', color: '#666' }}>
                    (Staff discount)
                  </span>
                )}
              </div>

              {manualDiscount && (
                <button
                  style={{
                    ...baseStyles.btn,
                    ...baseStyles.btnSecondary,
                    fontSize: '9px',
                    padding: '2px 5px',
                    marginTop: '5px',
                    width: '100%'
                  }}
                  onClick={resetDiscountToDefault}
                >
                  Reset to Default
                </button>
              )}
            </div>

            <div className="payment-section" style={baseStyles.paymentSection}>
              <div style={baseStyles.paymentRow}>
                <span>Payment Method:</span>
                <select
                  style={baseStyles.paymentSelect}
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="cash">💵 Cash</option>
                  <option value="card">💳 Card</option>
                  <option value="upi">📱 UPI</option>
                  <option value="cheque">📝 Cheque</option>
                  <option value="mixed">🔄 Mixed</option>
                </select>
              </div>

              {showPaymentDetails && (
                <div style={baseStyles.paymentDetails}>
                  {paymentMethod === 'cash' && (
                    <>
                      <div style={baseStyles.paymentRow}>
                        <span>Cash Received:</span>
                        <input
                          type="number"
                          style={baseStyles.paymentInput}
                          value={cashReceived}
                          onChange={(e) => handleCashPayment(e.target.value)}
                          min="0"
                          step="0.01"
                        />
                      </div>
                      <div style={baseStyles.paymentRow}>
                        <span>Change:</span>
                        <span style={dynamicStyles.changeAmount}>₹{change.toFixed(2)}</span>
                      </div>
                    </>
                  )}

                  {paymentMethod === 'card' && (
                    <>
                      <input
                        type="text"
                        style={baseStyles.paymentDetailsInput}
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        placeholder="Card Number (last 4 digits)"
                        maxLength="4"
                      />
                      <input
                        type="text"
                        style={baseStyles.paymentDetailsInput}
                        value={cardHolderName}
                        onChange={(e) => setCardHolderName(e.target.value)}
                        placeholder="Card Holder Name"
                      />
                      <input
                        type="text"
                        style={baseStyles.paymentDetailsInput}
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        placeholder="Transaction ID"
                      />
                    </>
                  )}

                  {paymentMethod === 'upi' && (
                    <>
                      <input
                        type="text"
                        style={baseStyles.paymentDetailsInput}
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="UPI ID"
                      />
                      <input
                        type="text"
                        style={baseStyles.paymentDetailsInput}
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        placeholder="Transaction ID"
                      />
                    </>
                  )}

                  {paymentMethod === 'cheque' && (
                    <>
                      <input
                        type="text"
                        style={baseStyles.paymentDetailsInput}
                        value={chequeNumber}
                        onChange={(e) => setChequeNumber(e.target.value)}
                        placeholder="Cheque Number"
                      />
                      <input
                        type="text"
                        style={baseStyles.paymentDetailsInput}
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="Bank Name"
                      />
                    </>
                  )}

                  {paymentMethod === 'mixed' && (
                    <div style={{ fontSize: '9px', color: '#666' }}>
                      <p>Mixed payment - Please enter details in POS</p>
                    </div>
                  )}
                </div>
              )}

              <div style={baseStyles.paymentRow}>
                <span>Paid Amount:</span>
                <input
                  type="number"
                  style={baseStyles.paymentInput}
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(parseFloat(e.target.value) || 0)}
                  min="0"
                  step="0.01"
                />
              </div>

              <div style={baseStyles.paymentRow}>
                <span>Payment Status:</span>
                <span style={{
                  color: paymentStatus === 'paid' ? '#28a745' :
                    paymentStatus === 'partial' ? '#ffc107' : '#dc3545',
                  fontWeight: 'bold'
                }}>
                  {paymentStatus.toUpperCase()}
                </span>
              </div>

              {due > 0 && paymentStatus !== 'pending' && (
                <div style={baseStyles.paymentRow}>
                  <span>Due Amount:</span>
                  <span>₹{due.toFixed(2)}</span>
                </div>
              )}

              <button
                style={{
                  ...baseStyles.btn,
                  ...baseStyles.btnSecondary,
                  width: '100%',
                  marginTop: '5px',
                  padding: '5px'
                }}
                onClick={handleExactPayment}
              >
                Exact Amount
              </button>
            </div>
          </div>

          <div style={baseStyles.actionButtons} className="no-print">
            <button
              style={{
                ...baseStyles.btn,
                ...baseStyles.btnPrimary,
                ...(loading || activeProducts.length === 0 ? baseStyles.btnDisabled : {})
              }}
              onClick={handlePrint}
              disabled={loading || activeProducts.length === 0}
            >
              {loading ? '⏳ Saving...' : '🖨️ Print'}
            </button>
            <button
              style={{
                ...baseStyles.btn,
                ...baseStyles.btnSuccess,
                ...(loading || activeProducts.length === 0 ? baseStyles.btnDisabled : {})
              }}
              onClick={handlePaymentComplete}
              disabled={loading || activeProducts.length === 0}
            >
              {loading ? '⏳ Saving...' : '💰 Pay & Download'}
            </button>
            <button
              style={{
                ...baseStyles.btn,
                ...baseStyles.btnInfo,
                ...(loading ? baseStyles.btnDisabled : {})
              }}
              onClick={handleNewBill}
              disabled={loading}
              title="Start a fresh bill"
            >
              🆕 New Bill
            </button>
            <button
              style={{
                ...baseStyles.btn,
                ...baseStyles.btnDanger,
                ...(loading ? baseStyles.btnDisabled : {})
              }}
              onClick={() => clearBill(true)}
              disabled={loading}
              title="Delete current draft bill"
            >
              🗑️ Delete Draft Bill
            </button>
          </div>

          {/* WhatsApp Share Button — Professional */}
          <div style={{ marginTop: '14px' }}>
            {/* Divider */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '10px',
            }}>
              <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.1)' }} />
              <span style={{ fontSize: '10px', color: '#64748b', letterSpacing: '1px', textTransform: 'uppercase', fontWeight: '600' }}>
                Share
              </span>
              <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.1)' }} />
            </div>

            <button
              onClick={handleWhatsAppShare}
              disabled={loading}
              onMouseEnter={(e) => {
                if (activeProducts.length > 0 && customerPhone && !loading) {
                  e.currentTarget.style.background = 'linear-gradient(135deg, #1ebe5d 0%, #0ea563 50%, #075E54 100%)';
                  e.currentTarget.style.boxShadow = '0 8px 24px rgba(37, 211, 102, 0.55)';
                  e.currentTarget.style.transform = 'translateY(-2px)';
                }
              }}
              onMouseLeave={(e) => {
                if (activeProducts.length > 0 && customerPhone && !loading) {
                  e.currentTarget.style.background = 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)';
                  e.currentTarget.style.boxShadow = '0 4px 16px rgba(37, 211, 102, 0.35)';
                  e.currentTarget.style.transform = 'translateY(0)';
                }
              }}
              title={
                !customerPhone
                  ? 'Enter customer phone number to send via WhatsApp'
                  : activeProducts.length === 0
                  ? 'Add items to the bill first'
                  : `Send bill to ${customerPhone} via WhatsApp`
              }
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                padding: '13px 16px',
                background: (activeProducts.length === 0 || !customerPhone || loading)
                  ? 'linear-gradient(135deg, #4a7a5a 0%, #3a6b4a 100%)'
                  : 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)',
                color: 'white',
                border: 'none',
                borderRadius: '10px',
                cursor: (activeProducts.length === 0 || !customerPhone || loading) ? 'not-allowed' : 'pointer',
                fontFamily: "'Inter', -apple-system, sans-serif",
                boxShadow: (activeProducts.length > 0 && customerPhone && !loading)
                  ? '0 4px 16px rgba(37, 211, 102, 0.35)'
                  : 'none',
                transition: 'all 0.25s ease',
                opacity: loading ? 0.75 : 1,
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              {/* Left: Icon + Text */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                {/* WhatsApp Icon circle */}
                <div style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.18)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="white">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                  </svg>
                </div>

                {/* Text block */}
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: '13px', fontWeight: '700', letterSpacing: '0.2px', lineHeight: 1.3 }}>
                    {loading ? 'Saving Bill...' : 'Send via WhatsApp'}
                  </div>
                  <div style={{ fontSize: '11px', fontWeight: '400', opacity: 0.85, marginTop: '2px', letterSpacing: '0.1px' }}>
                    {loading
                      ? 'Please wait...'
                      : !customerPhone
                      ? 'Enter phone number to enable'
                      : activeProducts.length === 0
                      ? 'Add items to the bill first'
                      : `To: +91 ${customerPhone}`
                    }
                  </div>
                </div>
              </div>

              {/* Right: Arrow icon */}
              <div style={{
                width: '28px',
                height: '28px',
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="2" x2="11" y2="13"/>
                  <polygon points="22 2 15 22 11 13 2 9 22 2"/>
                </svg>
              </div>
            </button>

            {/* Bill saved badge */}
            {billSaved && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                marginTop: '8px',
                fontSize: '11px',
                color: '#34d399',
                fontWeight: '600',
              }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
                Bill saved to database
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Hidden download link */}
      <a ref={downloadLinkRef} style={baseStyles.downloadLink}></a>
    </div>
  );
};

export default Bill;