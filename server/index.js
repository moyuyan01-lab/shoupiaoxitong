const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// 初始化数据库
const dbPath = path.join(__dirname, 'tickets.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  // 创建票种表，包含表演/场次信息
  db.run(`
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      event TEXT,            -- 表演/活动名称
      session TEXT,          -- 场次/时间段
      price REAL NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT,
      status TEXT NOT NULL DEFAULT 'unpaid',
      created_at TEXT NOT NULL,
      FOREIGN KEY(ticket_id) REFERENCES tickets(id)
    )
  `);

  // 如果没有任何票种，则插入一些默认数据（带表演和场次）
  db.get('SELECT COUNT(*) as count FROM tickets', (err, row) => {
    if (err) {
      console.error('初始化票种计数失败:', err);
      return;
    }
    if (row.count === 0) {
      const stmt = db.prepare(
        'INSERT INTO tickets (name, description, event, session, price, stock) VALUES (?, ?, ?, ?, ?, ?)'
      );
      // 示例：摇滚之夜，两场次
      stmt.run(
        '普通票',
        '站立区',
        '摇滚之夜',
        '2025-12-31 19:30 场',
        199,
        120
      );
      stmt.run(
        'VIP 区',
        '靠近舞台，含一杯饮品',
        '摇滚之夜',
        '2025-12-31 19:30 场',
        399,
        40
      );
      // 示例：跨年演唱会，下午场 / 晚场
      stmt.run(
        '下午场普通票',
        '入场时间 14:00',
        '跨年演唱会',
        '2026-01-01 14:00 场',
        259,
        150
      );
      stmt.run(
        '晚场普通票',
        '入场时间 20:00',
        '跨年演唱会',
        '2026-01-01 20:00 场',
        299,
        150
      );
      stmt.run(
        '晚场双人套票',
        '含 2 张晚场门票',
        '跨年演唱会',
        '2026-01-01 20:00 场',
        569,
        60
      );
      stmt.finalize();
      console.log('已插入默认票种数据');
    }
  });
});

// 获取所有票种
app.get('/api/tickets', (req, res) => {
  db.all('SELECT * FROM tickets', (err, rows) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: '获取票种失败' });
    }
    res.json(rows);
  });
});

// 创建/新增票种（简单管理员接口）
app.post('/api/tickets', (req, res) => {
  const { name, description, event, session, price, stock } = req.body;
  if (!name || !event || !session || price == null || stock == null) {
    return res.status(400).json({ message: '缺少必要字段' });
  }

  const stmt = db.prepare(
    'INSERT INTO tickets (name, description, event, session, price, stock) VALUES (?, ?, ?, ?, ?, ?)'
  );
  stmt.run(name, description || '', event, session, price, stock, function (err) {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: '创建票种失败' });
    }
    res.status(201).json({
      id: this.lastID,
      name,
      description: description || '',
      event,
      session,
      price,
      stock,
    });
  });
});

// 更新票种（例如库存或价格）
app.put('/api/tickets/:id', (req, res) => {
  const { id } = req.params;
  const { name, description, event, session, price, stock } = req.body;

  db.run(
    `
    UPDATE tickets
    SET name = COALESCE(?, name),
        description = COALESCE(?, description),
        event = COALESCE(?, event),
        session = COALESCE(?, session),
        price = COALESCE(?, price),
        stock = COALESCE(?, stock)
    WHERE id = ?
  `,
    [name, description, event, session, price, stock, id],
    function (err) {
      if (err) {
        console.error(err);
        return res.status(500).json({ message: '更新票种失败' });
      }
      if (this.changes === 0) {
        return res.status(404).json({ message: '票种不存在' });
      }
      res.json({ message: '更新成功' });
    }
  );
});

// 创建订单（下单）
app.post('/api/orders', (req, res) => {
  const { ticketId, quantity, customerName, customerPhone } = req.body;

  if (!ticketId || !quantity || !customerName) {
    return res.status(400).json({ message: '缺少必要字段' });
  }

  db.get('SELECT * FROM tickets WHERE id = ?', [ticketId], (err, ticket) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: '查询票种失败' });
    }
    if (!ticket) {
      return res.status(404).json({ message: '票种不存在' });
    }
    if (ticket.stock < quantity) {
      return res.status(400).json({ message: '库存不足' });
    }

    const createdAt = new Date().toISOString();

    db.run(
      'INSERT INTO orders (ticket_id, quantity, customer_name, customer_phone, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [ticketId, quantity, customerName, customerPhone || '', 'paid', createdAt],
      function (orderErr) {
        if (orderErr) {
          console.error(orderErr);
          return res.status(500).json({ message: '创建订单失败' });
        }

        // 扣减库存
        db.run(
          'UPDATE tickets SET stock = stock - ? WHERE id = ?',
          [quantity, ticketId],
          function (updateErr) {
            if (updateErr) {
              console.error(updateErr);
              return res.status(500).json({ message: '更新库存失败' });
            }

            res.status(201).json({
              id: this.lastID,
              ticketId,
              quantity,
              customerName,
              customerPhone: customerPhone || '',
              status: 'paid',
              createdAt,
            });
          }
        );
      }
    );
  });
});

// 获取订单列表（简单展示）
app.get('/api/orders', (req, res) => {
  db.all(
    `
    SELECT o.id, o.quantity, o.customer_name, o.customer_phone, o.status, o.created_at,
           t.name as ticket_name, t.price as ticket_price
    FROM orders o
    JOIN tickets t ON o.ticket_id = t.id
    ORDER BY o.created_at DESC
  `,
    (err, rows) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ message: '获取订单失败' });
      }
      res.json(rows);
    }
  );
});

app.listen(PORT, () => {
  console.log(`Ticket server is running on http://localhost:${PORT}`);
});


