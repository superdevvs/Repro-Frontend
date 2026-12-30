# Continuous Reels in Marketing Studio

## Prepare a reviewed batch

Run this in the frontend checkout with Node and ffprobe available. Supply an approved gallery export and a private staging directory outside the site and both repositories.

```sh
node scripts/import-reviewed-reels.mjs /path/to/gallery/live.json /secure/studio-previews
```

Each template needs a Studio ID, its matching group, title, description, property check, 30 seconds of six or eight timed beats and at least one approved local film. Each film supplies a home label and relative MP4 path. An optional film plan replaces the beats, description and property check for that home. The importer skips pending entries. A partial export updates only the included ready stories. Review the footage, text, room sequence and publication rights before marking anything ready.

Commit the resulting `storyboards.json` and `reviewedFilms.json` under `src/features/marketing-studio/reels`. The latter stores hashes and labeled variants. The private staging directory contains `manifest.json` and the H.264 sources as `{templateId}/{sha256}.mp4`. Reusing the staging directory includes existing, still-referenced films in its manifest. Keep those files out of git, public static assets and client uploads.

For a Classic, supply its permanent `orderId` and group `Classics`. The importer updates `classicTours.json` and preserves the existing editor ID. For a repaired cut, set `replaces` to the exact earlier SHA-256 for the same template. The importer keeps unmentioned homes and records replacements in `filmAliases.json` so older links and saved projects can still resolve their film. Review both files before release.

List new Story and Clean versions together in that order. Mark the second film with `clean: true`. An extended preview requires a per-film `previewSeconds` matching the MP4 on both versions. Keep template seconds and beat totals at 30. A 44-second example therefore still generates a 30-second tour from the client’s listing. Run `node --test scripts/reviewed-film-import.test.mjs` to check partial imports and timing.

For human-led templates 1001 and 1002, a film can specify `presenter: "female"` or `presenter: "male"` with its own shot plan. Template-only links keep the original presenter. A replacement inherits the earlier film’s plan and presenter unless explicitly updated.

## Approved loops

Only Milo Gets a Vote, The Tabby Verdict, Pool Rules and Mission Backyard have loop editions. Keep the existing posters and earlier films. The private loop manifest adds a captioned master and a clean master per template. Verify and install these eight private files with the preview installer before releasing the frontend. Keep source media out of the repositories.

For new tours, use the customer's listing photos and an eight-beat plan. The opening lasts four seconds. Link the final five-second beat to the first photo. Follow a physical circuit, easing into turns and accelerating across open space. Use another side of a room when a full exterior route is unavailable. Never reverse the footage. The server moderates both stages and creates one quote. Save the 25-second take and five-second return receipts separately. The return uses frames from the new take itself. The editor gets a private, continuous master with editable captions.

Test each edition, including seeking across the wrap, switching versions during playback, choosing an older film and changing the shared photo. Keep generations behind the existing access and order controls.

## Release and verify

1. Release the matching backend and workers with Studio video authorization and the generation gates intact. Install the reviewed bundle through the private backend preview installer before publishing the frontend. Preserve files referenced by the previous release for rollback.
2. As an authorized test account, open a Story Reel and switch between the two Pool Rules homes. Check each preview, its matching shot plan and the presenter controls on phone and desktop. An unavailable demo falls back to a clearly labeled sample.
3. In a test environment, select released photos from a single listing or choose uploads. For layout templates 1105, 1109, 1110, 1111, 1112, 1114, 1115, 1116 and 1117, choose listing photos and select a released floor plan for that shoot. Plans remain separate from editable photography. The animated map in examples 1111 and 1114 is a separate finishing pass.
4. Review the room matches and edit the directions. The preview footage never becomes a generation input. Confirm the price against the saved order before approving. A continuous order is one 30-second portrait master. A single-shot repair uses the separate take path only on eligible templates when enabled.
5. Check that completed scenes use the same saved source with consecutive trim offsets and ambient sound. Edit a caption, save, reopen and check export before sharing. Use the saved order to recover a job if the original editor closed.
6. For templates 1111 and 1114, open **Map route** in the editor or under **Video options** on mobile. Mark each scene on the protected wall diagram and confirm that it is safe to display. The optional inset pulses at the chosen position for each scene. Studio saves the file and shoot IDs with normalized coordinates, then rechecks access to load the diagram. If access changes, retry or remove the map before export.

Run `npx vitest run src/features/marketing-studio/reels/` after every import. The suite compiles each published variant and checks its editable source windows. Also run the backend validator and a production frontend build before release.

For the cross-repository test, set `STUDIO_TEST_CONTINUOUS_ORDERS` to a new absolute JSON filename and run `npx vitest run src/features/marketing-studio/reels/continuous.test.tsx`. This exports 116 orders with synthetic file IDs, covering 115 stories and the second Pool Rules route. Run the backend `tests/Integration/ContinuousReelContractTest.php` with that variable pointing to the generated fixture. In Docker, mount the file read-only and use its path inside the container.
