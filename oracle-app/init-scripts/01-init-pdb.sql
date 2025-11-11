-- 01-init-pdb.sql
-- This script initializes the PDB with production-like schema and data

-- Wait for PDB to be ready
WHENEVER SQLERROR EXIT SQL.SQLCODE

-- Connect to PDB
ALTER SESSION SET CONTAINER = XEPDB1;

-- Create application user
CREATE USER app_user IDENTIFIED BY AppUser123
  DEFAULT TABLESPACE USERS
  TEMPORARY TABLESPACE TEMP
  QUOTA UNLIMITED ON USERS;

-- Grant necessary privileges
GRANT CONNECT, RESOURCE, CREATE VIEW, CREATE SYNONYM TO app_user;
GRANT CREATE SESSION TO app_user;
GRANT SELECT ANY DICTIONARY TO app_user;
GRANT EXECUTE ON DBMS_STATS TO app_user;

-- Connect as app_user
CONNECT app_user/AppUser123@//localhost:1521/XEPDB1

-- Create production-like tables
CREATE TABLE customers (
    customer_id NUMBER PRIMARY KEY,
    first_name VARCHAR2(50) NOT NULL,
    last_name VARCHAR2(50) NOT NULL,
    email VARCHAR2(100) UNIQUE,
    phone VARCHAR2(20),
    address VARCHAR2(200),
    city VARCHAR2(50),
    state VARCHAR2(50),
    country VARCHAR2(50),
    postal_code VARCHAR2(20),
    registration_date DATE DEFAULT SYSDATE,
    status VARCHAR2(20) DEFAULT 'ACTIVE',
    credit_limit NUMBER(10,2),
    total_purchases NUMBER(12,2) DEFAULT 0,
    last_purchase_date DATE,
    customer_segment VARCHAR2(20),
    created_at TIMESTAMP DEFAULT SYSTIMESTAMP,
    updated_at TIMESTAMP DEFAULT SYSTIMESTAMP
);

CREATE TABLE products (
    product_id NUMBER PRIMARY KEY,
    product_name VARCHAR2(100) NOT NULL,
    category VARCHAR2(50),
    subcategory VARCHAR2(50),
    brand VARCHAR2(50),
    unit_price NUMBER(10,2) NOT NULL,
    cost_price NUMBER(10,2),
    stock_quantity NUMBER DEFAULT 0,
    reorder_level NUMBER DEFAULT 10,
    supplier_id NUMBER,
    description VARCHAR2(500),
    status VARCHAR2(20) DEFAULT 'ACTIVE',
    created_at TIMESTAMP DEFAULT SYSTIMESTAMP,
    updated_at TIMESTAMP DEFAULT SYSTIMESTAMP
);

CREATE TABLE orders (
    order_id NUMBER PRIMARY KEY,
    customer_id NUMBER NOT NULL,
    order_date TIMESTAMP DEFAULT SYSTIMESTAMP,
    status VARCHAR2(20) DEFAULT 'PENDING',
    total_amount NUMBER(12,2),
    discount_amount NUMBER(10,2) DEFAULT 0,
    tax_amount NUMBER(10,2),
    shipping_amount NUMBER(10,2),
    payment_method VARCHAR2(50),
    shipping_address VARCHAR2(200),
    shipping_city VARCHAR2(50),
    shipping_state VARCHAR2(50),
    shipping_country VARCHAR2(50),
    shipping_postal_code VARCHAR2(20),
    tracking_number VARCHAR2(50),
    shipped_date TIMESTAMP,
    delivered_date TIMESTAMP,
    created_at TIMESTAMP DEFAULT SYSTIMESTAMP,
    updated_at TIMESTAMP DEFAULT SYSTIMESTAMP,
    CONSTRAINT fk_customer FOREIGN KEY (customer_id) REFERENCES customers(customer_id)
);

CREATE TABLE order_items (
    order_item_id NUMBER PRIMARY KEY,
    order_id NUMBER NOT NULL,
    product_id NUMBER NOT NULL,
    quantity NUMBER NOT NULL,
    unit_price NUMBER(10,2) NOT NULL,
    discount_percent NUMBER(5,2) DEFAULT 0,
    line_total NUMBER(12,2),
    created_at TIMESTAMP DEFAULT SYSTIMESTAMP,
    CONSTRAINT fk_order FOREIGN KEY (order_id) REFERENCES orders(order_id),
    CONSTRAINT fk_product FOREIGN KEY (product_id) REFERENCES products(product_id)
);

CREATE TABLE inventory_transactions (
    transaction_id NUMBER PRIMARY KEY,
    product_id NUMBER NOT NULL,
    transaction_type VARCHAR2(20) NOT NULL,
    quantity NUMBER NOT NULL,
    transaction_date TIMESTAMP DEFAULT SYSTIMESTAMP,
    reference_id NUMBER,
    notes VARCHAR2(200),
    user_id VARCHAR2(50),
    CONSTRAINT fk_inv_product FOREIGN KEY (product_id) REFERENCES products(product_id)
);

CREATE TABLE audit_log (
    log_id NUMBER PRIMARY KEY,
    table_name VARCHAR2(50),
    operation VARCHAR2(20),
    record_id NUMBER,
    old_values CLOB,
    new_values CLOB,
    changed_by VARCHAR2(50),
    changed_at TIMESTAMP DEFAULT SYSTIMESTAMP
);

CREATE TABLE sales_summary (
    summary_id NUMBER PRIMARY KEY,
    summary_date DATE,
    total_orders NUMBER,
    total_revenue NUMBER(15,2),
    total_customers NUMBER,
    avg_order_value NUMBER(10,2),
    created_at TIMESTAMP DEFAULT SYSTIMESTAMP
);

-- Create indexes for performance testing
CREATE INDEX idx_customer_email ON customers(email);
CREATE INDEX idx_customer_status ON customers(status);
CREATE INDEX idx_customer_segment ON customers(customer_segment);
CREATE INDEX idx_customer_reg_date ON customers(registration_date);

CREATE INDEX idx_product_category ON products(category);
CREATE INDEX idx_product_status ON products(status);
CREATE INDEX idx_product_name ON products(product_name);

CREATE INDEX idx_order_customer ON orders(customer_id);
CREATE INDEX idx_order_date ON orders(order_date);
CREATE INDEX idx_order_status ON orders(status);

CREATE INDEX idx_order_item_order ON order_items(order_id);
CREATE INDEX idx_order_item_product ON order_items(product_id);

CREATE INDEX idx_inv_trans_product ON inventory_transactions(product_id);
CREATE INDEX idx_inv_trans_date ON inventory_transactions(transaction_date);

CREATE INDEX idx_audit_table ON audit_log(table_name);
CREATE INDEX idx_audit_date ON audit_log(changed_at);

-- Create sequences
CREATE SEQUENCE customer_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE product_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE order_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE order_item_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE inv_trans_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE audit_log_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE sales_summary_seq START WITH 1 INCREMENT BY 1;

-- Commit changes
COMMIT;

EXIT;
