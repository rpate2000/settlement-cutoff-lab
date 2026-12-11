-- One immutable decision-day instruction per logical ID.
-- Market minutes and system timestamps are fictitious. Revision applies to the
-- booking fixture, not status events emitted after the simulation clock starts.
WITH revision AS (
  SELECT i.*, ROW_NUMBER() OVER(PARTITION BY trade_id ORDER BY version DESC) AS rn
  FROM instruction_feed i
),
validated AS (
  SELECT r.*, c.cutoff_min,
  CASE WHEN kind='Receive' THEN -cash_lakh
       WHEN kind='Deliver' THEN cash_lakh ELSE 0 END AS signed_debit,
  CASE WHEN cutoff_min IS NULL THEN 'Unknown venue'
       WHEN service_estimate<=0 OR cash_lakh<0 OR booked_min<0
       THEN 'Invalid value'
       WHEN kind NOT IN ('Receive','Deliver','Entitlement') THEN 'Unknown instruction type'
       WHEN kind='Entitlement' AND cash_lakh<>0 THEN 'Unexpected entitlement cash'
       ELSE '' END AS validation_error
  FROM revision r LEFT JOIN dim_venue c ON c.venue=r.venue
  WHERE rn=1 AND cancelled=0
)
SELECT * FROM validated ORDER BY trade_id;
