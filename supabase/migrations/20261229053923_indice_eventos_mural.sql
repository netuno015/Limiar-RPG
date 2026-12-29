-- A chave única começa pelo usuário. Apresentações e remoções também
-- invalidam todos os sinais de uma campanha de uma vez.
set local lock_timeout = '2s';
create index mural_events_campaign_user_idx on public.mural_events (campaign_id, user_id);
