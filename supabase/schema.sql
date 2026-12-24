-- =====================================================================
-- Schema completo del proyecto Noticias IA.
-- Ejecutar en Supabase SQL Editor en orden.
-- Idempotente: se puede re-ejecutar sin perder datos.
-- =====================================================================

-- 1. Extensiones
create extension if not exists vector;       -- pgvector para embeddings

-- 2. Tabla principal
create table if not exists public.resumenes (
    id            bigserial primary key,
    tipo          text not null check (tipo in ('noticia', 'video')),
    id_url        text unique not null,
    titulo        text not null,
    resumen       text not null,
    texto_original text,                                   -- guardamos para re-resumir en el futuro
    lang          text,                                    -- idioma detectado (en, es, ...)
    categoria     text,                                    -- producto, investigacion, regulacion, ...
    fuente        text,
    autor         text,
    imagen_url    text,
    url_canonica  text,
    embedding     vector(384),                             -- multilingual MiniLM, dim 384
    cluster_id    bigint,                                  -- agrupa items que cubren la misma historia
    needs_review  boolean not null default false,          -- entidades del resumen no validadas en el original
    utilidad      text check (utilidad in ('util', 'contexto', 'ruido')), -- para quien trabaja con IA; null: sin juzgar
    para_que      text,                                    -- sin uso: la llenaba el primer control de utilidad
    juicio        jsonb,                                   -- nota de 0 a 100 que decide `utilidad`, y la de cada modelo
    published_at  timestamptz,
    created_at    timestamptz not null default now()
);

-- 3. Índices
create index if not exists idx_resumenes_published_at on public.resumenes (published_at desc nulls last);
create index if not exists idx_resumenes_created_at   on public.resumenes (created_at desc);
create index if not exists idx_resumenes_tipo         on public.resumenes (tipo);
create index if not exists idx_resumenes_fuente       on public.resumenes (fuente);
create index if not exists idx_resumenes_categoria    on public.resumenes (categoria);
create index if not exists idx_resumenes_lang         on public.resumenes (lang);
create index if not exists idx_resumenes_cluster      on public.resumenes (cluster_id) where cluster_id is not null;

-- Búsqueda full text sobre título + resumen (modo simple, multilingüe básico).
create index if not exists idx_resumenes_fts on public.resumenes
using gin (to_tsvector('simple', coalesce(titulo, '') || ' ' || coalesce(resumen, '')));

-- Índice ANN para búsqueda semántica (HNSW si tu Postgres lo soporta, ivfflat como fallback).
-- Supabase >= 15 con pgvector >= 0.5 tiene HNSW.
do $$
begin
    if not exists (
        select 1 from pg_indexes
        where schemaname = 'public' and indexname = 'idx_resumenes_embedding'
    ) then
        execute 'create index idx_resumenes_embedding on public.resumenes
                 using hnsw (embedding vector_cosine_ops)';
    end if;
exception when others then
    -- Si HNSW no está disponible, caer a ivfflat (requiere ANALYZE primero).
    execute 'create index if not exists idx_resumenes_embedding on public.resumenes
             using ivfflat (embedding vector_cosine_ops) with (lists = 100)';
end$$;

-- 5. Tabla de logs de ejecución del scraper (observabilidad)
create table if not exists public.scraper_runs (
    id            bigserial primary key,
    started_at    timestamptz not null default now(),
    finished_at   timestamptz,
    candidates    int not null default 0,
    nuevos        int not null default 0,
    insertados    int not null default 0,
    errores       int not null default 0,
    notas         text
);

create index if not exists idx_scraper_runs_started on public.scraper_runs (started_at desc);

-- 5b. URLs ya evaluadas y rechazadas. El scraper las salta para no volver a
-- gastar cuota del LLM en ellas. Si cambias el criterio del prompt y quieres
-- que las reevalúe: delete from public.descartados;
create table if not exists public.descartados (
    id_url        text primary key,
    motivo        text not null,                           -- tema, calidad
    created_at    timestamptz not null default now()
);

-- Permiso explícito: en los proyectos con el cambio de Supabase de 2026, las
-- tablas nuevas nacen sin permisos, ni siquiera para service_role.
grant select, insert on public.descartados to service_role;

-- =====================================================================
-- 6a. RPC para listado de la home con agrupamiento por cluster en SQL
-- =====================================================================
-- Antes hacíamos collapseClusters() en JS tras el fetch, lo que hacía
-- que el `count` y la paginación quedaran desincronizados con el número
-- real de cards visibles. Esta RPC hace el DISTINCT ON cluster_id en
-- Postgres y devuelve también el total post-agrupamiento (vía window
-- function count() over()).
--
-- p_q encuentra los textos que contienen todas sus palabras, en cualquier
-- orden y sin mirar tildes. La ñ sí cuenta: «año» no es «ano». La web marca
-- lo encontrado con la misma regla (frontend/lib/busqueda.ts).
--
-- p_util deja solo lo que más puede servir a quien trabaja con IA, con la misma
-- regla que SOLO_UTILES en frontend/lib/queries.ts.

-- Quita la versión anterior, sin p_util. Si conviven las dos, la API no sabe
-- cuál elegir cuando no se pide.
drop function if exists public.fetch_resumenes_grouped(text, text, text, text, int, int);

create or replace function public.fetch_resumenes_grouped(
    p_tipo      text    default null,
    p_fuente    text    default null,
    p_categoria text    default null,
    p_q         text    default null,
    p_limit     int     default 24,
    p_offset    int     default 0,
    p_util      boolean default false
)
returns table (
    id            bigint,
    tipo          text,
    id_url        text,
    titulo        text,
    resumen       text,
    fuente        text,
    autor         text,
    imagen_url    text,
    url_canonica  text,
    categoria     text,
    lang          text,
    cluster_id    bigint,
    needs_review  boolean,
    published_at  timestamptz,
    created_at    timestamptz,
    total_count   bigint
)
language sql stable
as $$
    with palabras as materialized (
        select palabra
        from regexp_split_to_table(
            translate(lower(coalesce(p_q, '')), 'áéíóúü', 'aeiouu'), '\s+'
        ) palabra
        where palabra <> ''
    ),
    grouped as (
        -- DISTINCT ON con coalesce(cluster_id, -id): los items sin cluster
        -- mantienen su propio "grupo" virtual (-id es único por fila).
        select distinct on (coalesce(r.cluster_id, -r.id))
            r.id, r.tipo, r.id_url, r.titulo, r.resumen,
            r.fuente, r.autor, r.imagen_url, r.url_canonica,
            r.categoria, r.lang, r.cluster_id, r.needs_review,
            r.published_at, r.created_at
        from public.resumenes r
        where (p_tipo      is null or r.tipo = p_tipo)
          and (p_fuente    is null or r.fuente = p_fuente)
          and (p_categoria is null or r.categoria = p_categoria)
          and (p_util is not true or (r.utilidad = 'util' and r.categoria <> 'opinion'))
          and not exists (
                select 1 from palabras p
                where strpos(
                    translate(lower(r.titulo || ' ' || r.resumen), 'áéíóúü', 'aeiouu'),
                    p.palabra
                ) = 0
              )
        order by coalesce(r.cluster_id, -r.id),
                 r.published_at desc nulls last,
                 r.created_at desc
    )
    select g.*, count(*) over() as total_count
    from grouped g
    order by g.published_at desc nulls last, g.created_at desc
    limit p_limit offset p_offset;
$$;

-- El drop se lleva también los permisos. anon es la web; service_role, el scraper.
grant execute on function
    public.fetch_resumenes_grouped(text, text, text, text, int, int, boolean)
    to anon, service_role;

-- =====================================================================
-- 6b. RPC para búsqueda semántica
-- =====================================================================
-- La usa la web (búsqueda por significado, con filtros).
--
-- El CTE es MATERIALIZED a propósito: mide la distancia de todas las filas
-- que pasan los filtros. Con el índice HNSW, Postgres tomaría primero los ~40
-- vecinos más cercanos y filtraría después: con dos filtros puestos se
-- quedaría casi sin resultados aunque hubiera decenas.

-- Quita la versión anterior, sin filtros. Si conviven las dos, la API no sabe
-- cuál elegir cuando no se pone ninguno.
drop function if exists public.match_resumenes(vector, int, float);

create or replace function public.match_resumenes(
    query_embedding vector(384),
    match_count     int   default 24,
    similarity_min  float default 0.5,
    p_tipo          text  default null,
    p_fuente        text  default null,
    p_categoria     text  default null
)
returns table (
    id            bigint,
    tipo          text,
    id_url        text,
    titulo        text,
    resumen       text,
    fuente        text,
    autor         text,
    imagen_url    text,
    url_canonica  text,
    categoria     text,
    lang          text,
    cluster_id    bigint,
    needs_review  boolean,
    published_at  timestamptz,
    created_at    timestamptz,
    similarity    float
)
language sql stable
as $$
    with candidatos as materialized (
        select r.id, r.embedding <=> query_embedding as distancia
        from public.resumenes r
        where r.embedding is not null
          and (p_tipo      is null or r.tipo = p_tipo)
          and (p_fuente    is null or r.fuente = p_fuente)
          and (p_categoria is null or r.categoria = p_categoria)
    )
    select
        r.id, r.tipo, r.id_url, r.titulo, r.resumen, r.fuente, r.autor,
        r.imagen_url, r.url_canonica, r.categoria, r.lang, r.cluster_id,
        r.needs_review, r.published_at, r.created_at,
        1 - c.distancia as similarity
    from candidatos c
    join public.resumenes r on r.id = c.id
    where 1 - c.distancia >= similarity_min
    order by c.distancia
    limit match_count;
$$;

-- El drop se lleva también los permisos. anon es la web; service_role, el scraper.
grant execute on function
    public.match_resumenes(vector, int, float, text, text, text)
    to anon, service_role;

-- =====================================================================
-- 7. RLS
-- =====================================================================
alter table public.resumenes  enable row level security;
alter table public.scraper_runs enable row level security;
alter table public.descartados enable row level security;

-- Lectura pública anónima de resúmenes.
drop policy if exists "anon_read_resumenes" on public.resumenes;
create policy "anon_read_resumenes" on public.resumenes
    for select using (true);

-- scraper_runs y descartados no tienen políticas: con RLS activo, solo
-- service_role puede leerlas y escribir en ellas.

-- =====================================================================
-- 8. Migración para esquemas antiguos (añadir columnas si faltan)
-- =====================================================================
alter table public.resumenes add column if not exists texto_original text;
alter table public.resumenes add column if not exists lang text;
alter table public.resumenes add column if not exists categoria text;
alter table public.resumenes add column if not exists embedding vector(384);
alter table public.resumenes add column if not exists cluster_id bigint;
alter table public.resumenes add column if not exists needs_review boolean not null default false;
alter table public.resumenes add column if not exists utilidad text check (utilidad in ('util', 'contexto', 'ruido'));
alter table public.resumenes add column if not exists para_que text;
alter table public.resumenes add column if not exists juicio jsonb;
