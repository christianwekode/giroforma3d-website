/**
 * Tablas de los pedidos y de los laminados. Se crean solas la primera vez que se usa la base de datos. Si
 * ya existen no se tocan: para cambiarlas hay que modificar también las que estén en marcha.
 * Los importes van en céntimos. Con la seguridad por filas activada y sin reglas, solo entra el dueño
 * de las tablas: si algún día están en Supabase, no quedan abiertas a su API pública.
 */
export const SCHEMA = `
do $do$ begin
  perform pg_advisory_xact_lock(733042);

  -- Resultados de Bambu Studio, para no repetir el mismo cálculo.
  if to_regclass('slices') is null then
    create table slices (
      key text primary key,
      estimate jsonb not null,
      created_at timestamptz not null default now()
    );
    alter table slices enable row level security;
  end if;

  if to_regclass('orders') is not null then
    return;
  end if;

  create table orders (
    id integer generated always as identity primary key,
    token text not null unique,
    access_key text not null,
    status text not null default 'review',
    name text not null,
    email text not null,
    phone text not null default '',
    options jsonb not null,
    model jsonb not null,
    estimate jsonb,
    approx_cents integer,
    piece_cents integer,
    shipping_cents integer,
    price_event integer,
    delivery jsonb,
    billing jsonb,
    checkout_session text,
    payment_intent text,
    paid_cents integer not null default 0,
    refunded_cents integer not null default 0,
    tracking_url text,
    finished_at timestamptz,
    status_before_dispute text,
    resolution text,
    repeating boolean not null default false,
    unread boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );
  create index orders_updated on orders (updated_at desc);
  create index orders_checkout on orders (checkout_session);

  create table order_events (
    id integer generated always as identity primary key,
    order_id integer not null references orders (id) on delete cascade,
    type text not null,
    author text not null,
    text text not null default '',
    data jsonb not null default '{}',
    created_at timestamptz not null default clock_timestamp()
  );
  create index order_events_order on order_events (order_id, id);

  create table order_files (
    id text primary key,
    order_id integer not null references orders (id) on delete cascade,
    event_id integer references order_events (id) on delete cascade,
    kind text not null,
    author text not null,
    name text not null,
    type text not null default '',
    size integer not null,
    created_at timestamptz not null default now()
  );
  create index order_files_order on order_files (order_id);

  create table order_file_parts (
    file_id text not null references order_files (id) on delete cascade,
    part integer not null,
    content bytea not null,
    primary key (file_id, part)
  );

  create table attempts (
    key text primary key,
    count integer not null,
    since timestamptz not null
  );

  alter table orders enable row level security;
  alter table order_events enable row level security;
  alter table order_files enable row level security;
  alter table order_file_parts enable row level security;
  alter table attempts enable row level security;
end $do$
`;
