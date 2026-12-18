-- Migration 20261228000000: Brevo email delivery for scorekeeper invitations.
--
-- The invitation list must never claim an email was sent unless the Brevo API
-- actually accepted the message. email_sent_at is set only AFTER a confirmed
-- 2xx from Brevo (via mark_scorekeeper_invitation_emailed), so the UI can show
-- "Emailed <date>" versus "Link only" truthfully across page reloads.
--
-- TEST PROJECT FIRST. Safe after 20261227000000.

begin;

alter table public.scorekeeper_invitations
  add column if not exists email_sent_at timestamptz;

-- Record a confirmed delivery. Organizer-only (same check as the other
-- invitation RPCs); the server action calls this after Brevo accepts a
-- message. The email address on the invitation stays display-only — no email
-- body or address is sent through the database.
create or replace function public.mark_scorekeeper_invitation_emailed(p_invitation uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.scorekeeper_invitations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in to manage invitations.';
  end if;
  select * into v_row from public.scorekeeper_invitations where id = p_invitation;
  if not found then
    raise exception 'Invitation not found';
  end if;
  if not public.kh_is_tournament_boss(v_row.tournament_id) then
    raise exception 'Only the tournament owner or a manager can manage invitations';
  end if;

  update public.scorekeeper_invitations
     set email_sent_at = now()
   where id = p_invitation;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'scorekeeper_invitation.emailed', 'scorekeeper_invitation', p_invitation,
          jsonb_build_object('email', v_row.email));
end;
$$;

revoke all on function public.mark_scorekeeper_invitation_emailed(uuid) from public, anon;

grant execute on function public.mark_scorekeeper_invitation_emailed(uuid) to authenticated;

commit;
