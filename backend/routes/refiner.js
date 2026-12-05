const express = require("express");
const router = express.Router();
const { sql } = require("../db");

// Helper to ensure table exists
async function ensureTableExists(pool) {
  const checkTableQuery = `
    IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='tblRefiner' AND xtype='U')
    BEGIN
        CREATE TABLE tblRefiner (
            RefinerCode VARCHAR(50) PRIMARY KEY,
            RefinerName VARCHAR(100),
            Type VARCHAR(50),
            CreateUser VARCHAR(50) DEFAULT 'sys',
            CreateDate DATETIME DEFAULT GETDATE(),
            ModifyUser VARCHAR(50) DEFAULT 'sys',
            ModifyDate DATETIME DEFAULT GETDATE()
        )
    END
  `;
  try {
    await pool.request().query(checkTableQuery);
  } catch (err) {
    console.error("Error ensuring tblRefiner exists:", err);
  }
}

// GET all refiners
router.get("/", async (req, res) => {
  try {
    const pool = req.pool;
    await ensureTableExists(pool);

    const result = await pool.request().query("SELECT * FROM tblRefiner ORDER BY RefinerCode ASC");
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    console.error("Fetch Refiner Error:", err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

// POST insert new refiner
router.post("/", async (req, res) => {
  try {
    const pool = req.pool;
    await ensureTableExists(pool);
    const { RefinerCode, RefinerName, Type } = req.body;

    const trimmedCode = (RefinerCode || '').trim();
    const trimmedName = (RefinerName || '').trim();
    const trimmedType = (Type || '').trim();

    if (!trimmedCode) {
      return res.status(400).json({ success: false, message: "Please enter Refiner Code !" });
    }

    if (!trimmedName) {
      return res.status(400).json({ success: false, message: "Please enter Refiner Name !" });
    }

    if (!trimmedType) {
      return res.status(400).json({ success: false, message: "Please enter Type !" });
    }

    // Check if exists
    const checkResult = await pool.request()
      .input('RefinerCode', sql.VarChar, trimmedCode)
      .query("SELECT RefinerCode FROM tblRefiner WHERE RefinerCode = @RefinerCode");
    
    if (checkResult.recordset.length > 0) {
      return res.status(400).json({ success: false, message: "RefinerCode already exists." });
    }

    const currentUser = req.headers['x-user-name'] || req.body?.CreateUser || req.body?.ModifyUser || null;
    const insertQuery = `
      INSERT INTO tblRefiner (
        RefinerCode, RefinerName, Type,
        CreateUser, CreateDate
      ) VALUES (
        @RefinerCode, @RefinerName, @Type,
        @CreateUser, GETDATE()
      )
    `;

    await pool.request()
      .input('RefinerCode', sql.VarChar, trimmedCode.substring(0, 50))
      .input('RefinerName', sql.VarChar, trimmedName ? trimmedName.substring(0, 100) : '')
      .input('Type', sql.VarChar, trimmedType ? trimmedType.substring(0, 50) : '')
      .input('CreateUser', sql.VarChar, currentUser ? String(currentUser).substring(0, 50) : null)
      .query(insertQuery);

    res.json({ success: true, message: "Saved Successfully!" });
  } catch (err) {
    console.error("Insert Refiner Error:", err);
    res.status(500).json({ success: false, message: "Error in Save/Update !", error: err.message });
  }
});

// PUT update refiner
router.put("/", async (req, res) => {
  try {
    const pool = req.pool;
    const { RefinerCode, RefinerName, Type } = req.body;
    
    const trimmedCode = (RefinerCode || '').trim();
    const trimmedName = (RefinerName || '').trim();
    const trimmedType = (Type || '').trim();

    if (!trimmedCode) {
      return res.status(400).json({ success: false, message: "Please enter Refiner Code !" });
    }

    if (!trimmedName) {
      return res.status(400).json({ success: false, message: "Please enter Refiner Name !" });
    }

    if (!trimmedType) {
      return res.status(400).json({ success: false, message: "Please enter Type !" });
    }

    const currentUser = req.headers['x-user-name'] || req.body?.ModifyUser || null;
    const updateQuery = `
      UPDATE tblRefiner SET 
        RefinerName = @RefinerName,
        Type = @Type,
        ModifyUser = @ModifyUser,
        ModifyDate = GETDATE()
      WHERE RefinerCode = @RefinerCode
    `;

    const result = await pool.request()
      .input('RefinerCode', sql.VarChar, trimmedCode)
      .input('RefinerName', sql.VarChar, trimmedName ? trimmedName.substring(0, 100) : '')
      .input('Type', sql.VarChar, trimmedType ? trimmedType.substring(0, 50) : '')
      .input('ModifyUser', sql.VarChar, currentUser ? String(currentUser).substring(0, 50) : null)
      .query(updateQuery);

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ success: false, message: "No such user!" });
    }

    res.json({ success: true, message: "Saved Successfully!" });
  } catch (err) {
    console.error("Update Refiner Error:", err);
    res.status(500).json({ success: false, message: "Error in Save/Update !", error: err.message });
  }
});

// DELETE refiner
router.delete("/", async (req, res) => {
  try {
    const pool = req.pool;
    const { id } = req.query; // Use query param for DELETE
    console.log(`[DELETE] Refiner Code requested: '${id}'`);

    const deleteQuery = "DELETE FROM tblRefiner WHERE RefinerCode = @RefinerCode";
    const result = await pool.request()
      .input('RefinerCode', sql.VarChar, id)
      .query(deleteQuery);

    console.log(`[DELETE] rowsAffected:`, result.rowsAffected);
    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ success: false, message: "Refiner not found." });
    }

    res.json({ success: true, message: "Refiner deleted successfully." });
  } catch (err) {
    console.error("Delete Refiner Error:", err);
    res.status(500).json({ success: false, message: "Failed to delete refiner", error: err.message });
  }
});

module.exports = router;
