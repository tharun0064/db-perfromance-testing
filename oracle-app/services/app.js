// Load New Relic first
const newrelic = require('newrelic');
console.log('New Relic agent status:', newrelic.agent.config.agent_enabled);

const express = require('express');
const oracledb = require('oracledb');
const logger = require('./logger');
const scheduler = require('./scheduler');

// Oracle DB connection configuration
const dbConfig = {
  user: process.env.ORACLE_USER || 'app_user',
  password: process.env.ORACLE_PASSWORD || 'AppUser123',
  connectString: `${process.env.ORACLE_HOST || 'localhost'}:${process.env.ORACLE_PORT || '1521'}/${process.env.ORACLE_SERVICE || 'XEPDB1'}`,
  poolMin: 10,
  poolMax: 50,
  poolIncrement: 5,
  poolTimeout: 60,
  queueTimeout: 60000,
  enableStatistics: true
};

// Initialize Oracle connection pool
let pool;

async function initialize() {
  try {
    // Set Oracle client to use thick mode for better metrics
    oracledb.initOracleClient();
    
    // Create connection pool
    pool = await oracledb.createPool(dbConfig);
    logger.info('Oracle connection pool created successfully');
    logger.info(`Connected to: ${dbConfig.connectString}`);
    
    // Test connection
    const connection = await pool.getConnection();
    const result = await connection.execute('SELECT banner FROM v$version WHERE ROWNUM = 1');
    logger.info(`Oracle version: ${result.rows[0][0]}`);
    await connection.close();
    
  } catch (err) {
    logger.error('Error initializing Oracle connection pool:', err);
    process.exit(1);
  }
}

// Request logger middleware
const requestLogger = (req, res, next) => {
  const startTime = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    logger.info(`${req.method} ${req.originalUrl} - Status: ${res.statusCode} - ${duration}ms`);
  });
  
  next();
};

// Create Express app
const app = express();
app.use(express.json());
app.use(requestLogger);

// Health check endpoint
app.get('/health', async (req, res) => {
  try {
    const connection = await pool.getConnection();
    await connection.execute('SELECT 1 FROM DUAL');
    await connection.close();
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    logger.error('Health check failed:', err);
    res.status(503).json({ status: 'error', message: 'Database unavailable' });
  }
});

// 1. Customer search - Full table scan simulation
app.get('/api/customers/search', async (req, res) => {
  newrelic.setTransactionName('customer-search');
  let connection;
  
  try {
    connection = await pool.getConnection();
    const { email, segment, status } = req.query;
    
    let query = `
      SELECT c.*, 
             COUNT(o.order_id) as total_orders,
             NVL(SUM(o.total_amount), 0) as total_spent
      FROM customers c
      LEFT JOIN orders o ON c.customer_id = o.customer_id
      WHERE 1=1
    `;
    const binds = {};
    
    if (email) {
      query += ` AND c.email LIKE :email`;
      binds.email = `%${email}%`;
    }
    if (segment) {
      query += ` AND c.customer_segment = :segment`;
      binds.segment = segment;
    }
    if (status) {
      query += ` AND c.status = :status`;
      binds.status = status;
    }
    
    query += ` GROUP BY c.customer_id, c.first_name, c.last_name, c.email, 
               c.phone, c.address, c.city, c.state, c.country, c.postal_code,
               c.registration_date, c.status, c.credit_limit, c.total_purchases,
               c.last_purchase_date, c.customer_segment, c.created_at, c.updated_at
               ORDER BY c.customer_id
               FETCH FIRST 100 ROWS ONLY`;
    
    const result = await connection.execute(query, binds);
    
    res.json({
      status: 'success',
      count: result.rows.length,
      data: result.rows
    });
    
  } catch (err) {
    logger.error('Customer search error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (err) {
        logger.error('Error closing connection:', err);
      }
    }
  }
});

// 2. Create new customer - Stored procedure call
app.post('/api/customers', async (req, res) => {
  newrelic.setTransactionName('create-customer');
  let connection;
  
  try {
    connection = await pool.getConnection();
    const { firstName, lastName, email, phone, address, city, state, country, postalCode, creditLimit } = req.body;
    
    const result = await connection.execute(
      `BEGIN
         add_customer(
           :firstName, :lastName, :email, :phone,
           :address, :city, :state, :country, :postalCode,
           :creditLimit, :customerId
         );
       END;`,
      {
        firstName,
        lastName,
        email,
        phone,
        address,
        city,
        state,
        country,
        postalCode,
        creditLimit: creditLimit || 5000,
        customerId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
      },
      { autoCommit: true }
    );
    
    logger.info(`Created customer: ${result.outBinds.customerId}`);
    
    res.status(201).json({
      status: 'success',
      customerId: result.outBinds.customerId
    });
    
  } catch (err) {
    logger.error('Create customer error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 3. Complex analytics query - Sales report
app.get('/api/reports/sales', async (req, res) => {
  newrelic.setTransactionName('sales-report');
  let connection;
  
  try {
    connection = await pool.getConnection();
    
    const query = `
      SELECT 
        TO_CHAR(o.order_date, 'YYYY-MM-DD') as order_day,
        COUNT(DISTINCT o.order_id) as total_orders,
        COUNT(DISTINCT o.customer_id) as unique_customers,
        SUM(o.total_amount) as total_revenue,
        AVG(o.total_amount) as avg_order_value,
        MAX(o.total_amount) as max_order_value,
        MIN(o.total_amount) as min_order_value,
        COUNT(CASE WHEN o.status = 'COMPLETED' THEN 1 END) as completed_orders,
        COUNT(CASE WHEN o.status = 'PENDING' THEN 1 END) as pending_orders
      FROM orders o
      WHERE o.order_date >= SYSDATE - 30
      GROUP BY TO_CHAR(o.order_date, 'YYYY-MM-DD')
      ORDER BY order_day DESC
    `;
    
    const result = await connection.execute(query);
    
    res.json({
      status: 'success',
      data: result.rows
    });
    
  } catch (err) {
    logger.error('Sales report error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 4. Create order with multiple items - Transaction test
app.post('/api/orders', async (req, res) => {
  newrelic.setTransactionName('create-order');
  let connection;
  
  try {
    connection = await pool.getConnection();
    const { customerId, items, paymentMethod, shippingAddress } = req.body;
    
    // Start transaction
    let orderId;
    
    // Create order using stored procedure
    const orderResult = await connection.execute(
      `BEGIN
         create_order(:customerId, :paymentMethod, :shippingAddress, :orderId);
       END;`,
      {
        customerId,
        paymentMethod: paymentMethod || 'CREDIT_CARD',
        shippingAddress,
        orderId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
      }
    );
    
    orderId = orderResult.outBinds.orderId;
    
    // Add order items
    for (const item of items) {
      await connection.execute(
        `BEGIN
           add_order_item(:orderId, :productId, :quantity);
         END;`,
        {
          orderId,
          productId: item.productId,
          quantity: item.quantity
        }
      );
    }
    
    // Process order
    await connection.execute(
      `BEGIN
         process_order(:orderId);
       END;`,
      { orderId }
    );
    
    await connection.commit();
    
    logger.info(`Created order: ${orderId} with ${items.length} items`);
    
    res.status(201).json({
      status: 'success',
      orderId
    });
    
  } catch (err) {
    logger.error('Create order error:', err);
    newrelic.noticeError(err);
    if (connection) {
      await connection.rollback();
    }
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 5. Product inventory check - Index scan
app.get('/api/products/low-stock', async (req, res) => {
  newrelic.setTransactionName('low-stock-products');
  let connection;
  
  try {
    connection = await pool.getConnection();
    
    const query = `
      SELECT p.*, 
             NVL(
               (SELECT SUM(quantity) 
                FROM order_items oi 
                WHERE oi.product_id = p.product_id 
                AND oi.created_at >= SYSDATE - 30), 0
             ) as units_sold_30d
      FROM products p
      WHERE p.stock_quantity < p.reorder_level
      AND p.status = 'ACTIVE'
      ORDER BY (p.reorder_level - p.stock_quantity) DESC
    `;
    
    const result = await connection.execute(query);
    
    res.json({
      status: 'success',
      count: result.rows.length,
      data: result.rows
    });
    
  } catch (err) {
    logger.error('Low stock query error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 6. Update product inventory
app.put('/api/products/:id/inventory', async (req, res) => {
  newrelic.setTransactionName('update-inventory');
  let connection;
  
  try {
    connection = await pool.getConnection();
    const { id } = req.params;
    const { quantity, transactionType, notes } = req.body;
    
    await connection.execute(
      `BEGIN
         update_inventory(:productId, :quantity, :transactionType, :notes);
       END;`,
      {
        productId: id,
        quantity,
        transactionType: transactionType || 'ADJUSTMENT',
        notes: notes || null
      },
      { autoCommit: true }
    );
    
    logger.info(`Updated inventory for product ${id}: ${quantity}`);
    
    res.json({ status: 'success' });
    
  } catch (err) {
    logger.error('Update inventory error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 7. Customer lifetime value - Function call
app.get('/api/customers/:id/ltv', async (req, res) => {
  newrelic.setTransactionName('customer-ltv');
  let connection;
  
  try {
    connection = await pool.getConnection();
    const { id } = req.params;
    
    const result = await connection.execute(
      `SELECT get_customer_ltv(:customerId) as ltv FROM DUAL`,
      { customerId: id }
    );
    
    res.json({
      status: 'success',
      customerId: id,
      ltv: result.rows[0][0]
    });
    
  } catch (err) {
    logger.error('Customer LTV error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 8. Top customers report - Complex aggregation
app.get('/api/reports/top-customers', async (req, res) => {
  newrelic.setTransactionName('top-customers-report');
  let connection;
  
  try {
    connection = await pool.getConnection();
    
    const query = `
      SELECT 
        c.customer_id,
        c.first_name || ' ' || c.last_name as customer_name,
        c.email,
        c.customer_segment,
        COUNT(o.order_id) as total_orders,
        SUM(o.total_amount) as total_spent,
        AVG(o.total_amount) as avg_order_value,
        MAX(o.order_date) as last_order_date,
        DENSE_RANK() OVER (ORDER BY SUM(o.total_amount) DESC) as revenue_rank
      FROM customers c
      INNER JOIN orders o ON c.customer_id = o.customer_id
      WHERE o.status IN ('COMPLETED', 'DELIVERED', 'SHIPPED')
      AND o.order_date >= SYSDATE - 90
      GROUP BY c.customer_id, c.first_name, c.last_name, c.email, c.customer_segment
      HAVING SUM(o.total_amount) > 1000
      ORDER BY total_spent DESC
      FETCH FIRST 50 ROWS ONLY
    `;
    
    const result = await connection.execute(query);
    
    res.json({
      status: 'success',
      data: result.rows
    });
    
  } catch (err) {
    logger.error('Top customers report error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 9. Slow query - Intentional performance issue
app.get('/api/analytics/product-performance', async (req, res) => {
  newrelic.setTransactionName('product-performance-analytics');
  let connection;
  
  try {
    connection = await pool.getConnection();
    
    const query = `
      SELECT 
        p.product_id,
        p.product_name,
        p.category,
        p.stock_quantity,
        (SELECT COUNT(*) FROM order_items oi WHERE oi.product_id = p.product_id) as times_ordered,
        (SELECT SUM(oi.quantity) FROM order_items oi WHERE oi.product_id = p.product_id) as total_quantity_sold,
        (SELECT SUM(oi.line_total) FROM order_items oi WHERE oi.product_id = p.product_id) as total_revenue,
        (SELECT MAX(o.order_date) FROM orders o 
         JOIN order_items oi ON o.order_id = oi.order_id 
         WHERE oi.product_id = p.product_id) as last_sold_date,
        (SELECT COUNT(DISTINCT it.transaction_id) 
         FROM inventory_transactions it 
         WHERE it.product_id = p.product_id) as inventory_transactions
      FROM products p
      WHERE p.status = 'ACTIVE'
      ORDER BY p.product_id
    `;
    
    const result = await connection.execute(query);
    
    res.json({
      status: 'success',
      count: result.rows.length,
      data: result.rows
    });
    
  } catch (err) {
    logger.error('Product performance analytics error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 10. Batch update - Lock contention simulation
app.post('/api/batch/update-prices', async (req, res) => {
  newrelic.setTransactionName('batch-price-update');
  let connection;
  
  try {
    connection = await pool.getConnection();
    const { category, percentIncrease } = req.body;
    
    const result = await connection.execute(
      `UPDATE products 
       SET unit_price = unit_price * (1 + :percent / 100),
           updated_at = SYSTIMESTAMP
       WHERE category = :category
       AND status = 'ACTIVE'`,
      {
        percent: percentIncrease || 5,
        category
      },
      { autoCommit: true }
    );
    
    logger.info(`Updated prices for ${result.rowsAffected} products in category ${category}`);
    
    res.json({
      status: 'success',
      rowsAffected: result.rowsAffected
    });
    
  } catch (err) {
    logger.error('Batch price update error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 11. Connection pool stats
app.get('/api/pool/stats', async (req, res) => {
  try {
    const stats = pool.getStatistics();
    res.json({
      status: 'success',
      poolStats: stats
    });
  } catch (err) {
    logger.error('Pool stats error:', err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 12. Generate full table scan - Stimulates disk I/O and wait events
app.post('/api/workload/full-table-scan', async (req, res) => {
  newrelic.setTransactionName('full-table-scan-workload');
  let connection;
  
  try {
    connection = await pool.getConnection();
    
    await connection.execute(
      `BEGIN
         generate_full_table_scan();
       END;`
    );
    
    logger.info('Full table scan workload executed');
    res.json({ status: 'success' });
    
  } catch (err) {
    logger.error('Full table scan error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 13. Generate TX locks - Row-level locking
app.post('/api/workload/tx-locks', async (req, res) => {
  newrelic.setTransactionName('tx-locks-workload');
  let connection;
  
  try {
    connection = await pool.getConnection();
    
    await connection.execute(
      `BEGIN
         generate_tx_locks();
       END;`
    );
    
    logger.info('TX locks workload executed');
    res.json({ status: 'success' });
    
  } catch (err) {
    logger.error('TX locks error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 14. Generate TM locks - Table-level locking
app.post('/api/workload/tm-locks', async (req, res) => {
  newrelic.setTransactionName('tm-locks-workload');
  let connection;
  
  try {
    connection = await pool.getConnection();
    
    await connection.execute(
      `BEGIN
         generate_tm_locks();
       END;`
    );
    
    logger.info('TM locks workload executed');
    res.json({ status: 'success' });
    
  } catch (err) {
    logger.error('TM locks error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 15. Generate high parse count - Library cache activity
app.post('/api/workload/parse-load', async (req, res) => {
  newrelic.setTransactionName('parse-load-workload');
  let connection;
  
  try {
    connection = await pool.getConnection();
    
    await connection.execute(
      `BEGIN
         generate_parse_load();
       END;`
    );
    
    logger.info('Parse load workload executed');
    res.json({ status: 'success' });
    
  } catch (err) {
    logger.error('Parse load error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 16. Generate redo activity - Log file waits
app.post('/api/workload/redo-activity', async (req, res) => {
  newrelic.setTransactionName('redo-activity-workload');
  let connection;
  
  try {
    connection = await pool.getConnection();
    
    await connection.execute(
      `BEGIN
         generate_redo_activity();
       END;`
    );
    
    logger.info('Redo activity workload executed');
    res.json({ status: 'success' });
    
  } catch (err) {
    logger.error('Redo activity error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 17. Generate buffer busy waits - Hot block contention
app.post('/api/workload/buffer-busy-waits', async (req, res) => {
  newrelic.setTransactionName('buffer-busy-waits-workload');
  let connection;
  
  try {
    connection = await pool.getConnection();
    
    await connection.execute(
      `BEGIN
         generate_buffer_busy_waits();
       END;`
    );
    
    logger.info('Buffer busy waits workload executed');
    res.json({ status: 'success' });
    
  } catch (err) {
    logger.error('Buffer busy waits error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 18. Generate sort activity - Memory and disk sorts
app.post('/api/workload/sort-activity', async (req, res) => {
  newrelic.setTransactionName('sort-activity-workload');
  let connection;
  
  try {
    connection = await pool.getConnection();
    
    await connection.execute(
      `BEGIN
         generate_sort_activity();
       END;`
    );
    
    logger.info('Sort activity workload executed');
    res.json({ status: 'success' });
    
  } catch (err) {
    logger.error('Sort activity error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 19. Generate complex execution plans
app.post('/api/workload/execution-plans', async (req, res) => {
  newrelic.setTransactionName('execution-plans-workload');
  let connection;
  
  try {
    connection = await pool.getConnection();
    
    await connection.execute(
      `BEGIN
         generate_complex_execution_plans();
       END;`
    );
    
    logger.info('Execution plans workload executed');
    res.json({ status: 'success' });
    
  } catch (err) {
    logger.error('Execution plans error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// 20. Refresh materialized view - DML and lock activity
app.post('/api/workload/refresh-mviews', async (req, res) => {
  newrelic.setTransactionName('refresh-mviews-workload');
  let connection;
  
  try {
    connection = await pool.getConnection();
    
    await connection.execute(
      `BEGIN
         refresh_materialized_views();
       END;`
    );
    
    logger.info('Materialized view refresh executed');
    res.json({ status: 'success' });
    
  } catch (err) {
    logger.error('MView refresh error:', err);
    newrelic.noticeError(err);
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});

// Start server
async function start() {
  await initialize();
  
  // Start background scheduler if enabled
  if (process.env.RUN_SCHEDULER === 'true') {
    logger.info('Starting background job scheduler...');
    scheduler.start(pool);
  }
  
  const PORT = process.env.APP_PORT || 3000;
  app.listen(PORT, () => {
    logger.info(`Oracle production app listening on port ${PORT}`);
  });
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, closing Oracle connection pool...');
  try {
    await pool.close(10);
    logger.info('Oracle connection pool closed');
    process.exit(0);
  } catch (err) {
    logger.error('Error closing pool:', err);
    process.exit(1);
  }
});

// Handle errors
process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled rejection at:', promise, 'reason:', reason);
});

start().catch(err => {
  logger.error('Failed to start application:', err);
  process.exit(1);
});
