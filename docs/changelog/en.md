# Changelog

What changed in each BiNote version, from 1.0.0 on. Earlier versions (beta and rc) are written only in Korean, in [CHANGELOG.md](../../CHANGELOG.md). A new version applies when you reopen the app. You can see your version at the bottom of Settings or under ? → About BiNote.

## 1.0.6 (2026-12-22)

Fixes very short notes being silently dropped when you edit or export a song, along with problems in MIDI import, Insert bar, tempo changes, saved files, and chord distribution and merging.

### Fixes
- In songs opened from 3MLE (.mml), a track made with **+ Track** in the **Distribute chords** tab was blocked as "different instrument or channel settings would change the sound" and could not receive notes. The 3MLE tracks carry channel volume 100 and pan 64, while the new track has no values, and the two were treated as different sounds. Missing values now count as 100 and 64, so they group as the same sound. **Merge chords** and chord distribution when splitting into score books left new tracks out for the same reason; that is fixed too. Tracks whose values really differ are still blocked.
- Using **Insert bar** in the middle of a long note written as joined lengths (`c1&c4`) split that note in two in the MML text, on tracks that end with rests. The note in the song stayed whole, but the text got a rest inside it, so saved .mml and .mmi files played it broken, and typing in the MML box then broke it in the song too. The rest now goes after the note. MML@ export and .mme files were not affected.
- In songs with two or more scores, when the tempo changed exactly where a score ending with rests finished first, saving to 3MLE (.mml) lost that change, and the reopened song kept the earlier tempo (for example, a song slowing from 150 to 90 stayed at 150). Pasting the MML@ of several scores back into BiNote did the same. Both are fixed. MML@ pasted into the game and .mme files were not affected. If a file was already saved wrong, save it again from the .mme.
- **MIDI import could create lengths the game doesn't have.** Where notes of another rhythm followed a triplet or quintuplet, a length such as 1/96 or 1/160 was left between them. The exported MML dropped it, so every later note on that track drifted a little, and chord merging and distribution refused the track. Import now moves note ends (and starts only when needed) very slightly so that every length can be written. No notes are removed. Songs you already imported need to be imported from the MIDI again. Until then, copying them for the game may be blocked.
- In songs with lengths too short for the game to read, such as 128th notes, those notes were silently dropped and later notes moved earlier when you edited or exported the song. Fixed. The MML text and .mml/.mmi files now keep them as written (`c128`), and copying for the game or from the score book is blocked with the place to fix (**Show me where**). Lengths the game can write but BiNote called unwritable (such as `129/128`), and notes shortened by a tempo change in the middle of them, are fixed too.
- When a tempo change sat right next to a note boundary and the tempo changed again within the same note, the first change was silently left out of the text for the game and later notes were off in time. Fixed: it is now written at the next spot the game can take, with a notice. If the next tempo change is closer than a 64th note, there is no room for it and it can still be left out.

## 1.0.5 (2026-12-11)

Two key fixes in the tab view.

### Fixes
- **Esc did not stop playback in the tab view.** The tab view always used Esc to clear the selection or close the number pad and never passed it on to Stop. Now Esc stops playback while playing; when stopped it clears the selection or closes the number pad as before.
- **Tab L (tie) did not work with a Korean keyboard layout on Mac and iPad.** L was read as the typed letter, which is "ㅣ" in Korean mode. It is now read by key position like the other shortcuts.

## 1.0.4 (2026-12-07)

Fixed every track showing in the same single color (blue) after importing a MIDI or MusicXML file. Fixed arpeggios made in the tab view coming out in reverse string order on chords where a higher string holds a lower note than a lower string. When an edit is refused because it would leave too short a piece, the message now says which track, bar and beat, with a button to go there. Fixed pasting in the tab view not going to the place set by clicking the playhead row. In the tab view, insert bar, tempo and the other place-based commands now follow the playhead you clicked, and in the piano roll octave, volume, duplicate and tie now apply to every track you selected together, not only the current one. Shortcuts such as Delete and Shift+↑ now also work right after clicking a tool button or a grid dropdown.

### Fixes
- **Importing a song from a MIDI or MusicXML file, or from transcribing the reference, showed every track in the first color.** Import makes a separate score (player) for each part, and opening the song then recolored tracks by their place in the score, so all the first tracks of each score got the same color. This is fixed.
  - Imported tracks now get different colors in order across the whole song, and opening the song no longer changes them. Past 6 tracks the colors start over.
  - Songs you already imported and saved stay as they are. To change a color, use Track color in the track menu.
  - The song itself and the exported MML do not change.
- **Making an arpeggio (up, down or up-down) in the tab view reversed the order on chords where a higher string held a lower note than a lower string.** For example, with string 1 open (E4) and string 2 at fret 8 (G4) played together, Up played string 1 before string 2, because the order was always set by pitch. This is fixed.
  - An arpeggio opened from the tab view now follows **string order**: Up goes from the bottom string (the 6th string side) to the top, Down the other way. Spread, roll and cycle all work this way.
  - A note under the order field in the window says it follows string order.
  - An arpeggio opened from the piano roll still uses pitch order. Random and arpeggios already made are not changed.
  - When you open a made arpeggio with **Edit again**, it keeps the order it was made with (string order or pitch order), whatever view you are in now. Changing only the length keeps the playing order.
- **When cutting or moving notes showed "This edit was not made: the game cannot play notes or rests shorter than a 1/64 note", there was no way to tell which note caused it,** because the message only named the track. This is fixed.
  - The message now gives **the track, bar, beat, the length of the leftover piece (as a fraction of a whole note) and whether it is a note or a rest (a gap between notes)**. If the edit would leave several such pieces, it says how many and points to the first.
  - The message is split into lines: why the edit was blocked (red), then the **Show me where** button and the spot (bold), then a hint (dimmed).
  - The **Show me where** button at the start of the second line selects that track, moves there and selects the notes at that spot (for a rest, the notes on either side). The edit was not made, so the selected notes are as they were before it.
  - The rule that blocks the edit is unchanged. The song and the exported MML do not change.
- **In the tab view, Ctrl+V did not paste where you had moved the playhead by clicking the bar-number row.** The tab pasted only at the tab cursor or where the notes were copied from.
- **In the tab view, insert/delete bar, add tempo/marker, change time signature and previous/next bar ignored the place you set by clicking the playhead row.** Only paste used it; the rest used the tab cursor you had placed earlier, so a bar could go into the wrong place. Clicking the playhead row now also moves the tab cursor to that time (same string), so every command uses the same place.
- **In the piano roll, after selecting several tracks together (Alt+A etc.), octave up/down, note volume (Alt+↑↓, digits), transpose, duplicate (Ctrl+D) and tie (Alt+L) changed only the current track.** Length, dot, delete, paste and arrow moves already applied to every track, so these commands broke the chords. They now apply to every selected note on screen and undo in one step.
- **After clicking a tool button (Draw, Select, etc.) or changing the grid/length dropdown, shortcuts such as Delete, Shift+↑↓, the grid number keys and the dot (.) did nothing.** While focus stayed on that button or dropdown, only Ctrl/Alt combinations worked. Now a button keeps only Space, Enter and the arrows, a dropdown keeps only the keys it uses to pick a value, and every other key works as a shortcut.
  - Now, as in the piano roll, it pastes at the place you set last: the playhead if you clicked the bar-number row, or the tab cursor if you clicked a tab cell after that.
  - After pasting, the cursor moves to the end of the pasted notes so you can keep pasting.

## 1.0.3 (2026-12-05)

Fixed trills going on only one track when notes on two tracks of the same player were picked together. Fixed folk guitar, harmonica, cat harmonica, gramophone, bass drum and cymbal missing from the instrument list in the MML@ paste window.

### Fixes
- **Picking notes struck at the same time on two tracks of the same player (for example the melody and chord 1) and adding a trill put it only on the track with the highest note.** This happened even with both lines ticked under Lines (tracks) to split. It is the same problem fixed for grace notes in 1.0.2. This is fixed.
  - Each ticked line now gets its own trill, with the other note counted from its own main note (for example `+2` is a whole step above each main note).
  - To trill one line only, untick the other lines. Unticked notes stay as they are.
  - Tremolo and slide already worked per line and are unchanged. Trills already made are not changed.
- **The instrument picker in the MML@ paste window showed only 9 instruments, leaving out folk guitar, harmonica, cat harmonica, gramophone, bass drum and cymbal.** Add score and the structure list already offered them. This is fixed.
  - Both the default instrument and the per-score instrument in the paste window now list all 15 instruments.
  - These instrument names in a header line above the text (for example `Harmonica`, `Folk guitar`) are now recognized too.
  - The pasted MML text and exported MML are unchanged.

## 1.0.2 (2026-12-05)

The About BiNote window now has a link to the beta page. Adding tracks and scores is easier to find, and the guidebook now opens with a quick guide. Fixed wrong note lengths when a dot after a length in a 3MLE file is on the next line. Fixed comments (`/* */`) and line breaks in a track's MML text disappearing when you edit notes in the piano roll or tab or insert or delete bars, and comments of untouched tracks dropping out when saving as .mml. Also fixed notes being missed because of comments in 3MLE files and MML@ paste. Fixed grace notes going on only one track when notes on two tracks of the same player were picked together. The message shown when an edit is blocked is now short and says why.

### Changes
- **? menu → About BiNote now has an "Open the beta page" link.** It opens the beta page (beta.binote.pages.dev), where you can try new features early, in a new tab. The song you are editing stays as it is.
  - The beta can be unstable. Songs and soundpacks are stored separately from the main page and do not show up on the beta, so to move a song, save it as a project (.mme) file and open it on the beta.
  - On the beta page, the same spot shows a "Go back to the main page" link.
  - Songs and exported MML are unchanged.
- **`+` button at the end of the track strip**: with the panel below the roll (the PC default), a `+` now sits right after the last track button. Click it to choose **Add track** or **Add score…**.
- **Structure list**: the faint `+ Track · + Score` text links are now real buttons. Each open score has a `+ Track` button below its last track, and `+ Score` sits at the end of the list. On iPad and phones they are finger-sized (44px).
- **Track menu (⋯, right-click, long press)**: track rows gain **Add track below**; score rows gain **Add track to this score** and **Add score…**.
- **Song menu**: Add track and Add score moved up, right below Song info.
- **Full score**: if the score you add a track to already holds its limit (music box and gramophone 3, others 6), BiNote asks "Add a new score?" instead of blocking. **Add new score** adds a score with the same instrument and one empty track; **Add anyway** pushes the extra track to the next score as before.
- **Shortcuts**: Add track and Add score are now commands. They have no default key; you can set one in Shortcuts (Ctrl+/).

### Fixes
- **When opening a 3MLE file (.mml), a `.` at the start of the line after `c4` was dropped, so the note lost its dot and every later note moved earlier.** This is fixed. 3MLE skips the line break or space and reads it as `c4.`.
  - A dot after a space or line break following a note, rest, or l length is now joined to that length (`c4 .`, `r4⏎.`, `l4⏎.`, and an already dotted `c4.⏎.` too). The line break is kept, moved after the dot.
  - Joined spots are counted in the "joined as 3MLE reads them" line of the open notice. Comments (`/* */`) are left untouched.
  - Songs already saved as BiNote projects (.mme) keep the old lengths. Please reopen the original .mml file.
  - MML@ paste and editor input are unchanged (the game does not accept MML with spaces).
- **Editing even one note in the piano roll or tab removed every comment and line break from that track's MML text.** This is fixed. When you edit notes directly, BiNote rewrites the MML text, and it threw away comments and line breaks. Insert bar / Delete bar, Tidy MML text and tempo conversion that keeps real time did the same.
  - Rewritten text now keeps comments and line breaks (blank lines too) in place. Their spot follows the next note, so inserting or deleting bars moves them along.
  - A comment where a note was deleted stays at that spot, and one inside deleted bars stays where the bars were removed. A comment in the middle of a note is written before that note.
  - Spacing and your own l, o and v habits are still not restored.
  - One undo brings back the original text exactly. A comment you delete yourself in the MML box is not brought back.
  - The text sent to the game and the in-game character count are unchanged (comments and line breaks are always removed there). Songs without comments keep exactly the same text.
- **When saving as .mml (3MLE), editing one track in the roll removed comments and line breaks from every other track in the file.** They still showed on screen, the file did not have them, and there was no notice. This is fixed.
  - Untouched tracks are now saved exactly as shown on screen. When everything must be rewritten because a score lacks a tempo, comments and line breaks are still written in place.
- **In a 3MLE file, a line holding only `[text]` inside a comment cut the channel there, so the notes after it were not read.** This is fixed. An unclosed comment still only gives a warning and does not swallow the next channel.
- **In MML@ paste, a comma or semicolon inside a comment split the track there.** This is fixed.
- **Picking notes struck at the same time on two tracks of the same player (for example the melody and chord 1) and adding grace notes put them only on the track with the highest note.** This happened even with both lines ticked under Lines (tracks) for grace notes. This is fixed.
  - Each ticked line now gets its own grace notes, with pitches counted from its own main note (for example `-2` is a whole step below each main note).
  - To put them on one line only, untick the other lines. Unticked notes are delayed together on the beat as before, and stay put before the beat.
  - Tracks of other players already got their own grace notes and are unchanged. Grace notes already added are not changed.
- **The message shown when an edit is blocked was long and hard to follow.** Placing or moving a note on a finely split grid can leave a note or rest piece shorter than a 1/64 note, which the game cannot play, so BiNote does not make that edit. The message now states this reason first: "This edit was not made: the game cannot play notes or rests shorter than a 1/64 note."
  - Only the wording changed; the rule is the same. A blocked edit does not change the song.

### Guidebook
- A new first chapter, **0. Quick guide**: new score → enter notes → listen → change instrument → add tracks and scores → save → export as MML.
- Added a **Find by what you want to do** table and a short **glossary** (score, track, score book, sound pack, MML@).
- Split the long Track panel items in chapter 3, added two FAQ entries ("Where do I add tracks and scores?", "It looks complicated. Where do I start?"), and updated the version note in the header to 1.0.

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
