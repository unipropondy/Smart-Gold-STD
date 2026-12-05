const express = require("express");
const router = express.Router();

// GET all terminals
router.get("/", async (req, res) => {
  try {
    const pool = req.pool;
    const result = await pool.request().query("SELECT * FROM tblTerminal ORDER BY TerminalCode ASC");
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    console.error("Fetch Terminals Error:", err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

// POST insert new terminal
router.post("/", async (req, res) => {
  try {
    const pool = req.pool;
    const body = req.body;
    const request = pool.request();
    
    if (body.TerminalCode) {
       const check = await pool.request()
          .input('TerminalCode', body.TerminalCode)
          .query("SELECT * FROM tblTerminal WHERE TerminalCode = @TerminalCode");
       if (check.recordset.length > 0) {
          return res.status(400).json({ success: false, message: "Terminal Code already exists" });
       }
    }

    const currentUser = req.headers['x-user-name'] || body.CreateUser || body.ModifyUser || null;
    const auditFields = ['CreateUser', 'CreateDate', 'ModifyUser', 'ModifyDate'];
    const fieldsToInsert = Object.keys(body).filter(k => !auditFields.includes(k) && body[k] !== undefined && body[k] !== '');
    
    fieldsToInsert.forEach(key => {
      request.input(key, body[key]);
    });
    request.input('CreateUser', currentUser);

    const columns = [...fieldsToInsert.map(k => `[${k}]`), '[CreateUser]', '[CreateDate]'].join(", ");
    const values = [...fieldsToInsert.map(k => `@${k}`), '@CreateUser', 'GETDATE()'].join(", ");
    
    const query = `INSERT INTO tblTerminal (${columns}) VALUES (${values})`;
    await request.query(query);
    
    res.json({ success: true, message: "Terminal created successfully" });
  } catch (err) {
    console.error("Create Terminal Error:", err);
    res.status(500).json({ success: false, message: err.message, error: err.message });
  }
});

// PUT update terminal
router.put("/:id", async (req, res) => {
  try {
    const pool = req.pool;
    const { id } = req.params;
    const body = req.body;
    const request = pool.request();
    
    request.input('id', id);

    const check = await pool.request().input('id', id).query("SELECT * FROM tblTerminal WHERE TerminalCode = @id");
    if (check.recordset.length === 0) {
      return res.status(404).json({ success: false, message: "Terminal not found" });
    }

    const currentUser = req.headers['x-user-name'] || body.ModifyUser || null;
    const excludedFields = ['TerminalCode', 'CreateUser', 'CreateDate', 'ModifyUser', 'ModifyDate'];
    const fieldsToUpdate = Object.keys(body).filter(k => !excludedFields.includes(k) && body[k] !== undefined);

    fieldsToUpdate.forEach(key => {
      request.input(key, body[key] === '' ? null : body[key]);
    });
    request.input('ModifyUser', currentUser);

    const setClauses = [
      ...fieldsToUpdate.map(k => `[${k}] = @${k}`),
      '[ModifyUser] = @ModifyUser',
      '[ModifyDate] = GETDATE()'
    ].join(", ");
    const query = `UPDATE tblTerminal SET ${setClauses} WHERE TerminalCode = @id`;
    
    await request.query(query);
    res.json({ success: true, message: "Terminal updated successfully" });
  } catch (err) {
    console.error("Update Terminal Error:", err);
    res.status(500).json({ success: false, message: err.message, error: err.message });
  }
});

// DELETE terminal
router.delete("/:id", async (req, res) => {
  try {
    const pool = req.pool;
    const { id } = req.params;
    
    const request = pool.request();
    request.input('id', id);
    
    const result = await request.query("DELETE FROM tblTerminal WHERE TerminalCode = @id");
    
    if (result.rowsAffected[0] > 0) {
      res.json({ success: true, message: "Terminal deleted successfully" });
    } else {
      res.status(404).json({ success: false, message: "Terminal not found" });
    }
  } catch (err) {
    console.error("Delete Terminal Error:", err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

module.exports = router;
