const express = require("express");
const router = express.Router();

// GET all locations
router.get("/", async (req, res) => {
  try {
    const pool = req.pool;
    const result = await pool.request().query("SELECT * FROM tblLocation ORDER BY LocationCode ASC");
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    console.error("Fetch Locations Error:", err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

// POST insert new location
router.post("/", async (req, res) => {
  try {
    const pool = req.pool;
    const body = req.body;
    const request = pool.request();
    
    if (body.LocationCode) {
       const check = await pool.request()
          .input('LocationCode', body.LocationCode)
          .query("SELECT * FROM tblLocation WHERE LocationCode = @LocationCode");
       if (check.recordset.length > 0) {
          return res.status(400).json({ success: false, message: "Location Code already exists" });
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
    
    const query = `INSERT INTO tblLocation (${columns}) VALUES (${values})`;
    await request.query(query);
    
    res.json({ success: true, message: "Location created successfully" });
  } catch (err) {
    require('fs').writeFileSync('E:\\Gold\\smartgold\\backend\\sql_error.txt', err.message);
    console.error("Create Location Error:", err);
    res.status(500).json({ success: false, message: err.message, error: err.message });
  }
});

// PUT update location
router.put("/:id", async (req, res) => {
  try {
    const pool = req.pool;
    const { id } = req.params;
    const body = req.body;
    const request = pool.request();
    
    request.input('id', id);

    const check = await pool.request().input('id', id).query("SELECT * FROM tblLocation WHERE LocationCode = @id");
    if (check.recordset.length === 0) {
      return res.status(404).json({ success: false, message: "Location not found" });
    }
    
    const currentUser = req.headers['x-user-name'] || body.ModifyUser || null;
    const excludedFields = ['LocationCode', 'CreateUser', 'CreateDate', 'ModifyUser', 'ModifyDate'];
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
    const query = `UPDATE tblLocation SET ${setClauses} WHERE LocationCode = @id`;
    
    await request.query(query);
    res.json({ success: true, message: "Location updated successfully" });
  } catch (err) {
    console.error("Update Location Error:", err);
    res.status(500).json({ success: false, message: err.message, error: err.message });
  }
});

// DELETE location
router.delete("/:id", async (req, res) => {
  try {
    const pool = req.pool;
    const { id } = req.params;
    
    const request = pool.request();
    request.input('id', id);
    
    const result = await request.query("DELETE FROM tblLocation WHERE LocationCode = @id");
    
    if (result.rowsAffected[0] > 0) {
      res.json({ success: true, message: "Location deleted successfully" });
    } else {
      res.status(404).json({ success: false, message: "Location not found" });
    }
  } catch (err) {
    console.error("Delete Location Error:", err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

module.exports = router;
