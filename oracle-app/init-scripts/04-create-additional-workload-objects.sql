-- 04-create-additional-workload-objects.sql
-- Additional objects to stimulate more Oracle receiver metrics

CONNECT app_user/AppUser123@//localhost:1521/XEPDB1

-- Create table for generating specific wait events
CREATE TABLE wait_event_generator (
    id NUMBER PRIMARY KEY,
    data VARCHAR2(4000),
    created_at TIMESTAMP DEFAULT SYSTIMESTAMP
);

-- Create index for index scan scenarios
CREATE INDEX idx_wait_gen_created ON wait_event_generator(created_at);

-- Create table for lock contention testing
CREATE TABLE lock_test_table (
    id NUMBER PRIMARY KEY,
    counter NUMBER DEFAULT 0,
    updated_at TIMESTAMP DEFAULT SYSTIMESTAMP
);

-- Seed lock test data
BEGIN
    FOR i IN 1..100 LOOP
        INSERT INTO lock_test_table (id, counter) VALUES (i, 0);
    END LOOP;
    COMMIT;
END;
/

-- Create table for full table scan scenarios
CREATE TABLE large_scan_table (
    id NUMBER,
    category VARCHAR2(50),
    value NUMBER,
    text_data VARCHAR2(2000),
    created_date DATE
);

-- NO INDEX on large_scan_table to force full table scans

-- Seed large scan table
BEGIN
    FOR i IN 1..10000 LOOP
        INSERT INTO large_scan_table (id, category, value, text_data, created_date)
        VALUES (
            i,
            CASE MOD(i, 10)
                WHEN 0 THEN 'Category_A'
                WHEN 1 THEN 'Category_B'
                WHEN 2 THEN 'Category_C'
                WHEN 3 THEN 'Category_D'
                WHEN 4 THEN 'Category_E'
                WHEN 5 THEN 'Category_F'
                WHEN 6 THEN 'Category_G'
                WHEN 7 THEN 'Category_H'
                WHEN 8 THEN 'Category_I'
                ELSE 'Category_J'
            END,
            DBMS_RANDOM.VALUE(1, 10000),
            LPAD('X', 1500, 'X'),  -- Large text to increase I/O
            SYSDATE - DBMS_RANDOM.VALUE(1, 365)
        );
        
        IF MOD(i, 1000) = 0 THEN
            COMMIT;
        END IF;
    END LOOP;
    COMMIT;
END;
/

-- Procedure to generate TX locks (transaction locks)
CREATE OR REPLACE PROCEDURE generate_tx_locks AS
BEGIN
    -- Update multiple rows to create row-level locks
    FOR i IN 1..10 LOOP
        UPDATE lock_test_table 
        SET counter = counter + 1,
            updated_at = SYSTIMESTAMP
        WHERE id = MOD(DBMS_RANDOM.VALUE(1, 100), 100) + 1;
        
        -- Delay to hold locks
        DBMS_LOCK.SLEEP(0.5);
    END LOOP;
    
    COMMIT;
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK;
        RAISE;
END;
/

-- Procedure to generate TM locks (table locks)
CREATE OR REPLACE PROCEDURE generate_tm_locks AS
BEGIN
    -- Lock entire table
    LOCK TABLE lock_test_table IN EXCLUSIVE MODE;
    
    -- Perform operations while holding table lock
    UPDATE lock_test_table 
    SET counter = counter + 1
    WHERE MOD(id, 5) = 0;
    
    DBMS_LOCK.SLEEP(2);
    COMMIT;
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK;
        RAISE;
END;
/

-- Procedure to force full table scan and generate wait events
CREATE OR REPLACE PROCEDURE generate_full_table_scan AS
    v_count NUMBER;
    v_sum NUMBER;
BEGIN
    -- Full table scan - no WHERE clause
    SELECT COUNT(*), SUM(value)
    INTO v_count, v_sum
    FROM large_scan_table;
    
    -- Full table scan with non-indexed column
    SELECT COUNT(*)
    INTO v_count
    FROM large_scan_table
    WHERE category LIKE '%Category%';
    
    -- Force sort operation (disk sorts for large result)
    SELECT *
    FROM large_scan_table
    ORDER BY value, text_data;
    
END;
/

-- Procedure to generate high parse count
CREATE OR REPLACE PROCEDURE generate_parse_load AS
    v_sql VARCHAR2(1000);
    v_result NUMBER;
BEGIN
    FOR i IN 1..50 LOOP
        -- Dynamic SQL to force hard parse
        v_sql := 'SELECT COUNT(*) FROM customers WHERE customer_id < ' || i || ' AND status = ''ACTIVE''';
        EXECUTE IMMEDIATE v_sql INTO v_result;
    END LOOP;
END;
/

-- Procedure to generate redo logs
CREATE OR REPLACE PROCEDURE generate_redo_activity AS
BEGIN
    -- Many small transactions generate redo
    FOR i IN 1..100 LOOP
        INSERT INTO wait_event_generator (id, data)
        VALUES (wait_event_generator_seq.NEXTVAL, LPAD('R', 3000, 'R'));
        COMMIT;  -- Each commit generates redo/log file sync wait
    END LOOP;
END;
/

-- Create sequence for wait event generator
CREATE SEQUENCE wait_event_generator_seq START WITH 1 INCREMENT BY 1;

-- Procedure to generate buffer busy waits (hot block contention)
CREATE OR REPLACE PROCEDURE generate_buffer_busy_waits AS
BEGIN
    -- Update same row repeatedly to create hot block
    FOR i IN 1..20 LOOP
        UPDATE lock_test_table 
        SET counter = counter + 1 
        WHERE id = 1;  -- Always same row
        COMMIT;
    END LOOP;
END;
/

-- Procedure to generate sorts (memory and disk)
CREATE OR REPLACE PROCEDURE generate_sort_activity AS
    TYPE t_result IS TABLE OF large_scan_table%ROWTYPE;
    v_results t_result;
BEGIN
    -- Large sort operation
    SELECT *
    BULK COLLECT INTO v_results
    FROM large_scan_table
    ORDER BY value DESC, text_data;
    
    -- Another sort with GROUP BY
    SELECT category, COUNT(*), SUM(value), AVG(value), MAX(text_data)
    BULK COLLECT INTO v_results
    FROM large_scan_table
    GROUP BY category
    ORDER BY COUNT(*) DESC;
END;
/

-- Procedure to generate latch waits
CREATE OR REPLACE PROCEDURE generate_latch_contention AS
    v_dummy NUMBER;
BEGIN
    -- Repeated parsing causes library cache latch contention
    FOR i IN 1..100 LOOP
        EXECUTE IMMEDIATE 
            'SELECT COUNT(*) FROM dual WHERE 1=' || i 
            INTO v_dummy;
    END LOOP;
END;
/

-- Create materialized view for refresh scenarios
CREATE MATERIALIZED VIEW mv_customer_summary
BUILD IMMEDIATE
REFRESH COMPLETE ON DEMAND
AS
SELECT 
    customer_segment,
    COUNT(*) as customer_count,
    AVG(total_purchases) as avg_purchases,
    SUM(total_purchases) as total_revenue
FROM customers
GROUP BY customer_segment;

-- Procedure to refresh materialized view (generates DML and wait events)
CREATE OR REPLACE PROCEDURE refresh_materialized_views AS
BEGIN
    DBMS_MVIEW.REFRESH('MV_CUSTOMER_SUMMARY', 'C');
END;
/

-- Create view for execution plan testing
CREATE OR REPLACE VIEW v_customer_order_analysis AS
SELECT 
    c.customer_id,
    c.first_name || ' ' || c.last_name as customer_name,
    c.customer_segment,
    c.credit_limit,
    COUNT(DISTINCT o.order_id) as order_count,
    SUM(o.total_amount) as total_spent,
    AVG(o.total_amount) as avg_order_value,
    MAX(o.order_date) as last_order_date,
    COUNT(DISTINCT oi.product_id) as unique_products_ordered,
    SUM(oi.quantity) as total_items_ordered
FROM customers c
LEFT JOIN orders o ON c.customer_id = o.customer_id
LEFT JOIN order_items oi ON o.order_id = oi.order_id
GROUP BY c.customer_id, c.first_name, c.last_name, c.customer_segment, c.credit_limit;

-- Procedure for complex query with multiple execution plan patterns
CREATE OR REPLACE PROCEDURE generate_complex_execution_plans AS
    TYPE t_cursor IS REF CURSOR;
    v_cursor t_cursor;
    v_dummy NUMBER;
BEGIN
    -- Pattern 1: Nested Loop Join
    OPEN v_cursor FOR
        SELECT COUNT(*)
        FROM customers c
        JOIN orders o ON c.customer_id = o.customer_id
        WHERE c.customer_id < 100;
    CLOSE v_cursor;
    
    -- Pattern 2: Hash Join
    OPEN v_cursor FOR
        SELECT c.customer_segment, COUNT(DISTINCT o.order_id)
        FROM customers c
        JOIN orders o ON c.customer_id = o.customer_id
        GROUP BY c.customer_segment;
    CLOSE v_cursor;
    
    -- Pattern 3: Merge Join with Sort
    OPEN v_cursor FOR
        SELECT /*+ USE_MERGE(c o) */ c.customer_id, o.order_id
        FROM customers c
        JOIN orders o ON c.customer_id = o.customer_id
        ORDER BY c.customer_id, o.order_date;
    CLOSE v_cursor;
    
    -- Pattern 4: Index Range Scan
    OPEN v_cursor FOR
        SELECT * FROM customers
        WHERE email LIKE 'customer1%@%';
    CLOSE v_cursor;
    
    -- Pattern 5: Full Table Scan with Filter
    OPEN v_cursor FOR
        SELECT * FROM large_scan_table
        WHERE category = 'Category_A'
        AND value > 5000;
    CLOSE v_cursor;
    
    -- Pattern 6: Subquery with EXISTS
    OPEN v_cursor FOR
        SELECT c.* FROM customers c
        WHERE EXISTS (
            SELECT 1 FROM orders o
            WHERE o.customer_id = c.customer_id
            AND o.total_amount > 1000
        );
    CLOSE v_cursor;
    
    -- Pattern 7: Correlated Subquery
    OPEN v_cursor FOR
        SELECT 
            c.customer_id,
            c.first_name,
            (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.customer_id) as order_count,
            (SELECT SUM(total_amount) FROM orders o WHERE o.customer_id = c.customer_id) as total_spent
        FROM customers c
        WHERE customer_id < 200;
    CLOSE v_cursor;
END;
/

-- Create function that causes recursive calls
CREATE OR REPLACE FUNCTION get_nested_customer_info(p_customer_id NUMBER)
RETURN VARCHAR2 AS
    v_info VARCHAR2(4000);
    v_segment VARCHAR2(20);
    v_total NUMBER;
BEGIN
    -- Recursive SQL calls
    SELECT customer_segment INTO v_segment
    FROM customers WHERE customer_id = p_customer_id;
    
    SELECT SUM(total_amount) INTO v_total
    FROM orders WHERE customer_id = p_customer_id;
    
    RETURN v_segment || ':' || NVL(v_total, 0);
EXCEPTION
    WHEN NO_DATA_FOUND THEN
        RETURN 'UNKNOWN';
END;
/

-- Grant execute on DBMS_LOCK for sleep functionality
-- Note: This needs to be done as SYSDBA
-- GRANT EXECUTE ON DBMS_LOCK TO app_user;

COMMIT;

EXIT;
