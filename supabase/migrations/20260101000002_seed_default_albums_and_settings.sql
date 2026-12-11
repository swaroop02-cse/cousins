-- COUSINS FOREVER ❤️ — Seed Default Albums and Admin Settings

insert into public.albums (title, description, visibility, tags, is_default)
values
  ('Childhood Memories', 'Early days, backyard adventures, and throwback snapshots from when we were little.', 'family', array['childhood', 'throwback'], true),
  ('Cousins Together', 'Every hangout, late-night talk, and spontaneous cousins meetup.', 'family', array['cousins', 'together'], true),
  ('Family Functions', 'Reunions, anniversaries, and big family get-togethers.', 'family', array['family', 'functions'], true),
  ('Birthday Celebrations', 'Cakes, candles, surprises, and another year of memories.', 'family', array['birthdays', 'celebrations'], true),
  ('Weddings', 'Dressed up, dancing, and celebrating love in the family.', 'family', array['weddings', 'celebrations'], true),
  ('Vacations & Trips', 'Road trips, beaches, mountains, and unforgettable family getaways.', 'family', array['vacations', 'travel'], true),
  ('College Memories', 'Campus days, graduations, and milestones.', 'family', array['college', 'milestones'], true),
  ('Festival Celebrations', 'Lights, traditions, food, and festive joy together.', 'family', array['festivals', 'traditions'], true),
  ('Funny Moments', 'Candid bloopers, inside jokes, and moments that still make us laugh.', 'family', array['funny', 'candid'], true),
  ('Random Memories', 'Everyday snapshots that deserve to be remembered forever.', 'family', array['random', 'everyday'], true),
  ('Group Photos', 'Everyone smiling in one frame.', 'family', array['group', 'portraits'], true),
  ('Special Moments', 'Heartfelt milestones and treasured family keepsakes.', 'family', array['special', 'keepsakes'], true)
on conflict do nothing;

insert into public.app_settings (key, value)
values
  ('upload_rules', '{
    "maxFileSizeMb": 25,
    "allowedFormats": ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"],
    "storageQuotaGb": 10,
    "storageWarningPercent": 80,
    "allowMemberUploads": true,
    "allowMemberAlbumCreation": true,
    "duplicateCheckEnabled": true
  }'::jsonb)
on conflict (key) do nothing;
