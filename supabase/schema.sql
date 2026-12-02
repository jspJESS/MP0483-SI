-- ============================================================================
-- DAM1 SISTEMAS QUEST — ESQUEMA SUPABASE (PostgreSQL + RLS)
-- ============================================================================
-- Instrucciones:
-- 1. Abre tu proyecto en Supabase -> SQL Editor -> New Query.
-- 2. Pega todo este contenido y pulsa "Run".
-- 3. Cuando te registres en la web con tu correo de profesora, ejecuta la
--    consulta del final (Paso 4) para darte el rol 'teacher'.
-- ============================================================================

-- 1. Tabla de perfiles (enlazada a auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  role text not null default 'student' check (role in ('student', 'teacher')),
  group_name text not null default 'DAM1',
  academic_year text not null default '2026-2027',
  xp integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Tabla de progreso por lección
create table if not exists public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  module_id text not null,
  lesson_id text not null,
  completed boolean not null default false,
  score integer not null default 100,
  attempts integer not null default 1,
  completed_at timestamptz not null default now(),
  unique(user_id, module_id, lesson_id)
);

-- 3. Configuración de módulos bloqueados/desbloqueados por la profesora
create table if not exists public.module_settings (
  module_id text primary key,
  is_unlocked boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id)
);

-- 4. Función auxiliar segura para comprobar si el usuario actual es profesor
-- (SECURITY DEFINER evita recursión infinita en las políticas RLS de profiles)
create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'teacher'
  );
$$;

-- 5. Trigger automático al registrar un usuario en Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'alumno'), '@', 1)),
    'student'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 6. Activar Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.module_settings enable row level security;

-- Políticas para PROFILES
drop policy if exists "Ver propio perfil o profesor ve todos" on public.profiles;
create policy "Ver propio perfil o profesor ve todos"
  on public.profiles for select
  using (auth.uid() = id or public.is_teacher());

drop policy if exists "Alumno actualiza solo su nombre o xp" on public.profiles;
create policy "Alumno actualiza solo su nombre o xp"
  on public.profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

-- Políticas para LESSON_PROGRESS
drop policy if exists "Alumno ve su progreso y profesor ve todos" on public.lesson_progress;
create policy "Alumno ve su progreso y profesor ve todos"
  on public.lesson_progress for select
  using (auth.uid() = user_id or public.is_teacher());

drop policy if exists "Alumno inserta su propio progreso" on public.lesson_progress;
create policy "Alumno inserta su propio progreso"
  on public.lesson_progress for insert
  with check (auth.uid() = user_id);

drop policy if exists "Alumno actualiza su propio progreso" on public.lesson_progress;
create policy "Alumno actualiza su propio progreso"
  on public.lesson_progress for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Políticas para MODULE_SETTINGS
drop policy if exists "Todos los usuarios autenticados ven el estado de módulos" on public.module_settings;
create policy "Todos los usuarios autenticados ven el estado de módulos"
  on public.module_settings for select
  to authenticated
  using (true);

drop policy if exists "Solo profesor modifica bloqueos de módulos" on public.module_settings;
create policy "Solo profesor modifica bloqueos de módulos"
  on public.module_settings for all
  using (public.is_teacher())
  with check (public.is_teacher());

-- 7. Configuración global del curso (por ejemplo: modo de ayuda en laboratorios)
create table if not exists public.course_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id)
);

alter table public.course_settings enable row level security;

drop policy if exists "Todos los usuarios autenticados leen configuración" on public.course_settings;
create policy "Todos los usuarios autenticados leen configuración"
  on public.course_settings for select
  to authenticated
  using (true);

drop policy if exists "Solo profesor modifica configuración" on public.course_settings;
create policy "Solo profesor modifica configuración"
  on public.course_settings for all
  using (public.is_teacher())
  with check (public.is_teacher());

-- ============================================================================
-- PASO 4 (MANUAL - UNA SOLA VEZ): ASCENDER TU CUENTA A PROFESORA
-- ============================================================================
-- Regístrate primero en la plataforma web con tu email. Después, descomenta
-- la línea siguiente sustituyendo el email por el tuyo y ejecútala aquí:
--
-- update public.profiles set role = 'teacher' where email = 'tu-email@centro.es';
--
-- ============================================================================
-- EXTRA: REINICIAR PROGRESO AL INICIO DE UN NUEVO CURSO ESCOLAR
-- ============================================================================
-- delete from public.lesson_progress;
-- update public.profiles set xp = 0 where role = 'student';
-- ============================================================================
