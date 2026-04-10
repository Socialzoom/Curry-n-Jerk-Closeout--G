-- Enable UUID ext09ension if not already active
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. `users` (Managers/Admins)
CREATE TABLE public.users (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name text NOT NULL,
    role text NOT NULL CHECK (role IN ('admin', 'manager')),
    pin_code text CHECK (char_length(pin_code) = 4),
    created_at timestamptz DEFAULT now() NOT NULL
);

-- 2. `staff` (The Roster)
CREATE TABLE public.staff (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL,
    role text NOT NULL CHECK (role IN ('server', 'bartender', 'support', 'kitchen')),
    is_active boolean DEFAULT true NOT NULL,
    outstanding_balance decimal(10,2) DEFAULT 0.00 NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL
);

-- 3. `banks` (Drawers & Digital Accounts)
CREATE TABLE public.banks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    type text NOT NULL CHECK (type IN ('physical', 'digital')),
    current_balance decimal(10,2) DEFAULT 0.00 NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL
);

-- 4. `transactions` (The Core Ledger)
CREATE TABLE public.transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_date date NOT NULL,
    manager_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    staff_id uuid REFERENCES public.staff(id) ON DELETE SET NULL,
    bank_id uuid NOT NULL REFERENCES public.banks(id) ON DELETE RESTRICT,
    type text NOT NULL CHECK (type IN ('payout', 'pay_in', 'foh_drop', 'expense', 'advance', 'shortage_logged', 'debt_repayment', 'safe_transfer')),
    expected_amount decimal(10,2),
    actual_amount decimal(10,2) NOT NULL,
    payment_method text NOT NULL CHECK (payment_method IN ('cash', 'cashapp', 'apple_pay')),
    receipt_url text,
    notes text,
    created_at timestamptz DEFAULT now() NOT NULL
);

-- 5. `daily_counts` (Morning Blind Counts)
CREATE TABLE public.daily_counts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_date date NOT NULL,
    bank_id uuid NOT NULL REFERENCES public.banks(id) ON DELETE CASCADE,
    manager_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    expected_balance decimal(10,2) NOT NULL,
    counted_balance decimal(10,2) NOT NULL,
    variance decimal(10,2) NOT NULL,
    notes text,
    created_at timestamptz DEFAULT now() NOT NULL
);

-- 6. `audit_logs` (The Immutable Edit Trail)
CREATE TABLE public.audit_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id uuid REFERENCES public.transactions(id) ON DELETE SET NULL,
    manager_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    action text NOT NULL CHECK (action IN ('edited', 'deleted')),
    old_data jsonb NOT NULL,
    new_data jsonb,
    created_at timestamptz DEFAULT now() NOT NULL
);

-- ==========================================
-- ROW LEVEL SECURITY (RLS)
-- ==========================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_counts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users full access for now
CREATE POLICY "Allow authenticated users full access" ON public.users FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow authenticated users full access" ON public.staff FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow authenticated users full access" ON public.banks FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow authenticated users full access" ON public.transactions FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow authenticated users full access" ON public.daily_counts FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow authenticated users full access" ON public.audit_logs FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ==========================================
-- TRIGGERS
-- ==========================================

-- Trigger Function: Update balances on transaction insert
CREATE OR REPLACE FUNCTION public.update_balances_on_transaction()
RETURNS TRIGGER AS $$
BEGIN
    -- 1. Update bank balance based on cash flow direction
    -- Inflows to the bank:
    IF NEW.type IN ('pay_in', 'foh_drop', 'debt_repayment') THEN
        UPDATE public.banks 
        SET current_balance = current_balance + NEW.actual_amount 
        WHERE id = NEW.bank_id;
        
    -- Outflows from the bank:
    ELSIF NEW.type IN ('payout', 'expense', 'advance') THEN
        UPDATE public.banks 
        SET current_balance = current_balance - NEW.actual_amount 
        WHERE id = NEW.bank_id;
        
    -- Note: 'safe_transfer' and 'shortage_logged' are left neutral by default here.
    -- If 'safe_transfer' creates an actual drop in this bank's balance, you might add it to outflows. 
    END IF;

    -- 2. Update staff outstanding balance
    IF NEW.staff_id IS NOT NULL THEN
        -- Staff owes more money (Advances & Shortages):
        IF NEW.type IN ('advance', 'shortage_logged') THEN
            UPDATE public.staff 
            SET outstanding_balance = outstanding_balance + NEW.actual_amount 
            WHERE id = NEW.staff_id;
            
        -- Staff pays back money:
        ELSIF NEW.type = 'debt_repayment' THEN
            UPDATE public.staff 
            SET outstanding_balance = outstanding_balance - NEW.actual_amount 
            WHERE id = NEW.staff_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create the trigger
CREATE TRIGGER after_transaction_insert
AFTER INSERT ON public.transactions
FOR EACH ROW
EXECUTE FUNCTION public.update_balances_on_transaction();
