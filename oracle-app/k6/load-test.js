import http from 'k6/http';
import { check, sleep } from 'k6';
import { randomIntBetween, randomItem } from 'https://jslib.k6.io/k6-utils/1.2.0/index.js';
import { Counter, Trend } from 'k6/metrics';

// Custom metrics
const orderCreations = new Counter('order_creations');
const customerCreations = new Counter('customer_creations');
const inventoryUpdates = new Counter('inventory_updates');
const errorCount = new Counter('errors');
const transactionDuration = new Trend('transaction_duration');

// Test configuration - Simulates production-like continuous load with HIGH intensity
export const options = {
  scenarios: {
    // Scenario 1: OLTP workload - High frequency transactions
    oltp_workload: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 50 },   // Ramp up to 50 users
        { duration: '8m', target: 100 },  // Ramp up to 100 users
        { duration: '30m', target: 150 }, // Increase to 150 users
        { duration: '5m', target: 200 },  // Spike to 200 users
        { duration: '10m', target: 150 }, // Back to 150 users
        { duration: '30m', target: 150 }, // Continue at 150
        { duration: '5m', target: 0 },    // Ramp down
      ],
      exec: 'oltpWorkload',
      gracefulRampDown: '30s',
    },
    
    // Scenario 2: Analytics workload - Lower frequency, heavier queries
    analytics_workload: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '3m', target: 10 },   // Ramp up to 10
        { duration: '40m', target: 25 },  // Increase to 25 users
        { duration: '40m', target: 25 },  // Maintain analytical load
        { duration: '7m', target: 0 },    // Ramp down
      ],
      exec: 'analyticsWorkload',
      gracefulRampDown: '30s',
      startTime: '1m',
    },
    
    // Scenario 3: Background operations - Simulates batch jobs
    background_operations: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '3m', target: 8 },
        { duration: '40m', target: 15 },
        { duration: '40m', target: 15 },
        { duration: '7m', target: 0 },
      ],
      exec: 'backgroundOperations',
      gracefulRampDown: '30s',
      startTime: '2m',
    },
  },
  
  thresholds: {
    http_req_duration: ['p(95)<5000'],  // 95% of requests should be below 5s
    http_req_failed: ['rate<0.1'],       // Error rate should be below 10%
    'http_req_duration{endpoint:create_order}': ['p(95)<3000'],
    'http_req_duration{endpoint:customer_search}': ['p(95)<2000'],
  },
};

const BASE_URL = __ENV.ORACLE_APP_URL || 'http://localhost:3000';

// Helper function to make requests
function makeRequest(endpoint, method = 'GET', body = null, tags = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const params = {
    headers: { 'Content-Type': 'application/json' },
    tags: tags,
  };

  let response;
  
  try {
    switch (method.toUpperCase()) {
      case 'GET':
        response = http.get(url, params);
        break;
      case 'POST':
        response = http.post(url, JSON.stringify(body), params);
        break;
      case 'PUT':
        response = http.put(url, JSON.stringify(body), params);
        break;
      default:
        response = http.get(url, params);
    }

    check(response, {
      'status is 200-299': (r) => r.status >= 200 && r.status < 300,
    }) || errorCount.add(1);

    return response;
  } catch (err) {
    errorCount.add(1);
    console.error(`Request failed: ${endpoint}`, err);
    return null;
  }
}

// OLTP Workload - Simulates typical transaction processing
export function oltpWorkload() {
  const scenarios = [
    { weight: 30, name: 'customer_search' },
    { weight: 25, name: 'create_order' },
    { weight: 20, name: 'product_search' },
    { weight: 10, name: 'customer_ltv' },
    { weight: 10, name: 'inventory_update' },
    { weight: 5, name: 'create_customer' },
  ];

  const totalWeight = scenarios.reduce((sum, s) => sum + s.weight, 0);
  const random = randomIntBetween(1, totalWeight);
  
  let cumulative = 0;
  let selectedScenario = scenarios[0].name;
  
  for (const scenario of scenarios) {
    cumulative += scenario.weight;
    if (random <= cumulative) {
      selectedScenario = scenario.name;
      break;
    }
  }

  switch (selectedScenario) {
    case 'customer_search':
      searchCustomers();
      break;
    case 'create_order':
      createOrder();
      break;
    case 'product_search':
      searchProducts();
      break;
    case 'customer_ltv':
      getCustomerLTV();
      break;
    case 'inventory_update':
      updateInventory();
      break;
    case 'create_customer':
      createCustomer();
      break;
  }

  sleep(randomIntBetween(1, 2)); // Reduced sleep time for higher throughput
}

// Analytics Workload - Simulates reporting and analytics queries
export function analyticsWorkload() {
  const queries = [
    'sales_report',
    'top_customers',
    'product_performance',
    'low_stock_products',
  ];

  const query = randomItem(queries);

  switch (query) {
    case 'sales_report':
      makeRequest('/api/reports/sales', 'GET', null, { endpoint: 'sales_report' });
      break;
    case 'top_customers':
      makeRequest('/api/reports/top-customers', 'GET', null, { endpoint: 'top_customers' });
      break;
    case 'product_performance':
      makeRequest('/api/analytics/product-performance', 'GET', null, { endpoint: 'product_performance' });
      break;
    case 'low_stock_products':
      makeRequest('/api/products/low-stock', 'GET', null, { endpoint: 'low_stock' });
      break;
  }

  sleep(randomIntBetween(3, 8)); // Reduced sleep time for more frequent queries
}

// Background Operations - Simulates batch processing
export function backgroundOperations() {
  const operations = [
    'batch_price_update',
    'product_performance_check',
    'customer_search_batch',
    'full_table_scan',
    'tx_locks',
    'tm_locks',
    'parse_load',
    'redo_activity',
    'buffer_busy_waits',
    'sort_activity',
    'execution_plans',
    'refresh_mviews',
  ];

  const operation = randomItem(operations);

  switch (operation) {
    case 'batch_price_update':
      const categories = ['Electronics', 'Clothing', 'Food', 'Books', 'Home & Garden'];
      makeRequest('/api/batch/update-prices', 'POST', {
        category: randomItem(categories),
        percentIncrease: randomIntBetween(1, 10),
      }, { endpoint: 'batch_update' });
      break;
      
    case 'product_performance_check':
      makeRequest('/api/analytics/product-performance', 'GET', null, { endpoint: 'product_performance' });
      break;
      
    case 'customer_search_batch':
      const segments = ['PREMIUM', 'GOLD', 'STANDARD'];
      makeRequest(`/api/customers/search?segment=${randomItem(segments)}`, 'GET', null, { endpoint: 'customer_search' });
      break;
      
    case 'full_table_scan':
      makeRequest('/api/workload/full-table-scan', 'POST', null, { endpoint: 'full_table_scan' });
      break;
      
    case 'tx_locks':
      makeRequest('/api/workload/tx-locks', 'POST', null, { endpoint: 'tx_locks' });
      break;
      
    case 'tm_locks':
      makeRequest('/api/workload/tm-locks', 'POST', null, { endpoint: 'tm_locks' });
      break;
      
    case 'parse_load':
      makeRequest('/api/workload/parse-load', 'POST', null, { endpoint: 'parse_load' });
      break;
      
    case 'redo_activity':
      makeRequest('/api/workload/redo-activity', 'POST', null, { endpoint: 'redo_activity' });
      break;
      
    case 'buffer_busy_waits':
      makeRequest('/api/workload/buffer-busy-waits', 'POST', null, { endpoint: 'buffer_busy_waits' });
      break;
      
    case 'sort_activity':
      makeRequest('/api/workload/sort-activity', 'POST', null, { endpoint: 'sort_activity' });
      break;
      
    case 'execution_plans':
      makeRequest('/api/workload/execution-plans', 'POST', null, { endpoint: 'execution_plans' });
      break;
      
    case 'refresh_mviews':
      makeRequest('/api/workload/refresh-mviews', 'POST', null, { endpoint: 'refresh_mviews' });
      break;
  }

  sleep(randomIntBetween(5, 15)); // Reduced sleep time for more frequent background operations
}

// Individual operation functions
function searchCustomers() {
  const searchTypes = [
    { segment: 'PREMIUM' },
    { segment: 'GOLD' },
    { status: 'ACTIVE' },
    { email: 'customer' },
  ];
  
  const search = randomItem(searchTypes);
  const queryString = Object.entries(search)
    .map(([key, value]) => `${key}=${value}`)
    .join('&');
  
  makeRequest(`/api/customers/search?${queryString}`, 'GET', null, { endpoint: 'customer_search' });
}

function createCustomer() {
  const customerId = randomIntBetween(10000, 99999);
  const customer = {
    firstName: `FirstName${customerId}`,
    lastName: `LastName${customerId}`,
    email: `customer${customerId}@loadtest.com`,
    phone: `+1-555-${randomIntBetween(1000000, 9999999)}`,
    address: `${customerId} Test Street`,
    city: randomItem(['New York', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix']),
    state: randomItem(['CA', 'NY', 'TX', 'FL', 'IL']),
    country: 'USA',
    postalCode: `${randomIntBetween(10000, 99999)}`,
    creditLimit: randomIntBetween(1000, 20000),
  };

  const response = makeRequest('/api/customers', 'POST', customer, { endpoint: 'create_customer' });
  
  if (response && response.status >= 200 && response.status < 300) {
    customerCreations.add(1);
  }
}

function createOrder() {
  const startTime = new Date().getTime();
  
  const customerId = randomIntBetween(1, 500);
  const numItems = randomIntBetween(1, 5);
  const items = [];
  
  for (let i = 0; i < numItems; i++) {
    items.push({
      productId: randomIntBetween(1, 100),
      quantity: randomIntBetween(1, 5),
    });
  }

  const order = {
    customerId: customerId,
    items: items,
    paymentMethod: randomItem(['CREDIT_CARD', 'DEBIT_CARD', 'PAYPAL', 'BANK_TRANSFER']),
    shippingAddress: `${customerId} Shipping Street`,
  };

  const response = makeRequest('/api/orders', 'POST', order, { endpoint: 'create_order' });
  
  const duration = new Date().getTime() - startTime;
  transactionDuration.add(duration);
  
  if (response && response.status >= 200 && response.status < 300) {
    orderCreations.add(1);
  }
}

function searchProducts() {
  makeRequest('/api/products/low-stock', 'GET', null, { endpoint: 'product_search' });
}

function getCustomerLTV() {
  const customerId = randomIntBetween(1, 500);
  makeRequest(`/api/customers/${customerId}/ltv`, 'GET', null, { endpoint: 'customer_ltv' });
}

function updateInventory() {
  const productId = randomIntBetween(1, 100);
  const inventory = {
    quantity: randomIntBetween(-10, 100),
    transactionType: randomItem(['PURCHASE', 'RETURN', 'ADJUSTMENT']),
    notes: `Load test inventory update ${new Date().toISOString()}`,
  };

  const response = makeRequest(`/api/products/${productId}/inventory`, 'PUT', inventory, { endpoint: 'inventory_update' });
  
  if (response && response.status >= 200 && response.status < 300) {
    inventoryUpdates.add(1);
  }
}

// Setup function - runs once per VU at the start
export function setup() {
  // Check if the app is healthy
  const health = http.get(`${BASE_URL}/health`);
  
  if (health.status !== 200) {
    throw new Error('Application is not healthy');
  }
  
  console.log('Load test setup complete. Application is healthy.');
  return { baseUrl: BASE_URL };
}

// Teardown function - runs once at the end
export function teardown(data) {
  console.log('Load test completed.');
  console.log(`Orders created: ${orderCreations.value || 0}`);
  console.log(`Customers created: ${customerCreations.value || 0}`);
  console.log(`Inventory updates: ${inventoryUpdates.value || 0}`);
  console.log(`Errors: ${errorCount.value || 0}`);
}
