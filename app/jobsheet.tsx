import { ThemedText } from '@/components/themed-text';
import { API_BASE_URL } from '@/constants/api';
import { useThemeContext } from '@/contexts/ThemeContext';
import { useThemeColors } from '@/hooks/useThemeColors';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface DetailItem {
  JobSheetNo?: string;
  CatalogueCode: string;
  CategoryCode: string;
  Description: string;
  Weight: string;
  CostPerGram: string;
  MC: string;
  PCS: string;
  GoldLoss: string;
  TotalCost: string;
}

const API_URL = `${API_BASE_URL}/jobsheet`;

const getTodayDDMMYYYY = () => {
  const d = new Date();
  return `${d.getDate().toString().padStart(2, '0')}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getFullYear()}`;
};

export default function JobSheetScreen() {
  const themeColors = useThemeColors();
  const { accentColor } = useThemeContext();
  const { background: backgroundColor, card: cardColor, text: textColor, border: borderColor, primaryGold: GOLD_COLOR, subtitle: subtitleColor } = themeColors;
  const router = useRouter();

  const todayStr = getTodayDDMMYYYY();

  // Header State perfectly matching the tblJobSheetHeader schema
  const [headerState, setHeaderState] = useState({
    JobSheetNo: '', JobSheetDate: todayStr, PurchaseBillNo: '', PurchaseBillDate: todayStr, SupplierCode: '', SupplierName: '',
    TotalWeight24K: '', TotalMC: '', TotalPCS: '', TotalGoldLoss: '', CostPerGram: '',
    CurrencyCode: '', CurrencyName: '', CurrencyRate: '', GST: 22, TotalCost: '', PaymentType: 'C',
    BillClose: false, Remarks: '', TranType: '', TotalLocalCost: '', TotalForeignCost: '',
    ManualLocalCost: '', ManualForeignCost: '', ManualMC: '', ManualWeight: '', ManualGoldLoss: '',
    LocationCode: '', TaelGST: false, ManualAdjustment: '', FixStatus: 'U', SplCategory: false,
    Accessories: false, MatchJobSheetNo: '', MatchWeight: '', MatchPCS: '', SalesOrderNo: '',
    TaelPercent: '', TaelRate: '', ClassType: '', PaidAmount: '', BalanceAmount: '', DueDate: todayStr,
    GSTAmountDisplay: '' // display only
  });

  // Summary GST active state (matches ChkGST in VB frmJobSheet GroupBox2 Cost Summary)
  const [summaryGSTActive, setSummaryGSTActive] = useState(false);

  // Detail State
  const [details, setDetails] = useState<DetailItem[]>([]);
  const [currentDetail, setCurrentDetail] = useState<DetailItem>({
    CatalogueCode: '', CategoryCode: '', Description: '', Weight: '', CostPerGram: '', MC: '', PCS: '', GoldLoss: '', TotalCost: ''
  });

  // JobSheet LOV
  const [lovVisible, setLovVisible] = useState(false);
  const [lovData, setLovData] = useState<any[]>([]);

  // Supplier LOV
  const [supplierLovVisible, setSupplierLovVisible] = useState(false);
  const [supplierLovData, setSupplierLovData] = useState<any[]>([]);

  // Currency LOV
  const [currencyLovVisible, setCurrencyLovVisible] = useState(false);
  const [currencyLovData, setCurrencyLovData] = useState<any[]>([]);

  // Catalogue LOV
  const [catalogueLovVisible, setCatalogueLovVisible] = useState(false);
  const [catalogueLovData, setCatalogueLovData] = useState<any[]>([]);

  // TaelPercent LOV
  const [taelPercentLovVisible, setTaelPercentLovVisible] = useState(false);
  const [taelPercentLovData, setTaelPercentLovData] = useState<any[]>([]);

  // Sales Order (SO No) LOV
  const [salesOrderLovVisible, setSalesOrderLovVisible] = useState(false);
  const [salesOrderLovData, setSalesOrderLovData] = useState<any[]>([]);

  // Match JobSheet (Accessories='Y') State & LOV
  const [matchJobSheetVisible, setMatchJobSheetVisible] = useState(false);
  const [matchJobSheetLovVisible, setMatchJobSheetLovVisible] = useState(false);
  const [matchJobSheetLovData, setMatchJobSheetLovData] = useState<any[]>([]);
  const [matchAccessoriesData, setMatchAccessoriesData] = useState<any[]>([]);
  // Selected Detail Row for Edit/Delete
  const [selectedMatchRow, setSelectedMatchRow] = useState<any | null>(null);

  // Input Refs for Enter Key Navigation & Validation Focus
  const purchaseBillNoRef = useRef<TextInput>(null);
  const purchaseBillDateRef = useRef<TextInput>(null);
  const dueDateRef = useRef<TextInput>(null);
  const supplierCodeRef = useRef<TextInput>(null);
  const currencyCodeRef = useRef<TextInput>(null);
  const currencyRateRef = useRef<TextInput>(null);
  const costPerGramRef = useRef<TextInput>(null);
  const catalogueCodeRef = useRef<TextInput>(null);
  const weightRef = useRef<TextInput>(null);
  const goldLossRef = useRef<TextInput>(null);
  const detailCostPerGramRef = useRef<TextInput>(null);
  const mcRef = useRef<TextInput>(null);
  const pcsRef = useRef<TextInput>(null);

  const focusField = (ref: React.RefObject<TextInput | null>) => {
    setTimeout(() => {
      ref.current?.focus();
    }, 30);
  };

  // Focus first mandatory field (Invoice No) when Job Sheet screen opens
  useEffect(() => {
    const t = setTimeout(() => {
      purchaseBillNoRef.current?.focus();
    }, 200);
    return () => clearTimeout(t);
  }, []);

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 3000);
  };

  const [chkGST1, setChkGST1] = useState(false);
  const [companyGstPerc, setCompanyGstPerc] = useState(9); // Default Singapore 9% GST

  // Fetch company GST rate from company or misc config
  React.useEffect(() => {
    const fetchCompanyGst = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/company`);
        const data = await res.json();
        if (data.success && data.data && data.data.length > 0) {
          const compGst = parseFloat(data.data[0].GstPerc || data.data[0].GSTPerc || 0);
          if (compGst > 0) {
            setCompanyGstPerc(compGst);
          }
        }
      } catch (e) {
        console.log('Error fetching company GST rate:', e);
      }
    };
    fetchCompanyGst();
  }, []);

  // Global JobSheet Keyboard Shortcuts (Web): F2=Clear, F4=Save, F8=Delete, Escape=Close Modal
  const shortcutHandlersRef = useRef({
    clearAll: () => {},
    saveJobSheet: () => {},
    deleteJobSheet: () => {},
  });

  useEffect(() => {
    shortcutHandlersRef.current = {
      clearAll: clearForm,
      saveJobSheet: () => saveJobSheet(undefined, undefined, true),
      deleteJobSheet,
    };
  });

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const anyModalOpen =
        lovVisible ||
        supplierLovVisible ||
        currencyLovVisible ||
        catalogueLovVisible ||
        taelPercentLovVisible ||
        salesOrderLovVisible ||
        matchJobSheetLovVisible;

      if (anyModalOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (lovVisible) setLovVisible(false);
          else if (supplierLovVisible) setSupplierLovVisible(false);
          else if (currencyLovVisible) setCurrencyLovVisible(false);
          else if (catalogueLovVisible) setCatalogueLovVisible(false);
          else if (taelPercentLovVisible) setTaelPercentLovVisible(false);
          else if (salesOrderLovVisible) setSalesOrderLovVisible(false);
          else if (matchJobSheetLovVisible) setMatchJobSheetLovVisible(false);
        }
        return;
      }

      if (e.key === 'F2') {
        e.preventDefault();
        e.stopPropagation();
        shortcutHandlersRef.current.clearAll();
      } else if (e.key === 'F4') {
        e.preventDefault();
        e.stopPropagation();
        shortcutHandlersRef.current.saveJobSheet();
      } else if (e.key === 'F8') {
        e.preventDefault();
        e.stopPropagation();
        shortcutHandlersRef.current.deleteJobSheet();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [
    lovVisible,
    supplierLovVisible,
    currencyLovVisible,
    catalogueLovVisible,
    taelPercentLovVisible,
    salesOrderLovVisible,
    matchJobSheetLovVisible,
  ]);

  // Keyboard shortcuts matching VB frmJobSheet_KeyDown: F6 Clear, F7 Save, F8 Delete, Escape Back
  React.useEffect(() => {
    if (Platform.OS !== 'web') return;
    const handleKeyDown = (e: any) => {
      if (e.key === 'F6') {
        e.preventDefault();
        clearForm();
      } else if (e.key === 'F7') {
        e.preventDefault();
        saveJobSheet(undefined, undefined, true);
      } else if (e.key === 'F8') {
        e.preventDefault();
        deleteJobSheet();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        router.back();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [headerState, details]);

  // 1. First GST Checkbox (ChkGST1) Calculation Logic
  // VB Reference:
  // If Val(cboTealPercent.Text) <> 0 Then
  //     If ChkGST1.Checked = True And opt22K.Checked = True Then
  //         txtCostPerGram.Text = Format((Val(txtTAEL.Text) * 0.02646 * Val(cboTealPercent.Text) * Val(GstTaelPercentage)), "0.00")
  //     ElseIf ChkGST1.Checked = True And opt24K.Checked = True Then
  //         txtCostPerGram.Text = Format((Val(txtTAEL.Text) * 0.02646), "0.00")
  //     ElseIf ChkGST1.Checked = False And opt24K.Checked = True Then
  //         txtCostPerGram.Text = Format((Val(txtTAEL.Text) * 0.02646), "0.00")
  //     Else
  //         txtCostPerGram.Text = Format((Val(txtTAEL.Text) * 0.02646 * Val(cboTealPercent.Text)), "0.00")
  //     End If
  // Else
  //     If ChkGST1.Checked = True And opt22K.Checked = True Then
  //         txtCostPerGram.Text = Format((Val(txtTAEL.Text) * 0.02646 * 0.92 * Val(GstTaelPercentage)), "0.00")
  //     ElseIf ChkGST1.Checked = True And opt24K.Checked = True Then
  //         txtCostPerGram.Text = Format((Val(txtTAEL.Text) * 0.02646), "0.00")
  //     ElseIf ChkGST1.Checked = False And opt24K.Checked = True Then
  //         txtCostPerGram.Text = Format((Val(txtTAEL.Text) * 0.02646), "0.00")
  //     Else
  //         txtCostPerGram.Text = Format((Val(txtTAEL.Text) * 0.02646 * 0.92), "0.00")
  //     End If
  // End If
  const calculateCostPerGram = (
    isChkGST1: boolean,
    targetHeaderState?: typeof headerState
  ) => {
    const currentState = targetHeaderState || headerState;
    const taelVal = parseFloat(currentState.TaelRate) || 0;
    const tealPercent = parseFloat(currentState.TaelPercent) || 0;
    const is22K = Number(currentState.GST) === 22;
    const is24K = Number(currentState.GST) === 24;
    const gstTaelPercentage = 1 + (companyGstPerc / 100);

    let calculatedCost = 0;

    if (tealPercent !== 0) {
      if (isChkGST1 && is22K) {
        calculatedCost = taelVal * 0.02646 * tealPercent * gstTaelPercentage;
      } else if (isChkGST1 && is24K) {
        calculatedCost = taelVal * 0.02646;
      } else if (!isChkGST1 && is24K) {
        calculatedCost = taelVal * 0.02646;
      } else {
        calculatedCost = taelVal * 0.02646 * tealPercent;
      }
    } else {
      if (isChkGST1 && is22K) {
        calculatedCost = taelVal * 0.02646 * 0.92 * gstTaelPercentage;
      } else if (isChkGST1 && is24K) {
        calculatedCost = taelVal * 0.02646;
      } else if (!isChkGST1 && is24K) {
        calculatedCost = taelVal * 0.02646;
      } else {
        calculatedCost = taelVal * 0.02646 * 0.92;
      }
    }

    return calculatedCost > 0 ? calculatedCost.toFixed(2) : (currentState.CostPerGram || '');
  };

  const calculateTaelFromCost = (
    isChkGST1: boolean,
    targetHeaderState?: typeof headerState
  ) => {
    const currentState = targetHeaderState || headerState;
    const costVal = parseFloat(currentState.CostPerGram) || 0;
    if (costVal <= 0) return currentState.TaelRate || '';

    const tealPercent = parseFloat(currentState.TaelPercent) || 0;
    const is22K = Number(currentState.GST) === 22;
    const is24K = Number(currentState.GST) === 24;
    const gstTaelPercentage = 1 + (companyGstPerc / 100);

    let calculatedTael = 0;
    if (tealPercent !== 0) {
      if (isChkGST1 && is22K) {
        calculatedTael = costVal / (0.02646 * tealPercent * gstTaelPercentage);
      } else if (is24K) {
        calculatedTael = costVal / 0.02646;
      } else {
        calculatedTael = costVal / (0.02646 * tealPercent);
      }
    } else {
      if (isChkGST1 && is22K) {
        calculatedTael = costVal / (0.02646 * 0.92 * gstTaelPercentage);
      } else if (is24K) {
        calculatedTael = costVal / 0.02646;
      } else {
        calculatedTael = costVal / (0.02646 * 0.92);
      }
    }

    return calculatedTael > 0 ? Math.round(calculatedTael).toString() : (currentState.TaelRate || '');
  };

  const handleChkGST1 = (checked: boolean) => {
    setChkGST1(checked);
    setHeaderState(prev => {
      const next = { ...prev, TaelGST: checked };
      const tael = parseFloat(next.TaelRate) || 0;
      const cost = parseFloat(next.CostPerGram) || 0;

      if (tael > 0) {
        next.CostPerGram = calculateCostPerGram(checked, next);
      } else if (cost > 0) {
        next.TaelRate = calculateTaelFromCost(checked, next);
      }
      return next;
    });
  };

  // 2. Second GST Checkbox (ChkGST in Cost Summary) Calculation Logic
  // VB Reference subCalcGST():
  // If ChkGST.Checked = True Then
  //     txtGST.Text = Format((Val(Objuser.GstPercentage) * (Val(txtGoldValueMC.Text) - Val(txtPayableCash.Text))) / 100, "#0.00")
  //     txtManualCost.Text = Format(Val(txtGoldValueMC.Text) + Val(txtGST.Text.Trim), "#0.00")
  // Else
  //     txtManualCost.Text = Format(Val(txtManualCost.Text.Trim) - Val(txtGST.Text.Trim), "#0.00")
  //     txtGST.Text = "0.00"
  // End If
  const handleChkGST = (checked: boolean) => {
    setSummaryGSTActive(checked);
    setHeaderState(prev => {
      const totalCostVal = details.reduce((sum, item) => sum + (parseFloat(item.TotalCost) || 0), 0);
      const totalMC = details.reduce((sum, item) => sum + (parseFloat(item.MC) || 0), 0);
      const goldValue = totalCostVal - totalMC;
      const adjustment = parseFloat(prev.ManualAdjustment) || 0;
      const goldValueMC = goldValue + totalMC + adjustment;

      let gstText = "0.00";
      let manualCost = "0.00";

      if (checked) {
        const payableCash = parseFloat(prev.PaidAmount) || 0;
        const gstVal = (companyGstPerc * (goldValueMC - payableCash)) / 100;
        gstText = (gstVal > 0 ? gstVal : 0).toFixed(2);
        manualCost = (goldValueMC + (gstVal > 0 ? gstVal : 0)).toFixed(2);
      } else {
        gstText = "0.00";
        manualCost = goldValueMC.toFixed(2);
      }

      return {
        ...prev,
        GSTAmountDisplay: gstText,
        TotalCost: manualCost,
        TotalLocalCost: goldValue.toFixed(2),
        TotalMC: totalMC.toFixed(2)
      };
    });
  };

  const updateHeader = (key: string, value: any) => {
    setHeaderState(prev => {
      const next = { ...prev, [key]: value };

      // Recalculate CostPerGram or TaelRate if inputs change
      if (key === 'TaelRate') {
        if (parseFloat(next.TaelRate) > 0) {
          next.CostPerGram = calculateCostPerGram(chkGST1, next);
        }
      } else if (key === 'CostPerGram') {
        if (parseFloat(next.CostPerGram) > 0) {
          next.TaelRate = calculateTaelFromCost(chkGST1, next);
        }
      } else if (key === 'TaelPercent' || key === 'GST') {
        if (parseFloat(next.TaelRate) > 0) {
          next.CostPerGram = calculateCostPerGram(chkGST1, next);
        } else if (parseFloat(next.CostPerGram) > 0) {
          next.TaelRate = calculateTaelFromCost(chkGST1, next);
        }
      }

      // Calculate totals based on latest state and details
      const totalWeight = details.reduce((sum, item) => sum + (parseFloat(item.Weight) || 0), 0);
      const totalMC = details.reduce((sum, item) => sum + (parseFloat(item.MC) || 0), 0);
      const totalCostVal = details.reduce((sum, item) => sum + (parseFloat(item.TotalCost) || 0), 0);

      const goldValue = totalCostVal - totalMC;
      const adjustment = parseFloat(next.ManualAdjustment) || 0;
      const goldValueMC = goldValue + totalMC + adjustment;

      let gstAmount = 0;
      if (summaryGSTActive) {
        const payableCash = parseFloat(next.PaidAmount) || 0;
        gstAmount = (companyGstPerc * (goldValueMC - payableCash)) / 100;
        if (gstAmount < 0) gstAmount = 0;
      }

      const finalTotalCost = goldValueMC + gstAmount;

      next.TotalLocalCost = goldValue.toFixed(2);
      next.TotalMC = totalMC.toFixed(2);
      next.TotalCost = finalTotalCost.toFixed(2);
      next.GSTAmountDisplay = gstAmount.toFixed(2);

      return next;
    });
  };

  // Recalculate totals whenever details list changes or companyGstPerc changes or summaryGSTActive changes
  React.useEffect(() => {
    setHeaderState(prev => {
      const totalWeight = details.reduce((sum, item) => sum + (parseFloat(item.Weight) || 0), 0);
      const totalMC = details.reduce((sum, item) => sum + (parseFloat(item.MC) || 0), 0);
      const totalCostVal = details.reduce((sum, item) => sum + (parseFloat(item.TotalCost) || 0), 0);
      const totalPCS = details.reduce((sum, item) => sum + (parseInt(item.PCS) || 0), 0);

      const goldValue = totalCostVal - totalMC;
      const adjustment = parseFloat(prev.ManualAdjustment) || 0;
      const goldValueMC = goldValue + totalMC + adjustment;

      let gstAmount = 0;
      if (summaryGSTActive) {
        const payableCash = parseFloat(prev.PaidAmount) || 0;
        gstAmount = (companyGstPerc * (goldValueMC - payableCash)) / 100;
        if (gstAmount < 0) gstAmount = 0;
      }

      const finalTotalCost = goldValueMC + gstAmount;

      return {
        ...prev,
        TotalWeight24K: totalWeight.toFixed(3),
        TotalMC: totalMC.toFixed(2),
        TotalPCS: totalPCS.toString(),
        TotalLocalCost: goldValue.toFixed(2),
        TotalCost: finalTotalCost.toFixed(2),
        GSTAmountDisplay: gstAmount.toFixed(2)
      };
    });
  }, [details, companyGstPerc, summaryGSTActive]);

  const updateDetail = (key: string, value: any) => {
    setCurrentDetail(prev => {
      const next = { ...prev, [key]: value };
      if (['Weight', 'CostPerGram', 'MC', 'PCS', 'GoldLoss'].includes(key)) {
        const w = parseFloat(next.Weight) || 0;
        const gl = parseFloat(next.GoldLoss) || 0;
        const c = parseFloat(next.CostPerGram) || 0;
        const mc = parseFloat(next.MC) || 0;
        const currRate = parseFloat(headerState.CurrencyRate) || 1;
        // VB.NET CalcTot: dCost = (Weight + GoldLoss) * CostPerGram + (MC * CurrencyRate)
        const total = ((w + gl) * c) + (mc * (currRate !== 0 ? currRate : 1));
        next.TotalCost = total > 0 ? total.toFixed(2) : (w > 0 || mc > 0 ? '0.00' : '');
      }
      return next;
    });
  };

  const addDetail = async () => {
    if (headerState.BillClose || headerState.TranType === 'DP') {
      showToast('Transaction is closed or Direct Purchase. Cannot add/modify details.', 'error');
      return;
    }

    const catCode = String(currentDetail.CatalogueCode ?? '').trim();
    if (!catCode) {
      showToast('Enter valid catalogue!', 'error');
      return;
    }
    const catgCode = String(currentDetail.CategoryCode ?? '').trim();
    if (!catgCode) {
      showToast('Enter valid category!', 'error');
      return;
    }

    const currRate = parseFloat(headerState.CurrencyRate) || 0;
    if (currRate <= 0) {
      showToast('Please check the currency rate', 'error');
      return;
    }

    const weight = parseFloat(currentDetail.Weight) || 0;
    if (weight <= 0) {
      showToast('Enter valid weight!', 'error');
      return;
    }

    const goldLoss = parseFloat(currentDetail.GoldLoss) || 0;
    if (goldLoss < 0) {
      showToast('Enter valid gold loss!', 'error');
      return;
    }

    const costPerGram = parseFloat(currentDetail.CostPerGram) || 0;
    // Unless purchase type is P (per piece), cost per gram must be > 0
    if (costPerGram <= 0) {
      showToast('Enter valid cost per gram!', 'error');
      return;
    }

    const mc = parseFloat(currentDetail.MC) || 0;
    if (mc < 0) {
      showToast('Enter valid making charges!', 'error');
      return;
    }

    const pcs = parseInt(currentDetail.PCS) || 0;
    if (pcs <= 0) {
      showToast('Enter valid pcs!', 'error');
      return;
    }

    // VB.NET Calculation of total cost
    const computedTotal = ((weight + goldLoss) * costPerGram) + (mc * (currRate !== 0 ? currRate : 1));
    const finalDetail: DetailItem = {
      ...currentDetail,
      CatalogueCode: catCode,
      CategoryCode: catgCode,
      Weight: weight.toFixed(2),
      GoldLoss: goldLoss.toFixed(2),
      CostPerGram: costPerGram.toFixed(2),
      MC: mc.toFixed(2),
      PCS: pcs.toString(),
      TotalCost: computedTotal.toFixed(2)
    };

    let activeJobSheetNo = headerState.JobSheetNo?.trim();
    if (!activeJobSheetNo) {
      activeJobSheetNo = await generateJobSheetNo();
      if (!activeJobSheetNo) {
        showToast('Could not generate JobSheet No', 'error');
        return;
      }
    }

    const detailToSave = { ...finalDetail, JobSheetNo: activeJobSheetNo };
    let newDetails = [];
    if (selectedIndex !== null) {
      newDetails = [...details];
      newDetails[selectedIndex] = detailToSave;
    } else {
      newDetails = [...details, detailToSave];
    }
    setDetails(newDetails);
    setSelectedIndex(null);
    setCurrentDetail({
      CatalogueCode: '',
      CategoryCode: '',
      Description: '',
      Weight: '',
      CostPerGram: headerState.CostPerGram || '',
      MC: '',
      PCS: '1',
      GoldLoss: '',
      TotalCost: ''
    });
    await saveJobSheet(newDetails, 'Catalogue added successfully!');
  };

  const deleteSelectedDetail = async () => {
    if (selectedIndex === null) {
      showToast('Please select a detail to delete', 'error');
      return;
    }

    const itemToDelete = details[selectedIndex];
    const catCode = itemToDelete.CatalogueCode?.trim();

    Alert.alert('Confirm Delete', `Do you want to delete Catalogue - ${catCode || 'selected'}?`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes',
        style: 'destructive',
        onPress: async () => {
          try {
            // If the jobsheet already exists in backend, call the catalogue delete endpoint
            if (headerState.JobSheetNo?.trim() && catCode) {
              const res = await fetch(`${API_URL}/${encodeURIComponent(headerState.JobSheetNo.trim())}/catalogue/${encodeURIComponent(catCode)}`, {
                method: 'DELETE'
              });
              const data = await res.json();
              if (!data.success) {
                Alert.alert('Cannot Delete', data.message || 'Error deleting catalogue');
                return;
              }
            }

            const newDetails = details.filter((_, i) => i !== selectedIndex);
            setDetails(newDetails);
            setSelectedIndex(null);
            setCurrentDetail({ CatalogueCode: '', CategoryCode: '', Description: '', Weight: '', CostPerGram: '', MC: '', PCS: '', GoldLoss: '', TotalCost: '' });
            showToast('Catalogue deleted successfully!', 'success');
          } catch (err: any) {
            Alert.alert('Error', err.message || 'Error deleting catalogue');
          }
        }
      }
    ]);
  };

  const clearForm = async () => {
    setChkGST1(false);
    setSummaryGSTActive(false);
    setMatchJobSheetVisible(false);
    setMatchAccessoriesData([]);
    setSelectedMatchRow(null);
    const curDate = getTodayDDMMYYYY();
    setHeaderState({
      JobSheetNo: '', JobSheetDate: curDate, PurchaseBillNo: '', PurchaseBillDate: curDate, SupplierCode: '', SupplierName: '',
      TotalWeight24K: '', TotalMC: '', TotalPCS: '', TotalGoldLoss: '', CostPerGram: '',
      CurrencyCode: '', CurrencyName: '', CurrencyRate: '', GST: 22, TotalCost: '', PaymentType: 'C',
      BillClose: false, Remarks: '', TranType: '', TotalLocalCost: '', TotalForeignCost: '',
      ManualLocalCost: '', ManualForeignCost: '', ManualMC: '', ManualWeight: '', ManualGoldLoss: '',
      LocationCode: '', TaelGST: false, ManualAdjustment: '', FixStatus: 'U', SplCategory: false,
      Accessories: false, MatchJobSheetNo: '', MatchWeight: '', MatchPCS: '', SalesOrderNo: '',
      TaelPercent: '', TaelRate: '', ClassType: '', PaidAmount: '', BalanceAmount: '', DueDate: curDate, GSTAmountDisplay: ''
    });
    setDetails([]);
    setSelectedIndex(null);
    setCurrentDetail({ CatalogueCode: '', CategoryCode: '', Description: '', Weight: '', CostPerGram: '', MC: '', PCS: '', GoldLoss: '', TotalCost: '' });
    await generateJobSheetNo();
  };

  const openLov = async () => {
    try {
      console.log('Fetching LOV from', API_URL);
      const res = await fetch(API_URL);
      const data = await res.json();
      console.log('LOV Data received:', data);
      if (data.success) {
        setLovData(data.data);
        setLovVisible(true);
      } else {
        alert('Error: ' + (data.message || 'Failed to load list'));
      }
    } catch (err) {
      console.error('LOV Fetch Error:', err);
      alert('Error fetching JobSheet LOV');
    }
  };

  const openSupplierLov = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/supplier`);
      const data = await res.json();
      if (data.success) {
        setSupplierLovData(data.data);
        setSupplierLovVisible(true);
      } else {
        showToast(data.message || 'Failed to fetch suppliers', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Error fetching Supplier LOV', 'error');
    }
  };

  const openCurrencyLov = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/currency`);
      const data = await res.json();
      if (data.success) {
        setCurrencyLovData(data.data);
        setCurrencyLovVisible(true);
      } else {
        showToast(data.message || 'Failed to fetch currencies', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Error fetching Currency LOV', 'error');
    }
  };

  const openCatalogueLov = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/catalogue`);
      const data = await res.json();
      if (data.success) {
        setCatalogueLovData(data.data);
        setCatalogueLovVisible(true);
      } else {
        alert(data.message || 'Failed to fetch catalogue');
      }
    } catch (err) {
      console.error(err);
      alert('Error fetching Catalogue LOV');
    }
  };

  const openTaelPercentLov = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/jobsheet/lov/taelpercent`);
      const data = await res.json();
      if (data.success) {
        setTaelPercentLovData(data.data);
        setTaelPercentLovVisible(true);
      } else {
        alert(data.message || 'Failed to fetch tael percent data');
      }
    } catch (err) {
      console.error(err);
      alert('Error fetching TaelPercent LOV');
    }
  };

  const openSalesOrderLov = async () => {
    try {
      const supp = headerState.SupplierCode ? encodeURIComponent(headerState.SupplierCode.trim()) : '';
      const res = await fetch(`${API_BASE_URL}/jobsheet/lov/salesorder?supplierCode=${supp}`);
      const data = await res.json();
      if (data.success) {
        setSalesOrderLovData(data.data || []);
        setSalesOrderLovVisible(true);
      } else {
        showToast(data.message || 'Failed to fetch Sales Orders', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Error fetching Sales Order LOV', 'error');
    }
  };

  const openMatchJobSheetLov = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/jobsheet/lov/matchjobsheet`);
      const data = await res.json();
      if (data.success) {
        setMatchJobSheetLovData(data.data || []);
        setMatchJobSheetLovVisible(true);
      } else {
        showToast(data.message || 'Failed to fetch Match JobSheets', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Error fetching Match JobSheet LOV', 'error');
    }
  };

  const loadMatchAccessories = async (matchJsNo: string) => {
    if (!matchJsNo?.trim()) return;
    try {
      const res = await fetch(`${API_BASE_URL}/jobsheet/matchjobsheet/${encodeURIComponent(matchJsNo.trim())}/accessories`);
      const data = await res.json();
      if (data.success) {
        setMatchAccessoriesData(data.data || []);
      }
    } catch (err) {
      console.error('Error fetching match accessories:', err);
    }
  };

  const addMatchAccessoryToDetail = () => {
    if (!selectedMatchRow) {
      showToast('Select an accessory row from the grid first', 'error');
      return;
    }
    const catCode = selectedMatchRow.CatalogueCode?.trim();
    const wt = parseFloat(headerState.MatchWeight || selectedMatchRow.Weight) || 0;
    const pcs = parseInt(headerState.MatchPCS || selectedMatchRow.PCS) || 1;

    // Prefill into Add Line Detail form
    setSelectedIndex(null);
    setCurrentDetail({
      CatalogueCode: catCode,
      CategoryCode: '',
      Description: '',
      Weight: wt > 0 ? wt.toFixed(2) : '',
      CostPerGram: headerState.CostPerGram || '',
      MC: '0.00',
      PCS: pcs.toString(),
      GoldLoss: '0.00',
      TotalCost: ''
    });

    // Lookup CategoryCode & Description for this catalogue
    if (catCode) {
      fetch(`${API_URL}/lookup/catalogue/${encodeURIComponent(catCode)}`)
        .then(res => res.json())
        .then(data => {
          if (data.success && data.data) {
            setCurrentDetail(prev => ({
              ...prev,
              CategoryCode: data.data.CategoryCode || '',
              Description: data.data.CatalogueName || ''
            }));
          }
        })
        .catch(err => console.log('Error looking up catalogue for match:', err));
    }
  };

  const calculateDueDateFromDays = (baseDateStr: string, daysToAdd: number) => {
    if (!baseDateStr) return '';
    let d: Date;
    const parts = baseDateStr.split('-');
    if (parts.length === 3 && parts[0].length === 2) {
      // DD-MM-YYYY
      d = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
    } else {
      d = new Date(baseDateStr);
    }
    if (isNaN(d.getTime())) return '';
    d.setDate(d.getDate() + (isNaN(daysToAdd) ? 0 : daysToAdd));
    return `${d.getDate().toString().padStart(2, '0')}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getFullYear()}`;
  };

  const formatDateToDDMMYYYY = (isoString: string) => {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return `${d.getDate().toString().padStart(2, '0')}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getFullYear()}`;
  };

  const generateJobSheetNo = async () => {
    try {
      const res = await fetch(`${API_URL}/nextNo`);
      const data = await res.json();
      if (data.success && data.nextNo) {
        updateHeader('JobSheetNo', data.nextNo);
        return data.nextNo;
      }
    } catch (err) {
      console.error('Error generating JobSheet No:', err);
    }
    return '';
  };

  React.useEffect(() => {
    generateJobSheetNo();
  }, []);

  const loadJobSheet = async (jobSheetNo: string, suppressToast = false) => {
    const noToLoad = jobSheetNo || headerState.JobSheetNo;
    if (!noToLoad) {
      if (!suppressToast) showToast('Please enter a JobSheet No to load', 'error');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/${noToLoad}`);
      const data = await res.json();
      if (data.success) {
        const h = data.header;
        const isClosed = h.BillClose === 'Y';
        const isDP = h.TranType === 'DP';
        const isTaelGst = h.TaelGST === 'Y';
        const hasGstAmount = (parseFloat(h.GST) || 0) > 0;

        setChkGST1(isTaelGst);
        setSummaryGSTActive(hasGstAmount);
        setMatchJobSheetVisible(!!h.MatchJobSheetNo?.trim());
        if (h.MatchJobSheetNo?.trim()) {
          loadMatchAccessories(h.MatchJobSheetNo.trim());
        } else {
          setMatchAccessoriesData([]);
          setSelectedMatchRow(null);
        }
        setHeaderState({
          ...headerState,
          ...h,
          JobSheetDate: formatDateToDDMMYYYY(h.JobSheetDate),
          PurchaseBillDate: formatDateToDDMMYYYY(h.PurchaseBillDate),
          DueDate: formatDateToDDMMYYYY(h.DueDate),
          PurchaseBillNo: h.PurchaseBillNo || '',
          SupplierCode: h.SupplierCode || '',
          SupplierName: h.SupplierName || '',
          CurrencyName: h.CurrencyName || '',
          TaelGST: isTaelGst,
          SplCategory: h.SplCategory === 'Y',
          Accessories: h.Accessories === 'Y',
          BillClose: isClosed,
          FixStatus: h.FixStatus === 'Y' ? 'F' : 'U',
          GST: h.ClassType === '24K' ? 24 : 22,
          GSTAmountDisplay: (parseFloat(h.GST) || 0).toFixed(2),
          TaelPercent: h.TaelPercent === 0 ? '' : (h.TaelPercent?.toString() || '')
        });
        setDetails(data.details || []);

        if (isClosed) {
          Alert.alert('Notice', 'This bill is closed. Cannot modify!');
        } else if (isDP) {
          Alert.alert('Notice', 'This is a direct purchase bill. Cannot modify from JobSheet screen!');
        } else if (!suppressToast) {
          showToast('JobSheet loaded successfully');
        }
      } else {
        if (!suppressToast) showToast(data.message || 'JobSheet not found', 'error');
      }
    } catch (err) {
      if (!suppressToast) showToast('Failed to load JobSheet', 'error');
    }
  };

  const parseDDMMYYYY = (dateStr: string) => {
    if (!dateStr) return null;
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`; // Convert to YYYY-MM-DD
    }
    return dateStr;
  };

  const isValidDDMMYYYY = (dateStr: string): Date | null => {
    if (!dateStr || !/^\d{2}-\d{2}-\d{4}$/.test(dateStr.trim())) return null;
    const [dd, mm, yyyy] = dateStr.trim().split('-').map(Number);
    const d = new Date(yyyy, mm - 1, dd);
    if (d.getFullYear() !== yyyy || d.getMonth() !== mm - 1 || d.getDate() !== dd) return null;
    return d;
  };

  const fncCheckValidity = (activeDetails: DetailItem[]) => {
    if (!headerState.PurchaseBillNo?.trim()) {
      showToast('Invoice no. (Purchase Bill No) cannot be empty!', 'error');
      focusField(purchaseBillNoRef);
      return false;
    }
    const billDateObj = isValidDDMMYYYY(headerState.PurchaseBillDate);
    if (!billDateObj) {
      showToast('Invoice Date is Invalid! Use DD-MM-YYYY format.', 'error');
      focusField(purchaseBillDateRef);
      return false;
    }
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);
    if (billDateObj > todayEnd) {
      showToast("Invoice Date should be less than today's date!", 'error');
      focusField(purchaseBillDateRef);
      return false;
    }
    if (!isValidDDMMYYYY(headerState.DueDate)) {
      showToast('Due Date is Invalid! Use DD-MM-YYYY format.', 'error');
      focusField(dueDateRef);
      return false;
    }
    if (!headerState.SupplierCode?.trim()) {
      showToast('Enter supplier code.', 'error');
      focusField(supplierCodeRef);
      return false;
    }
    if (!headerState.CurrencyCode?.trim()) {
      showToast('Enter currency code.', 'error');
      focusField(currencyCodeRef);
      return false;
    }
    const rate = parseFloat(headerState.CurrencyRate) || 0;
    if (rate <= 0) {
      showToast('Enter currency rate.', 'error');
      focusField(currencyRateRef);
      return false;
    }
    if (!headerState.PaymentType || !['G', 'C', 'B'].includes(headerState.PaymentType)) {
      showToast('Select payment type.', 'error');
      return false;
    }
    const costPerGram = parseFloat(headerState.CostPerGram) || 0;
    if (!headerState.CostPerGram?.toString().trim() || costPerGram <= 0) {
      showToast('Enter cost per gram.', 'error');
      focusField(costPerGramRef);
      return false;
    }
    if (activeDetails.length < 1) {
      showToast('Please enter catalogue details!', 'error');
      focusField(catalogueCodeRef);
      return false;
    }
    return true;
  };

  // Check duplicate invoice helper
  const checkDuplicateInvoice = async (supplierCode: string, invoiceNo: string, currentJobSheetNo?: string) => {
    if (!supplierCode?.trim() || !invoiceNo?.trim()) return;
    try {
      const res = await fetch(`${API_URL}/check/duplicate?supplierCode=${encodeURIComponent(supplierCode.trim())}&invoiceNo=${encodeURIComponent(invoiceNo.trim())}&jobSheetNo=${encodeURIComponent(currentJobSheetNo || '')}`);
      const data = await res.json();
      if (data.success && data.isDuplicate) {
        Alert.alert('Duplicate Invoice', data.message || 'Duplicate invoice number found for this supplier!');
        setHeaderState(prev => ({ ...prev, PurchaseBillNo: '' }));
      }
    } catch (e) {
      console.log('Error checking duplicate invoice:', e);
    }
  };

  // Lookup Supplier Details (GSTType, AccountType) on selection or blur
  const onSupplierSelected = (supplier: any) => {
    const gstChecked = supplier.GSTType === 'E';
    let pType = 'C';
    if (supplier.AccountType === 'GL') pType = 'G';
    else if (supplier.AccountType === 'C') pType = 'C';
    else if (supplier.AccountType === 'B') pType = 'B';

    setChkGST1(gstChecked);
    setHeaderState(prev => {
      const updated = {
        ...prev,
        SupplierCode: supplier.SupplierCode,
        SupplierName: supplier.SupplierName || '',
        PaymentType: pType,
        TaelGST: gstChecked,
      };
      if (parseFloat(updated.TaelRate) > 0) {
        updated.CostPerGram = calculateCostPerGram(gstChecked, updated);
      }
      return updated;
    });

    if (headerState.PurchaseBillNo?.trim()) {
      checkDuplicateInvoice(supplier.SupplierCode, headerState.PurchaseBillNo, headerState.JobSheetNo);
    }
  };

  // Save JobSheet matching fncJobSheet in frmJobSheet.vb
  const saveJobSheet = async (overrideDetails?: DetailItem[], successMessage?: string, isMainSave = false) => {
    const activeDetails = overrideDetails || details;
    if (!fncCheckValidity(activeDetails)) {
      return;
    }

    if (headerState.BillClose) {
      showToast('This bill is closed. Cannot modify!', 'error');
      return;
    }

    if (headerState.TranType === 'DP') {
      showToast('This is a direct purchase bill. Cannot modify from JobSheet screen!', 'error');
      return;
    }

    let activeJobSheetNo = headerState.JobSheetNo?.trim();
    let isNew = false;
    if (!activeJobSheetNo) {
      isNew = true;
      activeJobSheetNo = await generateJobSheetNo();
      if (!activeJobSheetNo) {
        showToast('Could not generate JobSheet No', 'error');
        return;
      }
    }

    try {
      const payloadToSave = {
        ...headerState,
        JobSheetNo: activeJobSheetNo,
        JobSheetDate: parseDDMMYYYY(headerState.JobSheetDate) || new Date().toISOString().split('T')[0],
        PurchaseBillDate: parseDDMMYYYY(headerState.PurchaseBillDate) || new Date().toISOString().split('T')[0],
        DueDate: parseDDMMYYYY(headerState.DueDate),
        TranType: headerState.TranType || 'JP',
        FixStatus: headerState.FixStatus === 'F' ? 'Y' : 'N',
        ClassType: Number(headerState.GST) === 24 ? '24K' : '22K',
        TaelGST: chkGST1 ? 'Y' : 'N',
        GST: summaryGSTActive ? (parseFloat(headerState.GSTAmountDisplay) || 0) : 0
      };

      const payload = {
        header: payloadToSave,
        details: activeDetails,
        userId: 'ADMIN'
      };

      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        if (isMainSave) {
          showToast(successMessage || `JobSheet ${activeJobSheetNo} saved successfully!`, 'success');
          await clearForm();
        } else if (isNew) {
          showToast(successMessage || `JobSheet created: ${activeJobSheetNo}`, 'success');
          await clearForm();
        } else {
          showToast(successMessage || 'JobSheet updated successfully!', 'success');
          loadJobSheet(activeJobSheetNo, true);
        }
      } else {
        const errorDetail = data.error ? ` - ${data.error}` : '';
        showToast('Save failed: ' + (data.message || 'Unknown error') + errorDetail, 'error');
      }
    } catch (err: any) {
      showToast('Failed to save JobSheet: ' + err.message, 'error');
    }
  };

  const deleteJobSheet = async () => {
    if (!headerState.JobSheetNo) {
      showToast('JobSheet No is required', 'error');
      return;
    }
    Alert.alert('Confirm Delete', `Are you sure you want to delete JobSheet ${headerState.JobSheetNo}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          try {
            const res = await fetch(`${API_URL}/${headerState.JobSheetNo}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) {
              showToast('JobSheet deleted successfully');
              clearForm();
            } else {
              showToast('Delete failed: ' + data.message, 'error');
            }
          } catch (err) {
            showToast('Failed to delete JobSheet', 'error');
          }
        }
      }
    ]);
  };

  const inputStyle = [styles.input, { borderColor: borderColor, color: textColor, backgroundColor: backgroundColor }];
  const readonlyInputStyle = [styles.input, styles.readonlyInput, { borderColor: borderColor, color: textColor }];

  const renderField = (label: string, key: string, value: string, isReadOnly = false, isNumeric = false, width: any = '100%', isDate = false) => {
    let dateVal = '';
    if (isDate && value) {
      const parts = value.split('-');
      if (parts.length === 3 && parts[2].length === 4) {
        dateVal = `${parts[2]}-${parts[1]}-${parts[0]}`;
      }
    }

    return (
      <View style={[styles.fieldContainer, { width }]}>
        <ThemedText style={styles.label}>{label}</ThemedText>
        {isDate && Platform.OS === 'web' ? (
          <input
            type="date"
            // @ts-ignore
            style={{ ...StyleSheet.flatten(isReadOnly ? readonlyInputStyle : inputStyle), outline: 'none', width: '100%', boxSizing: 'border-box' }}
            value={dateVal}
            onChange={(e: any) => {
              const val = e.target.value;
              if (val) {
                const [y, m, d] = val.split('-');
                updateHeader(key, `${d}-${m}-${y}`);
              } else {
                updateHeader(key, '');
              }
            }}
            disabled={isReadOnly}
          />
        ) : (
          <TextInput
            style={isReadOnly ? readonlyInputStyle : inputStyle}
            value={value}
            onChangeText={(text) => updateHeader(key, text)}
            editable={!isReadOnly}
            keyboardType={isNumeric ? 'numeric' : 'default'}
            placeholder={isDate ? 'DD-MM-YYYY' : undefined}
          />
        )}
      </View>
    );
  };

  const renderLookupField = (label: string, key: string, value: string, width: any = '31%', secondaryValue?: string) => (
    <View style={[styles.fieldContainer, { width }]}>
      <ThemedText style={[styles.label, { color: subtitleColor }]}>{label}</ThemedText>
      <View style={{ flexDirection: 'row' }}>
        <TextInput
          style={[inputStyle, { flex: 1, borderTopRightRadius: 0, borderBottomRightRadius: 0 }]}
          value={value}
          onChangeText={(text) => updateHeader(key, text)}
          onBlur={() => {
            if (key === 'JobSheetNo' && value.trim() !== '') {
              loadJobSheet(value);
            }
          }}
          onSubmitEditing={() => {
            if (key === 'JobSheetNo' && value.trim() !== '') {
              loadJobSheet(value);
            }
          }}
        />
        <TouchableOpacity
          style={[styles.lookupBtn, { backgroundColor: backgroundColor, borderColor: borderColor }]}
          onPress={() => {
            if (key === 'JobSheetNo') openLov();
            if (key === 'SupplierCode') openSupplierLov();
            if (key === 'CurrencyCode') openCurrencyLov();
            if (key === 'TaelPercent') openTaelPercentLov();
          }}
        >
          <ThemedText style={{ color: textColor, fontWeight: 'bold' }}>...</ThemedText>
        </TouchableOpacity>
        {secondaryValue !== undefined && (
          <TextInput
            style={[inputStyle, { flex: 2, marginLeft: 8, backgroundColor: textColor === '#FFF' ? '#333' : '#EFEFEF', color: subtitleColor }]}
            value={secondaryValue}
            editable={false}
          />
        )}
      </View>
    </View>
  );

  const renderRightSideField = (label: string, key: string, value: string, isReadOnly = false) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4, width: '100%' }}>
      <ThemedText style={{ fontSize: 11, color: '#3C2E19', fontWeight: 'bold', width: 95 }}>{label}</ThemedText>
      <TextInput
        style={[styles.input, isReadOnly ? styles.readonlyInput : null, { flex: 1, textAlign: 'right', height: 25 }]}
        value={value}
        onChangeText={(text) => updateHeader(key, text)}
        editable={!isReadOnly}
        keyboardType="numeric"
      />
    </View>
  );

  const RadioButton = ({ label, selected, onPress }: { label: string, selected: boolean, onPress: () => void }) => (
    <TouchableOpacity style={styles.radioContainer} onPress={onPress}>
      <View style={[styles.radioCircle, { borderColor: selected ? accentColor : borderColor }]}>
        {selected && <View style={[styles.radioInner, { backgroundColor: accentColor }]} />}
      </View>
      <ThemedText style={styles.radioLabel}>{label}</ThemedText>
    </TouchableOpacity>
  );

  const Checkbox = ({ label, selected, onPress }: { label: string, selected: boolean, onPress: () => void }) => (
    <TouchableOpacity style={styles.radioContainer} onPress={onPress}>
      <View style={[styles.checkboxSquare, { borderColor: borderColor, backgroundColor: selected ? accentColor : 'transparent' }]}>
        {selected && <Ionicons name="checkmark" size={14} color="#FFF" />}
      </View>
      <ThemedText style={styles.radioLabel}>{label}</ThemedText>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: '#FBF9F5' }]} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.header, { borderBottomColor: '#EBE2D2', backgroundColor: '#FFFFFF' }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={22} color="#3B2D17" />
          </TouchableOpacity>
          <ThemedText style={[styles.title, { color: '#3B2D17', fontWeight: '500' }]}>JobSheet</ThemedText>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', flex: 1 }}>
          <TouchableOpacity
            style={[styles.mainActionBtn, { backgroundColor: '#FFFFFF', borderColor: '#DFD5C3', marginBottom: 0, paddingVertical: 4, paddingHorizontal: 8 }]}
            onPress={() => router.push('/goldbarissue')}
          >
            <ThemedText style={{ color: '#5C4A28', fontWeight: 'bold', fontSize: 11 }}>Gold Bar Issue</ThemedText>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.mainActionBtn, { backgroundColor: '#FFFFFF', borderColor: '#DFD5C3', marginBottom: 0, paddingVertical: 4, paddingHorizontal: 8 }]}
            onPress={() => router.push({ pathname: '/goldbarfix', params: { jobSheetNo: headerState.JobSheetNo } } as any)}
          >
            <ThemedText style={{ color: '#5C4A28', fontWeight: 'bold', fontSize: 11 }}>GoldBar Fix</ThemedText>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.mainActionBtn, { backgroundColor: '#FFFFFF', borderColor: '#DFD5C3', marginBottom: 0 }]} onPress={clearForm}>
            <ThemedText style={{ color: '#5C4A28', fontWeight: 'bold', fontSize: 11 }}>Clear (F2)</ThemedText>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.mainActionBtn, { backgroundColor: '#F9F2E2', borderColor: '#B8903B', marginBottom: 0 }]} onPress={() => saveJobSheet(undefined, undefined, true)}>
            <ThemedText style={{ color: '#9E6D08', fontWeight: 'bold', fontSize: 11 }}>Save (F4)</ThemedText>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.mainActionBtn, { backgroundColor: '#FFFFFF', borderColor: '#F2A8A2', marginBottom: 0 }]} onPress={deleteJobSheet}>
            <ThemedText style={{ color: '#D93829', fontWeight: 'bold', fontSize: 11 }}>Delete (F8)</ThemedText>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={[styles.container, { backgroundColor: '#FBF9F5' }]} contentContainerStyle={styles.contentContainer}>
        {/* TOP SECTION: Form Header */}
        <ScrollView horizontal={true} showsHorizontalScrollIndicator={true} style={{ marginBottom: 14 }} contentContainerStyle={{ flexGrow: 1 }}>
          <View style={{ flexDirection: 'row', width: '100%', minWidth: 1100 }}>
            {/* LEFT: JOBSHEET DETAILS CARD */}
            <View style={[styles.goldCard, { flex: 7, minWidth: 730, marginRight: 14 }]}>
              <View style={styles.cardBody}>
                {/* Row 1: JobSheet No, Invoice No, Invoice Date */}
                <View style={styles.row}>
                  <ThemedText style={styles.label}>JobSheet No</ThemedText>
                  <View style={{ width: 136, flexDirection: 'row' }}>
                    <TextInput
                      style={[styles.input, { width: 104, borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRightWidth: 0 }]}
                      value={headerState.JobSheetNo}
                      onChangeText={(text) => updateHeader('JobSheetNo', text)}
                      onBlur={() => headerState.JobSheetNo.trim() !== '' && loadJobSheet(headerState.JobSheetNo)}
                    />
                    <TouchableOpacity style={styles.lookupBtn} onPress={openLov}>
                      <ThemedText style={styles.lookupBtnText}>...</ThemedText>
                    </TouchableOpacity>
                  </View>

                  <ThemedText style={[styles.labelRight, { width: 84 }]}>Invoice No</ThemedText>
                  <TextInput
                    ref={purchaseBillNoRef}
                    style={[styles.input, { flex: 1, minWidth: 120 }]}
                    value={headerState.PurchaseBillNo}
                    onChangeText={(text) => updateHeader('PurchaseBillNo', text)}
                    onSubmitEditing={() => focusField(supplierCodeRef)}
                    returnKeyType="next"
                    onBlur={() => {
                      if (headerState.SupplierCode?.trim() && headerState.PurchaseBillNo?.trim()) {
                        checkDuplicateInvoice(headerState.SupplierCode, headerState.PurchaseBillNo, headerState.JobSheetNo);
                      }
                    }}
                  />

                  <ThemedText style={[styles.labelRight, { width: 92 }]}>Invoice Date</ThemedText>
                  {Platform.OS === 'web' ? (
                    <input
                      type="date"
                      style={{
                        flex: 1,
                        minWidth: 110,
                        border: '1px solid #E2D7C5',
                        borderRadius: '5px',
                        padding: '2px 6px',
                        fontSize: '11.5px',
                        height: '25px',
                        color: '#2C2519',
                        backgroundColor: '#FFFFFF',
                        outline: 'none',
                      }}
                      value={headerState.PurchaseBillDate ? (() => {
                        const parts = headerState.PurchaseBillDate.split('-');
                        return parts.length === 3 && parts[2].length === 4 ? `${parts[2]}-${parts[1]}-${parts[0]}` : '';
                      })() : ''}
                      onChange={(e: any) => {
                        const val = e.target.value;
                        if (val) {
                          const [y, m, d] = val.split('-');
                          updateHeader('PurchaseBillDate', `${d}-${m}-${y}`);
                        } else {
                          updateHeader('PurchaseBillDate', '');
                        }
                      }}
                    />
                  ) : (
                    <TextInput
                      ref={purchaseBillDateRef}
                      style={[styles.input, { flex: 1, minWidth: 110 }]}
                      value={headerState.PurchaseBillDate}
                      onChangeText={(text) => updateHeader('PurchaseBillDate', text)}
                      onSubmitEditing={() => focusField(supplierCodeRef)}
                      returnKeyType="next"
                      placeholder="DD-MM-YYYY"
                    />
                  )}
                </View>

                {/* Row 2: Supplier Code, Supplier Name, SO No */}
                <View style={styles.row}>
                  <ThemedText style={styles.label}>Supplier Code</ThemedText>
                  <View style={{ width: 136, flexDirection: 'row' }}>
                    <TextInput
                      ref={supplierCodeRef}
                      style={[styles.input, { width: 104, borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRightWidth: 0 }]}
                      value={headerState.SupplierCode}
                      onChangeText={(text) => updateHeader('SupplierCode', text)}
                      onSubmitEditing={() => focusField(catalogueCodeRef)}
                      returnKeyType="next"
                      onBlur={async () => {
                        const code = headerState.SupplierCode?.trim();
                        if (!code) {
                          showToast('Enter supplier code.', 'error');
                          return;
                        }
                        try {
                          const res = await fetch(`${API_BASE_URL}/supplier?code=${encodeURIComponent(code)}`);
                          const data = await res.json();
                          if (data.success && data.data) {
                            onSupplierSelected(data.data);
                          } else {
                            showToast('Invalid supplier code!', 'error');
                            updateHeader('SupplierCode', '');
                            updateHeader('SupplierName', '');
                          }
                        } catch (e) {
                          console.log('Error looking up supplier on blur:', e);
                        }
                      }}
                    />
                    <TouchableOpacity style={styles.lookupBtn} onPress={openSupplierLov}>
                      <ThemedText style={styles.lookupBtnText}>...</ThemedText>
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    style={[styles.input, styles.readonlyInput, { flex: 1, minWidth: 200, marginLeft: 8 }]}
                    value={headerState.SupplierName}
                    editable={false}
                  />

                  <ThemedText style={[styles.labelRight, { width: 60 }]}>SO No</ThemedText>
                  <View style={{ flex: 0.8, minWidth: 100, flexDirection: 'row' }}>
                    <TextInput
                      style={[styles.input, { flex: 1, borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRightWidth: 0 }]}
                      value={headerState.SalesOrderNo}
                      onChangeText={(text) => updateHeader('SalesOrderNo', text)}
                    />
                    <TouchableOpacity style={[styles.lookupBtn, { width: 26 }]} onPress={openSalesOrderLov}>
                      <ThemedText style={styles.lookupBtnText}>...</ThemedText>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Row 3: Currency Code, Currency Name, Rate */}
                <View style={styles.row}>
                  <ThemedText style={styles.label}>Currency Code</ThemedText>
                  <View style={{ width: 136, flexDirection: 'row' }}>
                    <TextInput
                      style={[styles.input, { width: 104, borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRightWidth: 0 }]}
                      value={headerState.CurrencyCode}
                      onChangeText={(text) => updateHeader('CurrencyCode', text)}
                      onBlur={async () => {
                        const cCode = headerState.CurrencyCode?.trim();
                        if (!cCode) {
                          showToast('Enter currency code.', 'error');
                          return;
                        }
                        try {
                          const res = await fetch(`${API_BASE_URL}/currency?code=${encodeURIComponent(cCode)}`);
                          const data = await res.json();
                          if (data.success && data.data) {
                            updateHeader('CurrencyName', data.data.CurrencyName || cCode);
                            if (data.data.CurrencyRate != null) {
                              updateHeader('CurrencyRate', String(data.data.CurrencyRate));
                            }
                          } else {
                            showToast('Set Default Currency in Currency Master', 'error');
                            updateHeader('CurrencyCode', '');
                            updateHeader('CurrencyName', '');
                            updateHeader('CurrencyRate', '');
                          }
                        } catch (e) {
                          console.log('Error looking up currency on blur:', e);
                        }
                      }}
                    />
                    <TouchableOpacity style={styles.lookupBtn} onPress={openCurrencyLov}>
                      <ThemedText style={styles.lookupBtnText}>...</ThemedText>
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    style={[styles.input, styles.readonlyInput, { flex: 1, minWidth: 200, marginLeft: 8 }]}
                    value={headerState.CurrencyName}
                    editable={false}
                  />

                  <ThemedText style={[styles.labelRight, { width: 60 }]}>Rate</ThemedText>
                  <TextInput
                    style={[styles.input, styles.readonlyInput, { flex: 0.8, minWidth: 90 }]}
                    value={headerState.CurrencyRate}
                    editable={false}
                  />
                </View>

                {/* Row 4: Payable, GST, 22K/24, TEAL %, TAEL, Cost/g - ALL IN A SINGLE ROW */}
                <View style={[styles.row, { alignItems: 'center', flexWrap: 'nowrap' }]}>
                  <ThemedText style={[styles.label, { width: 'auto', marginRight: 8 }]}>Payable</ThemedText>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 8 }}>
                    <RadioButton label="Gold" selected={headerState.PaymentType === 'G'} onPress={() => updateHeader('PaymentType', 'G')} />
                    <RadioButton label="Cash" selected={headerState.PaymentType === 'C'} onPress={() => updateHeader('PaymentType', 'C')} />
                    <RadioButton label="Both" selected={headerState.PaymentType === 'B'} onPress={() => updateHeader('PaymentType', 'B')} />
                  </View>

                  <ThemedText style={{ marginRight: 4, color: '#3B3020', fontWeight: 'bold', fontSize: 11 }}>GST</ThemedText>
                  <Checkbox
                    label=""
                    selected={chkGST1}
                    onPress={() => {
                      const willCheck = !chkGST1;
                      if (willCheck && companyGstPerc <= 0) {
                        showToast('Set GST Percentage in Company Master', 'error');
                      }
                      handleChkGST1(willCheck);
                    }}
                  />

                  {/* 22K / 24 Pill Box */}
                  <View style={[styles.pillBox, { marginLeft: 4, marginRight: 8 }]}>
                    <RadioButton
                      label="22K"
                      selected={Number(headerState.GST) === 22}
                      onPress={() => updateHeader('GST', 22)}
                    />
                    <RadioButton
                      label="24"
                      selected={Number(headerState.GST) === 24}
                      onPress={() => updateHeader('GST', 24)}
                    />
                  </View>

                  {/* TEAL % */}
                  <ThemedText style={{ color: '#4A3B25', fontSize: 11, marginRight: 4, fontWeight: 'bold' }}>TEAL %</ThemedText>
                  <View style={{ width: 70, flexDirection: 'row', marginRight: 8 }}>
                    <TextInput
                      style={[styles.input, { width: 44, borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRightWidth: 0 }]}
                      value={headerState.TaelPercent}
                      onChangeText={(text) => updateHeader('TaelPercent', text.replace(/[^0-9.]/g, ''))}
                      keyboardType="numeric"
                    />
                    <TouchableOpacity style={[styles.lookupBtn, { width: 26 }]} onPress={openTaelPercentLov}>
                      <ThemedText style={styles.lookupBtnText}>...</ThemedText>
                    </TouchableOpacity>
                  </View>

                  {/* TAEL */}
                  <ThemedText style={{ color: '#4A3B25', fontSize: 11, marginRight: 4, fontWeight: 'bold' }}>TAEL</ThemedText>
                  <TextInput
                    style={[styles.input, { width: 56, marginRight: 8 }]}
                    value={headerState.TaelRate}
                    onChangeText={(text) => updateHeader('TaelRate', text.replace(/[^0-9.]/g, ''))}
                    keyboardType="numeric"
                  />

                  {/* Cost/Gram */}
                  <ThemedText style={{ color: '#4A3B25', fontSize: 11, marginRight: 4, fontWeight: 'bold' }}>
                    Cost/Gram <ThemedText style={{ color: '#EF4444' }}>*</ThemedText>
                  </ThemedText>
                  <TextInput
                    style={[styles.input, { width: 64 }]}
                    value={headerState.CostPerGram}
                    onChangeText={(text) => updateHeader('CostPerGram', text.replace(/[^0-9.]/g, ''))}
                    onBlur={() => {
                      if ((parseFloat(headerState.CostPerGram) || 0) <= 0) {
                        showToast('Enter cost per gram.', 'error');
                      }
                    }}
                    keyboardType="numeric"
                  />
                </View>

                {/* Row 5: Options, Fix/UnFix, Due Date */}
                <View style={[styles.row, { alignItems: 'center' }]}>
                  <ThemedText style={styles.label}>Options</ThemedText>
                  <Checkbox label="Accessories" selected={headerState.Accessories} onPress={() => updateHeader('Accessories', !headerState.Accessories)} />
                  <Checkbox label="Spl. Category" selected={headerState.SplCategory} onPress={() => updateHeader('SplCategory', !headerState.SplCategory)} />

                  {/* Fix / UnFix Pill Box */}
                  <View style={styles.pillBox}>
                    <RadioButton label="Fix" selected={headerState.FixStatus === 'F'} onPress={() => updateHeader('FixStatus', 'F')} />
                    <RadioButton label="UnFix" selected={headerState.FixStatus === 'U' || headerState.FixStatus === 'N'} onPress={() => updateHeader('FixStatus', 'U')} />
                  </View>

                  <ThemedText style={[styles.labelRight, { width: 70 }]}>Due Date</ThemedText>
                  {Platform.OS === 'web' ? (
                    <input
                      type="date"
                      style={{
                        flex: 1,
                        minWidth: 110,
                        border: '1px solid #E2D7C5',
                        borderRadius: '5px',
                        padding: '2px 6px',
                        fontSize: '11.5px',
                        height: '25px',
                        color: '#2C2519',
                        backgroundColor: '#FFFFFF',
                        outline: 'none',
                      }}
                      value={headerState.DueDate ? (() => {
                        const parts = headerState.DueDate.split('-');
                        return parts.length === 3 && parts[2].length === 4 ? `${parts[2]}-${parts[1]}-${parts[0]}` : '';
                      })() : ''}
                      onChange={(e: any) => {
                        const val = e.target.value;
                        if (val) {
                          const [y, m, d] = val.split('-');
                          updateHeader('DueDate', `${d}-${m}-${y}`);
                        } else {
                          updateHeader('DueDate', '');
                        }
                      }}
                    />
                  ) : (
                    <TextInput
                      style={[styles.input, { flex: 1, minWidth: 110 }]}
                      value={headerState.DueDate}
                      onChangeText={(text) => updateHeader('DueDate', text)}
                      placeholder="DD-MM-YYYY"
                    />
                  )}
                </View>

                {/* Row 6: Payable Cash, Remarks */}
                <View style={styles.row}>
                  <ThemedText style={styles.label}>Payable Cash</ThemedText>
                  <TextInput
                    style={[styles.input, { width: 136 }]}
                    value={headerState.PaidAmount}
                    onChangeText={(text) => updateHeader('PaidAmount', text)}
                  />
                  <ThemedText style={[styles.labelRight, { width: 80 }]}>Remarks</ThemedText>
                  <TextInput
                    style={[styles.input, { flex: 1, minWidth: 200 }]}
                    value={headerState.Remarks}
                    onChangeText={(text) => updateHeader('Remarks', text)}
                  />
                </View>
              </View>
            </View>

            {/* RIGHT: COST SUMMARY CARD */}
            <View style={[styles.goldCard, { flex: 3.4, minWidth: 350 }]}>
              <View style={[styles.cardBody, { justifyContent: 'space-between', flex: 1 }]}>
                <View>
                  {renderRightSideField('Gold Value', 'TotalLocalCost', headerState.TotalLocalCost, true)}
                  {renderRightSideField('Total MC', 'TotalMC', headerState.TotalMC, true)}
                  {renderRightSideField('Adjustment', 'ManualAdjustment', headerState.ManualAdjustment, false)}
                  {renderRightSideField('GoldValue+MC', 'TotalCost', headerState.TotalCost, true)}

                  {/* GST Field */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4, width: '100%' }}>
                    <ThemedText style={{ fontSize: 11, color: '#3C2E19', fontWeight: 'bold', width: 95 }}>GST</ThemedText>
                    <Checkbox label="" selected={summaryGSTActive} onPress={() => handleChkGST(!summaryGSTActive)} />
                    <TextInput
                      style={[styles.input, styles.readonlyInput, { flex: 1, marginLeft: 4, height: 25 }]}
                      editable={false}
                      value={headerState.GSTAmountDisplay}
                    />
                  </View>
                </View>

                {/* Total Cost Highlight Banner */}
                <View style={styles.totalCostBanner}>
                  <View style={styles.totalCostLabelGroup}>
                    <View style={styles.totalCostIconBadge}>
                      <ThemedText style={{ color: '#FFFFFF', fontWeight: 'bold', fontSize: 13 }}>$</ThemedText>
                    </View>
                    <ThemedText style={styles.totalCostTitle}>Total Cost</ThemedText>
                  </View>
                  <View style={styles.totalCostValueBox}>
                    <ThemedText style={styles.totalCostValueText}>
                      {headerState.TotalCost ? parseFloat(headerState.TotalCost).toFixed(2) : '0.00'}
                    </ThemedText>
                  </View>
                </View>
              </View>
            </View>
          </View>
        </ScrollView>

        {/* LINE DETAILS SECTION */}
        <ScrollView horizontal style={{ marginBottom: 14 }} contentContainerStyle={{ flexGrow: 1 }}>
          <View style={{ width: '100%', minWidth: 1000 }}>
            {/* Card wrapper for Line Details */}
            <View style={styles.goldCard}>
              {/* Table Header */}
              <View style={styles.tableHeader}>
                <ThemedText style={[styles.tableHeaderText, { flex: 15 }]}>Catalogue Code</ThemedText>
                <ThemedText style={[styles.tableHeaderText, { flex: 13 }]}>Category Code</ThemedText>
                <ThemedText style={[styles.tableHeaderText, { flex: 20 }]}>Description</ThemedText>
                <ThemedText style={[styles.tableHeaderText, { flex: 10 }]}>Weight (gm)</ThemedText>
                <ThemedText style={[styles.tableHeaderText, { flex: 12 }]}>Cost Per Gram</ThemedText>
                <ThemedText style={[styles.tableHeaderText, { flex: 10 }]}>MC</ThemedText>
                <ThemedText style={[styles.tableHeaderText, { flex: 8 }]}>PCS</ThemedText>
                <ThemedText style={[styles.tableHeaderText, { flex: 12 }]}>Total Cost</ThemedText>
              </View>

              {/* Table Rows or Empty State */}
              {details.length === 0 ? (
                <View style={styles.emptyTableState}>
                  <Ionicons name="cube-outline" size={38} color="#D8C7AA" style={{ marginBottom: 6 }} />
                  <ThemedText style={{ color: '#8F7E66', fontSize: 13, fontWeight: '500' }}>No records to display</ThemedText>
                </View>
              ) : (
                <ScrollView style={{ maxHeight: 220 }}>
                  {details.map((item, index) => (
                    <TouchableOpacity
                      key={index}
                      style={[
                        styles.tableRow,
                        { backgroundColor: selectedIndex === index ? '#F9F1E2' : index % 2 === 1 ? '#FAF7F0' : '#FFFFFF' }
                      ]}
                      onPress={() => {
                        setSelectedIndex(index);
                        setCurrentDetail(item);
                      }}
                    >
                      <ThemedText style={[styles.tableCellText, { flex: 15 }]}>{item.CatalogueCode}</ThemedText>
                      <ThemedText style={[styles.tableCellText, { flex: 13 }]}>{item.CategoryCode}</ThemedText>
                      <ThemedText style={[styles.tableCellText, { flex: 20 }]}>{item.Description}</ThemedText>
                      <ThemedText style={[styles.tableCellText, { flex: 10 }]}>{item.Weight}</ThemedText>
                      <ThemedText style={[styles.tableCellText, { flex: 12 }]}>{item.CostPerGram}</ThemedText>
                      <ThemedText style={[styles.tableCellText, { flex: 10 }]}>{item.MC}</ThemedText>
                      <ThemedText style={[styles.tableCellText, { flex: 8 }]}>{item.PCS}</ThemedText>
                      <ThemedText style={[styles.tableCellText, { flex: 12, fontWeight: 'bold' }]}>{item.TotalCost}</ThemedText>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              {/* Totals Row */}
              <View style={styles.tableTotalRow}>
                <ThemedText style={[styles.tableTotalCellText, { flex: 15 }]}></ThemedText>
                <ThemedText style={[styles.tableTotalCellText, { flex: 13 }]}></ThemedText>
                <ThemedText style={[styles.tableTotalCellText, { flex: 20, textAlign: 'right' }]}>Total : </ThemedText>
                <ThemedText style={[styles.tableTotalCellText, { flex: 10 }]}>
                  {details.reduce((sum, item) => sum + (parseFloat(item.Weight) || 0), 0).toFixed(3)}
                </ThemedText>
                <ThemedText style={[styles.tableTotalCellText, { flex: 12 }]}>
                  {details.reduce((sum, item) => sum + (parseFloat(item.CostPerGram) || 0), 0).toFixed(2)}
                </ThemedText>
                <ThemedText style={[styles.tableTotalCellText, { flex: 10 }]}>
                  {details.reduce((sum, item) => sum + (parseFloat(item.MC) || 0), 0).toFixed(2)}
                </ThemedText>
                <ThemedText style={[styles.tableTotalCellText, { flex: 8 }]}>
                  {details.reduce((sum, item) => sum + (parseFloat(item.PCS) || 0), 0)}
                </ThemedText>
                <ThemedText style={[styles.tableTotalCellText, { flex: 12 }]}>
                  {details.reduce((sum, item) => sum + (parseFloat(item.TotalCost) || 0), 0).toFixed(2)}
                </ThemedText>
              </View>
            </View>
          </View>
        </ScrollView>

        {/* ADD / EDIT LINE DETAIL SECTION */}
        <ScrollView horizontal style={{ marginBottom: 8 }} contentContainerStyle={{ flexGrow: 1 }}>
          <View style={{ width: '100%', minWidth: 1000 }}>
            <View style={[styles.goldCard, { paddingVertical: 6, paddingHorizontal: 10 }]}>
              <View style={[styles.gridHeader, { backgroundColor: '#F5E7CA', borderBottomColor: '#E2D3B3' }]}>
                <ThemedText style={[styles.gridHeaderText, { flex: 15, color: '#3B2D17' }]}>Catalogue Code</ThemedText>
                <ThemedText style={[styles.gridHeaderText, { flex: 13, color: '#3B2D17' }]}>Category Code</ThemedText>
                <ThemedText style={[styles.gridHeaderText, { flex: 20, color: '#3B2D17' }]}>Description</ThemedText>
                <ThemedText style={[styles.gridHeaderText, { flex: 10, color: '#3B2D17' }]}>Weight</ThemedText>
                <ThemedText style={[styles.gridHeaderText, { flex: 12, color: '#3B2D17' }]}>Cost/Gm</ThemedText>
                <ThemedText style={[styles.gridHeaderText, { flex: 10, color: '#3B2D17' }]}>MC</ThemedText>
                <ThemedText style={[styles.gridHeaderText, { flex: 8, color: '#3B2D17' }]}>PCS</ThemedText>
                <ThemedText style={[styles.gridHeaderText, { flex: 12, color: '#3B2D17' }]}>Total Cost</ThemedText>
              </View>

              <View style={[styles.gridRow, { borderBottomWidth: 0, paddingVertical: 4 }]}>
                <View style={{ flex: 15, paddingRight: 4 }}>
                  <View style={styles.lookupContainer}>
                    <TextInput
                      ref={catalogueCodeRef}
                      style={[styles.input, { flex: 1, padding: 3, height: 26, borderTopRightRadius: 0, borderBottomRightRadius: 0 }]}
                      value={currentDetail.CatalogueCode}
                      onChangeText={(t: string) => updateDetail('CatalogueCode', t)}
                      onSubmitEditing={() => focusField(weightRef)}
                      returnKeyType="next"
                      onBlur={async () => {
                        const code = String(currentDetail.CatalogueCode ?? '').trim();
                        if (!code) return;
                        try {
                          const res = await fetch(`${API_URL}/lookup/catalogue/${encodeURIComponent(code)}`);
                          const data = await res.json();
                          if (data.success && data.data) {
                            updateDetail('CategoryCode', data.data.CategoryCode || '');
                            updateDetail('Description', data.data.CatalogueName || '');
                            if (!currentDetail.CostPerGram && headerState.CostPerGram) {
                              updateDetail('CostPerGram', headerState.CostPerGram);
                            }
                            if (!currentDetail.PCS) updateDetail('PCS', '1');
                          } else {
                            showToast('Invalid CatalogueCode', 'error');
                          }
                        } catch (e) {
                          console.log('Error looking up catalogue:', e);
                        }
                      }}
                    />
                    <TouchableOpacity
                      style={[styles.lookupBtn, { width: 26, height: 26 }]}
                      onPress={openCatalogueLov}
                    >
                      <ThemedText style={styles.lookupBtnText}>...</ThemedText>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={{ flex: 13, paddingRight: 4 }}>
                  <TextInput
                    style={[styles.input, { flex: 1, padding: 3, height: 26 }]}
                    value={currentDetail.CategoryCode}
                    onChangeText={(t: string) => updateDetail('CategoryCode', t)}
                    onBlur={async () => {
                      const code = String(currentDetail.CategoryCode ?? '').trim();
                      if (!code) return;
                      try {
                        const res = await fetch(`${API_URL}/lookup/category/${encodeURIComponent(code)}`);
                        const data = await res.json();
                        if (data.success && data.data) {
                          if (!currentDetail.Description) updateDetail('Description', data.data.CategoryName || '');
                          if (!currentDetail.CostPerGram && headerState.CostPerGram) {
                            updateDetail('CostPerGram', headerState.CostPerGram);
                          }
                          if (!currentDetail.PCS) updateDetail('PCS', '1');
                        } else {
                          showToast('Invalid CategoryCode', 'error');
                        }
                      } catch (e) {
                        console.log('Error looking up category:', e);
                      }
                    }}
                  />
                </View>

                <View style={{ flex: 20, paddingRight: 4 }}>
                  <TextInput
                    style={[styles.input, { flex: 1, padding: 3, height: 26 }]}
                    value={currentDetail.Description}
                    onChangeText={(t: string) => updateDetail('Description', t)}
                  />
                </View>

                <View style={{ flex: 10, paddingRight: 4 }}>
                  <TextInput
                    ref={weightRef}
                    style={[styles.input, { flex: 1, padding: 3, height: 26 }]}
                    value={currentDetail.Weight}
                    onChangeText={(t: string) => {
                      const clean = t.replace(/[^0-9.]/g, '');
                      updateDetail('Weight', clean);
                    }}
                    onSubmitEditing={() => focusField(detailCostPerGramRef)}
                    returnKeyType="next"
                    keyboardType="numeric"
                    onBlur={() => {
                      const w = parseFloat(currentDetail.Weight);
                      if (isNaN(w) || w <= 0) {
                        updateDetail('Weight', '0.00');
                      } else {
                        updateDetail('Weight', w.toFixed(2));
                      }
                    }}
                  />
                </View>

                <View style={{ flex: 12, paddingRight: 4 }}>
                  <TextInput
                    ref={detailCostPerGramRef}
                    style={[styles.input, { flex: 1, padding: 3, height: 26 }]}
                    value={currentDetail.CostPerGram}
                    onChangeText={(t: string) => {
                      const clean = t.replace(/[^0-9.]/g, '');
                      updateDetail('CostPerGram', clean);
                    }}
                    onSubmitEditing={() => focusField(mcRef)}
                    returnKeyType="next"
                    keyboardType="numeric"
                    onBlur={() => {
                      const c = parseFloat(currentDetail.CostPerGram);
                      if (isNaN(c) || c <= 0) {
                        updateDetail('CostPerGram', '0.00');
                      } else {
                        updateDetail('CostPerGram', c.toFixed(2));
                      }
                    }}
                  />
                </View>

                <View style={{ flex: 10, paddingRight: 4 }}>
                  <TextInput
                    ref={mcRef}
                    style={[styles.input, { flex: 1, padding: 3, height: 26 }]}
                    value={currentDetail.MC}
                    onChangeText={(t: string) => {
                      const clean = t.replace(/[^0-9.]/g, '');
                      updateDetail('MC', clean);
                    }}
                    onSubmitEditing={() => focusField(pcsRef)}
                    returnKeyType="next"
                    keyboardType="numeric"
                    onBlur={() => {
                      const mc = parseFloat(currentDetail.MC);
                      if (isNaN(mc) || mc <= 0) {
                        updateDetail('MC', '0.00');
                      } else {
                        updateDetail('MC', mc.toFixed(2));
                      }
                    }}
                  />
                </View>

                <View style={{ flex: 8, paddingRight: 4 }}>
                  <TextInput
                    ref={pcsRef}
                    style={[styles.input, { flex: 1, padding: 3, height: 26 }]}
                    value={currentDetail.PCS}
                    onChangeText={(t: string) => {
                      const clean = t.replace(/[^0-9]/g, '');
                      updateDetail('PCS', clean);
                    }}
                    onSubmitEditing={() => {
                      addDetail();
                      focusField(catalogueCodeRef);
                    }}
                    returnKeyType="done"
                    keyboardType="numeric"
                    onBlur={() => {
                      const p = parseInt(currentDetail.PCS);
                      if (isNaN(p) || p <= 0) {
                        updateDetail('PCS', '1');
                      } else {
                        updateDetail('PCS', p.toString());
                      }
                    }}
                  />
                </View>

                <View style={{ flex: 12 }}>
                  <TextInput
                    style={[styles.input, styles.readonlyInput, { flex: 1, padding: 3, height: 26 }]}
                    value={currentDetail.TotalCost}
                    editable={false}
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <View style={[styles.row, { justifyContent: 'space-between', alignItems: 'center', marginTop: 4, paddingRight: 4, flexWrap: 'nowrap' }]}>
                {/* Match Jobsheet Checkbox */}
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Checkbox
                    label="Match Jobsheet"
                    selected={matchJobSheetVisible}
                    onPress={() => {
                      const nextVisible = !matchJobSheetVisible;
                      setMatchJobSheetVisible(nextVisible);
                      if (!nextVisible) {
                        updateHeader('MatchJobSheetNo', '');
                        updateHeader('MatchWeight', '');
                        updateHeader('MatchPCS', '');
                        setMatchAccessoriesData([]);
                        setSelectedMatchRow(null);
                      }
                    }}
                  />
                </View>

                {/* Action Buttons */}
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#F9F2E2', borderColor: '#B8903B' }]}
                    onPress={addDetail}
                  >
                    <ThemedText style={{ color: '#9E6D08', fontWeight: 'bold', fontSize: 12 }}>
                      {selectedIndex !== null ? 'Update' : 'Add'}
                    </ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#FFFFFF', borderColor: '#F2A8A2' }]}
                    onPress={deleteSelectedDetail}
                  >
                    <ThemedText style={{ color: '#D93829', fontWeight: 'bold', fontSize: 12 }}>Delete</ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#FFFFFF', borderColor: '#DFD5C3' }]}
                    onPress={() => {
                      setSelectedIndex(null);
                      setCurrentDetail({
                        CatalogueCode: '',
                        CategoryCode: '',
                        Description: '',
                        Weight: '',
                        CostPerGram: headerState.CostPerGram || '',
                        MC: '',
                        PCS: '1',
                        GoldLoss: '',
                        TotalCost: ''
                      });
                    }}
                  >
                    <ThemedText style={{ color: '#5C4A28', fontWeight: 'bold', fontSize: 12 }}>Clear</ThemedText>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        </ScrollView>


        {/* BOTTOM SECTION: Match JobSheet Panel (when toggled on) */}
        {matchJobSheetVisible && (
          <View style={[styles.footerSection, { borderTopWidth: 0, paddingTop: 4 }]}>
            <View style={{ flex: 1 }}>
              {/* Match Jobsheet Floating/Embedded Panel (Matches VB frmJobSheet grpMatchJobsheet) */}
              <View style={[styles.goldCard, { maxWidth: 520, marginTop: 4, padding: 10, borderColor: '#D4AF37', backgroundColor: '#FFFDF9' }]}>
                {/* Header Row: Match JobSheet No Lookup */}
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
                  <ThemedText style={{ fontSize: 12, fontWeight: 'bold', color: '#3B2D17', width: 110 }}>Match JobSheet</ThemedText>
                  <View style={{ flexDirection: 'row', flex: 1, maxWidth: 200 }}>
                    <TextInput
                      style={[styles.input, { flex: 1, borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRightWidth: 0, height: 28 }]}
                      value={headerState.MatchJobSheetNo}
                      onChangeText={(text) => {
                        updateHeader('MatchJobSheetNo', text);
                        if (text.trim()) loadMatchAccessories(text);
                      }}
                      placeholder="JobSheet No"
                    />
                    <TouchableOpacity style={[styles.lookupBtn, { height: 28, width: 28 }]} onPress={openMatchJobSheetLov}>
                      <ThemedText style={styles.lookupBtnText}>...</ThemedText>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Grid Header & Rows (dgvHeader in VB) */}
                <View style={{ borderWidth: 1, borderColor: '#E8DCC4', borderRadius: 4, overflow: 'hidden', marginBottom: 10, backgroundColor: '#FFFFFF' }}>
                  <View style={{ flexDirection: 'row', backgroundColor: '#F5E7CA', paddingVertical: 5, paddingHorizontal: 6 }}>
                    <ThemedText style={{ flex: 14, fontSize: 11, fontWeight: 'bold', color: '#3B2D17' }}>Catalogue Code</ThemedText>
                    <ThemedText style={{ flex: 10, fontSize: 11, fontWeight: 'bold', color: '#3B2D17' }}>Weight</ThemedText>
                    <ThemedText style={{ flex: 8, fontSize: 11, fontWeight: 'bold', color: '#3B2D17' }}>PCS</ThemedText>
                  </View>

                  <ScrollView style={{ maxHeight: 110 }}>
                    {matchAccessoriesData.length === 0 ? (
                      <View style={{ paddingVertical: 14, alignItems: 'center' }}>
                        <ThemedText style={{ fontSize: 11, color: '#888' }}>
                          {headerState.MatchJobSheetNo ? 'No accessories found for this JobSheet' : 'Select a JobSheet above'}
                        </ThemedText>
                      </View>
                    ) : (
                      matchAccessoriesData.map((row, idx) => {
                        const isSelected = selectedMatchRow === row;
                        return (
                          <TouchableOpacity
                            key={idx}
                            style={{
                              flexDirection: 'row',
                              paddingVertical: 5,
                              paddingHorizontal: 6,
                              backgroundColor: isSelected ? '#FDF1D6' : idx % 2 === 0 ? '#FFFFFF' : '#FAF6EE',
                              borderBottomWidth: idx === matchAccessoriesData.length - 1 ? 0 : 1,
                              borderBottomColor: '#F0E6D2'
                            }}
                            onPress={() => {
                              setSelectedMatchRow(row);
                              updateHeader('MatchWeight', String(row.Weight ?? ''));
                              updateHeader('MatchPCS', String(row.PCS ?? ''));
                            }}
                          >
                            <ThemedText style={{ flex: 14, fontSize: 11, color: '#332717', fontWeight: isSelected ? 'bold' : 'normal' }}>
                              {row.CatalogueCode}
                            </ThemedText>
                            <ThemedText style={{ flex: 10, fontSize: 11, color: '#332717' }}>
                              {parseFloat(row.Weight || 0).toFixed(2)}
                            </ThemedText>
                            <ThemedText style={{ flex: 8, fontSize: 11, color: '#332717' }}>
                              {row.PCS || 1}
                            </ThemedText>
                          </TouchableOpacity>
                        );
                      })
                    )}
                  </ScrollView>
                </View>

                {/* Bottom Row: Weight, PCS, and Add button (Button1 in VB) */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <ThemedText style={{ fontSize: 11, fontWeight: 'bold', color: '#3B2D17', marginRight: 4 }}>Weight</ThemedText>
                    <TextInput
                      style={[styles.input, { width: 65, height: 26, fontSize: 11, marginRight: 10 }]}
                      value={headerState.MatchWeight}
                      onChangeText={(t) => updateHeader('MatchWeight', t.replace(/[^0-9.]/g, ''))}
                      keyboardType="numeric"
                    />

                    <ThemedText style={{ fontSize: 11, fontWeight: 'bold', color: '#3B2D17', marginRight: 4 }}>PCS</ThemedText>
                    <TextInput
                      style={[styles.input, { width: 45, height: 26, fontSize: 11 }]}
                      value={headerState.MatchPCS}
                      onChangeText={(t) => updateHeader('MatchPCS', t.replace(/[^0-9]/g, ''))}
                      keyboardType="numeric"
                    />
                  </View>

                  <TouchableOpacity
                    style={[styles.mainActionBtn, { backgroundColor: '#F9F2E2', borderColor: '#B8903B', paddingVertical: 4, paddingHorizontal: 16 }]}
                    onPress={addMatchAccessoryToDetail}
                  >
                    <ThemedText style={{ color: '#9E6D08', fontWeight: 'bold', fontSize: 11 }}>Add</ThemedText>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        )}

      </ScrollView>

      {/* LOV Modal */}
      <Modal visible={lovVisible} transparent={true} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { backgroundColor: cardColor, borderColor: borderColor, width: '90%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <ThemedText style={[styles.modalTitle, { color: textColor, marginBottom: 0 }]}>Select JobSheet</ThemedText>
              <TouchableOpacity onPress={() => setLovVisible(false)}>
                <Ionicons name="close" size={24} color={textColor} />
              </TouchableOpacity>
            </View>

            {/* LOV Header */}
            <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: borderColor, paddingBottom: 8, marginBottom: 8 }}>
              <ThemedText style={{ flex: 1.5, fontWeight: 'bold', color: textColor, fontSize: 12 }}>JobSheetNo</ThemedText>
              <ThemedText style={{ flex: 1, fontWeight: 'bold', color: textColor, fontSize: 12 }}>SupplierCode</ThemedText>
              <ThemedText style={{ flex: 1, fontWeight: 'bold', color: textColor, fontSize: 12 }}>PurchaseBillNo</ThemedText>
              <ThemedText style={{ flex: 1, fontWeight: 'bold', color: textColor, fontSize: 12 }}>TotalCost</ThemedText>
            </View>

            <FlatList
              data={lovData}
              keyExtractor={(item, index) => item.JobSheetNo ? item.JobSheetNo.toString() : index.toString()}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.lovItem, { borderBottomColor: borderColor, flexDirection: 'row', paddingVertical: 10 }]}
                  onPress={() => {
                    setLovVisible(false);
                    loadJobSheet(item.JobSheetNo);
                  }}
                >
                  <ThemedText style={{ flex: 1.5, color: textColor, fontSize: 12 }}>{item.JobSheetNo}</ThemedText>
                  <ThemedText style={{ flex: 1, color: textColor, fontSize: 12 }}>{item.SupplierCode}</ThemedText>
                  <ThemedText style={{ flex: 1, color: textColor, fontSize: 12 }}>{item.PurchaseBillNo}</ThemedText>
                  <ThemedText style={{ flex: 1, color: textColor, fontSize: 12 }}>{item.TotalCost}</ThemedText>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      {/* Supplier LOV Modal */}
      <Modal visible={supplierLovVisible} transparent={true} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { backgroundColor: cardColor, borderColor: borderColor, width: '90%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <ThemedText style={[styles.modalTitle, { color: textColor, marginBottom: 0 }]}>Select Supplier</ThemedText>
              <TouchableOpacity onPress={() => setSupplierLovVisible(false)}>
                <Ionicons name="close" size={24} color={textColor} />
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: borderColor, paddingBottom: 8, marginBottom: 8 }}>
              <ThemedText style={{ flex: 1, fontWeight: 'bold', color: textColor, fontSize: 12 }}>SupplierCode</ThemedText>
              <ThemedText style={{ flex: 2, fontWeight: 'bold', color: textColor, fontSize: 12 }}>SupplierName</ThemedText>
            </View>

            <FlatList
              data={supplierLovData}
              keyExtractor={(item, index) => item.SupplierCode ? item.SupplierCode.toString() : index.toString()}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.lovItem, { borderBottomColor: borderColor, flexDirection: 'row', paddingVertical: 10 }]}
                  onPress={() => {
                    setSupplierLovVisible(false);
                    onSupplierSelected(item);
                  }}
                >
                  <ThemedText style={{ flex: 1, color: textColor, fontSize: 12 }}>{item.SupplierCode}</ThemedText>
                  <ThemedText style={{ flex: 2, color: textColor, fontSize: 12 }}>{item.SupplierName}</ThemedText>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      {/* Currency LOV Modal */}
      <Modal visible={currencyLovVisible} transparent={true} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { backgroundColor: cardColor, borderColor: borderColor, width: '90%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <ThemedText style={[styles.modalTitle, { color: textColor, marginBottom: 0 }]}>Select Currency</ThemedText>
              <TouchableOpacity onPress={() => setCurrencyLovVisible(false)}>
                <Ionicons name="close" size={24} color={textColor} />
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: borderColor, paddingBottom: 8, marginBottom: 8 }}>
              <ThemedText style={{ flex: 1, fontWeight: 'bold', color: textColor, fontSize: 12 }}>Code</ThemedText>
              <ThemedText style={{ flex: 2, fontWeight: 'bold', color: textColor, fontSize: 12 }}>Name</ThemedText>
              <ThemedText style={{ flex: 1, fontWeight: 'bold', color: textColor, fontSize: 12 }}>Rate</ThemedText>
            </View>

            <FlatList
              data={currencyLovData}
              keyExtractor={(item, index) => item.CurrencyCode ? item.CurrencyCode.toString() : index.toString()}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.lovItem, { borderBottomColor: borderColor, flexDirection: 'row', paddingVertical: 10 }]}
                  onPress={() => {
                    setCurrencyLovVisible(false);
                    setHeaderState(prev => ({
                      ...prev,
                      CurrencyCode: item.CurrencyCode,
                      CurrencyName: item.CurrencyName,
                      CurrencyRate: item.CurrencyRate != null ? item.CurrencyRate.toString() : '1.0'
                    }));
                  }}
                >
                  <ThemedText style={{ flex: 1, color: textColor, fontSize: 12 }}>{item.CurrencyCode}</ThemedText>
                  <ThemedText style={{ flex: 2, color: textColor, fontSize: 12 }}>{item.CurrencyName}</ThemedText>
                  <ThemedText style={{ flex: 1, color: textColor, fontSize: 12 }}>{item.CurrencyRate}</ThemedText>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      {/* Catalogue LOV Modal */}
      <Modal visible={catalogueLovVisible} transparent={true} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { backgroundColor: cardColor, borderColor: borderColor, width: '90%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <ThemedText style={[styles.modalTitle, { color: textColor, marginBottom: 0 }]}>Select Catalogue</ThemedText>
              <TouchableOpacity onPress={() => setCatalogueLovVisible(false)}>
                <Ionicons name="close" size={24} color={textColor} />
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: borderColor, paddingBottom: 8, marginBottom: 8 }}>
              <ThemedText style={{ flex: 1, fontWeight: 'bold', color: textColor, fontSize: 12 }}>CatalogueCode</ThemedText>
              <ThemedText style={{ flex: 1, fontWeight: 'bold', color: textColor, fontSize: 12 }}>CategoryCode</ThemedText>
              <ThemedText style={{ flex: 2, fontWeight: 'bold', color: textColor, fontSize: 12 }}>CatalogueName</ThemedText>
            </View>

            <FlatList
              data={catalogueLovData}
              keyExtractor={(item, index) => item.CatalogueCode ? item.CatalogueCode.toString() : index.toString()}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.lovItem, { borderBottomColor: borderColor, flexDirection: 'row', paddingVertical: 10 }]}
                  onPress={() => {
                    setCatalogueLovVisible(false);
                    updateDetail('CatalogueCode', item.CatalogueCode);
                    if (item.CatalogueName) updateDetail('Description', item.CatalogueName);
                    if (item.CategoryCode) updateDetail('CategoryCode', item.CategoryCode);
                    if (!currentDetail.CostPerGram && headerState.CostPerGram) {
                      updateDetail('CostPerGram', headerState.CostPerGram);
                    }
                    if (!currentDetail.PCS) updateDetail('PCS', '1');
                  }}
                >
                  <ThemedText style={{ flex: 1, color: textColor, fontSize: 12 }}>{item.CatalogueCode}</ThemedText>
                  <ThemedText style={{ flex: 1, color: textColor, fontSize: 12 }}>{item.CategoryCode}</ThemedText>
                  <ThemedText style={{ flex: 2, color: textColor, fontSize: 12 }}>{item.CatalogueName}</ThemedText>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      {/* Sales Order (SO No) LOV Modal */}
      <Modal visible={salesOrderLovVisible} transparent={true} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { backgroundColor: cardColor, borderColor: borderColor, width: '90%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <ThemedText style={[styles.modalTitle, { color: textColor, marginBottom: 0 }]}>Select Sales Order</ThemedText>
              <TouchableOpacity onPress={() => setSalesOrderLovVisible(false)}>
                <Ionicons name="close" size={24} color={textColor} />
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: borderColor, paddingBottom: 8, marginBottom: 8 }}>
              <ThemedText style={{ flex: 1.5, fontWeight: 'bold', color: textColor, fontSize: 12 }}>Sales Order No</ThemedText>
              <ThemedText style={{ flex: 1.2, fontWeight: 'bold', color: textColor, fontSize: 12 }}>Supplier Code</ThemedText>
              <ThemedText style={{ flex: 1.2, fontWeight: 'bold', color: textColor, fontSize: 12 }}>SO Date</ThemedText>
              <ThemedText style={{ flex: 1.2, fontWeight: 'bold', color: textColor, fontSize: 12 }}>Due Date</ThemedText>
            </View>

            {salesOrderLovData.length === 0 ? (
              <View style={{ paddingVertical: 20, alignItems: 'center' }}>
                <ThemedText style={{ color: subtitleColor, fontSize: 12 }}>No Sales Orders found</ThemedText>
              </View>
            ) : (
              <FlatList
                data={salesOrderLovData}
                keyExtractor={(item, index) => item.SalesOrderNo ? item.SalesOrderNo.toString() : index.toString()}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[styles.lovItem, { borderBottomColor: borderColor, flexDirection: 'row', paddingVertical: 10 }]}
                    onPress={() => {
                      setSalesOrderLovVisible(false);
                      updateHeader('SalesOrderNo', item.SalesOrderNo ? item.SalesOrderNo.toString().trim() : '');
                    }}
                  >
                    <ThemedText style={{ flex: 1.5, color: textColor, fontSize: 12 }}>{item.SalesOrderNo}</ThemedText>
                    <ThemedText style={{ flex: 1.2, color: textColor, fontSize: 12 }}>{item.SupplierCode}</ThemedText>
                    <ThemedText style={{ flex: 1.2, color: textColor, fontSize: 12 }}>{item.SalesOrderDate}</ThemedText>
                    <ThemedText style={{ flex: 1.2, color: textColor, fontSize: 12 }}>{item.DueDate}</ThemedText>
                  </TouchableOpacity>
                )}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Match JobSheet (Accessories='Y') LOV Modal */}
      <Modal visible={matchJobSheetLovVisible} transparent={true} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { backgroundColor: cardColor, borderColor: borderColor, width: '90%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <ThemedText style={[styles.modalTitle, { color: textColor, marginBottom: 0 }]}>Select Match JobSheet (Accessories)</ThemedText>
              <TouchableOpacity onPress={() => setMatchJobSheetLovVisible(false)}>
                <Ionicons name="close" size={24} color={textColor} />
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: borderColor, paddingBottom: 8, marginBottom: 8 }}>
              <ThemedText style={{ flex: 1.5, fontWeight: 'bold', color: textColor, fontSize: 12 }}>JobSheet No</ThemedText>
              <ThemedText style={{ flex: 1.2, fontWeight: 'bold', color: textColor, fontSize: 12 }}>Supplier</ThemedText>
              <ThemedText style={{ flex: 1.2, fontWeight: 'bold', color: textColor, fontSize: 12 }}>Date</ThemedText>
              <ThemedText style={{ flex: 1.2, fontWeight: 'bold', color: textColor, fontSize: 12 }}>Total Cost</ThemedText>
            </View>

            {matchJobSheetLovData.length === 0 ? (
              <View style={{ paddingVertical: 20, alignItems: 'center' }}>
                <ThemedText style={{ color: subtitleColor, fontSize: 12 }}>No Accessories JobSheets found</ThemedText>
              </View>
            ) : (
              <FlatList
                data={matchJobSheetLovData}
                keyExtractor={(item, index) => item.JobSheetNo ? item.JobSheetNo.toString() : index.toString()}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[styles.lovItem, { borderBottomColor: borderColor, flexDirection: 'row', paddingVertical: 10 }]}
                    onPress={() => {
                      setMatchJobSheetLovVisible(false);
                      const jsNo = item.JobSheetNo ? item.JobSheetNo.toString().trim() : '';
                      updateHeader('MatchJobSheetNo', jsNo);
                      loadMatchAccessories(jsNo);
                    }}
                  >
                    <ThemedText style={{ flex: 1.5, color: textColor, fontSize: 12 }}>{item.JobSheetNo}</ThemedText>
                    <ThemedText style={{ flex: 1.2, color: textColor, fontSize: 12 }}>{item.SupplierCode}</ThemedText>
                    <ThemedText style={{ flex: 1.2, color: textColor, fontSize: 12 }}>{item.JobSheetDate}</ThemedText>
                    <ThemedText style={{ flex: 1.2, color: textColor, fontSize: 12 }}>{parseFloat(item.TotalCost || 0).toFixed(2)}</ThemedText>
                  </TouchableOpacity>
                )}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* TaelPercent LOV Modal */}
      <Modal visible={taelPercentLovVisible} transparent={true} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { backgroundColor: cardColor, borderColor: borderColor, width: '90%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <ThemedText style={[styles.modalTitle, { color: textColor, marginBottom: 0 }]}>Select Tael Percent</ThemedText>
              <TouchableOpacity onPress={() => setTaelPercentLovVisible(false)}>
                <Ionicons name="close" size={24} color={textColor} />
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: borderColor, paddingBottom: 8, marginBottom: 8 }}>
              <ThemedText style={{ flex: 1, fontWeight: 'bold', color: textColor, fontSize: 12 }}>TaelPercent</ThemedText>
              <ThemedText style={{ flex: 1, fontWeight: 'bold', color: textColor, fontSize: 12 }}>TaelPercent1</ThemedText>
              <ThemedText style={{ flex: 1, fontWeight: 'bold', color: textColor, fontSize: 12 }}>TaelPercent2</ThemedText>
              <ThemedText style={{ flex: 1, fontWeight: 'bold', color: textColor, fontSize: 12 }}>TaelPercent3</ThemedText>
            </View>

            <FlatList
              data={taelPercentLovData}
              keyExtractor={(item, index) => item.TaelPercent ? item.TaelPercent.toString() : index.toString()}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.lovItem, { borderBottomColor: borderColor, flexDirection: 'row', paddingVertical: 10 }]}
                  onPress={() => {
                    setTaelPercentLovVisible(false);
                    const selectedPercent = item.TaelPercent?.toString() || '';
                    const daysVal = parseFloat(item.TaelPercent1) || 0;
                    const baseDate = headerState.PurchaseBillDate || headerState.JobSheetDate || getTodayDDMMYYYY();
                    const newDueDate = calculateDueDateFromDays(baseDate, daysVal);

                    setHeaderState(prev => {
                      const next = {
                        ...prev,
                        TaelPercent: selectedPercent,
                        DueDate: newDueDate || prev.DueDate
                      };
                      if (parseFloat(next.TaelRate) > 0) {
                        next.CostPerGram = calculateCostPerGram(chkGST1, next);
                      } else if (parseFloat(next.CostPerGram) > 0) {
                        next.TaelRate = calculateTaelFromCost(chkGST1, next);
                      }
                      return next;
                    });
                  }}
                >
                  <ThemedText style={{ flex: 1, color: textColor, fontSize: 12 }}>{item.TaelPercent}</ThemedText>
                  <ThemedText style={{ flex: 1, color: textColor, fontSize: 12 }}>{item.TaelPercent1}</ThemedText>
                  <ThemedText style={{ flex: 1, color: textColor, fontSize: 12 }}>{item.TaelPercent2}</ThemedText>
                  <ThemedText style={{ flex: 1, color: textColor, fontSize: 12 }}>{item.TaelPercent3}</ThemedText>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
      {toast && (
        <View style={[styles.toast, { backgroundColor: toast.type === 'success' ? '#4CAF50' : '#F44336' }]}>
          <ThemedText style={styles.toastText}>{toast.message}</ThemedText>
        </View>
      )}

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 5, borderBottomWidth: 1 },
  backButton: { padding: 2, marginRight: 8 },
  title: { fontSize: 17, fontWeight: '400', letterSpacing: 0.5 },
  container: { flex: 1, paddingVertical: 8, paddingHorizontal: 16 },
  contentContainer: { paddingBottom: 40 },

  // Luxury Gold Card Styling
  goldCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E8DCB8',
    overflow: 'hidden',
    shadowColor: '#A38035',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  cardHeaderBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5E7CA',
    borderBottomWidth: 1,
    borderBottomColor: '#E2D3B3',
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  headerIconBadge: {
    width: 20,
    height: 20,
    borderRadius: 4,
    backgroundColor: '#FFF8EA',
    borderWidth: 1,
    borderColor: '#E2D2AF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  cardHeaderTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#3B2D17',
    letterSpacing: 0.3,
  },
  cardBody: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },

  // Rows and Labels
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 2, flexWrap: 'wrap' },
  fieldContainer: { marginBottom: 2, paddingHorizontal: 4 },
  label: { fontSize: 11, fontWeight: 'bold', width: 96, marginRight: 6, color: '#3A2E19' },
  labelRight: { fontSize: 11, fontWeight: 'bold', textAlign: 'right', marginRight: 8, color: '#3A2E19' },

  // Rounded Inputs
  input: {
    borderWidth: 1,
    borderColor: '#E2D7C5',
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 1,
    fontSize: 11.5,
    height: 25,
    backgroundColor: '#FFFFFF',
    color: '#2C2519',
  },
  readonlyInput: {
    backgroundColor: '#F8F5EE',
    borderColor: '#EADBCA',
    color: '#554736',
  },

  // Lookups & Buttons
  lookupContainer: { flexDirection: 'row' },
  lookupBtn: {
    width: 28,
    height: 25,
    borderWidth: 1,
    borderColor: '#E2D7C5',
    borderLeftWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderTopRightRadius: 5,
    borderBottomRightRadius: 5,
    backgroundColor: '#FAF5EA',
  },
  lookupBtnText: {
    color: '#6E5528',
    fontWeight: 'bold',
    fontSize: 11.5,
  },

  // Pill Box for Grouped Choices
  pillBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
    borderWidth: 1,
    borderColor: '#DFD3BC',
    borderRadius: 12,
    paddingHorizontal: 5,
    paddingVertical: 1,
    height: 23,
    backgroundColor: '#FBF8F2',
  },

  // Radios and Checkboxes
  radioContainer: { flexDirection: 'row', alignItems: 'center', marginVertical: 1, marginRight: 10 },
  radioCircle: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#B8903B',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 4,
    backgroundColor: '#FFFFFF',
  },
  radioInner: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#B8903B',
  },
  radioLabel: { fontSize: 11, color: '#362B1A', fontWeight: '500' },
  checkboxSquare: {
    width: 14,
    height: 14,
    borderWidth: 1.5,
    borderColor: '#B8903B',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 4,
    borderRadius: 3,
  },

  // Total Cost Highlight Banner
  totalCostBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF4DC',
    borderWidth: 1,
    borderColor: '#ECD8AB',
    borderRadius: 5,
    paddingVertical: 3,
    paddingHorizontal: 8,
    marginTop: 4,
  },
  totalCostLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  totalCostIconBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#9B6E16',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  totalCostTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#473210',
  },
  totalCostValueBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8D4A2',
    borderRadius: 4,
    paddingVertical: 2,
    paddingHorizontal: 12,
    minWidth: 100,
    alignItems: 'flex-end',
  },
  totalCostValueText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#281B08',
  },

  // Table Styling
  addLineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#9E6D08',
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 5,
  },
  addLineBtnText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 11,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F5E7CA',
    borderBottomWidth: 1,
    borderBottomColor: '#E2D3B3',
    paddingVertical: 3,
    paddingHorizontal: 6,
  },
  tableHeaderText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#3B2D17',
    paddingHorizontal: 4,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F0E6D2',
    alignItems: 'center',
  },
  tableCellText: {
    fontSize: 10.5,
    color: '#332717',
    paddingHorizontal: 4,
  },
  emptyTableState: {
    paddingVertical: 30,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  tableTotalRow: {
    flexDirection: 'row',
    backgroundColor: '#F9F1DF',
    borderTopWidth: 1,
    borderTopColor: '#E5D6B6',
    paddingVertical: 3,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  tableTotalCellText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#32230D',
    paddingHorizontal: 4,
  },

  // Legacy Grid / Modals & Actions
  gridSection: { borderWidth: 1, borderRadius: 6, marginBottom: 12 },
  gridHeader: { flexDirection: 'row', paddingVertical: 3, paddingHorizontal: 4, borderBottomWidth: 1 },
  gridHeaderText: { fontSize: 10, fontWeight: 'bold', paddingHorizontal: 4 },
  gridRow: { flexDirection: 'row', paddingVertical: 4, paddingHorizontal: 4, borderBottomWidth: 1 },
  gridCellText: { fontSize: 12, paddingHorizontal: 4 },
  entrySection: { marginBottom: 16 },
  actionBtn: { paddingVertical: 4, paddingHorizontal: 14, borderRadius: 4, marginLeft: 8, borderWidth: 1 },
  footerSection: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingTop: 8, borderTopWidth: 1, borderTopColor: '#EADBCA' },
  mainActionBtn: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 5, marginLeft: 6, borderWidth: 1 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContainer: { width: '80%', maxHeight: '80%', borderWidth: 1, borderRadius: 8, padding: 16 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 12 },
  lovItem: { paddingVertical: 12, borderBottomWidth: 1 },
  toast: {
    position: 'absolute',
    top: 40,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    elevation: 5,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    zIndex: 9999,
  },
  toastText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
});
