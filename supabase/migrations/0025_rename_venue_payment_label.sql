update public.payment_methods
set label = 'Confirm payment'
where code = 'venue'
  and label <> 'Confirm payment';
