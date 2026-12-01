import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Easing,
  Image,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  UIManager,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

if (Platform.OS === 'android') {
  if (UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }
}

import { ThemedText } from '@/components/themed-text';
import { API_BASE_URL } from '@/constants/api';
import { MENU_STRUCTURE } from '@/constants/menuConfig';
import { useThemeContext } from '@/contexts/ThemeContext';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useUserPermissions } from '@/contexts/UserPermissionContext';

interface ClassRateItem {
  ClassCode: string;
  ClassName: string;
  Rate: number | string;
  FromDate?: string;
  ToDate?: string;
}

interface AnalyticsPoint {
  date: string;
  label: string;
  amount: number;
  weight: number;
  count: number;
}

type DateRangeFilter = '7D' | '30D' | 'MONTH' | 'ALL';

const formatCurrency = (val: number): string => {
  return '$' + (Number(val) || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const formatWeight = (val: number): string => {
  return (Number(val) || 0).toFixed(3) + ' g';
};

const getDateRange = (range: DateRangeFilter) => {
  const end = new Date();
  const start = new Date();

  if (range === '7D') {
    start.setDate(end.getDate() - 6);
  } else if (range === '30D') {
    start.setDate(end.getDate() - 29);
  } else if (range === 'MONTH') {
    start.setDate(1);
  } else {
    start.setFullYear(end.getFullYear() - 1);
  }

  const format = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  return { fromDate: format(start), toDate: format(end) };
};

export default function DashboardScreen() {
  const themeColors = useThemeColors();
  const theme = themeColors;
  const { accentColor, setAccentColor, setTheme } = useThemeContext();
  const {
    background: backgroundColor,
    card: cardColor,
    text: textColor,
    border: borderColor,
    subtitle: subtitleColor,
    text,
  } = themeColors;

  const { isNodeVisible, userGroupCode, clearPermissions } = useUserPermissions();
  const { username } = useLocalSearchParams();

  const [sessionUserName, setSessionUserName] = useState<string>('');
  const [sessionUserGroup, setSessionUserGroup] = useState<string>('');

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const u = window.localStorage.getItem('userName') || window.sessionStorage.getItem('userName') || '';
        const g = window.localStorage.getItem('userGroup') || window.sessionStorage.getItem('userGroup') || '';
        if (u) setSessionUserName(u);
        if (g) setSessionUserGroup(g);
      } catch (_) {}
    }
  }, [userGroupCode]);

  const displayUsername = sessionUserName || (typeof username === 'string' && username ? username : 'User');
  const displayUserGroup = userGroupCode || sessionUserGroup || 'Staff';

  const [windowWidth, setWindowWidth] = useState(Dimensions.get('window').width);
  useEffect(() => {
    const sub = Dimensions.addEventListener('change', ({ window }) => {
      setWindowWidth(window.width);
    });
    return () => sub?.remove();
  }, []);
  const isDesktop = windowWidth >= 1024;
  const [isSidebarOpen, setIsSidebarOpen] = useState(isDesktop);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isLogoutModalVisible, setIsLogoutModalVisible] = useState(false);

  useEffect(() => {
    setIsSidebarOpen(isDesktop);
  }, [isDesktop]);

  const toggleSidebar = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setIsSidebarOpen(!isSidebarOpen);
  };

  const visibleSidebarItems = useMemo(() => {
    return (MENU_STRUCTURE.home || []).filter((item) => isNodeVisible(item));
  }, [isNodeVisible]);

  // ==========================================
  // TOP ROW: CLASS RATE DATA
  // ==========================================
  const [classRates, setClassRates] = useState<ClassRateItem[]>([]);
  const [loadingRates, setLoadingRates] = useState(true);
  const [selectedRateIndex, setSelectedRateIndex] = useState(0);

  const fetchRatesData = useCallback(async () => {
    try {
      setLoadingRates(true);
      let found = false;

      // 1. Try backend routes dashboard/class-rates
      try {
        const res = await fetch(`${API_BASE_URL}/dashboard/class-rates?t=${Date.now()}`);
        const json = await res.json();
        if (json.success && Array.isArray(json.data) && json.data.length > 0) {
          setClassRates(json.data);
          found = true;
        }
      } catch (_) {}

      // 2. Fallback to dailyclassrate/today
      if (!found) {
        try {
          const res = await fetch(`${API_BASE_URL}/dailyclassrate/today?t=${Date.now()}`);
          const json = await res.json();
          if (json.success && Array.isArray(json.data) && json.data.length > 0) {
            setClassRates(json.data);
            found = true;
          }
        } catch (_) {}
      }

      // 3. Fallback to /dailyclassrate
      if (!found) {
        try {
          const res = await fetch(`${API_BASE_URL}/dailyclassrate?t=${Date.now()}`);
          const json = await res.json();
          if (json.success && Array.isArray(json.data) && json.data.length > 0) {
            setClassRates(json.data.slice(0, 10));
            found = true;
          }
        } catch (_) {}
      }
    } catch (err) {
      console.error('Failed to load rates:', err);
    } finally {
      setLoadingRates(false);
    }
  }, []);

  // ==========================================
  // SECOND ROW: SALES & PURCHASE CHARTS DATA
  // ==========================================
  const [dateRange, setDateRange] = useState<DateRangeFilter>('30D');
  const [loadingCharts, setLoadingCharts] = useState(true);

  const [salesDataPoints, setSalesDataPoints] = useState<AnalyticsPoint[]>([]);
  const [salesSummary, setSalesSummary] = useState({
    totalAmount: 0,
    totalWeight: 0,
    totalCount: 0,
    growthRate: 0,
  });

  const [purchaseDataPoints, setPurchaseDataPoints] = useState<AnalyticsPoint[]>([]);
  const [purchaseSummary, setPurchaseSummary] = useState({
    totalAmount: 0,
    totalWeight: 0,
    totalCount: 0,
    growthRate: 0,
  });

  // Chart type view toggles: Purchase defaults to 'donut', Sales defaults to 'bar'
  const [purchaseChartType, setPurchaseChartType] = useState<'bar' | 'donut'>('donut');
  const [salesChartType, setSalesChartType] = useState<'bar' | 'donut'>('bar');

  const fetchAnalyticsData = useCallback(async (range: DateRangeFilter) => {
    try {
      setLoadingCharts(true);
      const { fromDate, toDate } = getDateRange(range);

      // Check backend overview route
      let fetchedDirectly = false;
      try {
        const res = await fetch(`${API_BASE_URL}/dashboard/overview?fromDate=${fromDate}&toDate=${toDate}&t=${Date.now()}`);
        const json = await res.json();
        if (json.success) {
          if (Array.isArray(json.sales?.chart)) {
            setSalesDataPoints(json.sales.chart);
            setSalesSummary({
              totalAmount: Number(json.sales.summary?.totalAmount || 0),
              totalWeight: Number(json.sales.summary?.totalWeight || 0),
              totalCount: Number(json.sales.summary?.totalCount || 0),
              growthRate: Number(json.sales.summary?.growthRate || 0),
            });
          }
          if (Array.isArray(json.purchase?.chart)) {
            setPurchaseDataPoints(json.purchase.chart);
            setPurchaseSummary({
              totalAmount: Number(json.purchase.summary?.totalAmount || 0),
              totalWeight: Number(json.purchase.summary?.totalWeight || 0),
              totalCount: Number(json.purchase.summary?.totalCount || 0),
              growthRate: Number(json.purchase.summary?.growthRate || 0),
            });
          }
          fetchedDirectly = true;
        }
      } catch (_) {}

      if (fetchedDirectly) {
        setLoadingCharts(false);
        return;
      }

      // Parallel fetch from Sales & Purchase report endpoints
      const [salesRes, purchaseRes] = await Promise.allSettled([
        fetch(`${API_BASE_URL}/salesreports/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reportId: 'sales_journal',
            reportType: 'Summary',
            filters: { fromDate, toDate },
          }),
        }),
        fetch(`${API_BASE_URL}/purchasereports/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reportId: 'purchase',
            reportType: 'Summary',
            filters: { fromDate, toDate },
          }),
        }),
      ]);

      let salesItems: any[] = [];
      if (salesRes.status === 'fulfilled') {
        const json = await salesRes.value.json();
        if (json.success && Array.isArray(json.data)) salesItems = json.data;
      }

      let purchaseItems: any[] = [];
      if (purchaseRes.status === 'fulfilled') {
        const json = await purchaseRes.value.json();
        if (json.success && Array.isArray(json.data)) purchaseItems = json.data;
      }

      const buildMapAndTotals = (items: any[]) => {
        const map: Record<string, { amount: number; weight: number; count: number }> = {};
        let totalAmt = 0;
        let totalWt = 0;

        items.forEach((item) => {
          const dStr = String(item.InvoiceDate || item.JobSheetDate || item.CreateDate || item.TransDate || item.Date || fromDate).slice(0, 10);
          
          // Compute amount: check GrandTotal, TotalCost, NetAmount, TotalAmount, or Weight * CostPerGram, or MC
          let amt = Number(item.GrandTotal || item.TotalCost || item.NetAmount || item.TotalAmount || item.Amount || 0);
          const wt = Number(item.Weight || item.TotalWeight || item.GrossWeight || 0);
          const costG = Number(item.CostPerGram || 0);
          const mc = Number(item.MC || item.TotalMC || 0);

          if (amt === 0) {
            if (wt > 0 && costG > 0) {
              amt = (wt * costG) + mc;
            } else if (mc > 0) {
              amt = mc;
            }
          }

          if (!map[dStr]) map[dStr] = { amount: 0, weight: 0, count: 0 };
          map[dStr].amount += amt;
          map[dStr].weight += wt;
          map[dStr].count += 1;

          totalAmt += amt;
          totalWt += wt;
        });

        const points: AnalyticsPoint[] = Object.keys(map)
          .sort()
          .map((k) => {
            const parts = k.split('-');
            const label = parts.length === 3 ? `${parts[1]}/${parts[2]}` : k;
            return {
              date: k,
              label,
              amount: map[k].amount,
              weight: map[k].weight,
              count: map[k].count,
            };
          });

        let growth = 0;
        if (points.length >= 2) {
          const mid = Math.floor(points.length / 2);
          const first = points.slice(0, mid).reduce((a, b) => a + b.amount, 0);
          const second = points.slice(mid).reduce((a, b) => a + b.amount, 0);
          if (first > 0) growth = parseFloat((((second - first) / first) * 100).toFixed(1));
          else if (second > 0) growth = 100;
        }

        return { points, totalAmt, totalWt, count: items.length, growth };
      };

      const sData = buildMapAndTotals(salesItems);
      setSalesDataPoints(sData.points);
      setSalesSummary({
        totalAmount: sData.totalAmt,
        totalWeight: sData.totalWt,
        totalCount: sData.count,
        growthRate: sData.growth,
      });

      const pData = buildMapAndTotals(purchaseItems);
      setPurchaseDataPoints(pData.points);
      setPurchaseSummary({
        totalAmount: pData.totalAmt,
        totalWeight: pData.totalWt,
        totalCount: pData.count,
        growthRate: pData.growth,
      });
    } catch (err) {
      console.error('Error fetching analytics:', err);
    } finally {
      setLoadingCharts(false);
    }
  }, []);

  useEffect(() => {
    fetchRatesData();
    fetchAnalyticsData(dateRange);
  }, [fetchRatesData, fetchAnalyticsData, dateRange]);

  const activeRateItem = classRates[selectedRateIndex] || classRates[0] || null;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor }]} edges={['top']}>
      <View style={styles.container}>
        {/* ===================================== */}
        {/* SIDEBAR                               */}
        {/* ===================================== */}
        {isSidebarOpen && (
          <View style={[styles.sidebar, { backgroundColor: cardColor, borderRightColor: borderColor }]}>
            {/* Logo */}
            <View style={styles.logoContainer}>
              <View style={[styles.logoIconBadge, { backgroundColor: `${accentColor}15`, borderColor: accentColor }]}>
                <Ionicons name="diamond" size={20} color={accentColor} />
              </View>
              <View>
                <ThemedText style={[styles.logoText, { color: textColor }]}>
                  SMART <ThemedText style={{ color: accentColor, fontWeight: '800' }}>GOLD</ThemedText>
                </ThemedText>
              </View>
            </View>

            {/* Menu List */}
            <ScrollView style={styles.sidebarMenu} showsVerticalScrollIndicator={false}>
              {visibleSidebarItems.map((item) => {
                const isActive = item.id === 'dashboard';
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      if (item.id === 'dashboard') {
                        // Current screen
                      } else if (item.hasSubmenu) {
                        router.push({ pathname: '/(tabs)/home', params: { menu: item.id } });
                      } else if (item.route) {
                        router.push(item.route as any);
                      }
                    }}
                    style={[styles.sidebarMenuItem, isActive && { backgroundColor: accentColor }]}
                  >
                    <Ionicons
                      name={item.icon as any}
                      size={18}
                      color={isActive ? '#FFFFFF' : item.color}
                      style={styles.sidebarMenuIcon}
                    />
                    <ThemedText
                      style={[
                        styles.sidebarMenuText,
                        { color: isActive ? '#FFFFFF' : text, fontWeight: isActive ? '600' : '500' },
                      ]}
                    >
                      {item.title}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Appearance Settings */}
            <View style={styles.sidebarThemeSelector}>
              <TouchableOpacity
                style={[styles.sidebarMenuItem, { paddingHorizontal: 0, marginBottom: isSettingsOpen ? 12 : 0 }]}
                onPress={() => {
                  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                  setIsSettingsOpen(!isSettingsOpen);
                }}
              >
                <Ionicons
                  name="color-palette-outline"
                  size={18}
                  color={accentColor}
                  style={[styles.sidebarMenuIcon, { marginLeft: 16 }]}
                />
                <ThemedText style={[styles.sidebarMenuText, { color: textColor, flex: 1 }]}>Appearance</ThemedText>
                <Ionicons
                  name={isSettingsOpen ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={subtitleColor}
                  style={{ marginRight: 16 }}
                />
              </TouchableOpacity>

              {isSettingsOpen && (
                <View style={{ paddingHorizontal: 16 }}>
                  <View style={{ marginBottom: 12 }}>
                    <ThemedText style={[styles.sidebarSectionTitle, { color: subtitleColor }]}>THEME</ThemedText>
                    <View style={[styles.themeOptionsGroup, { backgroundColor, borderColor }]}>
                      <TouchableOpacity
                        style={[styles.themeOptionBtn, theme === 'light' && { backgroundColor: cardColor }]}
                        onPress={() => setTheme('light')}
                      >
                        <View
                          style={[
                            styles.themeColorDot,
                            { backgroundColor: cardColor, borderColor: '#E5E7EB', borderWidth: 1 },
                          ]}
                        />
                        <ThemedText
                          style={[
                            styles.themeOptionText,
                            { color: textColor, fontWeight: theme === 'light' ? '600' : '400' },
                          ]}
                        >
                          White
                        </ThemedText>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.themeOptionBtn, theme === 'gold' && { backgroundColor: cardColor }]}
                        onPress={() => setTheme('gold')}
                      >
                        <View style={[styles.themeColorDot, { backgroundColor: '#D4AF37' }]} />
                        <ThemedText
                          style={[
                            styles.themeOptionText,
                            { color: textColor, fontWeight: theme === 'gold' ? '600' : '400' },
                          ]}
                        >
                          Gold
                        </ThemedText>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View>
                    <ThemedText style={[styles.sidebarSectionTitle, { color: subtitleColor }]}>ACCENT COLOR</ThemedText>
                    <View style={[styles.themeOptionsGroup, { backgroundColor, borderColor }]}>
                      {['#e7a60f', '#3B82F6', '#10B981', '#F43F5E', '#8B5CF6'].map((col) => (
                        <TouchableOpacity
                          key={col}
                          style={[styles.themeOptionBtn, accentColor === col && { backgroundColor: cardColor }]}
                          onPress={() => setAccentColor(col)}
                        >
                          <View style={[styles.themeColorDot, { backgroundColor: col, marginRight: 0 }]} />
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>
              )}
            </View>

            {/* Logout Button */}
            <TouchableOpacity
              style={[styles.sidebarMenuItem, { marginTop: 4, marginBottom: 4 }]}
              onPress={() => setIsLogoutModalVisible(true)}
            >
              <Ionicons name="log-out-outline" size={18} color="#EF4444" style={styles.sidebarMenuIcon} />
              <ThemedText style={[styles.sidebarMenuText, { color: '#EF4444', fontWeight: '500' }]}>Log Out</ThemedText>
            </TouchableOpacity>

            {/* Footer */}
            <View style={[styles.sidebarFooter, { borderTopColor: borderColor }]}>
              <Image
                source={require('@/assets/images/unipro-logo.png')}
                style={{ width: 36, height: 36, resizeMode: 'contain', marginRight: 12 }}
              />
              <View style={styles.versionTextContainer}>
                <ThemedText style={[styles.versionLabel, { color: subtitleColor }]}>Powered By</ThemedText>
                <ThemedText style={[styles.versionValue, { color: textColor, fontSize: 12 }]} numberOfLines={2}>
                  Unipro Softwares SG Pte Ltd
                </ThemedText>
              </View>
            </View>
          </View>
        )}

        {/* ===================================== */}
        {/* MAIN DASHBOARD CONTENT               */}
        {/* ===================================== */}
        <View style={styles.mainContent}>
          {/* Header */}
          <View style={[styles.header, { backgroundColor: cardColor, borderBottomColor: borderColor }]}>
            <View style={styles.headerLeft}>
              <TouchableOpacity onPress={toggleSidebar} style={styles.iconButton}>
                <Ionicons name="menu-outline" size={24} color={textColor} />
              </TouchableOpacity>
              <View style={[styles.accentLine, { backgroundColor: accentColor }]} />
              <ThemedText style={[styles.headerTitle, { color: textColor }]}>Dashboard</ThemedText>
            </View>

            <View style={styles.headerRight}>
              {/* Date Filters */}
              <View style={[styles.dateFilterGroup, { backgroundColor, borderColor }]}>
                {(['7D', '30D', 'MONTH', 'ALL'] as DateRangeFilter[]).map((f) => {
                  const isSel = dateRange === f;
                  return (
                    <TouchableOpacity
                      key={f}
                      onPress={() => setDateRange(f)}
                      style={[styles.dateFilterBtn, isSel && { backgroundColor: `${accentColor}25` }]}
                    >
                      <ThemedText
                        style={[
                          styles.dateFilterBtnText,
                          { color: isSel ? accentColor : subtitleColor, fontWeight: isSel ? '700' : '500' },
                        ]}
                      >
                        {f === '7D' ? '7 Days' : f === '30D' ? '30 Days' : f === 'MONTH' ? 'This Month' : '1 Year'}
                      </ThemedText>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Refresh */}
              <TouchableOpacity
                onPress={() => {
                  fetchRatesData();
                  fetchAnalyticsData(dateRange);
                }}
                style={[styles.refreshButton, { borderColor }]}
              >
                <Ionicons name="refresh-outline" size={17} color={accentColor} />
              </TouchableOpacity>

              {/* User Profile */}
              <View style={styles.userProfile}>
                <View style={[styles.avatar, { backgroundColor: accentColor }]}>
                  <ThemedText style={styles.avatarText}>{displayUsername.charAt(0).toUpperCase()}</ThemedText>
                </View>
                <View style={styles.userInfo}>
                  <ThemedText style={[styles.userName, { color: textColor }]}>{displayUsername}</ThemedText>
                  <ThemedText style={[styles.userRole, { color: subtitleColor }]}>{displayUserGroup}</ThemedText>
                </View>
              </View>
            </View>
          </View>

          {/* Scrollable Body */}
          <ScrollView
            style={[styles.dashboardBody, { backgroundColor }]}
            contentContainerStyle={styles.dashboardBodyContent}
            showsVerticalScrollIndicator={false}
          >
            {/* ======================================================= */}
            {/* ROW 1: LIVE GOLD RATES MARQUEE TICKER CARD              */}
            {/* ======================================================= */}
            <GoldRateMarquee
              accentColor={accentColor}
              card={cardColor}
              border={borderColor}
              text={textColor}
              backgroundColor={backgroundColor}
              windowWidth={windowWidth}
            />

            {/* ======================================================= */}
            {/* ROW 2: SIDE-BY-SIDE ADVANCED CHARTS (PURCHASE & SALES)  */}
            {/* ======================================================= */}
            <View style={styles.chartsRow}>
              {/* --- PURCHASE CHART --- */}
              <View style={[styles.chartContainer, { backgroundColor: cardColor, borderColor: '#E5E7EB' }]}>
                {/* Header */}
                <View style={[styles.chartHeader, { borderBottomColor: '#F3F4F6' }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={[styles.chartIconBadge, { backgroundColor: '#EFF6FF' }]}>
                      <Ionicons name="cart-outline" size={20} color="#2563EB" />
                    </View>
                    <View>
                      <ThemedText style={[styles.chartTitle, { color: textColor }]}>Purchase Chart</ThemedText>
                      <ThemedText style={[styles.chartSubtitle, { color: subtitleColor }]}>
                        Daily procurement spending & inventory input
                      </ThemedText>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {/* Compact View Type Toggle (Bar / Donut) */}
                    <View style={styles.chartToggleContainer}>
                      <TouchableOpacity
                        onPress={() => setPurchaseChartType('bar')}
                        style={[
                          styles.chartToggleItem,
                          purchaseChartType === 'bar' && [styles.chartToggleItemActive, { backgroundColor: '#EFF6FF', borderColor: '#2563EB' }],
                        ]}
                        activeOpacity={0.7}
                      >
                        <Ionicons
                          name="bar-chart"
                          size={15}
                          color={purchaseChartType === 'bar' ? '#2563EB' : subtitleColor}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setPurchaseChartType('donut')}
                        style={[
                          styles.chartToggleItem,
                          purchaseChartType === 'donut' && [styles.chartToggleItemActive, { backgroundColor: '#EFF6FF', borderColor: '#2563EB' }],
                        ]}
                        activeOpacity={0.7}
                      >
                        <Ionicons
                          name="pie-chart"
                          size={15}
                          color={purchaseChartType === 'donut' ? '#2563EB' : subtitleColor}
                        />
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      onPress={() => router.push('/purchasereports')}
                      style={[styles.fullReportPill, { borderColor: '#E5E7EB' }]}
                    >
                      <ThemedText style={[styles.fullReportPillText, { color: subtitleColor }]}>Report</ThemedText>
                      <Ionicons name="chevron-forward" size={13} color={subtitleColor} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Metrics Summary Strip */}
                <View style={[styles.metricsStrip, { backgroundColor, borderColor: '#E5E7EB' }]}>
                  <View style={styles.stripMetric}>
                    <ThemedText style={[styles.stripLabel, { color: subtitleColor }]}>TOTAL PURCHASE</ThemedText>
                    <ThemedText style={[styles.stripValue, { color: '#2563EB' }]}>
                      {formatCurrency(purchaseSummary.totalAmount)}
                    </ThemedText>
                  </View>
                  <View style={styles.stripDivider} />
                  <View style={styles.stripMetric}>
                    <ThemedText style={[styles.stripLabel, { color: subtitleColor }]}>TOTAL WEIGHT</ThemedText>
                    <ThemedText style={[styles.stripValue, { color: textColor }]}>
                      {formatWeight(purchaseSummary.totalWeight)}
                    </ThemedText>
                  </View>
                  <View style={styles.stripDivider} />
                  <View style={styles.stripMetric}>
                    <ThemedText style={[styles.stripLabel, { color: subtitleColor }]}>BILLS</ThemedText>
                    <ThemedText style={[styles.stripValue, { color: textColor }]}>
                      {purchaseSummary.totalCount}
                    </ThemedText>
                  </View>
                </View>

                {/* Chart Visualization */}
                {loadingCharts ? (
                  <View style={styles.chartLoadingBox}>
                    <ActivityIndicator size="small" color="#2563EB" />
                    <ThemedText style={{ color: subtitleColor, marginTop: 8, fontSize: 12 }}>
                      Loading purchase data...
                    </ThemedText>
                  </View>
                ) : (
                  <CleanInteractiveChart
                    points={purchaseDataPoints}
                    primaryColor="#2563EB"
                    secondaryColor="#93C5FD"
                    textColor={textColor}
                    subtitleColor={subtitleColor}
                    borderColor={borderColor}
                    chartType="purchase"
                    viewMode={purchaseChartType}
                  />
                )}
              </View>

              {/* --- SALES CHART --- */}
              <View style={[styles.chartContainer, { backgroundColor: cardColor, borderColor: '#E5E7EB' }]}>
                {/* Header */}
                <View style={[styles.chartHeader, { borderBottomColor: '#F3F4F6' }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={[styles.chartIconBadge, { backgroundColor: '#ECFDF5' }]}>
                      <Ionicons name="trending-up-outline" size={20} color="#059669" />
                    </View>
                    <View>
                      <ThemedText style={[styles.chartTitle, { color: textColor }]}>Sales Chart</ThemedText>
                      <ThemedText style={[styles.chartSubtitle, { color: subtitleColor }]}>
                        Daily sales revenue & retail gold turnover
                      </ThemedText>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {/* Compact View Type Toggle (Bar / Donut) */}
                    <View style={styles.chartToggleContainer}>
                      <TouchableOpacity
                        onPress={() => setSalesChartType('bar')}
                        style={[
                          styles.chartToggleItem,
                          salesChartType === 'bar' && [styles.chartToggleItemActive, { backgroundColor: '#ECFDF5', borderColor: '#059669' }],
                        ]}
                        activeOpacity={0.7}
                      >
                        <Ionicons
                          name="bar-chart"
                          size={15}
                          color={salesChartType === 'bar' ? '#059669' : subtitleColor}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setSalesChartType('donut')}
                        style={[
                          styles.chartToggleItem,
                          salesChartType === 'donut' && [styles.chartToggleItemActive, { backgroundColor: '#ECFDF5', borderColor: '#059669' }],
                        ]}
                        activeOpacity={0.7}
                      >
                        <Ionicons
                          name="pie-chart"
                          size={15}
                          color={salesChartType === 'donut' ? '#059669' : subtitleColor}
                        />
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      onPress={() => router.push('/salesreports')}
                      style={[styles.fullReportPill, { borderColor: '#E5E7EB' }]}
                    >
                      <ThemedText style={[styles.fullReportPillText, { color: subtitleColor }]}>Report</ThemedText>
                      <Ionicons name="chevron-forward" size={13} color={subtitleColor} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Metrics Summary Strip */}
                <View style={[styles.metricsStrip, { backgroundColor, borderColor: '#E5E7EB' }]}>
                  <View style={styles.stripMetric}>
                    <ThemedText style={[styles.stripLabel, { color: subtitleColor }]}>TOTAL REVENUE</ThemedText>
                    <ThemedText style={[styles.stripValue, { color: '#059669' }]}>
                      {formatCurrency(salesSummary.totalAmount)}
                    </ThemedText>
                  </View>
                  <View style={styles.stripDivider} />
                  <View style={styles.stripMetric}>
                    <ThemedText style={[styles.stripLabel, { color: subtitleColor }]}>DISPATCHED WT</ThemedText>
                    <ThemedText style={[styles.stripValue, { color: textColor }]}>
                      {formatWeight(salesSummary.totalWeight)}
                    </ThemedText>
                  </View>
                  <View style={styles.stripDivider} />
                  <View style={styles.stripMetric}>
                    <ThemedText style={[styles.stripLabel, { color: subtitleColor }]}>TREND</ThemedText>
                    <ThemedText
                      style={[
                        styles.stripValue,
                        { color: salesSummary.growthRate >= 0 ? '#059669' : '#EF4444' },
                      ]}
                    >
                      {salesSummary.growthRate >= 0 ? `+${salesSummary.growthRate}%` : `${salesSummary.growthRate}%`}
                    </ThemedText>
                  </View>
                </View>

                {/* Chart Visualization */}
                {loadingCharts ? (
                  <View style={styles.chartLoadingBox}>
                    <ActivityIndicator size="small" color="#059669" />
                    <ThemedText style={{ color: subtitleColor, marginTop: 8, fontSize: 12 }}>
                      Loading sales data...
                    </ThemedText>
                  </View>
                ) : (
                  <CleanInteractiveChart
                    points={salesDataPoints}
                    primaryColor="#059669"
                    secondaryColor="#A7F3D0"
                    textColor={textColor}
                    subtitleColor={subtitleColor}
                    borderColor={borderColor}
                    chartType="sales"
                    viewMode={salesChartType}
                  />
                )}
              </View>
            </View>
          </ScrollView>
        </View>
      </View>

      {/* Logout Modal */}
      <Modal
        visible={isLogoutModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsLogoutModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: cardColor, borderColor }]}>
            <View style={styles.modalHeader}>
              <Ionicons name="warning" size={24} color={accentColor} style={{ marginRight: 12 }} />
              <ThemedText style={[styles.modalTitle, { color: textColor }]}>Confirm Logout</ThemedText>
            </View>
            <ThemedText style={[styles.modalMessage, { color: subtitleColor }]}>
              Are you sure you want to sign out?
            </ThemedText>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel, { borderColor }]}
                onPress={() => setIsLogoutModalVisible(false)}
              >
                <ThemedText style={[styles.modalBtnText, { color: textColor }]}>Cancel</ThemedText>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnConfirm]}
                onPress={async () => {
                  setIsLogoutModalVisible(false);
                  if (Platform.OS === 'web' && typeof window !== 'undefined') {
                    try {
                      window.localStorage.clear();
                      window.sessionStorage.clear();
                    } catch (_) {}
                  }
                  try {
                    await AsyncStorage.clear();
                  } catch (_) {}
                  await clearPermissions();
                  router.replace('/login');
                }}
              >
                <ThemedText style={styles.modalBtnTextConfirm}>Sign Out</ThemedText>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// =========================================================================
// LIVE GOLD RATES MARQUEE COMPONENT (MATCHING HOME SCREEN)
// =========================================================================
const GoldRateMarquee = ({
  accentColor,
  card: cardColor,
  border: borderColor,
  text: textColor,
  backgroundColor,
  windowWidth,
}: any) => {
  const [rates, setRates] = React.useState<any[]>([]);
  const marqueeAnim = React.useRef(new Animated.Value(0)).current;
  const [singleWidth, setSingleWidth] = React.useState(0);
  const [containerWidth, setContainerWidth] = React.useState(0);

  React.useEffect(() => {
    const fetchRates = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/dailyclassrate/today?t=${Date.now()}`);
        const json = await res.json();
        if (json.success && json.data && json.data.length > 0) {
          setRates(json.data);
        } else {
          const fallbackRes = await fetch(`${API_BASE_URL}/dailyclassrate?t=${Date.now()}`);
          const fallbackJson = await fallbackRes.json();
          if (fallbackJson.success && fallbackJson.data) {
            setRates(fallbackJson.data.slice(0, 15));
          }
        }
      } catch (err) {
        console.error('Failed to fetch gold rates:', err);
      }
    };
    fetchRates();
    const interval = setInterval(fetchRates, 60000);
    return () => clearInterval(interval);
  }, []);

  React.useEffect(() => {
    if (rates.length === 0 || singleWidth === 0 || containerWidth === 0) return;

    marqueeAnim.stopAnimation();
    marqueeAnim.setValue(0);

    const overflow = singleWidth - containerWidth;
    if (overflow <= 0) return;

    const duration = (overflow + 32) * 25;

    Animated.loop(
      Animated.sequence([
        Animated.delay(1500),
        Animated.timing(marqueeAnim, {
          toValue: -overflow - 32,
          duration: duration,
          useNativeDriver: true,
          easing: Easing.inOut(Easing.ease),
        }),
        Animated.delay(1500),
        Animated.timing(marqueeAnim, {
          toValue: 0,
          duration: duration,
          useNativeDriver: true,
          easing: Easing.inOut(Easing.ease),
        }),
      ])
    ).start();
  }, [rates, singleWidth, containerWidth]);

  if (rates.length === 0) return null;

  const renderItem = (rate: any, key: string, isLast: boolean) => (
    <View key={key} style={styles.marqueeItem}>
      <View style={styles.luxuryRateCard}>
        <View style={styles.luxuryRateLeft}>
          <Ionicons name="diamond" size={14} color="#D97706" style={{ marginRight: 6 }} />
          <ThemedText style={styles.marqueeText}>
            {rate.ClassName ? rate.ClassName.trim() : rate.ClassCode ? rate.ClassCode.trim() : ''}
          </ThemedText>
        </View>
        <View style={styles.pricePill}>
          <ThemedText style={styles.marqueeValue}>
            ${Number(rate.Rate || 0).toFixed(2)}
          </ThemedText>
        </View>
      </View>
      {!isLast && <View style={styles.marqueeSeparator} />}
    </View>
  );

  return (
    <View
      style={[
        styles.tickerWrapper,
        Platform.OS === 'web'
          ? ({ backgroundImage: 'linear-gradient(90deg, #FFFBEB 0%, #FEF3C7 50%, #FFFBEB 100%)' } as any)
          : { backgroundColor: '#FFFBEB' },
      ]}
    >
      {/* Fixed LIVE Badge */}
      <View style={styles.tickerBadge}>
        <Ionicons name="sparkles" size={20} color="#D97706" style={{ marginRight: 10 }} />
        <View style={styles.tickerDivider} />
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={[styles.pulsingDot, { backgroundColor: '#10B981' }]} />
            <ThemedText style={styles.tickerBadgeText}>Live Rates</ThemedText>
          </View>
          <ThemedText style={styles.tickerBadgeSubtext}>Real-time gold prices</ThemedText>
        </View>
      </View>

      {/* Scrolling Area */}
      <View
        style={styles.marqueeContainer}
        onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
      >
        <Animated.View
          style={[
            styles.marqueeContent,
            singleWidth > 0 && singleWidth <= containerWidth ? { width: '100%', justifyContent: 'space-around' } : {},
            { transform: [{ translateX: marqueeAnim }] },
          ]}
          onLayout={(e) => {
            if (singleWidth === 0) setSingleWidth(e.nativeEvent.layout.width);
          }}
        >
          {rates.map((rate, index) => renderItem(rate, `visible-${index}`, index === rates.length - 1))}
        </Animated.View>
      </View>
    </View>
  );
};

// =========================================================================
// COLORFUL INTERACTIVE BAR CHART COMPONENT
// =========================================================================
function CleanInteractiveChart({
  points,
  primaryColor,
  secondaryColor,
  textColor,
  subtitleColor,
  borderColor,
  chartType = 'purchase',
  viewMode = 'bar',
}: {
  points: AnalyticsPoint[];
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  subtitleColor: string;
  borderColor: string;
  chartType?: 'purchase' | 'sales';
  viewMode?: 'bar' | 'donut';
}) {
  const [hovered, setHovered] = useState<AnalyticsPoint | null>(null);

  if (!points || points.length === 0) {
    return (
      <View style={styles.chartEmptyBox}>
        <Ionicons name="stats-chart-outline" size={32} color={subtitleColor} />
        <ThemedText style={[styles.chartEmptyText, { color: subtitleColor }]}>
          No transaction entries recorded for this range.
        </ThemedText>
      </View>
    );
  }

  const maxAmt = Math.max(...points.map((p) => p.amount), 0);
  const maxWeight = Math.max(...points.map((p) => p.weight), 0);
  const totalAmountSum = points.reduce((acc, p) => acc + (p.amount || 0), 0);
  const totalWeightSum = points.reduce((acc, p) => acc + (p.weight || 0), 0);
  const CHART_HEIGHT = 220;

  // Vibrant palette for columns & segments
  const purchasePalette = [
    { solid: '#2563EB', light: '#60A5FA', glow: 'rgba(37, 99, 235, 0.45)' }, // Royal Blue
    { solid: '#7C3AED', light: '#A78BFA', glow: 'rgba(124, 58, 237, 0.45)' }, // Vivid Purple
    { solid: '#0284C7', light: '#38BDF8', glow: 'rgba(2, 132, 199, 0.45)' }, // Sky Cyan
    { solid: '#D97706', light: '#FBBF24', glow: 'rgba(217, 119, 6, 0.45)' }, // Warm Amber
    { solid: '#EC4899', light: '#F472B6', glow: 'rgba(236, 72, 153, 0.45)' }, // Pink/Magenta
    { solid: '#4F46E5', light: '#818CF8', glow: 'rgba(79, 70, 229, 0.45)' }, // Indigo
  ];

  const salesPalette = [
    { solid: '#059669', light: '#34D399', glow: 'rgba(5, 150, 105, 0.45)' }, // Emerald
    { solid: '#D97706', light: '#FBBF24', glow: 'rgba(217, 119, 6, 0.45)' }, // Gold/Amber
    { solid: '#0284C7', light: '#38BDF8', glow: 'rgba(2, 132, 199, 0.45)' }, // Cyan
    { solid: '#8B5CF6', light: '#C4B5FD', glow: 'rgba(139, 92, 246, 0.45)' }, // Violet
    { solid: '#10B981', light: '#6EE7B7', glow: 'rgba(16, 185, 129, 0.45)' }, // Mint Green
    { solid: '#F97316', light: '#FB923C', glow: 'rgba(249, 115, 22, 0.45)' }, // Sunset Orange
  ];

  const palette = chartType === 'sales' ? salesPalette : purchasePalette;

  // Donut slices calculation (cumulative angles for conical gradient / visual layout)
  const donutBasis = totalAmountSum > 0 ? 'amount' : 'weight';
  const totalBasisSum = donutBasis === 'amount' ? totalAmountSum : totalWeightSum;

  // Build top segments (up to 6 top points + other)
  const sortedPoints = [...points].sort((a, b) => (b[donutBasis] || 0) - (a[donutBasis] || 0));
  const topPoints = sortedPoints.slice(0, 6);
  const conicStops: string[] = [];
  let currentPct = 0;

  topPoints.forEach((pt, idx) => {
    const val = pt[donutBasis] || 0;
    const pct = totalBasisSum > 0 ? (val / totalBasisSum) * 100 : 0;
    const color = palette[idx % palette.length].solid;
    const startPct = currentPct;
    const endPct = Math.min(100, currentPct + pct);
    conicStops.push(`${color} ${startPct.toFixed(1)}% ${endPct.toFixed(1)}%`);
    currentPct = endPct;
  });

  if (currentPct < 100) {
    conicStops.push(`#E5E7EB ${currentPct.toFixed(1)}% 100%`);
  }

  const conicStyle = Platform.OS === 'web'
    ? {
        backgroundImage: `conic-gradient(${conicStops.join(', ')})`,
      }
    : {
        backgroundColor: palette[0].solid,
      };

  // Helper to detect which segment is hovered based on pointer angle on the donut
  const handleDonutMouseMove = (e: any) => {
    if (Platform.OS !== 'web' || !e || !e.nativeEvent) return;
    try {
      const rect = e.currentTarget.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const x = (e.clientX || e.nativeEvent.clientX) - cx;
      const y = (e.clientY || e.nativeEvent.clientY) - cy;
      const dist = Math.sqrt(x * x + y * y);
      
      // Radius of outer ring is 95, inner hole is 58
      if (dist < 50 || dist > 105) {
        // Outside or in the center hole
        return;
      }
      // Angle in degrees clockwise starting from 12 o'clock (0deg)
      let deg = Math.atan2(x, -y) * (180 / Math.PI);
      if (deg < 0) deg += 360;
      const anglePct = (deg / 360) * 100;

      let accumulated = 0;
      for (let i = 0; i < topPoints.length; i++) {
        const pt = topPoints[i];
        const val = pt[donutBasis] || 0;
        const pct = totalBasisSum > 0 ? (val / totalBasisSum) * 100 : 0;
        if (anglePct >= accumulated && anglePct <= accumulated + pct) {
          setHovered(pt);
          return;
        }
        accumulated += pct;
      }
    } catch (_) {}
  };

  return (
    <View style={styles.chartBodyWrapper}>
      {/* Tooltip Hover Banner */}
      <View
        style={[
          styles.chartTooltipPill,
          {
            backgroundColor: `${primaryColor}12`,
            borderColor: `${primaryColor}35`,
          },
        ]}
      >
        {hovered ? (
          <View style={styles.tooltipInner}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={[styles.tooltipDot, { backgroundColor: primaryColor }]} />
              <ThemedText style={[styles.tooltipDateText, { color: textColor }]}>{hovered.date}</ThemedText>
            </View>
            <ThemedText style={[styles.tooltipAmountText, { color: primaryColor }]}>
              {hovered.amount > 0 ? formatCurrency(hovered.amount) : formatWeight(hovered.weight)}
            </ThemedText>
            <ThemedText style={[styles.tooltipWeightText, { color: subtitleColor }]}>
              {formatWeight(hovered.weight)} ({hovered.count} txns)
            </ThemedText>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Ionicons name="sparkles" size={13} color={primaryColor} />
            <ThemedText style={[styles.tooltipHintText, { color: subtitleColor }]}>
              {viewMode === 'donut'
                ? 'Tap or hover over segments & legend items'
                : 'Tap or hover over any bar to inspect daily metrics'}
            </ThemedText>
          </View>
        )}
      </View>

      {/* VIEW MODE: DONUT CHART */}
      {viewMode === 'donut' ? (
        <View style={[styles.donutArea, { height: CHART_HEIGHT + 35 }]}>
          {/* Donut Ring Visual */}
          <View style={styles.donutCenterWrapper}>
            <View
              style={[styles.donutOuterRing, conicStyle as any, { cursor: 'pointer' } as any]}
              {...({
                onMouseMove: handleDonutMouseMove,
                onMouseLeave: () => setHovered(null),
              } as any)}
            >
              <View style={[styles.donutHole, { backgroundColor: '#FFFFFF' }]}>
                {hovered ? (
                  <>
                    <ThemedText style={[styles.donutTotalLabel, { color: primaryColor, fontWeight: '800' }]} numberOfLines={1}>
                      {hovered.label || hovered.date}
                    </ThemedText>
                    <ThemedText style={[styles.donutTotalValue, { color: textColor }]}>
                      {hovered.amount > 0 ? formatCurrency(hovered.amount) : formatWeight(hovered.weight)}
                    </ThemedText>
                    <ThemedText style={[styles.donutTotalCount, { color: subtitleColor }]}>
                      {formatWeight(hovered.weight)}
                    </ThemedText>
                  </>
                ) : (
                  <>
                    <ThemedText style={[styles.donutTotalLabel, { color: subtitleColor }]}>
                      {donutBasis === 'amount' ? 'TOTAL VALUE' : 'TOTAL WEIGHT'}
                    </ThemedText>
                    <ThemedText style={[styles.donutTotalValue, { color: primaryColor }]}>
                      {donutBasis === 'amount'
                        ? formatCurrency(totalAmountSum)
                        : formatWeight(totalWeightSum)}
                    </ThemedText>
                    <ThemedText style={[styles.donutTotalCount, { color: subtitleColor }]}>
                      {points.length} periods
                    </ThemedText>
                  </>
                )}
              </View>
            </View>
          </View>

          {/* Donut Legend */}
          <ScrollView
            style={styles.donutLegendScroll}
            contentContainerStyle={styles.donutLegendContainer}
            showsVerticalScrollIndicator={false}
          >
            {topPoints.map((pt, idx) => {
              const val = pt[donutBasis] || 0;
              const pct = totalBasisSum > 0 ? ((val / totalBasisSum) * 100).toFixed(1) : '0';
              const colorPair = palette[idx % palette.length];
              const isHovered = hovered?.date === pt.date;

              return (
                <Pressable
                  key={pt.date || idx}
                  onPress={() => setHovered(pt)}
                  onHoverIn={() => setHovered(pt)}
                  onHoverOut={() => setHovered(null)}
                  style={[
                    styles.donutLegendItem,
                    isHovered && { backgroundColor: `${colorPair.solid}15` },
                  ]}
                >
                  <View style={[styles.donutLegendBadge, { backgroundColor: colorPair.solid }]} />
                  <ThemedText style={[styles.donutLegendLabel, { color: textColor }]} numberOfLines={1}>
                    {pt.label}
                  </ThemedText>
                  <ThemedText style={[styles.donutLegendPct, { color: colorPair.solid }]}>
                    {pct}%
                  </ThemedText>
                  <ThemedText style={[styles.donutLegendValue, { color: subtitleColor }]}>
                    {donutBasis === 'amount'
                      ? pt.amount > 0 ? '$' + Math.round(pt.amount).toLocaleString() : '-'
                      : formatWeight(pt.weight)}
                  </ThemedText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : (
        /* VIEW MODE: BAR CHART */
        <View style={[styles.plotArea, { height: CHART_HEIGHT + 35 }]}>
          {/* Subtle Horizontal Grid lines with value tags */}
          <View style={[styles.chartGridLine, { bottom: CHART_HEIGHT, borderColor: '#E5E7EB' }]} />
          <View style={[styles.chartGridLine, { bottom: CHART_HEIGHT * 0.66, borderColor: '#F3F4F6' }]} />
          <View style={[styles.chartGridLine, { bottom: CHART_HEIGHT * 0.33, borderColor: '#F3F4F6' }]} />
          <View style={[styles.chartGridLine, { bottom: 0, borderColor: '#D1D5DB' }]} />

          {/* Scrollable Columns */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.columnsList}>
            {points.map((pt, idx) => {
              const valueRatio = maxAmt > 0 ? pt.amount / maxAmt : maxWeight > 0 ? pt.weight / maxWeight : 0.5;
              const barH = Math.max(Math.round(valueRatio * CHART_HEIGHT), 16);
              const isHovered = hovered?.date === pt.date;
              const colorPair = palette[idx % palette.length];

              return (
                <Pressable
                  key={pt.date || idx}
                  onPress={() => setHovered(pt)}
                  onHoverIn={() => setHovered(pt)}
                  onHoverOut={() => setHovered(null)}
                  style={styles.colContainer}
                >
                  {/* Optional mini badge when value is significant */}
                  {isHovered && (
                    <View style={[styles.barHoverPill, { backgroundColor: colorPair.solid }]}>
                      <ThemedText style={styles.barHoverPillText}>
                        {pt.amount > 0 ? '$' + Math.round(pt.amount / 1000) + 'k' : Math.round(pt.weight) + 'g'}
                      </ThemedText>
                    </View>
                  )}

                  <View style={[styles.colTrack, { height: CHART_HEIGHT }]}>
                    {/* Decorative multi-tone bar */}
                    <View
                      style={[
                        styles.colBar,
                        {
                          height: barH,
                          backgroundColor: colorPair.solid,
                          borderTopLeftRadius: 6,
                          borderTopRightRadius: 6,
                          opacity: isHovered ? 1 : 0.88,
                          shadowColor: colorPair.solid,
                          shadowOpacity: isHovered ? 0.6 : 0.25,
                          shadowRadius: isHovered ? 8 : 3,
                          elevation: isHovered ? 4 : 1,
                        },
                      ]}
                    >
                      {/* Top Gloss Cap */}
                      <View
                        style={[
                          styles.colBarCap,
                          {
                            backgroundColor: colorPair.light,
                            height: 5,
                          },
                        ]}
                      />
                    </View>
                  </View>
                  <ThemedText
                    style={[
                      styles.colLabel,
                      {
                        color: isHovered ? colorPair.solid : subtitleColor,
                        fontWeight: isHovered ? '800' : '600',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {pt.label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

// =========================================================================
// STYLES
// =========================================================================
const styles: any = StyleSheet.create({
  safeArea: {
    flex: 1,
    ...(Platform.OS === 'web' ? ({ zoom: '0.80' } as any) : {}),
  },
  container: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    width: 250,
    borderRightWidth: 1,
    display: 'flex',
    flexDirection: 'column',
  },
  logoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    gap: 12,
  },
  logoIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoText: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 2.5,
    fontFamily: Platform.select({
      web: "'Cinzel', 'Playfair Display', Georgia, 'Times New Roman', serif",
      ios: 'Georgia',
      default: 'serif',
    }),
  },
  sidebarMenu: {
    flex: 1,
    paddingRight: 16,
    marginTop: 16,
  },
  sidebarMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingLeft: 24,
    paddingRight: 12,
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
    marginBottom: 2,
  },
  sidebarMenuIcon: {
    marginRight: 12,
  },
  sidebarMenuText: {
    flex: 1,
    fontSize: 13,
  },
  sidebarThemeSelector: {
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  sidebarSectionTitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 8,
  },
  themeOptionsGroup: {
    flexDirection: 'row',
    borderRadius: 6,
    borderWidth: 1,
    padding: 2,
    justifyContent: 'space-between',
  },
  themeOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderRadius: 6,
    flex: 1,
    justifyContent: 'center',
  },
  themeColorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 4,
  },
  themeOptionText: {
    fontSize: 11,
  },
  sidebarFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderTopWidth: 1,
  },
  versionTextContainer: {
    flex: 1,
  },
  versionLabel: {
    fontSize: 10,
    fontWeight: '500',
  },
  versionValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  mainContent: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  accentLine: {
    width: 4,
    height: 18,
    borderRadius: 2,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  iconButton: {
    padding: 6,
    borderRadius: 8,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dateFilterGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    padding: 3,
  },
  dateFilterBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  dateFilterBtnText: {
    fontSize: 13,
  },
  refreshButton: {
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  userProfile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginLeft: 8,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 15,
  },
  userInfo: {
    justifyContent: 'center',
  },
  userName: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  userRole: {
    fontSize: 12,
    fontWeight: '600',
  },
  dashboardBody: {
    flex: 1,
  },
  dashboardBodyContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
    gap: 14,
  },
  rowSection: {
    width: '100%',
  },
  rateCardContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
  },

  /* ===================== EXACT MATCH CLASS RATE CARDS ===================== */
  classRatesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    width: '100%',
    flexWrap: 'wrap',
  },
  // Detailed Left Card in image
  detailedRateCard: {
    width: 270,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  detailedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  goldPillBadge: {
    paddingHorizontal: 16,
    paddingVertical: 5,
    borderRadius: 6,
  },
  goldPillText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
  },
  detailedClassName: {
    fontSize: 15,
    fontWeight: '700',
  },
  detailedPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
    marginBottom: 12,
  },
  detailedDollar: {
    fontSize: 20,
    fontWeight: '800',
  },
  detailedAmount: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  detailedUnit: {
    fontSize: 13,
    fontWeight: '500',
  },
  detailedDivider: {
    height: 1,
    width: '100%',
    marginBottom: 10,
  },
  detailedMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailedMetaCol: {
    flex: 1,
  },
  detailedMetaLabel: {
    fontSize: 11,
    marginBottom: 2,
  },
  detailedMetaVal: {
    fontSize: 12,
    fontWeight: '600',
  },

  // Compact Right Cards in image
  compactCardsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 4,
  },
  compactRateCard: {
    minWidth: 155,
    height: 120,
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 16,
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
  },
  compactHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  compactClassCode: {
    fontSize: 12,
    fontWeight: '800',
  },
  compactDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  compactClassName: {
    fontSize: 13,
    fontWeight: '600',
  },
  compactPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  compactDollar: {
    fontSize: 15,
    fontWeight: '800',
  },
  compactAmount: {
    fontSize: 18,
    fontWeight: '900',
  },
  compactUnit: {
    fontSize: 12,
    fontWeight: '500',
  },

  /* ===================== TICKER MARQUEE ===================== */
  tickerWrapper: {
    position: 'relative',
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: '#FBBF24',
    marginBottom: 10,
    overflow: 'hidden',
    backgroundColor: '#FFFBEB',
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  tickerBadge: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 195,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 10,
    zIndex: 10,
    backgroundColor: 'rgba(255, 251, 235, 0.96)',
  },
  tickerDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(217, 119, 6, 0.25)',
    marginRight: 10,
  },
  pulsingDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    marginRight: 6,
  },
  tickerBadgeText: {
    fontWeight: '800',
    fontSize: 15,
    color: '#78350F',
    letterSpacing: 0.4,
  },
  tickerBadgeSubtext: {
    fontSize: 10,
    fontWeight: '600',
    color: '#92400E',
    marginTop: 1,
  },
  marqueeContainer: {
    flex: 1,
    marginLeft: 195,
    overflow: 'hidden',
    height: '100%',
    justifyContent: 'center',
  },
  marqueeContent: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'absolute',
    height: '100%',
  },
  marqueeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  luxuryRateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    height: 36,
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  luxuryRateLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
  },
  marqueeText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#292524',
    letterSpacing: 0.3,
  },
  pricePill: {
    backgroundColor: '#FDE68A',
    paddingHorizontal: 12,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 16,
  },
  marqueeValue: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#1C1917',
  },
  marqueeSeparator: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#7F1D1D',
    marginLeft: 10,
  },

  /* ===================== ROW 2: CHARTS ===================== */
  chartsRow: {
    flexDirection: Platform.select({ web: 'row', default: 'column' }) as any,
    gap: 20,
    width: '100%',
  },
  chartContainer: {
    flex: 1,
    minHeight: 440,
    borderRadius: 14,
    borderWidth: 1,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    marginBottom: 12,
  },
  chartIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chartTitle: {
    fontSize: 16.5,
    fontWeight: '700',
  },
  chartSubtitle: {
    fontSize: 12.5,
    marginTop: 2,
  },
  fullReportPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  fullReportPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  metricsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 8,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  stripMetric: {
    flex: 1,
  },
  stripLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  stripValue: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  stripDivider: {
    width: 1,
    height: 22,
    backgroundColor: '#E5E7EB',
    marginHorizontal: 8,
  },
  chartLoadingBox: {
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chartEmptyBox: {
    height: 170,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chartEmptyText: {
    fontSize: 13,
    marginTop: 8,
  },
  chartBodyWrapper: {
    width: '100%',
  },
  chartTooltipPill: {
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginBottom: 10,
    minHeight: 36,
    justifyContent: 'center',
  },
  tooltipInner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tooltipDateText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  tooltipAmountText: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  tooltipWeightText: {
    fontSize: 12.5,
  },
  tooltipHintText: {
    fontSize: 12,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  plotArea: {
    position: 'relative',
    width: '100%',
    justifyContent: 'flex-end',
  },
  chartGridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderBottomWidth: 1,
  },
  columnsList: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 4,
  },
  colContainer: {
    alignItems: 'center',
    width: 40,
  },
  colTrack: {
    width: 24,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  colBar: {
    width: '100%',
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    overflow: 'hidden',
  },
  colBarCap: {
    width: '100%',
    height: 4,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  colLabel: {
    fontSize: 11.5,
    marginTop: 6,
    textAlign: 'center',
  },
  tooltipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  barHoverPill: {
    position: 'absolute',
    top: -24,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    zIndex: 10,
  },
  barHoverPillText: {
    color: '#FFF',
    fontSize: 10.5,
    fontWeight: '800',
  },
  /* ===================== VIEW TOGGLE (COMPACT MINIMAL ICON SEGMENTS) ===================== */
  chartToggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 7,
    padding: 2,
    gap: 2,
  },
  chartToggleItem: {
    width: 30,
    height: 28,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  chartToggleItemActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },

  /* ===================== DONUT VIEW STYLES ===================== */
  donutArea: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingVertical: 4,
    gap: 16,
  },
  donutCenterWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  donutOuterRing: {
    width: 190,
    height: 190,
    borderRadius: 95,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  donutHole: {
    width: 116,
    height: 116,
    borderRadius: 58,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  donutTotalLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  donutTotalValue: {
    fontSize: 14.5,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 2,
  },
  donutTotalCount: {
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 2,
  },
  donutLegendScroll: {
    flex: 1,
    maxHeight: 250,
  },
  donutLegendContainer: {
    paddingVertical: 4,
    gap: 6,
  },
  donutLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    gap: 8,
  },
  donutLegendBadge: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  donutLegendLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
  },
  donutLegendPct: {
    fontSize: 12.5,
    fontWeight: '800',
    minWidth: 42,
    textAlign: 'right',
  },
  donutLegendValue: {
    fontSize: 12.5,
    fontWeight: '600',
    minWidth: 56,
    textAlign: 'right',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContent: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 14,
    borderWidth: 1,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalMessage: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 18,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  modalBtn: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 6,
  },
  modalBtnCancel: {
    borderWidth: 1,
  },
  modalBtnConfirm: {
    backgroundColor: '#EF4444',
  },
  modalBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  modalBtnTextConfirm: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '600',
  },
});
