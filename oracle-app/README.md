# Oracle Database Performance Testing

Production-like Oracle Database load testing setup for New Relic Oracle DB receiver validation. This setup creates comprehensive workloads that simulate real production environments with CDB/PDB architecture.

## Architecture Overview

This setup includes:
- **Oracle Database XE 21c** with Container Database (CDB) and Pluggable Database (PDB)
- **Production-like Application** with Node.js + Express + oracledb driver
- **Continuous Load Testing** using K6 with multiple scenarios
- **Background Job Scheduler** for cron-like operations
- **Comprehensive Metrics Generation** to test all Oracle receiver metrics

## What Gets Tested

### Database Metrics Coverage

The workload is designed to generate metrics for:

#### Connection & Session Metrics
- Active sessions
- Connection pool statistics
- Blocking sessions
- Session waits and wait events

#### Performance Metrics
- SQL execution times
- Transaction rates
- Commit/rollback rates
- Parse counts (hard and soft)
- Physical and logical reads

#### Storage Metrics
- Tablespace usage
- Datafile I/O statistics
- Redo log activity
- Temporary space usage

#### Instance Metrics
- CPU usage
- Memory (SGA, PGA) utilization
- Cache hit ratios (buffer cache, library cache, dictionary cache)
- Process counts

#### PDB-Specific Metrics
- PDB resource usage
- PDB state and open mode
- Cross-container operations

#### Query Performance
- Slow queries
- Full table scans
- Index usage
- Join operations
- Execution plans

#### Transaction Metrics
- Transaction volume
- Lock contention
- Deadlocks (simulated)
- Row-level locking

#### Background Operations
- Statistics gathering
- Audit log management
- Batch processing
- Inventory updates

## Prerequisites

- Docker and Docker Compose
- At least 6GB of available RAM
- 20GB of free disk space
- New Relic account and license key (optional for local testing)

## Setup Instructions

### 1. Navigate to the Oracle App Directory

```bash
cd oracle-app/
```

### 2. Configure Environment Variables

Create a `.env` file from the example:

```bash
cp .env.example .env
```

Edit `.env` and add your New Relic license key:

```env
NEW_RELIC_LICENSE_KEY=your_actual_license_key_here
```

### 3. Start the Environment

```bash
docker-compose up --build
```

This will:
1. Pull and start Oracle Database XE 21c
2. Initialize the CDB and PDB
3. Create production-like schema with tables, indexes, stored procedures
4. Seed initial data (500 customers, 100 products, 1000 orders)
5. Start the Node.js application
6. Start the background job scheduler
7. Begin K6 load testing

### 4. Monitor the Load

The setup will automatically:
- Generate continuous OLTP transactions (50-100 concurrent users)
- Run analytics queries (5-10 concurrent users)
- Execute background batch operations (3-5 concurrent operations)
- Create orders, customers, and inventory updates
- Run scheduled jobs (stats gathering, summaries, cleanups)

## Services Overview

### Oracle Database (oracle-db)
- **Port**: 1521 (database), 5500 (Enterprise Manager)
- **CDB Service**: XE
- **PDB Service**: XEPDB1
- **SYS Password**: OraclePassword123
- **App User**: app_user/AppUser123

### Oracle Application (oracle-app)
- **Port**: 3000
- **Endpoints**: See API Documentation below
- **Features**: New Relic APM instrumentation, connection pooling

### Scheduler (oracle-scheduler)
- **Purpose**: Background jobs and cron-like operations
- **Jobs**: 8 scheduled tasks running at various intervals

### K6 Load Generator (k6)
- **Scenarios**: 3 parallel workload scenarios
- **Duration**: ~90 minutes continuous load
- **VUs**: Up to 100 virtual users

## API Endpoints

### Customer Operations
- `GET /api/customers/search` - Search customers (with filters)
- `POST /api/customers` - Create new customer
- `GET /api/customers/:id/ltv` - Get customer lifetime value

### Order Operations
- `POST /api/orders` - Create order with items (transaction test)
- `GET /api/reports/sales` - Sales analytics report

### Product Operations
- `GET /api/products/low-stock` - Find low stock products
- `PUT /api/products/:id/inventory` - Update inventory

### Analytics & Reports
- `GET /api/reports/top-customers` - Top customers by revenue
- `GET /api/analytics/product-performance` - Product performance analysis

### Batch Operations
- `POST /api/batch/update-prices` - Bulk price updates

### Monitoring
- `GET /health` - Health check
- `GET /api/pool/stats` - Connection pool statistics

## Background Jobs Schedule

The scheduler runs these jobs automatically:

1. **Sales Summary** (every hour) - Generates daily sales summaries
2. **Gather Statistics** (every 4 hours) - Oracle DBMS_STATS collection
3. **Cleanup Audit Logs** (daily at 2 AM) - Removes logs older than 90 days
4. **Check Inventory** (every 30 minutes) - Auto-restocks low inventory
5. **Process Pending Orders** (every 15 minutes) - Processes pending orders
6. **Generate Customer Activity** (every 5 minutes) - Creates random orders
7. **Analytics Queries** (every 20 minutes) - Runs analytical queries
8. **Batch Operations** (every hour) - Updates segments, archives orders

## Database Schema

### Tables
- `customers` - Customer information with segments
- `products` - Product catalog with inventory
- `orders` - Order headers with status tracking
- `order_items` - Order line items
- `inventory_transactions` - Inventory movement log
- `audit_log` - Audit trail with triggers
- `sales_summary` - Pre-aggregated sales data

### Stored Procedures
- `add_customer` - Creates new customer
- `create_order` - Creates order header
- `add_order_item` - Adds items to order
- `process_order` - Processes order (updates status, customer stats)
- `update_inventory` - Updates product inventory
- `generate_sales_summary` - Creates daily sales summary

### Functions
- `get_customer_ltv` - Calculates customer lifetime value

## Load Testing Scenarios

### Scenario 1: OLTP Workload (90 minutes)
- Simulates typical transaction processing
- 50-100 concurrent users
- Operations: customer search, order creation, inventory updates
- Think time: 1-3 seconds

### Scenario 2: Analytics Workload (90 minutes)
- Simulates reporting and business intelligence
- 5-10 concurrent users
- Heavy queries: sales reports, customer analytics, product performance
- Think time: 5-10 seconds

### Scenario 3: Background Operations (90 minutes)
- Simulates batch processing
- 3-5 concurrent operations
- Tasks: batch updates, data exports, maintenance
- Think time: 10-30 seconds

## Metrics Generated

This setup generates data for all major Oracle metrics categories:

✅ **Session Metrics**: Active sessions, blocking sessions, wait events  
✅ **SQL Performance**: Execution times, parse counts, full scans  
✅ **Transaction Metrics**: Commits, rollbacks, transaction rates  
✅ **Memory Metrics**: SGA, PGA, buffer cache, shared pool  
✅ **I/O Metrics**: Physical/logical reads, redo generation  
✅ **Tablespace Metrics**: Space usage, growth, fragmentation  
✅ **Lock Metrics**: Row locks, table locks, deadlocks  
✅ **PDB Metrics**: PDB-specific resource usage and states  
✅ **Connection Pool**: Pool statistics, wait times  
✅ **Query Analytics**: Slow queries, execution plans  

## Monitoring & Validation

### Check Application Health
```bash
curl http://localhost:3000/health
```

### View Connection Pool Stats
```bash
curl http://localhost:3000/api/pool/stats
```

### Monitor Container Logs
```bash
# Application logs
docker logs -f oracle-app

# Database logs
docker logs -f oracle-xe

# Scheduler logs
docker logs -f oracle-scheduler

# Load test logs
docker logs -f oracle-k6-load
```

### Connect to Oracle Database
```bash
docker exec -it oracle-xe sqlplus app_user/AppUser123@//localhost:1521/XEPDB1
```

## Cleanup

To stop and remove all containers, volumes, and data:

```bash
./cleanup.sh
```

Or manually:

```bash
docker-compose down -v
```

## Troubleshooting

### Oracle Database Takes Long to Start
Oracle XE requires 2-3 minutes for initial startup. Check health status:
```bash
docker logs oracle-xe | tail -20
```

### Application Can't Connect
Ensure Oracle is healthy before the app starts. Check connection string:
```bash
docker exec -it oracle-app env | grep ORACLE
```

### Low Memory Issues
Oracle requires at least 2GB RAM. Adjust docker-compose.yml limits if needed.

### K6 Load Test Fails
Ensure application is healthy before K6 starts. Check:
```bash
curl http://localhost:3000/health
```

## Customization

### Adjust Load Intensity
Edit `k6/load-test.js` and modify the `stages` in each scenario:
```javascript
stages: [
  { duration: '2m', target: 20 },  // Reduce target users
  { duration: '10m', target: 30 }, // Adjust duration
]
```

### Modify Background Jobs
Edit `services/scheduler.js` to change cron schedules or add new jobs.

### Add Custom Queries
Edit `services/app.js` to add new endpoints and query patterns.

## Production Simulation Features

This setup simulates real production patterns:

- **Mixed Workload**: OLTP + Analytics + Batch processing
- **Realistic Data**: Customers, orders, products with relationships
- **Transaction Management**: ACID compliance with commits/rollbacks
- **Connection Pooling**: Production-like pool configuration
- **Error Handling**: Proper error recovery and logging
- **Audit Trail**: Comprehensive audit logging with triggers
- **Statistics Gathering**: Periodic DBMS_STATS collection
- **Data Archival**: Automated cleanup and archival
- **Inventory Management**: Real-time stock updates
- **Complex Joins**: Multi-table analytical queries
- **Stored Procedures**: PL/SQL procedure execution
- **Index Usage**: Both index scans and full table scans
- **Lock Contention**: Realistic locking scenarios

## New Relic Integration

The application is pre-configured for New Relic APM:
- Transaction naming for all endpoints
- Error tracking and reporting
- Custom instrumentation
- Distributed tracing enabled

Just add your license key to `.env` file.

## Support

For issues or questions:
1. Check container logs
2. Verify database connectivity
3. Ensure sufficient system resources
4. Review New Relic APM for application insights

---

**Note**: This is a testing environment. Do not use in production without proper security hardening and configuration review.
