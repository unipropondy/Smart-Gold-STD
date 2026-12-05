import { ThemedText } from '@/components/themed-text';
import { API_BASE_URL } from '@/constants/api';
import { getStandardReportCss, renderStandardReportFooter, renderStandardReportHeader } from '@/utils/standardPrintReport';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const API_URL = `${API_BASE_URL}`;

const getLoggedInUser = async () => {
  let uid = '';
  let uname = '';

  // Check web localStorage / sessionStorage first
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      uid = window.localStorage.getItem('userId') || window.localStorage.getItem('userCode') || '';
      uname = window.localStorage.getItem('userName') || '';
      if (!uid) {
        const uStr = window.localStorage.getItem('user');
        if (uStr) {
          const uObj = JSON.parse(uStr);
          uid = uObj.userCode || uObj.userId || uObj.userName || '';
          uname = uObj.userName || '';
        }
      }
      if (!uid) {
        uid = window.sessionStorage.getItem('userId') || window.sessionStorage.getItem('userCode') || '';
        uname = window.sessionStorage.getItem('userName') || '';
      }
    } catch (_) { }
  }

  // Fallback to AsyncStorage
  if (!uid) {
    try {
      uid = (await AsyncStorage.getItem('userId')) || (await AsyncStorage.getItem('userCode')) || '';
      uname = (await AsyncStorage.getItem('userName')) || '';
      if (!uid) {
        const uStr = await AsyncStorage.getItem('user');
        if (uStr) {
          const uObj = JSON.parse(uStr);
          uid = uObj.userCode || uObj.userId || uObj.userName || '';
          uname = uObj.userName || '';
        }
      }
    } catch (_) { }
  }

  return { userId: uid || 'ADMIN', userName: uname || 'ADMIN' };
};

export default function PosScreen() {
  const router = useRouter();
  const searchParams = useLocalSearchParams();

  // ===== CUSTOM CHECKBOX & RADIO =====
  const Checkbox = ({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) => (
    <TouchableOpacity style={styles.radioContainer} onPress={onPress} activeOpacity={0.7}>
      <View style={[styles.checkboxSquare, selected && styles.checkboxSquareSelected]}>
        {selected && <Ionicons name="checkmark" size={13} color="#FFFFFF" />}
      </View>
      <ThemedText style={styles.radioLabel}>{label}</ThemedText>
    </TouchableOpacity>
  );

  const RadioButton = ({ label, selected, onPress, disabled }: { label: string; selected: boolean; onPress: () => void; disabled?: boolean }) => (
    <TouchableOpacity
      style={[styles.radioContainer, disabled && { opacity: 0.5 }]}
      onPress={disabled ? undefined : onPress}
      activeOpacity={disabled ? 1 : 0.7}
      disabled={disabled}
    >
      <View style={[styles.radioCircle, selected && styles.radioCircleSelected]}>
        {selected && <View style={styles.radioInner} />}
      </View>
      <ThemedText style={styles.radioLabel}>{label}</ThemedText>
    </TouchableOpacity>
  );

  // ===== STATE =====
  const [headerState, setHeaderState] = useState({
    InvoiceNo: '',
    InvoiceDate: new Date().toISOString().split('T')[0],
    SalesManCode: '',
    CustomerCode: 'CASH',
    CustomerName: 'CASH CUSTOMER',
    CustomerAddress: '',
    PassportNo: '',
    CustomerType: 'N', // Normal
    MemberCode: '',
    TaxMode: 'Inclusive', // Inclusive, Exclusive, Zero Rated
    LocationCode: '',
    TerminalCode: '',
    Remarks: '',
    Advance: '',
    AdvDepositNo: '',
    TradeInSales: '',
    TradeInRefNo: '',
    FlexiAmount: '',
    FlexiBonus: '',
    SubscriptionID: '',
    eTRS: 'Not For eTRS',
    PrintMC: false,
    PrintImage: false,
  });

  const [details, setDetails] = useState<any[]>([]);
  const [currentDetail, setCurrentDetail] = useState<any>({
    InventoryCode: '',
    Description: '',
    Class: '',
    Weight: '',
    GoldLoss: '',
    CostPerGram: '',
    DailyClassRate: '',
    DailyRate: '',
    SMC: '',
    PCS: '1',
    TotalValue: '',
    GST: ''
  });

  const [paymentState, setPaymentState] = useState({
    PaymentType: 'Cash Sales',
    TradeIn: false,
    TotalQty: '0',
    TotalSalesAmt: '0',
    NetDiscount: '0',
    NetValue: '0',
    Tax: '0',
    GrandTotal: '0',
    ReturnAmt: '0',
    PayMode: 'Cash',
  });

  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ visible: boolean; message: string; type: 'success' | 'error' | 'info' }>({
    visible: false,
    message: '',
    type: 'success'
  });
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [classRates, setClassRates] = useState<any[]>([]);
  const [auditStats, setAuditStats] = useState<any>({
    LocationCode: '',
    TerminalCode: '',
    NextInvoiceNo: '',
    LastSalesMan: '0',
    LastBillNo: '0',
    LastBillAmount: '0.00'
  });

  // Password Verification State
  const [passwordModalVisible, setPasswordModalVisible] = useState(true);
  const [salesmanPassword, setSalesmanPassword] = useState('');
  const [verifyingPassword, setVerifyingPassword] = useState(false);

  // Cost / Total Value Super Admin Password Modal State (pnlCostAdminPwd in frmGPOS.vb)
  const [costAdminModalVisible, setCostAdminModalVisible] = useState(false);
  const [costAdminPassword, setCostAdminPassword] = useState('');
  const [verifyingCostAdmin, setVerifyingCostAdmin] = useState(false);
  const [originalTotalValue, setOriginalTotalValue] = useState('');
  const [isTotalValueModified, setIsTotalValueModified] = useState(false);
  const [costAdminAuthorized, setCostAdminAuthorized] = useState(false);

  // Line-Entry Field Refs for Enter Key Navigation (frmGPOS.vb sequence)
  const inventoryCodeRef = useRef<TextInput>(null);
  const weightRef = useRef<TextInput>(null);
  const goldLossRef = useRef<TextInput>(null);
  const costPerGramRef = useRef<TextInput>(null);
  const pcsRef = useRef<TextInput>(null);
  const smcRef = useRef<TextInput>(null);
  const totalValueRef = useRef<TextInput>(null);
  const costAdminPasswordRef = useRef<TextInput>(null);

  const focusField = (ref: React.RefObject<TextInput | null>) => {
    setTimeout(() => {
      ref.current?.focus();
    }, 30);
  };

  // Reprint Modal State (PnlReprint in VB: txtRePrintBillNo, btnReprintOK, btnReprintCancel)
  const [reprintModalVisible, setReprintModalVisible] = useState(false);
  const [reprintBillNo, setReprintBillNo] = useState('');

  // Save & Print Confirmation State (MsgBox: "Do you want to print ?")
  const [printConfirmInvoiceNo, setPrintConfirmInvoiceNo] = useState<string | null>(null);

  // Cancellation Modal Confirmation State
  const [cancelModalVisible, setCancelModalVisible] = useState(false);

  // Net Total / Net Discount Modal State (PnlNetAmount in frmGPOS.vb)
  const [netTotalModalVisible, setNetTotalModalVisible] = useState(false);
  const [netAmountInput, setNetAmountInput] = useState('');
  const [netDiscountPercInput, setNetDiscountPercInput] = useState('');

  const verifySalesmanPassword = async () => {
    if (!salesmanPassword) {
      showToast('Validation Error: Please enter a password', 'error');
      return;
    }
    setVerifyingPassword(true);
    try {
      const response = await fetch(`${API_URL}/salesreturn/verifypassword`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: salesmanPassword })
      });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        showToast('Server error: Please restart the backend server to enable Super Admin verification.', 'error');
        focusField(costAdminPasswordRef);
        return;
      }
      const data = await response.json();
      if (data.success) {
        const smCode = data.salesman.SalesManName || data.salesman.SalesManCode;
        updateHeader('SalesManCode', smCode);
        try {
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.sessionStorage.setItem('pos_authenticated_salesman', smCode);
          } else {
            await AsyncStorage.setItem('pos_authenticated_salesman', smCode);
          }
        } catch (_) { }
        setPasswordModalVisible(false);
        setTimeout(() => {
          inventoryCodeRef.current?.focus();
        }, 150);
      } else {
        showToast(data.message || 'Invalid password', 'error');
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setVerifyingPassword(false);
    }
  };

  // Focus Inventory Code automatically once SalesMan Password modal closes
  useEffect(() => {
    if (!passwordModalVisible && headerState.SalesManCode) {
      const t = setTimeout(() => {
        inventoryCodeRef.current?.focus();
      }, 300);
      return () => clearTimeout(t);
    }
  }, [passwordModalVisible, headerState.SalesManCode]);

  const openCostAdminModal = () => {
    setCostAdminPassword('');
    setCostAdminModalVisible(true);
    focusField(costAdminPasswordRef);
  };

  const cancelCostAdminVerification = () => {
    setCostAdminModalVisible(false);
    setCostAdminPassword('');
    setIsTotalValueModified(false);
    setCostAdminAuthorized(false);
    if (originalTotalValue !== '') {
      updateDetail('TotalValue', originalTotalValue);
    }
    focusField(totalValueRef);
  };

  const verifyCostAdminPassword = async () => {
    if (!costAdminPassword.trim()) {
      showToast('Enter the Password', 'error');
      focusField(costAdminPasswordRef);
      return;
    }
    setVerifyingCostAdmin(true);
    try {
      const response = await fetch(`${API_URL}/pos/verify-cost-admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: costAdminPassword.trim(),
          totalValue: parseFloat(currentDetail.TotalValue || '0'),
          purMC: parseFloat(currentDetail.PMC || '0'),
          classSalesType: currentDetail.ClassSalesType || '',
          categoryCode: currentDetail.CategoryCode || '',
          weight: parseFloat(currentDetail.Weight || '0'),
          costPerGram: parseFloat(currentDetail.CostPerGram || '0'),
          smc: parseFloat(currentDetail.SMC || '0'),
          salesType: parseFloat(currentDetail.SalesType || '0'),
        }),
      });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        showToast('Server error: Please restart the backend server to enable Super Admin verification.', 'error');
        focusField(costAdminPasswordRef);
        return;
      }
      const data = await response.json();
      if (data.success) {
        setCostAdminModalVisible(false);
        setCostAdminPassword('');
        setCostAdminAuthorized(true);
        setIsTotalValueModified(false);
        setOriginalTotalValue('');
        addItem(true);
      } else {
        showToast(data.message || 'SalesMan Has No Rights to do Change Cost!', 'error');
        setCostAdminPassword('');
        focusField(costAdminPasswordRef);
      }
    } catch (err: any) {
      showToast(err?.message || 'Verification failed', 'error');
      focusField(costAdminPasswordRef);
    } finally {
      setVerifyingCostAdmin(false);
    }
  };

  // Restore authenticated SalesMan session when returning from successful payment
  useEffect(() => {
    if (searchParams?.paymentSuccess === 'true') {
      (async () => {
        try {
          let savedSm = '';
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            savedSm = window.sessionStorage.getItem('pos_authenticated_salesman') || '';
          } else {
            savedSm = (await AsyncStorage.getItem('pos_authenticated_salesman')) || '';
          }
          if (savedSm) {
            updateHeader('SalesManCode', savedSm);
            setPasswordModalVisible(false);
            focusField(inventoryCodeRef);
          }
        } catch (_) { }
      })();
    }
  }, [searchParams?.paymentSuccess]);

  const fetchAuditStats = () => {
    fetch(`${API_URL}/pos/audit/stats`)
      .then(res => res.json())
      .then(json => {
        if (json.success && json.data) {
          const stats = json.data;
          const loc = stats.LocationCode || 'HQ';

          // Format LastBillNo with LocationCode (e.g. HQ01000143)
          if (stats.LastBillNo && stats.LastBillNo !== '0') {
            const billStr = String(stats.LastBillNo).trim();
            if (!billStr.startsWith(loc)) {
              const numOnly = billStr.replace(/\D/g, '');
              stats.LastBillNo = `${loc}${(numOnly || '0').padStart(8, '0')}`;
            }
          }

          // Format NextInvoiceNo with LocationCode (e.g. HQ01000144)
          if (stats.NextInvoiceNo) {
            const strVal = String(stats.NextInvoiceNo).trim();
            if (!strVal.startsWith(loc)) {
              const numOnly = strVal.replace(/\D/g, '');
              stats.NextInvoiceNo = `${loc}${(numOnly || '1').padStart(8, '0')}`;
            }
          }

          // Ensure NextInvoiceNo is greater than LastBillNo if they match
          if (stats.LastBillNo && stats.NextInvoiceNo && stats.NextInvoiceNo === stats.LastBillNo) {
            const lastNum = parseInt(stats.LastBillNo.slice(loc.length).replace(/\D/g, ''), 10) || 0;
            stats.NextInvoiceNo = `${loc}${String(lastNum + 1).padStart(8, '0')}`;
          }

          setAuditStats(stats);
          if (stats.LocationCode && !headerState.LocationCode) {
            updateHeader('LocationCode', stats.LocationCode);
          }
          if (stats.TerminalCode && !headerState.TerminalCode) {
            updateHeader('TerminalCode', stats.TerminalCode);
          }
          if (stats.NextInvoiceNo && !headerState.InvoiceNo) {
            updateHeader('InvoiceNo', stats.NextInvoiceNo);
          }
        }
      })
      .catch(e => console.log('Error fetching audit stats', e));
  };

  // Fetch Class Rates and Initial Data on load
  useEffect(() => {
    fetch(`${API_URL}/pos/lov/market-rates`)
      .then(res => res.json())
      .then(json => {
        if (json.success) setClassRates(json.data);
      })
      .catch(e => console.log('Error fetching market rates', e));

    fetchAuditStats();
  }, []);

  // Listen for returning from Payment Mode screen with paymentSuccess
  useEffect(() => {
    if (searchParams.paymentSuccess === 'true') {
      const inv = (searchParams.savedInvoiceNo as string) || '';
      showToast(`Invoice ${inv ? inv + ' ' : ''}saved and payment completed successfully!`, 'success');
      clearForm();
      fetchAuditStats();
      // Replace URL without payment params to prevent re-triggering
      router.setParams({ paymentSuccess: '', savedInvoiceNo: '', savedCustomerCode: '' });
    }
  }, [searchParams.paymentSuccess]);

  // Auto-map TerminalCode & LocationCode from LocalStorage/AsyncStorage on mount
  useEffect(() => {
    const loadTerminalFromStorage = async () => {
      let tCode = '';
      let lCode = '';
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        try {
          const tStr = window.localStorage.getItem('terminalConfig');
          if (tStr) {
            const tObj = JSON.parse(tStr);
            tCode = tObj.TerminalCode || tObj.terminalCode || '';
            lCode = tObj.LocationCode || tObj.locationCode || '';
          }
          if (!tCode) tCode = window.localStorage.getItem('TerminalCode') || '';
          if (!lCode) lCode = window.localStorage.getItem('LocationCode') || '';
        } catch (_) { }
      }
      if (!tCode) {
        try {
          const tStr = await AsyncStorage.getItem('@terminal_config');
          if (tStr) {
            const tObj = JSON.parse(tStr);
            tCode = tObj.TerminalCode || tObj.terminalCode || '';
            lCode = tObj.LocationCode || tObj.locationCode || '';
          }
          if (!tCode) tCode = (await AsyncStorage.getItem('@terminal_code')) || '';
          if (!lCode) lCode = (await AsyncStorage.getItem('@terminal_location')) || '';
        } catch (_) { }
      }
      if (tCode) {
        const trimmedCode = tCode.trim();
        setHeaderState(prev => ({
          ...prev,
          TerminalCode: prev.TerminalCode || trimmedCode,
          LocationCode: prev.LocationCode || lCode.trim(),
        }));
      }
    };
    loadTerminalFromStorage();
  }, []);

  // Line Totals calculations matching pos.txt txtSMC_LostFocus / txtGoldLoss_LostFocus
  useEffect(() => {
    const weight = parseFloat(currentDetail.Weight) || 0;
    const goldLoss = parseFloat(currentDetail.GoldLoss) || 0;
    const costPerGram = parseFloat(currentDetail.CostPerGram) || 0;
    const smc = parseFloat(currentDetail.SMC) || 0;
    const pcs = parseFloat(currentDetail.PCS) || 1;

    let baseVal = 0;
    if (currentDetail.Class && currentDetail.Class.toUpperCase() === 'P') {
      baseVal = smc * pcs;
    } else {
      baseVal = (weight + goldLoss) * costPerGram + smc;
    }

    let gstAmt = 0;
    let finalTotalVal = baseVal;

    if (paymentState.TradeIn) {
      gstAmt = 0;
      finalTotalVal = baseVal;
    } else if (headerState.TaxMode === 'Exclusive') {
      gstAmt = Number((baseVal * 0.09).toFixed(2));
      finalTotalVal = Number((baseVal + gstAmt).toFixed(2));
    } else if (headerState.TaxMode === 'Inclusive') {
      gstAmt = Number(((baseVal * 9) / 109).toFixed(2));
      finalTotalVal = Number(baseVal.toFixed(2));
    } else {
      gstAmt = 0;
      finalTotalVal = baseVal;
    }

    const valStr = finalTotalVal.toFixed(2);
    const gstStr = gstAmt.toFixed(2);
    if (currentDetail.TotalValue !== valStr || currentDetail.GST !== gstStr) {
      setCurrentDetail((prev: any) => ({ ...prev, TotalValue: valStr, GST: gstStr }));
    }
  }, [currentDetail.Weight, currentDetail.GoldLoss, currentDetail.CostPerGram, currentDetail.SMC, currentDetail.PCS, currentDetail.Class, headerState.TaxMode, paymentState.TradeIn]);

  // Invoice Summary calculation matching subGetGSTAmount in pos.txt
  useEffect(() => {
    let sumQty = 0;
    let sumVal = 0;
    let sumGst = 0;
    details.forEach(d => {
      sumQty += (parseFloat(d.PCS) || 1);
      sumVal += (parseFloat(d.TotalValue) || 0);
      sumGst += (parseFloat(d.GST) || 0);
    });

    const netDiscount = parseFloat(paymentState.NetDiscount) || 0;
    const netValue = Math.max(0, sumVal - netDiscount);
    let finalTax = 0;
    let grandTotal = netValue;

    if (paymentState.TradeIn) {
      finalTax = 0;
      grandTotal = netValue;
    } else if (headerState.TaxMode === 'Exclusive') {
      finalTax = Number((netValue * 0.09).toFixed(2));
      grandTotal = Number((netValue + finalTax).toFixed(2));
    } else if (headerState.TaxMode === 'Inclusive') {
      finalTax = Number(((netValue * 9) / 109).toFixed(2));
      grandTotal = netValue;
    } else {
      finalTax = 0;
      grandTotal = netValue;
    }

    setPaymentState(prev => ({
      ...prev,
      TotalQty: sumQty.toString(),
      TotalSalesAmt: sumVal.toFixed(2),
      NetValue: netValue.toFixed(2),
      Tax: finalTax.toFixed(2),
      GrandTotal: grandTotal.toFixed(2)
    }));
  }, [details, paymentState.NetDiscount, headerState.TaxMode, paymentState.TradeIn]);

  // LOV State
  const [lovVisible, setLovVisible] = useState(false);
  const [lovTitle, setLovTitle] = useState('');
  const [lovData, setLovData] = useState<any[]>([]);
  const [filteredLovData, setFilteredLovData] = useState<any[]>([]);
  const [lovSearch, setLovSearch] = useState('');
  const [lovColumns, setLovColumns] = useState<string[]>([]);
  const [onLovSelect, setOnLovSelect] = useState<((item: any) => void) | null>(null);

  // Date Picker State
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [datePickerKey, setDatePickerKey] = useState('');
  const [currentMonth, setCurrentMonth] = useState(new Date());

  // Global POS Keyboard Shortcuts (Web) - capture phase + ref to avoid stale closures
  const shortcutHandlersRef = useRef({
    clearForm: () => {},
    fetchInventory: () => {},
    handleSave: () => {},
    handleRePrint: () => {},
    handleNetTotal: () => {},
    handleCancel: () => {},
    cancelCostAdminVerification: () => {},
  });

  useEffect(() => {
    shortcutHandlersRef.current = {
      clearForm,
      fetchInventory,
      handleSave,
      handleRePrint,
      handleNetTotal,
      handleCancel,
      cancelCostAdminVerification,
    };
  });

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const anyModalOpen =
        passwordModalVisible ||
        costAdminModalVisible ||
        lovVisible ||
        reprintModalVisible ||
        cancelModalVisible ||
        printConfirmInvoiceNo !== null;

      if (anyModalOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (costAdminModalVisible) shortcutHandlersRef.current.cancelCostAdminVerification();
          else if (lovVisible) setLovVisible(false);
          else if (reprintModalVisible) setReprintModalVisible(false);
          else if (cancelModalVisible) setCancelModalVisible(false);
          else if (printConfirmInvoiceNo !== null) setPrintConfirmInvoiceNo(null);
        }
        return;
      }

      if (e.key === 'F2') {
        e.preventDefault();
        e.stopPropagation();
        shortcutHandlersRef.current.clearForm();
      } else if (e.key === 'F3') {
        e.preventDefault();
        e.stopPropagation();
        shortcutHandlersRef.current.fetchInventory();
      } else if (e.key === 'F4') {
        e.preventDefault();
        e.stopPropagation();
        if (!loading) shortcutHandlersRef.current.handleSave();
      } else if (e.key === 'F5') {
        e.preventDefault();
        e.stopPropagation();
        if (!loading) shortcutHandlersRef.current.handleRePrint();
      } else if (e.key === 'F6') {
        e.preventDefault();
        e.stopPropagation();
        shortcutHandlersRef.current.handleNetTotal();
      } else if (e.key === 'F8') {
        e.preventDefault();
        e.stopPropagation();
        if (!loading) shortcutHandlersRef.current.handleCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [
    passwordModalVisible,
    costAdminModalVisible,
    lovVisible,
    reprintModalVisible,
    cancelModalVisible,
    printConfirmInvoiceNo,
    loading,
  ]);

  const openDatePicker = (key: string) => {
    setDatePickerKey(key);
    const currentVal = headerState[key as keyof typeof headerState];
    const parsed = new Date(currentVal as string);
    setCurrentMonth(isNaN(parsed.getTime()) ? new Date() : parsed);
    setDatePickerVisible(true);
  };

  const handleDateSelect = (day: number) => {
    const newDate = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
    const year = newDate.getFullYear();
    const month = String(newDate.getMonth() + 1).padStart(2, '0');
    const d = String(newDate.getDate()).padStart(2, '0');
    updateHeader(datePickerKey, `${year}-${month}-${d}`);
    setDatePickerVisible(false);
  };

  const renderCalendar = () => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const days = [];
    for (let i = 0; i < firstDay; i++) days.push(null);
    for (let i = 1; i <= daysInMonth; i++) days.push(i);

    return (
      <View style={styles.calendarContainer}>
        <View style={styles.calendarHeader}>
          <TouchableOpacity onPress={() => setCurrentMonth(new Date(year, month - 1, 1))}>
            <Ionicons name="chevron-back" size={20} color="#3B2D17" />
          </TouchableOpacity>
          <ThemedText style={styles.calendarTitle}>
            {currentMonth.toLocaleString('default', { month: 'long', year: 'numeric' })}
          </ThemedText>
          <TouchableOpacity onPress={() => setCurrentMonth(new Date(year, month + 1, 1))}>
            <Ionicons name="chevron-forward" size={20} color="#3B2D17" />
          </TouchableOpacity>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => (
            <ThemedText key={d} style={styles.calendarDayHeader}>
              {d}
            </ThemedText>
          ))}
          {days.map((d, i) => {
            const isSelected =
              !!d &&
              headerState[datePickerKey as keyof typeof headerState] ===
              `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            return (
              <TouchableOpacity
                key={i}
                style={[styles.calendarDayCell, isSelected ? styles.calendarDayCellActive : null]}
                onPress={() => d && handleDateSelect(d)}
                disabled={!d}
              >
                {d && (
                  <ThemedText style={[styles.calendarDayText, isSelected ? styles.calendarDayTextActive : null]}>
                    {d}
                  </ThemedText>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
        <TouchableOpacity style={{ marginTop: 12, alignItems: 'center' }} onPress={() => setDatePickerVisible(false)}>
          <ThemedText style={{ color: '#D93829', fontWeight: 'bold', fontSize: 13 }}>Cancel</ThemedText>
        </TouchableOpacity>
      </View>
    );
  };

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ visible: true, message, type });
    setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 3000);
  };

  const updateHeader = (key: string, value: any) => setHeaderState(prev => ({ ...prev, [key]: value }));
  const updateDetail = (key: string, value: any) => setCurrentDetail((prev: any) => ({ ...prev, [key]: value }));
  const updatePayment = (key: string, value: any) => setPaymentState(prev => ({ ...prev, [key]: value }));

  const fetchCustomers = async () => {
    try {
      const res = await fetch(`${API_URL}/pos/lov/customers`);
      const json = await res.json();
      if (json.success) {
        openLov('Select Customer', json.data, ['CustomerCode', 'CustomerName', 'CustomerType', 'Address1'], (item) => {
          updateHeader('CustomerCode', item.CustomerCode);
          updateHeader('CustomerName', item.CustomerName);
          updateHeader('CustomerAddress', item.Address1 || '');
          if (item.NricNo) updateHeader('PassportNo', item.NricNo);
          if (item.CustomerType) updateHeader('CustomerType', item.CustomerType);
        });
      } else {
        showToast("Failed to fetch customers", 'error');
      }
    } catch (e) {
      showToast("Error fetching customers", 'error');
    }
  };

  const handleCustomerCodeBlur = async () => {
    const rawCode = (headerState.CustomerCode || '').trim();
    if (!rawCode || rawCode.toUpperCase() === 'CASH') {
      updateHeader('CustomerCode', 'CASH');
      updateHeader('CustomerName', 'CASH CUSTOMER');
      return;
    }

    try {
      const res = await fetch(`${API_URL}/pos/lov/customerByCode?code=${encodeURIComponent(rawCode)}`);
      const json = await res.json();
      if (json.success && json.data) {
        const cust = json.data;
        updateHeader('CustomerCode', cust.CustomerCode);
        updateHeader('CustomerName', cust.CustomerName || '');
        updateHeader('CustomerAddress', cust.Address1 || '');
        if (cust.NricNo) updateHeader('PassportNo', cust.NricNo);
        if (cust.CustomerType) updateHeader('CustomerType', cust.CustomerType);
      } else {
        showToast("Customer Not Found", 'error');
        updateHeader('CustomerCode', 'CASH');
        updateHeader('CustomerName', 'CASH CUSTOMER');
      }
    } catch (e) {
      console.log('Error verifying customer code', e);
    }
  };

  const loadInventoryByCode = async (code: string) => {
    const cleanCode = (code || '').trim();
    if (!cleanCode) return;

    try {
      const res = await fetch(`${API_URL}/pos/inventoryDetail?InventoryCode=${encodeURIComponent(cleanCode)}${headerState.LocationCode ? `&LocationCode=${encodeURIComponent(headerState.LocationCode)}` : ''}`);
      let json: any = null;
      try {
        json = await res.json();
      } catch (parseErr) {
        json = null;
      }

      if (!res.ok || !json || !json.success) {
        const errorMsg = (json && json.message) || "Inventory Not Found ...";
        showToast(errorMsg, 'error');
        updateDetail('InventoryCode', '');
        updateDetail('Description', '');
        updateDetail('Class', '');
        updateDetail('Weight', '');
        updateDetail('CostPerGram', '');
        updateDetail('SMC', '');
        updateDetail('PCS', '1');
        updateDetail('GoldLoss', '');
        updateDetail('StoneWeight', '');
        updateDetail('TotalCost', '');
        updateDetail('DailyClassRate', '');
        updateDetail('QtyOnHand', '0');
        updateDetail('ClassSalesType', '');
        return;
      }

      const item = json.data;
      updateDetail('InventoryCode', item.InventoryCode);
      updateDetail('Description', item.Description || '');
      updateDetail('Class', item.ClassCode || '');
      updateDetail('ClassSalesType', item.ClassSalesType || '');
      updateDetail('QtyOnHand', String(item.QtyOnHand ?? '0'));

      const stoneWt = parseFloat(item.StoneWeight) || 0;
      let finalWeight = parseFloat(item.Weight) || 0;
      // If stone weight exists and not pure piece sales, deduct stone weight from gold weight
      if (stoneWt > 0 && (item.ClassSalesType || '').toUpperCase() !== 'P') {
        finalWeight = Math.max(0, finalWeight - stoneWt);
      }
      const dailyRateVal = item.DailyClassRate?.toString() || item.DailyRate?.toString() || item.ClassRate?.toString() || '0';
      const effectiveCostPerGram = (parseFloat(dailyRateVal) > 0)
        ? dailyRateVal
        : (item.CostPerGram ? item.CostPerGram.toString() : '0');

      updateDetail('Weight', String(finalWeight));
      updateDetail('StoneWeight', String(stoneWt));
      updateDetail('GoldLoss', item.GoldLoss?.toString() || '0');
      updateDetail('CostPerGram', effectiveCostPerGram);
      updateDetail('DailyClassRate', dailyRateVal);
      updateDetail('DailyRate', dailyRateVal);
      updateDetail('SMC', item.SMC?.toString() || '0');
      updateDetail('PMC', item.PMC?.toString() || '0');
      updateDetail('TotalCost', item.TotalCost?.toString() || '0');
      if (item.MCDiscount) {
        updateDetail('DetailDiscount', item.MCDiscount?.toString() || '0');
      }

      // PCS logic
      const isPieceOrAssorted = (item.ClassSalesType || '').toUpperCase() === 'P' || (item.ClassSalesType || '').toUpperCase() === 'B';
      if (isPieceOrAssorted) {
        updateDetail('PCS', (typeof item.PCS === 'number' && item.PCS > 0) ? item.PCS.toString() : '1');
      } else {
        updateDetail('PCS', '1');
      }

      const dailyRateNum = parseFloat(item.DailyClassRate || item.DailyRate || item.ClassRate || '0');
      if (dailyRateNum <= 0 && (item.ClassSalesType || '').toUpperCase() !== 'P') {
        showToast("Market Rate Not Found for this Class. Please set market rate!", 'error');
      }
      return { success: true, isPiece: (item.ClassSalesType || '').toUpperCase() === 'P' };
    } catch (e: any) {
      showToast(e?.message || "Inventory Not Found ...", 'error');
      return { success: false, isPiece: false };
    }
  };

  const handleInventoryCodeBlur = async (moveNext = false) => {
    if (currentDetail.InventoryCode && currentDetail.InventoryCode.trim()) {
      const res = await loadInventoryByCode(currentDetail.InventoryCode.trim());
      if (moveNext) {
        if (res?.success) {
          focusField(res.isPiece ? pcsRef : weightRef);
        } else {
          focusField(inventoryCodeRef);
        }
      }
    }
  };

  const fetchPayModes = async () => {
    try {
      const res = await fetch(`${API_URL}/pos/lov/paymodes`);
      const json = await res.json();
      if (json.success) {
        openLov('Select PayMode', json.data, ['PayMode', 'Description', 'Commission'], (item) => {
          updatePayment('PayMode', item.PayMode);
        });
      }
    } catch (e) {
      showToast("Error fetching paymodes", 'error');
    }
  };

  const fetchAdvDeposits = async () => {
    try {
      const res = await fetch(`${API_URL}/pos/lov/adv-deposits`);
      const json = await res.json();
      if (json.success) {
        openLov('Select Advance Deposit', json.data, ['DepositNo', 'CustomerCode', 'CustomerName', 'Amount'], (item) => {
          updateHeader('Advance', item.Amount?.toString() || '0');
          if (item.DepositNo) updateHeader('AdvDepositNo', item.DepositNo);
          if (item.CustomerCode) updateHeader('CustomerCode', item.CustomerCode);
          if (item.CustomerName) updateHeader('CustomerName', item.CustomerName);
        });
      }
    } catch (e) {
      showToast("Error fetching advance deposits", 'error');
    }
  };

  const fetchFlexiSubscriptions = async () => {
    try {
      const res = await fetch(`${API_URL}/pos/lov/flexi-subscriptions`);
      const json = await res.json();
      if (json.success && json.data.length > 0) {
        openLov('Select Flexi Subscription', json.data, ['SubscriptionId', 'CustomerName', 'TotalAmount', 'TotalBonus'], (item) => {
          updateHeader('FlexiAmount', item.TotalAmount?.toString() || '0');
          updateHeader('FlexiBonus', item.TotalBonus?.toString() || '0');
          if (item.SubscriptionId) updateHeader('SubscriptionID', item.SubscriptionId);
        });
      } else {
        showToast("No active Flexi Subscriptions found", 'info');
      }
    } catch (e) {
      showToast("Error fetching flexi subscriptions", 'error');
    }
  };

  const fetchSalesman = async () => {
    try {
      const res = await fetch(`${API_URL}/pos/lov/salesmen`);
      const json = await res.json();
      if (json.success) {
        openLov('Select Salesman', json.data, ['SalesManCode', 'SalesManName'], (item) => {
          updateHeader('SalesManCode', item.SalesManCode);
        });
      } else {
        showToast("Failed to fetch salesman", 'error');
      }
    } catch (e) {
      showToast("Error fetching salesman", 'error');
    }
  };

  const fetchInvoices = async () => {
    try {
      const res = await fetch(`${API_URL}/pos`);
      const json = await res.json();
      if (json.success) {
        openLov('Select Invoice', json.data, ['InvoiceNo', 'CustomerCode', 'CreateDate', 'NetTotal'], async (item) => {
          try {
            const detailRes = await fetch(`${API_URL}/pos/${item.InvoiceNo}`);
            const detailJson = await detailRes.json();
            if (detailJson.success) {
              const hdr = detailJson.header;
              let loadedTaxMode = 'Inclusive';
              if (hdr.GSTType === 'E') loadedTaxMode = 'Exclusive';
              else if (hdr.GSTType === 'Z') loadedTaxMode = 'Zero Rated';

              let loadedETRS = 'Not For eTRS';
              if (hdr.eTRSType === 'Y') loadedETRS = 'For eTRS';
              else if (hdr.eTRSType === 'E') loadedETRS = 'eTRS Eligible';

              setHeaderState(prev => ({
                ...prev,
                InvoiceNo: hdr.InvoiceNo,
                InvoiceDate: hdr.Date ? hdr.Date.split('T')[0] : (hdr.InvoiceDate ? hdr.InvoiceDate.split('T')[0] : prev.InvoiceDate),
                SalesManCode: hdr.SalesManCode || '',
                CustomerCode: hdr.CustomerCode || 'CASH',
                CustomerName: hdr.CustomerName || 'CASH CUSTOMER',
                CustomerAddress: hdr.Address1 || '',
                PassportNo: hdr.PassportNo || '',
                TaxMode: loadedTaxMode,
                eTRS: loadedETRS,
                LocationCode: hdr.LocationCode || '',
                TerminalCode: hdr.TerminalCode || '',
                Remarks: hdr.Remarks || '',
              }));
              updatePayment('NetDiscount', hdr.NetDiscount?.toString() || hdr.Discount?.toString() || '0');
              setDetails(detailJson.details.map((d: any) => ({
                ...d,
                CostPerGram: d.Rate,
                PCS: d.PCS || 1
              })));
            }
          } catch (e) {
            showToast("Error fetching invoice details", 'error');
          }
        });
      }
    } catch (e) {
      showToast("Error fetching invoices", 'error');
    }
  };

  const fetchInventory = async () => {
    try {
      const res = await fetch(`${API_URL}/pos/lov/inventory`);
      const json = await res.json();
      if (json.success) {
        openLov('Select Inventory', json.data, ['InventoryCode', 'Description', 'Weight', 'CostPerGram', 'SMC', 'ClassCode'], async (item) => {
          if (item.InventoryCode) {
            await loadInventoryByCode(item.InventoryCode);
          }
        });
      }
    } catch (e) {
      showToast("Error fetching inventory", 'error');
    }
  };

  const openLov = (title: string, data: any[], columns: string[], onSelect: (item: any) => void) => {
    setLovTitle(title);
    setLovData(data);
    setFilteredLovData(data);
    setLovColumns(columns);
    setOnLovSelect(() => (item: any) => {
      onSelect(item);
      setLovVisible(false);
      setLovSearch('');
    });
    setLovVisible(true);
  };

  const handleLovSearch = (text: string) => {
    setLovSearch(text);
    if (!text) {
      setFilteredLovData(lovData);
      return;
    }
    const lower = text.toLowerCase();
    const filtered = lovData.filter(item =>
      lovColumns.some(col => String(item[col] || '').toLowerCase().includes(lower))
    );
    setFilteredLovData(filtered);
  };

  const addItem = (bypassCostAuth = false) => {
    if (!currentDetail.InventoryCode || !currentDetail.InventoryCode.trim()) {
      showToast("Validation Error: Please select an Item Code", 'error');
      focusField(inventoryCodeRef);
      return;
    }

    const trimmedInvCode = currentDetail.InventoryCode.trim().toUpperCase();
    const isDuplicate = details.some((item, idx) => {
      if (selectedIndex !== null && idx === selectedIndex) return false;
      return (item.InventoryCode || '').trim().toUpperCase() === trimmedInvCode;
    });

    if (isDuplicate) {
      showToast("Item already scanned for this invoice!", 'error');
      return;
    }

    const isPcsSales = currentDetail.ClassSalesType === 'P' || (currentDetail.Class && currentDetail.Class.toUpperCase() === 'P');
    const effectiveRate = parseFloat(currentDetail.DailyClassRate || currentDetail.DailyRate || currentDetail.CostPerGram || '0');
    if (!isPcsSales && effectiveRate <= 0) {
      showToast("Market Rate Not Found for this Class. Please set market rate!", 'error');
      return;
    }
    if (!isPcsSales && (!currentDetail.Weight || parseFloat(currentDetail.Weight) <= 0)) {
      showToast("Validation Error: Weight must be greater than 0", 'error');
      focusField(weightRef);
      return;
    }
    if (!isPcsSales && (!currentDetail.CostPerGram || parseFloat(currentDetail.CostPerGram) <= 0)) {
      showToast("Validation Error: Cost per gram must be greater than 0", 'error');
      focusField(costPerGramRef);
      return;
    }
    const pcsNum = parseInt(currentDetail.PCS, 10);
    if (isNaN(pcsNum) || pcsNum <= 0) {
      showToast("Validation Error: PCS must be a valid positive integer", 'error');
      focusField(pcsRef);
      return;
    }

    const qoh = parseFloat(currentDetail.QtyOnHand);
    if (!isNaN(qoh) && qoh > 0 && pcsNum > qoh) {
      showToast(`Only ${qoh} PCS in stock for this inventory!`, 'error');
      focusField(pcsRef);
      return;
    }

    if (!bypassCostAuth && isTotalValueModified && !costAdminAuthorized) {
      openCostAdminModal();
      return;
    }

    const detailToSave = {
      ...currentDetail,
      PCS: String(pcsNum)
    };

    if (selectedIndex !== null) {
      const newDetails = [...details];
      newDetails[selectedIndex] = detailToSave;
      setDetails(newDetails);
      setSelectedIndex(null);
      showToast("Line item updated successfully!", 'success');
    } else {
      setDetails([...details, detailToSave]);
      showToast("Line item added successfully!", 'success');
    }
    setIsTotalValueModified(false);
    setCostAdminAuthorized(false);
    setOriginalTotalValue('');
    setCurrentDetail({
      InventoryCode: '', Description: '', Class: '', Weight: '', GoldLoss: '', CostPerGram: '', DailyClassRate: '', DailyRate: '', SMC: '', PCS: '1', TotalValue: '', GST: ''
    });
    focusField(inventoryCodeRef);
  };

  const deleteItem = () => {
    if (selectedIndex !== null) {
      const newDetails = details.filter((_, i) => i !== selectedIndex);
      setDetails(newDetails);
      setSelectedIndex(null);
      setCurrentDetail({
        InventoryCode: '', Description: '', Class: '', Weight: '', GoldLoss: '', CostPerGram: '', SMC: '', PCS: '1', TotalValue: '', GST: ''
      });
      showToast("Line item deleted", 'info');
    }
  };

  const clearForm = () => {
    setHeaderState({
      InvoiceNo: auditStats.NextInvoiceNo || '',
      InvoiceDate: new Date().toISOString().split('T')[0],
      SalesManCode: headerState.SalesManCode || '',
      CustomerCode: 'CASH',
      CustomerName: 'CASH CUSTOMER',
      CustomerAddress: '',
      PassportNo: '',
      CustomerType: 'N',
      MemberCode: '',
      TaxMode: 'Inclusive',
      LocationCode: auditStats.LocationCode || headerState.LocationCode || '',
      TerminalCode: auditStats.TerminalCode || headerState.TerminalCode || '',
      Remarks: '',
      Advance: '',
      AdvDepositNo: '',
      TradeInSales: '',
      TradeInRefNo: '',
      FlexiAmount: '',
      FlexiBonus: '',
      SubscriptionID: '',
      eTRS: 'Not For eTRS',
      PrintMC: false,
      PrintImage: false,
    });
    setDetails([]);
    setCurrentDetail({
      InventoryCode: '', Description: '', Class: '', Weight: '', GoldLoss: '', CostPerGram: '', DailyClassRate: '', DailyRate: '', SMC: '', PCS: '1', TotalValue: '', GST: ''
    });
    setPaymentState({
      PaymentType: 'Cash Sales', TradeIn: false, TotalQty: '0', TotalSalesAmt: '0', NetDiscount: '0', NetValue: '0', Tax: '0', GrandTotal: '0', ReturnAmt: '0', PayMode: 'Cash'
    });
    setSelectedIndex(null);
    focusField(inventoryCodeRef);
  };

  const handleSave = async () => {
    // 1. SalesMan check
    if (!headerState.SalesManCode) {
      showToast("Validation Error: Please select or authorize Salesman", 'error');
      return;
    }
    // 2. Customer check (pos.txt fncValidate: If Trim(txtCustomerCode.Text) = "" Then MsgBox("Please enter Customer! "))
    if (!headerState.CustomerCode || !headerState.CustomerCode.trim()) {
      showToast("Validation Error: Please enter Customer!", 'error');
      return;
    }
    // 3. MemberCode check when Customer is CASH and CustomerType is Member
    if (headerState.CustomerType === 'M' && !headerState.MemberCode) {
      showToast("Validation Error: MemberCode is NOT entered!", 'error');
      return;
    }
    // 4. eTRS Passport check (pos.txt fncValidate: If Trim(txtRemarks.Text) = "" And opteTrsTicketIssued.Checked Then MsgBox("Please Enter PassportNo! "))
    if (headerState.eTRS === 'For eTRS' && (!headerState.PassportNo || !headerState.PassportNo.trim()) && (!headerState.Remarks || !headerState.Remarks.trim())) {
      showToast("Validation Error: Please Enter PassportNo / Remarks for eTRS!", 'error');
      return;
    }
    // 5. Items count check (pos.txt: If grdSales.RowCount <= 0 Then MsgBox("Enter items for sales! "))
    if (details.length === 0) {
      showToast("Validation Error: Enter items for sales!", 'error');
      return;
    }
    // 6. Total Sales Amount check (pos.txt: If Val(lblSalesAmount.Text) < 0 Then MsgBox("Can not do negative sales."))
    const totalSalesNum = parseFloat(paymentState.TotalSalesAmt) || 0;
    if (totalSalesNum < 0) {
      showToast("Validation Error: Cannot do negative sales.", 'error');
      return;
    }
    // 7. Date check
    if (!headerState.InvoiceDate || isNaN(Date.parse(headerState.InvoiceDate))) {
      showToast("Validation Error: INVOICE DATE is invalid!", 'error');
      return;
    }

    const invNo = headerState.InvoiceNo || `INV-${Date.now()}`;

    // GST Type mapping
    let gstType = 'I';
    if (headerState.TaxMode === 'Exclusive') gstType = 'E';
    else if (headerState.TaxMode === 'Zero Rated') gstType = 'Z';

    // eTRS Type mapping
    let eTRSType = 'N';
    if (headerState.eTRS === 'For eTRS') eTRSType = 'Y';
    else if (headerState.eTRS === 'eTRS Eligible') eTRSType = 'E';

    // Sales Type mapping
    let salesType = 'CASH';
    if (paymentState.TradeIn || paymentState.PaymentType === 'Trade In') salesType = 'TRADEIN';
    else if (paymentState.PaymentType === 'Installment') salesType = 'INSTALLMENT';

    // If eTRS Ticket Issued and remarks empty, set customer passport
    const remarks = headerState.Remarks || (headerState.eTRS === 'For eTRS' ? (headerState.PassportNo || headerState.CustomerCode) : '');

    try {
      const loggedUser = await getLoggedInUser();
      const currentUserId = loggedUser.userId || 'ADMIN';

      let resolvedTerminalCode = headerState.TerminalCode;
      let resolvedLocationCode = headerState.LocationCode;
      if (!resolvedTerminalCode || resolvedTerminalCode === 'ADMIN') {
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          try {
            const tStr = window.localStorage.getItem('terminalConfig');
            if (tStr) {
              const tObj = JSON.parse(tStr);
              resolvedTerminalCode = tObj.TerminalCode || tObj.terminalCode || '';
              if (!resolvedLocationCode) resolvedLocationCode = tObj.LocationCode || tObj.locationCode || '';
            }
            if (!resolvedTerminalCode) resolvedTerminalCode = window.localStorage.getItem('TerminalCode') || '';
            if (!resolvedLocationCode) resolvedLocationCode = window.localStorage.getItem('LocationCode') || '';
          } catch (_) { }
        }
        if (!resolvedTerminalCode) {
          try {
            resolvedTerminalCode = (await AsyncStorage.getItem('@terminal_code')) || '';
            if (!resolvedLocationCode) resolvedLocationCode = (await AsyncStorage.getItem('@terminal_location')) || '';
          } catch (_) { }
        }
      }

      const payload = {
        header: {
          ...headerState,
          InvoiceNo: invNo,
          ...paymentState,
          Remarks: remarks,
          LocationCode: resolvedLocationCode || auditStats.LocationCode || '',
          TerminalCode: resolvedTerminalCode || auditStats.TerminalCode || '',
          GSTType: gstType,
          eTRSType: eTRSType,
          SalesType: salesType
        },
        details,
        userId: currentUserId
      };

      const payableAmount = parseFloat(paymentState.GrandTotal) || 0;

      // Navigate to Payment Mode screen matching legacy frmGPOS subPaymentTypeOk workflow
      router.push({
        pathname: '/payingmode',
        params: {
          totalNet: payableAmount.toFixed(2),
          customerCode: headerState.CustomerCode || 'CASH',
          customerType: headerState.CustomerType || 'N',
          tradeInSales: String(headerState.TradeInSales || '0'),
          tradeInRefNo: String(headerState.TradeInRefNo || ''),
          advance: String(headerState.Advance || '0'),
          advDepositNo: String(headerState.AdvDepositNo || ''),
          flexiAmount: String(headerState.FlexiAmount || '0'),
          flexiBonus: String(headerState.FlexiBonus || '0'),
          subscriptionId: String(headerState.SubscriptionID || ''),
          apiEndpoint: `${API_URL}/pos`,
          payload: JSON.stringify(payload),
          returnPath: '/pos'
        }
      });
    } catch (e: any) {
      showToast(e.message || "Error preparing payment", 'error');
    }
  };

  const handleCancel = () => {
    if (!headerState.InvoiceNo) {
      showToast("Validation Error: Please select an existing invoice to cancel", 'error');
      return;
    }
    setCancelModalVisible(true);
  };

  const executeCancelBill = async () => {
    setCancelModalVisible(false);
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/pos/${headerState.InvoiceNo}`, {
        method: 'DELETE'
      });
      const json = await res.json();
      if (json.success) {
        showToast("Invoice cancelled successfully!", 'success');
        clearForm();
      } else {
        showToast(`Error: ${json.message}`, 'error');
      }
    } catch (e) {
      showToast("Network error during cancellation", 'error');
    } finally {
      setLoading(false);
    }
  };

  // subPrintBill: Migrated Crystal Report printing logic from frmGPOS.vb
  // Reports: rptSalesInvoice_MJ.rpt, rptSalesInvoiceStandard_MJ.rpt, rptSalesInvoiceNoGST_MJ.rpt,
  //          rptSalesInvoice_FH.rpt, rptSalesInvoice_SSJ.rpt, rptSalesInvoice_RJ.rpt, rptSalesInvoice_ESP.rpt, etc.
  // Selection Formula: {tblSalesHeader.InvoiceNo} = sInvoiceNo
  // Formula Fields: CompAddress1, CompAddress2, CompAddress3, Customer1, Customer2, Customer3, Rate1, Rate2, Rate3, Rate4
  // Helper to build standardized HTML for POS Tax Invoice (consistent with Purchase Return & Sales Order)
  const buildPosInvoiceHtml = (trimmedNo: string, isReprint: boolean, printData: any) => {
    const { company, rates, header, items, payments } = printData;

    // Company Details
    const compName = (company?.name || 'SMART').trim();
    const compAddr1 = (company?.address1 || '').trim();
    const compAddr2 = [company?.address2, company?.city, company?.country].filter(Boolean).join(' ');
    const compContact = [
      company?.phone ? `Tel: ${company?.phone}` : '',
      company?.fax ? `Fax: ${company?.fax}` : ''
    ].filter(Boolean).join(' | ');

    // Customer & Bill Details
    const custName = (header?.CustomerName || 'CASH CUSTOMER').trim();
    const custAddr1 = (header?.CustomerAddress1 || '').trim();
    const custAddr2 = (header?.CustomerAddress2 || '').trim();
    const custAddr3 = (header?.CustomerAddress3 || '').trim();
    const custNric = (header?.CustomerNricNo || '').trim();
    const salesman = (header?.SalesManName || header?.SalesManCode || '').trim();
    const location = (header?.LocationCode || 'HQ').trim();

    // Format Dates
    const rawDate = header?.InvoiceDate || header?.CreateDate;
    let invoiceDateFormatted = '';
    if (rawDate) {
      const d = new Date(rawDate);
      if (!isNaN(d.getTime())) {
        invoiceDateFormatted = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
      }
    }
    const printTimeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

    // Financials
    const totalWeight = (parseFloat(header?.TotalWeight) || (items || []).reduce((acc: number, it: any) => acc + (parseFloat(it.Weight) || 0), 0)).toFixed(2);
    const totalPCS = parseInt(header?.TotalPCS) || (items || []).reduce((acc: number, it: any) => acc + (parseInt(it.PCS) || 0), 0);
    const totalSMC = (parseFloat(header?.TotalSMC) || (items || []).reduce((acc: number, it: any) => acc + (parseFloat(it.SMC) || 0), 0)).toFixed(2);
    const netTotalVal = (parseFloat(header?.NetTotal) || parseFloat(header?.TotalValue) || 0).toFixed(2);
    const paidAmtVal = (parseFloat(header?.PaidAmt) || 0).toFixed(2);
    const balanceAmtVal = (parseFloat(header?.BalanceAmt) || 0).toFixed(2);
    const gstAmtVal = (parseFloat(header?.GST) || 0).toFixed(2);
    const netDiscountVal = (parseFloat(header?.NetDiscount) || 0).toFixed(2);

    // Report Title
    const reportTitle = 'POS';
    const docTitle = `POS - ${trimmedNo}`;

    // Item Table Rows
    const itemsHtml = (items || []).map((it: any, idx: number) => {
      const desc = (it.Description || '').trim();
      const code = (it.InventoryCode || '').trim();
      const wt = parseFloat(it.Weight) || 0;
      const rate = parseFloat(it.Rate || it.DailyRate) || 0;
      const smc = parseFloat(it.SMC) || 0;
      const pcs = parseInt(it.PCS) || 1;
      const amount = parseFloat(it.NetAmount || it.TotalValue) || 0;

      return `
        <tr>
          <td style="text-align: center; font-weight: 700;">${idx + 1}</td>
          <td style="font-weight: 700; font-family: monospace;">${code}</td>
          <td style="font-weight: 700;">${desc}</td>
          <td style="text-align: center; font-weight: 700;">${pcs}</td>
          <td style="text-align: right; font-weight: 700;">${wt.toFixed(2)}</td>
          <td style="text-align: right; font-weight: 700;">$${rate.toFixed(2)}</td>
          <td style="text-align: right; font-weight: 700;">$${smc.toFixed(2)}</td>
          <td style="text-align: right; font-weight: 800; color: #8C5D08;">$${amount.toFixed(2)}</td>
        </tr>
      `;
    }).join('');

    // Payment Breakdown Rows
    const paymentsHtml = (payments || []).map((p: any) => {
      const mode = (p.PayMode || '').trim();
      const amt = parseFloat(p.Amount) || 0;
      return `
        <div style="display: flex; justify-content: space-between; font-size: 11px; padding: 3px 0; border-bottom: 1px dashed #E0E0E0;">
          <span style="font-weight: 700; color: #444;">${mode}:</span>
          <span style="font-weight: 800; color: #222;">$${amt.toFixed(2)}</span>
        </div>
      `;
    }).join('');

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${docTitle}</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 0 !important;
            }
            ${getStandardReportCss()}

            @media print {
              @page {
                margin: 0 !important;
              }
              html, body {
                width: 210mm !important;
                height: 100% !important;
                margin: 0 !important;
                padding: 0 !important;
                background: #FFFFFF !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .page-sheet {
                width: 210mm !important;
                min-height: 297mm !important;
                height: 297mm !important;
                margin: 0 !important;
                padding: 12mm 14mm !important;
                box-shadow: none !important;
                display: flex !important;
                flex-direction: column !important;
                justify-content: space-between !important;
                box-sizing: border-box !important;
                page-break-after: avoid !important;
                break-after: avoid !important;
              }
            }

            html, body {
              height: 100%;
              margin: 0;
              padding: 0;
            }

            .page-sheet {
              width: 210mm;
              min-height: 297mm;
              padding: 12mm 14mm;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              box-sizing: border-box;
            }

            .report-main-content {
              flex-grow: 1;
            }

            .std-footer-container {
              margin-top: auto !important;
              padding-top: 14px !important;
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }

            /* Cambria Typography across all elements */
            *, *:before, *:after, body, div, table, tr, th, td, span, p, h1, h2, h3, h4, h5, h6 {
              font-family: 'Cambria', Georgia, 'Times New Roman', serif !important;
            }

            body {
              font-family: 'Cambria', Georgia, 'Times New Roman', serif !important;
            }

            .std-company-name {
              font-family: 'Cambria', Georgia, serif !important;
              font-size: 24px !important;
              font-weight: 800 !important;
              letter-spacing: 2px !important;
              color: #A37416 !important;
            }

            .std-company-address {
              font-family: 'Cambria', Georgia, serif !important;
              font-size: 11px !important;
              font-weight: 700 !important;
              color: #1A1A1A !important;
              letter-spacing: 0.5px !important;
            }

            .std-report-title {
              font-family: 'Cambria', Georgia, serif !important;
              font-size: 22px !important;
              font-weight: 800 !important;
              letter-spacing: 1.5px !important;
              color: #4A3511 !important;
            }

            .std-printed-time {
              font-family: 'Cambria', Georgia, serif !important;
              font-size: 11.5px !important;
              font-weight: 700 !important;
              color: #222222 !important;
            }

            .rates-box {
              background: #FAF8F5;
              border: 1px solid #C49A45;
              border-radius: 4px;
              padding: 6px 12px;
              display: flex;
              gap: 16px;
              font-size: 11px;
              margin-top: 6px;
              margin-bottom: 10px;
              font-weight: 700;
            }
            .rates-box span {
              color: #222;
            }
            .rates-box b {
              color: #8C5D08;
            }

            .info-panel {
              display: flex;
              justify-content: space-between;
              background: #FAF8F5;
              border: 1px solid #C49A45;
              border-radius: 4px;
              padding: 9px 12px;
              margin-bottom: 12px;
              font-size: 11px;
            }
            .info-col {
              flex: 1;
              line-height: 1.5;
            }
            .info-col b {
              color: #222;
            }

            .data-table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 4px;
              margin-bottom: 12px;
              font-size: 11px;
            }
            .data-table th {
              background: #8C5D08;
              color: #FFFFFF;
              font-weight: 800;
              text-transform: uppercase;
              font-size: 10px;
              letter-spacing: 0.5px;
              padding: 6px 8px;
              border: 1px solid #734C06;
            }
            .data-table td {
              padding: 6px 8px;
              border: 1px solid #D9C8A5;
              background-color: #FFFFFF;
              color: #222222;
            }
            .data-table tr:nth-child(even) td {
              background-color: #FAF8F5;
            }

            .summary-container {
              display: flex;
              justify-content: space-between;
              gap: 16px;
              margin-top: 4px;
              margin-bottom: 10px;
            }
            .pay-box {
              flex: 1.1;
              background: #FAF8F5;
              border: 1px solid #C49A45;
              border-radius: 4px;
              padding: 8px 12px;
            }
            .totals-box {
              flex: 1;
              background: #FAF8F5;
              border: 1px solid #C49A45;
              border-radius: 4px;
              padding: 8px 12px;
            }
            .total-row {
              display: flex;
              justify-content: space-between;
              padding: 2.5px 0;
              font-size: 11.5px;
              color: #222222;
              font-weight: 700;
            }
            .total-row.grand {
              border-top: 2px solid #8C5D08;
              margin-top: 4px;
              padding-top: 4px;
              font-size: 13.5px;
              font-weight: 800;
              color: #8C5D08;
            }
            .terms-box {
              font-size: 9.5px;
              color: #555;
              line-height: 1.4;
              border-top: 1px solid #D9C8A5;
              padding-top: 8px;
              margin-top: 10px;
            }
          </style>
        </head>
        <body>
          <div class="page-sheet">
            <div class="report-main-content">
              ${renderStandardReportHeader({
      company: {
        name: compName,
        address: [compAddr1, compAddr2, compContact].filter(Boolean).join(' ')
      },
      reportTitle: reportTitle,
      printedDateTime: `${invoiceDateFormatted || ''} ${printTimeStr}`
    })}

              <!-- Customer & Bill Info Panel -->
              <div class="info-panel">
                <div class="info-col">
                  <div><b>Customer:</b> ${custName}</div>
                  ${custNric ? `<div><b>NRIC / ID:</b> ${custNric}</div>` : ''}
                  <div><b>Address:</b> ${[custAddr1, custAddr2, custAddr3].filter(Boolean).join(', ') || '-'}</div>
                </div>
                <div class="info-col" style="text-align: right;">
                  <div><b>Salesman:</b> ${salesman || '-'}</div>
                  <div><b>Location:</b> ${location}</div>
                  <div><b>Sales Type:</b> ${header?.SalesType || 'CASH'}</div>
                </div>
              </div>

              <!-- Items Table -->
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="width: 32px; text-align: center;">#</th>
                    <th style="width: 110px; text-align: left;">Item Code</th>
                    <th style="text-align: left;">Description</th>
                    <th style="width: 45px; text-align: center;">PCS</th>
                    <th style="width: 70px; text-align: right;">Weight (g)</th>
                    <th style="width: 80px; text-align: right;">Rate /g</th>
                    <th style="width: 75px; text-align: right;">SMC</th>
                    <th style="width: 90px; text-align: right;">Amount ($)</th>
                  </tr>
                </thead>
                <tbody>
                  ${itemsHtml || '<tr><td colspan="8" style="text-align: center; padding: 14px; color: #777;">No items found</td></tr>'}
                </tbody>
              </table>

              <!-- Summary & Payments -->
              <div class="summary-container">
                <!-- Payment Details -->
                <div class="pay-box">
                  <div style="font-size: 11px; font-weight: 800; color: #8C5D08; text-transform: uppercase; margin-bottom: 6px; border-bottom: 1px solid #DDC89A; padding-bottom: 4px;">Payment Breakdown</div>
                  ${paymentsHtml || '<div style="font-size: 11px; color: #777;">Full cash payment</div>'}
                  ${header?.Remarks && header.Remarks.trim() ? `
                    <div style="margin-top: 8px; font-size: 10.5px; color: #555; border-top: 1px dashed #DDD; padding-top: 4px;">
                      <b>Remarks:</b> ${header.Remarks.trim()}
                    </div>
                  ` : ''}
                </div>

                <!-- Financial Totals -->
                <div class="totals-box">
                  <div class="total-row">
                    <span>Total PCS:</span>
                    <b>${totalPCS}</b>
                  </div>
                  <div class="total-row">
                    <span>Total Weight (g):</span>
                    <b>${totalWeight} g</b>
                  </div>
                  <div class="total-row">
                    <span>Total SMC:</span>
                    <span>$${totalSMC}</span>
                  </div>
                  ${parseFloat(netDiscountVal) > 0 ? `
                    <div class="total-row">
                      <span>Net Discount:</span>
                      <span style="color: #C62828;">-$${netDiscountVal}</span>
                    </div>
                  ` : ''}
                  <div class="total-row">
                    <span>GST (9%):</span>
                    <span>$${gstAmtVal}</span>
                  </div>
                  <div class="total-row grand">
                    <span>Net Total:</span>
                    <span>$${netTotalVal}</span>
                  </div>
                  <div class="total-row" style="margin-top: 4px; font-size: 11px;">
                    <span>Paid Amount:</span>
                    <b>$${paidAmtVal}</b>
                  </div>
                  <div class="total-row" style="font-size: 11px;">
                    <span>Balance Due:</span>
                    <b>$${balanceAmtVal}</b>
                  </div>
                </div>
              </div>
            </div>

            ${renderStandardReportFooter({
      staff: {
        staffLabel: 'PREPARED BY (STAFF)',
        staffName: (salesman || 'Staff').trim(),
        receiverLabel: 'SUPPLIER / AUTHORIZED RECEIVER',
        receiverName: (custName || '-').trim()
      }
    })}
          </div>
        </body>
      </html>
    `;
  };

  const subPrintBill = async (sInvoiceNo: string, isReprint: boolean = false) => {
    const trimmedNo = (sInvoiceNo || '').trim();
    if (!trimmedNo) {
      showToast('Validation Error: Invoice number is required for printing', 'error');
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/pos/print-data?invoiceNo=${encodeURIComponent(trimmedNo)}`);
      const json = await res.json();

      if (!json.success || !json.data) {
        showToast(json.message || `Invoice "${trimmedNo}" not found for printing`, 'error');
        return;
      }

      const htmlContent = buildPosInvoiceHtml(trimmedNo, isReprint, json.data);
      const docTitle = `POS - ${trimmedNo}`;

      const printScript = `
        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 300);
          };
        </script>
      `;
      const printHtml = htmlContent.replace('</body>', `${printScript}</body>`);

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const frameId = '__pos_invoice_print_frame__';
        let iframe = document.getElementById(frameId) as HTMLIFrameElement;
        if (!iframe) {
          iframe = document.createElement('iframe');
          iframe.id = frameId;
          iframe.style.position = 'fixed';
          iframe.style.right = '0';
          iframe.style.bottom = '0';
          iframe.style.width = '0';
          iframe.style.height = '0';
          iframe.style.border = '0';
          iframe.style.visibility = 'hidden';
          document.body.appendChild(iframe);
        }

        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
        if (iframeDoc && iframe.contentWindow) {
          iframeDoc.open();
          iframeDoc.write(htmlContent);
          iframeDoc.title = docTitle;
          iframeDoc.close();

          setTimeout(() => {
            try {
              iframe.contentWindow?.focus();
              iframe.contentWindow?.print();
              showToast(`Invoice ${trimmedNo} print dialog opened`, 'success');
            } catch (printErr) {
              console.error('Iframe print error:', printErr);
              const printWindow = window.open('', '_blank', 'width=900,height=750');
              if (printWindow) {
                printWindow.document.open();
                printWindow.document.write(printHtml);
                printWindow.document.title = docTitle;
                printWindow.document.close();
              }
            }
          }, 350);
        } else {
          const printWindow = window.open('', '_blank', 'width=900,height=750');
          if (printWindow) {
            printWindow.document.open();
            printWindow.document.write(printHtml);
            printWindow.document.title = docTitle;
            printWindow.document.close();
            showToast(`Invoice print preview opened: ${trimmedNo}`, 'success');
          }
        }
      } else {
        showToast(`Invoice print ready: ${trimmedNo}`, 'success');
      }
    } catch (err: any) {
      console.error("Print error:", err);
      showToast(err.message || 'Error occurred while generating print preview', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Dedicated PDF Download Functionality
  const handleDownloadPdf = async (sInvoiceNo?: string, isReprint: boolean = false) => {
    const trimmedNo = (sInvoiceNo || headerState.InvoiceNo || '').trim();
    if (!trimmedNo) {
      showToast('Validation Error: Invoice number is required to download PDF', 'error');
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/pos/print-data?invoiceNo=${encodeURIComponent(trimmedNo)}`);
      const json = await res.json();

      if (!json.success || !json.data) {
        showToast(json.message || `Invoice "${trimmedNo}" not found`, 'error');
        return;
      }

      const htmlContent = buildPosInvoiceHtml(trimmedNo, isReprint, json.data);
      const downloadFilename = `Tax_Invoice_${trimmedNo}.pdf`;

      const pdfRes = await fetch(`${API_URL}/pos/export-pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          html: htmlContent,
          filename: downloadFilename
        })
      });

      if (!pdfRes.ok) {
        throw new Error('Server returned error while generating PDF');
      }

      const pdfBlob = await pdfRes.blob();

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const url = URL.createObjectURL(pdfBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = downloadFilename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(`Tax Invoice PDF downloaded: ${downloadFilename}`, 'success');
      } else {
        showToast('PDF generated successfully.', 'success');
      }
    } catch (err: any) {
      console.error('PDF Export Error:', err);
      showToast('Failed to download PDF: ' + (err.message || 'Error'), 'error');
    } finally {
      setLoading(false);
    }
  };

  // Dedicated Excel Download Functionality
  const handleDownloadExcel = async (sInvoiceNo?: string, isReprint: boolean = false) => {
    const trimmedNo = (sInvoiceNo || headerState.InvoiceNo || '').trim();
    if (!trimmedNo) {
      showToast('Validation Error: Invoice number is required to download Excel', 'error');
      return;
    }

    try {
      setLoading(true);
      const excelRes = await fetch(`${API_URL}/pos/export-excel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceNo: trimmedNo,
          isReprint: isReprint
        })
      });

      if (!excelRes.ok) {
        const errJson = await excelRes.json().catch(() => ({}));
        throw new Error(errJson.message || 'Server error generating Excel file');
      }

      const excelBlob = await excelRes.blob();
      const downloadFilename = `Tax_Invoice_${trimmedNo}.xlsx`;

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const url = URL.createObjectURL(excelBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = downloadFilename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(`Tax Invoice Excel downloaded: ${downloadFilename}`, 'success');
      } else {
        showToast('Excel file generated successfully.', 'success');
      }
    } catch (err: any) {
      console.error('Excel Export Error:', err);
      showToast('Failed to download Excel: ' + (err.message || 'Error'), 'error');
    } finally {
      setLoading(false);
    }
  };

  // RePrint button handler (PnlReprint in VB)
  const handleRePrint = () => {
    // Open Reprint Dialog modal matching VB frmGPOS: PnlReprint.Visible = True, txtRePrintBillNo.Text = ""
    setReprintBillNo(headerState.InvoiceNo ? headerState.InvoiceNo.trim() : '');
    setReprintModalVisible(true);
  };

  // Confirm RePrint inside modal (btnReprintOK_Click in VB)
  const executeRePrint = async () => {
    const trimmed = (reprintBillNo || '').trim();
    if (!trimmed) {
      showToast('Validation Error: Please enter a Bill No to reprint', 'error');
      return;
    }

    try {
      setLoading(true);
      // Check whether bill exists matching: dsInvoice = objSales.GetSalesHeaderByInvoiceNo(Trim(txtRePrintBillNo.Text))
      const res = await fetch(`${API_URL}/pos/print-data?invoiceNo=${encodeURIComponent(trimmed)}`);
      const json = await res.json();
      if (json.success && json.data) {
        setReprintModalVisible(false);
        setReprintBillNo('');
        subPrintBill(trimmed, true);
      } else {
        showToast('Bill No is not Correct! Please enter a valid Bill No.', 'error');
      }
    } catch (err: any) {
      showToast('Error verifying Bill No for reprint', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleNetTotal = () => {
    setNetAmountInput(paymentState.NetValue || paymentState.TotalSalesAmt || '0.00');
    setNetDiscountPercInput('');
    setNetTotalModalVisible(true);
  };

  const applyNetTotalAdjustment = () => {
    const salesAmt = parseFloat(paymentState.TotalSalesAmt) || 0;
    const netAmtVal = parseFloat(netAmountInput);
    const discPercVal = parseFloat(netDiscountPercInput);

    let newDiscount = 0;
    if (!isNaN(discPercVal) && discPercVal > 0) {
      newDiscount = (salesAmt * discPercVal) / 100;
    } else if (!isNaN(netAmtVal) && netAmtVal >= 0) {
      newDiscount = Math.max(0, salesAmt - netAmtVal);
    }

    const newNetValue = Math.max(0, salesAmt - newDiscount);
    let newTax = 0;
    if (headerState.TaxMode === 'Exclusive') {
      newTax = newNetValue * 0.09;
    } else if (headerState.TaxMode === 'Inclusive') {
      newTax = (newNetValue * 9) / 109;
    }
    const newGrandTotal = headerState.TaxMode === 'Exclusive' ? newNetValue + newTax : newNetValue;

    setPaymentState(prev => ({
      ...prev,
      NetDiscount: newDiscount.toFixed(2),
      NetValue: newNetValue.toFixed(2),
      Tax: newTax.toFixed(2),
      GrandTotal: newGrandTotal.toFixed(2),
    }));
    setNetTotalModalVisible(false);
    focusField(inventoryCodeRef);
  };

  const renderInputRow = (label: string, key: string, val: string, updateFn: any, lookupFn?: () => void, isNumeric = false, labelWidth?: number, onBlurFn?: () => void, allowDirectEdit = false) => (
    <View style={styles.formRow}>
      <ThemedText style={[styles.formLabel, labelWidth ? { width: labelWidth } : null]} numberOfLines={1}>
        {label}
      </ThemedText>
      <View style={styles.inputWithLookup}>
        <TextInput
          style={[styles.formInput, isNumeric && { textAlign: 'right' }]}
          value={val}
          onChangeText={(text) => updateFn(key, text)}
          onBlur={onBlurFn}
          onSubmitEditing={onBlurFn}
          keyboardType={isNumeric ? 'numeric' : 'default'}
          editable={!lookupFn || allowDirectEdit}
        />
        {lookupFn && (
          <TouchableOpacity style={styles.attachedLookupBtn} onPress={lookupFn} activeOpacity={0.7}>
            <ThemedText style={styles.attachedLookupText}>...</ThemedText>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const renderItemInput = (label: string, key: string, val: string, isNumeric = false, flex = 1) => (
    <View style={{ flex }}>
      <ThemedText style={styles.itemLabel}>{label}</ThemedText>
      <TextInput
        style={[styles.itemInput, isNumeric && { textAlign: 'right' }]}
        value={val}
        onChangeText={(text) => updateDetail(key, text)}
        keyboardType={isNumeric ? 'numeric' : 'default'}
      />
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* SALESMAN PASSWORD VERIFICATION MODAL */}
      <Modal visible={passwordModalVisible} transparent animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1}>
          <TouchableWithoutFeedback>
            <View style={[styles.passwordModalContent, { maxWidth: 320, width: '100%' }]}>
              <View style={styles.passwordModalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={styles.headerIconBadgeSmall}>
                    <Ionicons name="lock-closed" size={14} color="#B48218" />
                  </View>
                  <ThemedText style={styles.passwordModalTitle}>SalesMan Authorization</ThemedText>
                </View>
              </View>

              <View style={{ padding: 16, alignItems: 'center' }}>
                <ThemedText style={{ fontSize: 12, color: '#554428', marginBottom: 12, textAlign: 'center' }}>
                  Enter SalesMan Password to access Retail POS
                </ThemedText>
                <TextInput
                  style={[
                    styles.formInput,
                    {
                      width: '100%',
                      height: 38,
                      textAlign: 'center',
                      fontSize: 14,
                      fontWeight: 'bold',
                      letterSpacing: 2,
                      borderColor: '#B8903B',
                      marginBottom: 16,
                      borderRadius: 6,
                    },
                  ]}
                  value={salesmanPassword}
                  onChangeText={setSalesmanPassword}
                  secureTextEntry
                  placeholder="Password"
                  placeholderTextColor="#9E8D77"
                  autoFocus
                  onSubmitEditing={verifySalesmanPassword}
                  onKeyPress={(e: any) => {
                    if (e?.nativeEvent?.key === 'Enter') {
                      e.preventDefault?.();
                      verifySalesmanPassword();
                    }
                  }}
                />
                <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.clearBtn, { flex: 1, justifyContent: 'center', paddingVertical: 8 }]}
                    onPress={() => router.back()}
                  >
                    <ThemedText style={styles.clearBtnText}>Cancel</ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.saveBtn, { flex: 1, justifyContent: 'center', paddingVertical: 8 }]}
                    onPress={verifySalesmanPassword}
                    disabled={verifyingPassword}
                  >
                    {verifyingPassword ? (
                      <ActivityIndicator size="small" color="#9E6D08" />
                    ) : (
                      <ThemedText style={styles.saveBtnText}>Verify</ThemedText>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* LUXURY GOLD HEADER BAR */}
      <View style={styles.headerBar}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={20} color="#3B2D17" />
          </TouchableOpacity>
          <ThemedText style={styles.headerTitle}>Point of Sale (POS)</ThemedText>
        </View>

        <View style={styles.headerRight}>
          {/* Save */}
          <TouchableOpacity
            style={[styles.actionBtn, styles.saveBtn]}
            onPress={handleSave}
            activeOpacity={0.8}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#9E6D08" />
            ) : (
              <>
                <Ionicons name="checkmark-done-outline" size={14} color="#9E6D08" />
                <ThemedText style={styles.saveBtnText}>Save (F4)</ThemedText>
              </>
            )}
          </TouchableOpacity>

          {/* RePrint */}
          <TouchableOpacity
            style={[styles.actionBtn, styles.clearBtn]}
            onPress={handleRePrint}
            activeOpacity={0.8}
            disabled={loading}
          >
            <Ionicons name="print-outline" size={14} color="#5C4A28" />
            <ThemedText style={styles.clearBtnText}>RePrint (F5)</ThemedText>
          </TouchableOpacity>

          {/* Net Total */}
          <TouchableOpacity
            style={[styles.actionBtn, styles.secondaryGoldBtn]}
            onPress={handleNetTotal}
            activeOpacity={0.8}
          >
            <Ionicons name="calculator-outline" size={14} color="#9E6D08" />
            <ThemedText style={styles.secondaryGoldBtnText}>Net Total (F6)</ThemedText>
          </TouchableOpacity>

          {/* Bill Cancel */}
          <TouchableOpacity
            style={[styles.actionBtn, styles.destructiveBtn]}
            onPress={handleCancel}
            activeOpacity={0.8}
            disabled={loading}
          >
            <Ionicons name="trash-outline" size={14} color="#D93829" />
            <ThemedText style={styles.destructiveBtnText}>Bill Cancel (F8)</ThemedText>
          </TouchableOpacity>


        </View>
      </View>

      {/* TOAST NOTIFICATION */}
      {toast.visible && (
        <View
          style={[
            styles.toast,
            { backgroundColor: toast.type === 'error' ? '#D32F2F' : toast.type === 'info' ? '#B48218' : '#2E7D32' },
          ]}
        >
          <Ionicons
            name={toast.type === 'error' ? 'alert-circle' : toast.type === 'info' ? 'information-circle' : 'checkmark-circle'}
            size={16}
            color="#FFFFFF"
            style={{ marginRight: 6 }}
          />
          <ThemedText style={styles.toastText}>{toast.message}</ThemedText>
        </View>
      )}

      {/* MAIN CONTENT AREA */}
      <View style={styles.contentBody}>
        {/* LEFT PRIMARY PANE */}
        <View style={styles.leftPane}>
          {/* Top Panel (Split: Class Rates Table & Customer/Invoice Details) */}
          <View style={styles.topSplitRow}>
            {/* Left: Class Rates Card */}
            <View style={[styles.goldCard, styles.classRatesCard]}>
              <View style={styles.cardHeaderBanner}>
                <View style={styles.headerIconBadgeSmall}>
                  <Ionicons name="pricetag-outline" size={13} color="#B48218" />
                </View>
                <ThemedText style={styles.cardHeaderTitleSmall}>Class Rates</ThemedText>
              </View>

              <View style={styles.classRatesTableHeader}>
                <ThemedText style={[styles.classRatesHeadCell, { flex: 1 }]}>Class</ThemedText>
                <ThemedText style={[styles.classRatesHeadCell, { flex: 1, textAlign: 'right' }]}>Rate/g</ThemedText>
              </View>

              <ScrollView style={{ flex: 1 }} nestedScrollEnabled>
                {classRates.map((cr, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={[
                      styles.classRateRow,
                      idx % 2 === 1 && { backgroundColor: '#FCFAF6' },
                      (currentDetail.Class || '').toUpperCase() === (cr.ClassCode || '').toUpperCase() && styles.classRateRowSelected
                    ]}
                    activeOpacity={0.7}
                    onPress={() => {
                      updateDetail('Class', cr.ClassCode);
                      if (parseFloat(cr.Rate) > 0) {
                        updateDetail('CostPerGram', String(cr.Rate));
                        updateDetail('DailyClassRate', String(cr.Rate));
                        updateDetail('DailyRate', String(cr.Rate));
                      }
                    }}
                  >
                    <ThemedText style={[styles.classRateText, { flex: 1, fontWeight: 'bold' }]}>
                      {cr.ClassCode}
                    </ThemedText>
                    <ThemedText style={[styles.classRateText, { flex: 1, textAlign: 'right', color: '#9E6D08' }]}>
                      {parseFloat(cr.Rate).toFixed(2)}
                    </ThemedText>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Right: Customer & Invoice Form Card */}
            <View style={[styles.goldCard, { flex: 1 }]}>
              <View style={styles.cardHeaderBanner}>
                <View style={styles.headerTitleContainer}>
                  <View style={styles.headerIconBadgeSmall}>
                    <Ionicons name="person-outline" size={13} color="#B48218" />
                  </View>
                  <ThemedText style={styles.cardHeaderTitleSmall}>Invoice & Customer Information</ThemedText>
                </View>

                {/* Tax Mode Radios - Locked when items exist in invoice matching pos.txt */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <RadioButton
                    label="Zero Rated"
                    selected={headerState.TaxMode === 'Zero Rated'}
                    disabled={details.length > 0}
                    onPress={() => updateHeader('TaxMode', 'Zero Rated')}
                  />
                  <RadioButton
                    label="Inclusive"
                    selected={headerState.TaxMode === 'Inclusive'}
                    disabled={details.length > 0}
                    onPress={() => updateHeader('TaxMode', 'Inclusive')}
                  />
                  <RadioButton
                    label="Exclusive"
                    selected={headerState.TaxMode === 'Exclusive'}
                    disabled={details.length > 0}
                    onPress={() => updateHeader('TaxMode', 'Exclusive')}
                  />
                </View>
              </View>

              <View style={styles.cardBody}>
                {/* Row 1: SalesMan & Customer */}
                <View style={styles.formGridRow}>
                  <View style={{ flex: 1 }}>
                    {renderInputRow("Sales Man", "SalesManCode", headerState.SalesManCode, updateHeader, undefined, false, 65)}
                  </View>
                  <View style={{ flex: 1 }}>
                    {renderInputRow("Customer", "CustomerCode", headerState.CustomerCode, updateHeader, fetchCustomers, false, 60, handleCustomerCodeBlur, true)}
                  </View>
                </View>

                {/* Row 2: Inv Date, Inv No, Member Code & Customer Type */}
                <View style={styles.formGridRow}>
                  <View style={{ flex: 1 }}>
                    {renderInputRow("Inv Date", "InvoiceDate", headerState.InvoiceDate, updateHeader, () => openDatePicker("InvoiceDate"), false, 65)}
                  </View>
                  <View style={{ flex: 1 }}>
                    {renderInputRow("Inv No", "InvoiceNo", headerState.InvoiceNo, updateHeader, fetchInvoices, false, 60)}
                  </View>
                </View>

                {/* Row 3: Customer Name & Advance */}
                <View style={styles.formGridRow}>
                  <View style={{ flex: 1.5 }}>
                    {renderInputRow("Name", "CustomerName", headerState.CustomerName, updateHeader, undefined, false, 65)}
                  </View>
                  <View style={{ flex: 1 }}>
                    {renderInputRow("Advance", "Advance", headerState.Advance, updateHeader, fetchAdvDeposits, true, 55)}
                  </View>
                </View>

                {/* Row 4: Address, Passport & Remarks */}
                <View style={styles.formGridRow}>
                  <View style={{ flex: 1.2 }}>
                    {renderInputRow("Address", "CustomerAddress", headerState.CustomerAddress, updateHeader, undefined, false, 65)}
                  </View>
                  <View style={{ flex: 0.9 }}>
                    {renderInputRow("Passport", "PassportNo", headerState.PassportNo, updateHeader, undefined, false, 55)}
                  </View>
                  <View style={{ flex: 1.1 }}>
                    {renderInputRow("Remarks", "Remarks", headerState.Remarks, updateHeader, undefined, false, 55)}
                  </View>
                </View>

                {/* Row 5: eTRS Radios, Flexi Amount, Flexi Bonus & Checkboxes */}
                <View style={[styles.formGridRow, { borderBottomWidth: 0, paddingBottom: 0, alignItems: 'center' }]}>
                  {/* eTRS Radio Group */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: '#D8C59A', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: '#FCFAF6' }}>
                    <RadioButton
                      label="For eTRS"
                      selected={headerState.eTRS === 'For eTRS'}
                      onPress={() => {
                        updateHeader('eTRS', 'For eTRS');
                        if (!headerState.Remarks && headerState.CustomerCode) {
                          updateHeader('Remarks', headerState.PassportNo || headerState.CustomerCode);
                        }
                      }}
                    />
                    <RadioButton
                      label="Not For eTRS"
                      selected={headerState.eTRS === 'Not For eTRS'}
                      onPress={() => {
                        updateHeader('eTRS', 'Not For eTRS');
                        if (headerState.Remarks === headerState.PassportNo || headerState.Remarks === headerState.CustomerCode) {
                          updateHeader('Remarks', '');
                        }
                      }}
                    />
                  </View>

                  {/* Flexi Amount */}
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    {renderInputRow("Flexi Amount", "FlexiAmount", headerState.FlexiAmount, updateHeader, fetchFlexiSubscriptions, true, 72)}
                  </View>

                  {/* Flexi Bonus */}
                  <View style={{ flex: 1, marginLeft: 6 }}>
                    {renderInputRow("Flexi Bonus", "FlexiBonus", headerState.FlexiBonus, updateHeader, undefined, true, 68)}
                  </View>

                  {/* Checkboxes matching frmgpos.vb (chkPrintMC, chkPrintImage, and TradeIn) */}
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginLeft: 8 }}>
                    <Checkbox label="Print MC" selected={headerState.PrintMC} onPress={() => updateHeader('PrintMC', !headerState.PrintMC)} />
                    <Checkbox label="Print Img" selected={headerState.PrintImage} onPress={() => updateHeader('PrintImage', !headerState.PrintImage)} />
                    <Checkbox label="Trade In" selected={paymentState.TradeIn} onPress={() => updatePayment('TradeIn', !paymentState.TradeIn)} />
                  </View>
                </View>
              </View>
            </View>
          </View>

          {/* Middle 100% Full-Width Items Table */}
          <View style={[styles.goldCard, { flex: 1, marginTop: 8 }]}>
            {/* Table Header */}
            <View style={styles.tableHeaderRow}>
              <ThemedText style={[styles.tableHeadCell, { flex: 1.1 }]}>Item Code</ThemedText>
              <ThemedText style={[styles.tableHeadCell, { flex: 0.8 }]}>Class</ThemedText>
              <ThemedText style={[styles.tableHeadCell, { flex: 2 }]}>Description</ThemedText>
              <ThemedText style={[styles.tableHeadCell, { flex: 0.9, textAlign: 'right' }]}>Weight</ThemedText>
              <ThemedText style={[styles.tableHeadCell, { flex: 0.9, textAlign: 'right' }]}>Loss</ThemedText>
              <ThemedText style={[styles.tableHeadCell, { flex: 1, textAlign: 'right' }]}>Cost/g</ThemedText>
              <ThemedText style={[styles.tableHeadCell, { flex: 0.8, textAlign: 'right' }]}>SMC</ThemedText>
              <ThemedText style={[styles.tableHeadCell, { flex: 0.7, textAlign: 'center' }]}>PCS</ThemedText>
              <ThemedText style={[styles.tableHeadCell, { flex: 1.2, textAlign: 'right' }]}>Total ($)</ThemedText>
            </View>

            <ScrollView style={{ flex: 1 }} nestedScrollEnabled>
              {details.length === 0 ? (
                <View style={styles.emptyTableContainer}>
                  <Ionicons name="cube-outline" size={32} color="#C4B69C" />
                  <ThemedText style={styles.emptyTableText}>No items added yet</ThemedText>
                </View>
              ) : (
                details.map((d, i) => (
                  <TouchableOpacity
                    key={i}
                    style={[
                      styles.tableRow,
                      i % 2 === 1 && { backgroundColor: '#FCFAF6' },
                      selectedIndex === i && styles.tableRowSelected,
                    ]}
                    activeOpacity={0.7}
                    onPress={() => {
                      setSelectedIndex(i);
                      setCurrentDetail(d);
                    }}
                  >
                    <ThemedText style={[styles.tableRowText, styles.codeCell, { flex: 1.1 }]}>
                      {d.InventoryCode}
                    </ThemedText>
                    <ThemedText style={[styles.tableRowText, { flex: 0.8 }]}>{d.Class}</ThemedText>
                    <ThemedText style={[styles.tableRowText, { flex: 2 }]} numberOfLines={1}>
                      {d.Description}
                    </ThemedText>
                    <ThemedText style={[styles.tableRowText, { flex: 0.9, textAlign: 'right' }]}>
                      {Number(d.Weight || 0).toFixed(2)}
                    </ThemedText>
                    <ThemedText style={[styles.tableRowText, { flex: 0.9, textAlign: 'right' }]}>
                      {Number(d.GoldLoss || 0).toFixed(2)}
                    </ThemedText>
                    <ThemedText style={[styles.tableRowText, { flex: 1, textAlign: 'right' }]}>
                      {Number(d.CostPerGram || 0).toFixed(2)}
                    </ThemedText>
                    <ThemedText style={[styles.tableRowText, { flex: 0.8, textAlign: 'right' }]}>
                      {Number(d.SMC || 0).toFixed(2)}
                    </ThemedText>
                    <ThemedText style={[styles.tableRowText, { flex: 0.7, textAlign: 'center' }]}>
                      {d.PCS}
                    </ThemedText>
                    <ThemedText style={[styles.tableRowText, styles.amountCell, { flex: 1.2, textAlign: 'right' }]}>
                      {Number(d.TotalValue || 0).toFixed(2)}
                    </ThemedText>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>

        </View>

        {/* RIGHT SUMMARY PANEL */}
        <View style={styles.rightPane}>
          {/* Sale Mode Badge */}
          <View style={styles.saleBadgeCard}>
            <ThemedText style={styles.saleBadgeText}>
              {headerState.TaxMode.toUpperCase()} SALES
            </ThemedText>
          </View>

          {/* Totals Breakdown Card */}
          <View style={[styles.goldCard, { marginTop: 4 }]}>
            <View style={[styles.cardHeaderBanner, { paddingVertical: 5, paddingHorizontal: 10 }]}>
              <View style={styles.headerIconBadgeSmall}>
                <Ionicons name="calculator-outline" size={14} color="#B48218" />
              </View>
              <ThemedText style={[styles.cardHeaderTitleSmall, { fontSize: 12.5 }]}>Invoice Summary</ThemedText>
            </View>

            <View style={[styles.cardBody, { paddingVertical: 4, paddingHorizontal: 10 }]}>
              <View style={[styles.totalRow, { paddingVertical: 4 }]}>
                <ThemedText style={styles.totalLbl}>Total Qty</ThemedText>
                <ThemedText style={styles.totalVal}>{paymentState.TotalQty}</ThemedText>
              </View>
              <View style={[styles.totalRow, { paddingVertical: 4 }]}>
                <ThemedText style={styles.totalLbl}>Sales Amount</ThemedText>
                <ThemedText style={styles.totalVal}>$ {paymentState.TotalSalesAmt}</ThemedText>
              </View>
              <View style={[styles.totalRow, { paddingVertical: 4 }]}>
                <ThemedText style={styles.totalLbl}>Net Discount</ThemedText>
                <TextInput
                  style={[styles.formInput, { width: 70, height: 24, textAlign: 'right', fontSize: 11, marginLeft: 12 }]}
                  value={paymentState.NetDiscount}
                  onChangeText={(val) => updatePayment('NetDiscount', val)}
                  keyboardType="numeric"
                />
              </View>
              <View style={[styles.totalRow, { paddingVertical: 4 }]}>
                <ThemedText style={styles.totalLbl}>Net Value</ThemedText>
                <ThemedText style={styles.totalVal}>$ {paymentState.NetValue}</ThemedText>
              </View>
              <View style={[styles.totalRow, { borderBottomWidth: 0, paddingVertical: 4 }]}>
                <ThemedText style={styles.totalLbl}>Tax (GST 9%)</ThemedText>
                <ThemedText style={[styles.totalVal, { color: '#9E6D08' }]}>
                  $ {paymentState.Tax}
                </ThemedText>
              </View>
            </View>
          </View>

          {/* Grand Net Total Display */}
          <View style={[styles.grandTotalCard, { marginTop: 4, paddingVertical: 14, flex: 1, justifyContent: 'center' }]}>
            <ThemedText style={styles.grandTotalLabel}>Net Total Payable</ThemedText>
            <ThemedText style={styles.grandTotalValue}>
              ${Number(paymentState.GrandTotal || 0).toFixed(2)}
            </ThemedText>
          </View>
        </View>
      </View>

      {/* LINE DETAIL SECTION (INSERT / UPDATE) */}
      <View style={[styles.imageMatchedModalCard, { width: '100%', maxWidth: '100%', borderRadius: 0, borderWidth: 0, borderTopWidth: 1, borderTopColor: '#E8DCB8', elevation: 0, shadowOpacity: 0 }]}>
        {/* Body: Inputs matching the exact horizontal screenshot layout with Action Buttons at the end */}
        <View style={styles.imageMatchedBodyRow}>
          {/* 1. Inventory Code with inline ... lookup button */}
          <View style={[styles.imageMatchedFieldCol, { flex: 1.5, minWidth: 125, marginRight: 4 }]}>
            <ThemedText style={styles.imageMatchedFieldLabel}>Inventory Code</ThemedText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <TextInput
                ref={inventoryCodeRef}
                style={[styles.imageMatchedInput, { flex: 1, minWidth: 0, paddingHorizontal: 6 }]}
                value={currentDetail.InventoryCode}
                onChangeText={(text) => updateDetail('InventoryCode', text)}
                onBlur={() => handleInventoryCodeBlur(false)}
                onSubmitEditing={() => handleInventoryCodeBlur(true)}
                returnKeyType="next"
                placeholder="Select..."
                placeholderTextColor="#9E8D77"
              />
              <TouchableOpacity
                style={[styles.imageMatchedStandaloneLookupBtn, { width: 22, flexShrink: 0 }]}
                onPress={fetchInventory}
                activeOpacity={0.7}
              >
                <ThemedText style={styles.imageMatchedLookupBtnText}>...</ThemedText>
              </TouchableOpacity>
            </View>
          </View>

          {/* 1.5 Class */}
          <View style={[styles.imageMatchedFieldCol, { flex: 0.6, minWidth: 45, marginLeft: 2 }]}>
            <ThemedText style={styles.imageMatchedFieldLabel}>Class</ThemedText>
            <TextInput
              style={[styles.imageMatchedInput, styles.readonlyInputStyle, { textAlign: 'center', fontWeight: 'bold', paddingHorizontal: 4, minWidth: 0 }]}
              value={currentDetail.Class}
              editable={false}
              placeholder=""
              placeholderTextColor="#9E8D77"
            />
          </View>

          {/* 2. Description */}
          <View style={[styles.imageMatchedFieldCol, { flex: 2, minWidth: 130 }]}>
            <ThemedText style={styles.imageMatchedFieldLabel}>Description</ThemedText>
            <TextInput
              style={[styles.imageMatchedInput, styles.readonlyInputStyle, { paddingHorizontal: 6 }]}
              value={currentDetail.Description}
              editable={false}
              placeholder=""
              placeholderTextColor="#9E8D77"
            />
          </View>

          {/* 3. Weight */}
          <View style={[styles.imageMatchedFieldCol, { flex: 0.8, minWidth: 55 }]}>
            <ThemedText style={styles.imageMatchedFieldLabel}>Weight</ThemedText>
            <TextInput
              ref={weightRef}
              style={[styles.imageMatchedInput, { textAlign: 'right', paddingHorizontal: 4 }]}
              value={currentDetail.Weight}
              onChangeText={(text) => updateDetail('Weight', text.replace(/[^0-9.]/g, ''))}
              onSubmitEditing={() => focusField(goldLossRef)}
              returnKeyType="next"
              keyboardType="numeric"
              placeholder=""
              placeholderTextColor="#9E8D77"
            />
          </View>

          {/* 4. Gold Loss */}
          <View style={[styles.imageMatchedFieldCol, { flex: 0.8, minWidth: 55 }]}>
            <ThemedText style={styles.imageMatchedFieldLabel}>Gold Loss</ThemedText>
            <TextInput
              ref={goldLossRef}
              style={[styles.imageMatchedInput, { textAlign: 'right', paddingHorizontal: 4 }]}
              value={currentDetail.GoldLoss}
              onChangeText={(text) => updateDetail('GoldLoss', text.replace(/[^0-9.]/g, ''))}
              onSubmitEditing={() => focusField(costPerGramRef)}
              returnKeyType="next"
              keyboardType="numeric"
              placeholder=""
              placeholderTextColor="#9E8D77"
            />
          </View>

          {/* 5. Cost/g */}
          <View style={[styles.imageMatchedFieldCol, { flex: 0.8, minWidth: 55 }]}>
            <ThemedText style={styles.imageMatchedFieldLabel}>Cost/g</ThemedText>
            <TextInput
              ref={costPerGramRef}
              style={[styles.imageMatchedInput, { textAlign: 'right', paddingHorizontal: 4 }]}
              value={currentDetail.CostPerGram}
              onChangeText={(text) => updateDetail('CostPerGram', text.replace(/[^0-9.]/g, ''))}
              onSubmitEditing={() => {
                const isPcsEditable = currentDetail.ClassSalesType === 'P' || currentDetail.ClassSalesType === 'B' || (currentDetail.Class || '').toUpperCase() === 'P';
                focusField(isPcsEditable ? pcsRef : smcRef);
              }}
              returnKeyType="next"
              keyboardType="numeric"
              placeholder=""
              placeholderTextColor="#9E8D77"
            />
          </View>

          {/* 6. PCS */}
          <View style={[styles.imageMatchedFieldCol, { flex: 0.5, minWidth: 40 }]}>
            <ThemedText style={[styles.imageMatchedFieldLabel, { textAlign: 'center' }]}>PCS</ThemedText>
            <TextInput
              ref={pcsRef}
              style={[
                styles.imageMatchedInput,
                { textAlign: 'center', paddingHorizontal: 2 },
                (currentDetail.ClassSalesType !== 'P' && currentDetail.ClassSalesType !== 'B' && (currentDetail.Class || '').toUpperCase() !== 'P') && styles.readonlyInputStyle
              ]}
              value={currentDetail.PCS}
              onChangeText={(text) => updateDetail('PCS', text.replace(/[^0-9]/g, ''))}
              onSubmitEditing={() => focusField(smcRef)}
              returnKeyType="next"
              editable={currentDetail.ClassSalesType === 'P' || currentDetail.ClassSalesType === 'B' || (currentDetail.Class || '').toUpperCase() === 'P'}
              keyboardType="numeric"
              placeholder="1"
              placeholderTextColor="#9E8D77"
            />
          </View>

          {/* 7. SMC */}
          <View style={[styles.imageMatchedFieldCol, { flex: 0.8, minWidth: 55 }]}>
            <ThemedText style={styles.imageMatchedFieldLabel}>SMC</ThemedText>
            <TextInput
              ref={smcRef}
              style={[styles.imageMatchedInput, { textAlign: 'right', paddingHorizontal: 4 }]}
              value={currentDetail.SMC}
              onChangeText={(text) => updateDetail('SMC', text.replace(/[^0-9.]/g, ''))}
              onSubmitEditing={() => focusField(totalValueRef)}
              returnKeyType="next"
              keyboardType="numeric"
              placeholder=""
              placeholderTextColor="#9E8D77"
            />
          </View>

          {/* 8. GST */}
          <View style={[styles.imageMatchedFieldCol, { flex: 0.8, minWidth: 55 }]}>
            <ThemedText style={styles.imageMatchedFieldLabel}>GST</ThemedText>
            <TextInput
              style={[styles.imageMatchedInput, styles.readonlyInputStyle, { textAlign: 'right', paddingHorizontal: 4 }]}
              value={currentDetail.GST}
              editable={false}
              placeholder=""
              placeholderTextColor="#9E8D77"
            />
          </View>

          {/* 9. Total Value */}
          <View style={[styles.imageMatchedFieldCol, { flex: 1, minWidth: 70 }]}>
            <ThemedText style={styles.imageMatchedFieldLabel}>Total Value</ThemedText>
            <TextInput
              ref={totalValueRef}
              style={[styles.imageMatchedInput, { textAlign: 'right', fontWeight: 'bold', paddingHorizontal: 4 }]}
              value={currentDetail.TotalValue}
              onFocus={() => {
                if (!isTotalValueModified) {
                  setOriginalTotalValue(currentDetail.TotalValue || '');
                }
              }}
              onChangeText={(text) => {
                const cleaned = text.replace(/[^0-9.]/g, '');
                if (!isTotalValueModified) {
                  setOriginalTotalValue(currentDetail.TotalValue || '');
                }
                setIsTotalValueModified(true);
                setCostAdminAuthorized(false);
                updateDetail('TotalValue', cleaned);
              }}
              onSubmitEditing={() => {
                if (isTotalValueModified && !costAdminAuthorized) {
                  openCostAdminModal();
                } else {
                  addItem();
                }
              }}
              returnKeyType="done"
              keyboardType="numeric"
              placeholder=""
              placeholderTextColor="#9E8D77"
            />
          </View>

          {/* 10. Action Buttons (Clear Item & Add Item) positioned directly after Total Value */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end', paddingBottom: 1, marginLeft: 4 }}>


            <TouchableOpacity
              style={[styles.imageMatchedAddBtn, { height: 26, justifyContent: 'center', paddingHorizontal: 10 }]}
              onPress={() => addItem(false)}
              activeOpacity={0.8}
            >
              <ThemedText style={styles.imageMatchedAddBtnText}>
                {selectedIndex !== null ? 'Update Item' : '+ Add Item'}
              </ThemedText>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.imageMatchedClearBtn, { height: 26, justifyContent: 'center', paddingHorizontal: 8 }]}
              onPress={() => {
                setSelectedIndex(null);
                setCurrentDetail({
                  InventoryCode: '', Description: '', Class: '', Weight: '', GoldLoss: '', CostPerGram: '', SMC: '', PCS: '1', TotalValue: '', GST: ''
                });
              }}
              activeOpacity={0.8}
            >
              <ThemedText style={styles.imageMatchedClearBtnText}>Clear Item</ThemedText>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* FOOTER AUDIT STATUS BAR - Docked at the bottom of the screen */}
      <View style={styles.footerStatusBar}>
        <View style={styles.footerCol}>
          <ThemedText style={styles.footerLabel}>Location</ThemedText>
          <ThemedText style={styles.footerVal}>{auditStats.LocationCode || headerState.LocationCode || ''}</ThemedText>
        </View>
        <View style={styles.footerCol}>
          <ThemedText style={styles.footerLabel}>Terminal</ThemedText>
          <ThemedText style={styles.footerVal}>{auditStats.TerminalCode || headerState.TerminalCode || ''}</ThemedText>
        </View>
        <View style={styles.footerCol}>
          <ThemedText style={styles.footerLabel}>LAST SALESMAN</ThemedText>
          <View style={{ width: '100%', alignItems: 'center', justifyContent: 'center' }}>
            <ThemedText style={[styles.footerVal, { textAlign: 'center', alignSelf: 'center' }]}>
              {auditStats.LastSalesMan || '0'}
            </ThemedText>
          </View>
        </View>
        <View style={styles.footerCol}>
          <ThemedText style={styles.footerLabel}>Last Bill No</ThemedText>
          <ThemedText style={styles.footerVal}>{auditStats.LastBillNo || '0'}</ThemedText>
        </View>
        <View style={styles.footerCol}>
          <ThemedText style={styles.footerLabel}>Last Bill Amt</ThemedText>
          <ThemedText style={styles.footerVal}>${auditStats.LastBillAmount || '0.00'}</ThemedText>
        </View>
        <View style={styles.footerCol}>
          <ThemedText style={styles.footerLabel}>Next Invoice No</ThemedText>
          <ThemedText style={styles.footerVal}>{auditStats.NextInvoiceNo || '0'}</ThemedText>
        </View>
        <View style={styles.footerCol}>
          <ThemedText style={styles.footerLabel}>Total Sales Amt</ThemedText>
          <ThemedText style={[styles.footerVal, { color: '#9E6D08' }]}>
            ${paymentState.TotalSalesAmt || '0.00'}
          </ThemedText>
        </View>
        <View style={styles.footerCol}>
          <ThemedText style={styles.footerLabel}>Return Amount</ThemedText>
          <ThemedText style={styles.footerVal}>${paymentState.ReturnAmt || '0.00'}</ThemedText>
        </View>
      </View>

      {/* LOV SELECTION MODAL (Placed on top so it always layers in front of lineDetailModal) */}
      <Modal visible={lovVisible} animationType="fade" transparent onRequestClose={() => setLovVisible(false)}>
        <TouchableWithoutFeedback onPress={() => setLovVisible(false)}>
          <View style={[styles.modalOverlay, { zIndex: 99999 }]}>
            <TouchableWithoutFeedback>
              <View style={[styles.lovModalContainer, { zIndex: 100000 }]}>
                <View style={styles.modalHeader}>
                  <View style={styles.headerTitleContainer}>
                    <View style={styles.headerIconBadgeSmall}>
                      <Ionicons name="search" size={14} color="#B48218" />
                    </View>
                    <ThemedText style={styles.modalTitle}>{lovTitle}</ThemedText>
                  </View>
                  <TouchableOpacity onPress={() => setLovVisible(false)} style={styles.modalCloseBtn}>
                    <Ionicons name="close" size={20} color="#3B2D17" />
                  </TouchableOpacity>
                </View>

                <View style={{ padding: 12 }}>
                  <View style={styles.modalSearchBox}>
                    <Ionicons name="search-outline" size={15} color="#8F816E" style={{ marginRight: 6 }} />
                    <TextInput
                      style={styles.modalSearchInput}
                      placeholder="Search options..."
                      placeholderTextColor="#8F816E"
                      value={lovSearch}
                      onChangeText={handleLovSearch}
                      autoFocus
                    />
                  </View>

                  {lovColumns.length > 0 && (
                    <View style={styles.lovHeaderRow}>
                      {lovColumns.map((col, i) => (
                        <ThemedText key={i} style={[styles.lovHeaderText, { flex: 1 }]}>
                          {col}
                        </ThemedText>
                      ))}
                    </View>
                  )}

                  <FlatList
                    data={filteredLovData}
                    keyExtractor={(_, index) => index.toString()}
                    style={{ maxHeight: 320 }}
                    renderItem={({ item, index }) => (
                      <TouchableOpacity
                        style={[
                          styles.lovItemRow,
                          index % 2 === 1 && { backgroundColor: '#FCFAF6' }
                        ]}
                        activeOpacity={0.7}
                        onPress={() => onLovSelect?.(item)}
                      >
                        {lovColumns.map((col, i) => {
                          let val = String(item[col] || '');
                          if (val.includes('T') && val.endsWith('Z')) val = val.split('T')[0];
                          return (
                            <ThemedText
                              key={i}
                              style={[
                                styles.lovItemText,
                                { flex: 1 },
                                i === 0 && { fontWeight: 'bold', color: '#8D6409' }
                              ]}
                            >
                              {val}
                            </ThemedText>
                          );
                        })}
                      </TouchableOpacity>
                    )}
                  />
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* DATE PICKER MODAL */}
      <Modal visible={datePickerVisible} transparent={true} animationType="fade" onRequestClose={() => setDatePickerVisible(false)}>
        <TouchableWithoutFeedback onPress={() => setDatePickerVisible(false)}>
          <View style={[styles.modalOverlay, { zIndex: 99999 }]}>
            <TouchableWithoutFeedback>
              {renderCalendar()}
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* REPRINT BILL MODAL (PnlReprint in VB: txtRePrintBillNo, btnReprintOK, btnReprintCancel) */}
      <Modal visible={reprintModalVisible} transparent animationType="fade" onRequestClose={() => setReprintModalVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setReprintModalVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={[styles.passwordModalContent, { maxWidth: 330, width: '100%' }]}>
              <View style={styles.passwordModalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={styles.headerIconBadgeSmall}>
                    <Ionicons name="print-outline" size={14} color="#B48218" />
                  </View>
                  <ThemedText style={styles.passwordModalTitle}>RePrint Bill</ThemedText>
                </View>
                <TouchableOpacity onPress={() => setReprintModalVisible(false)} style={{ padding: 4 }}>
                  <Ionicons name="close" size={18} color="#3B2D17" />
                </TouchableOpacity>
              </View>

              <View style={{ padding: 16 }}>
                <ThemedText style={{ fontSize: 11, color: '#554428', marginBottom: 6, fontWeight: 'bold' }}>
                  Bill / Invoice Number
                </ThemedText>
                <TextInput
                  style={[styles.formInput, { height: 34, marginBottom: 14 }]}
                  value={reprintBillNo}
                  onChangeText={setReprintBillNo}
                  placeholder="e.g. HQ01000148"
                  placeholderTextColor="#9E8D77"
                  autoFocus
                  onSubmitEditing={executeRePrint}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.clearBtn, { flex: 1, justifyContent: 'center' }]}
                    onPress={() => {
                      setReprintModalVisible(false);
                      setReprintBillNo('');
                    }}
                    activeOpacity={0.8}
                  >
                    <ThemedText style={styles.clearBtnText}>Cancel</ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.clearBtn, { flex: 1, justifyContent: 'center' }]}
                    onPress={async () => {
                      const trimmed = (reprintBillNo || '').trim();
                      if (!trimmed) {
                        showToast('Validation Error: Please enter a Bill No', 'error');
                        return;
                      }
                      setReprintModalVisible(false);
                      handleDownloadPdf(trimmed, true);
                    }}
                    disabled={loading}
                    activeOpacity={0.8}
                  >
                    <ThemedText style={styles.clearBtnText}>PDF</ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.clearBtn, { flex: 1, justifyContent: 'center' }]}
                    onPress={async () => {
                      const trimmed = (reprintBillNo || '').trim();
                      if (!trimmed) {
                        showToast('Validation Error: Please enter a Bill No', 'error');
                        return;
                      }
                      setReprintModalVisible(false);
                      handleDownloadExcel(trimmed, true);
                    }}
                    disabled={loading}
                    activeOpacity={0.8}
                  >
                    <ThemedText style={styles.clearBtnText}>Excel</ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.saveBtn, { flex: 1.2, justifyContent: 'center' }]}
                    onPress={executeRePrint}
                    disabled={loading}
                    activeOpacity={0.8}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color="#9E6D08" />
                    ) : (
                      <ThemedText style={styles.saveBtnText}>Print</ThemedText>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* CONFIRM BILL CANCELLATION MODAL */}
      <Modal visible={cancelModalVisible} transparent animationType="fade" onRequestClose={() => setCancelModalVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setCancelModalVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={[styles.passwordModalContent, { maxWidth: 330, width: '100%' }]}>
              <View style={[styles.passwordModalHeader, { backgroundColor: '#FDECEA', borderBottomColor: '#F5C6CB' }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={[styles.headerIconBadgeSmall, { backgroundColor: '#FCE8E6', borderColor: '#F5C6CB' }]}>
                    <Ionicons name="trash-outline" size={14} color="#D93829" />
                  </View>
                  <ThemedText style={[styles.passwordModalTitle, { color: '#842029' }]}>Confirm Cancellation</ThemedText>
                </View>
                <TouchableOpacity onPress={() => setCancelModalVisible(false)} style={{ padding: 4 }}>
                  <Ionicons name="close" size={18} color="#842029" />
                </TouchableOpacity>
              </View>
              <View style={{ padding: 18, alignItems: 'center' }}>
                <Ionicons name="warning-outline" size={36} color="#D93829" style={{ marginBottom: 10 }} />
                <ThemedText style={{ fontSize: 13, color: '#3B2D17', textAlign: 'center', marginBottom: 4, fontWeight: 'bold' }}>
                  Cancel Bill {headerState.InvoiceNo}?
                </ThemedText>
                <ThemedText style={{ fontSize: 11.5, color: '#666', textAlign: 'center', marginBottom: 16 }}>
                  Are you sure you want to cancel this bill? This cannot be undone.
                </ThemedText>
                <View style={{ flexDirection: 'row', gap: 12, width: '100%' }}>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.clearBtn, { flex: 1, justifyContent: 'center' }]}
                    onPress={() => setCancelModalVisible(false)}
                    activeOpacity={0.7}
                  >
                    <ThemedText style={styles.clearBtnText}>No</ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.destructiveBtn, { flex: 1, justifyContent: 'center', backgroundColor: '#D93829', borderColor: '#D93829' }]}
                    onPress={executeCancelBill}
                    activeOpacity={0.8}
                    disabled={loading}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <ThemedText style={[styles.destructiveBtnText, { color: '#FFFFFF' }]}>Yes, Cancel</ThemedText>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* SAVE & PRINT CONFIRMATION MODAL (MsgBox: "Do you want to print ?") */}
      <Modal visible={!!printConfirmInvoiceNo} transparent animationType="fade" onRequestClose={() => setPrintConfirmInvoiceNo(null)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setPrintConfirmInvoiceNo(null)}>
          <TouchableWithoutFeedback>
            <View style={[styles.passwordModalContent, { maxWidth: 320, width: '100%' }]}>
              <View style={styles.passwordModalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={styles.headerIconBadgeSmall}>
                    <Ionicons name="print-outline" size={14} color="#B48218" />
                  </View>
                  <ThemedText style={styles.passwordModalTitle}>Print Invoice</ThemedText>
                </View>
                <TouchableOpacity onPress={() => setPrintConfirmInvoiceNo(null)} style={{ padding: 4 }}>
                  <Ionicons name="close" size={18} color="#3B2D17" />
                </TouchableOpacity>
              </View>
              <View style={{ padding: 18, alignItems: 'center' }}>
                <Ionicons name="print-outline" size={36} color="#8D6409" style={{ marginBottom: 12 }} />
                <ThemedText style={{ fontSize: 13, color: '#3B2D17', textAlign: 'center', marginBottom: 16 }}>
                  Do you want to print ?
                </ThemedText>
                <View style={{ flexDirection: 'row', gap: 8, width: '100%' }}>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.clearBtn, { flex: 1, justifyContent: 'center' }]}
                    onPress={() => setPrintConfirmInvoiceNo(null)}
                    activeOpacity={0.7}
                  >
                    <ThemedText style={styles.clearBtnText}>Cancel</ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.clearBtn, { flex: 1, justifyContent: 'center' }]}
                    onPress={() => {
                      const invNoToPrint = printConfirmInvoiceNo;
                      setPrintConfirmInvoiceNo(null);
                      if (invNoToPrint) {
                        handleDownloadPdf(invNoToPrint, false);
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <ThemedText style={styles.clearBtnText}>PDF</ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.clearBtn, { flex: 1, justifyContent: 'center' }]}
                    onPress={() => {
                      const invNoToPrint = printConfirmInvoiceNo;
                      setPrintConfirmInvoiceNo(null);
                      if (invNoToPrint) {
                        handleDownloadExcel(invNoToPrint, false);
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <ThemedText style={styles.clearBtnText}>Excel</ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.saveBtn, { flex: 1.2, justifyContent: 'center' }]}
                    onPress={() => {
                      const invNoToPrint = printConfirmInvoiceNo;
                      setPrintConfirmInvoiceNo(null);
                      if (invNoToPrint) {
                        subPrintBill(invNoToPrint, false);
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <ThemedText style={styles.saveBtnText}>Print</ThemedText>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* ================= SUPER ADMIN / COST CHANGE PASSWORD MODAL ================= */}
      <Modal
        visible={costAdminModalVisible}
        transparent
        animationType="fade"
        onRequestClose={cancelCostAdminVerification}
      >
        <TouchableOpacity
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.45)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 16,
          }}
          activeOpacity={1}
          onPress={cancelCostAdminVerification}
        >
          <TouchableWithoutFeedback>
            <View
              style={{
                width: '100%',
                maxWidth: 360,
                backgroundColor: '#FFFFFF',
                borderRadius: 10,
                borderWidth: 1,
                borderColor: '#D8C59A',
                padding: 18,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <ThemedText style={{ fontSize: 15, fontWeight: 'bold', color: '#3B2D17' }}>
                  Super Admin Authorization
                </ThemedText>
                <TouchableOpacity onPress={cancelCostAdminVerification}>
                  <Ionicons name="close" size={20} color="#5C4A28" />
                </TouchableOpacity>
              </View>

              <ThemedText style={{ fontSize: 12, color: '#5C4A28', marginBottom: 10 }}>
                Total Value was modified. Enter Admin / Super Admin password to proceed.
              </ThemedText>

              <TextInput
                ref={costAdminPasswordRef}
                style={[styles.imageMatchedInput, { height: 36, paddingHorizontal: 10, marginBottom: 14 }]}
                value={costAdminPassword}
                onChangeText={setCostAdminPassword}
                onSubmitEditing={verifyCostAdminPassword}
                onKeyPress={(e: any) => {
                  if (e?.nativeEvent?.key === 'Escape') {
                    cancelCostAdminVerification();
                  }
                }}
                secureTextEntry
                autoFocus
                placeholder="Enter Password"
                placeholderTextColor="#9E8D77"
              />

              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.clearBtn, { paddingHorizontal: 14, paddingVertical: 6 }]}
                  onPress={cancelCostAdminVerification}
                  disabled={verifyingCostAdmin}
                >
                  <ThemedText style={styles.clearBtnText}>Cancel</ThemedText>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.saveBtn, { paddingHorizontal: 16, paddingVertical: 6 }]}
                  onPress={verifyCostAdminPassword}
                  disabled={verifyingCostAdmin}
                >
                  {verifyingCostAdmin ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <ThemedText style={styles.saveBtnText}>OK</ThemedText>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
      {/* ================= NET TOTAL / DISCOUNT MODAL (PnlNetAmount in frmGPOS.vb) ================= */}
      <Modal
        visible={netTotalModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNetTotalModalVisible(false)}
      >
        <TouchableOpacity
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.45)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 16,
          }}
          activeOpacity={1}
          onPress={() => setNetTotalModalVisible(false)}
        >
          <TouchableWithoutFeedback>
            <View
              style={{
                width: '100%',
                maxWidth: 340,
                backgroundColor: '#FFFFFF',
                borderRadius: 10,
                borderWidth: 1,
                borderColor: '#D8C59A',
                padding: 18,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <ThemedText style={{ fontSize: 15, fontWeight: 'bold', color: '#3B2D17' }}>
                  Net Total Adjustment
                </ThemedText>
                <TouchableOpacity onPress={() => setNetTotalModalVisible(false)}>
                  <Ionicons name="close" size={20} color="#5C4A28" />
                </TouchableOpacity>
              </View>

              <ThemedText style={{ fontSize: 12, color: '#5C4A28', marginBottom: 4 }}>
                Net Discount (%)
              </ThemedText>
              <TextInput
                style={[styles.imageMatchedInput, { height: 34, paddingHorizontal: 10, marginBottom: 10, textAlign: 'right' }]}
                value={netDiscountPercInput}
                onChangeText={(t) => {
                  const cleaned = t.replace(/[^0-9.]/g, '');
                  setNetDiscountPercInput(cleaned);
                  const salesAmt = parseFloat(paymentState.TotalSalesAmt) || 0;
                  const pct = parseFloat(cleaned) || 0;
                  setNetAmountInput(Math.max(0, salesAmt - (salesAmt * pct) / 100).toFixed(2));
                }}
                keyboardType="numeric"
                placeholder="0.00"
                placeholderTextColor="#9E8D77"
              />

              <ThemedText style={{ fontSize: 12, color: '#5C4A28', marginBottom: 4 }}>
                Net Amount ($)
              </ThemedText>
              <TextInput
                style={[styles.imageMatchedInput, { height: 34, paddingHorizontal: 10, marginBottom: 14, textAlign: 'right' }]}
                value={netAmountInput}
                onChangeText={(t) => {
                  setNetDiscountPercInput('');
                  setNetAmountInput(t.replace(/[^0-9.]/g, ''));
                }}
                onSubmitEditing={applyNetTotalAdjustment}
                keyboardType="numeric"
                autoFocus
                placeholder="0.00"
                placeholderTextColor="#9E8D77"
              />

              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.clearBtn, { paddingHorizontal: 14, paddingVertical: 6 }]}
                  onPress={() => setNetTotalModalVisible(false)}
                >
                  <ThemedText style={styles.clearBtnText}>Cancel</ThemedText>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.saveBtn, { paddingHorizontal: 16, paddingVertical: 6 }]}
                  onPress={applyNetTotalAdjustment}
                >
                  <ThemedText style={styles.saveBtnText}>OK</ThemedText>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FBF9F5',
  },

  // ===== HEADER BAR =====
  headerBar: {
    height: 48,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EBE2D2',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    padding: 6,
    borderRadius: 6,
    backgroundColor: '#FAF5EA',
    borderWidth: 1,
    borderColor: '#E8DCB8',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '400',
    letterSpacing: 1,
    color: '#3B2D17',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    gap: 4,
    minHeight: 28,
  },
  saveBtn: {
    backgroundColor: '#F9F2E2',
    borderColor: '#B8903B',
  },
  saveBtnText: {
    color: '#9E6D08',
    fontSize: 12,
    fontWeight: 'bold',
  },
  clearBtn: {
    backgroundColor: '#FFFFFF',
    borderColor: '#DFD5C3',
  },
  clearBtnText: {
    color: '#5C4A28',
    fontSize: 12,
    fontWeight: 'bold',
  },
  secondaryGoldBtn: {
    backgroundColor: '#FAF5EA',
    borderColor: '#D8C59A',
  },
  secondaryGoldBtnText: {
    color: '#9E6D08',
    fontSize: 12,
    fontWeight: 'bold',
  },
  destructiveBtn: {
    backgroundColor: '#FFFFFF',
    borderColor: '#F2A8A2',
  },
  destructiveBtnText: {
    color: '#D93829',
    fontSize: 12,
    fontWeight: 'bold',
  },

  // Customer Type Button
  customerTypeBtn: {
    backgroundColor: '#FFF6F6',
    borderWidth: 1,
    borderColor: '#F2A8A2',
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  customerTypeBtnText: {
    color: '#D93829',
    fontSize: 11,
    fontWeight: 'bold',
  },

  // ===== CONTENT BODY =====
  contentBody: {
    flex: 1,
    flexDirection: 'row',
    padding: 8,
    gap: 8,
  },
  leftPane: {
    flex: 1,
    flexDirection: 'column',
  },
  rightPane: {
    width: 230,
    flexDirection: 'column',
  },
  topSplitRow: {
    flexDirection: 'row',
    gap: 8,
  },

  // ===== LUXURY GOLD CARD =====
  goldCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E8DCB8',
    shadowColor: '#A38035',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
    overflow: 'hidden',
  },
  cardHeaderBanner: {
    backgroundColor: '#F5E7CA',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#E2D3B3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIconBadgeSmall: {
    width: 20,
    height: 20,
    borderRadius: 4,
    backgroundColor: '#FFF8EA',
    borderWidth: 1,
    borderColor: '#E2D2AF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderTitleSmall: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: '#3B2D17',
    letterSpacing: 0.3,
  },
  cardBody: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },

  // ===== CLASS RATES CARD =====
  classRatesCard: {
    width: 170,
  },
  classRatesTableHeader: {
    flexDirection: 'row',
    backgroundColor: '#FCFAF6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: '#F0E6D4',
  },
  classRatesHeadCell: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#6E5528',
  },
  classRateRow: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: '#F5EFE4',
  },
  classRateRowSelected: {
    backgroundColor: '#FFF6DF',
    borderLeftWidth: 3,
    borderLeftColor: '#B8903B',
  },
  classRateText: {
    fontSize: 11,
    color: '#3B2D17',
  },

  // ===== FORM ROWS & INPUTS =====
  formGridRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
    borderBottomWidth: 1,
    borderBottomColor: '#F7F2E9',
    gap: 8,
  },
  formRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  formLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#4A3B2C',
    marginRight: 6,
    flexShrink: 0,
  },
  inputWithLookup: {
    flexDirection: 'row',
    flex: 1,
    alignItems: 'center',
    minWidth: 0,
  },
  formInput: {
    height: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2D7C5',
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 0,
    fontSize: 11,
    color: '#2B2118',
    flex: 1,
    minWidth: 40,
  },
  inputAttached: {
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
  },
  attachedLookupBtn: {
    width: 22,
    height: 24,
    flexShrink: 0,
    backgroundColor: '#FAF5EA',
    borderWidth: 1,
    borderColor: '#D4C3A3',
    borderRadius: 5,
    marginLeft: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachedLookupText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#6E5528',
    letterSpacing: 1,
    marginTop: -2,
  },
  inputSubLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#4A3B2C',
  },

  // Custom Controls
  radioContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 6,
  },
  radioCircle: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#C4B69C',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  radioCircleSelected: {
    borderColor: '#B8903B',
  },
  radioInner: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#B8903B',
  },
  checkboxSquare: {
    width: 14,
    height: 14,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: '#C4B69C',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  checkboxSquareSelected: {
    backgroundColor: '#B8903B',
    borderColor: '#B8903B',
  },
  radioLabel: {
    fontSize: 11,
    color: '#3B2D17',
  },

  // ===== 100% FULL-WIDTH DATA TABLE =====
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#F5E7CA',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2D3B3',
  },
  tableHeadCell: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#3B2D17',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3EBDD',
  },
  tableRowSelected: {
    backgroundColor: '#FFF6DF',
    borderLeftWidth: 3,
    borderLeftColor: '#B8903B',
  },
  tableRowText: {
    fontSize: 11,
    color: '#3B2D17',
  },
  codeCell: {
    fontWeight: 'bold',
    color: '#8D6409',
  },
  amountCell: {
    fontWeight: 'bold',
    color: '#9E6D08',
  },
  emptyTableContainer: {
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  emptyTableText: {
    fontSize: 11,
    color: '#8F816E',
  },

  // ===== ITEM INPUT ROW =====
  itemLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#5C4A28',
    marginBottom: 2,
  },
  itemInput: {
    height: 26,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2D7C5',
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 0,
    fontSize: 11,
    color: '#2B2118',
  },

  // ===== RIGHT SUMMARY CARD =====
  saleBadgeCard: {
    backgroundColor: '#F5E7CA',
    borderWidth: 1,
    borderColor: '#E2D3B3',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  saleBadgeText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#8D6409',
    letterSpacing: 0.5,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#F5EFE4',
  },
  totalLbl: {
    fontSize: 11,
    fontWeight: '600',
    color: '#5C4A28',
    marginRight: 10,
  },
  totalVal: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#3B2D17',
  },
  grandTotalCard: {
    backgroundColor: '#FFF8EA',
    borderWidth: 1,
    borderColor: '#B8903B',
    borderRadius: 8,
    marginTop: 8,
    padding: 14,
    alignItems: 'center',
    shadowColor: '#B8903B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  grandTotalLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#8D6409',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  grandTotalValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#9E6D08',
    marginTop: 4,
  },

  // ===== FOOTER AUDIT STATUS BAR =====
  footerStatusBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EBE2D2',
    flexDirection: 'row',
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  footerCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#F2E8D7',
    textAlign: 'center' as any,
    paddingVertical: 1,
  },
  footerLabel: {
    width: '100%',
    fontSize: 8.5,
    fontWeight: '600',
    color: '#8F816E',
    textTransform: 'uppercase',
    textAlign: 'center',
    alignSelf: 'center',
  },
  footerVal: {
    width: '100%',
    fontSize: 10.5,
    fontWeight: 'bold',
    color: '#3B2D17',
    marginTop: 0,
    textAlign: 'center',
    alignSelf: 'center',
  },

  // ===== MODALS & CALENDAR =====
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30, 20, 10, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  passwordModalContent: {
    width: 320,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E8DCB8',
    overflow: 'hidden',
  },
  passwordModalHeader: {
    backgroundColor: '#F5E7CA',
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2D3B3',
  },
  passwordModalTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#3B2D17',
  },
  lovModalContainer: {
    width: '100%',
    maxWidth: 620,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E8DCB8',
    overflow: 'hidden',
  },
  modalHeader: {
    backgroundColor: '#F5E7CA',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#E2D3B3',
  },
  modalTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#3B2D17',
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2D7C5',
    borderRadius: 6,
    paddingHorizontal: 10,
    height: 32,
    marginBottom: 8,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 12,
    color: '#2B2118',
    paddingVertical: 0,
  },
  lovHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#F5E7CA',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2D3B3',
  },
  lovHeaderText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#3B2D17',
  },
  lovItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3EBDD',
  },
  lovItemText: {
    fontSize: 12,
    color: '#3B2D17',
  },

  // Calendar
  calendarContainer: {
    width: 290,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E8DCB8',
    padding: 14,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  calendarTitle: {
    fontWeight: 'bold',
    fontSize: 13,
    color: '#3B2D17',
  },
  calendarDayHeader: {
    width: 37,
    textAlign: 'center',
    fontWeight: 'bold',
    fontSize: 11,
    color: '#8D6409',
    marginBottom: 6,
  },
  calendarDayCell: {
    width: 37,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
  },
  calendarDayCellActive: {
    backgroundColor: '#B8903B',
  },
  calendarDayText: {
    fontSize: 12,
    color: '#3B2D17',
  },
  calendarDayTextActive: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },

  // Line Detail Modal Styling matching user screenshot
  imageMatchedModalCard: {
    width: '98%',
    maxWidth: 1400,
    backgroundColor: '#FFFDF9',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#E8DCB8',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  imageMatchedHeaderBanner: {
    backgroundColor: '#F7ECCF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#E6D7B4',
  },
  imageMatchedHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  imageMatchedIconBox: {
    width: 26,
    height: 26,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#D8C59A',
    backgroundColor: '#FFFDF9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageMatchedHeaderTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#3B2D17',
  },
  imageMatchedHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  imageMatchedClearBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBB27E',
    borderRadius: 6,
    paddingVertical: 5,
    paddingHorizontal: 14,
  },
  imageMatchedClearBtnText: {
    color: '#634917',
    fontSize: 12,
    fontWeight: 'bold',
  },
  imageMatchedAddBtn: {
    backgroundColor: '#FFF8E7',
    borderWidth: 1,
    borderColor: '#B8903B',
    borderRadius: 6,
    paddingVertical: 5,
    paddingHorizontal: 14,
  },
  imageMatchedAddBtnText: {
    color: '#8D6409',
    fontSize: 12,
    fontWeight: 'bold',
  },
  imageMatchedCloseBtn: {
    marginLeft: 6,
    padding: 4,
    borderRadius: 4,
    backgroundColor: '#EFE2C2',
  },
  imageMatchedBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#FFFFFF',
  },
  imageMatchedFieldCol: {
    justifyContent: 'flex-start',
  },
  imageMatchedFieldLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#554428',
    marginBottom: 3,
  },
  imageMatchedInputWithBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  imageMatchedInput: {
    height: 26,
    borderWidth: 1,
    borderColor: '#D8CDBA',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 0,
    fontSize: 11,
    color: '#3B2D17',
    backgroundColor: '#FFFFFF',
  },
  imageMatchedStandaloneLookupBtn: {
    width: 24,
    height: 26,
    backgroundColor: '#F7EDD5',
    borderWidth: 1,
    borderColor: '#D8CDBA',
    borderRadius: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageMatchedLookupBtn: {
    width: 28,
    height: 32,
    backgroundColor: '#F5EBD4',
    borderWidth: 1,
    borderLeftWidth: 0,
    borderColor: '#D8CDBA',
    borderTopRightRadius: 5,
    borderBottomRightRadius: 5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageMatchedLookupBtnText: {
    color: '#554428',
    fontWeight: 'bold',
    fontSize: 12,
  },
  readonlyInputStyle: {
    backgroundColor: '#FAF7F0',
    borderColor: '#E8DEC8',
    color: '#6E5528',
  },

  // Toast
  toast: {
    position: 'absolute',
    top: 56,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    zIndex: 9999,
    elevation: 6,
  },
  toastText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 12,
  },
});
