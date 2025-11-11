-- 02-create-procedures.sql
-- Create PL/SQL procedures and functions for production-like operations

CONNECT app_user/AppUser123@//localhost:1521/XEPDB1

-- Procedure to add a new customer
CREATE OR REPLACE PROCEDURE add_customer(
    p_first_name VARCHAR2,
    p_last_name VARCHAR2,
    p_email VARCHAR2,
    p_phone VARCHAR2,
    p_address VARCHAR2,
    p_city VARCHAR2,
    p_state VARCHAR2,
    p_country VARCHAR2,
    p_postal_code VARCHAR2,
    p_credit_limit NUMBER,
    p_customer_id OUT NUMBER
) AS
BEGIN
    SELECT customer_seq.NEXTVAL INTO p_customer_id FROM dual;
    
    INSERT INTO customers (
        customer_id, first_name, last_name, email, phone,
        address, city, state, country, postal_code,
        credit_limit, customer_segment
    ) VALUES (
        p_customer_id, p_first_name, p_last_name, p_email, p_phone,
        p_address, p_city, p_state, p_country, p_postal_code,
        p_credit_limit,
        CASE 
            WHEN p_credit_limit > 10000 THEN 'PREMIUM'
            WHEN p_credit_limit > 5000 THEN 'GOLD'
            ELSE 'STANDARD'
        END
    );
    
    COMMIT;
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK;
        RAISE;
END;
/

-- Procedure to create order with items
CREATE OR REPLACE PROCEDURE create_order(
    p_customer_id NUMBER,
    p_payment_method VARCHAR2,
    p_shipping_address VARCHAR2,
    p_order_id OUT NUMBER
) AS
BEGIN
    SELECT order_seq.NEXTVAL INTO p_order_id FROM dual;
    
    INSERT INTO orders (
        order_id, customer_id, payment_method,
        shipping_address, status
    ) VALUES (
        p_order_id, p_customer_id, p_payment_method,
        p_shipping_address, 'PENDING'
    );
    
    COMMIT;
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK;
        RAISE;
END;
/

-- Procedure to add order items
CREATE OR REPLACE PROCEDURE add_order_item(
    p_order_id NUMBER,
    p_product_id NUMBER,
    p_quantity NUMBER
) AS
    v_unit_price NUMBER;
    v_line_total NUMBER;
    v_order_item_id NUMBER;
    v_stock NUMBER;
BEGIN
    -- Check stock availability
    SELECT stock_quantity, unit_price 
    INTO v_stock, v_unit_price
    FROM products 
    WHERE product_id = p_product_id;
    
    IF v_stock < p_quantity THEN
        RAISE_APPLICATION_ERROR(-20001, 'Insufficient stock');
    END IF;
    
    SELECT order_item_seq.NEXTVAL INTO v_order_item_id FROM dual;
    v_line_total := v_unit_price * p_quantity;
    
    -- Add order item
    INSERT INTO order_items (
        order_item_id, order_id, product_id, quantity,
        unit_price, line_total
    ) VALUES (
        v_order_item_id, p_order_id, p_product_id, p_quantity,
        v_unit_price, v_line_total
    );
    
    -- Update product stock
    UPDATE products 
    SET stock_quantity = stock_quantity - p_quantity,
        updated_at = SYSTIMESTAMP
    WHERE product_id = p_product_id;
    
    -- Record inventory transaction
    INSERT INTO inventory_transactions (
        transaction_id, product_id, transaction_type,
        quantity, reference_id
    ) VALUES (
        inv_trans_seq.NEXTVAL, p_product_id, 'SALE',
        -p_quantity, p_order_id
    );
    
    -- Update order total
    UPDATE orders 
    SET total_amount = NVL(total_amount, 0) + v_line_total,
        updated_at = SYSTIMESTAMP
    WHERE order_id = p_order_id;
    
    COMMIT;
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK;
        RAISE;
END;
/

-- Procedure to process order
CREATE OR REPLACE PROCEDURE process_order(
    p_order_id NUMBER
) AS
    v_customer_id NUMBER;
    v_total_amount NUMBER;
BEGIN
    -- Get order details
    SELECT customer_id, total_amount 
    INTO v_customer_id, v_total_amount
    FROM orders 
    WHERE order_id = p_order_id;
    
    -- Update order status
    UPDATE orders 
    SET status = 'PROCESSING',
        tax_amount = total_amount * 0.10,
        shipping_amount = 10.00,
        updated_at = SYSTIMESTAMP
    WHERE order_id = p_order_id;
    
    -- Update customer stats
    UPDATE customers 
    SET total_purchases = NVL(total_purchases, 0) + v_total_amount,
        last_purchase_date = SYSDATE,
        updated_at = SYSTIMESTAMP
    WHERE customer_id = v_customer_id;
    
    COMMIT;
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK;
        RAISE;
END;
/

-- Function to calculate customer lifetime value
CREATE OR REPLACE FUNCTION get_customer_ltv(
    p_customer_id NUMBER
) RETURN NUMBER AS
    v_ltv NUMBER;
BEGIN
    SELECT NVL(SUM(total_amount), 0)
    INTO v_ltv
    FROM orders
    WHERE customer_id = p_customer_id
    AND status IN ('COMPLETED', 'SHIPPED', 'DELIVERED');
    
    RETURN v_ltv;
END;
/

-- Procedure to update inventory
CREATE OR REPLACE PROCEDURE update_inventory(
    p_product_id NUMBER,
    p_quantity NUMBER,
    p_transaction_type VARCHAR2,
    p_notes VARCHAR2 DEFAULT NULL
) AS
BEGIN
    UPDATE products
    SET stock_quantity = stock_quantity + p_quantity,
        updated_at = SYSTIMESTAMP
    WHERE product_id = p_product_id;
    
    INSERT INTO inventory_transactions (
        transaction_id, product_id, transaction_type,
        quantity, notes
    ) VALUES (
        inv_trans_seq.NEXTVAL, p_product_id, p_transaction_type,
        p_quantity, p_notes
    );
    
    COMMIT;
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK;
        RAISE;
END;
/

-- Procedure to generate daily sales summary
CREATE OR REPLACE PROCEDURE generate_sales_summary(
    p_summary_date DATE DEFAULT TRUNC(SYSDATE)
) AS
    v_total_orders NUMBER;
    v_total_revenue NUMBER;
    v_total_customers NUMBER;
    v_avg_order_value NUMBER;
BEGIN
    SELECT COUNT(*), 
           NVL(SUM(total_amount), 0),
           COUNT(DISTINCT customer_id),
           NVL(AVG(total_amount), 0)
    INTO v_total_orders, v_total_revenue, v_total_customers, v_avg_order_value
    FROM orders
    WHERE TRUNC(order_date) = p_summary_date;
    
    INSERT INTO sales_summary (
        summary_id, summary_date, total_orders,
        total_revenue, total_customers, avg_order_value
    ) VALUES (
        sales_summary_seq.NEXTVAL, p_summary_date, v_total_orders,
        v_total_revenue, v_total_customers, v_avg_order_value
    );
    
    COMMIT;
END;
/

-- Trigger for audit logging
CREATE OR REPLACE TRIGGER audit_customer_changes
AFTER INSERT OR UPDATE OR DELETE ON customers
FOR EACH ROW
DECLARE
    v_operation VARCHAR2(20);
    v_old_values VARCHAR2(4000);
    v_new_values VARCHAR2(4000);
BEGIN
    IF INSERTING THEN
        v_operation := 'INSERT';
        v_new_values := 'email=' || :NEW.email || ',status=' || :NEW.status;
    ELSIF UPDATING THEN
        v_operation := 'UPDATE';
        v_old_values := 'email=' || :OLD.email || ',status=' || :OLD.status;
        v_new_values := 'email=' || :NEW.email || ',status=' || :NEW.status;
    ELSIF DELETING THEN
        v_operation := 'DELETE';
        v_old_values := 'email=' || :OLD.email || ',status=' || :OLD.status;
    END IF;
    
    INSERT INTO audit_log (
        log_id, table_name, operation, record_id,
        old_values, new_values, changed_by
    ) VALUES (
        audit_log_seq.NEXTVAL, 'CUSTOMERS', v_operation,
        COALESCE(:NEW.customer_id, :OLD.customer_id),
        v_old_values, v_new_values, USER
    );
END;
/

COMMIT;

EXIT;
