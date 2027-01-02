# Changelog

What changed in each BiNote version, from 1.0.0 on. Earlier versions (beta and rc) are written only in Korean, in [CHANGELOG.md](../../CHANGELOG.md). A new version applies when you reopen the app. You can see your version at the bottom of Settings or under ? → About BiNote.

## 1.2.0-beta.1 (2027-01-03)

The first 1.2.0 beta. It is available only on the beta page (beta.binote.pages.dev) and includes everything in the 1.1.5 release.

### Labs

- **Match note lengths to the reference** — Takes only the note lengths and pedaling from a piano original and corrects the note lengths in your score. Pitch, start, number of notes and volume do not change. It is in **Labs → Techniques & ornaments** and works the same in the piano roll, tab and staff.
  - Choose **Until the key is released** or **Until the pedal is released**. Note counts and characters per track are shown side by side for both.
  - Before applying, you can see the new lengths drawn in the window and listen to the current score, both lengths and the original to compare.
  - It works in songs whose notes hold lengths from the original. Importing MIDI transcribed by Basic Scriptor stores them from this version on, and they are saved in the .mme file, so you can also match on a phone or iPad.
- **Key suggestion** — When you open a MIDI file without a key signature or transcribe audio, BiNote tells you the key it estimated from the notes. It does so only when the estimate is clear, and the key is added only when you press **Add key signature**. The notes and the MML for the game do not change. The estimate can be wrong, so check it on the staff.
  - In a song without a key signature, the key lists show a suggestion at the top, or two possible keys when the estimate is not clear. You can also use **Labs → Select & fix → Suggest a key signature**.
  - You can turn the notice off in **Settings → Input → Suggest a key for songs without one**.

### Changes and improvements

- Importing MIDI transcribed by Basic Scriptor now also stores where each key was released and how long the pedal held each note. Older versions open the song normally without this information.

## 1.1.5 (2027-01-02)

This is the BiNote 1.1.5 release. The songs you were working on, your soundpacks and the settings you changed all stay as they are.

### Check first

- **Copy the songs you put in the game again.** This version fixes tracks that start at volume v8 playing much louder in the game, and scores drifting apart when an ensemble repeats a song with two or more scores. Songs affected by either problem are only fixed after you copy them again from this version.
- **Ctrl+Shift+S** now runs **Save as** instead of saving as MabiIcco (.mmi). Save as MabiIcco is now **Ctrl+Alt+Shift+S**. Keys you set yourself are not changed, and you can go back to the old key in the Shortcuts window (Ctrl+/).
- If you use the **MabiIcco compatible** keymap, the horizontal roll now works as in MabiIcco. The black keys are on the left, the wheel moves up and down (pitch), and Shift+wheel moves left and right (time). **F3** goes to the **song start**. You can change how the roll works with **Keyboard direction** and **Wheel direction** in **Settings → Display**.
- **Merge chords** gives different results than before. It used to start at level 1, which drops no notes. It now drops only as many notes as needed when there is no room for them. To keep every note, choose **Drop none** in **Limit dropped notes**. If you chose a level before, that choice carries over.

### Highlights

- **Saving to Google Drive** — Save songs to your own Google Drive and continue on another device, such as an iPad or a PC. Songs go into the **BiNote** folder in your Drive, and a newer version saved on another device is never overwritten. Soundpacks and reference audio files are not saved there. Find it in **File → Google Drive**.
  - You sign in to Google once on each device. The sign-in screen may show the site address instead of the name BiNote.
  - With **Automatic Drive sync** on, a song saved to Drive is uploaded each time you edit it, and songs edited on another device are brought in automatically. It is off at first. Turn it on in **Settings → Saving** on each device you use. If a song was edited separately on two devices, nothing is replaced until you choose.
- **Better chord merging** — Drops only as many notes as needed, starting with the less important ones. You can set the **Importance** of each track, and have note ends shortened a little to make room before anything is dropped. Notes made together, such as rolled chords and grace notes, are handled as a group.
- **Improved Fix missing notes** — Finds notes that may not sound, using values checked in the game, marks them in the piano roll, tab and staff, and shortens or removes accompaniment notes first. Melody tracks are not changed. You can also just place markers and fix each spot yourself.
- **Volume of the whole song and selected bars** — Raise or lower the MML volume (v) of the whole song, an instrument, a score, a track or the selected bars with the −/+ buttons. The differences between notes are kept.
- **Song minimap** — Shows the whole song in miniature above the piano roll, tab and staff. Click or drag to move there. It is off on phones; turn it on in **View → Show**.
- **Full backup and moving settings** — Download the songs kept in this browser as one .zip file, and save your settings to a file to move them to another device. Both are in **Settings → Saving**.
- **Save tracks as WAV** — Makes WAV files of the same length for each track or score, ready to line up in a video editor or DAW. Find it in **File → Save in another format**.

### Changes and improvements

#### Screen and menus

- Confirmations now appear in BiNote's own window instead of the browser's. Actions you can undo, such as deleting a track, run right away without asking, and the message has an **Undo** button.
- When a window is taller than the screen, its title and action buttons always stay visible. Windows that would lose what you made now ask before closing.
- The sections of the **Fit the character limit** window now share one layout, with the result summary and action buttons in the bottom row.
- Pressing the instrument button opens the **Instrument and sound** window, where you choose the game instrument, the soundpack and another sound to listen with in one place. To choose from a list as before, set **Settings → Display → Instrument picker** to **List**.
- You can choose the spacing of buttons and lists, the text size and how dark input borders are in **Settings → Display**.
- While a top menu is open, pointing at another menu name or pressing ←→ switches to that menu.
- The start screen has a new **Paste MML@** button. If the app closed unexpectedly, it asks the next time you open it whether to continue the song you were working on.
- Recommended specifications for mobile devices are now on the start screen and in the guide. Devices below them are not blocked.
- Added a privacy policy. Open it from **? menu → About BiNote**.

#### Entering and editing notes

- Hold an empty spot in the piano roll and drag up or down to choose the pitch of a new note while listening.
- Ctrl+click tracks in the track list, or choose **Select together** in the track menu, to change the volume of several tracks at once.
- **Transpose**, **Adjust volume**, **Chord attenuation** and **Major/minor change** start with **Selected bars only** when there is a loop range and no notes are selected. They used to always start with **All bars**.
- Moving the whole song with **Transpose** also moves the key signature. To move only the notes, turn off **Move the key signature too**.
- **Extend to next note** now fills only gaps of up to a 16th note at first. To fill every gap as before, choose **All**.
- Before a tool changes much of the song, the current song is kept in **Versions** automatically. The 10 most recent ones are kept, and you can turn this off in **Settings → Saving**.
- Notes that sound an octave away in the game are now marked with arrows (↑ ↓) in the tab and staff too.
- New shortcuts: **Ctrl+Shift+C** (Export MML), **Alt+R** (loop range), **P, E, D, C** in the piano roll (Draw, Select, Eraser, Scissors), and **Ctrl+D** in the MML editor (select the same code together).

#### Character limit and the code for the game

- Tempo is now written on track 4 and later of a score first, so tracks 1 to 3 get shorter. When a score with up to 3 tracks goes over the limit, a track with only rests and tempo is added at the end of the code. The tempo still changes at the same moments.
- **Distribute chords** moves notes within tracks 1 to 3 first, which can be heard even when you play alone. If the score has room for another track, it suggests **Add empty track and spread** first.
- **Split into score books** shows in seconds how much sound is lost in each book, and **Listen to this cut** lets you hear how two books connect.
- **Export MML** and **Split into score books** have a new **Copy title** button for the score title you type in the game.
- One player can only sound track 1 of a bass drum, cymbal or xylophone score, and this is now taken into account. It changes the number of players for score books and how notes that cannot be heard are counted when notes are moved.

#### Importing and sound

- **Import MusicXML** lets you choose how slurs are joined, add grace notes, and keep symbols that could not be imported as work notes.
- **Import MIDI** tells you when there are many short gaps and suggests **Join them**.
- **Listen with another sound** now offers a soundfont's drum kits and sounds in other banks.
- The Mabinogi Mobile chalumeau now sounds an octave lower than written, as in the game. The notes of songs you already made and the code for the game do not change. Only the preview and WAV files made with the built-in sound are lower.
- The built-in sound **BINOTE BASIC** now has drums and was rebuilt to match instrument ranges checked in the game. The app gets the new file automatically. If you use the downloaded DLS file, please download it again.

### Renamed items

Features, saved songs and settings are unchanged. **Command search** also finds the old names.

- Playback volume (the fader on each track) → **Per-track volume**
- Listening sound → **Listen with another sound**
- Shrink MML: preview → **Tidy MML text: preview**
- Also draw volume on this track → **Select together**
- Priority in Merge chords → **Importance**

### Fixes

#### Code for the game

- Fixed tracks that start at volume v8 losing the `v8`, so those notes played loudly at v15 in the game.
  - Tracks that start at v8 get 2 characters longer. If a track was close to the character limit, check it in **Fit the character limit**.
  - When you open code that starts without a v, or a 3MLE or MabiIcco file, a message tells you it was read as v8. To edit at the volume it had in the game, press **Change to v15** in the message.
- Fixed the score that ends first running ahead when an ensemble repeats a song with two or more scores. Shorter scores are now filled at the end, so all scores go back to the start together.
- Fixed **Merge chords** dropping notes even though the merged track had an empty spot for them.
- Fixed notes missing from the copied code after moving them to a new track with Distribute chords in the **Export MML** window.
- Fixed **Song checks** saying that only the timbre changes when notes tied with `&` cross a timbre boundary, although the pitch comes out wrong in the game. It now shows how many semitones lower or higher the note sounds.

#### Editing and display

- Fixed the screen freezing when changing notes or volume quickly in songs with many notes, and when opening or playing songs with many tracks in the **Staff** view.
- Fixed automatic saving being put off while you keep editing, and the last edit possibly being lost when closing the tab of a song with many versions.
- Fixed bass drum and cymbal notes being changed to fit the key signature, and **Chord attenuation**, **Select notes by condition** and **Arpeggio** counting percussion as part of a chord in scores that mix percussion and melodic instruments.
- Fixed following notes being deleted or gaps appearing when adding swing with **Snap selected notes to grid**.
- Fixed **Tap tempo** and dragging bar lines counting bar lines wrongly in bars cut short by a time signature change.
- Fixed blurry text and lines in the piano roll and tab when the browser zoom is not 100%.
- Fixed Ctrl+V doing nothing when pasting MML@ code after pressing a button or closing a window, and Alt+number not setting the volume after pressing a tool button.
- Fixed windows opened later being hidden behind others or not closing with Esc.

#### Importing and MIDI

- Fixed tracks still drifting apart later in the song after pressing **Fix all** in **Find off-beat lengths** for a MabiIcco file (.mmi). If you fixed a song in an earlier version, open the original .mmi and fix it again.
- Fixed tempo marks that are not in the original being added when opening a MabiIcco file with short tempo changes.
- Fixed the screen freezing on every keystroke when typing a player name while importing a song with many notes. This applies to the MIDI and MusicXML import windows.
- Fixed **Import MusicXML** replacing the current song without asking.
- Fixed a note ringing on when a MIDI keyboard is unplugged while the key is held.

### Labs features

You can turn these on in **Settings → Labs**. They may still change, and some need more checking in the game.

- **Making songs** — starting from chords, reharmonizing, new rhythms and jazz chords for chord accompaniment, inserting drum patterns (bass drum and cymbals)
- **Refining songs** — rearranging sections, finding similar passages, the phrase shelf, comparing instruments and keys, doubling or halving the notation
- **Character limit and ensembles** — the whole-song plan, Adjust to the limit, merging several scores into one, choosing how to play score books, book cut markers and Keep the sound, splitting between two players, the ensemble guide
- **Input and recording** — tapping in rhythm, recording several keyboard takes and choosing one, transcribing only the loop range, clicking the staff to enter notes
- **Viewing and printing** — printing scores, viewing by part, the chord name row, the drum staff, showing notes as symbols, staff clefs and notation
- **Listening and matching to the original** — keeping the original pitch, the sound map, matching tempo and volume to the reference
- **Importing and connecting** — importing Guitar Pro files, MIDI output (synthesizers, virtual instruments), sharing by link

See the [guide](https://github.com/EarlGreyPie/BiNote/blob/main/docs/guide/en.md) for how to use them.

### Before you update

- If you open a project (.mme) saved in this version with an earlier version and save it again, newly added data such as multiple keyboard takes or the external MIDI choice may be lost. The notes of the song stay the same.
- Share links can be opened in 1.1.5 and later.

For details of each beta, see the **1.1.5-beta.1** to **1.1.5-beta.11** entries in the [full changelog](https://github.com/EarlGreyPie/BiNote/blob/main/docs/changelog/en.md).

## 1.1.5-beta.11 (2027-01-01)

The eleventh 1.1.5 beta. It is available only on the beta page (beta.binote.pages.dev).

### Changes and improvements

- **Google Drive** saving and **Automatic Drive sync** are now regular features. They are in **File → Google Drive** even with Labs off, and are the same in the piano roll, tab and staff views.
  - **Save to Drive** and **Open from Drive…** save and open only when you press them. Anyone with a Google account can sign in. The Google sign-in screen may show the site address instead of the name BiNote.
  - **Automatic Drive sync** is off at first. Turn it on on each device you use, in **Settings → Saving** or **File → Google Drive**.
  - When you come back to BiNote after signing in to Google, automatic sync is explained with a switch, once per device. If you close the window without turning it on, the song is still saved to Drive.
- You can raise or lower the **MML volume (v)** of the whole song, an instrument or a score at once. Differences between notes are kept. It works the same in the piano roll, tab and staff views.
  - The left list of the new layout has a **Whole song** row at the top. Click it to show the song info and −/+ buttons for each instrument in the inspector. Tracks with the same instrument change together, even in different scores.
  - Click a score in the left list to show its details and −/+ buttons for each track in the inspector. To fold or unfold a score, click the arrow at the start of its row.
  - On phones and in the previous layout, open Song → **Song and score MML volume (v)…** or the same item in a score row's menu for a panel with the same buttons.
  - When the inspector is collapsed, the row selected in the left list shows a **Volume** button. Click it to open **Song and score MML volume (v)** for that range.
  - When you select bars (set a loop range), the inspector shows a **Selected bars** section with the bar range, length and number of notes. Its −/+ buttons change only the notes that start in those bars, in the track, score or whole song you chose in the left list.
  - You can choose several tracks yourself and change them together. Ctrl+click tracks in the track list or choose **Select together** in the track menu. The inspector then shows, for example, **3 selected tracks**, and the −/+ buttons and Ctrl+Shift+↑/↓ change all of them. If you also selected bars, you can change only those bars of these tracks.
  - **Also draw volume on this track** in the track menu is now called **Select together**. The volume lane still draws on all of these tracks as before.
- Added **Insert drum pattern** (Labs → Techniques & ornaments). Turn cells on to make a 1- or 2-bar pattern, then repeat it from the bar at the edit cursor for as many bars as you like. It works on drum scores, and is the same in the piano roll, tab and staff views.
  - Set each cell to Soft, Medium or Strong, and each row to 16th, 8th or 8th-triplet cells. You can keep editing while **Play pattern** repeats it.
  - Sounds are divided between tracks automatically to save characters. Before you insert, you can see the character count of each track and the notes that will be added and removed.
  - As a trial, it also works on bass drum and cymbal scores. The pattern goes into every bass drum and cymbal score in the song at once. It uses one track per score so that one player can sound all of it.
  - Note lengths assume that drums ring to the end even when written short. This has not yet been confirmed with a recording from the game. Bass drums and cymbals stop soon after the written length.
- Added **Drum Sound Names** (Labs → Show). In Mabinogi songs, selecting a drum track shows sound names such as Bass drum and Snare on the piano roll keys instead of octave names.
  - Rows that make no sound are dimmed. You can still enter notes there as before.
  - When the rows are too low for the names, hover over or press a key to see its name.
  - Turn on **Abbreviate Drum Sound Names** to show abbreviations such as BD, SD and CH without widening the keys.
- The five tabs of the **Fit the character limit** window now share one layout. The piano roll, tab and staff views open the same window.
  - The tab names stay in place when you switch tabs. The characters per track are folded into one line at the top; click it to expand.
  - The result summary and the main button always stay in the bottom row. Before, their place differed by tab, and some tabs had to be scrolled to the end.
  - The last tab, which trims the song to one score book, calculates as soon as you open it. The **Find notes to trim** button is gone.
  - The levels for dropping notes in **Adjust to the limit** are now named **Drop none**, **Doubled notes too** and **Inner notes too**. The calculation has not changed.
  - **Show score book cuts** moved into the **Split into score books** tab.
- Levels 1 to 3 are gone from **Merge chords**. The window now works out a merge that drops only as many notes as needed as soon as it opens. The piano roll, tab and staff views share the same window, and merging several scores into one and the whole-song plan (Labs) work the same way.
  - The result says what is dropped, such as “Drops 3 doubled and 2 other notes.” A doubled note still has the same pitch (or its octave) sounding on another track after merging.
  - To drop fewer notes, set **Limit dropped notes** to **Doubled notes only** or **Drop none**. A level you chose before carries over.
  - When dropping only doubled notes is enough to empty the tracks, other notes are now dropped less often (with **Keep important notes**).
  - The **Search at level 3** button is gone. Choosing a target number of tracks searches without a limit from the start.
- **Keep important notes** and **Try shortening note ends before dropping** in **Merge chords** are now regular features. They appear in the merge window without turning on Labs, and both are on by default. The piano roll, tab and staff views share the same window.
  - When merging drops notes, fewer notes are dropped than before, and the less important ones go first. Choose **Previous method** to drop from the track being emptied first, as before.
  - Each track now has an **Importance** instead of one **Priority** track. A track marked as melody starts as **Protect**, so its notes are still never dropped.
  - **Keep technique notes together** is now a regular feature as well.
- In the mobile game, one player can sound only one track on a bass drum, cymbal or xylophone. We confirmed this in the game, and BiNote now follows it.
  - The ensemble guide and Split into score books count one player for each track of a score for these instruments. Up to 3 tracks used to count as one player.
  - **Split between two players** is not available for these scores, because some tracks would still be silent.
  - When you move notes or reduce tracks, notes on track 2 or later now count as silent when one person plays alone.
  - **Add chord accompaniment** also says that one player only sounds track 1 of a xylophone score.
- Added instrument values measured from recordings of the game. They apply to Song check, the octave marks and playback.
  - Flute and chalumeau sound without folding down to o2e, and cat harmonica down to o4g. BiNote used to show flute and chalumeau o2e, and cat harmonica o4g and o4g+, as folded up an octave.
  - The Mabinogi Mobile chalumeau now sounds an octave lower than written, as in the game. In songs you already made with it, the written notes and the code for the game do not change. Only the preview and WAV files that use the built-in sound are lower in pitch.
    - The staff and printed scores keep the notes where they are and show an 8 under the clef (8vb).
    - **Convert for another game** and **Compare instruments and keys** also use the pitch you actually hear.
  - **Missing notes** for the flute are now counted separately above and below o4c. They used to be counted together, so BiNote could warn about notes that do sound in the game.
  - Added how fast the cat harmonica fades.
  - The built-in BINOTE BASIC sound is rebuilt with these values. The app updates it automatically. If you use the downloaded DLS file, download it again.
- For Mabinogi Mobile songs, **Song checks** now uses the places found by **Fix missing notes**. It no longer lists every spot where two tracks of the same player overlap on the same note, only places with 8 or more sounds in one sample zone of an instrument. The **Same-pitch overlaps** row in **Song fix-up** (Labs) also appears only for Mabinogi songs.
- When finding missing notes, an ended sound now keeps its place for 0.28 seconds instead of 0.27. The number of places found and notes fixed may change slightly in some songs.
- In **Fix missing notes**, **Start the melody early** now moves the melody at least 0.045 seconds earlier instead of 0.036, based on an in-game test with two lutes. The description now says that the melody may still be dropped on the other player's PC and that it has no effect between tracks played by the same player. It still starts turned off.
- When a window is taller than the screen, its title and the action buttons at the bottom now always stay visible. This applies to 26 windows that can grow long, including **Song fix-up**, **Add chord accompaniment**, MIDI import, **Record roll**, **Arpeggio** and **Save as MabiIcco**. It works the same in the piano roll, tab and staff views.
- In the **Versions** window, **Restore this version** moved to the bottom of the window, so it is always visible.
- On phones, notices at the bottom of the screen no longer cover the close and action buttons of an open window. They appear above the button row.
- In **Settings**, the list of sections stays visible while you scroll a long section. The window no longer moves when you switch sections, and each section opens at the top.
- In the **Export MML** window on narrow screens, **Paste order** is folded into one line, so more of the track list is visible. Press it to expand. The copy button is always visible, as before.
- Windows that lose your work when closed now ask first. **Record roll** asks when the video is not saved, and **Start from chords** and **Add chord accompaniment** ask when you have made changes, such as picking chords. If nothing has changed, they close without asking.
- Changed the default range of **Transpose**, **Adjust volume**, **Chord attenuation** and **Major/minor change**. When there is a loop range and no notes are selected, they start with **Selected bars only** (the bars the loop touches) instead of **All bars**. The range that will change is shown next to the apply button. To change every bar, choose **All bars**.
- While a top menu is open, hovering over another menu name or pressing ←→ switches to that menu. Inside submenus, ←→ still open and close the submenu. Touch with a finger or pen works as before.
- Tooltips in the menus and the track menu now follow the light or dark appearance of the app. They used to be white even in dark appearance. They appear beside the menu, so they do not cover other items.
- 47 long menu descriptions, including **Labs → Game**, are shorter. The details are in the guide.
- The **Add chord accompaniment** window now opens at the top instead of already scrolled down.

### Fixes

- Fixed tracks that start with a note at MML volume (v) 8 **playing loudly at v15** in Mabinogi Mobile. The game plays a track without a v at v15, but BiNote left out the `v8` at the start of a track. The first note of a track now always has its v written. This was confirmed in the game with the piano.
  - After updating, paste affected songs into the game again. Saved song files do not need to change.
  - Tracks that start at v8 become 2 characters longer. A track that was almost at the character limit may now go over it, so check it in **Fit the character limit**.
  - Code that starts without a v is still read as v8, and a message now tells you so. To edit at the volume the original code had in the game, press **Change to v15** in the message. The same applies when you open 3MLE and MabiIcco files.
- Fixed **Song checks** saying that only the timbre changes when notes tied with `&` cross a timbre boundary. Recordings of all 13 pitched instruments in the game show that the later note sounds at a wrong pitch: too low when crossing upward and too high when crossing downward, by 12 semitones on most instruments (7 on violin, 4 to 5 on cat harmonica). The check now shows how many semitones too low or too high. It works the same in the piano roll, tab and staff views.
  - A note that returns to the zone of the note that was struck sounds at the right pitch, so it is not reported. **Break all** removes that `&` too.
  - Flute is also off at o4c, where the timbre stays the same, and this is reported as well.
  - **Slide**, **Bend** and Guitar Pro import use the same rule for their warnings. **Grace notes** with **Tie with &** used to give no warning and now does.
  - The notes these tools make have not changed. The preview in the app plays the written pitch.
- Fixed **Merge chords** dropping notes even though the merged tracks had an empty spot for them. A note dropped early was not put back when its spot became free later. Notes that fit an empty spot are now put back once merging is done. Piano roll, tab and staff share the same window, and the whole-song plan and merging several scores into one behave the same way.
  - With **Try shortening note ends before dropping** on, notes that were dropped because the game cannot write their length, even though the spot was empty, are now shortened slightly to a length it can write.
  - Also fixed merging being refused as a change in sound when the last note of the song was dropped, and no result appearing for songs with extremely finely divided lengths.
- Added a color key under the **Merge chords** preview. Red marks dropped notes and shortened ends.
- Fixed notes in drum, bass drum, snare drum and cymbal tracks being changed to fit the key signature. In a G major song with **Key lock** on, entering the Mabinogi bass drum (o2f) gave o2f+, which makes no sound. The fix covers note input in the piano roll and MML editor, dragging and ↑↓, and **Note entry** and **Re-enter pitches** on the staff.
- Fixed drums changing to another sound when you selected them together with melody notes and moved the pitch. **↑↓**, the octave keys and dragging now move only the melody and leave drum, bass drum, snare drum and cymbal notes as they are. If only percussion notes are selected, they still move as before. It works the same in the piano roll, tab and staff views.
- In the tab view, applying **Transpose** to selected notes of a score that includes a drum track also moved the drum notes, so they changed to another sound or made no sound. Drum notes now stay as they are.
- Fixed the wrong drum sound being entered when you played a MIDI keyboard or pad into a Mabinogi drum track. The standard MIDI drum keys, such as bass drum (36), snare (38) and hi-hat (42), are now entered, played and recorded as the same sound. Keys outside the standard are entered as pressed. For the Mabinogi bass drum, snare drum and cymbals, keys that would make no sound are now entered as that instrument's sound.
- Fixed the snare being dropped first when importing MIDI with four or more drum hits at once for Mabinogi. The bass drum and snare are now kept first and the hi-hat is dropped first. If you choose to drop soft notes or short notes first, that order is used.
- Fixed **Doubled notes only** (formerly level 2) in **Merge chords** dropping different drum sounds in Mabinogi drum tracks. Notes an octave apart, such as the snare (o2a) and the closed hi-hat (o3a), were treated as doubled. Now only the same sound counts as doubled. Keeping important notes and the list of dropped notes follow the same rule.
- Fixed percussion being counted as part of a chord in scores that mix drums or other percussion with melodic instruments. **Chord attenuation** and the chord position in **Select notes by condition** now count percussion separately from melody. When opened from a melodic track, **Arpeggio** no longer reads percussion notes as part of the chord or writes notes into percussion tracks.
- The song check no longer says that out-of-range bass drum and cymbal notes sound at a different pitch. These instruments sound the same at every pitch.
- Fixed notes brought in from a song of the other game making no sound or changing octave. Pasting copied notes, the **Phrase shelf** and **Join another song** with a song file now write the notes so that they sound at the same pitch as in the original game. If the instrument cannot play that pitch, the note moves by an octave and the number of such notes is shown. MML@ text does not say which game it is for, so it is inserted as it is.
- The **Ensemble guide** (Labs), also shown at the top of **Export MML**, warned that scores have different lengths and listed the lengths before filling, even though copying already makes them end together. It now shows the length after filling and names the scores that get rests at the end. It warns only when a score can't be matched exactly. The copied code is the same as in 1.1.5-beta.10.
- Fixed the window opened by **Fix missing notes…** in **Song fix-up** (Labs) being hidden behind it. The window opened last now appears in front, and Esc closes only the front window. The windows for uneven lengths, lengths outside the game and folded notes work the same way.
- Fixed **Tempo list** and **Marker list** completely covering each other when both were open, and not closing with Esc. The window opened last now appears in front, slightly offset, and Esc closes only the window in use. **Per-track volume**, **Dynamics vs. original** and **Song and score MML volume (v)** work the same way.
- Fixed the **Fix missing notes** row in **Song fix-up** showing the number of notes as “0 places”. It now shows the two counts separately, such as “Notes to fix: 0 · Spots left: 6”.
- Fixed tables in the **What's new in this version** window running together as one paragraph.

## 1.1.5-beta.10 (2026-12-31)

The tenth 1.1.5 beta. It is available only on the beta page (beta.binote.pages.dev).

### Changes and improvements

- **How to connect** in **MIDI output** (Labs) and the guide now explain how to create a virtual MIDI port on Windows. With ports from the MIDI Settings app, choose (A) on one side and (B) on the other.
- Playback looks smoother on slow devices. Marking the note that is sounding in the MML editor and drawing the tab now take less work. The sounding note has a yellow background and an underline instead of an outline.
- The start screen and chapter 14 of the guide now list the minimum for mobile devices and the recommendation for large scores: 4 GB of memory and iPadOS or iOS 17 on iPad and iPhone (6 GB for large scores), and 6 GB of memory and Android 11 on Android (8 GB for large scores). These have not been tested on devices yet. BiNote is not blocked on devices below the minimum.
- If the app closed unexpectedly, the start screen asks whether to continue the song you had open. On phones and iPad, it may also ask after you swipe the app away.
- The **staff view** appears sooner for songs with many tracks, and playback stutters less on slow devices. Staves on screen are drawn first, and the rest are drawn as you scroll.
- **Show score book cuts** now makes it clear where sound is lost. The next book starts about 1 second late, so the code of the book before it ends that much early, and the sound in that stretch is not in the code you copy. How a song is split has not changed.
  - The piano roll, tab and staff show the stretch with hatching instead of a light tint, and add a label such as “0.40 s of sound cut” when sound is lost.
  - Click a label such as “Book 2” to open **Split into score books** at that cut.
  - **Split into score books** shows how many seconds of sound each book loses, and tells you again when you copy that book. Places where several tracks sound together are counted once.
- You can choose how the score book moves to the next book at each book cut marker (**Book cut markers** in Labs).
  - **Keep in time** (default): moves on without a pause. About 1 second of sound at the end of the book is lost.
  - **Keep the sound**: plays to the end, pauses for about 1 second, then moves on. Held notes ring out in the book before the cut, and every player's book is made the same length so the next one starts together.
  - Turn on **Split score books here** in the tempo, meter and marker window, press **More** in the marker list, or choose it at a cut in **Split into score books**. The piano roll, tab and staff show how long the pause is.
- **Split into score books** has a new **Listen to this cut** button. It joins the code of the two books as the game plays them and plays the part around the cut.
- Rows in the **Marker list** are shorter. Press **More** (the down arrow) at the end of a row to show **Loop**, **Duplicate…** and the new **Delete marker** below it.
- Deleting a book cut marker (Labs) also clears the score book split you set with it. When you delete all of them, every fixed cut is released and splitting is automatic again. Undo brings back the markers and the split together.
- Even with **Show score book cuts** on, automatic cuts appear only after you run **Split into score books** once in the open song. They are hidden again when you delete all book cut markers. Book cut markers you placed are always shown.
- **Export MML** and **Split into score books** now have **Copy title**. It copies a title for the score in the game and adds a number when there are several scores or books, as in “Night Walk Score 2” or “Night Walk Book 3”.
- The player name boxes in the **Ensemble guide** (Labs) now appear only after you press **Make role list**. Names you wrote still appear next to the instruments when the boxes are folded.
- The **missing notes** check now uses values newly confirmed in the game. One sample zone of an instrument can play 8 sounds at once, and an ended sound keeps its place for about 0.27 seconds. That time and instruments other than piano and violin still need checking, and different devices may drop different notes, so it stays marked as not yet measured.
  - Notes from all players on the same instrument are counted together. Before, each score was counted separately.
  - The piano roll, tab and staff outline the notes the game would drop with a solid line and borderline notes with a dashed line. Borderline notes are in spots that are full with 8 sounds, where a note sometimes drops in an ensemble. Hover or press and hold to see the number of sounds at that moment. While **Fix missing notes** is open, notes to be removed or shortened also show the reason.
  - Choosing a spot in the check list selects its notes.
- Instead of delaying notes, **Fix missing notes** now adds markers, or shortens and removes notes. Choose one of three levels under **How much to fix**.
  - **0 Mark only**: changes no notes and adds a marker at each spot. You can go from marker to marker and fix them by hand, and the markers are kept in a MabiIcco file (.mmi).
  - **1 Overfull spots** (default): fixes only spots where more than 8 sounds play.
  - **2 Keep one place free**: also fixes spots that are full with 8 sounds, so at most 7 remain. Notes may still drop on some devices.
  - Choose **How to fix**. **Remove less** (default) shortens the ends of earlier notes, then removes doubled accompaniment notes, then chord notes. Notes that double the melody go last, and only at overfull spots. **Play it safe** also removes those and the lowest note where spots remain.
  - Choose the **melody tracks**. Their notes are not changed. You can also limit the fix to a range of bars.
  - The summary shows how many notes each method changes, and how many melody notes are doubled and how often doubling changes, before and after.
  - The piano roll, tab and staff preview the notes to shorten.
  - If shortening would push a track over the character limit, the next method is used. You can also let chord distribution make room.
  - At each spot where a melody double would be removed, you can leave it or remove another note instead. Markers can be added at the spots that remain.
  - Each spot shows the notes to change, and you can listen to it before and after the fix.
  - The window has a section you can open that explains why notes drop and how to fix them by hand.
  - **Fix missing notes** in **Song fix-up** (Labs) works like 1 Overfull spots with Remove less.
- **Fix missing notes** has a new **Move by an octave** section. It shows how many dropped notes remain if you move a track instead of removing notes, and which tracks already play at that height. The sound changes, so listen and choose for yourself.
- Added **Start the melody early** (not yet measured) to the same window. Instead of removing notes, it moves the melody and backing melody slightly earlier so that the accompaniment is dropped instead, either by phrase or for the whole track. It has not been checked in the game and may have no effect, so it starts turned off.
- **Whole-song plan** (Labs) can also fix **missing notes**. It fixes them after merging, counts again once the characters fit, and puts back notes that no longer need to go. If fitting the tracks or characters newly drops the melody somewhere, those spots are listed. It is off by default.
- **Keep a version before big changes** (Settings → Saving, on by default) now covers more tools. The current song is also kept before Fix missing notes, Compare instruments and keys and Match volume to the reference, and before Transpose, Major/minor change, Fit to key signature, Adjust volume, Chord attenuation or Restore tuplets is applied to the whole song.
- When you listen to a bass drum, cymbal or snare drum track through **MIDI output** (Labs), you can turn on **Send pitches as written**. One track can then play every drum sound of the external instrument, such as snare and hi-hat, without changing the track instrument. The sound in the game and the MML do not change.
- **Accidentals That Match the Key** (Labs → Show): in the staff view, notes outside the key signature get the name that key normally uses. In C major, E♭ is shown instead of D♯, or D♯ when an E follows. Double sharps and double flats are used only when they fit the next note exactly. This also applies to score printing and MusicXML.
- **Part** layer (Labs): the piano roll and staff show only the tracks in the same score with the same instrument as the selected track. The staff gathers the tracks of a violin, lute, mandolin, folk guitar, ukulele, electric guitar, bass guitar or cello onto one staff. Turn that off in Labs → Show to keep one staff per track.
- Score printing now has **Print each part separately**. Each part starts on a new page, with page numbers from 1 and the part name at the bottom.
- **Write Parts at Sounding Pitch** (Labs → Show, off at first): instruments that sound in a different octave from the MML, such as the violin, are written at the pitch you hear. It applies only to the staff with the **Part** layer and to score printing.
- **Staff Clef** (Labs): choose the treble, bass, alto or tenor clef in the track menu. The choice is saved in the song. With **Auto**, the cello and bass guitar use the bass clef, and the lute is written an octave higher, like the folk guitar.
- **Staff Notation** (Labs, toolbar ⋯): change the accidental of the selected notes to another name with the same pitch (Alt+J), or add 8va and 8vb to reduce ledger lines. The same menu works in the piano roll, tab and staff, and the result is saved in the song.
- **Tidy up** (Labs, top of the staff, off at first): tidies short gaps and overlaps between notes so fewer tiny rests are shown.
- With **Note entry** on in the staff, clicking an empty line or space with a mouse or pen places a note there (Labs). A faint preview shows the note first. The **Draw** tool in the piano roll shows the same preview.
- Score printing now has **Print breaks** (line and page), **Print marker names as rehearsal marks** and **Hide resting staves**. Breaks are saved in the song; earlier versions show them as work notes.
- The new staff and print features only change how the score is shown. The sound, MML and character count stay the same.
- **Add chord accompaniment** and **Start from chords** (Labs) have a new rhythm, **16th swing** (4/4). It splits two sixteenths into a 12th and a 24th and suits tempos from 70 to 110. In **Start from chords**, the eighths of the melody stay straight with this rhythm. Other rhythms make the same notes as before.
- **Add chord accompaniment** and **Start from chords** (Labs) have three new triplet rhythms. **Broken triplets** and **Triplet beats** work in 2/4, 3/4, 4/4 and 2/2, and **Swing triplets** works in 4/4. Triplet beats uses up to 2 chord notes so that notes do not drop.
- **Start from chords** (Labs) has a new **Add triplets** option. It turns some of beats 2 and 4 in the melody into triplets. It is on at first for triplet rhythms, and you can turn it on for eighth-note swing rhythms. It cannot be used with **Calm**.
- **Add chord accompaniment** and **Start from chords** (Labs) now tell you before you add an accompaniment how many spots it creates that drop notes in the game, and how many are borderline.
- In **Snap selected notes to grid**, turning swing on changes **Snap** to **Start and end separately**, and turning it off brings back the value you had before. **Start and end separately** no longer needs Labs. At 2:1 the pair names also show the lengths, as in “1/8 pairs (6-12)”.
- The start screen now has a **Paste MML@** button next to **New score**. Before, the only way in was a link in the **What you can open** card. The start buttons are laid out three to a row, and **Start from chords** (Labs) moved to the end.
- The **Paste MML@** window has a new **Paste from clipboard** button, shown while the box is empty.
- On devices with a mouse, a line under the start buttons says you can also press Ctrl+V or drop a file.

### Names and descriptions

- Many names in the Korean interface have changed. Features, shortcuts, saved songs and settings are unchanged. In English, only the names below change.
- The volume fader on each track is now called **Per-track volume** instead of **Playback volume**. It applies only when listening in the app and does not change the MML.
- The volume used in the game is now shown as **MML volume (v)**. It replaces **Track volume v** and **Score volume v** in the track and score menus.
- The preview window of **Tidy MML text** now has the same name as the menu.
- The MIDI recording bar now labels the **Recording mode** and shows what the selected mode does. On phones, **Close** is now next to the title and the description is hidden while recording, so more of the score stays visible.
- **Adjust to the limit** now always says at the top that notes may be trimmed or dropped.
- The help for **Replace** in MIDI recording and tap entry now says that notes in bars you rested in are cleared too. The range that is cleared has not changed.

### Fixes

- Fixed ensembles drifting apart on repeat when a song has two or more scores and one ends early. **Export MML** and **Split into score books** now fill shorter scores with rests and tempo, so all scores loop back together. Copy all of your scores again.
- Fixed the screen freezing for several seconds when opening or editing a song with many tracks and notes in the **staff view**. Songs with many piano or harp tracks in one score were affected most.
- Fixed autosave being put off for as long as you kept editing. It now saves every 10 seconds.
- Fixed large songs not being autosaved when you had imported but not edited them. Songs with 3,000 notes or more are now saved before they open in the staff view.
- Fixed stuttering when the staff view moved to the next line during playback, or when you scrolled it yourself.
- The import window opens sooner for large MIDI, MusicXML, and Guitar Pro files.
- When MIDI output went to a virtual port that comes as an (A) and (B) pair, played notes could be entered again while the MIDI keyboard connection was on. This no longer happens.
- With **Show score book cuts** on, adding a book cut marker, undoing it, and then editing the song (such as inserting or deleting a bar) made the undone marker's **Book 2** line appear again. Only the line was drawn; the marker was not back in the song. This no longer happens in the piano roll, tab or staff.
- With a slower playback speed, listening in **Find similar passages** and **Phrase shelf** stopped before the passage ended. This no longer happens.
- Fixed key signatures on bass clef staves being drawn at the treble clef positions.
- Fixed MusicXML export writing every black key as a sharp in songs with a flat key signature. Labs must be on.
- Fixed the **Open in piano roll** button, which appears when you select a note in the staff view, covering nearby notes, so clicking them opened the piano roll. The button now appears where it does not cover notes.
- Fixed **Whole-song plan** (Labs) sometimes using more tracks than you set when it fitted the characters of a song that has empty tracks.
- Fixed swing in **Snap selected notes to grid** removing the notes that follow or leaving gaps between notes. Beats where two notes would land on the same place and beats with triplets are not changed, and are shown as “Beats left as they are”.
- Pressing Ctrl+V to paste MML@ text did nothing after you had pressed a button or closed a window. This is fixed.

## 1.1.5-beta.9 (2026-12-30)

The ninth 1.1.5 beta. It is available only on the beta page (beta.binote.pages.dev).

### Changed shortcuts

- **Ctrl+Shift+S** now runs **Save as** instead of saving as MabiIcco (.mmi). Save as MabiIcco is now **Ctrl+Alt+Shift+S**. This is the same in all three keymaps (BiNote default, MabiIcco compatible, BiNote shortcuts v2).
- In the MabiIcco compatible keymap, **F3** now goes to the **song start** instead of the next match. To find the next match, press Enter in the find box.
- To go back to the old key, open the Shortcuts window (Ctrl+/), press **+ key** on the **Save as mmi** row, and press Ctrl+Shift+S. Set F3 the same way on the **Find next** row.
- Keys you set yourself and keymaps you made earlier do not change.

### New features

- **Switch game (Mabinogi)** is back (Labs → **Game ▸**). Edit and export a song for Mabinogi, the PC online game from 2004, under its rules. Mabinogi Mobile played on a PC is still Mabinogi Mobile. Notes and tempo do not change, so switching back to Mabinogi Mobile gives you the same song as before. It works in the piano roll, tab, and staff.
  - A score has three tracks (melody, chord 1, chord 2) with limits of 1200, 800, and 500 characters. The shortest length is l64, as in Mabinogi Mobile (dotted l64. included).
  - Tempo is written where a note or rest starts, not in the middle of a sounding note. You are told when there is no such place.
  - Mabinogi songs can use the **Drum** instrument. Each of 15 sounds, such as bass drum, snare, hi-hat, and cymbals, has its own note. With Game for new and imported songs set to Mabinogi, drums in imported MIDI and Guitar Pro files are moved to these notes. Transpose and Major/minor change leave drum notes where they are.
  - Mabinogi songs use that game's instrument list. Added ukulele, whistle, roncadora, tuba, lyre, electric guitar, cello, gayageum, bass guitar, snare drum, five festival instruments, and four tuned instruments. Instruments found only in Mabinogi Mobile are not in the list. Songs that already use them are left as they are, and Song check points them out.
  - Each Mabinogi instrument has a fixed set of notes with sound. Other notes stay silent, and Song check points them out. For instruments that sound octaves above the written note, such as the violin, imported MIDI notes are written that much lower.
  - Load the sound files (.dls) of Mabinogi as sound packs and they are matched to the instruments of Mabinogi songs.
  - Notes of different pitches tied with & (slurs) now play with the second note struck again, and Song check points them out. This follows what a player told us about Mabinogi and has not been checked in the game.
  - The code you paste into the game leaves out these &. MIDI and MusicXML exports also contain separately struck notes. The screen and saved files keep the & as you wrote it.
  - Techniques that tie different pitches with &, such as slides and bends, are not made.
  - An & between notes of the same pitch, and Mabinogi Mobile songs, are unchanged.
  - Character limits and length counting follow known values and have not been confirmed in game. Instrument ranges and timbre boundaries are read from the game's sound files, and the volume curve is borrowed from Mabinogi Mobile. Please tell us if something sounds different in Mabinogi.
- Choose the **Game for new songs** on the start screen (Labs). New scores, Start from chords, built-in templates, MML@ paste and imported files all open as songs for that game. **Import as game** in the Labs menu is now **Game for new and imported songs** and is the same setting.
  - The game of a song appears in the editor and in the recent work list. Press the label in the editor to switch games.
  - After you switch, things to check appear below the toolbar: instruments missing from the game, notes that make no sound, instruments heard at a different height, tracks over the character limit, and so on. It works the same in the piano roll, tab, and staff.
  - The accent color turns orange in Mabinogi songs. You can pick a color for each game in Settings → Display.
- Added **Convert for another game** (Labs → **Game ▸**). Converts a Mabinogi Mobile song for Mabinogi, or the other way round. It works the same in piano roll, tab and staff.
  - Instruments and octaves are matched so that the pitch and volume heard in the game stay the same. No notes are removed, and note positions and tempo are kept. Notes that cannot be played at the same pitch move to the nearest octave, and their number is shown before you apply.
  - When converting for Mabinogi, scores with more than three tracks are split into several scores. If an instrument is not in the target game, you must choose another one first.
  - You can keep the original and make a copy as new work, or change this song. Either way, the song before converting is kept as a named version.
  - It can also be opened from the notice shown after switching the game, from the game label next to the song title, and from the song check. The result has not been checked in the game.
- **Restore tuplets** now lets you choose which groups to restore. It also finds lengths rounded down to ticks, such as l7 in Mabinogi code. Groups that would push later notes are left as they are, and you can choose them after seeing how many notes move and by how much. The song check reports these lengths too.
- Added **book cut markers** (Labs). Turn on **Split score books here** on a marker to always cut there when splitting into score books. It is saved with the song.
  - Turn it on or off at the edit cursor with Alt+Shift+M or Song → Fit the character limit → **Split score books at cursor**. The tempo, meter and marker window and the marker list have it too. It works the same in the piano roll, tab and staff.
  - A song that fits in one book is also split at its book cut markers.
  - Cuts you fix in the Split into score books window are saved with the song as book cut markers. With Labs off they last only while the song is open, as before.
- **Drum Staff** (Labs → Show ▸, on by default): gathers bass drum and cymbal tracks onto one staff in the staff view, like a drum score. Tracks in different scores are gathered too.
  - Cymbals are drawn above the staff with × heads, and the bass drum in the bottom space with round heads. Click a note to select the track it belongs to.
  - In Mabinogi songs, each of the 15 sounds of the **Drum** instrument has its own position and head shape, and the snare drum instrument uses the snare position.
  - Printed scores and MusicXML export use the same positions and head shapes.
  - This works in the staff view only. The piano roll, the tab, and the song itself do not change.
- **Listen with another sound** now offers the **drum kits** and other banks of a soundfont. The piano roll, tab, and staff use the same window. The song and its MML do not change.
  - Bass drum and cymbal tracks play one sound of the kit. Change it to another, such as a floor tom or a ride, in **Sound from the kit**.
  - On the Drum of a Mabinogi song, the 15 parts play the same parts of the kit.
  - WAV export and roll recording use the sounds as you hear them.
- When drum sounds are skipped while importing a MIDI or Guitar Pro file as a Mabinogi Mobile song, the import window tells you how to hear the full drums (beta versions only).
- Added **MIDI output** (Labs). Edit while hearing chosen tracks through a connected synthesizer or a virtual instrument (VST) on your PC instead of the app. Choose it under the instrument button → **Listen with another sound** → **External MIDI**. The piano roll, tab, and staff use the same window, and the song and its MML do not change.
  - Each score gets a channel automatically. You can also choose channels yourself or use one per track, and send a program and bank.
  - If the external sound is out of step with the app, adjust **Timing** in Labs → **Import & export ▸** → **MIDI output…**.
  - Virtual instruments on the PC connect through a virtual MIDI port. See **Show how to connect** in the MIDI output window.
  - WAV files and roll recordings cannot include the external device, so those tracks use the game instruments.
  - Works in Chrome and Edge on a PC or Android, not on iPad or iPhone.
  - Saving a project that uses External MIDI in an older version removes that choice.
- Added shortcuts. They are the same in all three keymaps, and you can change them in the Shortcuts window.
  - **Ctrl+Shift+C**: open Export MML
  - **Alt+R**: turn the loop range on or off
  - **P, E, D, C**: the Draw, Select, Eraser, and Scissors tools in the piano roll. While Re-enter pitches is on, C, D, and E enter note names. They are not used in the tab and staff.
  - **Ctrl+Alt+F** (⌘⌥F on Mac): find and replace in the MML editor. Ctrl+H still works. On Mac, ⌘H hides the app, so BiNote shows ⌘⌥F.
- Added commands to the Shortcuts window for the playback metronome and for mute and solo on the current track. They have no default key, so assign the keys you like.
- In the MML editor, **Ctrl+D** selects the next match of the selected code, one at a time. Edit all of them at once, and undo it in one step.

### Changes and improvements

- Added drums to the free basic sound. If you already have the basic sound, the new file (about 1.8 MB) is downloaded again.
- Moved **Chord name row** and **Show as Symbols** in the Labs menu into a new submenu, **Show ▸**.
- **Suggested cuts** in **Rearrange sections** now look farther: up to 64 bars on each side of the join instead of 32. When you take out a long solo or drum passage, a matching place well before it can now be suggested (Labs).
- **Whole-song plan** now uses the results of **Compare instruments and keys** when you choose an instrument (Labs).
  - The instrument list shows the number of folded notes and marks **Suggested** instruments. Changing the instrument also moves the notes to the octave with the fewest folded notes.
  - **Compare instruments and keys…** opens the comparison window from the plan, and **Add to plan** puts the chosen instrument and octave into the plan. The song changes when you apply the plan.
  - You are told when a change lets a score be merged with another row of the same instrument, and **Calculate merge gain** shows how many notes would be lost.
  - When a track is over the character limit and moving the key would save more than 3% of the characters, a notice tells you.
  - Fixed instruments not measured in the game, such as the daegeum and geomungo, being shown as having every note in range.
- The **By hand** list in **Whole-song plan** now shows the dropped notes for every track count (Labs). Previously only counts already worked out had a number, so the same score could show a different list depending on what you had pressed.
  - Numbers already worked out and rows set by hand stay when you choose something else or come back from another tab, as long as the song has not been edited.
  - Merging into one score and reducing each score on its own are easier to tell apart.
- Merging several scores now looks for the combination that drops fewer notes (Labs). Previously only three representative combinations were compared when there were many. A quick result appears first, the search continues after it, and you can stop it at any time. This applies to **Whole-song plan** and to **Merge plans**.
- Error, warning, information, and success messages now look the same across the app. The text uses the normal text color, and the icon, light background, and border color show the type.
  - When there are only warnings, the checks button in the status bar shows a yellow warning icon instead of a yellow background.
- Adjusted the button color of the green, orange, pink, and teal accents (light theme) and the purple accent (dark theme) so that button text is easier to read. Accent-colored and secondary text in the dark theme is also brighter.
- Shortcuts written in help text now follow your current keymap. The text changes when you change a key, and commands without a key show none.
- Command names in the Shortcuts window now match what they do. Paste, split, song start and end, and previous and next bar say **edit cursor** instead of play cursor, and **Play/stop** is now **Play/pause**.
- The staff help now describes entering and editing notes in the staff.
- Added missing keys to the shortcut table in chapter 13 of the guidebook.

### Fixes

- Fixed Alt+number not setting the volume right after clicking a tool button or using the grid dropdown. The same goes for Alt+Shift+number and Alt+` (v0).
- Fixed Alt+Shift+↑ / ↓ duplicating the line of code, and Ctrl+Shift+K deleting it, when the cursor was in the MML editor.
- Fixed Ctrl+Z and the arrow keys sometimes being ignored when pressed right after moving or taking out a section in **Rearrange sections** (Labs).
- Fixed songs sometimes missing from **Recent work** when **Automatic Drive sync** was on and you reloaded right after saving an unedited song to Drive or opening one from Drive. The song saved in Drive was not affected (Labs).
- Fixed wrong sounds that could play when a soundfont with several banks was loaded together with other sound packs.
- Fixed **Delete bar** also deleting notes from the next bar when a mid-bar meter change had made the bar short. **Replace** recording no longer clears notes in the next bar either.
- Fixed **Tap tempo**, bar line dragging (**Both sides only**) and **Every bar** pedal release miscounting bar lines in songs with such short bars.
- Fixed the cymbal's gong sound (`o2d+`) turning into a plain cymbal in Mabinogi songs when **Transpose** or inserting a phrase moved its pitch. **Transpose** and **Fit to key signature** now leave percussion such as bass drum and cymbals where it is in both games.

## 1.1.5-beta.8 (2026-12-30)

The eighth 1.1.5 beta. It is available only on the beta page (beta.binote.pages.dev).

### New features

- Added **Whole-song plan** (Labs, the first tab of Fit the character limit). Choose 3, 6, 12, 18, or 24 total tracks, or enter a number, and merging, distributing, and dropping notes are worked out per instrument and applied together. The piano roll, tab, and staff use the same window.
  - Choose **Suggested** or **By hand** for each instrument. Instruments set by hand stay fixed and only the rest are worked out again. With **Protect** on, no tracks are removed and no notes are dropped.
  - Try a different instrument for a score. You are told how many notes fall outside its range and change octave.
  - Bass drum and cymbals stay on one track or split to another. Hits at the same place in each bar are dropped together, and each group can be turned off. **Lengthen notes** removes rests without dropping notes, but the hits ring longer.
  - Listen before applying, and see the dropped notes in all three views. One undo brings everything back.
- **Merge several scores into one** (Labs, Fit the character limit → Merge chords): choose several scores of the same instrument in **Track group** to reduce all their tracks together into one score. Fewer notes are dropped than when each score is merged separately. Compare the dropped notes and characters of each plan in **Merge plans**, and listen before applying. Scores that can't be merged together, for example because volume or pan differs, show the reason.
- **Google Drive** (Labs → Import & export ▸ **Save to Drive**, **Open from Drive…**): saves a song to your Google Drive so you can continue on another device, such as an iPad or a PC. You sign in to Google once on each device. Songs go into a **BiNote** folder created in My Drive. It saves only when you press the button. A newer version saved from another device is not overwritten, and you can keep both versions. Sound packs and original audio are not saved.
- **Automatic Drive sync** (Labs, turned on in Settings → Saving, off by default): a song saved in Drive is uploaded each time you edit it, and it is replaced automatically with changes from your other devices. Turn it on on every device you use. Nothing is replaced during playback or input, and one undo brings the old song back.
  - Before replacing a song you edited on this device, a **sync backup** is kept. Restore it or open it as a new song in the **Versions** window. Backups exist only on this device, up to 5 recent ones per song.
  - If a song was edited separately on two devices, nothing is replaced until you choose. Whichever you choose, the other song is kept as a backup or a new file.
  - The status bar shows whether the song is the same as in Drive or not uploaded yet.
- Added **Import Guitar Pro files** (Labs). Open a Guitar Pro 3 to 8 file (.gp3, .gp4, .gp5, .gpx, .gp) in File → **Open score**, or drop it on the window. The first time needs an internet connection.
  - Strings, frets, tuning and capo go to the tab as they are, and repeats are written out in playing order.
  - Techniques such as bends, slides, hammer-ons and pull-offs, harmonics, palm mutes and trills are carried over too. See how many there are of each and choose whether to bring them in.
  - Techniques that cannot be carried over, such as vibrato and tapping, are counted and can be left as memos at their places.
- **Print score** (Labs → **Print…**, Ctrl+P): lays out staff notation, tab and chord names on A4 pages to print or save as a PDF. What you see in the preview is what prints.
  - Choose **Staff**, **Tab** or **Staff and tab**. Tab prints the tuning and capo, fret numbers and rhythm stems. Bends and slides aren't printed yet.
  - With several scores, print them together, or separately with each score starting on a new page so you can hand them out.
  - Choose from three note sizes, and print in track colors if you like. To make a PDF, select “Save as PDF” in the printer list on the print screen.
- **Tap in rhythm** (Labs): tap the F or J key or the screen while you listen to the original, and notes are entered in that rhythm. If you slow down playback to tap, the notes still go where they belong at the original speed. It works in the piano roll, tab and staff.
- Added **Start from chords**. Press chords to lay down an accompaniment, then listen to melody options and pick one to start a new song. It appears on the start screen and under Labs → Techniques & ornaments ▸. Melody options are starting points to rework, and the melody with the same number may change in a later version (Labs).
- Added **Reharmonize**. Click a chord name to listen to other chords that fit there and swap one in. It works on accompaniment made with Add chord accompaniment and on accompaniment already in the song, and the melody does not change (Labs).
- Added **Rearrange sections** (Labs → **Whole song ▸** → **Rearrange sections…**). Move, take out or repeat the sections made by structure markers, and open the result as a new song. The current song is not changed. Piano roll, tab and staff use the same window.
  - Length, bar count and characters per track are shown next to the current song while you change the order. Taking sections out gives you a short version.
  - For a song without structure markers, split every few bars or type the bars to split at. You can also split at a beat inside a bar.
  - **Suggested cuts**: select a place where sections were newly joined to see nearby places where the chords carry on. You can listen to 2 bars on each side before choosing.
  - You can add a rest of 1 beat, half a bar or 1 bar at a join.
- Added **Find similar passages** (Labs → **Select & fix ▸** → **Find similar passages…**). Use a passage you have fixed as the source to find places in the same track with the same or similar notes, then copy it to the places you select in one go. Piano roll, tab and staff use the same panel and the same marks.
  - Each place shows how many pitches, lengths and volumes differ, and the notes coming in and going away are marked in the editing view. Check the result first with **After copying** and **Listen to the result**.
  - The volume already at each place is kept. Choose **Notes and volume** to copy it as well.
  - One undo step reverts the copy, even to several places. The places are not linked to the source afterwards.
- Added **Phrase shelf** (Labs → **Select & fix ▸** → **Phrase shelf…**). Keep passages you use often under a name and insert them at the cursor in any song. Piano roll, tab and staff use the same panel and the same marks.
  - Select notes and choose **Save as phrase…** to keep up to 6 tracks of one score together.
  - Check the notes coming in, the notes going away and the character count first, and hear it with **Listen to the result**. One undo step reverts it.
  - Pitch is fitted to the key signature and can be changed by semitones or octaves. Choose between overwriting and inserting.
  - The shelf is stored on this device and is included in Export settings and full backups. A single phrase can also be shared as an .mme file.
- Added **Compare instruments and keys** (Labs). See how notes heard in another octave, timbre boundary crossings, long notes that end early, and character counts change across 13 keys and every instrument. The piano roll, tab, and staff use the same window.
  - Up to 3 instruments whose range and sound length fit are marked **Suggested**. Listen before applying to check whether the timbre suits the song.
  - Applying changes the notes, instruments, and key signature together. One undo brings everything back.
- **Keep original pitch**: the original no longer drops in pitch when you lower the playback speed. Turn it on or off under **Playback speed** in the menu next to the play button (on by default). While the tap tempo bar is open, the original plays like tape as before (Labs).
- **Pitch** in the original bar: raises or lowers the original in semitones and cents as you listen. The value is remembered for each original, and the song and the MML do not change (Labs).
- **Sound map**: draws behind the piano roll notes which pitches sound in the original and when. Turn it on with the **Sound map** button in the original bar and change its strength under **⋯**. With the select tool, click an empty spot to hear that note. In tab and staff, you can open the piano roll alongside (Labs).

### Changes and improvements

- In the piano roll, press an empty cell and drag up or down to choose the pitch of the new note by ear. Dragging sideways still sets the length, and the pitch does not change if your hand shakes a little while you do.
- **Re-enter pitches** (Alt+E) now also works in the piano roll and tab (Labs). After tapping, press **Fill in pitches** to enter pitches one by one from the first note. Use A-G or the left keyboard in the piano roll and fret numbers in the tab. MIDI keys work in every view.
- **Adjust to the limit** can now drop bass drum and cymbal notes. **Lengthen notes** and **Fill longer rests** were added too (Labs).
- **Merge chords** freezes the screen for less time when you choose tracks or a merge plan, and when you apply it. The merge results are the same as before.
- **Transpose** now moves the key signature too when you move the whole song. To move only the notes, turn off **Move the key signature too**.
- Notes outside the instrument's range, which fold by octaves, are easier to spot. The piano roll now draws them with bold stripes, and the tab and staff, which had no mark, show an arrow (↑ ↓) pointing the way the note folds. Bass drum and cymbals are not marked because they sound the same at any pitch.
- With Settings → Display → **Show timbre zones** on, the piano roll also shows the folding areas with gray hatching and a thick line.
- On phones and iPad, Pitch, Sound map and Waveform in the original bar are now inside one **Listen & view** button (Labs).
- Drawing the chord name row takes less work in long songs (Labs).
- Added a privacy policy. Open it from the ? menu → About BiNote.

### Fixes

- Fixed **Join another song** and **Duplicate section** refusing some sections when a track had very low notes (below o0).

## 1.1.5-beta.7 (2026-12-29)

The seventh 1.1.5 beta. It is available only on the beta page (beta.binote.pages.dev).

### Changes and improvements

- **Add chord accompaniment** has 14 new rhythms, including ballad, 8-beat, shuffle, swing, bossa nova, jazz waltz, march and polka, Gutgeori, Semachi, Ondo and Matsuri. Pick one from the **Rhythm** list. It also works in 9/8, 12/8 and 2/2. Rhythms that do not fit the song's meter are dimmed and show the reason (Labs).
- **Chord range** now has **Jazz (seventh chords)**. Tensions can be added automatically or picked cell by cell, and with **Avoid** on, accompaniment notes a half step away from the melody are avoided. Cells whose chord was changed show ◆; click one to see why (Labs).
- In the accompaniment window, where to put the tracks is now **Players** (Solo, Duo), and leaving out the 5th is now **Chord notes** (2, 3, 4). It tells you beforehand how many tracks and people are needed. Rhythms where the bass and the chord take turns put both on one track. How that sounds has not been checked in the game yet (Labs).
- When you change the rhythm or a chord while listening to the accompaniment, playback continues from where you were (Labs).
- Added **Keep technique notes together** to **Keep important notes** in **Merge chords** (Labs, on by default). Notes made together are handled as one group instead of being judged one by one. Turn it off for the same result as before.
  - Rolled chords keep their highest and lowest notes. With **Try shortening note ends before dropping** on, middle notes are shortened and fitted in as well. When a note is dropped, the remaining notes are spaced evenly again.
  - Grace notes and trills/tremolos are never left half done. When there is no room, only the main note stays or the whole group is dropped.
  - Notes lengthened by the pedal or up to the next note go back to their original length to make room.
  - The window shows how many groups change and which technique each note belongs to. The piano roll, tab and staff mark the changing groups and the notes that will start earlier in blue.
  - Notes without a record, such as in imported songs, are found by their shape and labeled "looks like a rolled chord" and so on.
- **Merge chords** and **Distribute chords** now tell you beforehand how many made records can no longer be restored or edited again after notes move.
- **Adjust to the limit** now treats a rolled chord as a whole and drops its middle notes first. Before, no note of a rolled chord could be dropped (Labs).

### Fixes

- Fixed Add chord accompaniment leaving a cell empty when you picked add9 with **Hold** or **Every beat**. Accompaniment you already added stays empty there until you add it again (Labs).
- Fixed the chord name row showing a different name for chords made with Add chord accompaniment. For example, a Dm9 without its root no longer appears as FM7 (Labs).
- Fixed songs imported from MIDI and MusicXML showing `.mml` in the window title. They are saved as a project (.mme), as before.
- In Merge chords with **Try shortening note ends before dropping** on, a slide could be cut before the note it arrives at, and that note disappeared without notice. Fixed (Labs).

## 1.1.5-beta.6 (2026-12-28)

The sixth 1.1.5 beta. It is available only on the beta page (beta.binote.pages.dev).

### Changes and improvements

- In dark themes, the tab view now shows the selected track's fret numbers in black on a brighter box. Boxes for dark track colors are lightened a little so the numbers stay readable.
- Settings → Display → **Other tracks** is now called **Selected track emphasis**, and its values are **None** (was Strong), **Normal**, and **Strong** (was Outline). The display and your saved setting stay the same. Command search still finds the old names.
- When a MIDI or MusicXML import runs short of chords, the least important notes are dropped first. The top and bottom notes of the song are kept, and notes doubled by another instrument go first. To import as before, set **Drop order** to **Middle first (keep outer)** (Labs).
- When chords are short, up to 3 instruments that are **fine to leave out** are listed, least important first. Instruments that carry the melody or bass are not suggested. Nothing is left out until you press [Leave out] (Labs).
- **Match tempo to the reference** (Labs → Tempo ▸): finds bars with a tempo gap from the original and writes tempos so they meet the original there. You can also open it with the button next to the tempo gap notice in Dynamics vs. original. A table shows the tempo gap and the new tempos bar by bar before you apply. Some bars may be matched wrongly, so listen along with the original afterwards.
- **Match volume to the reference** (Labs): added a **Match all…** button above the table in Dynamics vs. original. It raises and lowers v by each bar's difference, all at once. Volume differences between notes inside a bar are kept.
- **Drift** in Dynamics vs. original is now called **Tempo gap** and reads like "2.79 s ahead" or "0.12 s behind" instead of + and −. Ahead means your song runs before the original.
- The table in Dynamics vs. original now follows the current bar during playback. If you scroll it yourself, it follows again after 4 seconds.

### Fixes

- Fixed smudged bold text in the tab view: the selected track's fret numbers and the chord names. Bold text in the piano roll and the MML editor is sharper too.
- Fixed blurry text and lines in the piano roll, tab, and volume lane when the browser zoom is not 100%, such as 90% or 125%. Fret boxes and note edges are now crisp at 100% as well. Staff view was not affected.
- Fixed many notes being left out when importing MIDI made by Basic Scriptor because another instrument had the same pitch. **Keep one of the same note across parts** now compares only parts played by the same instrument (Labs).
- Fixed Basic Scriptor MIDI with a single decimal tempo drifting away from the original recording toward the end of the song. **Tempo import** now starts on **Fit within tolerance**, which splits the tempo into several whole-number tempos to keep the original timing (Labs).
- Songs imported with an earlier version do not change. Import the MIDI again to get the missing notes back.
- Fixed **Match note starts to the reference** giving no notice when the chosen bars have a large tempo gap from the original, where it could match the wrong notes and make the tempo worse. It now shows the bar where the gap starts and its largest value, and asks once more before applying.

## 1.1.5-beta.5 (2026-12-28)

The fifth 1.1.5 beta. It is available only on the beta page (beta.binote.pages.dev).

### Changes and improvements

- **Copy diagnostics** now includes the number of notes and tracks in the current song, how long the screen froze, and what was being done at the time. Song content and file names are not included. Freezes are measured only in Chrome and Edge.
- In Chrome and Edge on Windows, turning off **Connect MIDI keyboard** now releases the keyboard right away. Unplugging a keyboard while it is connected can freeze the browser, so turn the connection off first.
- Added a note that the built-in sound **BINOTE BASIC** works only in BiNote. Other programs such as 3MLE and MabiIcco are not supported.

### Fixes

- Fixed the screen freezing and catching up much later in a song with many notes when you add or edit notes quickly, or change the volume of selected notes quickly with Alt+wheel or Alt+↑/↓. In such songs the MML code and song check results now update when you pause briefly, and about once a second while you keep editing.
- Fixed a note that kept sounding, and kept growing during recording, when a MIDI keyboard was unplugged with a key held down.

## 1.1.5-beta.4 (2026-12-27)

The fourth 1.1.5 beta. It is available only on the beta page (beta.binote.pages.dev). It fixes usability problems before the 1.1.5 release.

### Changes and improvements

- **Add empty track and spread** — If a score over the character limit has room for another track, **Distribute chords** shows this button first. It adds an empty track and picks the spans to move; check the result and press **Apply**. If you close without applying, the added track is not kept. Splitting into score books is suggested only when an empty track is not enough.
- The **Apply** button in **Distribute chords** stays visible without scrolling.
- If you select only some tracks of a score in **Export MML** and notes would be left out, the names of those tracks appear above the copy button.
- When you open a song, the piano roll starts at the height of the notes on the first screen. If you select a track and none of its notes is visible because of the height, the roll moves to where they are. It does not move during playback or while you drag notes.
- Added **Delete track** to the **Edit** menu. It deletes the selected track, and command search finds it too.
- **Command search** now finds features with words such as revert, remove, import midi, game and copy.
- Unified the wording of on-screen messages and the guide (Korean).

### Fixes

- Fixed notes missing from the copy when Distribute chords added a new track while the **Export MML** window was open. The new track was not selected. Tracks you unticked yourself stay off. If you copied a song this way in an earlier version, copy it again after updating.
- Fixed high notes hidden behind the bar number and tempo rows after pressing **Fit whole song**.
- Fixed **Import MusicXML** replacing the song without asking. It now asks first if there are changes, and then tells you how to reopen the previous song.
- Fixed tracks drifting apart later in the song even after opening a MabiIcco file (.mmi) and pressing **Fix all** in **Find off-beat lengths**. This happened in scores moved to a tempo slightly different from the original. Such scores are now matched exactly to where MabiIcco plays them. If you fixed a song in an earlier version, open the original .mmi again and fix it.
- Fixed tempo marks that are not in the original being added when opening a MabiIcco file with short tempo changes.

## 1.1.5-beta.3 (2026-12-26)

The third 1.1.5 beta. It is available only on the beta page (beta.binote.pages.dev).

### Changes and improvements

- **Transcribe from audio** — With **Place on the song's tempo** on, the key signature sent by Basic Scriptor now stays in the new song. If the current song already has a key signature, that one is kept. The key is estimated from the audio and can be wrong; the notes and the game code do not change.
- **Keyboard direction** — You can put the black keys of the horizontal roll on the left. Choose it in **Settings → Display → Keyboard direction**; no other setting changes.
- **Wheel direction** — You can make the wheel move the horizontal roll up and down (pitch) and Shift+wheel move it left and right (time). Choose it in **Settings → Display → Wheel direction**.
- Both settings start as **Match key set**. If your key set is **MabiIcco compatible**, the black keys move to the left and the wheel moves up and down after the update, as in MabiIcco. To keep them as before, choose **Black keys on the right** and **Wheel time · Shift+wheel pitch**. With other key sets, nothing changes.
- Fixed Shift+wheel not moving the pitch in browsers that treat Shift+wheel as horizontal scrolling.

### Moved from Labs to regular features

These now work without turning Labs on. They are in the same menus in the piano roll, tab and staff.

- **Full backup** and **Open song from backup** — Open them from **Settings → Saving**, under the recent work list, or from command search. You can also choose a backup file (.zip) with Open score or drop it on the window.
- **Export settings** and **Import settings** — Find them in **Settings → Saving → Settings file** and in command search. Resetting all settings to their defaults is in the same place.
- **Save tracks as WAV** — Moved to **File → Save in another format**. The button in the Mixer tab and **Save only this track as WAV** in the track menu stay where they were.
- **Song minimap** — Moved to **View → Show**. It starts on for PCs and tablets, and off for phones because the screen is small. If you have turned it on or off before, your choice is kept.

### Labs

- **Split between two players** — Two players can share a score with 4 to 6 tracks, three tracks each. Turn it on in **Labs → Import & export → Split between two players** or in the **Export MML** window, and the score becomes two sheets. Copy one for each player, paste them, and start together. Both sheets have the same length and tempo, so you stay together across several score books. A 6-track score now needs two players instead of four.
- The ways to play score books now include a **Split** card. It appears for scores with notes on 5 or 6 tracks.
- The track list and the staff show **1st player** and **2nd player** tags. Music box and gramophone scores with 4 or more tracks show **Music box 1**, **Music box 2** and so on.

## 1.1.5-beta.2 (2026-12-25)

The second 1.1.5 beta. It is available only on the beta page (beta.binote.pages.dev). It also includes the English, Japanese and Chinese text corrections from 1.1.3.

### Changes and improvements

- **Where tempo goes** — In the code for the mobile game, tempo now goes on track 4 and later of a score first. When you play alone on a 3-chord instrument, you can't hear the notes on those tracks, but the tempo written there still applies to the whole score. Tracks 1 to 3 get shorter, so songs with many tempo changes need fewer notes moved. Tempo also goes on tracks 1 to 3 when there is no track 4 or later, when those tracks can't hold it at the exact spot, or when they would go over the character limit. Tempo still changes at the same moments.
- **Tempo track** — When a score with up to 3 tracks goes over the character limit, a track with only rests and tempo is added at the end of the code for the game. This takes the tempo out of tracks 1 to 3, so more songs fit the limit without moving notes or splitting into score books. No track is added to your song, and **Export MML** and **Split into score books** show when one is added to the code. Music box and gramophone scores don't get one.

## 1.1.5-beta.1 (2026-12-25)

The first 1.1.5 beta. It is available only on the beta page (beta.binote.pages.dev). It also includes every fix from 1.1.1 and 1.1.2.

You can choose the instrument and sound pack in one window, transcribe only the loop range of the original, and record several takes with a MIDI keyboard and choose the one you like. You can also check the players and instruments a song needs, and share a short song as a single link. You can also compare how many players and books to use for a song over the character limit, and set how many tracks to keep in Merge chords.

### Changes and improvements

#### Screen and controls

- **New confirmation windows** — Questions now appear in BiNote's own window instead of the browser's. Buttons say what they do, such as "Create" or "Delete", instead of "OK". For actions that can't be undone, **Cancel** is selected first.
- **No question for actions you can undo** — Deleting a track, restoring a version, changing a note's length and similar actions now run right away. Press **Undo** in the notice that follows to go back. BiNote still asks before it changes a locked track.
- **Screen spacing** — Choose the height of buttons and lists, and the text size, in **Settings → Display**. Try it if you use a mouse with your tablet or want larger buttons on a PC.
- **Input borders** — If the borders of input boxes and checkboxes are hard to see, make them stronger in **Settings → Display**.
- Text and selections in the accent color are easier to see in both light and dark screens. Small help text is slightly larger.
- Pressing **Enter** or **Esc** while an input method is composing text (Korean, Japanese or Chinese) no longer closes the window or applies the value.
- In a short window (small laptops, phones held sideways), the MML pane at the bottom starts folded. Once you unfold it yourself, BiNote remembers that, separately from taller windows.
- The header of the bottom pane is now one row. On an iPad held upright, three rows became two. The track name, note count and character count appear only once.
- When the toolbar gets narrow, names move inside the values, like "Grid 1/16", "New: Grid" and "v inherit".
- The staff width buttons moved to the bottom right, the same place as in the piano roll and tab.
- In the **List** tab of the bottom pane, the close button is gone and the two vertical scroll bars are now one.
- On narrow screens such as phones, a status bar notice that would be cut off now appears on its own line above the status bar.

#### Instruments and editing

- Pressing an instrument button opens the **Instrument and sound** window, where you choose the game instrument, the sound pack and Listen with another sound in one place. The piano roll, tab and staff views share the same window, and you can now choose a sound pack for each track on phones too.
- **Listening sound** is now called **Listen with another sound**. You can search by sound name or number. Sounds you chose before are kept.
- To choose instruments from a list as before, set **Settings → Display → Instrument picker** to **List**.
- You can now raise or lower the volume (v) of each track directly. Right-click or long-press a track, and use the −/+ buttons next to **Track volume v** at the top of the menu. The menu stays open while you press them. On a score row, they change every track in the score. The **Mixer** tab, the **Playback volume** panel and the inspector have the same buttons, and the shortcut is Ctrl+Shift+↑/↓. Differences between notes and silent notes (v0) are kept.
- **Extend to next note** lets you choose which gaps to fill. The default is **Up to a 16th note**, and longer gaps stay as rests. Choose **All** to fill every rest as before.
- With notes picked in several tracks, **Extend to next note** only extends each one to the next picked note that starts. The **All tracks** scope still works out each track on its own.
- The **Extend to next note** window shows how many notes are joined and how many rests are left, and lets you compare the original and joined sound before applying. Afterwards, **Edit again** lets you change the gap setting.
- The shortcut for **Extend to next note** uses the gap setting you last chose in the window. The status bar shows how many rests are left.
- The song length in the inspector is now the length played in the game. The rest at the very end is left out.

#### Versions and command search

- Before a tool changes much of the song, the current song is now kept in **Versions** automatically. This covers merging and distributing chords, Change all tempos, pasting, joining all tracks, whole-song pedal, Song fix-up and more, and the name shows which tool came next. Nothing is kept if the song does not change.
- Up to 10 automatic versions are kept, up from 5. **Delete all automatic versions** in the **Versions** window removes them at once, and **Settings → Saving → Keep a version before big changes** turns this off.
- If a song has only automatic versions, saving to 3MLE, MIDI and other formats no longer shows the versions notice.
- **Command search** now also finds these tools by legato, staccato, choppy and join notes.

#### Import and export

- **Slurs** in **Import MusicXML** lets you choose **As written** (default), **Join without gaps** or **Join with &**. **Join without gaps** only fills the gaps and still strikes each note. **Join with &** applies only to instruments whose sound does not fade.
- Turn on **Add grace notes** in **Import MusicXML** to put the grace notes in the score in as short notes before the main note. It is off by default.
- Turn on **Leave memos for marks not imported** in **Import MusicXML** to leave the names of trills, fermatas and similar marks as memos at their positions. It is off by default.
- **Export as MusicXML** now writes & between different pitches as a slur. Places made with the slide or bend window are still written as slide marks.
- **Import MIDI** now tells you when there are many gaps of a 16th note or shorter, and you can choose **Join them**. It is off by default, and longer rests stay.
- Opening a share link first shows the players, instruments, length and tempo, and lets you listen before opening the song. Your current song doesn't change until you press **Open**.
- In the app installed on Android, sharing such a link to BiNote from another app's **Share** menu opens the same screen.

#### Character limit and code for the game

- **Show score book cuts** now also works in the tab and staff views. Before, the cuts appeared only in the piano roll.
- **Where tempo goes** — In the code for the mobile game, tempo goes on tracks 1 to 3 of a score first. Track 4 and later get tempo only when none of the three can hold it at the exact spot, or when keeping it on those three would go over the character limit. Tempo still changes at the same moments.
- **Distribute chords** — Notes on tracks 1 to 3 move among tracks 1 to 3 first and go to track 4 or later only when there isn't enough room, because you can't hear track 4 and later when you play alone on a 3-chord instrument. If notes moved to track 4 or later, the results of Distribute chords and Split into score books show how many.
- **Split into score books** — If the lost sound differs by 0.05 seconds or less and the number of books is the same, the cut goes on a bar line. Markers and fixed cuts stay where they are.
- Rests and notes longer than two bars are written with shorter code. The sound is the same.
- Tracks with notes too low or too high for MML are now shortened too when sent to the game. Those notes are written at an octave that sounds the same in game, and the notes you are editing don't change.

### Fixes

- Fixed a field looking broken when the ⋯ button half covered it in the phone toolbar, and text being cut off in the status bar.
- Fixed the last edits sometimes not being kept when you closed the tab on a song with many versions.
- Fixed **Edit again** not applying when you made notes lengthened by **Add pedal** and similar tools shorter.
- Corrected the help in **Change all tempos** and **Export as MML**, which said comments are lost. Comments and line breaks are kept.

### Labs features

#### Transcription

- **Transcribe loop range only** (Labs) transcribes just the loop range of the loaded original and puts the notes at the same place in this song. Use it to redo a hard solo or replace a few awkward bars. Open it from **Labs → Import & export → Transcribe loop range only**.
- In the **Transcribe from audio** window, **Range to transcribe** offers the whole song, the selected bars, the loop range, or bars you type. In the staff view, type the bar numbers.
- For each track, choose whether the notes go into a new track or replace the notes of an existing one. The tempo, bar lines and notes outside the range do not change, and one undo takes it all back.
- If the range has many short gaps, BiNote shows how many and lets you choose **Join them**.
- It also works with the in-browser transcription, so you can transcribe a few bars of the original on an iPad or phone.
- **Transcribe from audio** has more settings when you send audio straight to Basic Scriptor. They appear only when you open the beta page on a PC.
- **Choose instruments** — If you know which instruments play, choose them from a list. Auto, Solo piano and Solo guitar are still there.
- **Advanced settings** — Set **Separate instruments** and **Piano engine**. If you change nothing, transcription works as before. When Basic Scriptor adds a new setting, it appears here without a BiNote update.
- **Separation notice** — The notice and agreement needed the first time you separate instruments now appear in the transcription window. Before, on a PC without that agreement, an ensemble was transcribed without separation and nothing told you so.
- **Notes from Basic Scriptor** — When transcription finishes, points to check in the result appear at the top of the Import MIDI window.
- If Basic Scriptor stops responding for a moment during transcription, BiNote reconnects instead of cancelling the job right away.
- If a job fails because there isn't enough graphics memory, a button to turn instrument separation off appears.

#### MIDI keyboard recording

- **Record several takes and choose** (Labs): after recording with **Tools → MIDI keyboard recording**, the row below the bar shows **Original** and numbers. Add takes with **Record again** (Shift+R) and switch between them with the numbers or the [ and ] keys. However often you switch, one undo goes back to before the recording.
- **Record only the wrong bars again** (Labs): set a loop and only those bars are recorded, starting one bar early and stopping at the end. **Labs → Recorded takes → Loop these bars** loops the bars that hold the selected notes.
- **Loop recording** (Labs): repeats the range until you stop and keeps one take per pass.
- **Choose by bar** (Labs): use a different take for each bar.
- With Labs on, MIDI keyboard recording also works in the staff. Notes appear when you stop recording.
- Takes are saved in the project (.mme) file, so you can go on choosing after reopening it.

#### Ensemble guide and sharing

- **Ensemble guide** (Labs): shows the players, instruments, length, tempo and character counts in one place. Open it from **Labs → Ensemble guide**, the inspector or Command search. It is also at the top of the **Export MML** window, and works the same in the piano roll, tab and staff.
- The **Ensemble guide** (Labs) counts one more player for each track from track 4 on. When one person plays alone on an instrument that plays three notes at once, tracks from track 4 on make no sound.
- In the **Ensemble guide** (Labs), write who plays each part and press **Copy role list** to paste it into a chat. Names are saved only in the project file (.mme).
- The **Ensemble guide** (Labs) can play only one player's tracks. Mute and solo stay as they are.
- The **Ensemble guide** (Labs) points out parts the game can't play, such as a first player with 4 or more tracks when other players join (4+1+1).
- **Share** (Labs): turns a short song into a single link. The song stays inside the link and is never uploaded. Open it from **Labs → Import & export → Share**, Command search, or the Ensemble guide in the **Export MML** window. It works the same in the piano roll, tab and staff.
- A link can be up to 2,000 characters, which usually fits a song of about a minute. Send longer songs as a project file (.mme) from the same window.
- Links leave out work notes, song versions and player names.
- After opening or adding a song with **Paste MML@**, a one-line notice shows the players, length, tempo and any tracks over the character limit (Labs). Press **Ensemble guide** for details.

#### Score books and merging chords

- **Choose how to play score books** (Labs): when a song splits into two or more books, compare the number of players and books, such as 1 player with 2 books and 2 players with 1 book. The cards appear at the top of **Fit the character limit → Split into score books**. You can listen to each player's tracks, and the song doesn't change until you apply a way. It appears only with the mobile rules.
- **Target number of tracks in Merge chords** (Labs): choose how many tracks to keep, and BiNote finds which tracks to empty and lists the combinations that drop the fewest notes first. Melody tracks and tracks you protect are never emptied. Progress is shown while it searches, and you can listen to the result before applying it.
- **Adjust to the limit** (Labs): for songs that still exceed the character limit after distributing chords, it evens out volumes and lengths and, if needed, drops the chord notes you would miss least so the song fits one score book. Open it from **Labs → Adjust to the limit** or the **Fit the character limit** window. It works the same in the piano roll, tab and staff, and appears only with the mobile rules.
- **Adjust to the limit** (Labs) lets you choose how far to go: **Adjust only**, **Doubled notes too** or **Inner notes too**. It never drops the melody track, the highest and lowest notes, or notes that sound alone. You can listen to the dropped notes bar by bar and press **Keep** to save one. The song does not change until you apply.
- Some songs do not fit one book while keeping those notes. In that case you can't apply, and the window points you to splitting into books.

#### Chords, pedal and beat

- **Chord name row** (Labs): shows the names of the chords sounding at each point (C, Am, G7) in one row in the piano roll, tab and staff. Hover over or long-press a name to see the notes in the chord. Uncertain chords are shown in faint text with ?. The song is not changed, and you can turn the row off in **Labs → Chord name row**.
- **Add pedal** (Labs) has a **Longest** setting for lengthened notes: **One beat** (default), **Half a bar** or **No limit**. It isn't used when only the lowest note is lengthened.
- **Add pedal** (Labs) no longer lengthens fast notes that follow each other within a 16th, and shows how many were left out. Turn this off in the window to let 16th-note arpeggio accompaniments ring.
- The **Add pedal** (Labs) window lets you compare the original and lengthened sound before applying, and go straight to **Extend to next note**.
- Pedal results you already made and your saved choices don't change. If you have saved choices, the window starts with **No limit** and fast notes included. **Let ring** in the tab view also starts this way.
- **Add pedal** (Labs) has a new **Lift** choice, **At every chord change**. It reads the chords with the same method as the chord name row, and lifts every half bar where the chord is not certain. It also works in **Let ring** in the tab view. The default has not changed.
- **Add chord accompaniment** (Labs) now starts with the chords found in the song. Cells where the chord is not certain are still suggested from the melody and shown dimmed. To use only the melody as before, choose **Suggest from the melody** under **Starting chords**.
- Opening an accompaniment made earlier with **Edit chord accompaniment again** still shows the chords suggested from the melody, as when you made it.
- **Double or halve the notation** (Labs): doubles or halves note lengths together with the tempo. The time signature stays and the number of bars changes. Use it when a transcribed song came in with the beat twice as fast or slow. Open it from **Labs → Tempo → Double or halve the notation**.
- Before you apply it, the window shows the new tempo, bar count and character count, and how many notes become too short. You can select notes shorter than the game's shortest length right from the window, or keep them as lengths outside the game.
- When you change only some bars, it shows how many bars later notes move. The song before the change is kept in **Versions** automatically.

#### Minimap and symbols

- **Song minimap** (Labs): a strip above the piano roll, tab and staff shows the whole song in miniature. Click the strip or drag its frame to move the view there. It appears when Labs is on in **Settings → Labs**, and you can turn it off in **Labs → Song minimap**.
- **Show as Symbols** (Labs): notes made with Cut short, grace notes, trill, tremolo and arpeggio (roll) are shown in the staff and tab as symbols such as staccato dots, small notes and tr. It is on from the start when Labs is on. Turn it off with the **Symbols** button above the staff or in **Labs → Show as Symbols**. The song does not change, and the piano roll always shows the real notes.
- **Export as MusicXML with symbols** (Labs): saves a score file with the same symbols. It is for reading in other score apps, so the notes can differ when you open it in BiNote again. It is in **Labs → Import & export**.

#### Saving and backup

- **Save tracks as WAV** (Labs): makes one WAV file per track or per score. All files start together and have the same length, so lining them up in a video editor or DAW gives you the whole song. Open it from **Labs → Import & export → Save tracks as WAV** or the Mixer tab. To save a single track, use **Save only this track as WAV** in the track menu.
- Chrome and Edge on a PC save the files into a new folder inside the folder you choose. Other browsers, iPads and phones save one .zip file.
- If any file was too loud and got clipped, its name is shown. Press **Lower all files together and save again** to save again while keeping the loudness balance between the files.
- **Full backup** (Labs): saves the songs kept in this browser as one .zip file, with one project (.mme) file per song, versions included. Open it from **Settings → Saving** or under the recent work list.
- **Open song from backup** (Labs): opens the songs in a backup file one at a time. Work already on this device is not overwritten. You can also drop the backup file on the window.
- **Settings export and import** (Labs): save your display, input, shortcut, template and other settings to one file, then choose which groups to import on another device or browser. It also works between the beta page and the stable page. Songs and sound packs are not included. Find it in **Settings → Saving → Settings file** when Labs is on in **Settings → Labs**.
- In the same place you can **Reset all settings to defaults**. Your language, your own keymaps, templates, sound packs and songs stay. After an import or a reset, you can go back once to the settings you had before.

### Before you update

- If you open and save a project in an earlier version, the takes you did not choose are removed. The notes in the song stay the same.
- Share links open in 1.1.5 and later. Earlier versions don't show the song.
- If you open a project with player names in an earlier version, the names stay in the file but are not shown there.
- If a project with more than 5 automatic versions is opened in 1.1.0, 1.1.1 or 1.1.2 and you restore a version there, only the latest 5 automatic versions remain.

## 1.1.4 (2026-12-30)

Fixes notes in the next bar being deleted in songs where the meter changes in the middle of a bar.

- Fixed **Delete bar** also deleting notes from the next bar when a mid-bar meter change had made the bar short. **Replace** recording no longer clears notes in the next bar either.
- Fixed **Tap tempo**, bar line dragging (**Both sides only**) and **Every bar** pedal release miscounting bar lines in songs with such short bars.

## 1.1.3 (2026-12-25)

Fixes tracks shifting out of place in the code you paste into the game, and corrects the app text and guidebooks in English, Japanese and Chinese (Traditional and Simplified).

- **Empty tracks in game code** — the game skips an empty track in the middle of the code and pulls the later tracks forward. This could make the wrong track sound in the second paste of a music box or gramophone score with 4 or 5 tracks, in a book of a split song where a track has already ended, and in a score with an empty track in the middle. Empty tracks are now filled with rests so every track keeps its place. If this applies to your song, update and paste it into the game again. Saved song files don't need to change.
- **Translation fixes** — the app text and guidebooks in these four languages now use one term for each thing, and awkward wording has been smoothed out. Some button and menu names may look slightly different. In English, for example, "picked" is now "selected".
- **Guidebook** — added explanations that were only in the Korean guidebook, and corrected ones that no longer matched the app. The missing Chords entry is now in the settings table in all five languages.
- **Quick links by task** — in the guidebook, **Find by what you want to do** is now **Quick links by task**, and table headings are clearer. Click a chapter number in that table to go to the chapter.
- Fixed places in the guidebooks where `**` marks showed instead of bold text.

## 1.1.2 (2026-12-25)

Adds two darker backgrounds and fixes tempo that could go missing from the code for the game.

- Fixed some tempo changes going missing from the code copied from **Export MML** when a track has notes too low or too high for MML, or overlapping notes. From that point on, the score played at a different speed from the other scores. If this affects your song, update and send it to the game again. Your saved song files don't need any changes.
- **Light background** — added **Gray** and **Dark gray**, both darker than Light gray. If Light gray is still too bright, choose one in **Settings → Display → Light background**. It applies to the piano roll, tab, staff and dialogs together, and text, track colors and grid lines get darker to match. The default is still **White**.

## 1.1.1 (2026-12-24)

This version polishes the new layout and fixes the example songs.

- Fixed the MML box being empty when you open any of the three example songs (Ode to Joy, Turkish March, Danny Boy), and notes going missing when you save them as `.mmi` or `.mml`.
- Songs you started from an example in 1.1.0 and saved as `.mme` are also fixed when you open them again. The notes do not change.
- Switching between the piano roll, tab and staff keeps the bars you were looking at in view. **Go to bar** on the staff now also scrolls to that bar.
- You can press **Input pad** on the staff even while the Select tool is on. It switches to note entry and opens the pad right away.
- On phones, the **Export MML** button appears in the top bar when there is room. When there is not, it stays in the menu as before.
- Check dots in the track list and MML box now use the color of the most serious check. Each press of **Checks** in the MML box goes to the next spot and shows the reason in one line.
- On the start screen, the **Recent work** list appears right below the buttons.
- The tools in all three views now have the same order and the same color.
- In tab view, pressing **Unplayable notes** in the status bar takes you to those notes.
- **Switch to previous layout** moved to the bottom of the toolbar ⋯ menu, and the **Volume** label no longer overlaps the blue line in the piano roll.
- Fixed **Keep real time** being refused, with a message that a tempo could not be written in place, when a track's MML code has notes outside the octave range (o0 to o9).
- Fixed MML comments and line breaks that could move to a different bar when you inserted or deleted bars near the start of a song with reference audio or a background video loaded. Notes and sound were not affected.

## 1.1.0 (2026-12-23)

This is the BiNote 1.1.0 release. The songs you were working on in 1.0, your soundpacks and the shortcuts you changed all stay as they are.

### Highlights

- **New layout and start screen** — On PCs and tablets in landscape, the track list is on the left, and opening the **Inspector** panel on the right shows details of the selected track and notes. To use the 1.0 layout, choose **View → Layout → Previous layout**.
- **Staff view** — Besides the piano roll and tab, you can now enter and edit notes directly on the staff.
- **MIDI keyboard recording** — Connect a MIDI keyboard and what you play is written into the score. The sustain pedal is supported too.
- **Built-in basic sound** — Download the free basic sound **BINOTE BASIC** once and you can play songs without a separate soundpack. It does not sound the same as the game, and any soundpack you add always comes first.
- **Tutorials and example songs** — Follow the tutorials and example songs to learn everything from entering notes to putting a score into the game. They work on both PCs and mobile devices.

If you cannot find a feature in the menus, press **Ctrl+K** and search for its name in **Command search**. Other common names, such as “change key” or “quantize”, also work.

### Changes and improvements

#### Screen and menus

- The menus are regrouped by function, and there is a new **Tools** menu.
- The top toolbar always shows an **Export MML** button. On narrow phone screens, you can find it in the menu.
- On phones, **Master volume**, **Undo** and **Redo** are now available directly in the top bar. Tap the volume icon to show the slider.
- The default color theme is now **Modern minimal**. The 1.0 colors are available under **Settings → Display → Color set → BiNote default**.
- If the white background of the light theme is too bright, you can change it to **Light gray** in Settings.
- The selected track is easier to see. You can also adjust how strongly the other tracks are shown.
- Fixed the top toolbar appearing blurred on recent versions of iPadOS when the app is opened from the Home Screen.

#### Editing and saving

- Your edit position stays the same when you switch between the piano roll, tab and staff. Click the bar-number row to set a position, then enter or paste notes there.
- Press **Ctrl+A** repeatedly to widen the selection from **current track → current score → all visible tracks**. You can also select several tracks and apply an editing tool to all of them at once.
- You can raise or lower the volume of the selected notes together while keeping the volume (v) differences between them. Picking a number instead gives every selected note the same volume.
- Merge chords, Distribute chords and Split into score books under **Fit the character limit** now count characters in the same way. We also fixed the whole operation stopping because of a track that was not part of it.
- Editing and playing large songs is faster.
- When you save as `.mml` or `.mmi`, the saved file is read back and checked automatically against the song you are working on.
- Automatically kept work is no longer deleted after 30 days. The 10 most recent songs are now kept regardless of age. In Safari and in browsers on iPad and iPhone, where the browser may clear stored data, a notice appears in the **Recent work** list.

### Other additions

#### Instruments and file formats

- **Daegeum and Geomungo** — Two instruments that are expected to be added to the game are already in the instrument list. Details such as their ranges will be measured and filled in after they are added to the game.
- **MusicXML** — Import and export are supported.
- **MIDI** — Importing a file now also reads channel volume and key signatures. You can also choose how to handle notes lengthened by the pedal.
- **BINOTE BASIC** — A separate DLS file is also available. It works only in BiNote; other programs are not supported. It is licensed under CC BY 4.0, and the daegeum and geomungo sounds use the National Gugak Center (국립국악원) "Korean traditional instrument digital sound source" (KOGL Type 1). See the [license file](https://binote.pages.dev/sounds/LICENSE.txt) for all sound sources.

#### Playing techniques and score editing

- **Techniques and ornaments** — Bends, ghost notes and harmonics are supported. You can cut notes short or extend them to the next note.
- **Selecting and editing notes** — You can select notes that match conditions, or drag the ends of several notes together to change their length. Setting notes to one length (`Ctrl+\`), turning triplets on and off (`/`) and snapping to the grid are also new.
- **Song structure and marks** — Section duplication, major/minor change, pickup bars, fermatas and breath marks are supported.
- **Work notes and checks** — There is a tempo list, a marker list and work notes. You can check for notes that would drop out during playing and fix them.

#### Versions and personal settings

- **Versions and templates** — You can name the song you are working on and save it as a version. You can compare the current version with an earlier one, or bring over only the tracks you need.
- **Mixer and playback volume** — You can adjust each track's volume for playback in BiNote only. If you like the result, you can apply it to the volume (v) values in the MML.
- **Roll recording** — You can record the piano roll as it plays and save it as a video. The background and visualizer effects can be set too.
- **My keymaps** — The shortcuts you changed are kept even when you switch keymaps, and you can export them to a file or import them. Devices using BiNote for the first time start with **BiNote shortcuts v2**, which uses the same shortcuts in the piano roll, tab and staff.

### Labs features

You can turn on the following features under **Settings → Labs**. Some of them still need improvement or checking in the game.

- **Chords and accompaniment** — keeping important notes in Merge chords, a new way to split the chords of a whole MIDI song, adding chord accompaniment
- **Tempo and grid** — importing per-bar tempos, choosing the grid for each beat, allowing lengths outside the game's limits
- **Editing and effects** — adding pedal, adding reverb, song fix-up, joining another song
- **Working with the original audio** — trimming the original, transcribing audio in the browser, a guide line that shows the original's loudness
- **Video and input** — setting the tempo from bar changes in a score video, tap to sync, pen input

All fixes from 1.0.1 to 1.0.6 are included as well. For changes in each version, see the **1.0.1** to **1.0.6**, **1.1.0-beta.1** to **1.1.0-beta.13**, **1.1.0-rc.1** and **1.1.0-rc.2** entries in the [full changelog](https://github.com/EarlGreyPie/BiNote/blob/main/docs/changelog/en.md).

This is an unofficial, user-made tool and is not affiliated with Nexon or devCAT.

## 1.1.0-rc.2 (2026-12-23)

The second release candidate (rc) of 1.1. It is released only on the beta page (beta.binote.pages.dev).

### Light background: White / Light gray
- Settings → Display now has **Light background**. **Light gray** turns the menus and side panels light gray and the note area a slightly brighter gray, which cuts the glare of the light screen. The default is still **White**, so nothing changes unless you pick it.
- It applies to the piano roll, tab, staff, dialogs and the phone layout together. You can also switch it from Find command (Ctrl+K) under "Light background".
- On light gray, the paler track colors are a little darker, and in the piano roll the fill and edges of notes on unselected tracks are drawn more clearly. The same goes for Calm view.
- It applies only with the Modern minimal color set while the screen is light. The dark screen, the BiNote default colors, your song and its MML are not changed.

## 1.1.0-rc.1 (2026-12-22)

The first release candidate (rc) of 1.1. It is released only on the beta page (beta.binote.pages.dev). There are no new features; if a few days of use turn up no major problems, this becomes the 1.1.0 release.

### Changes
- Updated the guidebook's **Daegeum and Geomungo** entry to match the app: pick them directly in the track instrument list, not as a listening sound.
- The guidebook's "1.1.0-beta.N" marks now all read 1.1.0, and its list of features still in Labs now includes per-bar tempo import and per-beat grid, keeping important notes in Merge chords, and lengths outside the game.
- The help texts for how strongly other tracks are shown and for the split method in MIDI import no longer compare by beta number. They work as before.
- This changelog now also carries the 1.0.1 to 1.0.6 releases. All of their fixes are in 1.1 as well.

## 1.1.0-beta.13 (2026-12-22)

The thirteenth beta of 1.1. It is released only on the beta page (beta.binote.pages.dev).

### Per-bar tempo import · per-beat grid (Labs)
- The MIDI import dialog has a new **Tempo import** choice (shown only when the file has decimal tempos). **Fit within tolerance** does not round every tempo on its own: it picks whole-number tempos while watching the accumulated error, so bar lines stay within the **tolerance** (20, 30 or 50 ms, 30 ms at first), and keeps one tempo for as long as it fits. There are fewer tempos and bar lines do not drift toward the end of the song. **Round each** is the import so far. A result line shows, for example, "249 tempos → 64, largest bar line drift 28 ms", and places over the tolerance can be reached from a list after importing.
- The grid has a new **Per beat** choice. It cuts the music into beats from each bar line and snaps each beat to whichever fits best: eighths, triplets, sixteenths, sextuplets or 32nds. Performances that mix swung and straight beats are snapped beat by beat. The result line shows beats per grid, the median distance notes moved and how many bars change time signature; those bars can also be reached from the list after importing.
- Basic Scriptor per-bar tempo MIDI (status text kind=variable, bars=beats) opens with fit within 30 ms and per beat from the start. Other MIDI keeps the current defaults. The pedal follows the import dialog's pedal setting as before (Keep full length at first).
- **Played timing**: with Labs on, importing MIDI onto a grid keeps each note's received start and end before snapping as **played timing** (saved in .mme only; MML and other output and playback stay the same. Basic Scriptor files whose status text says grid=beat are already on the grid, so nothing is kept). It follows the notes through inserting and deleting bars, dragging, pasting, length ×2 and ½, and tempo conversion that keeps real time. The status bar shows "Played timing on N notes", and Labs → Select & fix → **Clear played timing** (picked notes / whole song) clears it. In the piano roll, **Show played timing** draws a tick at the played start of each note.
- The **Snap selected notes to grid** dialog gains **Per beat**, **Start and end separately**, a **Basis** (current place / played timing) and **Restore played timing**. After importing you can re-snap one passage to another grid, or undo the grid and listen to the performance as played (on 64th-note places the game can write, at most about 16 ms off at t120). Snapping keeps the played timing, so you can re-snap as often as you like. The dialog now also opens **in the staff view** (same menu and same picked notes as the piano roll and tab).
- The snap dialog gains **Straighten swing** (off at first). In beats snapped to triplet places whose notes sit only at the beat start and the 2/3 place, the 2/3 place moves to 1/2 to make straight eighths. Beats with a note at the 1/3 place stay as they are.
- Labs → Select & fix → **Fix bar lines** (also from the bar number strip menu in the piano roll): **Move bar line** (a beat or half a beat earlier or later; with "Even out at the end of the range" the bar lines after the last picked bar stay in place) and **Merge bars** (two by two, two 3/4 bars → 6/4). Only time signatures change, so notes, tempos and MML output stay the same; only bar lines and the staff's bar layout change. Use it where wobbly beat detection put a bar line half a beat off, or for a 6/4 song that came in as 3/4.
- It is one import dialog, so the song is the same whether you open it from the piano roll, tab or staff. With Labs off, importing is exactly as before.

### Changed: large songs are lighter to edit and play
- Editing a note in a song with many tracks and notes, especially one imported from MIDI, no longer stalls as long. BiNote stopped rewriting the MML of tracks you did not change. This applies to the piano roll, tab and staff alike.
- During playback, BiNote no longer recounts every note in the song each time it draws the screen, so playback looks smoother on slower devices such as phones.
- MML text, character counts and sound do not change.

### Changed: merging chords, distributing chords and splitting into books share one calculation
- **Unrelated tracks no longer block a merge.** If any track had a length the game can't read, merging or distributing between other tracks was refused too. Now only the tracks whose notes move are rewritten and checked. Other tracks keep the text you wrote wherever possible.
- **Splitting into books tries one more way to fit a song in one book.** If spreading chords evenly is not enough, BiNote also swaps whole bar ranges, like the automatic choice in the distribute window. Some songs that took two books now fit in one. Moves that would create a length the game can't read are skipped from the start.
- **Every character count is the count of the text that goes into the game.** The trill, grace note, reverb, slide, bend, gate, pedal, accompaniment and missing-note windows and the MIDI import preview used to leave out tempo text and count too low. When the written text is over the limit, the song check also tells you how long the exported text is.
- **The split window and the export window now agree.** Whether a split is needed is decided from the exported text, and tracks that can't be used as they are appear first at the top of the split window.
- The piano roll, tab and staff share these windows, so all three behave the same.

### New: keep important notes in Merge chords (Labs)
- When there is no room at level 2 or 3 of Fit the character limit → **Merge chords**, BiNote now **compares the notes on both sides and drops the less important one** instead of always dropping from the track being emptied. It looks at whether a note is the highest or lowest, whether the same note is doubled, its length, volume (v) and beat position, and whether the previous note of the same voice was already dropped. Long stretches of one voice disappearing are now much rarer.
- **Try shortening note ends before dropping** (on by default): if shortening the end of a held or incoming note lets a note start, nothing is dropped. A note is shortened only if at least half of it or a quarter note remains, and never where it would create a length the game can't read.
- The **Priority** column becomes an **Importance** setting for each track (Protect, High, Normal, Low). Several tracks can be protected. Tracks that often have the highest or lowest note are labelled "Looks like melody" or "Looks like bass"; the setting itself is not changed.
- The window counts how many dropped notes were the highest or lowest and how many pitch names disappear, and gives a reason on each row. Shortened notes are in a separate folding list, and "Dropped only" also plays the ends that are cut.
- With **Notes to drop → Previous method**, or with Labs off, results are the same as before. Level 1 is the same either way.
- While the merge tab is open, **notes to be dropped are now marked in the tab and staff too** (previously only in the piano roll): a red dashed box around the number in the tab, a red notehead in the staff. Notes to be shortened get a dashed outline on the part that is cut in the piano roll, and a red line on their right in the tab and staff. Dropped notes are marked even with Labs off.

### Changed: saved files are read back and checked
- When you save as .mml or .mmi, BiNote reads the result back and compares it with the song. If any note differs in pitch, length, volume or timing, it tells you how many and from which bar. Saving is never blocked. This works the same from the piano roll, tab and staff.

### New in Labs: allow lengths outside the game
The game does not take notes or rests shorter than a 64th (such as r128), so edits that created them used to be refused. With Labs on, they are now **accepted with a notice while editing** and **fixed when you export to the game**. The piano roll, tab and staff use the same names and behave the same.
- When an edit creates such a length, a notice above the status bar shows where, with **Fix…**. The edit itself goes in. **Stop telling me for this song** silences the notice until you open the song again.
- The grid gains **1/96 and 1/128**, and new notes gain **l128** (listed under "outside the game").
- The **Snap selected notes to grid** and set note length windows also offer 1/96, 1/128 and l128, and they no longer refuse lengths outside the game; they only tell you.
- Notes and gaps with such lengths get hatching and a small triangle. Hover over or tap the triangle for the reason and Fix…. The status bar shows an **Outside the game N** button, and character counts carry a mark when they may change after fixing.

### The lengths window and exporting
This part works with Labs off too.
- When Export as MML or splitting into score books is blocked by such lengths, press **Fix and export…**. After you fix them in the **Lengths outside the game** window, the copy or split you were doing continues. With Labs on, it also opens from Lab → Select & fix ▸ Lengths outside the game.
- Where only a note end needs fitting, **Fit all ends** fixes everything at once and every note still starts when it did. Where a note start has to move, choose the next note, the previous note or an even spread, and listen before and after. Notes are never removed or merged, and one undo brings everything back.
- Saving as 3MLE (.mml) or MabiIcco (.mmi) opens the same window first. Files can also be saved with **Save as written**. MIDI, MusicXML, WAV and project (.mme) saving is unchanged.
- **Song fix-up** in Labs gains "Lengths outside the game: fit ends only" (off by default).

### Changed: one rule for which notes a tool changes
The Techniques & ornaments windows (slide, grace notes, trill, cut short, bend, ghost notes, harmonics, arpeggio) and the length tools now work on the same notes with the same result in every view. Before, the rule differed by tool and view, so with several tracks selected only one track changed or the window did not open.
- With notes on **several tracks** selected, each track is handled on its own (one undo step). Only the arpeggio stays within one score, because it collects its chord from one score.
- **With nothing selected, the notes at the cursor** are used: in the piano roll and staff the current track's notes starting there, in the tab the note on the cursor string (or the chord there if that string has none). They are selected first so you can see what will change. In the tab, slide, bend, cut short, ghost notes and harmonics used to take the whole chord; now they take only the note on the cursor string when there is one. Select the chord first to use the whole chord.
- A new **Applies to** line at the top of the window shows how many notes on how many tracks, and how many notes on hidden tracks were left out.

### New: techniques and length tools in the staff
- In the staff you can now use all Techniques & ornaments windows, Restore original and Edit again, Set picked note length, triplets, Extend to next note, Snap to grid and Reverb at cursor just like in the piano roll. Recording is the only thing the staff does not do.
- **Pressing Ctrl+A again** in the staff widens from the current track to this score and then to all tracks drawn in the staff. **Select all in this score** and **Select all shown tracks** under Edit → Select ▸ work too.

### Changed: same-pitch pieces joined with & count as one note
- The Techniques & ornaments windows treat same-pitch pieces joined with &, such as `c2&c2`, exactly like one long note (`c1`). Before, pieces were skipped or counted separately, so songs that sound the same gave different results. Picking any one piece changes the whole joined note.
- Restore original brings the joined pieces back as they were. Selecting, moving and deleting still work piece by piece, and notes of different pitch joined with & (slides) are still separate notes.

### Fixed
- Notes entered with a MIDI keyboard and notes imported from a MIDI file could get a v that differed by 1 at a few velocities (12, 21, 38, 55). Both now use the v closest in loudness.
- On phones, the right side of the shortcuts window was cut off, hiding the keys and the add buttons.
- In the MML box, numbers that become a game length once joined with their neighbours, such as c64&c128 or r64r128, now show a note that they are joined and exported as a game length, instead of a warning.

## 1.1.0-beta.12 (2026-12-22)

The twelfth beta of 1.1. It is released only on the beta page (beta.binote.pages.dev). Most features that were being tried in Labs are now regular features, and the new layout and Modern minimal colors are the defaults.

### Changed: the new layout is the default
- The Labs **new layout** (track list on the left, inspector on the right, number panel in the top bar, editor under the roll) is now a regular feature and the **default**. It works without Labs, and 1.1.0 opens in it too. Piano roll, tab and staff all use the same layout. Phones keep the current phone screen in both layouts.
- The 1.0 layout (track strip and panel beside or below the roll) stays as the **previous layout**. Switch with **View → Layout ▸ → Previous layout** or, in the new layout, toolbar ⋯ → **Switch to previous layout**; from the previous layout, go back with the **New layout** segment of the layout switch or View → Layout ▸ → New layout (the old way into the new layout, reversed).
- The pane toggles (track list Alt+[, inspector Alt+], fold bottom pane Alt+\) moved from Labs → Layout ▸ to **View → Layout ▸**. The Labs → Layout ▸ group is gone.
- The layout choice still stays on this device. From this version only a layout you picked yourself is remembered, so everyone opens in the new layout once on the first start of this version (pick the previous layout again to keep using it).

### Changed: the selected track and notes stand out more
- **The selected track stands out more.** In the piano roll, selected-track notes are fully filled and their edge is now **their own track color mixed away from the background** instead of black (in the dark theme the selected notes used to look darker and smaller). In tab, the selected track's number cells are tinted more strongly with bold numbers, and other tracks' cells more lightly. In staff, other tracks' notes (heads, stems, flags, beams, ties) and name labels are drawn faded toward the background, with or without track colors.
- Settings → Display has a new **Other tracks** setting: **Strong** (the look up to 1.1.0-beta.11) / **Normal** / **Outline**, chosen separately for piano roll, tab and staff, with an **All** row that sets the three at once. Defaults are Outline for the piano roll and Normal for tab and staff. Each view's ⋯ menu → **Other tracks** changes the current view's value, and it is in the command finder too.

### Changed: raise and lower note volume (v) together
- The −/+ of **Selected v** in the toolbar now move **each note by 1, keeping the differences**. Select v7, v8, v9 and press + twice to get v9, v10, v11 (before, mixed values were flattened to one). Picking a v from the list still sets all of them to it. One rule: **−/+ and Alt+↑/↓ shift, picking a number (list, slider, Alt+digit) sets one value**.
- The Selected v box now also shows in the **tab and staff (while editing)** toolbars, not only the piano roll. The inspector velocity slider in the new layout gets the same −/+ buttons and works in all three views.
- Mixed values now show as a range like **v7-v9** instead of "Mixed" (toolbar, inspector, note info).
- Alt+↑/↓, Alt+wheel (piano roll) and −/+ use the same calculation as "Shift up/down" in Adjust volume: notes tied with & change together from the first note, a selection across tracks undoes in one step, and a short notice tells how many notes stopped at v0 or v15. Locked tracks are not changed and you are told.
- **"Adjust volume…" in the track right-click (long press on touch) menu.** From a track row it opens for that track, from a score row for that score, in "Shift up/down" mode. The new-layout track list and the classic track strip share this menu. Opening Song → Change all at once ▸ with mixed selected values also starts in "Shift up/down".

### Line up Basic Scriptor range transcriptions with the original
- Importing a MIDI file that Basic Scriptor transcribed from only one range of the original (a `BS:clip` marker) sets the **original offset** to the range start (transcribed from 83.25 s → +83250ms). The import dialog shows which original and which seconds. If an original with that name is open it is set at once; otherwise the value is kept in the song and used when you load an original with that name. If you load it under another name, pick it with "Use +83250ms" on the original bar. The marker no longer lands in the song markers (structure list) as plain text. A marker with wrong text is dropped and the MIDI opens as usual. There is one offset per song, so it is the same in piano roll, tab and staff.

### Changed: select boxes and checkboxes follow the shared UI spec
- Drop-down boxes (in the toolbar, Settings and elsewhere) now show a down chevron on the right, the same in every theme instead of each browser's own arrow (common UI standard v2, addendum 7).
- In the Labs **Song fix-up** window, items are now turned on with checkboxes instead of switches, because they are only used when you press Apply. Places that take effect at once, like Settings, keep their switches.
- In the Modern Minimal palette, the dimmed area behind dialogs and the text on delete-confirm buttons now use the standard values. BiNote colors are unchanged.
- The Shortcuts window and the guidebook shortcut table now note that F1 (guidebook) works only in the installed app window (in a browser tab, use the ? menu or Ctrl+K). Ctrl+, (Settings) also works in a tab.

### New in Labs: new chord split for MIDI import
The MIDI and MusicXML import window has a **Split method** next to **Chords for the song**. Far fewer notes are lost even when you go down to around 12 chords. With Labs on the new method is the default, and the previous method gives exactly the same notes as before. The window and the result are the same from the piano roll, tab and staff views.
- The **New** method keeps newly struck notes first where it overflows. Before, a note that was still ringing pushed new notes out, which left gaps in the melody of transcribed MIDI. It also makes one player of the parts that go to the same instrument, and gives each chord slot to the player where it saves the most notes. A large part can get more than 6 chords and become two players of the same instrument.
- When even the newly struck notes don't all fit, the **top and bottom notes** at that spot are kept first (from 2 chords up), so the melody and bass break up less.
- **Drop order** has a new choice, **Doubled note names first** (New method only). It drops octave doublings first, so more of each chord's makeup survives, but thick octave sounds get thinner. The default is still Middle first.
- **Keep one of the same note across parts**: in files transcribed from one sound into several parts, doubled notes are reduced to one. On from the start for files made by Basic Scriptor, off for other MIDI.
- The number and share of **lost notes** is shown per player and for the whole song.
- If there is an instrument **worth leaving out**, its name and the number of notes saved are shown. Every instrument is kept by default; it is only left out when you press [Leave out] or turn on **May be left out**.

### Moved from Labs to regular features
These now work without turning Labs on. Their menu items moved from the Labs menu to the menu of their kind; shortcuts and windows are the same. Tools that change the song still change it only when you use them.
- **Edit → Techniques & ornaments ▸**: Ghost notes, Harmonics, Cut short, Extend to next note, Bend. Tied trill shapes and arpeggio track folding are inside their own windows.
- **Edit → Select ▸ and Edit notes ▸**: Select notes by condition, Snap selected notes to grid, Play picked notes only / Set picked note length (Ctrl+\), Triplet on/off (`/`). Dragging the end of one picked note moves the ends of all picked notes.
- **Song menu**: Major/minor change (Change all at once ▸), Duplicate section, Go to bar and Add note (Bars & time signature ▸), Fermata and breath mark, Match note starts to the reference and Tidy tempos (Tempo ▸), Color by score (Tracks & scores ▸), Missing-note check and fix (Checks ▸). Start with a pickup bar is in the time signature window, and Volume scatter is in the bulk volume window.
- **View menu**: the **Staff** tab and Staff view, Note row and Model score band (Show ▸), Tempo list, Marker list, Work notes and Listening volume (Panels ▸), Mixer tab (Layout ▸). The view buttons on the toolbar are always Piano roll, Tab and Staff.
- **File menu**: Import MusicXML (Import ▸) and Export as MusicXML (Save in another format ▸), Versions and templates (Versions & templates ▸).
- **New Tools menu**: Connect MIDI keyboard, MIDI keyboard recording, Record roll (with Recording backdrop), Dynamics vs. original, Add sound pack. Connect MIDI keyboard, MIDI keyboard recording and Add sound pack moved here from the File menu.
- Also regular now: Command search (Ctrl+K), saving, exporting and importing your own keymaps, the tutorial and example songs, Change listening sound, Listen closer in Merge chords, Export as game slots, Modern minimal colors and the new start screen.

### Changed: defaults
- **Modern minimal is the default color set.** You can pick **BiNote default** (the 1.0 colors) in Settings → Display → Color set, and your pick is remembered. Earlier versions did not record whether BiNote default was picked by hand or was just the default, so this version opens in Modern once. To keep using BiNote default, pick it once more.
- On a **device that opens BiNote for the first time**, the key set starts as **BiNote shortcuts v2**. Key sets on devices already in use do not change.
- The old start screen shown when Labs was off is gone.

### Still in Labs
- Features that need measuring in the game or more use stay in Labs: Add pedal, Add chord accompaniment, Add reverb, Tempo from score video bar changes, Turn tempo patches into note lengths, Resolve out-of-range tempos into note lengths, Song fix-up, Join another song, Trim original, Transcribe from audio, Original level guide, Tap to sync, Pen input. Show button names, Hear edits while playing and Fade notice also stay in Settings → Labs.
- **Switch game (Mabinogi PC)** is postponed to 1.2 and hidden in 1.1, even in Labs. Songs already saved for Mabinogi PC still open as they are.

### Fixes
- MIDI import could not build the song when a quintuplet spanning several beats had a beat where no note starts. Fixed, with or without Labs.
- In the new layout the **master volume** slider was hidden inside the playback options (gauge button) and hard to find. The volume icon and slider now always show right of the number panel in the top bar (same look as the previous layout), in the piano roll, tab and staff alike.
- When the top bar gets narrow (iPad portrait and similar), the slider moves into the playback options panel after the key, meter and tempo cells of the number panel fold. On phones it stays in Menu → Metronome, count-in and speed as before.
- Sliders across the app (master volume, inspector velocity, Settings, mixer, reference and background video, roll recording) now follow the shared UI standard: track 4, thumb 16 (20 on touch devices), filled with the accent colour left of the thumb. The look no longer differs per browser (such as the large thumb on iPad). Scroll bars at the editor edges are unchanged.
- In songs opened from 3MLE (.mml), a track made with **+ Track** in the **Distribute chords** tab was blocked as "different instrument or channel settings would change the sound" and could not receive notes. The 3MLE tracks carry channel volume 100 and pan 64, while the new track has no values, and the two were treated as different sounds. Missing values now count as 100 and 64, so they group as the same sound. **Merge chords** and chord distribution when splitting into score books left new tracks out for the same reason; that is fixed too. Tracks whose values really differ are still blocked.
- The status bar showed the text `{instruments}` instead of the number of instruments next to the basic sound.
- With notes of several tracks picked together in the piano roll, **Ghost notes** and **Harmonics** changed only the current track's notes, without telling you. Now all picked notes change, as in the tab view, and the notes of every track stay picked afterwards.
- The "Clear lab marks" button in the Ghost notes and Harmonics windows is now called **Restore changed notes**, which is what it does.
- Using **Insert bar** in the middle of a long note written as joined lengths (`c1&c4`) split that note in two in the MML text, on tracks that end with rests. The note in the song stayed whole, but the text got a rest inside it, so saved .mml and .mmi files played it broken, and typing in the MML box then broke it in the song too. The rest now goes after the note. MML@ export and .mme files were not affected.
- When the tempo changed exactly where a track ending with rests finishes, saving to MabiIcco (.mmi) lost that change, and the reopened song kept the earlier tempo (for example, a song slowing from 150 to 90 stayed at 150). Saving songs with two or more scores to 3MLE (.mml) had the same problem when one score ended first. Pasting the MML@ of several scores back into BiNote did it too. All are fixed. MML@ pasted into the game and .mme files were not affected. If a file was already saved wrong, save it again from the .mme.
- **MIDI import could create lengths the game doesn't have.** Where notes of another rhythm followed a triplet or quintuplet, a length such as 1/96 or 1/160 was left between them. The exported MML dropped it, so every later note on that track drifted a little, and chord merging and distribution refused the track. Import now moves note ends (and starts only when needed) very slightly so that every length can be written. No notes are removed. Songs you already imported need to be imported from the MIDI again. Until then, copying them for the game may be blocked.
- In songs with lengths too short for the game to read, such as 128th notes, those notes were silently dropped and later notes moved earlier when you edited or exported the song. Fixed. The MML text and .mml/.mmi files now keep them as written (`c128`), and copying for the game or from the score book is blocked with the place to fix (**Show me where**). Lengths the game can write but BiNote called unwritable (such as `129/128`), and notes shortened by a tempo change in the middle of them, are fixed too.
- When a tempo change sat right next to a note boundary and the tempo changed again within the same note, the first change was silently left out of the text for the game and later notes were off in time. Fixed: it is now written at the next spot the game can take, with a notice. If the next tempo change is closer than a 64th note, there is no room for it and it can still be left out.

## 1.1.0-beta.11 (2026-12-16)

The eleventh beta of 1.1. It is released only on the beta page (beta.binote.pages.dev).

### Fixes
- The Labs **listening sound** is now picked from **"Listening sound" groups at the bottom of the track instrument list** instead of a separate box. The same list shows in the track row on the phone's first screen (Structure), the track editor header and the inspector (in beta.10 it only showed on phones after tapping the MML tab). Picking one keeps the game instrument and only changes what you hear in the app; pick **Hear the game instrument** in the same list to turn it off.
- **Added new Daegeum and Geomungo slots to the instrument list** (instruments expected to be added to the game). Existing instruments are unchanged; they play with the basic sound's Daegeum and Geomungo (National Gugak Center recordings), and a soundpack that has Daegeum or Geomungo comes first. Game values such as range and sample length are measured after they arrive and are treated as unmeasured until then. MIDI and MusicXML import suggest these instruments for Daegeum and Geomungo parts.

## 1.1.0-beta.10 (2026-12-16)

The tenth beta of 1.1. It is released only on the beta page (beta.binote.pages.dev).

### New in Labs: the "Try the basics" tutorial and a new tutorial window layout
- A new **Try the basics** tutorial comes before the example songs. You play, move the position, enter notes and change their length and pitch, delete and undo, step by step with shortcuts (about 5 minutes). Extra parts: select many at once (Shift+←/→, pressing Ctrl+A again, Shift+Home/End, Esc), edit selected notes (copy, paste, duplicate, nudge, volume, tie, split, glue) and move around the song.
- It works in the piano roll, tab and staff views. Pick the view with its button; if you switch views midway, the step text follows the new view. The practice songs are Ode to Joy (piano roll and staff) and Danny Boy (tab), before practice.
- Keys in the step text come from your current key settings (your own keys, ⌘ on Mac). The tutorial follows BiNote shortcuts v2, so with another key set the first step suggests "Switch to v2" (you can skip it, and your old key set is kept). Steps whose command has no key are left out. A step is done when you run its command **with a key**.
- The tutorial window is rearranged in learning order: (1) Get started (sound → Try the basics → into the game), (2) example songs, (3) Try features one by one (renamed from "Try BiNote features"). Each song has one row and the view is picked with buttons on the right. If a tutorial is in progress, a "Continue" row appears at the top. Wide screens show two columns; on phones group (3) starts folded. The three-step text at the top became clickable rows and was removed.
- "More to try" is now a full-width button ("3 more to try ▸") instead of small text, and each part shows done or in progress. Everything you press in this window and the step bar meets the control height (28-32px on PC, 44px on touch).
- A separate **Try the basics (touch)** tutorial for touch devices covers the same basics with buttons and input pads instead of keys (play button, length buttons, the tab number pad, the staff input pad, the undo button), and each step points at what to tap. Touch devices show it first with a "Keyboard version" button beside it; with a keyboard the keyboard tutorial comes first with "Touch version" beside it.
- When you finish a topic, the step bar shows a button for the next one in the same group (for example "Next: Into the game"). It does not move on by itself. The first step of an example song adds a line suggesting "Try the basics" first if you have not done it.

### Labs change: shortcuts in the tutorial step bar
- The guide's step bar now shows the **shortcuts** for what each step uses next to the step text. Steps where you select notes show **how to select many notes at once** in the current view (piano roll Ctrl+click or Ctrl+drag on empty space, tab Shift+click or drag, staff Ctrl+click, plus Shift+←/→ when set in your key settings, and Ctrl+A). Steps that tie, undo, play, record, add a track, copy or paste show those keys.
- Keys are not written into the text: they come from your current key settings (your own keys, ⌘ on Mac) and the view. Commands without a key are left out, and nothing is shown on devices that likely have no keyboard (touch). The (Alt+L), (F5) and (Ctrl+Z) written in step texts were removed.

### Change listening sound (Labs)
- The track editor header and the inspector get a **Listening sound** box (the same box in the piano roll, tab and staff). You can pick any preset of a loaded sound pack, including instruments the game doesn't have (sax, bass, synth and so on), as the sound you hear for that track in the app. Load a general soundfont (.sf2, .sf3, .dls) to compare with a sound close to the original.
- The game instrument stays as it is, so MML, character count, song check and MabiIcco, 3MLE and MIDI export don't change, and it is not part of undo. It is kept in the project file (.mme) and autosave.
- Note lengths and the cut at the sample end still follow the game instrument; only the timbre changes. Short listens in the song check, fix windows and Fit the character limit always use the game instrument.
- Tracks using it are marked after the instrument name and the status bar shows **Listening sound on**. **Game-like listening** turns listening sounds off together with listening volume. WAV export and roll recording are made as you hear them, with a notice that they differ from the game.
- On a device without the pack, the game instrument plays and "(missing)" is shown. Only bank 0 presets can be picked (no drum kits). Loading a sound pack larger than the recommended size for the device (not measured yet) shows a notice.

### Layout buttons and the sound pill (finishing the new layout)
- The **Horizontal | Vertical** buttons on the right of the toolbar now have a **Layout** label in front, and each button shows a layout picture, so it is clear they split the screen. When a narrow toolbar moves them into ⋯, they sit under a **Layout ▸** group.
- With Labs on, the buttons get a third choice, **New layout**. In the new layout the buttons leave the toolbar; you go back to Horizontal or Vertical from ⋯ → Layout ▸, Labs → Layout ▸ or Command search. Choosing Horizontal or Vertical returns to the classic layout with that placement.
- **No sound pack** in the status bar is now an accent-colored pill instead of red text, because having no sound yet is a setup step, not an error. Click it to open two choices above it: **Get basic sound** (or **Use basic sound** if you already downloaded it) and **Add sound pack…**. While the basic sound downloads, the pill says so.
- With a sound pack or the basic sound loaded, it stays quiet text as before and opens the sound pack settings.
- In the new layout's track list on the left, **Up and Down arrows** move between score and track rows (Enter selects, F2 renames). The structure list in the classic layout works the same way.

### Add chord accompaniment (Labs)
- **Labs → Techniques & ornaments ▸ Add chord accompaniment…** suggests chords for each bar (or half bar) from the melody and lays an **accompaniment on new tracks** from the chords you pick. It is the same menu and window in the piano roll, tab and staff views, and you can find it in Command search.
- The key is guessed from the key signature and the melody (you can change it). Chord range is **Easy** (I, IV, V) or **Wider** (adds ii, iii, vi, V7). Click a chord button for three suggestions (with the share of melody notes that are chord tones), a chord you pick yourself, or a rest. Cells you pick stay; only the others are chosen again. A pickup bar starts as a rest.
- Patterns: **Hold** and **Every beat** (3 tracks, 2 without the fifth), **Broken** (1 track), **Bass + chord** (oom-pah and oom-pah-pah, 3 tracks) and **Bass only** (1 track). Broken and Bass + chord work in 2/4, 3/4, 4/4 and 6/8.
- The accompaniment is stacked closely below the lowest melody note of each cell, moving as little as possible from the previous chord. It goes into **the melody's score** (when it has free tracks) or a **new score** (pick the instrument); patterns that need more free tracks cannot be picked. Each new track shows its game character count and limit.
- **Listen** plays it with the melody and **Add** puts it in (one undo step). It only ever adds new tracks and leaves existing notes alone. Select the accompaniment notes and open the same menu to **edit it again**; **Restore original** in that window removes the tracks it made (with the score, if it made a new one).
- Only fixed rules are used (no AI), so the same melody always gives the same result. The chord name row (stage 2) is not here yet.

### Getting ready for daegeum and geomungo
- **Basic sound BINOTE BASIC v4**: the **daegeum** and **geomungo**, which are expected to be added to the game, are pre-added from the National Gugak Center "Korean traditional instrument digital sound source" single notes (KOGL Type 1) (program 44 Daegeum, 45 Geomungo, in both the sf3 and the dls). 18 notes of the jeongak daegeum and 15 notes of the jeongak geomungo daehyeon and yuhyeon strings are cut one by one and retuned to equal temperament. They are not in the game's instrument list yet, so pick them as the **Listening sound** (Labs) of a flute or lute track. Their game zones are matched after the instruments arrive, and until then they are marked as pre-added. The basic sound grows from about 0.9 MB to about 1.7 MB, and the DLS version from about 13 MB to about 20 MB. A basic sound you already downloaded is replaced by the new version the next time you open the app.
- In MIDI and MusicXML import, tracks or parts named **daegeum** or **geomungo** (대금, 거문고 and so on) now suggest the closest game instrument (daegeum → flute, geomungo → lute) instead of piano and are marked as having no match. When the two instruments arrive in the game, the suggestion switches to them.

### Download the basic sound files from Settings
- The **Basic sound** box in Settings now has links to download the same sound as a file (**Download DLS**, **Download sf3**, and the CC BY 4.0 notice), for use in other programs such as 3MLE. The main page and the beta page each serve their own files.

### Fixed
- On the beta page, the **Full changelog** link (in the update notes and About BiNote) and the **Guide** link opened the main version's pages. They now open the beta's changelog and guide. The main page is unchanged.

## 1.1.0-beta.9 (2026-12-11)

The ninth beta of 1.1. It is released only on the beta page (beta.binote.pages.dev).

### Song file (.mme) reader under MIT
- The code that reads song files (.mme) is now a separate **MIT** package, `packages/mme`. Other apps can read BiNote songs without GPL terms. Writing (saving) and the rest of the app stay GPL-3.0-only.
- Nothing changes in the app. Opening a song gives the same result as before, including fixes and notices.

### Basic sound BINOTE BASIC: CC BY 4.0, and a separate DLS download
- The free **basic sound** file (binote-basic.sf3) as a whole is now licensed under **CC BY 4.0**, separately from the program (GPL-3.0). Other programs may load, change or ship it as long as they give credit, and the GPL does not extend to them.
- The material is unchanged: Salamander Grand Piano (Alexander Holm, CC BY 3.0), Martin HD28 guitar (Jeff Learman, CC0), and BiNote's own synthesized tones (CC BY 4.0). An attribution example is in sounds/LICENSE.txt.
- The same sound is now also built as a **DLS file** (binote-basic.dls, about 13 MB) and put on the site, for 3MLE and other programs that read DLS. Download: https://beta.binote.pages.dev/sounds/binote-basic.dls (binote.pages.dev from 1.1.0). It is not the game's sound, and it is a different file from DLS packs based on game sounds.
- In both files, **notes outside an instrument's range fold by octaves into the range like in the game** (using the sample of the zone they fold into), so they sound game-like in 3MLE and other programs too. The BiNote app already folds notes before playing, so what you hear in the app is unchanged.
- If you add a downloaded BINOTE BASIC file (sf3 or dls) as a soundpack, it is not added separately; the app's own basic sound is turned on instead. So the basic sound always stays behind your other soundpacks and only plays instruments they lack. It is recognized by the name inside the file, even if you rename it.
- Tap the basic sound credit line at the bottom of About BiNote to open the license notice.
- The name and copyright fields inside the file now carry the new license, so the basic sound is version 3. The sound is the same; if you downloaded it, it is downloaded again quietly once the next time you open the app.

### MusicXML import: pedal, staccato, accents and hairpins baked into the sound (Lab)
- The **sustain pedal** (`Ped.` marks and `<sound damper-pedal>`) is now read. Notes that end while it is down are lengthened until the pedal is released (or until the same pitch is played again), the same rule as MIDI import, on both staves of a grand staff. Notes ending exactly at a pedal change are not lengthened.
- **Staccato** shortens a note to 1/2, **staccatissimo** to 1/4 and **portato** (staccato + tenuto) to 3/4, leaving a rest for the remainder. **Accent** adds +16 velocity and **marcato** +32; notes with their own written velocity get no accent added. Turn this off with the **Apply staccato and accents** switch (on by default) in the import window.
- **Crescendo/diminuendo hairpins** move the velocity in proportion to position from the starting dynamic to the next dynamic mark. With no mark after it, a hairpin goes one step (16 velocity) up or down.
- **Grace notes, trills, arpeggios, glissandos, fermatas and sostenuto pedal**, which are not baked in, are listed in the import window **with their places**. Click a place to go there and add them with the grace note, trill or arpeggio window.
- MusicXML exported by BiNote has none of these marks, so reading it back gives the same song as before.

### MIDI and MusicXML import: three pedal settings
- The import window has a **Pedal** setting (only for files with notes lengthened by the sustain pedal). It has the same names and meaning as the pedal setting of keyboard recording.
  - **Keep full length** (default): as before, notes keep the length lengthened until the pedal is released.
  - **Trim tails first**: where the chord count overflows, the tails that sound only by the pedal after the key was released are cut before any newly played note is dropped. The earliest tail goes first and the lowest note's tail last; a tail never gets shorter than the length actually held. This gives the same result as keyboard recording.
  - **Ignore**: notes end where the key was released.
  - The player row shows "Shortened N pedal tails to make room".
- The default will be decided after listening to both. With a pedal-heavy piano piece imported into 3 or 6 tracks, Keep full length lets tails take tracks so newly played notes (melody included) are dropped, while Trim tails first drops no played notes.
- Pedal values in MIDI files now use the same thresholds as keyboard recording: 64 or more is down, below 48 is up, and values in between keep the previous state. Files whose half-pedal values wobble around 60 no longer chop notes into small pieces.

### MIDI import: channel volume and expression applied to velocity
- Velocity is now multiplied by the **channel volume (CC7) and expression (CC11)** at the moment each note is played, then turned into v (on by default). Strings and winds MIDI files with even velocities and dynamics in CC11 no longer come in flat.
- Channel volume is measured against the largest value in the file. A file with every channel at the same value (for example 100) is unchanged.
- The game cannot change v in the middle of a note, so only the value at the start is used. Turn off **Apply channel volume and expression to velocity** in the import window (shown only for files that have them) to use velocity alone as before. While it is on, the CC7 and CC11 lines leave the list of things not imported.

### Key signatures in MusicXML and MIDI
- Importing MusicXML or MIDI now reads the **key signature** into the song's key (used by key fit input in the piano roll and the key display in the event row). Parts written at concert pitch are preferred over transposing instrument parts.
- Exporting writes the song's key too. Before, MusicXML was always C major and MIDI had no key. MusicXML writes keys at the start of a bar, so a key changed in the middle of a bar shows from the next bar. MIDI keys are written as major (the song's key does not tell major from minor).
- The sound and the MML you put in the game do not change.

### Add pedal (Labs)
- Labs → Techniques & ornaments ▸ **Add pedal…** (**Let ring…** in the tab view) adds a sustain pedal to notes you already have. Pick the range like other tools (**picked notes, picked bars, this track or the whole song**); with two or more tracks you pick the tracks as in the grace note dialog.
- **Lift**: every bar (default) / every half bar / once at the end of the range / until the same string is played again (tab default). A note stops before the same pitch is struck again.
- **Lengthen**: lowest note only (default) / lowest and highest notes / all notes (tab default). Notes tied with & count as one sound.
- Lengthened notes stop where the instrument has nearly died away (30 dB below its peak). A note that would overlap the next one moves to a free track of the same score, or, with no free track, is lengthened only up to the next note. No note is dropped.
- The dialog previews how many sounds are lengthened and each track's character count before and after. It is kept as a made record, so **Restore** and **Edit again** in the Edit menu work (one undo step).

### Pedal marks (Labs)
- Spans added with Add pedal are drawn in the **staff** view as `Ped.` with a release bracket under that track's staff (once, under the lower staff of a grand staff). Back to back spans join with a notch. Spans added in the tab view are written `let ring`.
- The **tab** view draws `let ring` with a dashed bracket under the fretboard, and `let ring throughout` once for a whole song span.
- The **piano roll** shows no mark; the lengthened notes show as they are.
- Marks are only read from the made record. If all lengthened notes move together (a bar inserted before them, for example) the marks follow; if you edit a lengthened note by hand they are drawn faded. Undo or Restore removes them. With Labs off they are not drawn.
- **MusicXML export** writes pedal marks (pedal start/stop). Note lengths stay as lengthened. When BiNote reads back a MusicXML file it wrote, it does not lengthen notes again, so the song comes back the same.

### New in Labs: Song fix-up
- Open it from **Labs → Select & fix ▸ Song fix-up…** or the **Song fix-up…** button at the bottom of the song check panel. It gathers the fixable song-check findings in one window: pick a range (bars, tracks) and items, see the number of places and the character change, and apply them **at once**. One undo brings it all back.
- Items come in three groups.
  - Sound stays the same (on at first): **Trim tails after the sample ends** (new) and **Break & at timbre boundaries** (same as "Break all" in the song check).
  - Sound may change slightly (off at first): **Find off-beat lengths** (suggested fixes only), **Trim nearly inaudible tails** (new, not yet measured) and **Fix missing notes** (within the limit only, not yet measured).
  - Editor text only (off at first): **Tidy MML text**. Its row warns that comments and line breaks are removed.
  - Folded notes and same-pitch overlaps only show counts and places. Folded notes are chosen phrase by phrase in the Fold review window.
- No notes are dropped. Locked tracks and notes made by tools (arpeggio, grace, slide, bend and so on) are left alone, and skipped places are counted by reason.
- **Tails after the sample ends**: game samples end without looping, so the part of a note tied longer than its sample is silent in the game. That part becomes a rest. The cut is always after the sound ends, and chains tied to another pitch (slide, bend) and the last note of a track are left as they are. A rest often adds characters (`c1` → `c2r2`), so **Leave places where characters would grow** is on at first.
- **Nearly inaudible tails** (guarding against abrupt cut-offs): the part after the sound has faded 30 dB (or 40 dB) below its loudest point becomes a rest. It only trims in ranges where that depth was **actually measured**, never from a decay estimated between measured points (for example piano below o5e is not touched). Tails that sound alone, with nothing else around, are kept because they are audible in quiet endings. Off at first and marked as not yet measured.
- The bottom of the window shows the number of sounding notes, the longest track's characters (with its limit) and the total of all tracks, before and after. Characters are counted the same way as Export MML. Each item has show places, listen to original and listen after fixing.

### My keymaps (shortcut presets)
- Switching between built-in keymaps (BiNote default, MabiIcco compatible) **no longer erases the keys you changed.** Before, just changing the keymap picker silently threw your changes away. Your current changed keys move into "My keys".
- Built-in keymaps are read-only. Changing a key on one saves a separate copy such as "BiNote default (edited)", and the picker shows two groups, "Built-in" and "My keymaps". Reset to key set asks before erasing.
- Lab **Shortcut presets**: the ⋯ menu in the Shortcuts window has Save as, Rename, Delete and **Export to / Import from file** (.json). A keymap file carries your keys between PC and iPad, the installed app and the beta site. There is also a search box by command name or key, and clashing keys from an imported file are marked.
- New shortcut **Previous / Next instrument** (Ctrl+↑/↓, Cmd+↑/↓ on Mac): changes the current track's instrument in track instrument menu order (one undo step each). Music box and gramophone are skipped because they would split the track into a new score; on those scores you're asked to use the menu. Both built-in keymaps use the same keys, and you can change them.
- Alt+digit (set v) can't be assigned and the reason is shown; keys the browser may take first and shared standard keys get a note. The "moved from another command" notice now has an **Undo** button.

### View keys in the shortcut window
- About 40 keys that were built into the views and missing from the shortcut window (piano roll and staff arrows, tab cursor/length/tie/delete/Esc, staff re-pitch and note input keys, step input digits) **are now listed and can be changed.** The keys and what they do are the same as before.
- The shortcut window is grouped into **Everywhere · Piano roll · Tab · Staff · Re-pitch · Note input · Step input**. A key goes to the active input mode, then the current view, then Everywhere; the same key in different groups is not a conflict. When an Everywhere key is hidden in some view (for example digits are frets in Tab), its row says why.
- Keys taken as a set (tab frets 0-9, staff A-G, Alt+digit v) are shown as grey rows only.
- Fixed: tab **L (tie) might not work with a Korean keyboard layout**. It is now read by key position, not by the typed letter.
- If you changed the keys of tie, delete or length before, tab L, Delete and + - still work.

### New keymap: BiNote shortcuts v2
- The built-in keymaps in the Shortcuts window gain **BiNote shortcuts v2**, with keys aligned across the piano roll, tab and staff. The existing "BiNote default" and "MabiIcco compatible" keep their keys and behaviour, and nobody is switched to v2 automatically. Pick it in the Shortcuts window to use it.
- With nothing selected, **←→ moves the edit position one grid step** (new in the piano roll; tab and staff work as before).
- **Shift+←→** extends or shrinks the selection from the position in every view (piano roll: notes of the current track starting in that range; staff: adds the previous / next note).
- With notes selected, plain ←→ still differ per view (piano roll moves notes, staff selects the neighbour, tab moves the cursor), and there are second keys that work the same in every view: **Alt+Shift+←→** moves selected notes one grid step, **Alt+, / Alt+.** select the previous / next note.
- **Esc steps back one layer at a time**: input mode (note input, re-pitch) off → stop playback → clear the selection → close the tab number pad. Esc now clears the selection in the piano roll and staff too.
- The new commands (position step, extend selection, move one step, previous / next note, Esc layers) are also in the two existing keymaps without keys, so you can assign just the ones you want.
- A keymap file based on v2, imported into an older version, is read with BiNote default as its base.

### Shortcut fixes (all three keymaps)
- **Esc did not stop playback in the tab view** (same as 1.0.5). Esc now stops playback while playing; when stopped it clears the selection or closes the number pad as before.
- **MabiIcco compatible** fills its empty slots: play/pause **Space**, previous/next track PageUp/PageDown, roll/tab Alt+T, horizontal/vertical Alt+O, shortcut window Ctrl+/, previous/next marker Ctrl+Shift+←→, and previous/next bar Ctrl+←→ for keyboards without F keys (F4/F6 still work). No MabiIcco key changed its meaning.
- **F2** renames the current track in place (a key shared by the three apps). If no name field is visible, a prompt opens.
- **Alt+digit (set v of selected notes) now works in the tab and staff views too**, not only in the piano roll.
- Bound keys no longer **leak to the browser** when there is nothing to do. On Mac and iPad, Cmd+[ ] or Cmd+←→ with nothing selected could go back or forward and leave the app, and on Windows keys such as Alt+E in the piano roll opened the Chrome menu.
- On Mac and iPad the shortcut window, menus and command search show **⌘** instead of Ctrl and **⌥** instead of Alt. Assigning a Mac system key (⌘H, ⌘M, ⌘Q, ⌘Space, ⌘Tab) or a Windows browser key (Alt+←→, Alt+Home) now shows a note.

### Labs fix: model score band
- On small or short screens such as phones, the model score band starts collapsed and was easy to miss. Now, when a guided step covers certain bars and the band is collapsed, a **highlight frame marks the band's expand button (▴)**. It goes away once you expand the band; if you collapse it again afterwards, it is treated as intentional and not highlighted again. If you turn off Highlight frame in the guide's ⋯ menu, it does not appear.
- The band appears under the piano roll and the tab view. As before, it is not shown in the staff view (the score there is already staff notation).
- **Follows playback.** When you play, or press Hear model or Hear mine, the band turns pages with the playback position (even past the step's bars), draws a playback line on the staff and tab, and outlines the current bar number. When playback stops it returns to the step's bars.
- **Lower band, so the piano roll shrinks less.** The staff is drawn a little smaller, and staff height is measured from the visible bars only, not the whole song. Staves with no notes in the visible bars are hidden, and the colour legend moved into the header row. The band takes at most 40% of the roll area (scroll inside it if it overflows).
- **Even tab spacing.** Tab columns used to grow with the number of notes in each bar. They are now placed in proportion to the beat, so bars of the same length have the same width and bar lines line up across players. Only very dense spots widen so digits never overlap.
- Fixed clicking a staff note in later bars of the band not playing it.

### Tutorial: strings and frets in the Danny Boy steps
- The Danny Boy (tab) step texts and step memos named notes only piano-roll style (A3 and so on). They now **also give the tab string and fret** (for example A3 (string 4, fret 7)), as shown in the tab when the example is first opened.

### Fixes
- Fixed **the save dialog not opening after a roll recording on Android phones**. The app copied the whole video once more before opening the dialog, and that took long enough that the browser treated the tap as too old and blocked the dialog. The video is now passed as is, so the dialog opens right after the tap.
- Videos are saved with a video file type (MP4 or WebM), so the phone's save dialog, gallery and sharing recognise them as videos.
- When the dialog can't open and the video is saved as a download, the app now says it went to the Downloads folder. Large video downloads no longer get cut off before they start.
- The roll recording menu now shows on iPad and iPhone **as a trial**. It was hidden because canvas recording on these devices had frozen or come out black before. To check it on devices, it records up to 720p and up to 10 minutes, and saves through the share sheet (Save Video to Photos or Save to Files).

## 1.1.0-beta.8 (2026-12-08)

The eighth beta of 1.1. It is released only on the beta page (beta.binote.pages.dev).

### Changed: one edit place
- The piano roll, tab and staff views now share **one place** for inserting and pasting. Paste, insert/delete bar, tempo/marker/memo/time signature, split, step input, previous/next bar and marker, go to bar, and play all work at the same place. Only how each view draws it differs (a vertical line in the roll, a cursor cell on a string in tab).
- **In tab view, Space plays from the tab cursor.** Before, it played from the place set on the bar-number ruler. Clicking a tab cell or moving with the arrows sets the play place. When you keep entering notes the place moves past the note you entered, so Space plays from there (same as staff input and roll step input). Use a loop to hear the same bar again.
- Pausing in tab view moves the tab cursor to the paused place (nearest cell), on the same string. Esc (stop) still leaves the place as it is.
- If the place is off the grid (for example the end of a paste with l7), the first ← or → in tab view snaps to the neighbouring cell.
- ⏮ (to start) now clears the place in tab view too, so the cursor cell disappears. Commands then work at the start of the song as before.
- "Move play position to the edit cursor" in key settings no longer has anything to do, so it is hidden. A key you set for it now does the same as Play.
- In the piano roll, **arrow keys move the picked notes even when focus is outside the roll** (for example after clicking a toolbar button). In tab view the arrows move the cursor. Text boxes, menus and lists still get the arrows when they have focus.

### Changed: Select all widens when pressed again
- **Ctrl+A** still selects all notes in the current track. Press it again with those all picked to widen to **every track of this score**, and again for **all tracks shown in the piano roll**. You can pick several tracks without a loop. The first press is unchanged, so Ctrl+A then Delete works as before.
- In tab view the first press already covers this score (as before). In the staff view it stops at the current track; pressing again says to pick several tracks in the piano roll.
- Edit → Select ▸ now has **Select all in this score** and **Select all shown tracks** (no default keys).
- The status bar shows what is picked: "124 notes picked · current track", "480 notes picked · this score (4 tracks)".
- With several tracks picked, **glue** now glues in each track and **split** splits the picked notes at the place in every track. Before, only the current track changed.
- With several tracks picked, the arpeggio, slide, grace note, trill, staccato and bend dialogs and the status-bar length box no longer change only the current track quietly. They do not open and say to pick one track.
- Tab view now has **Shift+Home / Shift+End** (select all notes before / after the place) across every track of this score.
- In tab view, opening transpose, volume or fit-to-key with nothing picked starts with **this score** (tab shows the whole score). The piano roll and staff still start with this track.

### Changed: paste tells you what happened
- **Chords copied across several tracks in tab view can now be pasted in the piano roll.** Each layer goes back to the track it came from (same as a multi-track copy in the roll). Before, it was refused with "overlapping chords cannot go on one track". If that track is not shown in the roll or no longer exists, nothing is pasted and you are told why, as before.
- When a tab paste puts a layer on another track because notes are in the way, adds tracks, or avoids a locked track, the status bar says so: "Put 1 layer(s) on other tracks", "Added 2 track(s)", "Avoided a locked track and used another track". Existing notes are still never deleted. The piano roll and staff still overwrite and say "Removed N overlapping note(s)".

### Tidier tutorial card
- The **First steps** card on the start screen is now the **Tutorial** card, with a cleaner layout. It no longer sits open under the start screen: a **Tutorial** tile next to New score, Open and Recent work opens it as a window (? → **Tutorial…** opens the same window).
  - **Practice with example songs** is grouped by view: **Piano roll** has Ode to Joy, Turkish March and Danny Boy, and **Tab** has Danny Boy. The song name and its Follow along button are now one row: click a song to open the example in that view and start the walkthrough. Its description sits under the name in grey.
  - **Try BiNote features** uses the same rows, in the order sound setup → into the game → MIDI keyboard → MIDI file → command finder.
  - To open an example without the walkthrough, use ? → **Example songs**.

### Added to Labs
- **Model score band**: when an example song is open, its finished version (the model) appears under the roll (or tab) as staff, tab or MML. During a walkthrough it shows that step's bars; otherwise it follows the bar with the cursor, and you can page with ◀ ▶.
  - Each bar number shows how the current song compares: matches ✓, still empty, or different. Differing notes are colored on the model side (missing, other pitch, other length, no ghost/harmonics mark). The comparison is by what you hear: start and length must be exactly the same, notes of the same pitch joined with & count as one note, volume is ignored, and within one score it does not matter which track a note is in.
  - **Hear model** and **Hear mine** play those bars so you can compare by ear. Clicking a model note plays its pitch.
  - It shows 4, 3, 2 or 1 bars depending on the app width. On phones it starts collapsed to its header line. The band never takes keyboard focus, so shortcuts keep working.
  - After closing, reopen it from **Labs → Versions & templates ▸ Model score band**. It does not change the song.

### Staff chord stacking and multi-track selection (Labs staff view)
- During Note entry, **Shift+A-G** adds a chord note at the same spot and length as the note just entered. It goes into the first track of the same score that is empty there; if there is none, a track is added up to the score's track limit. When the limit is reached you are told and nothing is entered.
- After stacking, ↑↓ and Shift+↑↓ fix the last stacked note. The cursor stays, so the next note is entered with A-G.
- The staff view now selects several tracks together: a dragged box that touches several tracks selects them all, **Alt+click** selects the whole chord at that spot, and **Alt+A** selects every drawn note in the loop range.
- Notes selected together are used by copy, cut, delete, ↑↓ and the batch tools as in the piano roll, and groups copied from several tracks are pasted into their own tracks in the staff view too.

### One toolbar layout for all three views
- The **insert/delete bar** buttons now sit in the same place in the piano roll, tab and staff views, right after the tool group. They no longer jump between the start and end of the bar with the window width; they only drop their labels when the toolbar overflows. The staff toolbar has them too.
- The piano roll and tab fields are now in the same order: grid, new note, input v, key lock.
- **Tab tuning chip**: the tuning and capo selectors and the Retune button are now one chip on the right ("Standard (EADGBE) · Capo 0"). Clicking it opens the tuning and capo window. A non-standard tuning gets an accent border. With capo 1 or more, "Capo N" appears above the string names.
- The tab zoom buttons moved to the strip below the tab on PC too, with a whole-song view button first.
- **Tab tool group**: the start of the toolbar now has Enter/Select · Next|Stack · &. They share their state with the number pad buttons, so pressing one presses the other. The number pad's **Chord** button is now a **Next | Stack** switch so it is not mistaken for chord-name input. The current choice is always visible, and hovering shows the help.
- **Staff editing tools on the toolbar**: Select / Note entry / Re-pitch only · Add to selection · Input pad are on the toolbar. The input pad button keeps its place and is dimmed when it cannot be used. The "Clicking a note" setting moved to the ⋯ menu.
- **Input pad Stack** (Labs staff view): turned on during note entry, the input pad keys stack a chord note on the note just entered, like Shift+A-G. You can now enter chords by touch.

### Fixes
- **Insert bar / Delete bar** now work at the bar line of the bar that holds the cursor: insert adds an empty bar before that bar, delete removes that whole bar. Before, with the cursor inside a note (common after a tab cell click), insert left a gap after that note while delete cut the note, so inserting and then deleting did not restore the song (also in 1.1.0-beta.7 and in the piano roll).
- In tab view, **Go there** in the MML export, memo list, Dynamics vs. original and similar panels did not move the tab cursor, so a following bar insert and similar used another place.
- In tab view, previous/next marker (Ctrl+Shift+←/→) and go to bar (Ctrl+G) counted from the ruler place instead of the tab cursor.
- **Replacing the song now asks by one rule.** New score, Open score, Open as new song in the MML@ paste window, and dropping a file (and new songs from examples and templates) all ask the same way. Nothing is asked when there are no changes since saving as a project; when asked, the message says the changes can only be reopened from "Restore recent work". Before, Open score and Open as new song did not ask, and New score said "Unsaved changes will be lost" even though the previous song stays in recent work. If you cancel in the MML@ window, the window stays open so the pasted text is not lost.
- The change meter window shows **from which bar** it changes ("Changes from bar 3").
- **Add track below** in the track menu (and + Track) follows the neighbor's naming: below "연주자 1-2" comes "연주자 1-3" instead of "Track 3". If the neighbor's name does not end in a number, it is "Track N" as before.
- **Unknown characters** in MML text that the game skips (such as q!x) now get a red wavy underline and a light background. Before, the faint dotted mark was easy to miss.
- In the staff view, several track names stacked at the top left of a grand staff no longer overlap.
- On iPad in landscape, track names in the track list are no longer squeezed to "연…" by the eye, lock, M and S buttons (new layout side pane and the right pane of the basic layout). When the toolbar is wider than the screen, field labels are dropped and the zoom group (and Retune in tab view) moves to the ⋯ menu, so the rightmost control is no longer half hidden behind the ⋯ button.

## 1.1.0-beta.7 (2026-12-07)

The seventh beta of 1.1. It is released only on the beta page (beta.binote.pages.dev).

### Out of Labs
- **MIDI keyboard recording** is now a regular feature. It works with Labs off, and its menu item moved from Labs → Record ▸ to **File → MIDI keyboard recording**. The sustain pedal was checked on a real keyboard.

### Basic sound v2: shaped like the game's sound
- The **basic sound** (used when you have no soundpack) is rebuilt the way the game works. The game splits each instrument's range into a few zones and plays one sample per zone, sped up to reach each pitch. The basic sound now stretches one sample across the same zones (the boundaries BiNote measured in the game). Notes get brighter and shorter toward the top of a zone, and **the timbre jumps when you cross a boundary**, which you can now hear without a soundpack. Notes joined with & that cross a boundary also switch samples audibly.
- Every sound plays once with no loop. Sustained instruments (flute, chalumeau, violin, harmonica, gramophone) stop after about 5 seconds like in the game (the cat harmonica within 1 second), and so does key preview. The release after you let go is 0.12 seconds for every instrument.
- The gramophone is no longer a filtered piano. It is now a sustained, slightly wavering old-record tone.
- Xylophone and music box now sound one octave above the written note, as in the game (v1 was an octave low).
- Thin, short notes at the top of a zone follow the game's sound. The material is the same as v1 (Salamander piano, Martin HD28 guitar, BiNote's own synthesized tones) and is not the game's sound. The file is smaller, about 0.9 MB.
- If you already downloaded the basic sound, the new version is downloaded quietly the next time you open the app.

### Insert bar / Delete bar buttons stay on narrow screens
- When the window got narrow (iPad, laptops, 1700px wide or less), the Insert bar / Delete bar buttons were the first to hide in the ⋯ menu. Now they stay as **icons only** (+ / − between two bar lines), right next to the tools such as the pen and eraser. On wide screens they show with their names as before.
- The **tab view** toolbar now has Insert bar / Delete bar buttons too (at the tab cursor).
- The Alt+I (insert) / Alt+Shift+I (delete) shortcuts and Song → Bars & time signature ▸ are unchanged. With button names turned on, the name shows under the icon.

### Fixes
- **When cutting or moving notes showed "This edit was not made: the game cannot play notes or rests shorter than a 1/64 note", there was no way to tell which note caused it** (same as 1.0.4), because the message only named the track. This is fixed.
  - The message now gives **the track, bar, beat, the length of the leftover piece (as a fraction of a whole note) and whether it is a note or a rest (a gap between notes)**. If the edit would leave several such pieces, it says how many and points to the first.
  - The message is split into lines: why the edit was blocked (red), then the **Show me where** button and the spot (bold), then a hint (dimmed).
  - The **Show me where** button at the start of the second line selects that track, moves there and selects the notes at that spot (for a rest, the notes on either side). The edit was not made, so the selected notes are as they were before it.
  - The rule that blocks the edit is unchanged. PC game songs (tick timing) still get no such message; the song check reports them as before.
- Bar fields (Batch volume, Transpose, Delete bars, Change tempos together and so on) accept 0. You can pick bar 0 of a song that starts with a pickup bar; in a song without one, 0 is skipped (0-4 means bars 1-4).
- In a song with a pickup bar, changing the time signature of bar 0 or deleting the main time signature no longer breaks the pickup bar.
- When you open an arpeggio made in the tab view with **Edit again**, it keeps the order it was made with (string order or pitch order), whatever view you are in now. Before, editing it again from the piano roll switched it to pitch order. Changing only the length keeps the playing order.
- **In the tab view, Ctrl+V did not paste where you had moved the playhead by clicking the bar-number row.** The tab pasted only at the tab cursor or where the notes were copied from. Now, as in the piano roll, it pastes at the place you set last: the playhead if you clicked the bar-number row, or the tab cursor if you clicked a tab cell after that. After pasting, the cursor moves to the end of the pasted notes so you can keep pasting.
- **In the tab view, insert/delete bar, add tempo/marker, change time signature and previous/next bar ignored the place you set by clicking the playhead row.** Only paste used it; the rest used the tab cursor you had placed earlier, so a bar could go into the wrong place. Clicking the playhead row now also moves the tab cursor to that time (same string), so every command uses the same place.
- **In the piano roll, after selecting several tracks together (Alt+A etc.), octave up/down, note volume (Alt+↑↓, digits), transpose, duplicate (Ctrl+D) and tie (Alt+L) changed only the current track.** Length, dot, delete, paste and arrow moves already applied to every track, so these commands broke the chords. They now apply to every selected note on screen and undo in one step.
- **After clicking a tool button (Draw, Select, etc.) or changing the grid/length dropdown, shortcuts such as Delete, Shift+↑↓, the grid number keys and the dot (.) did nothing.** While focus stayed on that button or dropdown, only Ctrl/Alt combinations worked. Now a button keeps only Space, Enter and the arrows, a dropdown keeps only the keys it uses to pick a value, and every other key works as a shortcut.

### Added to Labs
- **Start with a pickup bar**: Song → Bars & time signature ▸ **Change time signature…** gets a **Start with a pickup bar** option. Turn it on and pick a length (for example three 1/8 notes): the song starts with a short bar 0, and the main time signature counts from bar 1 after it.
  - Notes, tempo and markers do not move; only bar lines and bar numbers change. The MML for the game stays the same. Turning it off brings the main time signature back to the start of the song (one undo).
  - A pickup bar must be shorter than one bar of the main time signature. Changing the time signature with the cursor in bar 0 keeps the pickup bar and changes the main time signature.
  - Songs that already have a pickup bar (including ones made from Basic Scriptor MIDI) show this option even with Labs off, so you can turn it off.
- **Example songs and First steps**: The start screen gets a **First steps** card with three steps (enter notes → listen → put it in the game), the example songs and a link to the Quick guide. Once closed it stays hidden in this browser; open it again from **?** → **First steps…**.
  - The first example is **Ode to Joy** (Beethoven, piano). Open it from **?** → **Example songs ▸** or from the card. An example always opens as a new untitled song, so the example itself never changes.
  - The song opens in its "before practice" state: bars 5-8 are empty, and the memo row above the bar numbers holds the step notes (step 1 entering notes and adding a track, step 2 ties). Compare with the finished state in Labs → Versions & templates ▸ → **Versions…** → **Finished**.
  - The song name, track names, step notes and the name of the finished version appear in the language you chose.
- **Feature walkthroughs**: The **First steps** card gets a list of topics that walk you through a feature step by step. The first topics are **Find command (Ctrl+K)** (about 2 minutes) and **Getting sound** (about 3 minutes).
  - Pick a topic and a one-line step bar appears under the top bar. When you do the step it gets a ✓ and moves on. Steps that are already done pass as "Already done".
  - Nothing starts by itself and nothing blocks you. **Skip**, ◀ and **Do it for me** move on or back at any time, and ✕ closes the bar. Your place is kept in this browser and the list shows "in progress n/m".
  - An accent-coloured frame marks where to click. Turn it off in the ⋯ menu.
  - Topic **Connect a MIDI keyboard and record** (about 5 minutes, in browsers that support MIDI keyboards): connect → press a key (step input) → undo → open the recording bar → first take → listen. It opens a practice song (Ode to Joy with the melody left empty) as a new song. Optional parts cover **Chords and too many notes**, **Overdub and replace** and **Pedal**, and recording bar settings the topic changed go back when you close or finish it.
  - Adds the topics **Put it in the game** (add tracks and scores → character count → song check → Export MML → copy → paste, plus a **When it's over the limit** part when a track is too long) and **Import and tidy a MIDI file** (the practice MIDI is the finished Ode to Joy, converted by the app). For steps inside a window, the step bar floats on top of that window so you can still use it.
- **Two more example songs and follow-along examples**: adds **Turkish March** (Mozart, piano, about 30 s) and **Danny Boy** (Irish traditional air, guitar tab, about 45 s). Each lets you try every technique tool of its input method in one song.
  - Turkish March: cut short (staccato), grace notes, trill, rolled chords, tremolo. Danny Boy: bend, grace note, ghost notes, slide, mute (cut short), rolled chord, harmonics.
  - Example rows in the **First steps** card get **Follow along**. It opens the example, and the step bar tells you in one line which notes to select and which settings to use at each station (one technique). When something made with that tool appears in the song you get ✓, and at the end you compare with **Finished**. Ode to Joy can be followed the same way (enter notes → add a track → ties).
  - Finished is made by really applying the app's tools with the settings in the step text, so **Edit again** on its notes shows those settings.
  - The guidebook chapter 0 gets **Follow along with example songs**. Sources and editions are recorded in docs/samples/README.md.

### Roll recording: hide memo and tempo lines, centre wave, visualizer colour and opacity (Labs)
- The roll recording window has **Include work memos** (off by default) and **Tempo and meter marks** (lines across the roll · top row only · hide; top row only by default). They apply only to the video; the screen view stays as it is.
- The wave **Placement** in recording decoration has a new **Centre wave**: a semi-transparent wave behind the roll, mirrored above and below a centre line, swelling with the loudness.
- You can pick the visualizer **Colour** (accent · grey · white) and **Opacity** (10-100%). They are remembered with the other decoration settings.
- Recording decoration has **Show on the editing roll too** (off by default). Turn it on to lay the background image and visualizer on the piano roll you edit in, so you can see them before recording; the visualizer moves during playback. When it is off nothing extra is drawn.
- Fixed the video zooming in or out midway when the on-screen roll changed size during recording (window size, a panel opening). The recording view is now fixed to the screen view at the start.

### Set picked note length, triplet on/off (Labs)
- Labs → Select & fix ▸ → **Set picked note length…** (Ctrl+\): sets every picked note to one length. Pick from plain, dotted and triplet (1/2-1/32) buttons, the tuplet set in the Tuplet window, or type one (`8.`, `12`, `3/16`). Inside the window, number keys 1-8 and . pick a length and Enter applies.
- Two placements: **Keep starts** moves only the ends, and a note that would run into the next note stops just before it (no note is cut or pushed). **Back to back from the first note** places the picked notes again without gaps from the first note (a line of 16ths becomes a line of 8ths; chords stay together). If an unpicked note sits between them or there isn't enough room, nothing changes and the reason is shown. The window counts the changes for each placement beforehand.
- Same-pitch notes joined with & count as one sound and become one note. With several tracks picked together in the piano roll, all tracks change at once. One undo reverts it.
- Labs → Select & fix ▸ → **Triplet on/off** (`/`): the partner of the dot key. Three 8th notes become one connected 8th triplet group, and pressing it again undoes it. Dotted or mixed lengths are left alone with a notice. With nothing picked it switches the new-note length, such as 8 ↔ 12.
- With several tracks picked together in the piano roll, length ×2/½ and the dot key now change all tracks from the same reference (before, only the selected track changed). If one track has no room, nothing changes.
- Not available in the staff tab yet.
- In the piano roll, with two or more notes picked, **dragging the end of one of them moves the ends of all picked notes by the same amount** (other tracks' notes too in a multi-track pick). Each note stops on its own: at one grid cell when shortening, and just before the next note in the same track when lengthening. Grabbing an unpicked note still changes only that note. Notes in locked tracks are left out with a notice. One undo reverts it.

### Extend to next note: scope (Labs)
- Labs → Techniques & ornaments ▸ → **Extend to next note…** now opens a window where you pick the scope: **Picked notes**, **Whole current track**, **All tracks** or **All tracks in the loop (selected bars)**. It shows how many notes each scope extends. The rule is the same (only up to the next note in the same track). A key set in Key settings still applies to the picked notes at once.

### Mixer tab in the new layout (Labs)
- The bottom pane of the new layout has a **Mixer** tab next to **MML · List**. Each track gets one row with mute (M), solo (S), a listening fader (-30 dB to +6 dB), reset to 0 and **Move to v**. Clicking a track name selects that track.
- The faders share their values with the Listening volume panel. They never reach the song, MML, song check or WAV export; only Move to v changes the song (one undo step). **Game-like listening** and **All to 0 dB** on the top row switch off or reset every fader at once.
- In the new layout, Labs → Record ▸ → Listening volume and the **Listening volume on** badge in the status bar open the Mixer tab instead of the floating panel. Labs → Layout ▸ → Mixer tab also opens and closes it. The classic layout keeps the floating panel.

### Length and position editing in the staff (Labs staff view)
- The Staff tab now takes the same commands as the piano roll for the selected notes: **length ×2/½** (Ctrl+] · Ctrl+[), **dot** (.), **split** (Alt+S, at the edit cursor), **join** (Alt+G), **paste** (Ctrl+V, at the edit cursor), **paste in place** (Ctrl+Shift+V), **duplicate** (Ctrl+D) and **select before/after cursor** (Shift+Home · Shift+End).
- The length field in the status bar can be edited in the staff too.
- When a lengthened or pasted note cuts or removes a later note you get the same notice as in the piano roll, with "including N hidden notes" when some of them are too short to be drawn on the staff.
- A tie (&) across a rest now lengthens the first note, as in the piano roll.
- A group copied from several tracks is not pasted in the staff; you are told to paste it in the piano roll or tab. Select tracks and recording are still not available in the staff.
- The staff uses the same calculation functions as the piano roll, so the piano roll behaves as before.

### Note entry in the staff (Labs staff view)
- Turn on **Note entry** (Alt+W) in the staff header to enter notes one at a time at the edit cursor. Digits 1-8 pick the length (same table as MIDI step input); a note-name key **A-G** enters a note and moves the cursor on. The octave is the one nearest the note just entered, and the key signature is followed.
- 0 rest, + lengthen the note just entered, ↑↓ semitone · Shift+↑↓ octave (on the note just entered), ←→ move the cursor only, Backspace·Ctrl+Z undo one step (the cursor goes back too), Esc to finish.
- Dot (.) and Ctrl+] · Ctrl+[ change only the next note's length. The note just entered gets a dashed box.
- With note entry on, MIDI keys enter at the cursor like piano-roll step input, and chords are spread over the next tracks.
- Entering over an existing note overwrites it without pushing later notes; cut or removed notes are reported. Lengths stay exact fractions.
- It cannot be on together with Re-enter pitches, and turns off when playback starts.

### Staff input pad (Labs staff view)
- During note entry and pitch re-entry an **input pad** appears under the staff: length buttons and dot, rest · + · ⌫ · ←→ · ♯♭ · 8va 8vb, and a two-octave on-screen keyboard.
- It is on from the start on touch and pen devices; with a mouse turn it on with **Input pad** in the staff header (remembered on this device).
- Each button does the same as its key, and the on-screen keyboard enters the pressed pitch as is, like one MIDI key. The keyboard follows the note just entered.
- There is no text field, so Apple Pencil handwriting does not pop up. Height and scrolling still need checking on real iPad and Galaxy devices.

## 1.1.0-beta.6 (2026-12-06)

The sixth beta of 1.1. It is released only on the beta page (beta.binote.pages.dev).

### 1/128 grid for PC game songs (Labs)
- In PC Mabinogi songs, whose shortest length is l128, the grid list gets **1/96 and 1/128**, and **128** appears as a new note length. Grid ½ (Shift+[) also goes from 1/64 down to 1/128.
- The **Snap selected notes to grid** window also offers 1/96 and 1/128 for PC songs. With a strength below 100, notes are no longer re-rounded to a coarser cell than the one you picked.
- Mobile songs still stop at 1/64. When you switch a PC song to mobile, 1/128 goes back to 1/64 and 1/96 to 1/48.
- Key settings get Grid 1/96 and Grid 1/128 commands (no default key). In mobile songs they do nothing.

### Compare versions, listen to an old version, take a track, undo history (Labs)
- Pick a version in Versions and press **Compare** to see, per track, changed or same, the note count, the game character count (version → now) and the bars whose notes differ. Press a row to go to that bar.
- **Listen to this version**: plays it from the edit cursor without restoring it. Closing the window stops it.
- **Overlay on roll**: shows that version's notes of the selected track as dashed outlines on the piano roll. Turn it off with Labs → Versions & templates ▸ → Hide version overlay.
- **Take this track**: replaces just one changed track with the version's one (one undo step). Work memos, comments, mute and solo stay as they are now, and made-tool marks such as arpeggio are removed so the notes come in as plain notes. Locked tracks and tracks not in the current song are not taken.
- The Versions window now has an **Undo history** at the bottom. It lists the edits since opening; press a row to go right after that edit.

### Duplicate section, marker list and go to bar (Labs)
- Labs → Select & fix ▸ → **Duplicate section…**: inserts a bar range once more with all tracks, tempo and time signature, 1 to 8 times, right after it or before a chosen bar, and pushes the rest back. It previews the notes coming in, the notes pushed back and each track's character count, and one undo step reverts it. Structure markers come along if you choose; work memos and made-tool marks are not duplicated.
- Labs → Select & fix ▸ → **Marker list**: a floating panel listing structure markers by position, name and time. Press a row to go there; the buttons at the end of a row set the loop range up to the next marker or open the duplicate window.
- New **Go to bar** (Ctrl+G) and **Previous marker / Next marker** (Ctrl+Shift+←/→ in the BiNote key layout).

### Play picked notes only, volume scatter, extend to next note (Labs)
- Labs → Select & fix ▸ → **Play picked notes only**: plays just the picked notes, from the first to the end of the last. With nothing picked it plays the current track's notes inside the loop. The song, mute and solo stay as they are.
- The Volume (bulk) window has a new **Scatter** mode. It moves each sound's v within ±1-3 steps and previews the game character count. **Reshuffle** picks another result.
- Labs → Techniques & ornaments ▸ → **Extend to next note**: extends the picked notes up to the start of the next note in the same track (the opposite of Cut short). It is kept as a made-tool record, so Restore original reverts it.

### Per-track listening volume and Move to v (Labs)
- Labs → Record ▸ → **Listening volume**: a floating panel with a fader per track (-30 dB to +6 dB) applied only when listening in the app. Moving it during playback is heard right away. It never touches the song, MML, song check or WAV export, and it is saved in the project file (.mme).
- While any fader is in use the status bar shows **Listening volume on**. **Game-like listening** turns them all off for a while.
- **Move to v**: bakes the fader into that track's v by the game's volume law and returns the fader to 0. It first shows the target and actual average dB and how many sounds stop at the v limit, and one undo step reverts it.

### Trim original: overlay lanes, volume, bake current song, bake-time fixes (Labs)
- Choose a **Lane** (1, 2, 3) per piece to bake lanes 2 and 3 on top of lane 1, for vocals over a backing or two songs stacked. The result is still one .wav, and video follow and waveform boundaries use lane 1 only.
- Set piece and lane volume (0 dB to -30 dB), per-lane **Cut lows, Cut highs, Cut center**, and **Normalize** (-1 dBFS) for the result. Fixes are applied once while baking and never to your song's playback. Overlay lanes are added without clipping and then normalized.
- **▶ Overlap** plays 4 seconds from a piece's spot with all lanes mixed.
- **Bake current song**: bakes the current song to WAV and adds it as a source, on lane 2 if there are already pieces. Use it to lay down a finished backing and keep working with that track muted.
- Lanes, volumes and fixes are kept in the .wav piece list chunk (version 2) and come back when reopened. Lists without them are still written as version 1.

### rc versions are marked as beta too
- From 1.1.0 on, rc (release candidate) versions also go on the beta page. So a version ending in -rc.N, such as 1.1.0-rc.1, now looks like a beta: "Beta" in the installed app name and window title, the BETA icon, the beta notice and problem report link at the top of the start screen, and the "Go back to the main page" link in About BiNote.
- Labs also starts on, as in the beta. If you turned it off yourself in Settings → Labs, it stays off.
- Songs and storage don't change. The beta page has its own address, so its storage stays separate from the stable page as before.

### Added to Labs
- **Folding the side panes in the new layout**: the × in a side pane header is now an arrow. Fold the track list with ‹ and the inspector with ›. A folded pane comes back from the arrow right beside where it was, at the start (track list ›) or end (inspector ‹) of the toolbar. The two pane buttons in the top bar are gone. The Alt+[ and Alt+] shortcuts stay.
- **Filling the space under the inspector**: with no notes selected, the "Selected notes" spot shows a song summary (title, length and bars, tempo range, meter and key, scores, tracks and notes, tracks over the limit). Below it, song checks are grouped one line per kind ("name count ⌄"); open a line to list its places and click one to go there. Track text checks (the "Checks n" in the editor header) are counted too. When there are work memos, a memo group appears: click to go there, double-click to open the memo. The checks and memo groups start folded and remember their state on this device.
- **Recording backdrop (background image)**: The Record roll window gets a **Backdrop** section. The image you pick with **Choose image…** (or drop on the window) fills the video background, and the piano roll is drawn on top.
  - Choose **Darken** (0-80%, 45% at first), **Blur** (off, soft, strong), **Keep** (top, middle, bottom) and **Slow zoom** (up to 1.06× over the recording), and check them in the one-frame preview.
  - The video fades in over the first 0.4 seconds and fades out over the last second of the sound tail. All movement follows the recording clock.
  - The image stays on this device (it is saved again with the long side reduced to 2560, which drops data such as the shooting location). The song file (.mme) keeps only the image name and the settings, and nothing goes into the MML. Opened on another device, it asks you to choose the image again.
  - If a background video is open, the video wins and the image is not used. Not available for tab recordings yet. PNG, JPEG or WebP, up to 30 MB. The song is not changed.
- **Recording backdrop (visualizer)**: In the Backdrop section, **Visualizer** adds one of the six shapes of the MOBICAT progress bar (Wave, Clear wave, Bars, Mirror bars, Recorded waveform, Light band) to the video. It moves with the loudness of the recorded sound (including the reference audio if you add it).
  - **Placement**: Progress strip (default) sits on the edge of the video (bottom for a horizontal roll, top for a vertical one) and also works as a progress bar. Wide puts a large wave behind the bottom of the roll (Wave only).
  - **Strength**: Subtle or Strong. The default is no visualizer, so the video stays as before unless you pick one.
  - Works without a background image and together with a background video. Movement follows the recording clock, and the size scales with the video size (values not yet measured).
- **Pick bars in Record roll**: The Record roll range gets **Pick bars**. Type the first and last bar in two number fields without closing the window and drawing a loop on the roll.
  - Recording runs to the end of the last bar. The fields start at the loop range if there is one, otherwise from the bar at the playhead (or the cursor when stopped) to the last bar of the song. With a pickup bar you can start from bar 0.
  - A reversed range is read the other way round, and a last bar past the song end is lowered to the last bar of the song. If the first bar is past the song end, the start button is disabled with the reason. The bars are remembered for this song while the app is open, and the loop range on the roll is not changed.
  - **Add 1 second before the start** (off by default) records the first frame silently for one second before it moves, for joining videos.
  - When the range ends mid-song and reference audio is included, the reference in the video fades out over 0.3 seconds up to the range end. What you hear and the song are not changed. The file name gets "bars12-24".

### Changing instruments without right-click
- In the new layout's track list, click the instrument name in a score header to pick an instrument right away. Until now it could only be changed from the right-click (or ⋯) menu.
- In the classic layout's track list (side dock), the instrument on each track row can be picked directly too. Picking the score's instrument makes the track follow the score again.

### Piano roll layer buttons back on the toolbar
- The **Selected track | Score | All** buttons are back on the piano roll toolbar. On screens 1700px wide or narrower they were only in the ⋯ menu. Now they show whenever the toolbar has room, and move to the ⋯ menu only when it really runs out (after the side/stack switch has moved first). Same in the classic and new layouts.

### Changes
- **Fixed track names on a grand staff (piano and others) in the staff view not lining up with the staff their track is drawn on.** With track colors on, track names are written in the left column, but only the first track was placed at the upper staff and all the others were stacked above the lower staff. Names of tracks drawn on the upper staff ended up at the lower staff, and with many tracks the names ran into the bass clef.
  - When a song splits the staves by track, each name now sits above the staff that track is drawn on (higher tracks first). When it splits each note at middle C, tracks span both staves, so all names go above the upper staff.
  - When there are several names, the staff gets that much room above it so names never overlap the lines or the clef. Lower-staff names sit to the right of the brace, and names too long for the column are shortened in the middle.
  - Songs and exported MML do not change.

### Labs
- **Score color tones**: in songs with two or more scores, each score gets its own color tone. Score 1 keeps today's 6 colors (base), score 2 is light, score 3 is deep, score 4 is in-between (a hue between two neighboring colors), and it repeats from the fifth score. Tracks inside one score are still told apart by the 6 colors.
  - Songs with one score look exactly as before.
  - Each score starts its colors one step later, so in songs with one track per part the melodies also get different colors.
  - New tracks, new scores, duplicated tracks, imported songs (MIDI, MusicXML, MML text, 3MLE, MabiIcco) and added songs get these colors. If an added song uses a tone this song already uses, it moves to an unused tone.
  - The color is saved on the track as before, so moving or reordering tracks keeps it. Track colors you picked yourself always stay.
  - Existing songs stay as they are when opened. **Labs → Select & fix ▸ Color by score** recolors them at once, and **Recolor with 6 colors** goes back (one undo).
  - **Track list**: a score color stripe on the left of each score row and its track rows, and a color dot before the score name. Click the dot to pick that score's tone (base, light, deep, in-between). The score row menu also has **Score color tone…**.
  - All colors keep at least 3:1 contrast with the background in light and dark themes and Calm view. That is why the light tone in the light theme is a softer, less saturated color rather than a very pale one.
  - **Hue per score** in Settings → Track colors now uses the same 24 colors. Before, scores from about the fourth one mixed with their neighbors.
  - Turning Labs off removes the new color rule and the dots and stripes; colors already applied stay. Opened in 1.0.x, the saved colors show as they are (without the theme pair).

### Fixes
- **Making an arpeggio (up, down or up-down) in the tab view reversed the order on chords where a higher string held a lower note than a lower string.** For example, with string 1 open (E4) and string 2 at fret 8 (G4) played together, Up played string 1 before string 2, because the order was always set by pitch. This is fixed.
  - An arpeggio opened from the tab view now follows **string order**: Up goes from the bottom string (the 6th string side) to the top, Down the other way. Spread, roll and cycle all work this way.
  - A note under the order field in the window says it follows string order.
  - An arpeggio opened from the piano roll still uses pitch order. Random and arpeggios already made are not changed.

## 1.1.0-beta.5 (2026-12-05)

The fifth beta of 1.1. It is released only on the beta page (beta.binote.pages.dev).

### The screen follows the shared UI standard
- **Dialogs**: every dialog now has the same look: rounder corners (16), a soft shadow, and Cancel then the main action at the bottom right (buttons at least 80 wide). Dialogs that had no main button (Transpose, Adjust volume and others) now fill the apply button with the accent color.
- **Buttons**: four kinds: normal, main action, text only and icon. Corners 8, a light background on hover, and an accent focus ring when you move with the keyboard. The text on the main button is white or dark, chosen for the accent color you picked.
- **Segmented switches**: switches such as Piano roll / Tab / Staff and Horizontal / Vertical show the chosen part as a dark gray surface instead of the accent color. The volume lane Brush / Line and the length buttons of the tab number input work the same way. On/off buttons (original loudness guide, tab Chord / Select) keep the accent color, with the text color chosen to match it.
- **Text**: sizes are reduced to 7 steps (11, 12, 13, 15, 18, 22, 28). Body text is 13 on PC and 14 on iPad and phones. Only three weights are used (400, 500, 600).
- **Icons**: lines are a little thinner (1.5).
- **Fonts per language**: the Japanese screen uses Pretendard JP, Traditional Chinese Noto Sans TC, and Simplified Chinese Noto Sans SC. They are downloaded only when you pick that language, and only the pieces holding characters on screen (install size is unchanged). Before the first download or when offline, device fonts are used as before; pieces downloaded once also show offline. Korean and English stay on Pretendard GOV.
- BiNote's default colors (light and dark) and accent colors are unchanged.

### Top bar on narrow screens
- When the top bar does not fit on one line, it folds step by step by measuring the actual width, not by device type: (1) master volume and the tempo readout move into the play options (⏲) panel, (2) the BINOTE name becomes the app icon, (3) if it still does not fit, the five menus plus Help and Settings fold into one Menu (☰) button, (4) at phone width only the Menu button, Play, Stop and the time stay.
- Undo, Redo, To start, Play, Stop and Loop stay up to step (3).
- Fixed the Horizontal / Vertical switch at the right end of the toolbar being pushed off screen on iPad in landscape. When the toolbar overflows, the switch moves into the ⋯ menu, and the ⋯ menu always stays visible at the right end.

### Export MML button in the top bar
- An **Export MML** button now sits at the right of the top bar (left of Help). It opens the same window as File → Export MML and is greyed out when no song is open.
- It is the only accent-filled button on screen, so the Play button no longer has a fill: it is a little larger and turns accent-coloured only while playing.
- On a narrow top bar it drops its label at step (1) and keeps the icon, and it stays when the menus fold. On a phone it moves into the menu (☰).

### Shortcuts
- **Ctrl+comma** (Cmd+comma on Mac): opens Settings.
- **F1**: opens the guidebook.
- On devices where the browser takes these keys first they may not work; use the menus instead. You can change the keys in Settings → Shortcuts.

### Adding tracks and scores is easier to find
- **`+` button at the end of the track strip**: with the panel below the roll (the PC default), a `+` now sits right after the last track button. Click it to choose **Add track** or **Add score…**.
- **Structure list**: the faint `+ Track · + Score` text links are now real buttons. Each open score has a `+ Track` button below its last track, and `+ Score` sits at the end of the list. On iPad and phones they are finger-sized (44px).
- **Track menu (⋯, right-click, long press)**: track rows gain **Add track below**; score rows gain **Add track to this score** and **Add score…**.
- **Song menu**: Add track and Add score moved out of the Tracks & scores ▸ submenu to the top level, right below Song info. Tracks & scores ▸ keeps Split / merge tracks.
- **Full score**: if the score you add a track to already holds its limit (music box and gramophone 3, others 6), BiNote asks "Add a new score?" instead of blocking. **Add new score** adds a score with the same instrument and one empty track; **Add anyway** pushes the extra track to the next score as before.
- **Shortcuts**: Add track and Add score are now commands. They have no default key; you can set one in Shortcuts (Ctrl+/).

### Renamed
- View → **Panels & pads ▸** is split into **Panels ▸** (Note list) and **Input pads ▸** (MML keypad, Tab fret pad).
- The fret pad now has one name everywhere: **Tab fret pad** (it was also called Fret pad). It works the same.

### Guidebook
- A new first chapter, **0. Quick guide**: new score → enter notes → listen → change instrument → add tracks and scores → save → export as MML.
- Added a **Find by what you want to do** table and a short **glossary** (score, track, score book, sound pack, MML@).
- Split the long Track panel items in chapter 3, added two FAQ entries ("Where do I add tracks and scores?", "It looks complicated. Where do I start?"), and updated the version note in the header to 1.1.

### Changes
- **Picking notes struck at the same time on two tracks of the same player (for example the melody and chord 1) put a trill only on the track with the highest note.** This is fixed: each ticked line now gets its own trill, counted from its own main note (the same fix as for grace notes in 1.0.2).
  - To trill one line only, untick the others. Unticked notes stay as they are.
  - Bend, slide and tremolo already worked per line and are unchanged.
- **Mabinogi PC songs now allow lengths down to l128.** Before, PC songs were held to l64 like mobile, so editing a PC song with l128 in it could be blocked ("the game cannot play notes or rests shorter than a 1/64 note…") or show short notes in the song check. PC songs now treat l128 (and l128.) as writable, and the blocked-edit message says 1/128. Mobile songs still stop at l64 (l96 and shorter error in the game).
  - The PC l128 limit comes from a public guide and player reports and has not been measured in the game yet. The grid and new-note length lists do not offer 1/128 yet, so enter l128 in the MML text.
- **The instrument picker in the MML@ paste window showed only 9 instruments, leaving out folk guitar, harmonica, cat harmonica, gramophone, bass drum and cymbal.** Add score and the structure list already offered them. This is fixed.
  - Both the default instrument and the per-score instrument in the paste window now list all 15 instruments.
  - These instrument names in a header line above the text (for example `Harmonica`, `Folk guitar`) are now recognized too.
  - The pasted MML text and exported MML are unchanged.

### Same as 1.0.2
- **? menu → About BiNote now has an "Open the beta page" link.** It opens the beta page (beta.binote.pages.dev), where you can try new features early, in a new tab. The song you are editing stays as it is.
  - The beta can be unstable. Songs and soundpacks are stored separately from the main page and do not show up on the beta, so to move a song, save it as a project (.mme) file and open it on the beta.
  - On the beta page, the same spot shows a "Go back to the main page" link.
  - Songs and exported MML are unchanged.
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

### Added to Labs
- **New layout**: choose it in Labs → **Layout ▸** → **New layout** (the classic layout is the default). Only positions change, so switching keeps the song, selection, playback and scroll. The choice is stored on this device; the song and .mme file do not change.
  - **Track list on the left**: every score expanded, each row with colour dot, name, M, S and a character bar (red with ⚠ when over). Drag to reorder, right-click (long press) menu and Ctrl+click work as in the structure list. Add with **+** in the pane header, the + on a score row, or **+ Track · + Score** at the end. While the pane is docked the track strip under the roll hides. Drag the edge to resize (200-360), double-click to reset to 240.
  - **Inspector on the right**: the selected track (name, instrument, sound pack, polyphony, characters, checks) and selected notes (pitch, position, length, volume v). Starts closed; open it with the button at the right end of the top bar. The volume slider does the same as the toolbar's selected-note v, applied once on release and undone in one step. Locked tracks can't be edited.
  - **Number panel in the top bar**: bar.beat.cell · time · tempo · meter · key. The third number is the grid cell inside the beat, with + when off the grid. Shows the playhead while playing, otherwise the edit cursor. Click tempo, meter or key to open that window. The meter picker moves from the toolbar to the panel, the Piano roll · Tab · Staff switch moves to the top bar, and only the roll's own zoom buttons remain. Master volume is in the play options (⏲) popover.
  - **Bottom pane**: a header with [MML | List] tabs, the selected track, note and source character counts, export character count and a fold button. The List tab is the note list. Folding leaves only the header. The character count moves from the status bar to this header. In the new layout the editor is always under the roll, so "panel on the right" and side-by-side are unavailable (your saved choice is kept).
  - **Screen width**: measured from the app width (a larger UI scale moves to a narrower step). From 1280 the track list is docked and the inspector docks when opened; 900-1279 the inspector floats over the roll; 600-899 (iPad portrait) both float and the track strip shows. Floating panes close on an outside tap or Esc and stay open while you pick tracks. Phones keep today's screen. Docked panes float instead when the roll would get narrower than 560.
  - **Top bar folding**: key → meter → tempo in the number panel, the export label, the view switch (back to the toolbar), the BINOTE name, then the menus.
  - **Shortcuts**: track list Alt+[, inspector Alt+], fold bottom pane Alt+\. Also in Labs → Layout ▸ and the command search, and changeable in Keyboard settings. Panes don't open or close while recording the roll.
- **Command search**: open it with **Ctrl+K** (Cmd+K on Mac), the magnifier button on the top bar, or **?** → **Command search…**. Find any menu command by name and run it with Enter or a tap.
  - Each row shows its menu place (for example Song › Tempo) and shortcut. Commands you can't use right now are grayed out.
  - Names in all five languages work. Words separated by spaces also match the menu place.
  - Running a command is the same as clicking the menu; a song change is one undo step.
  - Without a keyboard (iPad, phone) use the magnifier button or the ? menu. With Labs off the button is hidden and Ctrl+K goes to the browser.
- **Note row**: a thin row showing only work notes appears just above the bar number row in the piano roll and tab. Turn it on or off with Labs → **Work notes ▸** → **Note row**; it is on at first.
  - While it is on, work notes show only in the note row instead of the event rows (tempo, meter, markers). Notes are no longer hidden in songs with many tempo changes, and they stay visible even with the event rows turned off. Turn it off to show notes in the event rows as before.
  - A single-spot note shows a flag (✎) and its text, a range note shows a band over its range, and finished notes (✓) are dimmed. Text that runs into the next note is cut with an ellipsis (…), and hovering the mouse shows it in full.
  - Click a note to open the edit dialog, drag it to move it, and double-click an empty spot (long-press with touch or pen) to add a note there. In the vertical roll it is a column to the left of the bar number row.
  - The row keeps the same height, so with it on the view does not jump up and down even in songs without notes. Songs and the .mme format do not change.
  - Work notes, Add note and Note row in the Labs menu are now grouped under a **Work notes ▸** submenu.
- **Trim original: piece boundaries and source names on the waveform strip**: when the original is a .wav baked with Trim original, the waveform strip in the piano roll and tab shows piece boundary lines and source names. Rests show as a faint area. Click a name to open Trim original with that piece selected. The rest of the strip (drag to move the original, drag bar lines, click to jump) works as before.
- **Trim original: Show video follows the pieces**: when a baked original has pieces from a video, **Show video** appears on the original bar and the tap tempo bar and shows the matching spot of the source video without re-encoding it. Audio pieces and rests show "no picture".
  - The video for the next join is prepared 1.5 seconds ahead to reduce the stutter at joins (in PiP only one video is moved, so the stutter can be a little longer).
  - After a reload or next time you open it, the source videos are not there, so pick them again with **Pick videos…** in the video window. Only videos whose name and length match are used.
  - The piece list in the baked .wav now marks video sources. For .wav files baked in 1.1.0-beta.4, the file extension of the source name is used.
- **Song versions (snapshots)**: in Labs → Versions & templates ▸ → **Versions…**, keep the current song under a name and bring that version back later. Handy before big changes such as shortening or merging chords.
  - The list is saved inside the .mme file (outside the song) and in autosave. Undo does not roll the list back, and it travels with the file to other devices. Opening and saving in 1.0.x keeps the list too.
  - **Restore this version** is one undo step, and the song just before restoring is kept as an automatic version ("Before restoring …"). Mute, solo and the view stay as they are now. You are told first if the version is for another game, and asked once more if some tracks are locked.
  - Up to 20 named versions and 5 automatic ones (oldest deleted first). When you save to 3MLE, MabiIcco or MIDI while there are versions, you are reminded once per song to save as .mme too.
- **Templates (song, track)**: open them with Labs → Versions & templates ▸ → **New from template…** and **Track templates…**.
  - A song template holds scores, instruments and tab tunings, track names, colors, roles and track instruments, the opening tempo, meter and key, and the game (no notes). Structure markers are optional. Built-in templates: solo and ensembles of 2-4.
  - A track template holds one track's name, color, role and instrument, and is added to the score of the selected track (one undo step). On scores that can't change instruments per track, such as the music box, it is added without the instrument.
  - Templates live in this browser. Browser storage can be cleared, so keep them with **Export file**. A template file (.mme) always opens as a new untitled song, so saving never overwrites the template file. A normal .mme can also become a template with **Import file…**.
- **Bend**: Labs → Techniques & ornaments ▸ → **Bend…**. Joins the selected notes (in the tab, the chord at the cursor if nothing is selected) with semitone steps and & to imitate a guitar bend. The game has no pitch bend, but notes of different pitch joined with & change pitch without being played again, so fast bends sound quite convincing.
  - Shapes: bend up, bend and release, pre-bend and release. Width: half step, full step (default), 1½, 2.
  - Choose whether the selected note is the bent pitch (default; by ear or from MIDI) or the pre-bend pitch (fretted pitch from tab).
  - Speed Fast, Normal and Slow step at the game length nearest to about 30, 60 and 120 ms at the tempo there; you can also set the step length (l64-l8). Late bends (hold, then bend) and the release point (1/2, 1/3, 2/3 or a length) can be set.
  - Crossing a timbre boundary keeps the tie by default and warns in the preview (or skip that note). The window shows the added character count.
  - In the tab the chain is written in one box at the pre-bend fret as `7b9`, `7b9r7` or `7pb9r7`. A chain whose steps were edited by hand shows as a slide again.
  - Restore original and Edit again in the Edit menu work. Older versions that don't know this record drop only the record and open the notes as normal notes. Output (MML, 3MLE, .mmi, MIDI) is a plain & chain.
  - Bends narrower than a semitone and volume changes during a bend are not possible in the game. Slow bends sound like steps, close to a slide.
- **Trill window shapes**: "From below" and "Up and back" among the slur shapes moved to the Bend tool and are hidden for new use. Old records can still be edited again.
- **Comments become work notes**: `/* */` comments in the MML box become work notes of their track. When you open a song with Labs on, every comment is moved over to a note once (the text does not change by a single character), and after that the note is the original.
  - Editing a note or ticking it done in the work note list or the edit window also changes the comment in the text. A finished note is written as `[x]` at the start of the comment (e.g. `/* [x] bar 17 volume */`). Deleting the note deletes the comment.
  - Writing, editing or deleting a comment in the MML box updates the notes in the same undo step. Several pasted comments each become a note.
  - Typing `/*` in the MML box adds `*/` right after it, so the notes after it are not silenced. **Ctrl+/** (inside the MML box) wraps or unwraps the selected text in a comment.
  - Notes that come from comments show the track name and a track-color dot in the list, and a track-color dot on the note row. They are saved as comments in 3MLE (.mml) files and left out of the text for the game. They are not dragged: move the comment in the MML box instead.
  - If the track is deleted, its notes stay as song notes. If you reopen a .mme whose comments were edited in an older version that does not know notes, the comments are rewritten from the notes.
  - Empty comments (`/**/`) and unclosed comments are not moved to notes. If a track does not move over cleanly, it is left as it is and you are told.

### Labs polish
- **Grand staff split by track (Staff)**: on the grand staff for piano, harp, music box and gramophone, when one score has two or more tracks, each track now goes to the upper or lower staff instead of splitting every note at middle C (o4c). A song written with left and right hands on separate tracks shows the left hand on the lower staff and the right hand on the upper staff.
  - A track goes to the upper staff if the middle value of its pitches is middle C or higher, otherwise to the lower staff. Its notes stay on that staff with ledger lines even when they cross middle C.
  - Voices are decided bar by bar. If the tracks on a staff all have the same rhythm in a bar, they are drawn as one line of chords; otherwise the highest track is the stem-up voice and the rest are the stem-down voice. One track's melody no longer jumps between voices inside a bar.
  - Dynamics are counted per track. When notes of two tracks with different v alternate, the marks no longer flip between mp and mf; a mark appears only where a track's v changes. Each staff writes the dynamics of its own tracks.
  - With only one track, when all tracks fall on one staff, or when a track has more than a quarter of its notes six or more ledger lines away, notes are split at middle C as before.
  - Only the drawing changes; songs and the .mme format stay the same.

### New start screen (Labs)
- The first screen you see with no song is now one column. At the top: "BiNote, an MML editor for Mabinogi Mobile" and three start buttons, **New score** · **Open** · **Recent work**. Only New score uses the main-action color. On phones the three buttons stack.
- **Open** opens the file picker right away. While Labs is on, the picker also lets you choose MusicXML (.musicxml, .mxl, .xml) (the Open score menu item too).
- **Recent work** scrolls down to the recent work list, flashes it once and puts focus on the first Restore. With reduced motion, it shows a still outline instead and clears it on your next press. With no recent work, the button is dimmed.
- **What you can open** lists files (.mme, 3MLE .mml, MabiIcco .mmi, MIDI) and MML@ text copied from the game (with a Paste MML@ link); the **Labs** card lists MusicXML and audio (with a Transcribe from audio link).
- With no sound pack, a **Sound** card shows two big buttons, **Get basic sound** · **Add sound pack**.
- Links row: **Quick guide | Guide | About BiNote**. Quick guide jumps to chapter 0 of the guide.
- In the beta, the title at the top reads "BiNote, an MML editor for Mabinogi Mobile / Beta | version", with a short note in small text below about new features and stability and a GitHub issues link. The old beta notice box is gone; the bottom line shows the build number and Report a problem.
- In the recent work list (also in the Restore recent work dialog), Restore is a normal button, Remove is a text button, and "Open in another tab" is shown in dim text instead of red.
- With Labs off, the previous first screen stays as it was.

## 1.1.0-beta.4 (2026-12-04)

The fourth beta of 1.1. It is released only on the beta page (beta.binote.pages.dev).

### Added to Labs
- **Selecting notes in the Staff tab**: the Staff tab goes from view-only to an editor where you can select notes. Note positions and lengths are not changed.
  - Click a note to select it. Shift (or Ctrl)+click adds or removes, and dragging from an empty spot with a mouse or pen selects the notes in the rectangle. With a finger, turn on **Add to selection** in the header and tap. You select within one track at a time.
  - ←→ selects the previous or next note and ↑↓ moves by a semitone. Select all, Copy, Cut, Delete, octave, v and slur (&) work on selected notes, and the Transpose, Bulk volume and Fit to key dialogs open with the "selected notes" scope.
  - Paste, duplicate, length changes, split, join and the grace, trill, arpeggio and slide dialogs are used in the piano roll or tab. The length field in the status bar is read-only in the Staff tab.
  - **What changes**: a single click on a note in the Staff tab now selects it instead of going to the piano roll. Use the **Open in piano roll** button next to the selected note or a double click to go there. To keep the old behavior, set **Tapping a note** in the header to **Goes to piano roll** (saved on this device).
  - The selection is carried over between the Staff tab and the piano roll or tab. The Staff view pane above the editor shows the notes selected below with the same box.
- **Re-enter pitches (Staff tab)**: turn on **Re-enter pitches** (Alt+E) in the header to keep the rhythm, v and & and change only the pitches, one after another.
  - Pressing a note-name key A-G turns the marked note into that note in the octave closest to the current pitch of the note before it and moves to the next note. Note names always follow the bar's key signature (F in G major is F#). Fix accidentals with ↑↓ and octaves with Shift+↑↓.
  - A MIDI key enters its pitch as is (keys pressed together use only the highest; v is unchanged).
  - Notes tied at the same pitch with & change together; & between different pitches (slurs) changes note by note. Rests and notes too short to draw are skipped.
  - ←→ skips without changing, clicking a note starts there, Ctrl+Z undoes one note, Esc finishes. It cannot be turned on for a percussion staff or during playback, and starting playback turns it off.
- **Trim original**: open it with Labs → Import & export ▸ → **Trim original…**, or **Trim…** on the original bar. Pick the parts and order from one or more original files and bake them into one .wav that becomes the original, so you can follow an arrangement without the interlude, or a mashup of several songs, while it plays.
  - Set each piece's start and end (drag a handle, press **Start here** / **End here** while listening, or type in 0.01 s steps), and reorder, duplicate, delete, add rests and listen to each join. Pieces from the current original show bar lines and the handles snap to them.
  - Pieces are butted together with a 10 ms fade at both ends, so the result is exactly as long as the pieces added up.
  - Baking makes it the original right away; save it as a 16-bit .wav on the finished screen. If the first piece comes from the current original, the offset moves so the bars you already wrote still line up.
  - The piece list is written inside the baked .wav; open that .wav as the original and press Trim to get the list back.
  - Dropping two or more audio or video files at once asks whether to join them in this window (with Labs off, only the first file opens as before).
  - Limits: on a PC 30 minutes per source and 30 minutes of result; on iPad and phones 10 minutes each; 6 sources and 24 rows (values before device testing). Video files are used for their sound only. The song and the .mme format are unchanged.
- **Record roll**: Labs → Record ▸ → **Record roll…** plays the piano roll (or tab) area you are viewing and records just that area to a video file (MP4, or WebM if MP4 isn't available). No menus, cursor or selection marks, at a fixed size (1280x720, 1920x1080, portrait too), on the loop range or the whole song, starting and stopping by itself.
  - Reference audio can go in, and a background video picture is recorded under the roll.
  - The picture and sound in the video are lined up by one clock: the time of the sound going into the file. The video comes out the same whatever the screen sync offset is, and even with a slow output such as Bluetooth.
  - While recording, the screen (playhead and background video) follows the same clock as the video. With a slow output such as Bluetooth the screen may look slightly ahead of the sound you hear; the record window says so. After recording, the screen goes back to following the sound you hear.
  - During the 1.5-second sound tail after the range, the playhead stays at the end of the range.
  - If the audio stops for more than 2 seconds while recording, the part up to then is kept and you are told.
  - The tab is recorded by copying the screen picture, so sharpness follows the screen size. The staff view is not recorded.
  - It takes as long as the song and records at 1x, once, without the metronome. Switching tabs keeps only the part up to then.
  - For PC Chrome and Edge. Hidden on iPad until checked on a device. The song is not changed.
- **Tap to sync**: Open it with **Tap to sync…** next to Settings → Playback → Display sync. Press Space (or the big button) along with 12 clicks and it works out the correction so the playhead matches the sound. It replaces guessing "about 100-300 ms" when the browser doesn't know the full delay, such as with Bluetooth earphones.
  - The first 4 taps are dropped while you find the beat, and the median of the rest is used. If your taps are uneven it asks you to try again and does not apply.
  - It then repeats the click with a blinking dot at the new value: fine-tune in 10 ms steps until they blink together and press **Apply**. Cancel keeps the old value.
  - As before, there is one value per browser (device). If the output changes while a correction is set, for example when a headset connects or disconnects, a hint asks you to sync again.
  - The playhead, MIDI keyboard recording, metronome, tap tempo and background video all use this value. The song is not changed, and turning off Labs keeps the number field and its value.
- **Fermata / breath mark**: Labs → Tempo ▸ → **Fermata / breath mark…**. Lowers the tempo only while the selected notes (or the note under the cursor) sound, so they ring longer while note lengths and later bar positions stay the same. One undo reverts it.
  - **Fermata**: 1.25, 1.5 or 2 times (or 1.1-4). Every tempo in the range is divided by the factor, and the original tempo comes back at the end.
  - **Breath mark**: slows only a short slice (l16) just before the end, so the next note comes 0.15, 0.25 or 0.4 seconds later (or the time you type). If that is not enough, the slice widens to l8, then l4.
  - Before you apply, the window shows the tempo changes, the seconds added and the actual factor, whether the game tempo range (t32) stops it, scores it cannot write into, and the character count per track. It also notes that tempo applies to the whole song, so other tracks sounding there slow down too.
- **Tempo list**: Labs → Tempo ▸ → **Tempo list**. A table of every tempo in the song that stays open (bar:beat, value, % from the previous one, time), where you edit or delete values, change several rows by ±BPM or %, or delete them together. It marks tempos out of range, sudden changes, same values and tempos in the middle of a note, and has Remove same values (tempos that would change the game length are kept), Add tempo at cursor and Loop range only. It follows undo and other edits, and each edit is one undo.
- **Pen input (Apple Pencil, S Pen)**: When a pen touches the screen, "Pen mode" turns on. In the piano roll and tab, the pen edits as before, and fingers only move the view (one finger) and zoom (two fingers). Tapping with a finger does nothing, so a brushing palm or little finger does not add notes.
  - Touches while the pen is down or just lifted (0.3 seconds) are treated as a palm and ignored.
  - Hovering the pen shows the tab cell it would press and the volume lane value, like a mouse (on devices that support hover).
  - Press "Pen mode" in the status bar to turn it off; it turns on again when the pen touches. Choose "Edit like the pen" under Settings → Labs "When using a pen, fingers" to keep only palm rejection.
  - Apple Pencil squeeze, double-tap and barrel roll, and the S Pen side button, send no signal to web apps and are not used (checked on devices).
- **Pen signal check**: At the bottom of Settings → Labs, a box shows the signals Apple Pencil or S Pen sends on this device (hover, side button, pressure, palm touches, cancel). Press [Copy signals] and send the text; it is used to tune pen input for each device. The song is not changed.
- **Modern minimal colors**: you can pick the neutral gray colors of the shared screen standard used by MOBICAT, BiNote and Basic Scriptor. With Labs on, Settings → Display gets a **Color set** row where you choose BiNote default or Modern minimal.
  - The theme (system, light, dark) and your accent color still apply. The default is BiNote's own colors, so nothing changes unless you pick it.
  - Turning Labs off returns to the BiNote default colors and remembers your choice. The song is not changed.

### Menus regrouped by kind
Features and shortcuts are unchanged; only their places moved. Submenus (▸) are still one level deep, and shortcuts work the same inside a submenu.
- **File**: a new **Import ▸** holds **Load original…** and **Load background video…**. They stay in the toolbar ⋯ menu too.
- **Edit**: grouped into **Select ▸** (Select all, Select all tracks in range, notes before / after the cursor, Click other tracks' notes to switch) and **Techniques & ornaments ▸** (Arpeggio, Slide, Grace notes, Trill / tremolo, Restore original and Edit again, Recognize as arpeggio).
- **Song**: grouped into **Change all at once ▸** (Transpose, Fit to key signature, Adjust volume, Chord attenuation), **Bars & time signature ▸**, **Tempo ▸**, **Tracks & scores ▸**, **Checks ▸** (Song checks, Find off-beat lengths, Fold review, Restore tuplets) and **Fit the character limit ▸**.
- **View**: grouped into **Layout ▸** (Panel below/beside, Side by side, Vertical roll, number of editors), **Show ▸** (Events, Show score book cuts, Mark stop position in MML, Follow cursor) and **Panels & pads ▸** (Note list, MML keypad, Tab fret pad). "Click other tracks' notes to switch" moved to Edit → Select ▸, and the shortcut table is now only in the ? menu.
- **Labs**: lab features now live only in the Labs menu. The lab items that also appeared in File, Edit, Song and View (Join another song, Select notes by condition, Snap selected notes to grid, Tempo list, Fermata / breath mark, Match note starts to the reference, Tidy tempos, Turn tempos into note lengths, Fix missing notes, Staff, Staff view) are gathered in the Labs menu.
  - Inside Labs, items are grouped into **Techniques & ornaments ▸**, **Tempo ▸**, **Select & fix ▸**, **Record ▸** and **Import & export ▸**, so 26 rows became 11.
  - When a lab feature becomes a regular feature, it moves to the regular menu group of the same name.

### Labs polish
- **Staff drawing overhaul**: only the drawing in the staff view and Staff tab changes. The song is not changed.
  - **Brief tempo view** (header **Tempo**, saved on this device, Brief by default): a stretch where the tempo changes three or more times, each within a bar of the last, is shown as one mark, rit. (steadily slower), accel. (steadily faster) or rubato (up and down), with its range ("rubato ♩ = 40-110") and a dashed line to the end of the stretch. When the line wraps, "(rubato)" is written again at the start of the line. Clicking the mark opens the Tempo list. Switch to **All** to write every tempo; from the second one in a bar only the number is written.
  - Tempo marks no longer overlap each other or high notes. A mark pushed aside is joined to its note by a short tick.
  - Busy bars get more room: every note position on every staff and voice, and the accidentals of chords, are counted. In the brief view grouped tempos take no room, so the score gets shorter.
  - Dynamics are written on one line under the staff, and second-voice rests are not drawn. A bar where only one voice sounds is drawn as a single voice.
  - Staff height follows the song's range, and bar numbers move above the staff.
- **Slur curves and track colors on the staff**: only the drawing in Staff view and the Staff tab changes. The song is not changed.
  - A chain of &-joined notes that changes pitch (a slide, such as c&d&e) is drawn as one slur curve from start to end. The same pitch is still a tie. At the end of a line or of the drawn range it gets a half curve, and where it moves between the upper and lower grand-staff rows each row gets a half.
  - & is looked up only within the original track, so the grand staff no longer ties a note to a touching note of another track by mistake.
  - **Track colors** in the header (on by default) draws each note in its track's color. Grand-staff chord heads each get their own color, and the first column lists the joined track names in color. While track colors are on, notes off the beat grid are drawn faded instead of in another color.
  - Clicking a chord head goes to the track of the note you clicked, not the chord's top note.

### Changes
- Screen colors and sizes now use the names of the shared screen standard. The screen looks the same. A list panel built to this standard is also ready for the tempo, memo, marker and version lists (used from the next beta).

### Fixes
- **When opening a 3MLE file (.mml), a `.` at the start of the line after `c4` was dropped, so the note lost its dot and every later note moved earlier.** This is fixed. 3MLE skips the line break or space and reads it as `c4.`.
  - A dot after a space or line break following a note, rest, or l length is now joined to that length (`c4 .`, `r4⏎.`, `l4⏎.`, and an already dotted `c4.⏎.` too). The line break is kept, moved after the dot.
  - Joined spots are counted in the "joined as 3MLE reads them" line of the open notice. Comments (`/* */`) are left untouched.
  - Songs already saved as BiNote projects (.mme) keep the old lengths. Please reopen the original .mml file.
  - MML@ paste and editor input are unchanged (the game does not accept MML with spaces).
- **Fixed the staff sometimes stopping with "Couldn't draw the staff".** Drawing stopped when a chord joined with & (on a grand staff, notes that several tracks play at the same spot and length) reached the end of a line or of the drawn range, or was tied to a chord with a different number of heads. Ties now join only heads of the same pitch. If drawing fails once, it tries again when the song or layout changes.
- **Fixed the staff playhead sometimes moving backwards.** In bars where off-beat notes or several staves and voices put notes out of time order, the playhead jumped back. The playhead now only moves forward and stays inside the bar. The staff above the editor draws the next chunk to the right in advance, so the playhead no longer jumps when a new chunk is drawn.
- **You can now correct a sustain pedal that works backwards in MIDI keyboard recording.** Some pedals plugged into a keyboard report "down" when released, so notes and recorded lengths were held when you were not pressing it and cut when you pressed it. The recording bar now shows the pedal state the app sees (Down/Up); if it is backwards, turn on **Reverse pedal** (remembered in this browser).
- On iPad, long-pressing or dragging the pen over the track pane header (Structure/MML buttons, track name) no longer selects its text and opens the Copy/Translate menu.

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
