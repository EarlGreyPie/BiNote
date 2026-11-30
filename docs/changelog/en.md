# Changelog

What changed in each BiNote version, from 1.0.0 on. Earlier versions (beta and rc) are written only in Korean, in [CHANGELOG.md](../../CHANGELOG.md). A new version applies when you reopen the app. You can see your version at the bottom of Settings or under ? → About BiNote.

## 1.1.0-beta.3 (2026-11-30)

The third beta of 1.1. It is released only on the beta page (beta.binote.pages.dev).

### New
- **Added a free basic sound for when you have no soundpack.** Download it once from the notice that appears when you press Play, or from Settings → Soundpacks (about 1.2 MB). It is not the game's sound, and every place where it plays says so (track instrument name, status bar, WAV save notice). Soundpacks you load always come first, and instruments known only by number (such as instruments of the .2/.3 packs) are not replaced with the basic sound.

### Added to Labs
- **Switch game (Mabinogi PC) (back on)**: the feature hidden in 1.1.0-beta.1 and beta.2 is back in Labs, with its calculation rebuilt. Choose the game for the song from Labs menu → Game. Mabinogi PC is assumed to read length numbers on a grid of 384 ticks per whole note.
  - Switching games changes only the song's game label. Notes, tempo and source text do not change by a single character, and switching back to Mobile gives exactly the original song. Source text written for another game is kept and shown as this game's text.
  - Notes that do not fit the tick grid, such as quintuplets, keep their exact lengths in the song; only the text for the game, the clipboard and Fit the character limit write them in tick form.
  - When you edit text in the MML editor, only the notes you touched take the text's values; untouched notes keep their exact lengths. If the text cannot be matched to the song and the whole track has to be read from the text, it tells you how many notes became tick values (Undo reverts it).
  - If an edit would turn the song's exact note lengths into tick values, the edit is not made and you are told. Lengths you set yourself in the editor, the info panel or the tab, and snapping to the grid, go in as you set them.
- **Join another song (back on)**: the feature hidden in 1.1.0-beta.2 is back in Labs, with its calculation rebuilt. From File → "Join another song…" (or the bar-number row menu, or the Paste MML@ window), paste a bar range of another song (.mme, .mml or .mmi file, or MML@ text) from a chosen bar of this song. Pick a destination track for each source track; tempo, meter, key and markers come along too. One undo reverts it.
  - Before pasting it checks the result on its own: if sound outside the paste range, a track length (end rests), tempo, meter or memos would change, it leaves the song as it is and says why.
  - End rests (score length) of the receiving and source tracks are kept, and a tempo written between end rests stays in place.
  - The paste bar starts as the bar after the song ends (end rests included).
  - When an overwrite does not end on this song's bar line, it warns that later bar lines shift, even when the meter is brought along. Tempos outside the game's tempo range are flagged in the preview.

### Changes
- **Labs is on from the start in the beta.** The beta is where you try new features first, so if you have never touched the Labs switch, it starts on. Turn it off in Settings → Labs and that choice is kept, even when the next beta comes. The beta notice on the start screen says so too. The regular version still starts with Labs off.
- **Gradual tempo (rit./accel.) moved from Labs to Song → Tempo ▸, and you can now type bars.** Before, the window opened only with a loop range or selected notes. Now it always opens while a song is open, and you pick the spot in the **Bars** row at the top of the window (Loop range as is, Selected bars only, Selected notes, Type bars).
  - Several ranges such as `12-16, 24-25` get one ramp each, with a single undo. You can also start from a beat, as in `16:3-17` (bar 16 beat 3 to the end of bar 17; half beats work too).
  - **Start** is the tempo at that spot (default) or a value, and **End** is a % of the start or a value, so ranges that start at different tempos slow down by the same ratio.
  - **Don't split notes** (on by default): steps that fall in the middle of a note are skipped and tempos are written only where a note or rest starts, so notes are not split with &. Fewer characters are added and fewer scores fail to take the tempo.
  - The window shows a step graph and the start → end tempo of each range, and warns before applying about scores that cannot take a tempo.
- **Cut short** goes through the same check: if a track or score would get shorter, or tempo or memos would change, the song is left as it is.

## 1.1.0-beta.2 (2026-11-30)

The second beta of 1.1. It is released only on the beta page (beta.binote.pages.dev). All new features are in **Labs** and are off at first.

Mabinogi PC support (Switch game) needs more work and will come in 1.1.0-beta.3. It is still not shown in this beta.

### Added to Labs
- **Select notes by condition**: Open it from the Edit menu (with Labs on) or the Labs menu. It selects the notes that match conditions such as pitch, length, volume (v) and beat position, within the selection, the loop range, the score or the whole song. It only selects and does not change the song, so after selecting you fix those notes with tools such as Adjust volume.
- **Snap selected notes to grid**: Snaps the start or end of the selected notes to the grid, or moves whole notes onto it, with a choice of strength and swing. It warns beforehand if a length the game can't use would appear. One undo reverts it.
- **Cut short (mute/gate imitation)**: Writes the selected notes shorter than they were and leaves the rest as a rest. Cut by a ratio or a fixed length, only at phrase ends, or leave a quiet ghost note. Each track's character count before and after is shown.
- **Tied trill shapes and mixed re-attacks**: With "Tie with &" on in the trill/tremolo window, you can choose a shape (Alternate, Bend up from below, Up and back, Trill at the end, Droop at the end) and mix in re-attacks. Notes that would cross a timbre boundary are skipped and counted. Not yet checked with in-game recordings.
- **Major/minor change**: Keeps the tonic and turns a major song into the parallel minor, or a minor song into major (only the 3rd, 6th and 7th scale degrees move a semitone). Choose the kind of minor scale, and for the whole song the key signatures can change too. One undo reverts it.
- **Listen closer in Merge chords**: Adds a "Highlight dropped" button, a playhead on the strip and a bar picture to Fit the character limit → Merge chords, and while the tab is open shows the notes to be dropped with a red dashed outline on the piano roll. The song is not changed.
- **Export as game slots**: Shows the paste order in the Export MML window as the list of game score slots. On a wide screen slots 1-6 sit next to the track list, and silent tracks and empty slots that come along with a music box or gramophone score show as grey rows. The song is not changed.
- **Sustain pedal in MIDI keyboard recording**: Notes released while the pedal is down are extended until the pedal is released (or the same key is struck again), the same rule as MIDI file import. Choose in the new **Pedal** box on the recording bar.
  - **Trim tails first** (default): When tracks run short, the pedal tails (the part after you lift your finger) are shortened before any played note is dropped. The earliest tail goes first, and the lowest sounding note goes last. Tails never drop a played note or add a score.
  - **Keep full length**: Tails take up tracks like played notes, and overflow follows the "If too many" setting. With "Spill into next score", the full pedal sound is kept across several scores.
  - **Ignore**: The pedal does not change lengths (as before).
  - Tails never erase existing notes; they end before them. Replace recording clears bars by the length you actually held. Tails are drawn lighter while you play.
  - While the pedal is down, the key sound keeps ringing after you lift your finger (also when not recording). Half pedaling is treated as just down or up.

### Changed
- **A beta notice now appears at the top of the start screen on the beta page.** It shows the beta version and build, with a link straight to the beta bug report (issue) form. It does not appear on the official page.
- **When you install the beta page as an app, it is named "BiNote 바이노트 베타" ("BiNote 베타" on the home screen) and its icon has a BETA badge.** The beta page has a different address, so it installs as a separate app and you can keep both.
- **Saving to MabiIcco writes in MabiIcco tick math.** With "Write with MabiIcco tick math" in the Save to MabiIcco dialog (on at first), 5- and 7-tuplets and lengths such as l5 are written in the math MabiIcco reads, so they end exactly on the beat in MabiIcco too. The song does not change. Turned off, the file is the same as before.
- **MIDI files are read and written more carefully.** A cut or broken MIDI file no longer makes stray notes; BiNote tells you why it can't be read. A channel that changes instrument partway is split into one part per instrument. Compressed MusicXML (.mxl) has a size limit. When saving as MIDI, notes so short they would become 0 ticks are kept as 1 tick.
- **What MIDI import and save drop or change is shown in one list.** Pitch bends, channel volume (CC7), expression (CC11) and bank selects that are not imported, instrument changes partway through, and notes folded by octaves or lengthened to 1 tick when saving each get a row, and the place buttons take you to that bar.
- **"Selected notes" in Transpose, Adjust volume, Fit to key and Chord attenuation now include notes selected together on other tracks**, when you select notes on several tracks in the piano roll by dragging the bar number row or with Select notes by condition.
- **When you move a line in the paste order list, it slides to its new slot and briefly flashes where you dropped it.** Before, lines jumped instantly, so it was hard to notice that anything moved. This works the same for dragging ⠿ and for ▲ ▼.
- **Lines you moved get a different color.** A line you dragged or moved with ▲ ▼ gets a colored bar on the left and a filled slot number, and the slot number in the track list above uses the same color. Lines that were only pushed aside keep their color, so you see just what you moved. Hover over a line to see which slot it had in song order.
  - Going back to song order removes the color.
  - If reduce motion is on in your device settings, lines do not slide; only the color changes.
- **You can insert and delete a bar at the very start of the song after pressing ⏮ (Back to start).** Before, pressing ⏮ cleared the cursor, so the Insert bar / Delete bar buttons turned off, and the same happened right after opening a song. You press ⏮ to insert a bar at the start, but that was exactly when you could not.
  - Now, with no cursor, insert and delete work at the start of the song. While a song is open the buttons are always on.
  - Pressing ⏮ scrolls the piano roll (and the tab cursor in tab view) to the start, so you see the inserted bar right away.
  - Inserting at the start still keeps the first tempo at the start, and the reference audio and background video offsets move along as before.
- **Added shortcuts for Insert bar / Delete bar: Alt+I to insert, Alt+Shift+I to delete.** They are the same in both key presets (BiNote default and MabiIcco compatible), and you can change them in key settings. If you already put Alt+I on another command, your setting still wins.
- **Added Insert bar and Delete bar to the Song menu** (just above Delete bars…, with the shortcut shown). On narrow windows (laptops, iPad) the toolbar buttons hide in the ⋯ menu, and in tab view they were not there at all, but the Song menu is always there whatever the width or view. The wide-screen toolbar buttons and the ⋯ menu items stay as they were.
  - In tab view it works at the tab cursor (otherwise the edit cursor, and the song start if there is neither).
- **On the tab, a note joined with & at the same pitch, `(5)`, is now called a "slur" instead of "held".** The tab help, the L (tie) button description and the guidebook all use the same name. A join at a different pitch, `5/7`, is still a slide.
  - Only the name changed. Your song and the exported MML do not change.

### Fixes
- **In MIDI keyboard recording, holding a key down after playing about halfway through a song made the sound and input come late (lag).** This is fixed (the same fix as 1.0.1): the work that split all notes played so far into tracks every 0.1 seconds while a key is held is now much faster. The notes, tracks and v that get placed are exactly the same as before.
- **Deleting or moving a tempo could silently shorten another track's trailing rest, cutting the end of the song.** When the tempo written right after a trailing rest (the t80 in `c4r4t80`) was removed, that rest became the last thing in the text and the game left it out of the length (deleting in the tempo list, tidying tempos and so on).
  - Such tracks now get rests and the tempo at that spot up to their original end. The notes stay the same, and the deleted tempo stays deleted.
- **Inserting a bar between notes joined with &, or deleting a bar in the middle of such a chain, changed the volume of the later note.** The game ignores a v written after & and keeps the first note's v, but when bar insert or delete broke the &, the later note started again at its own written v (for example, inserting a bar after the first bar of `v8c1&v4c1` made the second c quieter at v4). Now, as when moving or cutting notes, a note cut off from its chain gets the v of the chain's first note.

## 1.1.0-beta.1 (2026-11-28)

The first beta of 1.1. It is released only on the beta page (beta.binote.pages.dev). It has everything in 1.0.0, plus the features newly made for 1.1. Most new features are in **Labs** and are off at first, so if you do not turn them on, BiNote works the same as 1.0.0. The beta page and the official page use separate storage, so songs and sound packs do not show up in the other. To move a song, save it as a project (.mme) file and open it again.

Mabinogi PC support (Switch game) needs more work and will come in 1.1.0-beta.2. It is not shown in this beta.

### Added to Labs
- **Staff view**: A staff view next to the piano roll and tab. It wraps lines to the width of the panel like a printed score, and follows the song's key signatures and pickup bars. Clicking a note takes you to that spot in the piano roll. Editing notes on the staff is not available yet.
- **Tempo at note starts · Tidy tempos**: Puts tempos at note starts to match the original recording, and tidies tempos that are split into many small changes.
- **Turn tempo patches into note lengths**: Rewrites a span that was matched by changing the tempo into note lengths, keeping the tempo as it is.
- **Resolve out-of-range tempos into note lengths**: Where a tempo outside the game's range (t32-255) is placed, it is resolved into note lengths so it fits the range.
- **Work notes**: Attach to-do notes in the marker lane (Alt+N). Notes are saved only in the project (.mme) and are not included in exported MML or MIDI.
- **Original level guide**: Draws the level of the original recording as a guide line in the volume lane, to help you set v.
- **Transcribe from audio**: The Basic Scriptor link is turned on.

### Changes
- **You can watch a video original recording in a floating window or picture-in-picture.** Open it with the button on the original recording bar.
- **The original recording bar always shows the offset of the original recording.** A project whose original recording is not loaded yet also shows the saved offset.
- **When the sound device (earphones or speakers) changes, a notice suggests recreating the audio.**
- **The shift line in tab view shows the key signature.**
- **Auto-fit in MIDI import adds quarter-note septuplets and nonuplets, and quintuplets across beats (l10, l5).**
- **Songs with a pickup bar** (the `BS:pickup` marker in songs imported from Basic Scriptor) draw it as bar 0, and the marker is not written into exported songs.

## 1.0.0 (2026-11-28)

This is the first official release of BiNote. After checking 1.0.0-rc.4 on a real iPad and in the game, we fixed the problems found and are releasing it as 1.0.0. 1.0.0-rc.5 was not released separately; it is part of this version. From this version on, the changelog is also written in English, Japanese and Chinese (Traditional and Simplified).

### Changes
- **What's new is shown in your screen language.** The new-version notice and ? → What's new in this version show the changelog written in English, Japanese or Chinese when the app is in that language. Versions before 1.0.0 (beta and rc) are still only in Korean. The full changelog link in About BiNote also opens the file for your screen language.
- **In Export MML, you can drag a line in the Paste order list straight to the slot you want.** Before, ▲ ▼ moved a track only one slot at a time, so moving the bottom track to the top took many presses. Now grab ⠿ at the start of a line and drag it up or down: the slots change while you drag, and where you drop it becomes that track's slot.
  - It works with a mouse, a finger or a pen. ▲ ▼ still work too.
  - Dragging makes it a **Custom order**; when it matches the song order again, it goes back to song order.
- **We rewrote the repository front page (README) and added English and Japanese versions.** The notes on soundpacks, where your songs are stored and compatibility now come first for new users, and we added notes on the beta page, where new features are tested first, and its own beta bug report form.

### Fixes
- **Fixed again: on iPad, after sleep or screen lock, sound played later than the playhead (drifted).** The playhead is drawn late by the output latency the browser reports. After sleep, the real latency could grow while the value the iPad reports stayed the same. So even after recreating the audio or matching the synth clock, the sound came after the playhead.
  - BiNote now measures the latency every second from the real output time the browser gives (the time of the sound now coming out of the speaker). When it is clearly larger (over 20 ms) than the reported value, the playhead is delayed by the measured value. Jumps right after waking are ignored; the middle value of the last five measurements is used.
  - When the audio is recreated after sleep, the old audio is closed first. This is closer to quitting and reopening the app.
  - Settings → Playback → **Audio status** → **Measure** shows the latency used for the playhead (`used for playhead`) and keeps a record when the measured latency changes a lot.
  - Songs and exported MML stay the same.
- **Fixed: on iPad and iPhone, Open score, Add sound pack and Import MusicXML also offered "Photo Library" and "Take Photo or Video".** Now the Files app opens directly without these items, and you can pick .mme, .mml, .mmi, .mid, .dls and the other files as before.
  - Opening an original recording or background video still lets you use videos from the photo library.
  - The open dialogs on Android and PC do not change.
- **The Distribute chords tab (Fit the character limit → Distribute chords) now uses the in-game character count for the counts, the overflow mark (⚠), Pick as much as needed and the before/after table.** The in-game character count is the length of the shortest text written when you paste into the game, the same number as the bars at the top of the window. The source text also counts comments, line breaks and repeated l and v, so it can be longer.
  - Before, a track whose source text was long but whose in-game count was within the limit was shown as over the limit, and **Pick as much as needed** found nothing to pick and only said tracks were still over. Now such a track says it already fits in the game, and the automatic pick button is off.
  - The before/after table also uses the in-game count, so tracks you did not move no longer look much shorter just because their text was rewritten.
  - When automatic picking cannot find more spans (the receiving tracks are close to the limit too), it tells you why and suggests adding an empty track or splitting into score books.
- **The Merge chords tab also shows track character counts and the before/after table in in-game characters.** What it does is the same as before.
