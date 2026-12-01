update public.payment_methods
set label = 'GPay'
where code = 'venue'
  and label <> 'GPay';
