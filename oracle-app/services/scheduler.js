const cron = require('node-cron');
const oracledb = require('oracledb');
const logger = require('./logger');

class BackgroundScheduler {
  constructor() {
    this.pool = null;
    this.tasks = [];
  }

  start(pool) {
    this.pool = pool;
    logger.info('Initializing background job scheduler...');

    // 1. Generate sales summary every 15 minutes
    const salesSummaryJob = cron.schedule('*/15 * * * *', async () => {
      await this.generateSalesSummary();
    });
    this.tasks.push({ name: 'Sales Summary', job: salesSummaryJob });

    // 2. Gather database statistics every hour
    const statsJob = cron.schedule('0 * * * *', async () => {
      await this.gatherStatistics();
    });
    this.tasks.push({ name: 'Gather Statistics', job: statsJob });

    // 3. Clean up old audit logs every 2 hours
    const cleanupJob = cron.schedule('0 */2 * * *', async () => {
      await this.cleanupAuditLogs();
    });
    this.tasks.push({ name: 'Cleanup Audit Logs', job: cleanupJob });

    // 4. Update product stock levels every 10 minutes
    const inventoryJob = cron.schedule('*/10 * * * *', async () => {
      await this.checkInventoryLevels();
    });
    this.tasks.push({ name: 'Check Inventory', job: inventoryJob });

    // 5. Process pending orders every 5 minutes
    const orderProcessJob = cron.schedule('*/5 * * * *', async () => {
      await this.processPendingOrders();
    });
    this.tasks.push({ name: 'Process Pending Orders', job: orderProcessJob });

    // 6. Generate random customer activity every 2 minutes
    const activityJob = cron.schedule('*/2 * * * *', async () => {
      await this.generateCustomerActivity();
    });
    this.tasks.push({ name: 'Generate Customer Activity', job: activityJob });

    // 7. Run analytics queries every 8 minutes
    const analyticsJob = cron.schedule('*/8 * * * *', async () => {
      await this.runAnalyticsQueries();
    });
    this.tasks.push({ name: 'Analytics Queries', job: analyticsJob });

    // 8. Simulate batch operations every 20 minutes
    const batchJob = cron.schedule('*/20 * * * *', async () => {
      await this.runBatchOperations();
    });
    this.tasks.push({ name: 'Batch Operations', job: batchJob });

    // 9. Generate wait events every 3 minutes
    const waitEventsJob = cron.schedule('*/3 * * * *', async () => {
      await this.generateWaitEvents();
    });
    this.tasks.push({ name: 'Wait Events Generation', job: waitEventsJob });

    // 10. Generate execution plans every 4 minutes
    const execPlansJob = cron.schedule('*/4 * * * *', async () => {
      await this.generateExecutionPlans();
    });
    this.tasks.push({ name: 'Execution Plans', job: execPlansJob });

    // 11. Refresh materialized views every 30 minutes
    const mviewJob = cron.schedule('*/30 * * * *', async () => {
      await this.refreshMaterializedViews();
    });
    this.tasks.push({ name: 'Refresh MViews', job: mviewJob });

    logger.info(`Started ${this.tasks.length} background jobs`);
  }

  async generateSalesSummary() {
    let connection;
    try {
      logger.info('Running: Generate Sales Summary');
      connection = await this.pool.getConnection();
      
      await connection.execute(
        `BEGIN
           generate_sales_summary(TRUNC(SYSDATE));
         END;`,
        {},
        { autoCommit: true }
      );
      
      logger.info('Sales summary generated successfully');
    } catch (err) {
      logger.error('Error generating sales summary:', err);
    } finally {
      if (connection) await connection.close();
    }
  }

  async gatherStatistics() {
    let connection;
    try {
      logger.info('Running: Gather Database Statistics');
      connection = await this.pool.getConnection();
      
      await connection.execute(
        `BEGIN
           DBMS_STATS.GATHER_SCHEMA_STATS(
             ownname => 'APP_USER',
             estimate_percent => DBMS_STATS.AUTO_SAMPLE_SIZE,
             method_opt => 'FOR ALL COLUMNS SIZE AUTO',
             cascade => TRUE
           );
         END;`,
        {},
        { autoCommit: true }
      );
      
      logger.info('Database statistics gathered successfully');
    } catch (err) {
      logger.error('Error gathering statistics:', err);
    } finally {
      if (connection) await connection.close();
    }
  }

  async cleanupAuditLogs() {
    let connection;
    try {
      logger.info('Running: Cleanup Audit Logs');
      connection = await this.pool.getConnection();
      
      const result = await connection.execute(
        `DELETE FROM audit_log 
         WHERE changed_at < SYSDATE - 90`,
        {},
        { autoCommit: true }
      );
      
      logger.info(`Deleted ${result.rowsAffected} old audit log entries`);
    } catch (err) {
      logger.error('Error cleaning up audit logs:', err);
    } finally {
      if (connection) await connection.close();
    }
  }

  async checkInventoryLevels() {
    let connection;
    try {
      logger.info('Running: Check Inventory Levels');
      connection = await this.pool.getConnection();
      
      // Find products below reorder level
      const result = await connection.execute(
        `SELECT product_id, product_name, stock_quantity, reorder_level
         FROM products
         WHERE stock_quantity < reorder_level
         AND status = 'ACTIVE'`
      );
      
      // Simulate restocking
      for (const row of result.rows) {
        const productId = row[0];
        const reorderQty = Math.floor(Math.random() * 100) + 50;
        
        await connection.execute(
          `BEGIN
             update_inventory(:productId, :quantity, 'PURCHASE', 'Auto-restock');
           END;`,
          {
            productId,
            quantity: reorderQty
          }
        );
      }
      
      await connection.commit();
      logger.info(`Restocked ${result.rows.length} products`);
    } catch (err) {
      logger.error('Error checking inventory levels:', err);
    } finally {
      if (connection) await connection.close();
    }
  }

  async processPendingOrders() {
    let connection;
    try {
      logger.info('Running: Process Pending Orders');
      connection = await this.pool.getConnection();
      
      // Get pending orders
      const result = await connection.execute(
        `SELECT order_id FROM orders 
         WHERE status = 'PENDING' 
         AND order_date < SYSTIMESTAMP - INTERVAL '5' MINUTE
         FETCH FIRST 10 ROWS ONLY`
      );
      
      // Process each order
      for (const row of result.rows) {
        const orderId = row[0];
        
        await connection.execute(
          `BEGIN
             process_order(:orderId);
           END;`,
          { orderId }
        );
      }
      
      await connection.commit();
      logger.info(`Processed ${result.rows.length} pending orders`);
    } catch (err) {
      logger.error('Error processing pending orders:', err);
    } finally {
      if (connection) await connection.close();
    }
  }

  async generateCustomerActivity() {
    let connection;
    try {
      logger.info('Running: Generate Customer Activity');
      connection = await this.pool.getConnection();
      
      // Create 1-5 random orders
      const numOrders = Math.floor(Math.random() * 5) + 1;
      
      for (let i = 0; i < numOrders; i++) {
        // Get random customer
        const customerResult = await connection.execute(
          `SELECT customer_id FROM customers 
           WHERE status = 'ACTIVE' 
           AND ROWNUM = 1 
           ORDER BY DBMS_RANDOM.VALUE`
        );
        
        if (customerResult.rows.length === 0) continue;
        
        const customerId = customerResult.rows[0][0];
        let orderId;
        
        // Create order
        const orderResult = await connection.execute(
          `BEGIN
             create_order(:customerId, 'CREDIT_CARD', 'Auto-generated address', :orderId);
           END;`,
          {
            customerId,
            orderId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
          }
        );
        
        orderId = orderResult.outBinds.orderId;
        
        // Add 1-3 random products
        const numItems = Math.floor(Math.random() * 3) + 1;
        for (let j = 0; j < numItems; j++) {
          const productResult = await connection.execute(
            `SELECT product_id FROM products 
             WHERE status = 'ACTIVE' 
             AND stock_quantity > 5
             AND ROWNUM = 1 
             ORDER BY DBMS_RANDOM.VALUE`
          );
          
          if (productResult.rows.length > 0) {
            const productId = productResult.rows[0][0];
            const quantity = Math.floor(Math.random() * 3) + 1;
            
            try {
              await connection.execute(
                `BEGIN
                   add_order_item(:orderId, :productId, :quantity);
                 END;`,
                { orderId, productId, quantity }
              );
            } catch (err) {
              // Ignore insufficient stock errors
              if (!err.message.includes('Insufficient stock')) {
                throw err;
              }
            }
          }
        }
      }
      
      await connection.commit();
      logger.info(`Generated ${numOrders} customer orders`);
    } catch (err) {
      logger.error('Error generating customer activity:', err);
      if (connection) await connection.rollback();
    } finally {
      if (connection) await connection.close();
    }
  }

  async runAnalyticsQueries() {
    let connection;
    try {
      logger.info('Running: Analytics Queries');
      connection = await this.pool.getConnection();
      
      // Query 1: Product category performance
      await connection.execute(
        `SELECT 
           p.category,
           COUNT(DISTINCT p.product_id) as products,
           COUNT(DISTINCT oi.order_id) as orders,
           SUM(oi.quantity) as units_sold,
           SUM(oi.line_total) as revenue
         FROM products p
         LEFT JOIN order_items oi ON p.product_id = oi.product_id
         GROUP BY p.category`
      );
      
      // Query 2: Customer segmentation analysis
      await connection.execute(
        `SELECT 
           customer_segment,
           COUNT(*) as customers,
           AVG(total_purchases) as avg_purchases,
           AVG(credit_limit) as avg_credit_limit
         FROM customers
         WHERE status = 'ACTIVE'
         GROUP BY customer_segment`
      );
      
      // Query 3: Order status distribution
      await connection.execute(
        `SELECT 
           status,
           COUNT(*) as count,
           SUM(total_amount) as total_value
         FROM orders
         WHERE order_date >= SYSDATE - 30
         GROUP BY status`
      );
      
      logger.info('Analytics queries completed successfully');
    } catch (err) {
      logger.error('Error running analytics queries:', err);
    } finally {
      if (connection) await connection.close();
    }
  }

  async runBatchOperations() {
    let connection;
    try {
      logger.info('Running: Batch Operations');
      connection = await this.pool.getConnection();
      
      // Batch 1: Update customer segments based on purchases
      await connection.execute(
        `UPDATE customers c
         SET customer_segment = 
           CASE 
             WHEN c.total_purchases > 50000 THEN 'PREMIUM'
             WHEN c.total_purchases > 20000 THEN 'GOLD'
             ELSE 'STANDARD'
           END,
           updated_at = SYSTIMESTAMP
         WHERE c.status = 'ACTIVE'
         AND c.total_purchases IS NOT NULL`,
        {},
        { autoCommit: false }
      );
      
      // Batch 2: Archive old completed orders
      const archiveResult = await connection.execute(
        `UPDATE orders
         SET status = 'ARCHIVED'
         WHERE status = 'DELIVERED'
         AND delivered_date < SYSDATE - 180`,
        {},
        { autoCommit: false }
      );
      
      await connection.commit();
      logger.info(`Batch operations completed. Archived ${archiveResult.rowsAffected} orders`);
    } catch (err) {
      logger.error('Error running batch operations:', err);
      if (connection) await connection.rollback();
    } finally {
      if (connection) await connection.close();
    }
  }

  async generateWaitEvents() {
    let connection;
    try {
      logger.info('Running: Wait Events Generation');
      connection = await this.pool.getConnection();
      
      // Generate various wait events
      const waitGenerators = [
        'generate_full_table_scan',
        'generate_buffer_busy_waits',
        'generate_sort_activity',
        'generate_redo_activity'
      ];
      
      const generator = waitGenerators[Math.floor(Math.random() * waitGenerators.length)];
      
      await connection.execute(
        `BEGIN
           ${generator}();
         END;`
      );
      
      logger.info(`Wait events generated via ${generator}`);
    } catch (err) {
      logger.error('Error generating wait events:', err);
    } finally {
      if (connection) await connection.close();
    }
  }

  async generateExecutionPlans() {
    let connection;
    try {
      logger.info('Running: Execution Plans Generation');
      connection = await this.pool.getConnection();
      
      await connection.execute(
        `BEGIN
           generate_complex_execution_plans();
         END;`
      );
      
      logger.info('Execution plans generated successfully');
    } catch (err) {
      logger.error('Error generating execution plans:', err);
    } finally {
      if (connection) await connection.close();
    }
  }

  async refreshMaterializedViews() {
    let connection;
    try {
      logger.info('Running: Refresh Materialized Views');
      connection = await this.pool.getConnection();
      
      await connection.execute(
        `BEGIN
           refresh_materialized_views();
         END;`,
        {},
        { autoCommit: true }
      );
      
      logger.info('Materialized views refreshed successfully');
    } catch (err) {
      logger.error('Error refreshing materialized views:', err);
    } finally {
      if (connection) await connection.close();
    }
  }

  stop() {
    logger.info('Stopping background job scheduler...');
    this.tasks.forEach(task => {
      task.job.stop();
      logger.info(`Stopped: ${task.name}`);
    });
  }
}

module.exports = new BackgroundScheduler();
