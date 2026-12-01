const express = require("express");
const router = express.Router();
const { sql } = require("../db");

// ============================================================================
// SQL QUERIES FOR DASHBOARD
// ============================================================================

/**
 * 1. Top Row: Class Rates Query
 * Fetches active rates from tblClassRate for today or the most recent rates
 */
const GET_CLASS_RATES_QUERY = `
  SELECT 
    RTRIM(cr.ClassCode) AS ClassCode,
    COALESCE(RTRIM(c.ClassName), RTRIM(cr.ClassName), RTRIM(cr.ClassCode)) AS ClassName,
    CAST(COALESCE(cr.Rate, 0) AS DECIMAL(18, 2)) AS Rate,
    CONVERT(VARCHAR(10), cr.FromDate, 120) AS FromDate,
    CONVERT(VARCHAR(10), cr.ToDate, 120) AS ToDate
  FROM tblClassRate AS cr WITH (NOLOCK)
  LEFT JOIN tblClass AS c WITH (NOLOCK)
    ON RTRIM(cr.ClassCode) = RTRIM(c.ClassCode)
  WHERE CAST(cr.FromDate AS DATE) <= CAST(GETDATE() AS DATE)
    AND CAST(cr.ToDate AS DATE) >= CAST(GETDATE() AS DATE)
  ORDER BY cr.Rate DESC;
`;

const GET_CLASS_RATES_FALLBACK_QUERY = `
  WITH RankedRates AS (
    SELECT 
      RTRIM(cr.ClassCode) AS ClassCode,
      COALESCE(RTRIM(c.ClassName), RTRIM(cr.ClassName), RTRIM(cr.ClassCode)) AS ClassName,
      CAST(COALESCE(cr.Rate, 0) AS DECIMAL(18, 2)) AS Rate,
      CONVERT(VARCHAR(10), cr.FromDate, 120) AS FromDate,
      CONVERT(VARCHAR(10), cr.ToDate, 120) AS ToDate,
      ROW_NUMBER() OVER (PARTITION BY RTRIM(cr.ClassCode) ORDER BY cr.FromDate DESC, cr.ModifyDate DESC) AS rn
    FROM tblClassRate AS cr WITH (NOLOCK)
    LEFT JOIN tblClass AS c WITH (NOLOCK)
      ON RTRIM(cr.ClassCode) = RTRIM(c.ClassCode)
  )
  SELECT ClassCode, ClassName, Rate, FromDate, ToDate
  FROM RankedRates
  WHERE rn = 1
  ORDER BY Rate DESC;
`;

/**
 * 2. Second Row: Sales Analytics Chart & Summary Query
 * Aggregates daily sales from tblSalesHeader
 */
const GET_SALES_CHART_QUERY = `
  SELECT 
    CONVERT(VARCHAR(10), sh.InvoiceDate, 120) AS [date],
    COUNT(DISTINCT sh.InvoiceNo) AS [count],
    ROUND(SUM(ISNULL(sh.NetTotal, ISNULL(sh.TotalValue, 0))), 2) AS [amount],
    ROUND(SUM(ISNULL(sh.TotalWeight, 0)), 4) AS [weight]
  FROM tblSalesHeader AS sh WITH (NOLOCK)
  WHERE sh.InvoiceDate >= @FromDate 
    AND sh.InvoiceDate < @ToDateExclusive
  GROUP BY CONVERT(VARCHAR(10), sh.InvoiceDate, 120)
  ORDER BY [date] ASC;
`;

const GET_SALES_SUMMARY_QUERY = `
  SELECT 
    COUNT(DISTINCT sh.InvoiceNo) AS totalCount,
    ROUND(ISNULL(SUM(ISNULL(sh.NetTotal, ISNULL(sh.TotalValue, 0))), 0), 2) AS totalAmount,
    ROUND(ISNULL(SUM(ISNULL(sh.TotalWeight, 0)), 0), 4) AS totalWeight,
    ROUND(ISNULL(AVG(ISNULL(sh.NetTotal, ISNULL(sh.TotalValue, 0))), 0), 2) AS averageOrderValue
  FROM tblSalesHeader AS sh WITH (NOLOCK)
  WHERE sh.InvoiceDate >= @FromDate 
    AND sh.InvoiceDate < @ToDateExclusive;
`;

/**
 * 3. Second Row: Purchase Analytics Chart & Summary Query
 * Reads from tblPurchase (actual purchase inventory records in ERP)
 * TotalCost = TotalCost or (Weight * CostPerGram) or MC
 */
const GET_PURCHASE_CHART_QUERY = `
  SELECT 
    CONVERT(VARCHAR(10), p.CreateDate, 120) AS [date],
    COUNT(DISTINCT p.PurchaseBillNo) AS [count],
    ROUND(SUM(
      CASE 
        WHEN ISNULL(p.TotalCost, 0) > 0 THEN p.TotalCost
        WHEN ISNULL(p.CostPerGram, 0) > 0 AND ISNULL(p.Weight, 0) > 0 THEN (p.Weight * p.CostPerGram) + ISNULL(p.MC, 0)
        WHEN ISNULL(p.MC, 0) > 0 THEN p.MC
        ELSE 0 
      END
    ), 2) AS [amount],
    ROUND(SUM(ISNULL(p.Weight, 0)), 4) AS [weight]
  FROM tblPurchase AS p WITH (NOLOCK)
  WHERE p.CreateDate >= @FromDate 
    AND p.CreateDate < @ToDateExclusive
  GROUP BY CONVERT(VARCHAR(10), p.CreateDate, 120)
  ORDER BY [date] ASC;
`;

const GET_PURCHASE_SUMMARY_QUERY = `
  SELECT 
    COUNT(DISTINCT p.PurchaseBillNo) AS totalCount,
    ROUND(ISNULL(SUM(
      CASE 
        WHEN ISNULL(p.TotalCost, 0) > 0 THEN p.TotalCost
        WHEN ISNULL(p.CostPerGram, 0) > 0 AND ISNULL(p.Weight, 0) > 0 THEN (p.Weight * p.CostPerGram) + ISNULL(p.MC, 0)
        WHEN ISNULL(p.MC, 0) > 0 THEN p.MC
        ELSE 0 
      END
    ), 0), 2) AS totalAmount,
    ROUND(ISNULL(SUM(ISNULL(p.Weight, 0)), 0), 4) AS totalWeight,
    ROUND(ISNULL(AVG(
      CASE 
        WHEN ISNULL(p.TotalCost, 0) > 0 THEN p.TotalCost
        WHEN ISNULL(p.CostPerGram, 0) > 0 AND ISNULL(p.Weight, 0) > 0 THEN (p.Weight * p.CostPerGram) + ISNULL(p.MC, 0)
        WHEN ISNULL(p.MC, 0) > 0 THEN p.MC
        ELSE 0 
      END
    ), 0), 2) AS averageOrderValue
  FROM tblPurchase AS p WITH (NOLOCK)
  WHERE p.CreateDate >= @FromDate 
    AND p.CreateDate < @ToDateExclusive;
`;

// Helper for date bounds
function getDates(req) {
  const today = new Date();
  const defaultFrom = new Date();
  defaultFrom.setDate(today.getDate() - 30);

  const fromStr = req.query.fromDate || defaultFrom.toISOString().slice(0, 10);
  const toStr = req.query.toDate || today.toISOString().slice(0, 10);

  const from = new Date(fromStr);
  from.setHours(0, 0, 0, 0);

  const toExclusive = new Date(toStr);
  toExclusive.setHours(0, 0, 0, 0);
  toExclusive.setDate(toExclusive.getDate() + 1);

  return { fromDate: from, toDateExclusive: toExclusive, fromStr, toStr };
}

// ============================================================================
// ROUTES
// ============================================================================

/**
 * GET /api/dashboard/class-rates
 */
router.get("/class-rates", async (req, res) => {
  try {
    const pool = req.pool;
    let result = await pool.request().query(GET_CLASS_RATES_QUERY);

    if (!result.recordset || result.recordset.length === 0) {
      result = await pool.request().query(GET_CLASS_RATES_FALLBACK_QUERY);
    }

    res.json({
      success: true,
      data: result.recordset || [],
    });
  } catch (err) {
    console.error("Dashboard Class Rates Error:", err);
    res.status(500).json({ success: false, message: err.message, data: [] });
  }
});

/**
 * GET /api/dashboard/sales-analytics
 */
router.get("/sales-analytics", async (req, res) => {
  try {
    const pool = req.pool;
    const { fromDate, toDateExclusive, fromStr, toStr } = getDates(req);

    const chartReq = pool.request();
    chartReq.input("FromDate", sql.DateTime, fromDate);
    chartReq.input("ToDateExclusive", sql.DateTime, toDateExclusive);

    const summaryReq = pool.request();
    summaryReq.input("FromDate", sql.DateTime, fromDate);
    summaryReq.input("ToDateExclusive", sql.DateTime, toDateExclusive);

    const [chartRes, summaryRes] = await Promise.all([
      chartReq.query(GET_SALES_CHART_QUERY),
      summaryReq.query(GET_SALES_SUMMARY_QUERY),
    ]);

    const chartData = (chartRes.recordset || []).map((row) => ({
      date: row.date,
      label: row.date.slice(5).replace("-", "/"),
      amount: Number(row.amount || 0),
      weight: Number(row.weight || 0),
      count: Number(row.count || 0),
    }));

    const summary = summaryRes.recordset?.[0] || {
      totalCount: 0,
      totalAmount: 0,
      totalWeight: 0,
      averageOrderValue: 0,
    };

    let growthRate = 0;
    if (chartData.length >= 2) {
      const mid = Math.floor(chartData.length / 2);
      const firstHalf = chartData.slice(0, mid).reduce((sum, p) => sum + p.amount, 0);
      const secondHalf = chartData.slice(mid).reduce((sum, p) => sum + p.amount, 0);
      if (firstHalf > 0) {
        growthRate = parseFloat((((secondHalf - firstHalf) / firstHalf) * 100).toFixed(1));
      } else if (secondHalf > 0) {
        growthRate = 100;
      }
    }

    res.json({
      success: true,
      fromDate: fromStr,
      toDate: toStr,
      summary: {
        totalCount: Number(summary.totalCount || 0),
        totalAmount: Number(summary.totalAmount || 0),
        totalWeight: Number(summary.totalWeight || 0),
        averageOrderValue: Number(summary.averageOrderValue || 0),
        growthRate,
      },
      chart: chartData,
    });
  } catch (err) {
    console.error("Dashboard Sales Analytics Error:", err);
    res.status(500).json({ success: false, message: err.message, chart: [], summary: {} });
  }
});

/**
 * GET /api/dashboard/purchase-analytics
 */
router.get("/purchase-analytics", async (req, res) => {
  try {
    const pool = req.pool;
    const { fromDate, toDateExclusive, fromStr, toStr } = getDates(req);

    const chartReq = pool.request();
    chartReq.input("FromDate", sql.DateTime, fromDate);
    chartReq.input("ToDateExclusive", sql.DateTime, toDateExclusive);

    const summaryReq = pool.request();
    summaryReq.input("FromDate", sql.DateTime, fromDate);
    summaryReq.input("ToDateExclusive", sql.DateTime, toDateExclusive);

    const [chartRes, summaryRes] = await Promise.all([
      chartReq.query(GET_PURCHASE_CHART_QUERY),
      summaryReq.query(GET_PURCHASE_SUMMARY_QUERY),
    ]);

    const chartData = (chartRes.recordset || []).map((row) => ({
      date: row.date,
      label: row.date.slice(5).replace("-", "/"),
      amount: Number(row.amount || 0),
      weight: Number(row.weight || 0),
      count: Number(row.count || 0),
    }));

    const summary = summaryRes.recordset?.[0] || {
      totalCount: 0,
      totalAmount: 0,
      totalWeight: 0,
      averageOrderValue: 0,
    };

    let growthRate = 0;
    if (chartData.length >= 2) {
      const mid = Math.floor(chartData.length / 2);
      const firstHalf = chartData.slice(0, mid).reduce((sum, p) => sum + p.amount, 0);
      const secondHalf = chartData.slice(mid).reduce((sum, p) => sum + p.amount, 0);
      if (firstHalf > 0) {
        growthRate = parseFloat((((secondHalf - firstHalf) / firstHalf) * 100).toFixed(1));
      } else if (secondHalf > 0) {
        growthRate = 100;
      }
    }

    res.json({
      success: true,
      fromDate: fromStr,
      toDate: toStr,
      summary: {
        totalCount: Number(summary.totalCount || 0),
        totalAmount: Number(summary.totalAmount || 0),
        totalWeight: Number(summary.totalWeight || 0),
        averageOrderValue: Number(summary.averageOrderValue || 0),
        growthRate,
      },
      chart: chartData,
    });
  } catch (err) {
    console.error("Dashboard Purchase Analytics Error:", err);
    res.status(500).json({ success: false, message: err.message, chart: [], summary: {} });
  }
});

/**
 * GET /api/dashboard/overview
 */
router.get("/overview", async (req, res) => {
  try {
    const pool = req.pool;
    const { fromDate, toDateExclusive, fromStr, toStr } = getDates(req);

    // 1. Class Rates
    let ratesRes = await pool.request().query(GET_CLASS_RATES_QUERY);
    if (!ratesRes.recordset || ratesRes.recordset.length === 0) {
      ratesRes = await pool.request().query(GET_CLASS_RATES_FALLBACK_QUERY);
    }

    // 2. Sales
    const salesChartReq = pool.request();
    salesChartReq.input("FromDate", sql.DateTime, fromDate);
    salesChartReq.input("ToDateExclusive", sql.DateTime, toDateExclusive);

    const salesSumReq = pool.request();
    salesSumReq.input("FromDate", sql.DateTime, fromDate);
    salesSumReq.input("ToDateExclusive", sql.DateTime, toDateExclusive);

    // 3. Purchase
    const purchChartReq = pool.request();
    purchChartReq.input("FromDate", sql.DateTime, fromDate);
    purchChartReq.input("ToDateExclusive", sql.DateTime, toDateExclusive);

    const purchSumReq = pool.request();
    purchSumReq.input("FromDate", sql.DateTime, fromDate);
    purchSumReq.input("ToDateExclusive", sql.DateTime, toDateExclusive);

    const [salesChart, salesSum, purchChart, purchSum] = await Promise.all([
      salesChartReq.query(GET_SALES_CHART_QUERY),
      salesSumReq.query(GET_SALES_SUMMARY_QUERY),
      purchChartReq.query(GET_PURCHASE_CHART_QUERY),
      purchSumReq.query(GET_PURCHASE_SUMMARY_QUERY),
    ]);

    const salesChartData = (salesChart.recordset || []).map((row) => ({
      date: row.date,
      label: row.date.slice(5).replace("-", "/"),
      amount: Number(row.amount || 0),
      weight: Number(row.weight || 0),
      count: Number(row.count || 0),
    }));

    const purchChartData = (purchChart.recordset || []).map((row) => ({
      date: row.date,
      label: row.date.slice(5).replace("-", "/"),
      amount: Number(row.amount || 0),
      weight: Number(row.weight || 0),
      count: Number(row.count || 0),
    }));

    res.json({
      success: true,
      classRates: ratesRes.recordset || [],
      sales: {
        chart: salesChartData,
        summary: salesSum.recordset?.[0] || {},
      },
      purchase: {
        chart: purchChartData,
        summary: purchSum.recordset?.[0] || {},
      },
      dateRange: { fromDate: fromStr, toDate: toStr },
    });
  } catch (err) {
    console.error("Dashboard Overview Error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
