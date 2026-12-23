-- Company OS: the app asks public.session() on start, before anyone has signed in,
-- to decide whether to show the sign-in screen. 000100 closed every API function
-- to anonymous visitors, so the live site stopped with "You don't have permission
-- to do this." For a visitor without a sign-in, session() returns only
-- {"authenticated": false}, so it is safe to let them call this one function.
grant execute on function public.session(jsonb) to anon;
