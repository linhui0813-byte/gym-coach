# Exercise blacklist 2.7.1 deployed

Hui explicitly authorized deployment after commit dc7ef7a was presented for approval. Pushed commit dc7ef7a3e32e557c30ce17ab9f9cb3af06417013 to origin/main and verified the remote SHA. No unrelated TDD Guardian plugin changes were committed or pushed.

Cloudflare deployment b302572a-091c-4084-86f4-af6e2c1c928c completed successfully for that exact commit. GitHub Cloudflare Pages check 128441038253 reported completed/success. Production URL: https://hui-gym-coach-routine.pages.dev/.

The unchanged approved source had 481 passing unit tests, 410 integration tests and 37 Firebase tests. The final push lane added 15 passing Chrome tests, 943 total. CF_PAGES=1 CI=true npm run build passed. No source edits were needed in the deployment turn.

After provider completion, all twelve public release HTML/JS/CSS/catalog files returned HTTP 200 and matched local SHA-256 hashes. The public display catalog has exactly 77 entries and excludes spike-290ac902-a167-4425-bf68-da599a249a98. Its old image URL /media/illustrations/spike-290ac902-a167-4425-bf68-da599a249a98/v1-72e9727090a3.png returns HTTP 302 with Location /#exercise-library, rather than cached image bytes. Artifact reports: /tmp/gym-2.7.1-release-artifacts.json and /tmp/gym-2.7.1-live-artifacts.json.

Ego Browser TaskSpace 5 verified the production library at 1280x900 and 390x844. Five Glutes cards remain; Gluteus maximus has three. The blacklisted card is absent. Remaining images decoded successfully; filters and image enlargement worked, with no horizontal overflow and no observed console errors or exceptions. Screenshots inspected: /tmp/gym-2.7.1-live-desktop.png and /tmp/gym-2.7.1-live-mobile.png. No workout data, account state or existing user tabs were modified.

Dedicated task.finish({keep:[]}) returned closedSpace true, closed p1 and retained no unmanaged pages. This production check required no preview server. The release is complete.
