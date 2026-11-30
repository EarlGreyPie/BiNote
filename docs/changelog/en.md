# Changelog

What changed in each BiNote version, from 1.0.0 on. Earlier versions (beta and rc) are written only in Korean, in [CHANGELOG.md](../../CHANGELOG.md). A new version applies when you reopen the app. You can see your version at the bottom of Settings or under ? → About BiNote.

## 1.0.1 (2026-11-30)

Moved lines in the paste order list of the Export MML window are now easy to see, and you can insert a bar at the very start of the song after pressing ⏮ (Back to start). Insert bar / Delete bar got shortcuts (Alt+I, Alt+Shift+I) and a place in the Song menu, and same-pitch & joins on the tab are now called slurs. Fixed late sound while holding a key in MIDI keyboard recording, trailing rests shrinking when a tempo is edited, and the later note's volume changing when inserting or deleting a bar breaks a & chain.

### Changes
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
- **The repository front page (README) now shows the app address at the top, and has Traditional and Simplified Chinese versions.** The front page is now in the same five languages as the app.

### Fixes
- **In Labs MIDI keyboard recording, holding a key down after playing about halfway through a song made the sound and input come late (lag).** While a key is held, the notes you played are shown on the roll and tab every 0.1 seconds, and each time all notes played so far were split into tracks again from the start. The more notes you played, the longer this took, and the screen froze meanwhile. At about 1250 notes it took 0.16 seconds each time, longer than the 0.1-second interval.
  - This is now much faster (0.004 seconds in the same case). The notes, tracks and v that get placed are exactly the same as before.
  - While a held key has not crossed a grid cell, the preview is not redrawn.
  - Your song and the exported MML do not change.
- **Deleting or moving a tempo could silently shorten another track's trailing rest, cutting the end of the song.** When the tempo written right after a trailing rest (the t80 in `c4r4t80`) was removed, that rest became the last thing in the text and the game left it out of the length (deleting in the tempo list, tidying tempos and so on).
  - Such tracks now get rests and the tempo at that spot up to their original end. The notes stay the same, and the deleted tempo stays deleted.
- **Inserting a bar between notes joined with &, or deleting a bar in the middle of such a chain, changed the volume of the later note.** The game ignores a v written after & and keeps the first note's v, but when bar insert or delete broke the &, the later note started again at its own written v (for example, inserting a bar after the first bar of `v8c1&v4c1` made the second c quieter at v4). Now, as when moving or cutting notes, a note cut off from its chain gets the v of the chain's first note.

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
