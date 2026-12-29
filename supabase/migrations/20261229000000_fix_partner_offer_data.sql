-- Fix partner offer card to show real data
-- Returns pickup_zone, drop_point, total_amount, customer name and phone

create or replace function public.list_partner_offers()
returns table (
  offer_type text,
  job_id uuid,
  pickup_zone text,
  drop_point text,
  total_amount int,
  customer_name text,
  customer_phone text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    'Print'::text,
    pjo.job_id,
    po.pickup_zone,
    po.drop_point,
    po.total_amount,
    p.name as customer_name,
    au.phone as customer_phone,
    pjo.created_at
  from public.print_job_offers pjo
  join public.print_jobs pj on pj.id = pjo.job_id
  join public.print_orders po on po.id = pj.order_id
  join public.profiles p on p.id = po.customer_id
  join auth.users au on au.id = po.customer_id
  where pjo.partner_id = auth.uid()
    and pjo.status = 'OFFERED'
    and pjo.created_at > now() - interval '5 minutes'
    and pj.partner_id is null
    and pj.status = 'SEARCHING_PARTNER'
  union all
  select
    'Parcel'::text,
    pjo.job_id,
    po.pickup_zone,
    po.drop_point,
    po.total_amount,
    p.name as customer_name,
    au.phone as customer_phone,
    pjo.created_at
  from public.parcel_job_offers pjo
  join public.parcel_jobs pj on pj.id = pjo.job_id
  join public.parcel_orders po on po.id = pj.order_id
  join public.profiles p on p.id = po.customer_id
  join auth.users au on au.id = po.customer_id
  where pjo.partner_id = auth.uid()
    and pjo.status = 'OFFERED'
    and pjo.created_at > now() - interval '5 minutes'
    and pj.partner_id is null
    and pj.status = 'SEARCHING_PARTNER'
  order by created_at desc;
$$;

revoke execute on function public.list_partner_offers() from public, anon;
grant execute on function public.list_partner_offers() to authenticated;

notify pgrst, 'reload schema';
