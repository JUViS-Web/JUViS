revoke all on function public.chat_user_directory() from anon;
revoke all on function public.chat_start_direct_conversation(uuid) from anon;
revoke all on function public.chat_list_conversations() from anon;
revoke all on function public.chat_mark_read(uuid) from anon;
grant execute on function public.chat_user_directory() to authenticated;
grant execute on function public.chat_start_direct_conversation(uuid) to authenticated;
grant execute on function public.chat_list_conversations() to authenticated;
grant execute on function public.chat_mark_read(uuid) to authenticated;