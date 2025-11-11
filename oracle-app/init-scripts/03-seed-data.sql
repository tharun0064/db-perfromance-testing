-- 03-seed-data.sql
-- Seed initial data for testing

CONNECT app_user/AppUser123@//localhost:1521/XEPDB1

-- Insert sample products
BEGIN
    FOR i IN 1..100 LOOP
        INSERT INTO products (
            product_id, product_name, category, subcategory, brand,
            unit_price, cost_price, stock_quantity, reorder_level,
            supplier_id, status
        ) VALUES (
            product_seq.NEXTVAL,
            'Product ' || i,
            CASE MOD(i, 5)
                WHEN 0 THEN 'Electronics'
                WHEN 1 THEN 'Clothing'
                WHEN 2 THEN 'Food'
                WHEN 3 THEN 'Books'
                ELSE 'Home & Garden'
            END,
            'Subcategory ' || MOD(i, 10),
            'Brand ' || MOD(i, 15),
            ROUND(DBMS_RANDOM.VALUE(10, 1000), 2),
            ROUND(DBMS_RANDOM.VALUE(5, 500), 2),
            ROUND(DBMS_RANDOM.VALUE(10, 1000)),
            ROUND(DBMS_RANDOM.VALUE(5, 50)),
            MOD(i, 20) + 1,
            'ACTIVE'
        );
    END LOOP;
    COMMIT;
END;
/

-- Insert sample customers
BEGIN
    FOR i IN 1..500 LOOP
        INSERT INTO customers (
            customer_id, first_name, last_name, email, phone,
            address, city, state, country, postal_code,
            registration_date, status, credit_limit,
            customer_segment
        ) VALUES (
            customer_seq.NEXTVAL,
            'FirstName' || i,
            'LastName' || i,
            'customer' || i || '@example.com',
            '+1-555-' || LPAD(i, 7, '0'),
            i || ' Main Street',
            CASE MOD(i, 10)
                WHEN 0 THEN 'New York'
                WHEN 1 THEN 'Los Angeles'
                WHEN 2 THEN 'Chicago'
                WHEN 3 THEN 'Houston'
                WHEN 4 THEN 'Phoenix'
                WHEN 5 THEN 'Philadelphia'
                WHEN 6 THEN 'San Antonio'
                WHEN 7 THEN 'San Diego'
                WHEN 8 THEN 'Dallas'
                ELSE 'San Jose'
            END,
            CASE MOD(i, 5)
                WHEN 0 THEN 'CA'
                WHEN 1 THEN 'NY'
                WHEN 2 THEN 'TX'
                WHEN 3 THEN 'FL'
                ELSE 'IL'
            END,
            'USA',
            LPAD(MOD(i * 123, 99999), 5, '0'),
            SYSDATE - DBMS_RANDOM.VALUE(1, 730),
            CASE 
                WHEN MOD(i, 20) = 0 THEN 'INACTIVE'
                ELSE 'ACTIVE'
            END,
            ROUND(DBMS_RANDOM.VALUE(1000, 20000), 2),
            CASE 
                WHEN DBMS_RANDOM.VALUE(1, 100) > 80 THEN 'PREMIUM'
                WHEN DBMS_RANDOM.VALUE(1, 100) > 50 THEN 'GOLD'
                ELSE 'STANDARD'
            END
        );
    END LOOP;
    COMMIT;
END;
/

-- Insert sample orders and order items
DECLARE
    v_order_id NUMBER;
    v_num_items NUMBER;
    v_product_id NUMBER;
    v_quantity NUMBER;
BEGIN
    FOR i IN 1..1000 LOOP
        -- Create order
        SELECT order_seq.NEXTVAL INTO v_order_id FROM dual;
        
        INSERT INTO orders (
            order_id, customer_id, order_date, status,
            payment_method, shipping_address,
            total_amount, tax_amount, shipping_amount
        ) VALUES (
            v_order_id,
            MOD(i, 500) + 1,
            SYSTIMESTAMP - DBMS_RANDOM.VALUE(1, 90),
            CASE MOD(i, 10)
                WHEN 0 THEN 'PENDING'
                WHEN 1 THEN 'PROCESSING'
                WHEN 2 THEN 'SHIPPED'
                WHEN 3 THEN 'DELIVERED'
                ELSE 'COMPLETED'
            END,
            CASE MOD(i, 4)
                WHEN 0 THEN 'CREDIT_CARD'
                WHEN 1 THEN 'DEBIT_CARD'
                WHEN 2 THEN 'PAYPAL'
                ELSE 'BANK_TRANSFER'
            END,
            (MOD(i, 500) + 1) || ' Shipping Street',
            0, 0, 10.00
        );
        
        -- Add 1-5 items to the order
        v_num_items := TRUNC(DBMS_RANDOM.VALUE(1, 6));
        FOR j IN 1..v_num_items LOOP
            v_product_id := MOD((i * j), 100) + 1;
            v_quantity := TRUNC(DBMS_RANDOM.VALUE(1, 5));
            
            INSERT INTO order_items (
                order_item_id, order_id, product_id,
                quantity, unit_price, line_total
            )
            SELECT 
                order_item_seq.NEXTVAL,
                v_order_id,
                v_product_id,
                v_quantity,
                p.unit_price,
                p.unit_price * v_quantity
            FROM products p
            WHERE p.product_id = v_product_id;
        END LOOP;
        
        -- Update order total
        UPDATE orders o
        SET total_amount = (
            SELECT SUM(line_total)
            FROM order_items oi
            WHERE oi.order_id = o.order_id
        ),
        tax_amount = (
            SELECT SUM(line_total) * 0.10
            FROM order_items oi
            WHERE oi.order_id = o.order_id
        )
        WHERE o.order_id = v_order_id;
        
        IF MOD(i, 100) = 0 THEN
            COMMIT;
        END IF;
    END LOOP;
    COMMIT;
END;
/

-- Insert inventory transactions
BEGIN
    FOR i IN 1..500 LOOP
        INSERT INTO inventory_transactions (
            transaction_id, product_id, transaction_type,
            quantity, transaction_date, notes
        ) VALUES (
            inv_trans_seq.NEXTVAL,
            MOD(i, 100) + 1,
            CASE MOD(i, 3)
                WHEN 0 THEN 'PURCHASE'
                WHEN 1 THEN 'RETURN'
                ELSE 'ADJUSTMENT'
            END,
            ROUND(DBMS_RANDOM.VALUE(-50, 200)),
            SYSTIMESTAMP - DBMS_RANDOM.VALUE(1, 90),
            'Transaction ' || i
        );
    END LOOP;
    COMMIT;
END;
/

-- Generate sales summaries for last 30 days
BEGIN
    FOR i IN 0..30 LOOP
        EXECUTE IMMEDIATE 'BEGIN generate_sales_summary(SYSDATE - :1); END;' USING i;
    END LOOP;
    COMMIT;
END;
/

-- Gather statistics for all tables
BEGIN
    DBMS_STATS.GATHER_SCHEMA_STATS(
        ownname => 'APP_USER',
        estimate_percent => DBMS_STATS.AUTO_SAMPLE_SIZE,
        method_opt => 'FOR ALL COLUMNS SIZE AUTO',
        cascade => TRUE
    );
END;
/

COMMIT;

EXIT;
