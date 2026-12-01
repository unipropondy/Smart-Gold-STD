/** Developer: durairaj */
const express = require("express");
const { sql, poolPromise } = require("../db");
const router = express.Router();

// Helper to acquire database connection pool reliably
const getPool = async (req) => {
  if (req && req.pool) return req.pool;
  if (poolPromise) return await poolPromise;
  throw new Error("Database pool is not available.");
};

// ================= GET ALL WHOLESALE INVOICES (LOV) =================
router.get("/", async (req, res) => {
  try {
    const pool = await getPool(req);
    const result = await pool.request().query(`
      SELECT DISTINCT 
        InvoiceNo, 
        CustomerCode, 
        CustomerName,
        SalesManCode,
        CreateDate, 
        NetTotal,
        TotalPCS,
        TotalValue,
        GST,
        GSTType
      FROM tblSalesHeader
      WHERE SalesType = 'Wholesale'
      ORDER BY CreateDate DESC
    `);
    return res.status(200).json({ success: true, data: result.recordset || [] });
  } catch (err) {
    console.error("🔥 GET ALL WHOLESALE POS ERROR:", err);
    return res.status(500).json({ success: false, message: "Server Error", error: err.message });
  }
});

// ================= GET NEXT WHOLESALE INVOICE NUMBER =================
router.get("/next-invoice", async (req, res) => {
  try {
    const pool = await getPool(req);
    // Check if next invoice format exists or generate standard prefix WS-YYMMDD-XXX
    const now = new Date();
    const datePrefix = now.getFullYear().toString().slice(-2) +
      String(now.getMonth() + 1).padStart(2, '0') +
      String(now.getDate()).padStart(2, '0');

    const result = await pool.request()
      .input("Prefix", sql.VarChar, `WS-${datePrefix}%`)
      .query(`
        SELECT TOP 1 InvoiceNo 
        FROM tblSalesHeader 
        WHERE InvoiceNo LIKE @Prefix
        ORDER BY InvoiceNo DESC
      `);

    let nextNo = `WS-${datePrefix}-001`;
    if (result.recordset && result.recordset.length > 0) {
      const lastNo = result.recordset[0].InvoiceNo;
      const parts = lastNo.split('-');
      if (parts.length >= 3) {
        const lastSeq = parseInt(parts[2], 10);
        if (!isNaN(lastSeq)) {
          nextNo = `WS-${datePrefix}-${String(lastSeq + 1).padStart(3, '0')}`;
        }
      }
    }

    return res.status(200).json({ success: true, nextInvoiceNo: nextNo });
  } catch (err) {
    console.error("🔥 NEXT WHOLESALE INVOICE ERROR:", err);
    return res.status(500).json({ success: false, message: "Server Error", error: err.message });
  }
});

// ================= GET SALESMEN LOV FOR WHOLESALE =================
router.get("/lov/salesmen", async (req, res) => {
  try {
    const pool = await getPool(req);
    const result = await pool.request().query(`
      SELECT SalesManCode, SalesManName 
      FROM tblSalesman
      ORDER BY SalesManCode
    `);
    return res.status(200).json({ success: true, data: result.recordset || [] });
  } catch (err) {
    console.error("🔥 WHOLESALE SALESMEN LOV ERROR:", err);
    return res.status(500).json({ success: false, message: "Server Error", error: err.message });
  }
});

// ================= VERIFY SALESMAN PASSWORD (subGetSalesManPassword) =================
router.post("/verify-salesman", async (req, res) => {
  try {
    const pool = await getPool(req);
    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ success: false, message: "Password is required." });
    }

    const result = await pool.request()
      .input("Password", sql.VarChar, password.trim())
      .query(`
        SELECT SalesManCode, SalesManName, AllowSalesReturn, InvoiceNo, LastSalesAmount 
        FROM tblSalesman 
        WHERE Password = @Password
      `);

    if (result.recordset && result.recordset.length > 0) {
      return res.status(200).json({ success: true, data: result.recordset[0] });
    } else {
      return res.status(401).json({ success: false, message: "Invalid Password." });
    }
  } catch (err) {
    console.error("🔥 VERIFY SALESMAN ERROR:", err);
    return res.status(500).json({ success: false, message: "Server Error", error: err.message });
  }
});

// ================= GET CUSTOMERS LOV FOR WHOLESALE =================
router.get("/lov/customers", async (req, res) => {
  try {
    const pool = await getPool(req);
    const result = await pool.request().query(`
      SELECT 
        CustomerCode, 
        CustomerName, 
        ISNULL(Address1, '') AS Address1,
        ISNULL(Address2, '') AS Address2,
        ISNULL(Address3, '') AS Address3
      FROM tblCustomer
      ORDER BY CustomerCode
    `);
    return res.status(200).json({ success: true, data: result.recordset || [] });
  } catch (err) {
    console.error("🔥 WHOLESALE CUSTOMERS LOV ERROR:", err);
    return res.status(500).json({ success: false, message: "Server Error", error: err.message });
  }
});

// ================= GET INVENTORY LOV FOR WHOLESALE =================
router.get("/lov/inventory", async (req, res) => {
  try {
    const pool = await getPool(req);
    const result = await pool.request().query(`
      SELECT 
        a.InventoryCode,
        ISNULL(a.Description, '') AS Description,
        ISNULL(a.ClassCode, '') AS Class,
        ISNULL(a.Weight, 0) AS Weight,
        ISNULL(a.GoldLoss, 0) AS GoldLoss,
        ISNULL(a.CostPerGram, 0) AS CostPerGram,
        ISNULL(a.SMC, 0) AS SMC,
        ISNULL(a.PMC, 0) AS PMC,
        ISNULL(a.SalesPCS, 1) AS PCS,
        ISNULL(a.TotalCost, 0) AS TotalCost,
        ISNULL(a.StoneWeight, 0) AS StoneWeight,
        ISNULL(c.Rate, a.CostPerGram) AS ClassRate,
        ISNULL(b.QtyOnHand, ISNULL(a.SalesPCS, 1)) AS QtyOnHand
      FROM tblInventory a
      LEFT JOIN tblInventoryStock b ON a.InventoryCode = b.InventoryCode
      LEFT JOIN tblClass c ON a.ClassCode = c.ClassCode
      WHERE (a.SalesBillNo IS NULL OR a.SalesBillNo = '' OR LTRIM(RTRIM(a.SalesBillNo)) = '')
      ORDER BY a.InventoryCode
    `);
    return res.status(200).json({ success: true, data: result.recordset || [] });
  } catch (err) {
    console.error("🔥 WHOLESALE INVENTORY LOV ERROR:", err);
    return res.status(500).json({ success: false, message: "Server Error: " + err.message, error: err.message });
  }
});

// ================= GET SINGLE INVENTORY DETAILS BY CODE =================
router.get("/inventory/:code", async (req, res) => {
  try {
    const { code } = req.params;
    const pool = await getPool(req);

    const result = await pool.request()
      .input("InventoryCode", sql.VarChar, (code || "").trim())
      .query(`
        SELECT 
          a.InventoryCode,
          ISNULL(a.Description, '') AS Description,
          ISNULL(a.ClassCode, '') AS Class,
          ISNULL(a.Weight, 0) AS Weight,
          ISNULL(a.GoldLoss, 0) AS GoldLoss,
          ISNULL(a.CostPerGram, 0) AS CostPerGram,
          ISNULL(a.SMC, 0) AS SMC,
          ISNULL(a.PMC, 0) AS PMC,
          ISNULL(a.SalesPCS, 1) AS PCS,
          ISNULL(a.TotalCost, 0) AS TotalCost,
          ISNULL(a.StoneWeight, 0) AS StoneWeight,
          ISNULL(a.SalesBillNo, '') AS SalesBillNo,
          a.SalesDate,
          ISNULL(b.QtyOnHand, ISNULL(a.SalesPCS, 1)) AS QtyOnHand,
          ISNULL(c.SalesType, '') AS SalesType,
          ISNULL(c.Rate, a.CostPerGram) AS ClassRate
        FROM tblInventory a
        LEFT JOIN tblInventoryStock b ON a.InventoryCode = b.InventoryCode AND a.LocationCode = b.LocationCode
        LEFT JOIN tblClass c ON a.ClassCode = c.ClassCode
        WHERE a.InventoryCode = @InventoryCode
      `);

    if (!result.recordset || result.recordset.length === 0) {
      return res.status(404).json({ success: false, message: "Inventory item not found." });
    }

    const item = result.recordset[0];
    if (item.SalesBillNo && item.SalesBillNo.trim() !== '') {
      return res.status(400).json({
        success: false,
        message: `Item already sold on Bill No: ${item.SalesBillNo}`,
        data: item
      });
    }

    return res.status(200).json({ success: true, data: item });
  } catch (err) {
    console.error("🔥 WHOLESALE GET INVENTORY ERROR:", err);
    return res.status(500).json({ success: false, message: "Server Error", error: err.message });
  }
});

// ================= GET PRINT DATA =================
// Crystal Reports migrated:
// Reports/rptCreditSalesInvoice_MJ.rpt, rptCreditSalesExportInvoice_MJ.rpt,
// Reports/rptCreditSalesInvoice_MD.rpt, rptCreditSalesInvoice_HN.rpt, rptTradeInSalesInvoice_*.rpt
// Record Selection: {tblCreditSalesHeader.InvoiceNo} = sInvoiceNo or {tblSalesHeader.InvoiceNo} = sInvoiceNo
// Formula Fields: CompAddress1, CompAddress2, CompAddress3, Customer1, Customer2, Customer3, Rate1, Rate2, Rate3, Rate4
router.get("/print-data", async (req, res) => {
  try {
    const rawInvoiceNo = (req.query.invoiceNo || req.query.billNo || "").trim();
    if (!rawInvoiceNo) {
      return res.status(400).json({ success: false, message: "Invoice No / Bill No is required for printing." });
    }

    const pool = await getPool(req);

    // 1. Fetch Company Information matching clsCompany.getCompanyName
    const compRes = await pool.request().query(`
      SELECT TOP 1 Name, Address1, Address2, City, State, Country, Phone, Fax, CompanyShortCode, CurrencySign
      FROM tblCompany
    `);
    const compRow = compRes.recordset[0] || {};
    const company = {
      name: (compRow.Name || "SMART").trim(),
      address1: (compRow.Address1 || "").trim(),
      address2: (compRow.Address2 || "").trim(),
      city: (compRow.City || "").trim(),
      state: (compRow.State || "").trim(),
      country: (compRow.Country || "").trim(),
      phone: (compRow.Phone || "").trim(),
      fax: (compRow.Fax || "").trim(),
      companyShortCode: (compRow.CompanyShortCode || "MJ").trim().toUpperCase(),
      currencySign: (compRow.CurrencySign || "SGD").trim()
    };

    // 2. Fetch Sales Header joined with tblCustomer & tblSalesMan
    // Check tblSalesHeader first (Wholesale), then fallback to tblCreditSalesHeader (as in frmGPOSWholeSale)
    let headerRes = await pool.request()
      .input("InvoiceNo", sql.VarChar, rawInvoiceNo)
      .query(`
        SELECT TOP 1 
          h.*,
          c.CustomerName AS CustMasterName,
          c.Address1 AS CustAddress1,
          c.Address2 AS CustAddress2,
          c.Address3 AS CustAddress3,
          c.CustomerType AS CustType,
          c.NricNo AS CustNricNo,
          sm.SalesManName
        FROM tblSalesHeader h
        LEFT JOIN tblCustomer c ON RTRIM(h.CustomerCode) = RTRIM(c.CustomerCode)
        LEFT JOIN tblSalesMan sm ON RTRIM(h.SalesManCode) = RTRIM(sm.SalesManCode)
        WHERE RTRIM(h.InvoiceNo) = RTRIM(@InvoiceNo)
      `);

    let sourceTable = 'tblSalesHeader';

    if (!headerRes.recordset || headerRes.recordset.length === 0) {
      // Check tblCreditSalesHeader
      headerRes = await pool.request()
        .input("InvoiceNo", sql.VarChar, rawInvoiceNo)
        .query(`
          SELECT TOP 1 
            h.*,
            c.CustomerName AS CustMasterName,
            c.Address1 AS CustAddress1,
            c.Address2 AS CustAddress2,
            c.Address3 AS CustAddress3,
            c.CustomerType AS CustType,
            c.NricNo AS CustNricNo,
            sm.SalesManName
          FROM tblCreditSalesHeader h
          LEFT JOIN tblCustomer c ON RTRIM(h.CustomerCode) = RTRIM(c.CustomerCode)
          LEFT JOIN tblSalesMan sm ON RTRIM(h.SalesManCode) = RTRIM(sm.SalesManCode)
          WHERE RTRIM(h.InvoiceNo) = RTRIM(@InvoiceNo)
        `);
      sourceTable = 'tblCreditSalesHeader';
    }

    if (!headerRes.recordset || headerRes.recordset.length === 0) {
      return res.status(404).json({ success: false, message: `Wholesale Invoice No "${rawInvoiceNo}" not found.` });
    }

    const header = headerRes.recordset[0];

    // Customer Name resolution
    let finalCustName = "";
    if (header.CustMasterName) {
      finalCustName = Array.isArray(header.CustMasterName) ? header.CustMasterName[0] : header.CustMasterName;
    } else if (header.CustomerName) {
      finalCustName = Array.isArray(header.CustomerName) ? header.CustomerName[0] : header.CustomerName;
    } else {
      finalCustName = header.CustomerCode || "CASH CUSTOMER";
    }

    // 3. Fetch Sales Details from corresponding detail table
    let itemsRes = await pool.request()
      .input("InvoiceNo", sql.VarChar, rawInvoiceNo)
      .query(`
        SELECT d.*
        FROM tblSalesDetail d
        WHERE RTRIM(d.InvoiceNo) = RTRIM(@InvoiceNo)
        ORDER BY d.SortCode ASC, d.InventoryCode ASC
      `);

    if (!itemsRes.recordset || itemsRes.recordset.length === 0) {
      itemsRes = await pool.request()
        .input("InvoiceNo", sql.VarChar, rawInvoiceNo)
        .query(`
          SELECT d.*
          FROM tblCreditSalesDetail d
          WHERE RTRIM(d.InvoiceNo) = RTRIM(@InvoiceNo)
          ORDER BY d.SortCode ASC, d.InventoryCode ASC
        `);
    }

    // 4. Fetch Payment Modes if available
    let payments = [];
    try {
      const payRes = await pool.request()
        .input("InvoiceNo", sql.VarChar, rawInvoiceNo)
        .query(`
          SELECT *
          FROM tblPayModeDetail
          WHERE RTRIM(InvoiceNo) = RTRIM(@InvoiceNo)
          ORDER BY PayMode ASC
        `);
      payments = payRes.recordset || [];
    } catch (_) {}

    // 5. Fetch Daily Class Rates for Rate1, Rate2, Rate3, Rate4
    let rate999 = "-";
    let rate916 = "-";
    let rate835 = "-";
    let rate24k999 = "-";
    let rate20k850 = "-";
    let rate22ksov = "-";

    try {
      const salesDate = header.InvoiceDate ? new Date(header.InvoiceDate) : new Date();
      const rateRes = await pool.request()
        .input("SalesDate", sql.DateTime, salesDate)
        .query(`
          SELECT ClassCode, ISNULL(Rate, 0.00) AS Rate
          FROM tblClassRate
          WHERE @SalesDate BETWEEN FromDate AND ToDate
          ORDER BY ClassCode
        `);

      for (const row of rateRes.recordset) {
        const code = (row.ClassCode || "").trim().toUpperCase();
        const rVal = parseFloat(row.Rate) || 0;
        const formatted = rVal.toFixed(2);
        if (code === "22K" || code === "916" || code === "22K-916") rate916 = formatted;
        if (code === "999" || code === "24K" || code === "24K-999") {
          rate999 = formatted;
          rate24k999 = formatted;
        }
        if (code === "SILVER" || code === "835") rate835 = formatted;
        if (code === "20K-850" || code === "20K") rate20k850 = formatted;
        if (code === "22K-SOV" || code === "SOV") rate22ksov = formatted;
      }
    } catch (rateErr) {
      console.warn("⚠️ Rate lookup warning:", rateErr.message);
    }

    return res.status(200).json({
      success: true,
      data: {
        company,
        rates: {
          rate999,
          rate916,
          rate835,
          rate24k999,
          rate20k850,
          rate22ksov
        },
        header: {
          ...header,
          CustomerName: String(finalCustName).trim(),
          CustomerAddress1: (header.CustAddress1 || header.Address1 || "").trim(),
          CustomerAddress2: (header.CustAddress2 || header.Address2 || "").trim(),
          CustomerAddress3: (header.CustAddress3 || header.Address3 || "").trim(),
          CustomerNricNo: (header.CustNricNo || "").trim(),
          SalesManName: (header.SalesManName || header.SalesManCode || "").trim()
        },
        items: itemsRes.recordset || [],
        payments
      }
    });
  } catch (err) {
    console.error("🔥 GET WHOLESALE POS PRINT-DATA ERROR:", err);
    return res.status(500).json({ success: false, message: "Server Error", error: err.message });
  }
});

// ================= GET INVOICE BY NO =================
router.get("/:invoiceNo", async (req, res) => {
  try {
    const { invoiceNo } = req.params;
    const pool = await getPool(req);

    let headerResult = await pool.request()
      .input("InvoiceNo", sql.VarChar, (invoiceNo || "").trim())
      .query(`
        SELECT p.*, s.CustomerName AS CustomerFullName
        FROM tblSalesHeader p
        LEFT JOIN tblCustomer s ON p.CustomerCode = s.CustomerCode
        WHERE p.InvoiceNo = @InvoiceNo
      `);

    let isCreditSales = false;
    if (!headerResult.recordset || headerResult.recordset.length === 0) {
      headerResult = await pool.request()
        .input("InvoiceNo", sql.VarChar, (invoiceNo || "").trim())
        .query(`
          SELECT p.*, s.CustomerName AS CustomerFullName
          FROM tblCreditSalesHeader p
          LEFT JOIN tblCustomer s ON p.CustomerCode = s.CustomerCode
          WHERE p.InvoiceNo = @InvoiceNo
        `);
      isCreditSales = true;
    }

    if (!headerResult.recordset || headerResult.recordset.length === 0) {
      return res.status(404).json({ success: false, message: "Wholesale invoice not found." });
    }

    let detailsResult = await pool.request()
      .input("InvoiceNo", sql.VarChar, (invoiceNo || "").trim())
      .query(`
        SELECT * 
        FROM tblSalesDetail 
        WHERE InvoiceNo = @InvoiceNo
        ORDER BY SortCode ASC, InventoryCode ASC
      `);

    if (!detailsResult.recordset || detailsResult.recordset.length === 0) {
      detailsResult = await pool.request()
        .input("InvoiceNo", sql.VarChar, (invoiceNo || "").trim())
        .query(`
          SELECT * 
          FROM tblCreditSalesDetail 
          WHERE InvoiceNo = @InvoiceNo
          ORDER BY SortCode ASC, InventoryCode ASC
        `);
    }

    return res.status(200).json({
      success: true,
      header: headerResult.recordset[0],
      details: detailsResult.recordset || []
    });
  } catch (err) {
    console.error("🔥 GET WHOLESALE INVOICE BY NO ERROR:", err);
    return res.status(500).json({ success: false, message: "Server Error", error: err.message });
  }
});

// ================= SAVE/UPDATE WHOLESALE INVOICE =================
router.post("/", async (req, res) => {
  let pool;
  let transaction;

  try {
    const { header, details, userId } = req.body;

    if (!header || !header.InvoiceNo) {
      return res.status(400).json({ success: false, message: "InvoiceNo is required in header" });
    }
    if (!header.SalesManCode) {
      return res.status(400).json({ success: false, message: "SalesMan Code is required" });
    }
    if (!header.CustomerCode) {
      return res.status(400).json({ success: false, message: "Customer Code is required" });
    }
    if (!details || details.length === 0) {
      return res.status(400).json({ success: false, message: "At least one item is required" });
    }

    pool = await getPool(req);
    transaction = new sql.Transaction(pool);

    const sysUser = userId || "SYSTEM";
    const curDate = new Date();

    await transaction.begin();

    // 1. Release previously linked inventory for this Invoice if editing
    const revertInvReq = new sql.Request(transaction);
    await revertInvReq
      .input("InvoiceNo", sql.VarChar, header.InvoiceNo)
      .query(`
        UPDATE tblInventory 
        SET SalesBillNo = '', SalesDate = NULL, SalesCostPerGram = 0, SalesMC = 0, SalesAmount = 0
        WHERE SalesBillNo = @InvoiceNo
      `);

    // 2. Delete existing header and details for this InvoiceNo
    const deleteReq = new sql.Request(transaction);
    await deleteReq
      .input("InvoiceNo", sql.VarChar, header.InvoiceNo)
      .query(`
        DELETE FROM tblSalesHeader WHERE InvoiceNo = @InvoiceNo;
        DELETE FROM tblSalesDetail WHERE InvoiceNo = @InvoiceNo;
      `);

    // 3. Compute aggregate totals
    let totalWeight = 0;
    let totalStoneWeight = 0;
    let totalGoldLoss = 0;
    let totalSMC = 0;
    let totalPCS = 0;
    let totalValue = 0;
    let totalCost = 0;

    for (const d of details) {
      totalWeight += parseFloat(d.Weight) || 0;
      totalStoneWeight += parseFloat(d.DSWt || d.StoneWeight) || 0;
      totalGoldLoss += parseFloat(d.GoldLoss) || 0;
      totalSMC += parseFloat(d.SMC) || 0;
      totalPCS += parseFloat(d.PCS) || 1;
      totalValue += parseFloat(d.TotalValue) || 0;
      totalCost += parseFloat(d.TotalCost) || 0;
    }

    // Map GST Type to 1 char (tblSalesHeader.GSTType is char(1))
    let gstTypeChar = 'Z';
    const rawGst = (header.GSTType || header.TaxMode || '').toUpperCase();
    if (rawGst.includes('EXCL') || rawGst === 'E') {
      gstTypeChar = 'E';
    } else if (rawGst.includes('INCL') || rawGst === 'I') {
      gstTypeChar = 'I';
    } else {
      gstTypeChar = 'Z';
    }

    const customerCode = (header.CustomerCode || '').substring(0, 20);
    const customerName = (header.CustomerName || '').substring(0, 50);
    const address1 = (header.Address1 || '').substring(0, 50);
    const address2 = (header.Address2 || '').substring(0, 50);
    const address3 = (header.Address3 || '').substring(0, 50);
    const salesManCode = (header.SalesManCode || '').substring(0, 20);
    const remarks = (header.Remarks || '').substring(0, 50);
    const invNo = (header.InvoiceNo || '').substring(0, 20);

    // Insert into tblSalesHeader
    const insHeaderReq = new sql.Request(transaction);
    await insHeaderReq
      .input("InvoiceNo", sql.VarChar(20), invNo)
      .input("InvoiceDate", sql.DateTime, header.InvoiceDate || curDate)
      .input("CompanyCode", sql.VarChar(20), (header.CompanyCode || "1").substring(0, 20))
      .input("LocationCode", sql.VarChar(20), (header.LocationCode || "HQ").substring(0, 20))
      .input("TerminalCode", sql.VarChar(20), (header.TerminalCode || "T1").substring(0, 20))
      .input("CustomerCode", sql.VarChar(20), customerCode)
      .input("CustomerName", sql.VarChar(50), customerName)
      .input("Address1", sql.VarChar(50), address1)
      .input("Address2", sql.VarChar(50), address2)
      .input("Address3", sql.VarChar(50), address3)
      .input("SalesManCode", sql.VarChar(20), salesManCode)
      .input("SalesType", sql.VarChar(20), (header.SalesType || "Wholesale").substring(0, 20))
      .input("TotalWeight", sql.Decimal(18, 4), totalWeight)
      .input("TotalStoneWeight", sql.Decimal(18, 4), totalStoneWeight)
      .input("TotalGoldLoss", sql.Decimal(18, 4), totalGoldLoss)
      .input("TotalSMC", sql.Decimal(18, 4), totalSMC)
      .input("TotalPCS", sql.Decimal(18, 4), totalPCS)
      .input("GST", sql.Decimal(18, 4), parseFloat(header.GST) || 0)
      .input("GSTType", sql.Char(1), gstTypeChar)
      .input("NetTotal", sql.Decimal(18, 4), parseFloat(header.NetTotal) || totalValue)
      .input("TotalValue", sql.Decimal(18, 4), totalValue)
      .input("TotalCost", sql.Decimal(18, 4), totalCost)
      .input("Remarks", sql.VarChar(50), remarks)
      .input("CreateUser", sql.VarChar(20), sysUser.substring(0, 20))
      .input("CreateDate", sql.DateTime, curDate)
      .query(`
        INSERT INTO tblSalesHeader (
          InvoiceNo, InvoiceDate, CompanyCode, LocationCode, TerminalCode,
          CustomerCode, CustomerName, Address1, Address2, Address3,
          SalesManCode, SalesType, TotalWeight, TotalStoneWeight, TotalGoldLoss,
          TotalSMC, TotalPCS, GST, GSTType, NetTotal, TotalValue, TotalCost, Remarks,
          CreateUser, CreateDate
        ) VALUES (
          @InvoiceNo, @InvoiceDate, @CompanyCode, @LocationCode, @TerminalCode,
          @CustomerCode, @CustomerName, @Address1, @Address2, @Address3,
          @SalesManCode, @SalesType, @TotalWeight, @TotalStoneWeight, @TotalGoldLoss,
          @TotalSMC, @TotalPCS, @GST, @GSTType, @NetTotal, @TotalValue, @TotalCost, @Remarks,
          @CreateUser, @CreateDate
        )
      `);

    // 4. Insert tblSalesDetail & Update tblInventory
    const totalSalesAmt = totalValue || 1;
    const headerNetDiscount = parseFloat(header.NetDiscount) || 0;
    let runningNetDiscount = 0;

    for (let index = 0; index < details.length; index++) {
      const row = details[index];
      const itemVal = parseFloat(row.TotalValue) || 0;
      let lineNetDiscount = 0;
      if (totalSalesAmt > 0 && headerNetDiscount > 0) {
        if (index === details.length - 1) {
          lineNetDiscount = Number((headerNetDiscount - runningNetDiscount).toFixed(2));
        } else {
          lineNetDiscount = Number(((itemVal * headerNetDiscount) / totalSalesAmt).toFixed(2));
        }
        runningNetDiscount += lineNetDiscount;
      }

      const lineGst = parseFloat(row.GST) || 0;
      let netAmount = 0;
      let actualSales = 0;
      if (gstTypeChar === 'E') {
        netAmount = itemVal - lineNetDiscount + lineGst;
        actualSales = itemVal - lineNetDiscount;
      } else if (gstTypeChar === 'I') {
        netAmount = itemVal - lineNetDiscount;
        actualSales = itemVal - lineNetDiscount - lineGst;
      } else {
        netAmount = itemVal - lineNetDiscount;
        actualSales = itemVal - lineNetDiscount;
      }

      const insDetReq = new sql.Request(transaction);
      await insDetReq
        .input("InvoiceNo", sql.VarChar(20), invNo)
        .input("InventoryCode", sql.VarChar(20), (row.InventoryCode || "").trim().substring(0, 20))
        .input("Description", sql.VarChar(50), (row.Description || "").substring(0, 50))
        .input("Weight", sql.Decimal(18, 4), parseFloat(row.Weight) || 0)
        .input("StoneWeight", sql.Decimal(18, 4), parseFloat(row.DSWt || row.StoneWeight) || 0)
        .input("GoldLoss", sql.Decimal(18, 4), parseFloat(row.GoldLoss) || 0)
        .input("Rate", sql.Decimal(18, 4), parseFloat(row.CostPerGram) || 0)
        .input("SMC", sql.Decimal(18, 4), parseFloat(row.SMC) || 0)
        .input("PCS", sql.Decimal(18, 4), parseFloat(row.PCS) || 1)
        .input("GST", sql.Decimal(18, 4), lineGst)
        .input("DetailDiscount", sql.Decimal(18, 4), 0)
        .input("NetDiscount", sql.Decimal(18, 4), lineNetDiscount)
        .input("NetAmount", sql.Decimal(18, 4), netAmount)
        .input("ActualSales", sql.Decimal(18, 4), actualSales)
        .input("TotalValue", sql.Decimal(18, 4), itemVal)
        .input("TotalCost", sql.Decimal(18, 4), parseFloat(row.TotalCost) || 0)
        .input("FixedCost", sql.Decimal(18, 4), 0)
        .input("Commission", sql.Decimal(18, 4), 0)
        .input("Remarks", sql.VarChar(50), remarks)
        .input("DailyRate", sql.Decimal(18, 4), parseFloat(row.CostPerGram) || 0)
        .input("SortCode", sql.Int, index + 1)
        .input("CreateUser", sql.VarChar(20), sysUser.substring(0, 20))
        .query(`
          INSERT INTO tblSalesDetail (
            InvoiceNo, InventoryCode, Description, Weight, StoneWeight, GoldLoss,
            Rate, SMC, PCS, GST, DetailDiscount, NetDiscount, NetAmount, ActualSales,
            TotalValue, TotalCost, FixedCost, Commission, Remarks, DailyRate, SortCode,
            CreateUser, CreateDate, ModifyUser, ModifyDate
          ) VALUES (
            @InvoiceNo, @InventoryCode, @Description, @Weight, @StoneWeight, @GoldLoss,
            @Rate, @SMC, @PCS, @GST, @DetailDiscount, @NetDiscount, @NetAmount, @ActualSales,
            @TotalValue, @TotalCost, @FixedCost, @Commission, @Remarks, @DailyRate, @SortCode,
            @CreateUser, GETDATE(), @CreateUser, GETDATE()
          )
        `);

      // Update inventory item SalesBillNo to mark as sold
      const cleanCode = (row.InventoryCode || "").trim();
      if (cleanCode) {
        const updateInvReq = new sql.Request(transaction);
        await updateInvReq
          .input("InventoryCode", sql.VarChar(20), cleanCode)
          .input("SalesBillNo", sql.VarChar(20), invNo)
          .input("SalesDate", sql.DateTime, curDate)
          .input("SalesCostPerGram", sql.Decimal(18, 4), parseFloat(row.CostPerGram) || 0)
          .input("SalesMC", sql.Decimal(18, 4), parseFloat(row.SMC) || 0)
          .input("SalesAmount", sql.Decimal(18, 4), itemVal)
          .query(`
            UPDATE tblInventory 
            SET SalesBillNo = @SalesBillNo, SalesDate = @SalesDate, SalesCostPerGram = @SalesCostPerGram,
                SalesMC = @SalesMC, SalesAmount = @SalesAmount
            WHERE InventoryCode = @InventoryCode
          `);
      }
    }

    await transaction.commit();
    return res.status(200).json({
      success: true,
      message: "Wholesale invoice saved successfully!",
      invoiceNo: header.InvoiceNo
    });
  } catch (err) {
    console.error("🔥 WHOLESALE POS SAVE ERROR:", err);
    if (transaction) {
      try {
        await transaction.rollback();
      } catch (rbErr) {
        console.error("Rollback failed:", rbErr);
      }
    }
    return res.status(500).json({ success: false, message: "Save failed: " + err.message });
  }
});

// ================= DELETE / CANCEL WHOLESALE INVOICE =================
router.delete("/:id", async (req, res) => {
  let pool;
  let transaction;

  try {
    const { id } = req.params;
    pool = await getPool(req);

    // Check if invoice exists and verify type
    const checkReq = await pool.request()
      .input("InvoiceNo", sql.VarChar, (id || "").trim())
      .query(`SELECT SalesType FROM tblSalesHeader WHERE InvoiceNo = @InvoiceNo`);

    if (!checkReq.recordset || checkReq.recordset.length === 0) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }

    transaction = new sql.Transaction(pool);
    await transaction.begin();

    // Revert inventory items
    const revInvReq = new sql.Request(transaction);
    await revInvReq
      .input("InvoiceNo", sql.VarChar, (id || "").trim())
      .query(`
        UPDATE tblInventory 
        SET SalesBillNo = '', SalesDate = NULL, SalesCostPerGram = 0, SalesMC = 0, SalesAmount = 0
        WHERE SalesBillNo = @InvoiceNo
      `);

    // Delete header and details
    const delReq = new sql.Request(transaction);
    await delReq
      .input("InvoiceNo", sql.VarChar, (id || "").trim())
      .query(`
        DELETE FROM tblSalesHeader WHERE InvoiceNo = @InvoiceNo;
        DELETE FROM tblSalesDetail WHERE InvoiceNo = @InvoiceNo;
      `);

    await transaction.commit();
    return res.status(200).json({ success: true, message: `Wholesale Invoice ${id} cancelled successfully!` });
  } catch (err) {
    console.error("🔥 WHOLESALE DELETE ERROR:", err);
    if (transaction) {
      try {
        await transaction.rollback();
      } catch (rbErr) {
        console.error("Rollback failed:", rbErr);
      }
    }
    return res.status(500).json({ success: false, message: "Server Error", error: err.message });
  }
});

// ================= GET AUDIT FOOTER STATS =================
router.get("/audit/stats", async (req, res) => {
  try {
    const pool = await getPool(req);

    let locationCode = 'HQ';
    let rawNextInvoiceNo = '';

    // 1. Fetch LocationCode and NextInvoice / NextInvoiceNo from tblCompany
    try {
      const compRes = await pool.request().query(`
        SELECT TOP 1 LocationCode, NextInvoice, NextInvoiceNo, NextSalesNo FROM tblCompany
      `);
      if (compRes.recordset.length > 0) {
        const comp = compRes.recordset[0];
        if (comp.LocationCode) locationCode = String(comp.LocationCode).trim();
        rawNextInvoiceNo = comp.NextInvoice || comp.NextInvoiceNo || comp.NextSalesNo || '';
      }
    } catch (ce) {}

    // 2. If not found in tblCompany, check tblInvoiceNo
    if (!rawNextInvoiceNo) {
      try {
        const nextInvResult = await pool.request().query(`
          SELECT TOP 1 LocationCode, NextInvoice FROM tblInvoiceNo WHERE Terminal = 'T1' OR LocationCode = '${locationCode}'
        `);
        if (nextInvResult.recordset.length > 0 && nextInvResult.recordset[0].NextInvoice) {
          if (nextInvResult.recordset[0].LocationCode) {
            locationCode = String(nextInvResult.recordset[0].LocationCode).trim();
          }
          rawNextInvoiceNo = nextInvResult.recordset[0].NextInvoice;
        }
      } catch (e) {}
    }

    // Query the last created wholesale bill from tblSalesHeader
    let lastBill = {};
    try {
      const lastBillResult = await pool.request().query(`
        SELECT TOP 1 A.InvoiceNo, A.NetTotal, A.SalesManCode, B.SalesManName 
        FROM tblSalesHeader A 
        LEFT JOIN tblSalesMan B ON A.SalesManCode = B.SalesManCode 
        WHERE A.SalesType = 'Wholesale'
        ORDER BY A.CreateDate DESC
      `);
      if (lastBillResult.recordset.length > 0) {
        lastBill = lastBillResult.recordset[0];
      }
    } catch (lbe) {
      try {
        const fallbackRes = await pool.request().query(`
          SELECT TOP 1 InvoiceNo, SalesManCode, NetTotal 
          FROM tblSalesHeader 
          WHERE SalesType = 'Wholesale'
          ORDER BY CreateDate DESC
        `);
        if (fallbackRes.recordset.length > 0) {
          lastBill = fallbackRes.recordset[0];
        }
      } catch (fe) {}
    }

    // Format LastBillNo with LocationCode (e.g., HQ01000143)
    let formattedLastBillNo = '';
    if (lastBill && lastBill.InvoiceNo) {
      const rawBill = String(lastBill.InvoiceNo).trim();
      if (rawBill.startsWith(locationCode)) {
        const numPart = rawBill.slice(locationCode.length).replace(/\D/g, '');
        formattedLastBillNo = `${locationCode}${numPart.padStart(8, '0')}`;
      } else {
        const numPart = rawBill.replace(/\D/g, '');
        formattedLastBillNo = `${locationCode}${(numPart || '0').padStart(8, '0')}`;
      }
    }

    // Next invoice number logic
    let formattedNextInvoiceNo = '';
    if (rawNextInvoiceNo) {
      const strVal = String(rawNextInvoiceNo).trim();
      if (strVal.startsWith(locationCode)) {
        const numPart = strVal.slice(locationCode.length).replace(/\D/g, '');
        formattedNextInvoiceNo = `${locationCode}${numPart.padStart(8, '0')}`;
      } else {
        const numPart = strVal.replace(/\D/g, '');
        formattedNextInvoiceNo = `${locationCode}${(numPart || '1').padStart(8, '0')}`;
      }
    }

    if (formattedLastBillNo) {
      if (!formattedNextInvoiceNo || formattedNextInvoiceNo === formattedLastBillNo) {
        const lastNum = parseInt(formattedLastBillNo.slice(locationCode.length).replace(/\D/g, ''), 10) || 0;
        formattedNextInvoiceNo = `${locationCode}${String(lastNum + 1).padStart(8, '0')}`;
      }
    } else if (!formattedNextInvoiceNo) {
      formattedNextInvoiceNo = `${locationCode}00000001`;
    }

    return res.status(200).json({
      success: true,
      data: {
        LocationCode: locationCode,
        TerminalCode: 'T1',
        NextInvoiceNo: formattedNextInvoiceNo,
        LastSalesMan: lastBill.SalesManName || lastBill.SalesManCode || '0',
        LastBillNo: formattedLastBillNo || lastBill.InvoiceNo || '0',
        LastBillAmount: lastBill.NetTotal !== undefined && lastBill.NetTotal !== null ? Number(lastBill.NetTotal).toFixed(2) : '0.00'
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ================= EXPORT PDF ENDPOINT =================
// POST /api/wholesalepos/export-pdf
router.post("/export-pdf", async (req, res) => {
  try {
    const { html, filename } = req.body;
    if (!html) {
      return res.status(400).json({ success: false, message: "HTML content is required for PDF export." });
    }

    const { convertHtmlToPdf } = require("../utils/htmlToPdf");
    const pdfBuffer = await convertHtmlToPdf(html);
    const downloadName = (filename || "Wholesale_Tax_Invoice.pdf").replace(/[^a-zA-Z0-9_\-\.]/g, "_");

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${downloadName}"`);
    res.setHeader("Content-Length", pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    console.error("Wholesale POS Export PDF Error:", err);
    return res.status(500).json({ success: false, message: "Failed to generate PDF: " + err.message });
  }
});

// ================= EXPORT EXCEL ENDPOINT =================
// POST /api/wholesalepos/export-excel
router.post("/export-excel", async (req, res) => {
  try {
    const { invoiceNo, isReprint } = req.body;
    const rawInvoiceNo = (invoiceNo || "").trim();
    if (!rawInvoiceNo) {
      return res.status(400).json({ success: false, message: "Invoice Number is required." });
    }

    const pool = await getPool(req);

    // Fetch Company Info
    const compRes = await pool.request().query("SELECT TOP 1 * FROM tblCompany");
    const compRow = compRes.recordset[0] || {};
    const companyName = (compRow.Name || "SMART").trim();
    const companyAddress = [compRow.Address1, compRow.Address2, compRow.City, compRow.Country].filter(Boolean).map(s => String(s).trim()).join(" ");

    // Fetch Header
    let headerRes = await pool.request()
      .input("InvoiceNo", sql.VarChar, rawInvoiceNo)
      .query(`
        SELECT TOP 1 
          h.*,
          c.CustomerName AS CustMasterName,
          c.Address1 AS CustAddress1,
          c.Address2 AS CustAddress2,
          c.Address3 AS CustAddress3,
          c.CustomerType AS CustType,
          c.NricNo AS CustNricNo,
          sm.SalesManName
        FROM tblSalesHeader h
        LEFT JOIN tblCustomer c ON RTRIM(h.CustomerCode) = RTRIM(c.CustomerCode)
        LEFT JOIN tblSalesMan sm ON RTRIM(h.SalesManCode) = RTRIM(sm.SalesManCode)
        WHERE RTRIM(h.InvoiceNo) = RTRIM(@InvoiceNo)
      `);

    if (!headerRes.recordset || headerRes.recordset.length === 0) {
      headerRes = await pool.request()
        .input("InvoiceNo", sql.VarChar, rawInvoiceNo)
        .query(`
          SELECT TOP 1 
            h.*,
            c.CustomerName AS CustMasterName,
            c.Address1 AS CustAddress1,
            c.Address2 AS CustAddress2,
            c.Address3 AS CustAddress3,
            c.CustomerType AS CustType,
            c.NricNo AS CustNricNo,
            sm.SalesManName
          FROM tblCreditSalesHeader h
          LEFT JOIN tblCustomer c ON RTRIM(h.CustomerCode) = RTRIM(c.CustomerCode)
          LEFT JOIN tblSalesMan sm ON RTRIM(h.SalesManCode) = RTRIM(sm.SalesManCode)
          WHERE RTRIM(h.InvoiceNo) = RTRIM(@InvoiceNo)
        `);
    }

    if (!headerRes.recordset || headerRes.recordset.length === 0) {
      return res.status(404).json({ success: false, message: `Wholesale Invoice No "${rawInvoiceNo}" not found.` });
    }

    const header = headerRes.recordset[0];

    let finalCustName = "";
    if (header.CustMasterName) {
      finalCustName = Array.isArray(header.CustMasterName) ? header.CustMasterName[0] : header.CustMasterName;
    } else if (header.CustomerName) {
      finalCustName = Array.isArray(header.CustomerName) ? header.CustomerName[0] : header.CustomerName;
    } else {
      finalCustName = header.CustomerCode || "CASH CUSTOMER";
    }

    const custAddress = [header.CustAddress1 || header.Address1, header.CustAddress2 || header.Address2, header.CustAddress3 || header.Address3].filter(Boolean).map(s => String(s).trim()).join(", ") || "-";

    // Fetch Items
    let itemsRes = await pool.request()
      .input("InvoiceNo", sql.VarChar, rawInvoiceNo)
      .query(`
        SELECT d.*
        FROM tblSalesDetail d
        WHERE RTRIM(d.InvoiceNo) = RTRIM(@InvoiceNo)
        ORDER BY d.SortCode ASC, d.InventoryCode ASC
      `);

    if (!itemsRes.recordset || itemsRes.recordset.length === 0) {
      itemsRes = await pool.request()
        .input("InvoiceNo", sql.VarChar, rawInvoiceNo)
        .query(`
          SELECT d.*
          FROM tblCreditSalesDetail d
          WHERE RTRIM(d.InvoiceNo) = RTRIM(@InvoiceNo)
          ORDER BY d.SortCode ASC, d.InventoryCode ASC
        `);
    }
    const items = itemsRes.recordset || [];

    // Daily Rates
    let rate999 = "-";
    let rate916 = "-";
    let rate835 = "-";
    try {
      const salesDate = header.InvoiceDate ? new Date(header.InvoiceDate) : new Date();
      const rateRes = await pool.request()
        .input("SalesDate", sql.DateTime, salesDate)
        .query(`
          SELECT ClassCode, ISNULL(Rate, 0.00) AS Rate
          FROM tblClassRate
          WHERE @SalesDate BETWEEN FromDate AND ToDate
          ORDER BY ClassCode
        `);
      for (const row of rateRes.recordset) {
        const code = (row.ClassCode || "").trim().toUpperCase();
        const rVal = parseFloat(row.Rate) || 0;
        const formatted = rVal.toFixed(2);
        if (code === "916" || code === "22K") rate916 = formatted;
        if (code === "999" || code === "24K" || code === "24K-999") rate999 = formatted;
        if (code === "SILVER" || code === "835") rate835 = formatted;
      }
    } catch (_) {}

    // Format Dates
    const rawDate = header.InvoiceDate || header.CreateDate;
    let invDateStr = "-";
    if (rawDate) {
      const d = new Date(rawDate);
      if (!isNaN(d.getTime())) {
        invDateStr = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
      }
    }
    const printTimeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

    // Build Excel Workbook
    const XLSX = require("xlsx");
    const wb = XLSX.utils.book_new();

    const reportTitle = "WHOLESALE POS";

    const rows = [];
    rows.push([companyName]);
    rows.push([companyAddress]);
    rows.push([]);
    rows.push([reportTitle]);
    rows.push([`Printed: ${invDateStr} ${printTimeStr}`]);
    rows.push([]);

    // Invoice & Customer Information
    rows.push(["INVOICE INFORMATION", "", "", "CUSTOMER & TRANSACTION DETAILS"]);
    rows.push(["Invoice No:", rawInvoiceNo, "", "Customer:", finalCustName]);
    rows.push(["Invoice Date:", invDateStr, "", "NRIC / ID:", (header.CustNricNo || header.CustomerNricNo || "-").trim()]);
    rows.push(["Location Code:", (header.LocationCode || "HQ").trim(), "", "Address:", custAddress]);
    rows.push(["Salesman:", (header.SalesManName || header.SalesManCode || "-").trim(), "", "Sales Type:", "Wholesale"]);
    rows.push([]);

    // Item Table
    rows.push([
      "#",
      "ITEM CODE",
      "DESCRIPTION",
      "PCS",
      "WEIGHT (G)",
      "RATE / G ($)",
      "SMC ($)",
      "AMOUNT ($)"
    ]);

    let sumPCS = 0;
    let sumWeight = 0;
    let sumSMC = 0;
    let sumAmount = 0;

    items.forEach((item, idx) => {
      const pcs = parseInt(item.PCS) || 1;
      const wt = parseFloat(item.Weight) || 0;
      const rate = parseFloat(item.Rate || item.DailyRate) || 0;
      const smc = parseFloat(item.SMC) || 0;
      const amt = parseFloat(item.NetAmount || item.TotalValue) || 0;

      sumPCS += pcs;
      sumWeight += wt;
      sumSMC += smc;
      sumAmount += amt;

      rows.push([
        idx + 1,
        (item.InventoryCode || "").trim(),
        (item.Description || "").trim(),
        pcs,
        Number(wt.toFixed(2)),
        Number(rate.toFixed(2)),
        Number(smc.toFixed(2)),
        Number(amt.toFixed(2))
      ]);
    });

    rows.push([]);

    // Terms & Totals
    const totalWeightVal = parseFloat(header.TotalWeight) || sumWeight;
    const totalPCSVal = parseInt(header.TotalPCS) || sumPCS;
    const totalSMCVal = parseFloat(header.TotalSMC) || sumSMC;
    const netDiscountVal = parseFloat(header.NetDiscount) || 0;
    const gstVal = parseFloat(header.GST) || 0;
    const netTotalVal = parseFloat(header.NetTotal) || parseFloat(header.TotalValue) || sumAmount;

    rows.push(["TERMS & REMARKS", "", "", "", "INVOICE TOTALS", ""]);
    rows.push(["Payment Type:", "Wholesale Credit Settlement", "", "", "Total PCS:", totalPCSVal]);
    if (header.Remarks && header.Remarks.trim()) {
      rows.push(["Remarks:", header.Remarks.trim(), "", "", "Total Weight (g):", Number(totalWeightVal.toFixed(2))]);
    } else {
      rows.push(["", "", "", "", "Total Weight (g):", Number(totalWeightVal.toFixed(2))]);
    }
    rows.push(["", "", "", "", "Total SMC:", Number(totalSMCVal.toFixed(2))]);
    if (netDiscountVal > 0) {
      rows.push(["", "", "", "", "Net Discount:", -Number(netDiscountVal.toFixed(2))]);
    }
    rows.push(["", "", "", "", "GST:", Number(gstVal.toFixed(2))]);
    rows.push(["", "", "", "", "NET TOTAL:", Number(netTotalVal.toFixed(2))]);
    rows.push([]);

    // Signatures
    rows.push(["PREPARED BY (STAFF)", "", "", "", "SUPPLIER / AUTHORIZED RECEIVER", ""]);
    rows.push(["Staff Name:", (header.SalesManName || header.SalesManCode || "SALES").trim(), "", "", "Receiver Name:", finalCustName]);
    rows.push(["Signature:", "______________________", "", "", "Signature:", "______________________"]);
    rows.push(["Date:", "______________________", "", "", "Date:", "______________________"]);
    rows.push([]);
    rows.push(["*** System Generated Report ***"]);
    rows.push(["Powered by Unipro SG"]);

    const ws = XLSX.utils.aoa_to_sheet(rows);

    // Set Column Widths
    ws["!cols"] = [
      { wch: 6 },
      { wch: 18 },
      { wch: 32 },
      { wch: 8 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 }
    ];

    XLSX.utils.book_append_sheet(wb, ws, "Wholesale Tax Invoice");

    const excelBuffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    const downloadName = `Wholesale_Tax_Invoice_${rawInvoiceNo.replace(/[^a-zA-Z0-9_\-]/g, "_")}.xlsx`;

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${downloadName}"`);
    res.setHeader("Content-Length", excelBuffer.length);
    return res.send(excelBuffer);
  } catch (err) {
    console.error("Wholesale POS Export Excel Error:", err);
    return res.status(500).json({ success: false, message: "Failed to generate Excel: " + err.message });
  }
});

module.exports = router;
