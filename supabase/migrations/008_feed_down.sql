-- Reversão da 008: remove o feed (participação, comentários e curtidas).
-- Os treinos não são tocados. Os avisos de comentário já enviados são apagados.
-- Os desafios da turma (009) dependem do feed e saem junto; as metas ficam.
drop function if exists public.challenge_board(uuid);
drop table if exists public.feed_challenges;
drop function if exists private.fill_feed_challenge();
drop function if exists public.feed_posts(timestamptz, int);
drop function if exists public.feed_comment_list(uuid);
drop table if exists public.feed_likes;
drop table if exists public.feed_comments;
drop table if exists public.feed_members;
drop function if exists private.notify_feed_comment();
drop function if exists private.fill_feed_member();
drop function if exists private.can_see_feed_log(uuid);
drop function if exists private.can_use_feed();
drop function if exists private.feed_log_owner(uuid);
drop function if exists private.feed_group();
delete from public.app_notifications where kind = 'feed_comment';
