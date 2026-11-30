create schema rune_forge_private;
revoke all on schema rune_forge_private from public, anon, authenticated;
grant usage on schema rune_forge_private to service_role;

create table rune_forge_private.players (
  id uuid primary key default gen_random_uuid(),
  nickname text not null check (char_length(nickname) between 2 and 20),
  nickname_key text not null unique,
  session_hash text not null unique,
  session_expires_at timestamptz not null default (now() + interval '365 days'),
  proof_hash text not null,
  activation_hash text unique,
  activation_expires_at timestamptz,
  game_state jsonb not null,
  revision integer not null default 0 check (revision >= 0),
  last_request uuid,
  last_event jsonb,
  best_level smallint not null default 0 check (best_level between 0 and 20),
  achieved_at timestamptz,
  check ((best_level = 0) = (achieved_at is null)),
  check ((activation_hash is null) = (activation_expires_at is null))
);

create index rune_forge_players_ranking
  on rune_forge_private.players (best_level desc, achieved_at, id)
  where best_level > 0;

alter table rune_forge_private.players enable row level security;
revoke all on table rune_forge_private.players from public, anon, authenticated, service_role;
grant select, insert, update on table rune_forge_private.players to service_role;

create function public.rf_player(p_session text) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'nickname', p.nickname, 'state', p.game_state, 'revision', p.revision,
    'bestLevel', p.best_level, 'lastRequest', p.last_request, 'event', p.last_event
  )
  from rune_forge_private.players as p
  where p.session_hash = p_session and p.session_expires_at > now();
$$;

create function public.rf_register(p_nickname text, p_nickname_key text, p_session text, p_proof text, p_state jsonb)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
begin
  insert into rune_forge_private.players (nickname, nickname_key, session_hash, proof_hash, game_state)
  values (p_nickname, p_nickname_key, p_session, p_proof, p_state)
  on conflict do nothing;

  if exists (
    select 1 from rune_forge_private.players
    where session_hash = p_session and proof_hash = p_proof and nickname_key = p_nickname_key
  ) then
    return public.rf_player(p_session);
  end if;
  return null;
end;
$$;

create function public.rf_save(p_session text, p_revision integer, p_request uuid, p_state jsonb, p_best integer, p_event jsonb)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
begin
  update rune_forge_private.players
  set game_state = p_state,
      revision = revision + 1,
      last_request = p_request,
      last_event = p_event,
      achieved_at = case when p_best > best_level then clock_timestamp() else achieved_at end,
      best_level = greatest(best_level, p_best)
  where session_hash = p_session
    and session_expires_at > now()
    and revision = p_revision
    and last_request is distinct from p_request;

  return public.rf_player(p_session);
end;
$$;

create function public.rf_claim(p_activation text, p_session text, p_proof text)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
begin
  update rune_forge_private.players
  set session_hash = p_session,
      session_expires_at = now() + interval '365 days',
      proof_hash = p_proof,
      activation_hash = null,
      activation_expires_at = null
  where activation_hash = p_activation and activation_expires_at > now();

  if exists (
    select 1 from rune_forge_private.players
    where session_hash = p_session and proof_hash = p_proof
  ) then
    return public.rf_player(p_session);
  end if;
  return null;
end;
$$;

create function public.rf_ranking(p_session text) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with own as (
    select p.id, p.nickname, p.best_level, p.achieved_at
    from rune_forge_private.players as p
    where p.session_hash = p_session and p.session_expires_at > now()
  ), top as (
    select p.nickname, p.best_level,
           row_number() over (order by p.best_level desc, p.achieved_at, p.id) as place
    from rune_forge_private.players as p
    where p.best_level > 0
    order by p.best_level desc, p.achieved_at, p.id
    limit 50
  )
  select jsonb_build_object(
    'leaders', coalesce((
      select jsonb_agg(jsonb_build_object('rank', place, 'nickname', nickname, 'bestLevel', best_level) order by place)
      from top
    ), '[]'::jsonb),
    'player', jsonb_build_object(
      'nickname', own.nickname,
      'bestLevel', own.best_level,
      'rank', case when own.best_level > 0 then 1 + (
        select count(*) from rune_forge_private.players as p
        where p.best_level > 0 and (
          p.best_level > own.best_level or
          (p.best_level = own.best_level and (p.achieved_at, p.id) < (own.achieved_at, own.id))
        )
      ) end
    )
  )
  from own;
$$;

-- Only the SQL administrator may match a player's proof and issue an activation.
create function rune_forge_private.issue_recovery(p_nickname text, p_proof text)
returns text
language plpgsql security invoker set search_path = ''
as $$
declare
  activation text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if p_proof is null or p_proof !~ '^[a-fA-F0-9]{32}$' then
    return null;
  end if;

  update rune_forge_private.players
  set activation_hash = encode(sha256(convert_to(activation, 'UTF8')), 'hex'),
      activation_expires_at = now() + interval '15 minutes'
  where nickname_key = lower(normalize(btrim(p_nickname), NFKC))
    and proof_hash = encode(sha256(convert_to(lower(p_proof), 'UTF8')), 'hex');

  return case when found then activation else null end;
end;
$$;

revoke execute on function public.rf_player(text),
  public.rf_register(text, text, text, text, jsonb),
  public.rf_save(text, integer, uuid, jsonb, integer, jsonb),
  public.rf_claim(text, text, text), public.rf_ranking(text)
  from public, anon, authenticated, service_role;
grant execute on function public.rf_player(text),
  public.rf_register(text, text, text, text, jsonb),
  public.rf_save(text, integer, uuid, jsonb, integer, jsonb),
  public.rf_claim(text, text, text), public.rf_ranking(text)
  to service_role;

revoke execute on function rune_forge_private.issue_recovery(text, text)
  from public, anon, authenticated, service_role;
