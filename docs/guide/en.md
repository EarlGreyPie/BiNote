# BiNote Guide

How to use BiNote, an MML score editor for Mabinogi Mobile. This guide is written for 1.1. Labs features appear only after you turn on Settings → Labs (the beta has them on from the start).

Game limits in this guide were measured on the Korean server, and some translations of game terms are provisional.

> This is an unofficial, user-made tool and is not affiliated with Nexon or devCAT. Rights to game names, instrument names and sounds belong to Nexon.

## Contents

0. [Quick guide](#0-quick-guide)
1. [Getting started](#1-getting-started)
2. [Game rules to know first](#2-game-rules-to-know-first)
3. [A tour of the screen](#3-a-tour-of-the-screen)
4. [Entering notes](#4-entering-notes)
5. [Editing notes](#5-editing-notes)
6. [Tempo, meter and markers](#6-tempo-meter-and-markers)
7. [Shaping volume (v)](#7-shaping-volume-v)
8. [Transcribing from the original or a video](#8-transcribing-from-the-original-or-a-video)
9. [Export MML](#9-export-mml)
10. [Importing MIDI](#10-importing-midi)
11. [Saving and file formats](#11-saving-and-file-formats)
12. [Settings](#12-settings)
13. [Shortcuts](#13-shortcuts)
14. [Using an iPad or phone](#14-using-an-ipad-or-phone)
15. [Frequently asked questions](#15-frequently-asked-questions)
16. [Reporting problems and translations](#16-reporting-problems-and-translations)

---

## 0. Quick guide

If you are new, this chapter alone gets you one score ready for the game. Buttons are named by their **names**, not by where they sit on screen, so the steps stay right even if the layout changes.

1. New score: on the start screen, click **New score** (while editing, File → New score). You start with one piano score and one empty track. More → chapter 1
2. Enter notes: click an empty cell in the piano roll to add a note. To write text instead, type `t120o4l4v8cdefgab>c` into the MML editor. More → chapter 4
3. Listen: press **Play** (Space). If there is no sound, press **Get basic sound** in the notice that appears, or add a sound pack. You can edit and export without sound. More → chapter 1, Sound packs
4. Change the instrument: press the instrument button on a score row or track row of the structure list, or use **Score instrument…** in the track menu (right-click on a PC, long press on touch). For one track only, use **Track instrument…**. The **Instrument and sound** window opens. More → chapter 1, Instrument and sound window, and chapter 3, Track panel
5. Add tracks and scores: a track plays one note at a time, so chord and accompaniment lines go into added **tracks**.
   - Another instrument (another player) is an added **score**.
   - Use the `+` button at the end of the track strip or in the structure list, or Song → **Add track** / **Add score…**.
   - When a score is full (6 tracks, 3 for music box and gramophone), BiNote asks whether to add a new score.
   - More → chapters 2 and 3
6. Save: File → **Save project** (Ctrl+S) saves a `.mme` file. Your work is also kept automatically, but save songs you want to keep as files. More → chapter 11
7. Export as MML: in File → **Export MML…**, check the tracks to put in, click **Copy selected tracks**, and paste into an empty score in the game. One paste holds up to 6 tracks. More → chapter 9

When opening with **Paste MML@**, use the full game format, such as `MML@t120o4l4v8cdefgab>c;`.

### Quick links by task

| Task | Location | Go to |
|---|---|---|
| Add a track | `+` at the end of the track strip, `+ Track` in the structure list, Song → Add track, track menu → Add track below | [Chapter 3](#3-a-tour-of-the-screen) |
| Add a score (another instrument) | `+` → Add score…, `+ Score` in the structure list, Song → Add score… | [Chapter 3](#3-a-tour-of-the-screen) |
| Change the instrument | Instrument button on a score row or track row of the structure list, track menu → Score instrument… / Track instrument… | [Chapter 1](#1-getting-started), [Chapter 3](#3-a-tour-of-the-screen) |
| Edit or delete notes | Select and drag in the piano roll, Edit → Edit notes ▸ | [Chapter 5](#5-editing-notes) |
| Change the tempo | Event row, Song → Tempo ▸ | [Chapter 6](#6-tempo-meter-and-markers) |
| Change the time signature | Song → Bars & time signature ▸ → Change time signature | [Chapter 6](#6-tempo-meter-and-markers) |
| Shape volume (v) | Volume lane, Song → Change all at once ▸ → Adjust volume | [Chapter 7](#7-shaping-volume-v) |
| Transpose | Song → Change all at once ▸ → Transpose (Alt+P) | [Chapter 5](#5-editing-notes) |
| Undo | Edit → Undo (Ctrl+Z) | [Chapter 5](#5-editing-notes) |
| Transcribe along with an original | File → Import ▸ → Load original | [Chapter 8](#8-transcribing-from-the-original-or-a-video) |
| Put it into the game | File → Export MML… | [Chapter 9](#9-export-mml) |
| Cut the character count | Song → Fit the character limit ▸ | [Chapter 9](#9-export-mml) |
| Import MIDI | File → Open score (.mid) | [Chapter 10](#10-importing-midi) |
| Import a Guitar Pro file (1.1.5, Labs) | File → Open score (.gp3, .gp4, .gp5, .gpx, .gp) | [Labs](#original-import--export) |
| Listen through a synthesizer or virtual instrument (1.1.5, Labs) | Instrument button → Listen with another sound → External MIDI, or Labs → Import & export ▸ → MIDI output… | [Labs](#recording-video--listening) |
| Open or save 3MLE / MabiIcco files | File → Open score, File → Save in another format ▸ | [Chapter 11](#11-saving-and-file-formats) |
| Change shortcuts | ? → Shortcuts (Ctrl+/) | [Chapter 13](#13-shortcuts) |
| Use on iPad or phone | | [Chapter 14](#14-using-an-ipad-or-phone) |

### Glossary

| Term | Meaning |
|---|---|
| **Score** | What you paste into the game at once (one `MML@…;`). Usually one instrument, holding up to 6 tracks (3 for music box and gramophone) |
| **Track** | One line in a score. It plays one note at a time, so chords are split across several tracks |
| Score book | A long song split into several scores played one after another |
| **Sound pack** | Instrument sound files used for preview. Without one, you can download the basic sound |
| **MML@** | The text format you paste into the game: `MML@track1,track2,…;` |

The game rules are in chapter 2.

### Try the basics

The **Tutorial** card on the start screen (or ? → **Tutorial…** while a song is open) is grouped in the order you learn: ① **Get started** (sound → Try the basics → into the game) ② **Practice with an example song** ③ **Try features one by one**. Going from the top is easiest, but you can start with any row. If you left a tutorial halfway, the **Continue** row at the top takes you back.

- **Try the basics** (about 5 minutes) walks you through playback, moving the position, entering notes, length, pitch, deleting and undo with shortcuts, one step at a time. Pick a view with the **Piano roll** · Tab · **Staff** buttons on the right of the row; if you switch views halfway, the step text changes to that view.
- The keys in the step text are the keys of your current key settings. This tutorial follows **BiNote shortcuts v2**, so with another key set the first step suggests **Switch to v2** (you can skip it, and you can pick your old key set again in the shortcuts window). Steps for commands without a key are left out.
- 3 more to try: Select many at once, Edit selected notes, Move around the song.
- On touch devices **Try the basics (touch)** comes first. Instead of keys you try the same basics with the play button, length buttons, the tab number pad, the staff input pad and the undo button, and each step outlines where to tap. Use **Keyboard version** next to the row (**Touch version** when a keyboard is attached) to pick the other one.

### Follow along with example songs

In the **Tutorial** card on the start screen (or ? → **Tutorial…** while a song is open), **Practice with an example song** has one row per song.

- Click a row to open the song in its default view, or click a view button on the right (Tab · **Piano roll** for Danny Boy) to open it in that view. The step bar under the top bar guides you one step at a time.
- To open an example without the walkthrough, use ? → **Example songs**.
- Examples always open as a new untitled song, so the original stays as it is.

- The song opens in its "before practice" state, and the memo line above the bar numbers says what to do at each station. Each station tries one technique tool.
- The step bar adds ✓ and moves on when one more thing made with that tool appears in the song. You can skip steps or try other settings.
- The last step is to compare with **Finished** in File → Versions & templates ▸ → **Versions…** and listen. Finished is the song with every tool applied using the settings in the step text.
- Model score band: when you open an example song, the finished version shows a few bars at a time in a band under the piano roll or tab and follows the cursor.
  - If you closed it, reopen it with View → Show ▸ → **Model score band**.
  - When the screen is small and the band starts folded, a walkthrough step about bars outlines the unfold button (▴) (1.1.0).
  - The staff view shows no band, since the score itself is already a staff.

| Example | Input | Stations |
|---|---|---|
| Ode to Joy (piano, about 30 s) | Roll, MML | Entering notes (bars 5-8), adding a track, ties |
| Turkish March (piano, about 30 s) | Roll | Cut short (left hand, bars 1-15), grace notes (bars 5-7), trill (bar 15), rolled chords (left hand bars 17-24, right hand bars 25-26), tremolo (bar 28) |
| Danny Boy (guitar, about 45 s) | Tab | Bend (bar 1), grace note (bar 5), ghost notes (bass beat 4), slide (bar 10), mute (bass, bars 11-12), rolled chord (bar 15), harmonics (bars 17-20) |

Danny Boy is slow, so it is written in double lengths (4/4 t120 = real t60). The sources and arrangement notes of the example songs are in [Example song sources](../samples/README.md) (Korean).

---

## 1. Getting started

### Opening BiNote

Open the BiNote site in a web browser (Chrome, Edge or Safari). Nothing needs to be installed. On your first visit the browser downloads all app files, and after that BiNote opens without an internet connection. If you plan to use it offline, turn off the network once and check that it still opens. This guide is an online document, so it does not open offline.

If you use BiNote often, we recommend adding it to your home screen (installing the app).

- Chrome or Edge on PC: the install icon at the right of the address bar
- Safari on iPad or iPhone: Share → Add to Home Screen
- Chrome on Android: ⋮ → Add to Home screen (Install app)

Once installed, the app can open files directly.

- App installed in Chrome or Edge on PC: open .mme, .mml, .mmi and .mid files from File Explorer and the like with Open with BiNote (the "Open with" app). Each file opens in a new window.
- App installed on Android: BiNote appears in other apps' **Share** menu. Share MML@ text or a score or audio file, and it opens right away in BiNote.

Whether the installed app and a browser tab share storage (sound packs, autosaves) depends on the device.

- PC and Android: they share it if they use the same browser, the same profile and the same address.
- iPhone and iPad: adding BiNote to the Home Screen exempts it from Safari's rule of clearing sites not used for 7 days (see Autosave in chapter 11). A home screen app has storage separate from Safari tabs. You need to add your sound packs again in the home screen app, and songs autosaved in a tab do not show up there.

To move your work to another device or browser, save it as a project (.mme) file and open that file.

### Start screen

When no song is open, the start screen appears.

| Button | Description |
|---|---|
| New score | Starts with one piano score and one empty track (t120, 4/4) |
| Paste MML@ | Starts from `MML@…;` text copied from the game or elsewhere. Opens the **Paste MML@** window |
| Open | Opens the file picker right away: 3MLE (.mml), MabiIcco (.mmi), MIDI (.mid), MusicXML and BiNote project (.mme) files. With Labs on, Guitar Pro files too (1.1.5) |
| Recent work | Flashes the list of automatically kept songs, right below the buttons. You can bring a song back from here even after reloading or closing the tab |
| Tutorial | Opens the basics tutorial and the example songs |
| Start from chords | Starts a new song from chords you press (1.1.5, only while Labs is on). See Start from chords in chapter 12 |

On devices with a mouse, you can skip the buttons: press Ctrl+V to paste `MML@…;` text, or drop a file onto the window.

- The **What you can open** card lists the file types and MML@ text (with a **Paste MML@** link). Pressing Ctrl+V outside the editors also opens in-game `MML@…;` text.
- The **Labs** card (only while Labs is on) lists audio (with a **Transcribe from audio** link).
- With no sound pack, the **Sound** card offers **Get basic sound** · **Add sound pack**.
- In the links row, **Guide** opens this guide and **Quick guide** jumps to chapter 0. While editing, open them from the ? menu.
- Below the links row you see the minimum for mobile devices and the recommendation for large scores (1.1.5). **Device requirements** opens [the table in chapter 14](#minimum-and-recommended-devices).

### Dropping files

Drag a file anywhere onto the BiNote window and it opens right away. While you drag, a hint covers the whole window.

- Scores (.mme, .mml, .mmi, .mid, .musicxml) open the same way as Open score. Source audio and video load as the original, and sound packs (.dls, .sf2, .sf3) are added as sound packs.
- You can drop one score and one original together. The original fit values saved in the project (offset and so on) are used for the dropped original. If you drop two or more scores or originals, only the first one opens and BiNote tells you which files were not opened. Sound packs are all added.
- If the song has edits not saved as a project, BiNote first asks whether to close the current score.
- Dropping MML@ text outside the editors opens the **Paste MML@** window.

### Paste MML@

Paste in-game `MML@…;` text to open it. At the bottom of the window, **Open as new song** opens it as a new song and **Add to current song** adds its scores to the current song.

- Paste from clipboard (1.1.5): while the box is empty, this button puts the copied text into it. The browser may ask for permission to use the clipboard. If it can't be read, paste into the box yourself.
- Code that starts without a v (1.1.5): BiNote reads the notes before the first v as v8, but Mabinogi Mobile plays them at v15. If the code has such tracks, a message appears at the bottom for 10 seconds. To edit at the volume the original code had in the game, press **Change to v15**. Only the notes before the first v change, and you can undo it. If you don't press it, you edit at v8 and the code for the game also gets `v8`. The same message appears when you open 3MLE and MabiIcco files. After it disappears, select the notes and change their volume.
- If the text has several scores, choose **One player per score** or **Join as books**. One player per score makes each score a player, and they all play together. Join as books treats them as score book volumes of one player (book 1, book 2…) and joins them in order, leaving the same gap the game rests when it moves to the next book. Characters are counted per book.
- If the line right above a score has an instrument name or a book label such as "Vol. 2", "Book 3", "2권" or "(1/3)", BiNote reads it to fill in the player name, instrument and book order.
  - You can change each player's instrument; without such a line, the instrument you picked is used.
  - When joining as books, scores whose names are the same once the book label is removed become one player (a score placed right after another with no line above it joins the previous score's player).
- Overwrite current track: replaces the MML text of the currently selected track with one track from the text (pick it if there are several). You can undo it, and it cannot be used on a locked track.

### Sound packs

You can edit without a sound pack. To hear sound, add a sound pack (.dls, .sf2, .sf3). Game sound packs are Nexon assets and are not included in BiNote, so you need to get one separately.

- To add one: Settings (⚙) → Sound packs → Add sound pack, or click the "No sound pack" pill in the status bar and choose **Add sound pack…** (the same place also offers **Get basic sound**)
- If you add several, packs higher in the list are used first. The pack you add first goes on top. Use the ▲▼ buttons next to a pack to change the order; the order is kept the next time you open the app.
- Instruments written only as a MabiIcco number (e.g. `#40.3`) are looked up only in the pack matching their `.2`/`.3` suffix (recognized by file name), regardless of order.
  - Because the same number can be a different instrument in another pack, they are reported as not found instead of borrowing another pack's number.
  - Named instruments such as the harp (`24.2`) use the matching pack first and fall back to the same instrument in another pack.
- You can pick the pack each track plays with. Press an instrument button and choose a pack under **Sound packs** in the **Instrument and sound** window; that track (or its score, if the track has no own instrument) plays with it. It works the same on phones.
  - The default is **Auto**: the top pack is used first, and the window shows which pack you hear now. If the chosen pack isn't loaded, the top pack is used instead and the picker shows "(missing)" after the pack name.
  - The song keeps the chosen pack name, so adding that pack again plays it with that pack.
  - Picking a `.2`/`.3` pack also puts that pack number into the instrument number when saving for MabiIcco.
- Instruments whose number carries a `.2`/`.3` pack suffix show it after the name, like Harp(24.2), in the track editor's instrument picker, the score chips in the track strip, and the not-found instrument notice. Base instruments show the name only.
- Added packs are stored in this browser and loaded automatically next time. Files are never sent to a server.
- If a pack lacks an instrument, BiNote shows "Instruments not found in any sound pack".

#### Instrument and sound window

From 1.1.5, one window lets you choose the instrument, the sound pack and the sound you hear. The instrument buttons on track rows, score rows, the editor header and the inspector, **Track instrument…** and **Score instrument…** in the track menu, and **Track instrument and sound…** in command search all open it. It works the same in the piano roll, tab and staff views, and slides up from the bottom on phones.

- Game instrument: the instrument played in the game. Daegeum and Geomungo are marked **not measured**.
- Sound packs: the pack you hear that instrument with in the app. The folded row shows the pack you hear now; unfold it to choose another. Packs without the instrument are marked **No such instrument**. With no sound at all, **Get basic sound** and **Add sound pack…** appear. If the pack you chose is gone, **Switch to Auto** clears that choice.
- Listen with another sound: keeps the game instrument and changes only what you hear in the app (see chapter 12). It isn't shown for the score instrument (with Labs on, only **External MIDI** is).
- A choice applies right away and the window stays open. Close it with Esc or by clicking outside. Move with the arrow keys and choose with Enter or Space. Editing shortcuts don't work while the window is open.
- Whether the sound pack and other-sound areas are folded is remembered on this device.
- To choose from a list as before, set Settings → Display → **Instrument picker** to **List**. An instrument button then opens the list of game instruments right away, and **Sound pack and other sounds…** at the bottom opens the window.

#### Basic sound

When you have no soundpack, you can use the free **basic sound** (about 1.8 MB). It is not the game's sound. The piano (Salamander Grand Piano) and guitar (Martin HD28) are free public samples; the other instruments are tones BiNote synthesizes to sound roughly alike.

- To get it: press **Get basic sound** in the notice that appears when you press Play without a soundpack, on the start screen, or at the bottom of Settings (⚙) → Sound packs. It isn't downloaded when you install the app, only once when you press the button.
- The basic sound is saved in this browser, so after that it works offline. In Settings you can turn off **Use basic sound** or Delete the saved copy.
- Your soundpacks always come first. The basic sound stays at the bottom of the list, and only instruments missing from your packs play with it. **Sound packs** in the **Instrument and sound** window shows which sound a track plays with, and the notice area lists the instruments using the basic sound.
- Instruments written only as a Mabiicco number (e.g. `#40.3`) don't use the basic sound and stay unresolved, because the number alone doesn't tell which instrument it is.
- A WAV saved with the basic sound also differs from the game. MML, MIDI and Mabiicco export and the score checks are the same with or without it.
- If you load a downloaded basic sound file (`binote-basic.sf3` or `binote-basic.dls`) as a sound pack, it is not added as a pack; the app's basic sound is turned on instead (it is recognized by the name inside the file, even if you rename it). So the basic sound always stays behind your other sound packs.
- The basic sound works only in BiNote. Other programs such as 3MLE and MabiIcco are not supported, and its instruments may not appear there even if you register the file.
- Sound files and license (1.1.0): the basic sound is released separately from the program under CC BY 4.0.
  - With credit, you may modify or redistribute the files.
  - A DLS version of the same sound (`binote-basic.dls`, about 21 MB) is at https://binote.pages.dev/sounds/binote-basic.dls.
  - In both files, notes outside an instrument's range fold by octaves into the range, as in the game.
  - It is not the game's sound, and it is a different file from DLS packs made from the game's sounds.
- Pre-added daegeum and geomungo (1.1.0): the basic sound already has the daegeum and geomungo, which are expected to be added to the game, made from National Gugak Center recordings (KOGL Type 1) (program 44 Daegeum, 45 Geomungo). Pick **Daegeum** or **Geomungo** in the track instrument list to hear them. If your soundpack has a daegeum or geomungo, that one comes first. Game values such as range and sample zones are measured after the instruments arrive in the game; until then they are treated as unmeasured.
- Credits and licences are in the About BiNote window (press the basic sound credit line to open `sounds/LICENSE.txt`) and `licenses/third-party.txt`.

---

## 2. Game rules to know first

BiNote checks and exports scores to fit the limits of Mabinogi Mobile. The terms below mean the same thing on screen and in this guide.

| Term | Meaning |
|---|---|
| **Score** | What you paste into the game at once. One `MML@track1,track2,…;` |
| **Track** | One line in a score (melody, chord 1–5). A track plays one note at a time |
| **Player** | Someone who plays one instrument within a score. One score can have several players |
| Score book | Splitting a long song into several scores that play one after another |

Game limits:

- Up to 6 tracks per score. The first player has 1–3 tracks, and each later player has 1 track (3+1+1+1, 2+1+1+1+1 and 1×6 work; 2+2+2, 3+3 and 4+1+1 do not). When one person plays a 3-chord instrument alone, tracks from the 4th on make no sound. For bass drums, cymbals and xylophones, tracks from the 2nd on make no sound
- Music box and gramophone take 3 tracks per score. For 6-note chords, split into two 3-track scores and play them at the same time (each paste holds all 6 tracks in a different order: the game plays only the first 3, but takes length and tempo from all 6, so the boxes stay in sync). Tracks with their own instrument can't stay in a music box score and move to a new score
- 2400 characters per track
- Tempo is read separately for each score. That is why BiNote writes the tempo into every score when you put a song in the game
- Tempo t32–t255, note length 1–64 (up to one dot; the dot works even on the 64th, so `64.` = 3/128 is allowed), volume v0–v15 (v0 is silent)
- Each instrument has a fixed range of pitches it can sound. Notes outside it raise no error; they are moved by octaves into the range. This guide calls this range folding
- In a score book, there is a gap of about 1 second when moving to the next score

These limits are BiNote's current check values, measured on the Korean server (as of October 2026). Switching the display language to Japanese or Chinese does not change them, and they do not describe the limits of other servers. Some items, such as what happens in Mabinogi when tracks of the same player overlap on the same note, have not been fully measured yet.

---

## 3. A tour of the screen

```
┌ Top bar: File · Edit · Song · View · Undo · Play · Play options · Volume · Help (?) · Settings ┐
├ Toolbar: Piano roll/Tab/Staff · Tools · Bars · Grid · New note · Input v · Key lock … Layer (tab: tuning chip) · ⋯     ┤
├ Work area: Piano roll (or Tab)  │  Track panel (structure list + MML editor)                  ┤
└ Status bar: Selected track · Characters · MML cursor · Checks · Sound packs · Help              ┘
```

### Menus

| Menu | Contents |
|---|---|
| File | New score, Open score, Paste MML@, Restore recent work, **Import ▸** (Load original, Load background video, Import MusicXML), Save as project (.mme) and Save as, **Save in another format ▸** (3MLE, MabiIcco, MIDI, WAV, tracks as WAV, MusicXML), **Google Drive ▸** (Save to Drive, Open from Drive, Automatic Drive sync), **Versions & templates ▸** (Save version, Versions, New from template, Track templates), Export MML |
| Edit | Undo and Redo, delete, Cut, Copy, paste, Paste in place, Duplicate notes, Delete track, **Select ▸** (Select all, Select all tracks in range, select all notes before / at and after the edit cursor, Click other tracks' notes to switch, Select notes by condition, Snap selected notes to grid, Play selected notes only), **Edit notes ▸** (Length ×2 and ½, dot, Set selected note length, Triplet on/off, volume and octave up/down, tie, split, glue), **Techniques & ornaments ▸** (Arpeggio, Slide, Grace notes, Trill / tremolo, Ghost notes, Harmonics, Cut short, Extend to next note, Bend, Restore original and Edit again, Recognize as arpeggio) |
| Song | Song info, Add track, Add score…, Song and score MML volume (v)…, **Change all at once ▸** (Transpose, Fit to key signature, Major/minor change, Adjust volume, Chord attenuation), **Bars & time signature ▸** (Change time signature, Insert bar, Delete bar, Delete bars, Duplicate section, Go to bar, Add note), **Tempo ▸** (Tap tempo, Clear tempos, Change all tempos, Gradual tempo, Copy tempo to every score, Fermata and breath mark, Match note starts to the reference, Tidy tempos), **Tracks & scores ▸** (Split / merge tracks, Color by score, Recolor with 6 colors), **Checks ▸** (Song checks, Fix missing notes, Find off-beat lengths, Fold review, Restore tuplets), **Fit the character limit ▸** (Distribute chords, Merge chords and Split into score books open that tab of the Fit the character limit window; Tidy MML text) |
| View | Piano roll/Tab/Staff, **Layout ▸** (New layout, Previous layout, Track list pane, Inspector pane, Fold bottom pane, Mixer, Panel below/beside, Side by side, Vertical roll, 1–4 editors), **Show ▸** (Song minimap, Staff view, Events, Note row, Show score book cuts, Mark stop position in MML, Follow cursor, Model score band), **Panels ▸** (Note list, Tempo list, Marker list, Work notes, Per-track volume), **Input pads ▸** (MML keypad, Tab fret pad), **Language ▸** |
| Tools | Connect MIDI keyboard, MIDI keyboard recording, Record roll, Dynamics vs. original, Add sound pack |
| Labs | Only while Labs is on (chapter 12). **Techniques & ornaments ▸** (pedal, match note lengths to the reference, start from chords, chord accompaniment, insert drum pattern, reharmonize, reverb), **Tempo ▸** (tempo from score video, tempo patches into note lengths, double or halve the notation, match tempo to the reference), **Select & fix ▸** (Clear / Show played timing, Fix bar lines, Lengths outside the game, Song fix-up, Find similar passages, Phrase shelf, Suggest a key signature), **Whole song ▸** (Ensemble guide, Rearrange sections, Compare instruments and keys, Whole-song plan, Adjust to the limit), **Recorded takes ▸** (Loop these bars, Record again, Previous / Next take, Choose by bar), **Import & export ▸** (Join another song, Trim original, Transcribe from audio, Transcribe loop range only, Split between two players, Share, MIDI output), Tap in rhythm, Print |

A row with ▸ is a submenu. Press it to open it.

- On a PC it opens to the side, and hovering also opens it.
- On iPad or a narrow screen the same panel changes to the submenu; the ‹ row at the top goes back.
- With the keyboard, press ↓ on a menu button to enter, ↑↓ to choose, → (or Enter) to open and ← to close.
  - While a top menu is open (1.1.5), hover over another menu name or press ←→ to move to the next menu. Inside a submenu, ←→ open and close the submenu.
- Shortcuts work the same even when the item is in a submenu.
- The menus are grouped by kind into submenus; the shortcut table is in the ? menu.
- Lab features live only in the Labs menu and move to the menu of their kind once they become regular features.
- Light keys while playing, Light selected keys and Track colors are in Settings.

### Playback

The gauge button next to the playback buttons in the top bar (Back to start, Play, Stop, Loop) is the **Metronome, count-in and speed** menu. Your choices are remembered in this browser (all off and 100% by default). When the speed is not 100%, it shows next to the button, like 75%.

- Metronome: clicks on every beat while playing. The first beat of a bar is a higher click. Turning it on or off during playback takes effect at once.
- One-bar count-in: when you start playing from a stop, it counts one bar before starting. Even if you start in the middle of a beat, the clicks fall on the song's beats. It does not count when you move during playback.
- Playback speed (100 · 90 · 75 · 60 · 50%): the original, the MML and the background video slow down together. The original drops in pitch like tape (75% ≈ 5 semitones, 50% = one octave). The song's tempo does not change. While the tap tempo bar is open, that bar's speed is used.
- Keep original pitch (1.1.5, Labs): with Labs on, it appears under **Playback speed**. While it is on (the default), the original does not drop in pitch at slower speeds, and the label next to the button reads "75% · pitch kept". The attack of plucked sounds can become slightly softer. With it off, or while the tap tempo bar is open, the original plays like tape as before.

You can also move the edit cursor with the keyboard.

- Home goes to the start of the song, End to the end (the end of the note that ends last), and Ctrl+←/→ to the start of the previous / next bar (F4/F6 in the MabiIcco compatible key set).
- Bars are counted following time signature changes.
- Pressing them during playback continues playing from there, and pressing previous bar repeatedly keeps going back.
- In tab view the tab cursor moves too. While you type in the MML editor, Home, End and Ctrl+←→ move the text cursor.

### Track panel

- Structure list: shows scores, then the tracks in each. Only the score with the selected track is open; click a score row to fold or unfold it.
  - Track list on the left of the new layout (1.1.5): a **Whole song** row sits at the top. Click **Whole song** or a score row to show its details in the inspector on the right. To fold or unfold a score, click the arrow at the start of its row, or select the row and press ←/→. The track you are editing and the selected notes stay the same.
- Adding tracks and scores: each open score has a `+ Track` button below its last track, and `+ Score` sits at the end of the list.
  - With the panel below the roll, use the `+` at the end of the track strip above the editor.
  - The track menu (right-click on a PC, long press on touch; phones and the previous layout also have a ⋯ button at the end of the row) has **Add track below** on track rows and **Add track to this score** / **Add score…** on score rows, and the Song menu has **Add track** / **Add score…**.
  - If the score you add to already holds its limit, BiNote asks you to choose **Add new score** (same instrument) or **Add anyway** (the extra track moves to the next score).
  - Neither command has a default key; you can set one in Shortcuts.
- Track rows: M (mute) and S (solo), and a character-count bar. The eye (hide in roll) and lock buttons are on the row on phones and in the previous layout, and in the track menu in the new layout. The track menu has Move up, Move down, Duplicate track, Add track below, Move to another score, Move to a new score / Copy to a new score, Hide in roll and Delete track. You can also delete the selected track with **Edit → Delete track**. A track with MML checks shows a red dot and the count next to its name.
- Muting many tracks: use **Mute all tracks**, **Unmute all tracks** (clears mute and solo) or **Unmute only this track** in the track menu, or Shift+click M on a PC.
- Character count: the track character count is the count when exported (the text that goes into the game). Comments, line breaks, spaces and repeated v·l are dropped on export, so it can be shorter than the editor text; when they differ, the editor header also shows the source count. It turns red only when the exported count is over the limit.
- Double-click a name to rename it (Enter to confirm, Esc to cancel).
- Drag a track to reorder it or move it to another score. With a mouse, press and drag a track row in the structure list or a track button on the track strip above the editor; with a finger or pen, drag the handle on the left of the row (Esc cancels while dragging). On touch, long-press a track to open its menu.
- Track color: right-click a track (long-press on touch) → **Track color…** and pick one of 12 colors or any other color to fix it to that track. The color follows the track when you reorder it or move it to another score, and it is saved in the file. **Fix current color** keeps the color shown now; **Unfix color** goes back to the track color setting. Fixed tracks show (fixed) in the menu.
- Track color mode: Settings → Display → Track colors defaults to **Fixed per track**, so a track keeps the color it first got when you reorder it or move it to another score.
  - A new track gets a color its score isn't using yet.
  - A song saved earlier gets the colors it used to show (by position in score) the first time you open it.
  - To color by position again, pick **By position in score** or **Hue per score** (these change colors when you reorder tracks).
- MML editor: edits the MML text of the selected track. Syntax errors and game limit problems are underlined; hover over an underline to see the details.
- In the previous layout, move the panel with the **Layout [Horizontal | Vertical | New layout]** buttons on the right of the toolbar (left of Layer). On a narrow toolbar they move into ⋯ → **Layout ▸**. In the new layout they leave the toolbar and ⋯ → **Switch to previous layout** takes you back. **Horizontal** puts it beside the roll (for mouse and touch), **Vertical** puts it below the roll (3MLE style, for keyboard use). This is the same as Panel below/beside in View → Layout ▸. Drag the border to resize it.
- New layout and previous layout (the new layout is the default from 1.1.0): the app opens in the new layout. Choose **New layout** or **Previous layout** (the 1.0 track strip and panel) in **View → Layout ▸**; in the new layout you can also use toolbar ⋯ → **Switch to previous layout**, and in the previous layout the **New layout** segment of the layout switch. Piano roll, tab and staff all use the same layout.
  - It puts a track list on the left (every score expanded, M, S and a character bar per row, + in the header to add tracks and scores), an inspector on the right (selected track's name, instrument, sound pack, characters and checks; selected notes' pitch, position, length and volume (v)) and a number panel in the top bar (bar.beat.cell, time, tempo, meter, key), and keeps the editor under the roll.
    - Click **Whole song** in the left list for the song info and the MML volume (v) by instrument, or click a score for its details and the MML volume (v) by track (1.1.5). Song checks and work notes always stay below.
  - Switch between the MML editor and the note list with the [MML | List] tabs in the bottom pane header and fold it with ⌄. The selected track's instrument, characters, M, S, lock and checks are on the same row (1.1.5). When the track list is folded, the track strip takes that place and the selected track's row moves just below it.
  - Short screens (1.1.5): when the window is shorter than 700 pixels (small laptops, phones held sideways), the bottom pane starts folded. Unfold it with ⌃ or a tab and it opens unfolded next time. Taller windows keep their own setting. Find, or jumping to a spot in the text, unfolds it only for the moment.
  - On narrow screens (iPad portrait and similar) the side panes float; phones keep the current phone screen in both layouts.
  - Fold a side pane with ‹ or › in its header; a folded pane comes back from the arrow at the start (track list) or end (inspector) of the toolbar (1.1.0).
  - Shortcuts: Alt+[ (track list), Alt+] (inspector), Alt+\ (fold bottom pane).
  - Only positions change, so the song doesn't change, and the choice stays on this device
- View → Layout ▸ → **N editors** (1–4, maximum set in Settings → Display) stacks several MML editors in the track panel so you can see several tracks' text at once.
  - The top one shows the selected track; a track you Alt+click in the list or track strip opens in the lower editor that was changed longest ago (with one editor, a second one is added).
  - The same track never opens in two editors, and each lower editor closes with its ×.

### Status bar

- Selected track, characters / limit
- MML cursor 3:2: bar:beat where the MML editor's text cursor is (when the editor has a cursor).
- Not autosaved: appears only when autosave is not working. You can press [Try again] or [Save as .mme] (see Autosave in chapter 11).
- Checks N: check results for the whole song. Click to expand, then use "Go there" to jump to a problem. It has a red background if there are errors, a yellow warning icon if there are only warnings, and just an outline if there are only notes.
- Number of sound packs and instruments
- Help: a summary of piano roll and tab controls
- When a one-line notice does not fit in the status bar (on phones, for example), it shows on its own line above the bar for 5 seconds (1.1.5).

### Using a keyboard or screen reader

Menus, dialogs and the structure list all work from the keyboard (menus with ↑↓, Enter and Esc; move between structure list rows with Tab and open a row menu with the Menu key or Shift+F10). The piano roll is a drawn canvas, so notes can't be edited with a screen reader there. Edit the text in the **MML editor** instead, and use View → Panels ▸ → **Note list** to pick notes with ↑↓ and change them with shortcuts.

---

## 4. Entering notes

Changes made in the piano roll, the MML editor, the tab and the staff all apply to the same song.

### Piano roll

| Action | Mouse | Touch / pen |
|---|---|---|
| Add a note | Click an empty cell | Tap an empty cell |
| Add a note and set its length and pitch | Press an empty cell and drag sideways for length, up or down for pitch | Press an empty cell and drag |
| Move | Drag the note | Drag the note |
| Change length | Drag the end of the note | Drag the end of the note |
| Delete | Right-click | Eraser tool |
| Select several notes | Ctrl+click, or Ctrl+drag on empty space | Drag with the Select tool |
| Place the play cursor | Shift+click | — |
| Loop range | Shift+drag | Turn on **Draw loop**, then drag the bar number row |
| Tie to the next note with & | Alt+click | — |

- Find the pitch while pressing (1.1.5): press an empty cell and drag up or down to change the pitch of the new note. You hear each pitch as it changes. Only the direction you move in first takes effect at the start, so the pitch stays put if your hand shakes a little while you drag for length. To set both in one go, also drag more than one cell in the other direction. With **Key lock** on, only notes in the key are used. In the vertical roll, up and down set the length and sideways sets the pitch.
- Grid off while dragging: hold Alt while dragging a note to turn the grid off for a moment and move by the shortest cell the game can write (1/64, or the current grid if it is finer). Alt+click is the & tie, so press Alt after you grab the note.
- Edge auto-scroll: when you drag notes, draw a selection box or draw a loop range up to the edge of the screen, the view keeps scrolling even if you hold your hand still.
- Preview of notes that get cut: a track plays one note at a time, so an earlier note that overlaps a placed note has its end cut, and notes that start inside it are deleted.
  - While you draw, move or resize a note, the part that will be lost (the tail of a note to be cut, a whole note to be deleted) is shown with red hatching.
  - After you drop it, the status bar tells you how many were cut or deleted, like "Trimmed the end of 2 overlapping note(s)".
  - Moving with the arrow keys, pasting and duplicating also report this.
  - When you type a length in the selected-note box of the status bar and it would cut or delete other notes, you are told how many afterwards. Press **Undo** in the notice to go back.
  - Undo reverts it.

- **New note** length: "Grid" uses one grid cell; pick a length to add notes of that length regardless of the grid (triplets included)
- Tuplets: pick **Tuplet…** at the bottom of the new note length list and choose "N notes in the time of a note" (2–15 notes; whole, 1/2, 1/4, 1/8, 1/16, 1/32 and their dotted notes).
  - One note is the base number × N: 5 in a quarter = l20, 7 in a quarter = l28, 2 in a dotted quarter = l8.
  - The tuplet becomes the new note length, and Also set the grid (on by default) changes the grid too (1/20 for 5 in a quarter).
  - The game accepts only l1–l64, so shorter notes such as 5 in a 16th (l80) cannot be picked (nothing is rounded).
  - Your tuplet is remembered in this browser
- The grid list also gets the cell of your tuplet and a cell that fits the new note length.
  - With 5 in a dotted quarter (l20.), 1/40 appears.
  - Grids whose cell is shorter than the game's shortest length are not offered, because a note or rest of that length cannot be written for the game.
  - The list goes down to 1/64. Mabinogi songs are the same as Mabinogi Mobile songs, because their shortest length is also l64 (and l64. with a dot).
  - Lengths outside the game (1.1.0, Labs): with Labs on, Mabinogi Mobile songs also get the 1/96 and 1/128 grids and the new note length 128, listed under "outside the game". Edits that make a length the game does not take go in, and BiNote only tells you. In the piano roll, tab and staff views alike, such notes and gaps get hatching and a triangle, and the status bar shows an **Outside the game N** button. Labs → Select & fix ▸ → **Lengths outside the game…** also gathers those places and fixes them to game lengths without dropping notes (Ctrl+Z to undo).
  - When you copy text for the game or split into score books and such lengths remain, open the window with Fix and export… (this works with Labs off too). **Fit all ends** keeps every note start and moves only note ends, by less than 1/64. Where a start has to move, you choose which note. Notes are never removed or merged. When saving 3MLE (.mml) or MabiIcco (.mmi) files you can also choose **Save as written**.
  - When you turn off lengths outside the game in Labs, 1/128 goes back to 1/64 and 1/96 to 1/48.
  - The Snap selected notes to grid window works the same way.
  - To continue right after a 64., use the tab fret pad or MML text.
- An edit that would leave a note or rest whose length cannot be written exactly for the game (for example cutting a 5-in-a-quarter note on the 1/28 grid, which leaves a 1/70 piece) is not made, and the reason is shown.
  - This applies not only to adding, cutting, pasting, resizing, moving, arpeggio, slide, grace notes and trills, but also to song edits such as Delete bar, Split / merge tracks, Distribute chords and Merge chords.
  - Only MML text you type or paste is kept as written.
- Tools: Draw (default) · Select (only selects by tapping or dragging; unlock the padlock next to it to drag selected notes) · Eraser · Scissors (cuts a note where you tap)
- Layer: draws only the Selected track, the same Score, or All tracks in the roll. Notes of other tracks appear faded; with "Click other tracks' notes to switch" (Edit → Select ▸) on, clicking one switches to that track.
- Clicking a note highlights its place in the MML text; double-clicking lets you type there right away.
- Moving around: wheel (time) · Shift+wheel (pitch) · Ctrl+wheel (wider/narrower bars) · Ctrl+Shift+wheel (bigger/smaller keys) · Fit whole song button. Ctrl+wheel keeps the spot under the mouse in place, and Ctrl+Shift+wheel keeps the note under the mouse in place. The zoom buttons and menu zoom around the playhead on screen (or the cursor if there is none); if neither is on screen, around the start of the view
- Keyboard and wheel direction (horizontal roll, 1.1.5): In Settings → Display, **Keyboard direction** puts the black keys on the right (next to the notes) or on the left. **Wheel direction** sets whether the wheel moves left and right (time) or up and down (pitch). Shift+wheel moves the other way.
  - Both start as **Match key set**: when your key set is MabiIcco compatible, the black keys are on the left and the wheel moves up and down; otherwise the black keys are on the right and the wheel moves left and right. You can change just one of them.
  - The wheel in the vertical roll, tab and staff does not change. In the vertical roll, and with a background video fitted to the keys, the black keys are always on the note side.
- The buttons in the lower-right corner of the roll also zoom (⇆−/+ narrower/wider bars, ⇅−/+ smaller/bigger keys) and fit the whole song (in the vertical roll, at the right just above the keyboard strip). They stay faint until you hover them. Turn on **Show button names** in Settings → Labs to see each button's name above it when you hover with a mouse or a hovering pen (Apple Pencil hover, S Pen Air view) or reach it with the keyboard; on touch, long-press (a long press does not count as a press). on a very narrow screen, use smaller/bigger keys from the toolbar or the ⋯ menu
- When you open a song, the roll starts at the height of the notes on the first screen. If you select a track and none of its notes is visible because of the height, the roll moves to where they are. It does not move during playback.
- Turn on Settings → Display → **Note volume numbers** to show the volume above the selected track's notes, like `v12` (to the right of the note start in the vertical roll).
  - **Changes only** writes it on notes whose volume differs from the previous note and on the first note on screen; **All notes** writes it on every note.
  - Notes tied with `&` after the first are skipped, and overlapping numbers are skipped when crowded (zoom in to see them)
- Notes outside the instrument's range, which fold by octaves, are always marked, whatever the setting. The piano roll stripes the note bar, the tab puts an arrow above the fret number, and the staff puts an arrow outside the notehead. ↑ means the note folds up by octaves and ↓ means it folds down. Bass drum and cymbals are not marked because they sound the same at any pitch.
- Turn on Settings → Display → **Show timbre zones** to draw faint accent-colored lines where the selected track's instrument switches samples (timbre) in game (o3e · o4e · o5f · o6f for piano and guitar; it differs by instrument), with every other zone shaded faintly.
  - The keyboard on the left also gets a short line at each boundary.
  - Where notes tied with `&` cross a boundary and sound at a wrong pitch in game, the tie line turns red with a red dot at the start of the later note (all tracks, each judged by its own instrument).
  - Pitches outside the instrument's range, which fold by octaves, get a gray hatched background and a thick line, with a label saying whether they fold up or down. On piano, notes below o1e and above o7e fold. Timbre boundaries in these areas follow the folded pitch and are drawn as faint dashed lines.
  - Picking and dragging notes are not affected (off by default)
- Vertical roll: for tracing falling-note videos Set Settings → Display → **Roll during playback** to **Scroll continuously** and notes keep falling onto the keyboard while playing (for recording vertical videos).

### MML editor

Write MML directly. Your edits show up in the piano roll and in playback. If there is a syntax error, check the underline and Checks in the status bar.

| Command | Meaning |
|---|---|
| `c d e f g a b` | Notes (`+` or `#` sharp, `-` flat), followed by a length (`c8`, `e4.`) |
| `r` | Rest |
| `n<number>` | Note by number |
| `o<number>` `<` `>` | Set octave, octave down, octave up |
| `l<number>` | Default length |
| `v<number>` | Volume 0–15 |
| `t<number>` | Tempo |
| `&` | Tie to the next note (same pitch: slur; different pitch: slide) |

- When the same pitch is tied with `&`, the game ignores any v after the &.
- When different pitches are tied with `&`, the note is not struck again; only the pitch changes at the join (it is not a gliding sound). BiNote calls this a slide. Removing the `&` makes them separate notes and changes how it plays.
- On iPad, turn on **MML keypad** (View → Input pads ▸) to type with an MML keypad instead of the on-screen keyboard.
- Find and replace: Ctrl+F finds, Ctrl+H (⌘⌥F on Mac) replaces, and F3 / Shift+F3 go to the next / previous match. You can also search with match case, regexp or by word. Each editor holds one track, so the search stays inside the selected track's text. Pressing these outside the editor also goes to the selected track's editor. Replace all is undone with a single undo. A locked track can only be searched.
- Following the text cursor: when you move the text cursor in the editor (click, arrow keys, find), the play cursor goes to that spot, and if it is on a note, that note is selected and scrolled into view in the piano roll. During playback the playing position is not changed. The status bar shows the bar:beat of the text cursor, like "MML cursor 3:2".

### Tab (guitar tablature)

Switch with the Piano roll/Tab button (Alt+T). The tab gathers the tracks of the selected score and picks strings and frets automatically.

- Click on a string to place the cursor, then type the fret number (0 to 24; two digits in a row), move with the arrow keys, delete with Delete
- There is one place (from 1.1.0). The time of the tab cursor is the piano roll's edit cursor (play cursor).
  - Clicking a tab cell or moving with the arrows makes that place the place for paste, insert bar, tempo, marker, time signature, split and move commands, and Space plays from that place.
  - Clicking the bar-number row or pausing (snapped to a tab cell) brings the tab cursor to that place on the same string.
  - If the place is off the grid (for example the end of a paste with l7), the first ← or → snaps to the neighbouring cell. ⏮ (to start) clears the place, so the cursor cell disappears
- When the cursor moved by keyboard or the fret pad goes off screen, the view scrolls with it (turn this on or off with View → Show ▸ → **Follow cursor**; on by default)
- Click the bar number row at the top to play from that spot (while playing, playback continues from there; clicking the play position again clears it), or drag it to set a loop, with a mouse (with a pen or finger, turn on the **Draw loop** button next to the loop button in the top bar first; it turns off after one range. Without it a drag only jumps to where you pressed, so a slipping pen no longer makes a loop. In the piano roll, the same button lets you drag the bar number row to set a loop).
  - The play position and loop are shared with the piano roll, so they stay when you switch views.
  - Assign a key to Move play position to the edit cursor in the key settings to move the play position to the tab cursor (no key by default)
- The bottom of the bar number row has beat ticks (long) and input-grid cell ticks (short, hidden when cells get too narrow).
  - No lines are drawn over the tab strings. The cell under the cursor shows as a faint vertical band across all strings and the volume lane below, so you can line up volume bars with the cursor (the volume lane also has faint beat lines).
  - On PC, hovering the mouse over the fretboard shows a faint dashed box on the cell and string a click would pick.
  - A click puts the cursor at the left edge of that cell (on a beat or cell tick)
- `+` / `-`: double / halve the cursor note (also sets the new-note length). On the fret pad, changing **New note** also changes the note at the cursor. Lengthening stops at the next note in the same track
- `.`: add or remove a dot on the selected notes, or with nothing selected on the cursor note (for tied notes, the one at the cursor), e.g. quarter ↔ dotted quarter. With no cursor note either, it applies to the new-note length. The fret pad has a **.** button at the end of the note length pad
- Typing a fret over an existing note changes only its pitch, not its length
- `L`: tie to the note right after with & · `(5)` slur · `5/7` slide. If nothing follows, adds the same pitch for the new-note length, tied (an eighth + L rings as a quarter)
- Chord notes at the same spot go into free tracks of the same score
- Choose the tuning (Standard, Drop D, DADGAD, Nashville, Baritone and more) and the capo in the **Tuning and capo** window, opened from the tuning chip at the right end of the toolbar ("Standard (EADGBE) · Capo 0").
  - The chip always shows the current tuning and capo, and its border is highlighted when the tuning is not standard, so you don't forget a Drop D left on.
  - When the toolbar is narrow, the chip moves into the ⋯ menu as **Tuning and capo…**.
  - The string names on the left of the tab (E B G D A E) follow the tuning, and when the capo is 1 or more, **Capo N** is written above them (1.1.0)
- If you entered a tab under the wrong tuning, use **Retune…** in the Tuning and capo window. It keeps every string and fret number and changes the pitches to the new tuning (capo included). One undo restores the tuning too. For a songbook tuning marked "up 1/2 step", pick the same tuning with capo 1
- For a tuning not in the list, choose **Custom…** in the tuning box and set the open note and octave of each string.
  - String 1 is the highest string (top line of the tab); for strings tuned an octave up, as in Nashville tuning, just enter that octave.
  - You can load a preset and edit it, move every string at once with **All down a half step / All up a half step**, and change the number of strings (1-12).
  - A custom tuning is saved per score in the .mme file.
  - Use this for "down 1/2 step" tunings that a capo cannot make (for example partial Nashville baritone down a half step, A♭ D♭ G♭ B E♭ A♭).
  - To keep the tab numbers you already entered, choose **Custom** in **Retune…**
- Draw · Select · Next|Stack · & at the front of the toolbar are the same buttons as Select, Stack and & tie on the fret pad (pressing one shows the other pressed too), so on a PC you can also turn Select or Stack on with the mouse.
  - The **Next | Stack** switch picks where the cursor goes after you enter a note: **Next** (default) moves sideways by the note length like a melody line, and **Stack** stays put so changing strings stacks notes up and down at the same time (→ moves on; it is not chord-name input).
  - Hover a button to see its help. On a narrow screen Stack and & move into the ⋯ menu (1.1.0)
- The zoom buttons are in the strip below the tab (next to the time scroll bar) on both PC and touch screens (from 1.1.0; the top toolbar keeps only what you use for input). **Fit whole song** (⛶) fits the whole song on screen, and narrower/wider bars (⇆−/+) set the bar width
- Turn on Settings → Display → **Note volume numbers** to add a `v` row at the bottom of the fretboard (below the × marks) that shows the volume of the selected track's notes, with the same rules as the piano roll. Numbers of selected notes are shown darker. Turn it off to remove the row
- Use `A−` / `A+` to change the tab size (string spacing and text), and the **fretboard position** button next to them (⤒ / ↕ / ⤓) to place the fretboard at the top, middle, or bottom of the area when there is spare height.
  - Each click goes top → middle → bottom (middle by default), and the choice is remembered in this browser.
  - The same position is kept while the fret pad is open (within the height left above the pad), and the pad's top row has the same fretboard position button
- With several tracks, each number is tinted with its track color and numbers from other tracks are dimmed (turn off in Settings → Display → Track colors on tab numbers)
- On touch, use the **Tab fret pad**. Pick the length of new notes in **New note** at the top of the pad (Grid / l4 / l8 / triplets…, the same setting as New note in the toolbar). With "Advance after entering" on, the cursor moves on by that length
- Above the fret numbers is the note length pad, one row (Grid / 1 / 2 / 4 / 8 / 16 / 32 / 64; swipe sideways if it does not fit).
  - The pressed button is the new-note length, and a note at the cursor changes to it too.
  - Add a dot with the **.** button at the end of the row.
  - Triplet buttons (3, 6, 12, 24, 48) appear when you turn on Settings → Input → **Triplets on the note length pad**.
  - A button for your tuplet (for example 20) appears at the end when you turn on Settings → Input → **Tuplet on the note length pad**.
  - Settings → Input → **After tapping a fret on the tab pad** picks where the cursor goes: **Next slot** (default, by the entered length) or **Next string down (chord)** (same time, one string lower; stays put on the bottom string)
- Turn on View → Input pads ▸ → **Tab fret pad** to open the fret pad when you click the fretboard with a mouse too (when off, only touch and pen open it). The setting is remembered in this browser
- Close the pad with × at its top right (or Esc). To bring it back, tap a fretboard string again or press **Fret pad** in the toolbar under the tab. Without a cursor it goes to the first visible cell
- The event row at the top has two lanes, like the piano roll: the upper lane is tempo, the lower lane is time signature and markers (same order and colors as the piano roll).
  - Double-click the upper lane (long-press on touch or pen) to add a tempo there (even at the very start of the song where 4/4 sits, the upper lane adds a tempo); double-click an empty spot in the lower lane to add a marker.
  - On a tempo label it edits that tempo, and on a time signature label it edits the time signature (for a new time signature, edit a time signature label or use the **Meter** box in the toolbar).
  - `Alt+B` works too (at the tab cursor, otherwise the edit cursor or the start of the song).
  - Hovering over an empty spot shows the hint for that lane.
  - A single click on the event row moves the play position (dotted line) there, like the piano roll event row.
  - The event row has the same background as the bar number row, so it stands apart from the tab lines.
  - Pick its text size (10, 13 default, 16 or 20px) in Settings → Display → **Event row text (tab, piano roll)** (the piano roll event row follows it too).
  - The dialog that opens on double-click has tempo, time signature and marker rows together: tick several to add them all at that spot, untick an existing one to delete it (one undo step)
- The toolbar **Meter** field also changes the time signature from the bar containing the tab cursor (with no tab cursor, the play cursor's bar or the start of the song)
- Markers added in the piano roll show in the lower lane (a song has one set of markers, shared by both views). Double-click a marker label (long-press on touch or pen) to open the marker dialog and rename or delete it. Long names show only their first 12 characters followed by …; hover to see the full name
- Selecting notes: `Shift+←/→` widens or narrows a time range from the cursor slot and selects every note that starts inside it, on any string or track (a whole vertical column).
  - With the mouse, `Shift`+click (from the cursor to the clicked slot) or `Shift`+drag; `Ctrl+A` selects all notes of the tracks shown in the tab (this score). `Shift+Home`/`Shift+End` selects the notes before or after the cursor slot on every track of this score.
  - On touch, turn on **Select** in the fret pad and tap the fretboard to widen the range (tap it again or press Esc to turn it off).
  - Selected numbers are lightly tinted with the accent color; a click without `Shift`, the arrow keys or Esc clear the selection.
  - While notes are selected, `Shift+↑/↓` moves them up or down an octave as in the piano roll and keeps the selection so you can press it again (or whatever keys you set for the octave commands)
- The Edit menu and shortcuts work on selected notes as in the piano roll: delete (Delete), cut, copy, paste, length ×2/½ (`+`/`-`; lengthening stops before the next unselected note), octave and volume up/down, tie (`L`), split (Alt+S, at the tab cursor) and glue (Alt+G).
  - If an octave change makes a note unplayable on its string, the string is chosen again.
  - With nothing selected, Delete, `L` and `+`/`-` act on the cursor note as before.
  - Locked tracks are not changed and a message says so
- Copying and pasting chords: copying in the tab keeps the split across tracks; pasting in the tab starts at the tab cursor (otherwise the original position) and puts the first layer in the first track, the next layer in the next track, and so on.
  - If a track already has overlapping notes, the existing notes are kept: a free track is used, and tracks are added up to the score's track limit if needed. Locked tracks are avoided. The status bar tells you when this happens (1.1.0).
  - If even one layer does not fit within the limit, nothing is pasted and a message says so.
  - When a chord across several tracks is copied in the tab and pasted into the piano roll, each layer goes back to the track it was copied from (1.1.0; if that track is missing or not shown in the roll, nothing is pasted and a message says so). Notes copied from one track go into the roll's current track.

### Staff

The view buttons on the toolbar are **Piano roll · Tab · Staff**. Choose Staff and the whole editing area shows the staff wrapped into lines like a printed score, and you can enter notes there too. Notes you enter go into the same song as the piano roll and tab. The details are in [chapter 12, Staff in detail](#staff-in-detail).

Use the ⇆−/+ buttons at the bottom right to make bars narrower or wider (moved from the header in 1.1.5).

1. Click a note or an empty spot of the track you want to write in to place the edit cursor.
2. Turn on **Note entry** (Alt+W) in the toolbar.
3. Pick the new-note length with digits 1-8 (1 whole, 2 half, 3 quarter, 4 eighth, 5 16th, 6 32nd, 7 eighth triplet, 8 16th triplet). Dot is `.`.
4. Press a note-name key A-G to enter a note of that length; the cursor moves on. The octave is the one closest to the note you just entered, and the note name follows that bar's key signature.
5. Fix the note you just entered with ↑↓ (a semitone, for accidentals) or Shift+↑↓ (an octave). 0 is a rest, + lengthens the note you just entered, and Backspace undoes one step.
6. When you are done, press Esc or click **Note entry** again to turn it off.

- Chords: during note entry, Shift+A-G stacks a chord note on the note you just entered. Chord notes go into empty tracks of the same score (the same rule as chords in the piano roll and tab).
- Re-enter pitches (Alt+E): keeps the rhythm and changes only the pitches, one after another, with A-G. Use it to fix a song imported from MIDI or one where you entered the rhythm first.
  - With Labs on, it also works in the piano roll and tab with the same key (1.1.5). See "Tap in rhythm" below.
- Input pad: on iPad and phones, turning on note entry shows length buttons, rest, ♯ · ♭, 8va · 8vb and a two-octave on-screen keyboard under the staff. Pressing **Input pad** in the toolbar opens it right away, switching from the Select tool to note entry.
- MIDI keys: with note entry on, notes go in at the cursor like step input in the piano roll. With Labs on, MIDI keyboard recording also works in the staff (1.1.5). With Labs off, record in the piano roll or Tab.

### MIDI keys

Turn on Tools → **Connect MIDI keyboard** and connect a MIDI keyboard to use step input, one note at a time. Notes go at the play cursor (or the end of the selected track if there is none) with the **New note** length, and the input position moves on by that length. The time you hold a key is not recorded as the length.

- Keys held together are entered as one chord when you release one of them (they do not have to go down at exactly the same moment).
  - The highest note goes into the current track and the rest go, from high to low, into the following tracks of the same score (locked tracks are skipped).
  - If there are not enough following tracks, tracks are added up to the score's track limit; notes beyond the limit are not entered and a message says so.
- While MIDI keys are on, number keys pick the new note length directly: 1–6 are whole, half, quarter, 8th, 16th and 32nd notes, 7 and 8 are 8th and 16th triplets, 0 is a rest (moves the cursor on by the new note length) and . toggles a dot. Number keys then change the new note length instead of the grid (not in text fields).
- The first time you turn on MIDI keys, BiNote asks once whether to use key velocity as v. You can change it later in Settings → Input → "Velocity → v".
- In Chrome and Edge on Windows, turn off Tools → **Connect MIDI keyboard** before you unplug the keyboard. Unplugging it while connected can freeze the browser. If that happens, end the browser in Task Manager and open it again.

> [!NOTE]
> We recommend Chrome or Edge on PC. MIDI keyboards do not work in Safari (Mac and iPad) or in other browsers on iPad.

---

## 5. Editing notes

### Changing selected notes

| Task | How |
|---|---|
| Move one step | Arrow keys |
| Octave up / down | Shift+↑ / Shift+↓ |
| Volume up / down | Alt+↑ / Alt+↓, Alt+wheel |
| Set volume directly | Alt+digit (6–9 → v6–9, 0 → v10, 1–5 → v11–15, Alt+\` → v0, Alt+Shift+0–5 → v0–5) |
| Length ×2 / ½ | Ctrl+] / Ctrl+[, + / - (numpad +/− too). With no notes selected, doubles / halves the new-note length (toolbar length picker). Notes you didn't select are never removed; a note is lengthened only up to the next one |
| Add/remove dot | `.` (numpad `.` too). Adds or removes a dot on the selected notes (quarter ↔ dotted quarter); with nothing selected, on the new-note length. Lengths that cannot be one token, such as triplets or tied lengths, are left as they are. If the dotted note would overlap the next note, nothing changes and a message says so (no partial lengthening; the next note is never moved or removed) |
| Exact length | Type an MML length (8, 8., 16..) or a fraction into the selected-note box in the status bar and press Enter. Fractions are in whole notes, so `1/7` is one seventh of a whole note. Only lengths that can be written exactly for the game as lengths 1–64 (up to one dot) joined with & are accepted; others (such as `1/100`) are not applied, and the reason is shown |
| Tie / untie | Alt+L |
| Split | Scissors tool, or Alt+S at the edit cursor |
| Glue | Alt+G (makes touching notes of the same pitch one note for editing; different from tying with &) |
| Copy / cut / paste | Ctrl+C / Ctrl+X / Ctrl+V (pastes at the edit cursor) |
| Paste in place | Ctrl+Shift+V (pastes at the bar and beat it was copied from; for moving a part to another track) |
| Select several tracks (piano roll) | Set a loop range with Shift+drag, then Alt+A (Edit → Select ▸ → Select all tracks in range), or Alt+drag with the select tool (Ctrl+Alt+drag with other tools). Selects the notes starting in that time on every track shown in the roll (without a loop range, Alt+A uses the time the selected notes span); copy, cut, delete and paste keep each part on its own track. Drag any one of the selected notes (on any track) or press the arrow keys to move the selected notes on all tracks together (one undo step; nothing moves if a locked track is included) |
| Duplicate | Ctrl+D. Places one more copy of the selected notes right after them (shifted by the span from the first start to the last end) and selects the new notes. Press again to add another copy after that. Notes you copied earlier stay on the clipboard. In tab, chords are duplicated with their track split |
| Widen Select all (1.1.0) | Press Ctrl+A repeatedly (explained below) |
| Select all notes before / after the cursor | Shift+Home / Shift+End (the selected track in the piano roll and staff, every track of this score in the tab). Selects all notes of the selected track that start before the edit cursor (play cursor) / at the cursor or after it. Without a cursor, the start of the first selected note is used |

The arrow keys work even when the focus is outside the roll, for example right after you press a toolbar button (except in text fields, menus and lists; 1.1.0).

Widening Select all (1.1.0)

- Press Ctrl+A once to select all notes of the current track. With all of them selected, press it again for every track of this score, and once more for every track shown in the roll. If only some notes are selected, it starts from the first step.
- In the tab, the first press selects this score. The staff widens in the same order as the piano roll, and the last step is every track drawn in the staff (1.1.0).
- You can also go straight there with **Select all in this score** and **Select all shown tracks** under Edit → Select ▸ (no default keys; set them in the key settings).
- The status bar shows what is selected, such as "124 notes selected · current track" or "480 notes selected · this score (4 tracks)".
- With notes on several tracks selected, commands such as delete, copy, cut, octave, volume, length, dot, triplet, duplicate, tie, split, glue and the arrow keys apply to every selected track. Glue joins notes within each track.
- The slide, grace note, trill, cut short, bend, ghost note and harmonics windows also apply to every selected track, one track at a time (1.1.0). The arpeggio works only within one score, and a message explains why if notes in two or more scores are selected.

Editing in the staff: in the Staff tab, clicking a note selects it too (Shift or Ctrl+click adds or removes, dragging from an empty spot selects a box), and the commands in the table above work on the selected notes as in the piano roll: delete, copy, cut, paste, ↑↓ semitone, Shift+↑↓ octave, length ×2 · ½ · dot, split (Alt+S), join (Alt+G), duplicate (Ctrl+D) and tie (&).

- Select notes across tracks with a box dragged from an empty spot, Alt+click (notes starting together at that spot) or Alt+A (the loop range).
- The techniques & ornaments windows and the length tools (set length, triplets, extend to next note, align to grid) work as in the piano roll (1.1.0).
- The details are in [chapter 12, Staff in detail](#staff-in-detail).

### Techniques & ornaments

The windows under **Edit → Techniques & ornaments ▸** are the same in the piano roll, tab and staff, and the same notes give the same result in each view (staff from 1.1.0). The Applies to line at the top of the window shows how many notes on how many tracks it will change.

- They work on the selected notes. If notes on several tracks are selected, each track is handled on its own, in one undo step. The arpeggio collects its chord from one score, so it needs the selection to stay within one score.
- With nothing selected they use the notes at the cursor: the current track's notes starting there, or in the tab the note on the cursor string (the whole chord if that string has none). Those notes are selected first so you can see what will change. The arpeggio always uses the whole chord in the tab.
- Pieces of the same pitch joined with `&` count as one note. Picking any piece changes the whole joined note, and the result is the same as if it had been one long note. Notes of different pitch joined with `&` (a slide) are still separate notes.
- Notes also selected on hidden tracks are left out, and the window says how many.
- If the selected notes are on several lines (tracks), the window shows a checkbox for each line. Only ticked lines change. When you edit the result again later, the unticked lines are remembered.

Arpeggio (Edit → Techniques & ornaments ▸): select notes and open it to spread their chords out in order.

- There are three styles. **Spread on one track** places the chord notes one after another on the selected track (chord-track notes can be removed or kept); **Roll (keep original lengths)** keeps the original chord notes and only delays their starts in order; **Repeat across tracks** plays again every note length, cycling through the score's tracks (adding tracks within the track limit if needed).
- Chord notes come from notes starting together / selected notes only / a chord name (Major, Minor, 7, M7, m7, sus4, sus2, dim, aug, add9), and you pick the order (up, down, up and down, random), note length (including the triplets l3, l6, l12, l24, l48 and your tuplet, sorted by length), octave span (1–3), and repeat.
- **Separate length** gives the lowest note, the highest note, or both a different length.
- The length is the gap until the next note, so lowest 8 with note length 16 plays the bass as an 8th and then the upper notes as 16ths (spread and repeat), or waits an 8th after the bass and rolls the upper notes 16ths apart (roll).
- Lowest and highest mean within one pass of the order.
- Check the preview and apply; one undo reverts it.
- For notes starting together, tick the **Tracks in the chord** above the preview (the selected track is always in).
- From the first to the last start of the selected notes, every place where ticked tracks start notes together becomes a chord, so selecting a single note uses the whole chord at that place.
- A chord lasts until its latest-ending note, so a long bass note is not cut short.

- A rolled chord (the wavy line in guitar music) is Roll + 64th.
  - No new notes are made: the original chord notes stay in place (same track, volume and tab string) and only their starts are delayed in order, each keeping its original end.
  - Up = low notes first (from the guitar's 6th string), Down = high notes first.
  - Opened from the tab view, the order follows string order instead of pitch: Up plays from the bottom string to the top, so a voicing where a higher string holds a lower note (such as an open string) comes out in hand order (the same goes for spread, cycle and up-down).
  - Roll ignores octave span and repeat. Notes starting together rolls the whole chord at each spot, Selected notes only rolls just the selected notes, and Chord name falls back to notes starting together because it would need new notes.
  - In the tab view the selected notes on every string (or the chord at the cursor) are used together, even though each string is its own track.
  - Notes too short to delay are left as they are.
- Repeat across tracks makes new notes, but notes at the same pitch as an original note take its track, volume and tab string, and a chord whose original notes would be shortened is not made (a message says so). Unticked tracks are neither read nor changed.
- It also works in the tab view: the notes selected in the tab, otherwise the chord at the tab cursor (notes of the same score starting there).

Slide (Edit → Techniques & ornaments ▸): makes a guitar-like slide.

- **Between two notes** fills two adjacent notes with short in-between notes a semitone apart; **Slide in / Slide out** starts a note a few semitones below (or above) or falls off at its end.
- The notes are joined with `&`, so the pitch changes without re-striking.
- Pick the slide length and step length (Auto splits it to fit the game's shortest note length and skips semitones if needed).
- Places more than 24 semitones from the first note of the chain are not made, and BiNote warns you when a long upward slide may cut off at the end of the sample.
- Each in-between note adds a few characters, so check the character count in the dialog.

- Opens from both the piano roll and the tab view. In the tab view it uses the selected notes, or the whole chord starting at the cursor when nothing is selected.
- **Slide in and out** adds both to one note (tab `/14\`, `\14/`). Each side has its own direction (from below/above, down/up), distance (frets = semitones) and length. The slide-out notes are taken from the end of the note.
- **On the beat** (default) takes the slide in from the start of the target, so the target sounds a little late. **Before the beat**, like grace notes before the beat, takes it from the tail of the previous note (or rest) so the target lands on its beat. If the previous note would be left shorter than l64 or can't be written exactly, that note is skipped.
- With a chord selected, every string (track) slides on its own track at the same time.
  - Sliding into a whole chord from nothing (e.g. `2/1/2/1/`) takes one step, and selecting two chords with **Between two notes** slides each string from the first chord to the next.
  - No tracks are added, so the chord limit stays the same.
  - When the selected notes are on several lines, untick lines under **Lines (tracks) to slide** to slide only some of them (like "Tracks in the chord" for arpeggio).
  - Unticked lines are left as they are, and Edit again remembers which lines were left out.
- Break where the timbre changes (on by default): when notes joined with `&` cross a sample zone boundary (o3e, o4e, o5f, ..., differs per instrument), the game plays the later note at a wrong pitch.
  - All 13 pitched instruments have been checked in the game. Crossing a boundary upward makes the later note sound too low, and crossing downward makes it sound too high by the same amount. Returning to the zone of the note that was struck brings the right pitch back.
  - The amount is 12 semitones (one octave) on most instruments, 7 on violin, and on cat harmonica 5 at o5g and 4 at o5b. Crossing two boundaries adds them up. Flute is also off at o4c; the timbre is the same there, so the timbre boundary lines do not show it. The preview plays the written pitch.
  - When on, the `&` in the new chain is dropped there and the note is struck again.
  - When off, it is marked with a red dashed line in the preview.
  - The preview sound is not changed, because sound pack samples differ from the game; it is only marked.
- An existing `&` that crosses a timbre boundary shows up in the song checks. **Break all** in the checks panel removes all of them at once (one undo; locked tracks are left alone). The slide tool never removes an existing `&` on its own.

Add grace notes (Edit → Techniques & ornaments ▸): adds short grace notes before the selected notes (the main notes).

- In the piano roll it uses the selected notes; in Tab, the selected notes or, with nothing selected, the note at the cursor.
- Enter pitches separated by spaces: in Tab as fret numbers on the main note's string (for example `6 8` before a note on fret 6), in the piano roll as semitones from the main note (for example `-2` or `-1 +1`).
- One grace note is made per number. Pick the grace note length from l64, l48, l32, l24 and l16.
- MML has no zero-length grace notes, so one side really gets shorter.
- **On the beat** (default) puts the grace notes on the beat and starts the main note that much later; if the main note is a chord, the same player's chord notes on other tracks start later too, and other players are left alone.
- **Before the beat** keeps the main note on the beat and takes the time from the end of the previous note (or rest); it cannot be used on the first note of the song or when the previous note is too short.
- Shortened notes keep at least the game's shortest length (l64) and only lengths that can be written exactly are used, so the length list shows the most grace notes that fit (for example 7 at l64 on an eighth note), and more than that is refused.
- If you select chord notes on several tracks, each track gets its own grace notes (pitches counted from its own main note).
- Turn on **Tie with &** (off by default) to join the grace notes and the main note with `&`, so the pitch changes without re-striking (like a hammer-on or pull-off). If that `&` crosses a timbre boundary, the window shows how many places do.
- Notes that are tied into (not struck again) get no grace notes.
- When the selected notes are on several lines (tracks), tick the lines to use under **Lines (tracks) for grace notes**; untick the top line to put grace notes on the lower one only (for example the bass).
- On the beat, unticked chord notes struck at the same time are still delayed together.

Trill / tremolo (Edit → Techniques & ornaments ▸): splits the selected notes into several short notes of equal length.

- Game MML has no trill sign, so the notes are really split.
- Notes are picked the same way as for grace notes (the selected notes in the piano roll; in Tab, the selected notes or, with nothing selected, the note at the cursor).
- A **trill** alternates the main note with another note.
- Enter the other note in Tab as a fret number on the main note's string (for example `7` for a note on fret 5), in the piano roll as semitones from the main note (`+1` half step up, `+2` whole step up, `-1` half step down).
- If you select a chord, each track gets its own trill (counted from its own main note).
- A **tremolo** repeats the same note, and every selected chord note is repeated on its own track.
- Speed is picked as the note length (l64 to l8), so it follows the tempo; the dialog also shows how many notes per second that is at the tempo of the first note.
- If the main note doesn't divide evenly, the leftover goes to the last note (for example a triplet quarter split at l32 becomes four l32 and one l24).
- Nothing is rounded, so a note is skipped, with the reason shown, when the last length can't be written exactly or the main note is shorter than twice the note length.
- Trills also have **Start on the other note**, **End on the main note** (a final other note is merged into the main note before it) and **Tie with &** (changes pitch without re-striking and fades like a hammer-on).
- Splitting adds many notes and characters (one quarter note split at l32 goes from about 2 to 13 characters), so the dialog shows how many characters are added and whether the limit is passed.
- If the other note is outside the instrument's range, the game folds it by an octave and the interval changes, so that note is skipped.
- The tab string stays as on the main note, and v also stays as on the main note while v shape is All the same (the default).
- **v shape** changes how loud each split note is: All the same (default), Every other softer, Accent first note, Accent each beat (notes starting on a quarter-note position), Getting louder and Getting softer.
- Softer notes are **Softer by** steps below the main note's v, and **Lower all by** lowers every split note (for when fast re-striking sounds too loud). v stays within 0-15, and each v change costs 2-3 more characters.
- Staccato makes each note sound for its first half and leaves the second half as a rest (note length l32 or longer; notes tied to the next note are skipped; not combined with Tie with &; on a track's last note the last piece is not cut, so the song end doesn't get shorter).
- With Tie with &, the game plays the chain at the first note's v, so v shape is not used and only Lower all applies.
- If the chosen speed is fast enough to blur in the game (more than 20 notes per second, 12 for violin and flute), a message says so.
- Measured in the game, Getting louder and Getting softer come through most clearly, Accent each beat moderately, and Every other softer is hard to hear when fast.
- Staccato keeps the same loudness and sounds clearer.
- Fast re-striking sounds louder than one note and doesn't fade, so **Lower all by** defaults to **Auto** (one note −3, chord −5).
- When the selected notes are on several lines (tracks), tick only the lines to use under **Lines (tracks) to split**.
- Tremolo splits only the ticked lines, and a trill goes on every ticked line too (untick the other lines to trill one line only).
- Unticked lines stay as they are, and Edit again remembers which lines were left out.

Restore original / Edit again (Edit → Techniques & ornaments ▸): notes made with the arpeggio, slide, grace note or trill dialogs keep a record in the song, so you can still change them after other edits.

- Select at least one of those notes (with nothing selected, the notes at the cursor; in the tab, the chord there) and choose **Restore original** to remove the made notes and put the original notes back (one undo step).
- For an arpeggio, a window lets you tick which tracks to restore.
- Leaving out a track the chord notes came from keeps its original notes out; leaving out the arpeggio track keeps the arpeggio so you can restore it later.
- Slides and grace notes are restored straight away.
- **Edit again** reopens that dialog with the settings it was made with, on the original notes.
- Applying new settings restores and remakes in one undo step, and Cancel changes nothing.
- The dialog's **Restore original** button restores on the spot.
- If you changed some made notes by hand afterwards, BiNote tells you how many and they go back too.
- If you transposed or moved the whole song, the original notes move with it.
- If notes added later sit where the originals go, or another dialog was used on top (grace notes on arpeggio notes, for example), nothing is restored and the notes in the way are selected.
- The record is saved only in project files (.mme); MML, 3MLE, .mmi and MIDI output and the character count stay the same.
- Songs opened from .mml and other formats, notes made before this feature, and pasted copies are plain notes.
- For such an arpeggio, select its notes and choose **Recognize as arpeggio**: BiNote guesses the style, order, length and original chords from the layout and keeps a record, so Restore original and Edit again work afterwards.
- It looks for joined notes of the same length (spread on one track) or notes that start one step later in turn across tracks of the same score (repeat across tracks, roll).
- Each original chord is guessed as notes lasting the whole chord; for a spread, the lowest note goes on that track and the rest on tracks of the same score that are free there (chord notes still on other tracks stay as they are).
- Only the selected notes are checked, never the whole song, and the guessed chords are shown before anything is added.
- No notes change, and one undo removes the record.

### Whole-song editing

- Transpose (Alt+P): moves the selected notes, this track, this score or the whole song by semitones or octaves.
  - It tells you in advance how many notes will be range-folded in the game.
  - For this track, this score or the whole song, the **Bars** row works as in Adjust volume: **Selected bars only** (the bars the loop range covers) or **Type bars** (`12-16, 20`) moves only the notes that start inside those bars.
  - A note tied with & into a later bar moves with its whole chain, and notes tied in from an earlier bar stay as they are.
  - In Tab you can also move only the selected notes; when a note can no longer be played on its string, another string is picked, as with Octave up / down.
  - Moving the whole song also moves the key signature (1.1.5). If you chose bars, only the key signature in those bars moves. To move only the notes, turn off **Move the key signature too**. The option is not shown when the song has no key signature.
  - Transpose, Adjust volume, Chord attenuation and Major/minor change start with **Selected bars only** when there is a loop range and no notes are selected (1.1.5). To change every bar, choose **All bars**. The range that will change is shown next to the apply button.
- Compare instruments and keys (1.1.5, Labs → Whole song → Compare instruments and keys…): compares how the song would sound in the game, and how many characters it takes, in other keys and on other instruments, then applies your choice in one step. The piano roll, tab and staff use the same window, and **Command search** opens it too.
  - Choose a shift from −6 to +6 semitones under **Key (whole song)** on the left, and an instrument for each score under **Instrument** on the right. The lists are linked: selecting in one recalculates the other. On phones they are split into **Key** and **Instrument**.
  - Each row shows these values. The best value in a column is green.
    - **Folded notes**: notes outside the instrument's range, heard in another octave in the game
    - **Timbre boundary crossings**: places where the timbre changes between two notes with no rest between them. Places joined with & are listed beside the number.
    - **Long notes that end early**: notes whose ending is silent because the instrument's sound runs out first
    - **Characters**: click to show each track. The number of tracks over the limit is shown too.
    - **Notes not on the tab**: shown only when a score has a tuning set
  - When you change the instrument, the octave with the fewest folded notes is used. Change it with **−** and **+** on the selected row.
  - **Suggested** only considers range and how long the sound lasts. Use **Listen** to check whether the timbre suits the song. It plays the selected version from the playhead and does not change the song.
  - **Apply** changes the notes, instruments and key signature together, and one undo restores them. Percussion is not moved. The instrument of a score with a locked track cannot be changed.
  - Instruments not measured in the game, such as Daegeum and Geomungo, show **Not yet measured**. If the original recording is open, changing the key makes the song differ in pitch from it.
- Key lock (piano roll and Tab toolbar **Key lock**, Alt+K): when on, new notes get the key signature's sharps and flats.
  - Clicking the F row in G major enters F#, and the B row in F major enters B♭.
  - Clicking a black-key row outside the key enters the natural (the note below in sharp keys and C major, the note above in flat keys).
  - Dragging a note up or down or moving it with ↑↓ steps within the key, so a whole chord stays in the key (notes outside the key move by the same semitones as the grabbed note).
  - Moving only sideways keeps the pitch. Rows outside the key are shaded in the roll.
  - Drum, bass drum, snare drum and cymbal tracks do not follow the key signature, because the pitch chooses the sound (1.1.5). Notes go in exactly as entered and ↑↓ moves by a semitone. **Note entry** and **Re-enter pitches** on the staff also give F natural for F.
  - Existing notes are not changed; to enter an accidental, turn it off for a moment with Alt+K.
  - Pick the key in the box that appears next to it; it changes the key at the playback cursor (the whole song if there is no key change).
  - Key signatures are saved only in the project (.mme); MML output and sound do not change.
  - For a key change mid-song, add a key signature on the Event row below.
  - Note letters (c-b) typed in the MML editor or entered with the MML keypad also get the key's + or - at the cursor (typing `f` in G major gives `f+`).
  - Typing + or - right after replaces the added one, so you never get `f++`.
  - Nothing is added inside comments.
- Fit to key signature (Song → Change all at once ▸): fits only the notes outside the key in the selected notes, this track, this score or the whole song to the key signature there (white keys get the key's sharp or flat; black keys outside the key move to the natural).
  - For this track, this score and the whole song you can narrow it with the **Bars** row (Selected bars only, Type bars) as in Adjust volume; only notes that start inside those bars are fitted.
  - The window shows how many notes will change, and one undo reverts it.
- Track MML volume (v) (1.1.5): raises or lowers the volume of a whole track by 1 without opening a window. Right-click or long-press a track; the −/+ buttons and the current range (`v5-v12`) are at the top of the menu. The menu stays open, so you can keep pressing. **MML volume (v)** in a score row's menu changes every track in that score.
  - The same buttons are on the track rows of the Mixer tab and the Per-track volume panel, and in the inspector. The shortcut is Ctrl+Shift+↑/↓ (current track). It works the same in the piano roll, tab and staff views.
  - Whole song, instrument or score at once (1.1.5): in the left list of the new layout, click **Whole song** to get −/+ buttons for the whole song and for each instrument in the inspector, or click a score to get them for that score and each of its tracks. The instrument buttons change every track that uses the instrument, even in different scores. Each press is one undo step.
    - On phones and in the previous layout, open Song → **Song and score MML volume (v)…**, or the same item in a score row's menu (right-click or long-press). It works in the new layout too.
    - When the inspector is collapsed, the selected **Whole song** or score row shows a **Volume** button. Click it to open the same panel for that range.
    - It works the same in the piano roll, tab and staff views. The up and down commands are in Command search and have no default shortcut; you can set one in Settings → Shortcuts.
  - Selected bars only (1.1.5): set a loop range and the **Selected bars** section in the inspector shows the bar range, length, number of notes and −/+ buttons. They change only the notes that start in those bars, in the track, score or whole song you chose in the left list. If the range starts or ends inside a bar, the whole bar is included.
    - Drag along the bar numbers in the piano roll and tab. On the staff, select notes and use **Loop these bars**. On phones and in the previous layout, the same section is in **Song and score MML volume (v)…**.
  - Choose several tracks yourself (1.1.5): Ctrl+click tracks in the track list, or choose **Select together** in the track menu (long-press on touch), to select them together with the track you are editing. They can have different instruments and be in different scores. The inspector title changes to, for example, **3 selected tracks**, and the −/+ buttons change all of them. The −/+ buttons at the top of their track menus and Ctrl+Shift+↑/↓ do the same.
    - If you also selected bars, the −/+ buttons under **Selected bars** change only those bars of these tracks.
    - They stay selected together when you click another track to edit it. To let go of all of them, press **Clear** in the inspector. The volume lane also draws on all of them.
    - If one of them is locked, the volume cannot be changed.
  - Differences between notes are kept, and each press is one undo step. Silent notes (v0) don't change, and lowering stops at v1. If notes reach v15 or v1, BiNote tells you how many. Notes at the limit lose their difference, so use undo to go back.
  - **Per-track volume** (the dB fader) applies only when listening in the app. **MML volume (v)** is part of the song and reaches the MML and the game.
  - Locked tracks can't be changed. If any track in a score is locked, **MML volume (v)** in the score row's menu is unavailable too.
- Adjust volume (Song → Change all at once ▸): changes the v of the selected notes (piano roll or tab), this track, this score or the whole song.
  - **One value** sets every note to the same v, Shift up/down moves the current v by ±steps (stops at v0–v15 and tells you how many notes hit the limit), and **Target dB** treats v15 as 0 dB and picks the nearest v by the loudness law measured in game, dB = 40·log10(v/15) (−6 dB ≈ v11).
  - The dialog shows how many notes change and the v range now and after; one apply is one undo step.
  - The game ignores v after &, so a & chain changes together with its first note (selecting only a middle or last note of the chain changes the whole chain too).
  - You can also select all notes of a track first with Select all (Ctrl+A).
  - For this track, this score or the whole song, the **Bars** row narrows which bars change.
  - **Selected bars only** uses the bars the loop range covers (Shift+drag on the roll, or drag the bar number row), and **Type bars** uses bars you write like `12-16, 20` (`20-` means from bar 20 to the end; numbers match the bar number row).
  - Only sounds that start inside those bars change.
  - Notes tied in with & from an earlier bar play at their first note's v, so they stay as they are (a chain that starts inside and continues into a later bar changes as a whole).
- Chord attenuation (Song → Change all at once ▸): counts how many notes of the same score sound together and lowers the v of notes in chords from their current v.
  - The more notes play at the same v, the louder they are in game, so this keeps chords from sticking out above single notes.
  - The range (selected notes, this track, this score, whole song) and the **Bars** row work like Adjust volume; notes outside the range still count as sounding together when they are in the same score.
  - **Include overlapping notes** (default) counts not only notes that start together but also notes already ringing and notes rolled in within the **Roll width** (default 1/16).
  - It uses the largest number of notes sounding at once from the note's start through the roll width, so every note of a rolled or smeared chord is lowered as one chord, while a fast single line has one note at a time and is not lowered.
  - **Same start only** counts only notes starting at the same spot, like the chord attenuation of MIDI import.
  - **Count separately** picks **Pitch gap** (upper and lower apart when the notes sounding at that moment have a gap of 8 semitones or more, default), **Track role** (melody, bass and the rest apart) or **Whole score together**.
  - **Lower by** picks **Steps** (default 2 notes −1, 3 notes −2, 4+ notes −3, the same as MMLCS chord attenuation, editable) or **Loudness law** (following the measurement that twice the notes at the same v is 3 dB louder, the v that makes the whole chord as loud as a single note), and never goes below the **Lowest** v (default 5; notes already below it stay as they are).
  - With **Start from** set to **One value for all**, the chosen notes are first set to that v and then lowered.
  - The dialog shows how many notes change, counts per number of notes sounding together, how many notes were counted higher than with same start only, and the v range now and after; one apply is one undo step.
  - A & chain counts as one note ringing to the end of the chain and changes with its first note's v (the game ignores v after &).
  - Running it again where you already attenuated lowers the notes again, so undo first or use One value for all.
  - Your settings are remembered in this browser.
- Split / merge tracks: move selected notes to another track (or a new track), merge a score's tracks into one, or re-split them by pitch. Overlapping notes are not moved and stay where they are.
- Insert bar / Delete bar: inserts or deletes one bar at the play cursor (all tracks, tempos and time signatures move together).
  - In tab view it uses the tab cursor. With no cursor (after pressing ⏮ Back to start, or right after opening a song) it works at the start of the song.
  - Pressing ⏮ also scrolls the roll to the start, so you see the inserted bar right away.
  - The buttons are always on the toolbar (in the same place in the piano roll, tab and staff, right after the tools; when the toolbar overflows they stay in place and only drop their text, leaving the + and − icons between two bar lines), and they are always in **Song → Bars & time signature ▸** too (just above Delete bars…), whatever the screen width or view (piano roll or tab).
  - The shortcuts are Alt+I to insert and Alt+Shift+I to delete; you can change them in key settings.
  - Inserting at the very start of the song keeps the first tempo at the start, so the inserted bar plays at that tempo.
  - Tracks with no notes after that point (a tempo-only track, a track that keeps the score length with trailing rests, and so on) also have their source tempos (t) and trailing rests pushed or pulled.
  - Tracks whose notes move get their MML text rewritten (spacing is lost; comments and line breaks stay in place), and the length the source kept with trailing rests is kept.
  - When you use the reference audio or a background video, the reference offset and the background video offset move by the same rule as Delete bars: inserting at the very start of the song or before the reference (video) starts moves them by the real length of the inserted bar (seconds at that tempo); inserting while it is playing leaves them as they are and the status bar tells you from which bar it is out of sync.
  - Undo restores them too.
- Delete bars (Song → Bars & time signature ▸): deletes several bars at once.
  - As in the Bars row of Adjust volume, pick **Selected bars only** (the bars the loop range covers) or **Type bars** (`12-16, 20`; `20-` means from bar 20 to the end of the song).
  - The bars are deleted from every track and later notes, tempos, time signatures and markers are pulled forward; even several separate ranges are one undo step.
  - The dialog shows how many bars and notes will be deleted and how many notes crossing a bar line keep only their outside part.
  - If arpeggio, grace note, slide or trill notes fall in the deleted bars, that record is cut and can no longer be restored or re-edited (the notes stay as they are; Delete bar does the same).
  - When you use the reference audio and the deleted bars come before the reference starts playing, or start at the very beginning of the song, the reference offset moves by the real length of the deleted bars (seconds at their tempo) so the rest of the song stays aligned, and undo restores the offset too (Delete bar does the same).
  - Deleting bars while the reference is playing cannot be fixed with one offset, so the offset stays as it is and the dialog tells you from which bar the song is out of sync with the reference (Delete bar shows it in the status bar); realign it afterwards with the offset or Align bar line.
  - The background video offset moves by the same rule (undo restores it too), and deleting bars while the video is playing tells you from which bar the song is out of sync with the video.
  - If a track is locked, you are asked first.
- Song info (top of the Song menu): enter the song's title, author and memo. They are saved together in 3MLE, MabiIcco and project files. In 3MLE files the author goes into the Source field and the memo into the Memo field; MabiIcco files get only the title and author. Those two formats use one-line fields, so line breaks become spaces. It can be undone.
- Track lock: click the lock to stop a track from being edited in the roll, tab or editor. Selecting and copying still work. If a locked track is in the range of a transpose, it is moved too after you confirm. The padlock next to the Select tool in the toolbar (for dragging selected notes) is a different feature from the track lock.

### Undo

Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z). Whole-song commands are undone in one step.

---

## 6. Tempo, meter and markers

### Event rows

Two rows above the roll show tempo, meter and markers. They are on from the start; turn them off or on with View → Show ▸ → **Events** (your choice is remembered).

- Double-click an empty spot (long-press on touch) or right-click a label to add or edit.
- Drag a label to move it. Over a tempo label, the wheel changes it by ±1 (Shift ±10), and Del deletes it.
- Keyboard: Alt+B adds a tempo at the cursor, Alt+M a marker
- Book cut markers (1.1.5, Labs): mark where the song must be split into score books. The split always cuts there, and it is saved with the song. It works the same in the piano roll, tab and staff.
  - Place the edit cursor and press Alt+Shift+M; press it again to turn it off. In the menu it is Song → Fit the character limit ▸ → **Split score books at cursor**.
  - For an existing marker, turn on **Split score books here** in the tempo, meter and marker window, or use the scissors button in the marker list. Without a name it is called "Book cut".
  - To delete one, press **More** (the down arrow) at the end of its row in the marker list, then **Delete marker**. The split you set with it is cleared too, and other book cut markers stay. When you delete all of them, every fixed cut is released and splitting is automatic again. Undo brings back the markers and the split together.
  - The piano roll and tab show scissors before the name in the event row; the staff shows scissors and the name above the staff. A thick line marks the spot. In the staff, double-click the name (long-press on touch or pen) to open the window.
  - A marker at or before the first note, or with no new note after it, can't be used and is dimmed.
  - Copies made by duplicating a section or joining another song have it turned off. It isn't available under Mabinogi rules, where books are split by character count only.
- Key signature: turn on the **Key** box in the window and pick a key; it applies from here to the next key signature (key change mid-song). Key labels (e.g. `G/e`) appear on the lower row; drag them to move or press Del to delete. Inserting or deleting bars moves them along like tempo and meter.

### Time signature

Song → Bars & time signature ▸ → Change time signature (the toolbar **Meter** field works the same). The change starts from the bar containing the play cursor (or from the start of the song if there is no cursor). In the tab view it starts from the bar containing the tab cursor. 6/8, 9/8 and 12/8 show three eighth notes as one beat.

### Tap tempo

Song → Tempo → Tap tempo. Play the original (or a video) and press the T key or [Tap] on the first beat of each bar; the tempos are set when playback stops.

- If the first beat is hard to hear, switch to **Per beat** and tap along as if counting beats.
- The first tap snaps to the nearest bar line (or beat, with Per beat), and that position does not move.
- **Smooth jitter** in the tap tempo bar (Light 30ms · Normal 60ms · Strong 100ms): taps that drift within the chosen range are treated as hand jitter and merged into one tempo. This also reduces the number of tempo commands and MML characters.
- Resume: type a bar number in **Bar to resume from** and press **Resume**. Playback starts one bar earlier and the taps continue from the one you press on that bar's downbeat. Tempos you already applied stay, and after applying the last tapped bar is filled in. If you move the play position or a loop jumps back while tapping, the taps so far are applied before a new run starts.
- Tempos are integers, so they are rounded; the rounding error is carried into the next bar, so the drift does not build up over many bars.
- Odd taps (Off · 10% · 20% (default) · 35%): after applying, intervals that differ from their neighbours by more than this (missed or double taps) are listed as bar buttons. Pressing one jumps there. Nothing is changed. Raise the threshold or turn it off for jazz, rubato or fast songs.
- Speed (100% (default) · 85% · 75% · 60% · 50%): slow fast songs down while you tap.
  - The original, the MML and the background video slow down together, and taps are measured in song time, so they are entered as the real-speed tempo (tapping every 2 s at 50% means 1 s in the song).
  - Hand jitter shrinks by the same factor. The original drops in pitch like tape (75% ≈ 5 semitones, 50% = one octave), but the beats stay exactly in place.
  - The one-bar lead-in of Resume plays at the same speed, and odd taps and snap to waveform work as usual.
  - Changing it during playback restarts from the current spot at the new speed; closing the tap tempo bar returns to the playback speed chosen in the menu next to the play button (see Playback in chapter 3).
  - **Taps on close** (Discard (default) · Ask · Apply) sets what happens to taps not yet applied when you close the bar.
- Snap to waveform (Off (default) · ±30ms · ±60ms, with the original loaded): after applying, only taps where the score has a note starting on that beat are checked for a nearby onset in the original, and you are asked whether to **Snap**. Nothing changes before you press it, and one undo reverts the snap.
- **Bar line drag** in the original bar: **From the front** (default) changes the tempo from the previous tempo change up to the dragged bar line and shifts everything after. **Both sides only** keeps the previous and next bar lines in place and recalculates only the two bars on either side (for fixing one spot after tapping). The new tempos are shown next to the bar line while dragging.

### Cleaning up tempos

- Change all tempos: sets every tempo in the song to one value (**All to**), shifts them all up or down (**± BPM**), or scales them by a percentage (%).
  - The **Bars** row picks where: **All bars**, **Selected bars only** (the bars the loop range covers; chosen from the start when a loop range is set) or **Type bars** (`12-16, 20`, several separate ranges at once).
  - When the loop range does not sit on bar lines, **Loop range as is** is offered too.
  - The changed tempo goes at the start of the chosen bars and the old tempo comes back at their end, so the speed outside them stays as it was.
  - **Keep real time** also applies only to the chosen bars, and later notes move by however much they grew or shrank.
  - The MML text of every score is updated too, and BiNote warns you before anything leaves the game tempo range (t32–255).
  - One Ctrl+Z undoes it. If a score has no place to put the range-edge tempo (only spots that would change its end length, or n notes that can't be split), that score's text is left as is and BiNote tells you which score it was.
  - Turn on **Keep real time (adjust note lengths too)** to scale note lengths and time signatures by the same ratio as the tempo, so the song sounds just as fast.
    - For example, t120 → t60 turns quarter notes into eighth notes, and t120 → t240 turns them into half notes.
    - With several tempos, each one gets its own ratio.
    - With a loop range set, only that range changes and the notes after it shift by however much it grew or shrank.
    - The MML text of changed tracks is rewritten, so spacing is lost; comments and line breaks stay in place.
    - If a length can't be written exactly as a game length (e.g. t120 → t100), nothing changes and the window tells you which track, bar and beat.
- Double or halve the notation (1.1.5, Labs → Tempo ▸): doubles or halves note lengths together with the tempo. The speed you hear and the time signature stay, and the number of bars changes. Piano roll, tab and staff use the same window.
  - Example: eighth notes at t120 become quarter notes at t240 with **Double**, or 16th notes at t60 with **Halve**. Use it when a transcribed song came in with the beat twice as fast or slow.
  - To change the time signature as well, use **Keep real time** in **Change all tempos**.
  - Before you apply it, the window shows the new tempo, bar count, number of notes and the length of the longest track.
  - If you pick only some bars, the window shows how many bars later notes move. They still sound at the same time.
  - When halving makes a note shorter than the game's shortest length (a 64th note), **Change** is off and those places are listed. Use **Select those notes and close**, lengthen or delete them, then open the window again. To keep them, turn on **Change anyway, leaving them as lengths outside the game**; fix them in **Lengths outside the game** before using the song in the game.
  - Halving an odd tempo rounds it to a whole number, so the speed changes slightly. The window shows by how much.
  - If halved notes land between grid lines, the grid gets one step finer. Undo also brings back the grid and the loop.
- Gradual tempo (rit./accel.) (Song → Tempo ▸): game MML has no gradual tempo, so this writes stepped t changes at a fixed interval across the chosen spot to imitate rit./accel.
  - Pick the spot in the **Bars** row at the top of the window: **Loop range as is** (when the loop range is not on bar lines), **Selected bars only** (the bars the loop range covers), **Selected notes** (when notes are selected) or **Type bars**.
  - There is no whole-song choice; type `1-` if you need it.
  - Type bars takes several ranges such as `12-16, 24-25` and writes one ramp per range (touching or overlapping ranges become one). `20-` means bar 20 to the end, and `16:3-17` means bar 16 beat 3 to the end of bar 17. A beat follows the bar's time signature (a quarter note in 4/4, an eighth note in 6/8), and half beats such as `16:2.5` work too. Only the start can have a beat.
  - **Start** is **Tempo at that spot** (default, read for each range) or a value, and End is a % of the start or a value. With one range End starts as a value, with several as a %. **Slow down** fills 75% of the start and **Speed up** 125%. Also pick the interval (**Every** l1, l2, l4 (default), l8 or l16) and the **Shape** (Even, Most at the end, Most at the start).
  - **Don't split notes** (on by default) skips steps that fall in the middle of a note on any track and writes only where a note or rest starts. The remaining steps keep their values from their original positions, so the slope does not change, and no & is added, so fewer characters are used. Turn it off to split notes with & at every step (it sounds the same).
  - Before applying, the window shows a step graph, the start → end tempo of each range, scores that cannot take a tempo (such as an n note that cannot be split) and each track's character count.
    - Tempos already inside a range are replaced by the steps, and the original tempo comes back after the range (untick it to let the last step carry on).
    - Ranges whose start and end are the same, and ranges with no notes, are skipped.
    - A score that already ended or a final rest is never lengthened, and values outside the game tempo range (t32-t255) are clamped.
    - One undo reverts every range.
- Find off-beat lengths: 3MLE and MabiIcco count lengths in whole ticks, so some scores use values like `r21` (= r32.), `b19.` (= b16&b64) or an `l27` after six l28 to line up with the beat.
  - They line up there, but BiNote and the game play exact lengths, so everything after them drifts slightly.
  - This window finds only groups that pass a 16th or 8th-triplet spot by a tiny amount (at most 1/96 of a quarter note) and never land back exactly, and shows the clean value that lands there (`r21 → r32.`, `d27 → d28`).
  - Each spot has **Go**, **Listen (original)**, **Listen (fixed)** and **Fix**, with **Fix all** below.
  - You can type your own length in the fix box (`32.`, `16&64`); if it differs from the suggestion, the window shows how much later or earlier that group ends, which shifts everything after it.
  - Listening plays the whole song with the current mute (M) and solo (S) settings, so the window shows which tracks are soloed or muted and marks a spot whose track is silent now.
  - Nothing is changed by itself, and one Ctrl+Z undoes a fix.
  - Tuplets that land exactly (five l20, etc.), triplets and swing are left alone.
  - When you open a 3MLE or MabiIcco file or MML@ text that has such spots, this window opens by itself.
  - Tracks read from a MabiIcco .mmi are matched against the way MabiIcco rewrites lengths (`e32.` → `e21`, `l28` → `l29`, `l36` → `l38`, `l40` → `l42`, and so on) to recover the original values.
  - Numbers such as `r7`, `r19`, `g19.` and `d21` in a score made in MabiIcco are its piano-roll steps (96 per quarter note) written as one number, so they are not guessed: they are written out exactly as MabiIcco reads them (`r7` → `r8r64`, `r19` → `r32r48`, `g19.` → `g16&g64`, `d21` → `d32.`).
  - If a score was moved to a tempo slightly different from the original, its notes sit a little off the beat. Such a score is not snapped to the beat: every note is written exactly where MabiIcco plays it. BiNote decides this by comparing notes that start together across tracks. Lengths are written in several pieces, so the character count can grow.
  - Tuplets written with mixed numbers to fit the steps (four `l20` + `c19`) become plain tuplets (five `l20`).
  - Notes written with the same number get the same value, and a fix is offered only when exactly one combination lands on the beat.
  - Rests and notes cut where the tempo changes are fixed with the tempo marks left in place, and fixing the track that carries the tempo (the melody of the first mml-track) moves the song tempo with it.
  - Mistakes MabiIcco made while reading a 3MLE file (such as reading the double flat `a--` as a single flat) can't be seen from the .mmi alone, so open the original 3MLE file if you have it.
- Fold review: the game folds notes the instrument cannot play as written (measured range) by octaves, note by note, so when only some notes in a passage fold, the melody jumps.
  - This window compares as is with moving the whole passage up or down by octaves for each rest-separated passage, showing folds left, octave jumps, notes doubled with another track at the same pitch and & across a timbre boundary, and preselects the recommended choice.
  - Each passage has **Go**, **Listen now**, Listen fixed and **Move**, and **Move chosen passages** applies them all (one Ctrl+Z).
  - It also lists other instruments that play all the track notes as written.
  - Nothing changes on its own. You can also open it from the fold line in Checks on the status bar.
- Clear all tempos: keeps only the tempo at the start of the song. With a loop range set, only the tempos inside it are cleared.
- Copy tempo to every score: writes the song tempo into the MML text of scores that lack it. (Export MML and Split into score books add tempo to every score even without this.)
- Tempos outside the game range (t32–t255) can be used while editing; Export MML tells you how to convert them, and the **Convert keeping real time** button can convert them for you (see section 9).

---

## 7. Shaping volume (v)

### Input v

**Input v** in the toolbar is the volume for new notes. "Inherit" follows the v of the previous note. When notes are selected, it becomes **Selected v** and changes them all at once (in the piano roll, tab and staff). Choosing a v from the list sets every selected note to that value. −/+ moves each note by 1 and keeps the differences between them (v7, v8, v9 → + twice → v9, v10, v11; the same as Alt+↑/↓). Mixed values are shown as a range, such as `v7-v9`. Notes that reach v0 or v15 stop there, and a message says how many.

### Volume lane

The Volume (v) strip at the bottom of the piano roll is the volume lane. If it is hidden, open it with the **Volume ▲** button in the corner by the keyboard strip. Each bar is one group of notes tied with `&`, and the numbers on the right are the v scale.

- Brush: sets the v of each bar you drag over to that height.
- Line (or Shift+drag): changes v along a straight line from where you press to where you release.
- If notes are selected, only those notes change.
- On several tracks at once: Ctrl+click tracks in the track list to add them.
  - On touch, long-press a track and choose **Select together** (called Also draw volume on this track before 1.1.5), or tap Volume ▾ on the lane (n tracks once several are in) and check the tracks.
  - The melody track gets the drawn value as is, and the other tracks get the offsets set for the top, middle and bottom positions.
  - Without a melody mark, the first track of the score is the melody.
- Make the lane thin, large or hidden. Drag the handle above the lane to any height (dragging from the thin strip works too), and double-click it to switch between thin and large. You can also pick the height in Settings → Display → **Volume lane**. A taller lane makes drawing with a pen easier.

---

## 8. Transcribing from the original or a video

### Original

Toolbar ⋯ → **Original…** (or File → Import ▸ → **Load original…**): pick an audio or video file to play along with the score. The file stays on this device and is never sent to a server.

- Offset (ms): + if the original is later. Lines up the start.
- Original volume: the volume of the original
- Pitch (1.1.5, Labs): raises or lowers the original in semitones (-12 to +12) and cents (-50 to +50) as you listen, for example to match a guitar tuned down a semitone to the score.
  - It works at 100% speed too, and with **Keep original pitch** off. When it is not 0, the name of the original shows it, such as "-1 st".
  - The value is remembered for each original in the project (.mme). Only what you hear changes: the song and the MML stay the same, and it is not part of undo.
  - It is off while the tap tempo bar is open.
  - On phones and iPad, Pitch, Cents, Sound map and Waveform are inside the **Listen & view** button in the original bar.
- Sound map (1.1.5, Labs): draws behind the piano roll notes which pitches sound in the original and when. Stronger marks are louder sounds. Use it to find notes that are hard to pick out by ear.
  - Turn it on with the **Sound map** button in the original bar. The first time takes a few seconds to compute, starting with the part you are viewing. Change **Strength** under **⋯** next to it.
  - Lines also appear an octave above the real note and a fifth above that. Check the lowest strong line first. Low notes can blend with the neighboring semitone.
  - With the select tool, point at an empty spot to see the note name and click to hear that note with the selected track's instrument. With touch or a pen, press and hold.
  - The map follows tempo and offset changes, and moves up or down with **Pitch**.
  - In tab and staff, press **Open the piano roll alongside** to see both. That piano roll is view only. On small screens such as phones, switch to the piano roll instead.
  - The song and the MML do not change, and the map is not saved to the file.
- Waveform: shows the original's waveform under the bar-number row of the roll, aligned to song time.
  - Click the waveform to jump there.
  - Drag a bar line on the waveform onto a beat of the original to change the tempo so that bar lands there.
  - Drag an empty part of the waveform to slide the original back and forth, changing the offset.
  - Turn on **Lock original** in the original's bar and dragging the waveform no longer moves the original (a press only jumps there); the offset box and ± buttons are locked too. Dragging bar lines to fit the tempo still works. Remembered in this browser.
  - The Tab view shows the same waveform strip under the tempo/meter row. Click it to jump there, or drag an empty part to slide the original (it is hidden while the fret pad is open, to leave room for the fretboard).

### Background video

Toolbar ⋯ → **Background video…** (or File → Import ▸ → **Load background video…**; in the piano roll). Put a falling-note video (such as a piano performance video) behind the piano roll and enter notes while watching it.

- Align to keys: set the video's leftmost and rightmost keys and the keyboard line so they line up with the roll's keys. Turn on **Drag to align** to adjust by dragging on the roll.
- Key shape: how the keyboard in the video is drawn.
  - **Piano (equal white keys)** (the default for a newly opened video) fits videos whose white keys all have the same width like a real piano (most falling-note videos), so setting the two end keys also puts the middle keys in their own lanes.
  - **Equal semitones** spreads the video evenly, one width per semitone.
  - Videos in projects saved earlier open with equal semitones, as they were aligned.
- Fit roll: moves and zooms the roll to the video's key range. While Align to keys is on, this happens automatically when you open a video and when you switch the roll direction, in both horizontal and vertical rolls.
- Adjust Opacity, Offset (s), Time stretch and Video sound.
- Fill screen (on by default): sets Time stretch automatically so that the video from the keyboard line to its top edge covers the whole visible time axis of the roll. Turn it off to set Time stretch yourself.
- Match speed: measures how fast notes fall in the paused video and sets the roll's horizontal zoom to match, so video notes and roll notes reach the keyboard line together during playback.
  - If it can't measure automatically, use **Measure by hand** and tap the front edge of one note twice.
  - While measuring, the song can't be edited (saving still works); press Esc or **Cancel** to stop.
  - A newly opened video is measured automatically once when it opens (if that fails you only see a hint, and a video aligned in the project is left as it is).
  - If you change the tempo after matching (tap tempo, editing t), the roll zoom follows the new tempo at the start of the view.
  - If the tempo changes partway through the song, match again there.
  - It measures best after you set the top edge of the keyboard.
  - Titles near the top of the video and effects such as sparks or fog just above the keyboard line are left out, and a speed is only used when several measurements agree (if they scatter, no speed is set and you are asked to measure by hand).
- Play video: plays only the video, without the song; the roll follows it.

### Useful together

- Playback speed and metronome (menu next to the play button, see Playback in chapter 3): slow down fast passages while you transcribe, and match beats to the original with the metronome.
- Vertical roll: matches the direction of falling-note videos. Choose Settings → Display → Roll during playback → **Scroll continuously** to get falling notes even without a video.
- Light keys while playing (on by default): shows the notes being played on the keys. Turn it off in Settings → Playback.
- Light selected keys (default While selected): shows the notes you press or select on the keys in their track color. **While pressing** lights them only while you hold a note or key; **While selected** keeps them lit while the notes stay selected. Change or turn it off in Settings → Playback.
- Settings → Playback → **Display sync**: + if the playhead runs ahead of the sound, − if it lags. iPad and Bluetooth earphones may need another 100–300ms. With Labs on, **Tap to sync…** next to it works out the value: just press along with 12 clicks, check it with a blinking dot, and apply. If a headset connects or disconnects while a value is set, a hint asks you to sync again.

---

## 9. Export MML

Check the output and copy it in File → **Export MML…**.

### Export MML window

Like the structure list, each score row has its track rows under it, and every track of every score has a checkbox. Characters, tracks, folded notes, errors and warnings are shown per score.

1. Tick the tracks for one paste. You can pick from several scores, up to 6 tracks at a time (once 6 are ticked, the other boxes lock). The checkbox on a score row ticks or unticks all of that score's tracks.
2. Click **Copy selected tracks** to copy them, in song track order, as one `MML@…;` text. If nothing is copied, check the browser's clipboard permission.
3. Open an empty score in the game and paste. One paste takes one MML@ text.
4. Copied tracks are marked **Copied**, and tracks not copied yet are pre-ticked for the next copy. For example, after copying tracks 1·2·3 of score 1 and 1·3·6 of score 2, tracks 4·5·6 of score 1 and 2·4·5 of score 2 are ticked next. When the window first opens, only the first score is ticked.

- The **Ensemble guide** at the top of the window (1.1.5, Labs) shows the players, instruments, length and tempo the song needs. Press its heading to fold or unfold it. It starts folded for solo songs and on phones. See chapter 12 for details.
- **Copy title** (1.1.5): the button at the right of a score row copies a title for the score in the game. It uses the title in Song info, or the file name when there is no title. With two or more scores a number is added, as in “Night Walk Score 2”, and a score split between two players also gets the player number, as in “Night Walk Score 1-2”. **Split into score books** has the same button for each book and adds the book number, as in “Night Walk Book 3”. The code and the title share the clipboard, so paste one before copying the other.
- Use the arrow on a score row to collapse or expand it. All scores start expanded, and a score whose tracks are all copied collapses when you copy.
- If you edit a track after copying, it shows "Changed after copy" and counts as not copied again. Copied marks stay when you close and reopen the window, and are cleared when you open another song.
- Include tempo (on by default): every copy starts with the tempo from the start of the song. The game only reads the pasted text and plays at t120 when it has no tempo (it never takes the tempo from another paste). When off, the text is copied without tempo and BiNote reminds you that the game plays it at t120. If the starting tempo is t120 it is left out, since that is the game default (saves 4 characters).
- If the selected scores have different tempos (scores whose own text has a different t), you choose which tempo to use, and the window keeps using it for later copies until it closes. BiNote keeps one tempo map per song, so this rarely appears.
- Picking a whole music box or gramophone score adds the player's other tracks as silent channels, as before, so the song length and tempo match. If a music box track ends up outside the first 3 channels because you mixed it with another score's tracks, BiNote tells you it won't sound.
- Tracks over the character limit turn red, and the button changes to "Copy selected tracks (over limit)".
- If Distribute chords adds a track while the window is open, the new track of a selected score is selected too. A track you unticked yourself stays off. If you select only some tracks of a score and notes would be left out, the names of those tracks appear above the copy button.
- The output MML is rewritten to use fewer characters. For each track, though, if the source text (with only the tempos fixed and comments and spaces removed) is shorter and has the same sound and tempo, the source is used, so the output is never longer than the source. The text in the editor is not changed. When a song has two or more scores, scores that end early are filled with rests and tempo up to the end of the longest one, so all of them loop back together when an ensemble repeats. The last score book works the same way. No rests are added to your song, and a note at the bottom of the window shows when the code was filled. If you change the length of a score, the other scores are also marked as changed after copying, so copy them all again.
- Bass drum and cymbal sound the same in game at any pitch, so in the output MML every bass drum and cymbal note is written at the single pitch o4c, with no octave commands or sharps and flats (Send to game, Export MML, score books). The notes in the editor and saved files stay as they are.
- In the code for Mabinogi Mobile, tempo goes on track 4 and later of a score first. When you play alone on a 3-chord instrument, you can't hear the notes on those tracks, but the tempo written there still applies to the whole score. Tempo also goes on tracks 1 to 3 when there is no track 4 or later, when those tracks can't hold it at the exact spot, or when they would go over the character limit.
- When a score with up to 3 tracks goes over the character limit, a track with only rests and tempo is added at the end of the code for the game. This takes the tempo out of tracks 1 to 3, so more songs fit the limit without moving notes or splitting into score books. No track is added to your song, and **Export MML** and **Split into score books** show when one is added to the code. Music box and gramophone scores don't get one.
- Notes at a pitch MML can't write (below o0c- or above o9b+) are written in the output MML at an octave that sounds the same in game. The notes in the editor and saved files stay as they are.
- Tracks go into the MML@ slots in song order (score by score, then track by track), whatever order you tick them in.
  - The small number beside a ticked track is its slot, and the **Paste order** list below shows the slots in order with score number and track color. On narrow screens the list is folded into one line above the copy button; press it to expand.
  - Dragging ⠿ at the start of a line to any slot, or moving a track with ▲ ▼, makes it a **Custom order** (lines you move slide into place and change color), and tracks ticked after that go into the last slot.
  - **Song order** or copying brings back song order.
  - The song track order does not change. Clicking the fold, error or warning marks opens Checks on the status bar.
- If a tempo change falls in the middle of a note on every selected track, it is written at the next note boundary so no note is lost, and a message says so.

### If the tempo is outside the game range

If it is faster than t255, BiNote shows how to shorten the note lengths in that section and lower the tempo; if it is slower than t32, how to lengthen them and raise the tempo. The speed stays the same.

Press **Convert keeping real time** on a notice row to have it done for you (the same job as MabiIcco's "tick conversion").

- Only the part from that tempo up to the next tempo (to the end of the song for the last tempo) changes.
  - The tempo is brought into range, and note lengths and time signatures are scaled by the same factor.
  - For example, t300 becomes t150, and in that part quarter notes become eighth notes and 4/4 becomes 4/8.
  - The speed you hear and the bar lines stay the same, and everything after the part shifts by however much it grew or shrank.
- A single undo reverts it. After converting, the converted tempo and factor are shown at the top of the notices. If tempo × factor is not a whole number, it is rounded and BiNote tells you (the speed of that part changes very slightly).
- If a length that cannot be written exactly in game note lengths would appear (such as half of l64), nothing is converted, and the row tells you which track, bar and beat.
- The MML text of tracks that touch the part is rewritten, so spacing is lost; comments and line breaks stay in place. If such a track's text has a syntax error, fix it first. If a locked track would change, you are asked first.
- If the converted tempo would still be outside the game range, the button is not shown. If there are no notes after that tempo, BiNote tells you there is nothing to convert; delete the tempo or change it to a value in range.

### If there are too many characters

Picking Distribute chords, Merge chords or Split into score books under Song menu → Fit the character limit opens the Fit the character limit window on that tab.

- All five tabs follow the same order: description, Choose, Result, listening, Details. A tab skips the parts it does not have.
- One line at the top shows how many tracks are over the limit, the number of tracks and the number of books. Press **Characters per track** to show each track's in-game character count per score as a bar (red when over the limit). The window remembers whether it is open.
- The result summary and the main button always stay in the bottom row. Only the middle scrolls.
- Applying in a tab does not close the window; everything is calculated again for the changed song.
- Try these in order.

1. Distribute chords: the Distribute chords tab of the Fit the character limit window (also opened from an over-the-limit line in the Export MML window) moves notes from a track over the character limit (send from) into bars where tracks of the same score and instrument (receiving tracks) rest, a span of bars at a time.
   - Tick the receiving tracks and **Find free spots** lists the bar spans that can move (spans where the receiving track is empty come first; where it has a few notes, those swap into the sending track).
   - When the sending track is one of tracks 1 to 3 of the score, **Pick as much as needed** picks receiving tracks among 1 to 3 first and uses track 4 or later only when those are not enough. If you play alone on a 3-chord instrument, you can't hear track 4 and later. If notes moved to track 4 or later, the result shows how many. Distributing before a score book split follows the same order.
   - Tick spans yourself or press **Pick as much as needed**; every change shows the character counts after the move.
   - It never cuts where a note or & chain crosses a bar line, drops no notes, and keeps the sound (checked by re-reading the game output).
   - If the score has room for another track, **Add empty track and spread** appears at the top. It adds an empty track and picks the spans to move. Check the result, then press **Apply**. If you close without applying, the added track is not kept.
   - To add a receiving track yourself, **Add empty track** adds one to the same score.
   - If the score's tracks are already full, adding a track creates one more score for the same instrument (one more person plays in game), so use Split into score books to play it alone.
2. Split into score books: cuts all tracks at the same point into several books.
   - Choose how to play (1.1.5, Labs): when a song splits into two or more books, compare the number of players and books, such as 1 player, 2 book(s) and **2 players, 1 book(s)**. It appears only with the Mabinogi Mobile rules, and the piano roll, tab and staff share the same window.
     - Cards are listed from the fewest players and show players, score books, notes cut and changes to the song. The current song is marked **Current song**. Ways where extra tracks reduce neither the books nor the sound that is cut are not shown.
     - The first player takes tracks 1 to 3, and from track 4 on each track needs one more player. If your instrument plays fewer notes at once, set **First player's tracks** to 2 or 1. It goes back to 3 when you close the window.
     - A score with notes on 5 or 6 tracks also gets a **2 players, N book(s)** card marked **Split**. The cut points and the number of books are the same, and only the number of players drops. Changing the song with this card turns on **Split between two players** (chapter 12) for that score.
     - Choose a card to see each player's tracks and character counts below. The play button plays only that player's tracks. The cut points for each book also follow the way you choose.
     - **Change the song to “2 players, 1 book(s)”** at the bottom of the window adds the tracks and moves the notes. The song doesn't change until you press it. The song before the change stays in the version list, and one Undo brings it back.
     - If one person will play the song alone, notes moved to track 4 are not heard. Press **Reduce the number of tracks** instead to open the Merge chords tab with the target number of tracks filled in.
   - Distribute chords before splitting (on by default): before splitting, moves notes between tracks that match by the same rules as the Distribute chords window (same score and instrument, same mute, solo, volume and pan) to even out channel lengths.
     - If the moved result would sound different in game, nothing is moved.
     - If every channel then fits the limit, no split is needed; if it saves books, the split uses the moved result.
     - The song you are editing stays as it is; "Apply to song" moves the notes in the song too (undo with Ctrl+Z).
     - When off, only the book split runs, and a "N → M books" hint appears if moving notes would help.
   - Thorough split (off by default): at each book end, follows several more cut points near the limit to find a split with fewer books. It takes longer, so the stage and a progress bar show at the bottom while it runs. Short songs always get the exact fewest books even without this option.
   - Places where everyone rests are chosen first. If every track (including notes that fold because they are too low or high) rests for the roughly 1 second the next book starts late, nothing is lost, so the book is cut there wherever it is in the book (about a half note at t120, about one bar at t240). If there is no such place, the place that loses the least sound is chosen.
   - If the lost sound differs by 0.05 seconds or less and the number of books is the same, the cut goes on a bar line. Markers and fixed cuts stay where they are.
   - Octave, volume and tempo are written again at the start of each book.
   - Each book ends early by the delay before the next one starts (about 1 second) to keep the beat. The sound in that stretch is really missing from the code you copy: notes that reach into it are shortened, and notes that start inside it are dropped. Check what each cut loses, and move the cut to a place where every track rests if you want to keep the sound.
   - **Moving to the next book** (1.1.5, Labs): choose how each cut moves on, here, in the tempo, meter and marker window, or under **More** in the marker list. **Keep in time** (default) moves on without a pause and loses about 1 second of sound at the end of the book. **Keep the sound** plays to the end, pauses for about 1 second, then moves on.
     - Notes held across the cut ring out in the book before it and are not played again, so the pause gets longer by that much. In an ensemble, every score is made the same length so the next book starts together.
     - The song gets longer by the pause and falls behind the original song, or scores made with other tools, from there. Playback, recording and WAV in the app have no pause.
     - **Listen to this cut** joins the code of the two books as the game plays them and plays from 4 seconds before the cut to 4 seconds after it.
   - The **strip** above the books shows the whole song with one block per book; the part before each cut that is not in the code is hatched, red when sound is lost and gray when every track rests. Each book shows its **cut** (bar and beat) and either "No sound lost (every track rests)" or how many seconds of sound are missing. You are told again when you copy a book that loses sound. In the piano roll, tab and staff, click a label such as "Book 2" to open this window at that cut.
   - **Go there** moves the cursor and piano roll to the cut.
     - Picking from **Move to another spot…** (other spots that don't add books, with how much sound each cuts) fixes the cut there and splits again.
     - **Fix this cut** fixes the current spot, and **Cut at cursor** fixes the cursor position.
     - Fixed cuts get a thick line and a "Fixed" tag and stay put when splitting again.
     - The parts between fixed cuts are each split into as few books as possible, so fixing can add books.
     - **Unfix** and **Unfix all** undo it. With Labs on, fixed cuts are saved with the song as book cut markers (chapter 6); with Labs off they last only while the song is open.
     - With book cut markers, even a song that fits in one book is split at them. The window lists markers that can't be used, with the place and reason. Markers already in the song are followed even with Labs off.
     - With fixed cuts, Thorough split is not used.
   - Show score book cuts (View → Show ▸, or the checkbox in the Split into score books tab): draws each cut line with a "Book 2" label in the piano roll, tab and staff, with hatching over the part before it that is not in the code (gray when resting, red when sound is lost). A cut with Keep the sound shows the length of the pause instead. It appears once you have run the split in the open song, and is hidden again when you delete all book cut markers until you run it again. The markers themselves are always shown. After you pause editing it splits again in the background (without Thorough split) and keeps showing the previous result meanwhile. If the window already split the song, that result is shown.
3. Adjust to the limit (1.1.5, Labs): for songs still over the character limit after distributing chords, it trims or drops the notes that matter least so the song fits one score book. It is the last tab of the Fit the character limit window; you can also open it from **Labs → Whole song → Adjust to the limit** or the command finder. The piano roll, tab and staff views share the same window, and it appears only with the Mabinogi Mobile rules.
   - It calculates as soon as you open the tab. A long song takes about 20 seconds; **Stop** keeps the levels that are finished. After stopping, press **Work it out again** to start over. It never runs by itself from Export MML, Split into score books or Tidy MML text.
   - It tries distributing chords first. If that is enough, no notes are dropped and it points you to the Distribute chords tab.
   - All three levels are calculated, with the number of notes dropped and characters left over, and the lowest level that fits is selected.
     - Drop none (adjust only): matches the volume to the note before, or shortens or lengthens note ends a little. Volume changes by at most 2 and length by at most one eighth of the note, though a short rest right after a note (a 16th or less) may be filled. No notes are dropped and start positions stay.
     - Doubled notes too: drops notes doubled at the same pitch or an octave on another track with the same instrument, and joins repeated notes.
     - Inner notes too: drops chord notes that are neither the highest nor the lowest.
   - Locked tracks, tracks set to **Protect**, the highest and lowest notes, and notes that sound alone are never dropped. Tracks marked as melody start as Protect. Notes made by tools, such as trills and grace notes, are not changed.
   - Also drop a few highest and lowest notes (off by default): at most one of each per bar, never in a row, and up to 5% of the song. When the song does not fit, the window first shows how many would be dropped.
   - Compare **Before**, **After** and **Dropped only**. In **Dropped notes**, loop a bar to listen, or press a position to go to that note.
   - Press **Keep** to save a note; the rest is calculated again. Bars that lose more than a quarter of their notes are shown in red with **Keep this bar**. The list of kept notes is cleared when you close the window or switch tabs.
   - Dropped notes appear in the piano roll, tab and staff with the same red marks as Merge chords. Notes whose length changes and bars that lose many notes are marked too. Notes that only change volume appear only in the window's list.
   - Applying distributes chords and adjusts notes in one step. One undo brings it back, and the song before the change stays in the version list.
   - If the song can't fit one book with the protected notes kept, you can't apply. Use Split into score books instead.
4. Whole-song plan (1.1.5, Labs): set the total number of tracks for the song, and merging, distributing, and dropping notes are worked out per instrument and applied together. It is the first tab of the Fit the character limit window; you can also open it from **Labs → Whole song → Whole-song plan** or the command finder. The piano roll, tab and staff views share the same window, and it appears only with the Mabinogi Mobile rules.
   - Under **Total tracks**, choose 3 (playing alone), 6, 12, 18, or 24, or enter a number. It starts right away and can take tens of seconds on a long song. Tracks without notes are not counted.
   - Choose **Limit dropped notes**. It has the same meaning as in Merge chords and starts at the value chosen there (No limit by default). The same limit applies when fitting the character count. With **Split into score books** on (off by default), the whole song is split when it does not fit in one book.
   - Each instrument gets one row with its tracks now, the steps, and the result. Scores for the same instrument share a row, and whichever drops fewer notes is used: merging them into one score or reducing each on its own.
     - **Suggested** is the track count that drops the fewest notes overall. Press **By hand** and choose a track count to fix that row and work out only the rest. The list shows how many notes each track count drops; the numbers are worked out after the plan appears, so in a large song they fill in one by one. Press **Suggested** to go back.
     - When there are many ways to merge several scores, a quick result appears first and BiNote then looks for combinations that drop fewer notes. This takes a few minutes in a large song, and the numbers can go down meanwhile. You can apply without waiting. **Stop looking** pauses it and **Keep looking** continues.
     - When several scores use the same instrument, the list has two groups. **Merge into one score** reduces all tracks together into a single score. **Each score on its own** keeps the scores and reduces each one: "per score 4 + 3" leaves 4 tracks in one score and 3 in the other.
     - Numbers already worked out and rows set by hand stay when you choose something else or come back from another tab, as long as the song has not been edited. Instruments you tried go back to the song's own when you close the window.
     - With **Protect** on, that instrument loses no tracks and no notes. Sharing a score between two players is used only when you turn it on.
     - Choose another instrument under **Instrument** to work the plan out for it. The list shows the number of folded notes (notes outside the range that sound in a different octave) and marks **Suggested** instruments. The notes also move to the octave with the fewest folded notes, and any that remain are counted under the row. The music box and gramophone cannot be chosen.
     - **Compare instruments and keys…** opens the comparison window for that score. Choose an instrument and octave and press **Add to plan** to recalculate the plan without changing the song. The key moves the whole song, so here you can only look at its values.
     - When a suggested instrument matches another row, **Calculate merge gain** appears. Press it to work out the tracks and lost notes when merged with that row.
   - Under **Missing notes** (off by default, not yet measured), choose how much to fix, and the plan also fixes the spots where the game would drop notes. The level, the way to fix, the melody tracks and the options are the same as in the **Fix missing notes** window.
     - This runs after merging and before chords are distributed and characters are fitted. Spots that fill up again because rests were filled are fixed once more, and notes that no longer need to go are put back.
     - Each row shows how many notes were shortened and removed. The total shows the spots left and the notes put back. When it is off, only the number of spots is shown. Instruments with **Protect** on are not changed.
     - If the plan makes the game drop melody notes that sound now, **Spots where the melody is newly dropped** lists them. Open it and press a spot to go there. Allowing more tracks or picking the melody tracks again can reduce them.
     - If you stop the calculation, the plan made with the earlier settings stays dimmed and cannot be applied until you calculate again.
     - With **Add markers at the remaining spots** on, applying the plan adds markers there.
   - Tracks over the limit are handled in this order: distribute chords, trim text only, add empty tracks (if the target leaves room), drop notes.
   - Bass drum and cymbals stay on one track. **Split to another track** adds an empty track, which counts toward the total.
     - Hits at the same place in each bar, such as halfway through beat 2, are dropped together. The first beat of a bar is never dropped. Turn off any group you want to keep.
     - **Lengthen notes** (off by default) writes notes longer to remove rests. No notes are dropped, but the hits ring longer.
   - If the target can't be met, the lowest possible track count and the reason appear above the table, along with the tracks and dropped notes if **Limit dropped notes** is loosened. The limit changes only when you press its button.
   - When a track is over the limit and moving the key would save more than 3% of the characters, a notice appears above the table. Check it with **Compare instruments and keys…** in the notice; applying it changes the key of the song and works out the plan again.
   - The total shows tracks, dropped notes, books, and players needed, plus how many notes larger targets would drop. Listen, then apply; one undo brings everything back.

For Distribute chords and Merge chords, check the character counts before and after in the window, then apply. Applied changes can be undone with Ctrl+Z. Split into score books does not change the original song; it only makes the output for each book. Use the per-score copy buttons in each book.

**Tidy MML text** (Song menu → Fit the character limit, formerly "Shrink MML") rewrites every track's MML in the editor shorter while keeping each note's pitch, start and length.

- Your own spaces are lost (comments and line breaks stay in place), and if shrinking would drop notes nothing is changed and a message says so.
- Sending to the game, Export MML and score books have always used the shortest rewritten text, so this does not change the in-game character count.
- That is why it is not part of the Fit the character limit window.

### Merge chords

Song menu → Fit the character limit → **Merge chords** works on a group of tracks of the same score and instrument.

- Mark each track **Keep / Empty / Exclude** (an excluded track neither gives nor takes notes and stays as it is); notes of the tracks you empty move into rests of the tracks you keep, and emptied tracks are removed (if the song has more than one score and removing a track would pull later tracks into an earlier score, the empty track is kept instead).
- Use it when MIDI import leaves tracks with a few scattered notes, or to use fewer tracks.
- When rests run out, notes are dropped only as needed (1.1.5). The former levels 1 to 3 are gone, and the result says what was dropped, such as "Drops 3 doubled and 2 other notes."
  - **Doubled notes** still have the same pitch (or its octave) sounding on another track after merging. **Other notes** can no longer be heard at that moment. On Mabinogi drums, only the same sound counts as doubled.
  - The top and bottom notes are kept where possible and middle notes go first. If dropping only doubled notes is enough to empty the tracks, both results are compared and the one that loses less is used (with **Keep important notes**).
- **Limit dropped notes** narrows what may be dropped. A level you chose before carries over.
  - No limit (default, formerly level 3): drops as many notes as needed.
  - Doubled notes only (formerly level 2): if there is still no room, that track stays as it is.
  - Drop none (formerly level 1): if there are not enough rests, that track stays as it is.
- Once merging is done, dropped notes that fit an empty spot are put back (1.1.5). Notes that are still dropped have every kept track sounding at that moment, a gap that is too short, or belong together with others, such as grace notes. A note whose length the game cannot write is shortened slightly to fit its empty spot when shortening is on.
- **Notes to drop** sets how the notes to drop are chosen (available without Labs since 1.1.5). It is hidden when the limit is **Drop none**.
  - **Keep important notes** (default) compares the incoming note with the notes in its way and drops the less important side. Highest, lowest, long, loud and on-beat notes are kept more; notes doubled at the same pitch or an octave apart and very short notes go first. **Limit dropped notes** is always respected.
  - **Previous method** drops from the track being emptied first. Only Protect is used from the Importance setting.
  - Try shortening note ends before dropping (on by default): nothing is dropped if shortening an end lets the note start. At least half of the note or a quarter note must remain.
  - Keep technique notes together (1.1.5, on by default): notes made together, such as rolled chords, grace notes and trills/tremolos, are handled as one technique group. When off, every note is judged on its own.
    - Rolled chords keep their highest and lowest notes. With shortening on, middle notes are shortened and fitted in; with it off, the remaining notes are spaced evenly again after a drop.
    - Grace notes and trills/tremolos are never left half done. When there is no room, only the main note stays or the whole group is dropped. With **Doubled notes only**, the group is kept or dropped whole.
    - With shortening on, notes lengthened by the pedal or up to the next note go back to their original length to make room. Slides keep the note they arrive at.
    - Quiet reverb notes are dropped first, and the v of ghost notes is not raised.
    - The result shows how many technique groups change, and each dropped or shortened note shows its technique. Notes without a record, such as in imported songs, are found by shape and labeled "looks like a rolled chord" and so on; these chords are not spaced again.
    - If merging means some made records can no longer be restored or edited again, their number is shown.
  - Each track has an **Importance**. **Protect** is never dropped or shortened (several tracks allowed), **High** loses fewer notes and **Low** loses notes first. A track marked as melody starts as Protect and one marked as bass as High. "Looks like melody" and "Looks like bass" are guesses and don't change the setting.
  - When two tracks become one, either the highest or the lowest note has to go, and the highest is kept by default. To keep the bass, set that track to Protect or High.
- Target number of tracks (1.1.5, Labs): choose how many tracks to keep and BiNote finds which ones to empty. The piano roll, tab and staff views share the same window.
  - It works out every combination of tracks to empty and lists up to three, fewest dropped notes first, with the first one selected as recommended. The combination that empties the last tracks first is always listed too, so you can compare.
  - Tracks marked as melody and tracks set to **Protect** are never emptied. If no track is marked as melody, track 1 is protected.
  - Choosing a combination sets **Empty** in the table below, and the track list shows **To be emptied**. You can listen to each combination before applying it.
  - Changing a role in the table by hand goes back to **Choose by hand**.
  - When **Limit dropped notes** keeps it from getting down to that number, the window says how many tracks it can reach. Change the limit to search again.
  - Long songs take a few seconds. The progress is shown, and **Stop** keeps the combinations found so far.
- Merge several scores into one (1.1.5, Labs): reduces the tracks of several scores of the same instrument, such as two piano scores, together into one score. If you merge each score separately, notes are dropped even where only one score plays. Merging them together also uses the rests of the other scores, so fewer notes are dropped. The piano roll, tab and staff views share the same window.
  - It appears at the end of the **Track group** list, for example "Piano (1) + Piano (2) · 2 scores, 12 tracks". With three or more scores, choose which ones to merge under **Scores to merge**.
  - **Target number of tracks** starts at 6, the number of tracks one score holds. If the tracks can't be reduced to 6, you can't apply and the reason is shown.
  - **Merge plans** lists the plans with the fewest dropped notes first, and the first one is recommended. Plans over the character limit come last. With more than 60 combinations, representative plans appear first (last score first, tracks with fewest notes first, and first score first), and BiNote then keeps looking for combinations that drop fewer notes. Pressing **Stop** keeps the plans found so far. Changing the table yourself makes it **Your own plan**.
  - The selected plan shows its steps and the characters of each track after merging. Use **Listen** to hear it before applying.
  - When you apply, the tracks gather in the first of the **Scores to merge** and the other scores are removed. The name and tab tuning of the first score are kept. One undo brings everything back.
  - Scores can't be merged together when mute, solo, channel volume, pan or the sound chosen in the sound pack differs, when a track is locked, when tracks of different instruments are mixed, or when the score splits into a score book. The window shows the reason for each score.
- Every note to be dropped is listed with its place (bar, beat, pitch) and shown in red on the strip, and the apply button shows the count.
- Where chord notes are dropped, the remaining notes of the same hand that started at that spot get a higher v so the whole chord stays as loud as before (the window shows how many).
- Apart from dropped notes and raised v, the sound is checked to be the same by re-reading the game output.

- Notes that overlap other tracks have nowhere to go and stay where they are.
- A note is not put into a track whose neighbouring notes are more than a perfect fifth away (so the line doesn't jump), or where it would become tied with &.
- Notes are not moved if the receiving track would newly go over the character limit. When a track can't be emptied and only some notes move, they move only if the total character count doesn't grow, so quieter fragments with a different v may stay.
- Locked tracks, and tracks that differ in mute, solo or channel volume, are left alone.
- Check the character counts before and after in the preview, then apply. Undo with Ctrl+Z.
- With **Keep tracks, move only the notes that fit** (off by default), a track that can't be emptied still sends the notes that have a rest to go to, and the rest stay in that track.
  - The track isn't removed and no note is dropped, so the sound is the same.
  - Moving only part of a track can raise the total character count (the rests left behind), so it isn't blocked; check the before/after table.
  - Turning it on while the limit is **No limit** changes the limit to **Drop none**. If you choose **No limit** again, notes without room are dropped, so it applies only to tracks that can't be emptied because their notes can't be dropped, such as a Protect track.
- When notes are dropped, the **Listen** row plays **Before / After / Dropped only** before you apply.
  - The song, undo, loop and cursor don't change, and the metronome and reference audio stay silent.
  - It plays from the cursor (Dropped only starts at the bar of the first dropped note after the cursor); pressing another button while it plays continues from the same spot with that sound.
  - **These tracks only** (on by default) plays just the group's tracks regardless of mute/solo; turn it off to hear the whole song.
- Press ▶ on a row of the dropped-note list to loop that bar (up to the bar where the note ends; a bar shorter than 2 seconds gets the previous bar added). While it loops, switch the sound with the buttons above, and use ◀ ▶ to go to the previous/next bar with dropped notes. Playback stops when you change a choice, apply, switch tabs or close the window.

In Settings → **Chords** you choose Merge chords when importing MIDI (on by default) and Distribute chords before splitting into score books (on by default).

### Song checks

See problems in the whole song in **Checks N** in the status bar or **Song → Checks ▸ → Song checks**. Each press of **Checks N** in the MML box goes to the next spot in that track and shows the reason in one line.

- Over the character limit; tempo, length or volume out of range
- Notes outside the instrument's range that get range-folded (shown gray in the roll)
- Long notes whose end is silent because the game sample runs out (game sounds play once without looping)
- Too many tracks for one player
- Tracks of the same player overlapping on the same note (Mabinogi only). For Mabinogi Mobile, only places with 8 or more sounds in one sample zone of an instrument are listed, as **missing notes**
- Two notes tied with & that cross a timbre boundary. The check shows how many semitones too low or too high the later note sounds in the game. Instruments that have not been checked are marked **Not yet measured**
- Octaves outside the game range (o10 and so on), and notes whose pitch cannot be written in MML (lower than o0c- or higher than o9b+; when rewritten, they are moved by octaves into range). If you edit a track whose original text has such notes and the original text is dropped, BiNote tells you once in **Messages** at that moment

---

## 10. Importing MIDI

Choosing a .mid file with Open score opens the **Import MIDI** window.

1. For each MIDI part, look at the note count, range and polyphony, and choose which **Player** gets it. You can also Skip it or send it to Percussion. If no instrument matches, a close one is picked.
2. Set the number of **Chords** for each player. The chord total for the whole song is shown at the top.
3. Choose the order in which notes are dropped where they overflow.
   - Middle first (keep outer, default) · Bottom first · Top first · Soft notes first · Short notes first
   - Hand to drop first (Both hands evenly · Right-hand chords first · Left-hand chords first), Protect melody
4. **Grid** (Auto or manual) and **Keep triplets**.
   - With Keep triplets on, quarter and half note triplets that cross beats are also kept as triplets instead of being chopped up, and when the grid is a 16th or finer, 5-, 7- and 9-note tuplets packed into one quarter beat are fitted to l20, l28 and l36 (when the beat has at least 4, 6 or 8 onsets respectively).
   - Slightly uneven regular rhythms and runs of 32nd notes are not turned into tuplets.
   - Heavily uneven 7- and 9-note tuplets in fast songs may still be fitted to the regular grid.
   - Quintuplets that span more than one beat are fitted too: eighth-note quintuplets over two beats to l10 and quarter-note quintuplets over a whole bar to l5 (when at least three of the group's four spots after the first have a note).
   - Notes in other parts played on the beat at the same time (left-hand quarter notes and so on) stay on the beat.
   - Half-note quintuplets over two bars are not fitted yet.
   - When it is off, 5-, 7- and 9-note tuplets are not used either
5. Merge chords (on by default): moves notes from moments where the chord briefly grows into a resting track of the same instrument, so they don't end up in a track of their own (see Merge chords in chapter 9). Runs before Fill empty channels.
6. Fill empty channels: puts chord notes dropped by compression back into resting channels. If this goes over the character limit, the added notes are removed first.
7. Join short gaps (1.1.5): when there are many gaps of a 16th note or shorter, the window shows how many. Turn on **Join them** to import with those gaps closed up to the next note (off by default). Longer rests stay. It only appears with eight or more gaps and at least one per twenty notes, and not for MusicXML, which keeps the written lengths.
8. Check the summary at the bottom (dropped notes, notes put back, merged notes, longest channel's character count) and click **Import**.

Importing MIDI does not copy the original exactly. Notes beyond the chord count are dropped, and note lengths are adjusted to the grid. Listen after importing and fix what needs fixing.

Markers in the MIDI file are imported as song markers (aligned to the grid). Saving as MIDI also writes the song markers.

Basic Scriptor range transcription (1.1.0): a MIDI file that Basic Scriptor transcribed from only one range of the original carries that range (a `BS:clip` marker). The import dialog says "This file transcribes 83.25 s to 165 s of the original …", and importing sets the original offset to the range start (+83250ms), so the transcribed notes line up with the whole original file. If an original with that name is open it is set at once; otherwise the value is kept in the song and used when you load an original with that name. If you loaded it under another name (for example the same song converted to another format), press "Use +83250ms" on the original bar. The marker is not added to the song markers. There is one offset per song, so it is the same in piano roll, tab and staff.

New chord split (1.1.0, Labs): with Labs on, a **Split method** appears next to **Chords for the song**, and the new method is the default. It works the same for MusicXML import.

- New: parts that go to the same instrument become one player. Where it overflows, newly struck notes are kept first and ringing notes are cut (a protected melody, and a long top note on instruments that do not fade such as violin and flute, are kept). Each chord slot goes to the player where it saves the most notes, and slots that would save nothing are left unused. An instrument that gets more than 6 chords becomes two players of the same instrument.
- Top and bottom first: with the New method, when even the newly struck notes don't all fit, the top and bottom notes at that spot are kept first (from 2 chords up, when the drop order is Middle first or Doubled note names first).
- Drop order → Least important notes first: the default with the New method. When there is no room, it keeps the top and bottom notes of the song, long notes and notes on the beat, and first drops notes another instrument plays at the same pitch. It uses the same measure as **Keep important notes** in Merge chords. With enough chords, doubled notes stay too.
- Drop order → Doubled note names first: New method only. Notes that share a note name with another sounding note (octave doublings) go first, then the middle if it still overflows. More of each chord's makeup survives, but thick octave sounds get thinner.
- Previous: splits the way it did before the new method. Each method remembers its own player table, so you can switch back and forth to compare.
- Lost notes: the number and share of notes that are not struck where they should be, per player and for the whole song. Notes that only end early are not counted.
- Keep one of the same note across parts: if another part played by the same instrument has the same pitch within 0.05 seconds, only the loudest note is kept. Notes for different instruments are not removed. On from the start for files made by Basic Scriptor. Off for other MIDI, where the doubling may be intended.
- Fine to leave out: when chords are short, lists up to 3 instruments the song can do without, least important first. Without them the whole song keeps more of its important notes. Importance is the share of the song that the instrument's notes make up. Instruments that carry the melody or bass are not suggested. This is judged from part names, instrument numbers, and whether they mostly play the top or bottom note of the song. A group that includes a bass part is excluded too. Nothing is left out by itself. Press [Leave out] or turn on **May be left out** for that player to split again, and turn it off to go back. Importance is worked out from the score alone, so listen before you decide whether the song needs that sound.

Pedal (1.1.0): if the file has notes lengthened by the sustain pedal, the window gets a **Pedal** box. It has the same names and meaning as Pedal in the keyboard recording bar.

- Keep full length (default): as before, notes stay lengthened until the pedal is released. Tails take up tracks, so newly played notes can be dropped.
- Trim tails first: where the chord count overflows, tails that only ring on the pedal after the finger lifted are cut before any newly played note is dropped. The earliest tails are cut first and the lowest note's tail last, and a tail is never shorter than the played length. The player row shows how many tails were trimmed.
- Ignore: notes end where the finger lifted.
- A pedal value of 64 or more counts as down, below 48 as up, and anything in between keeps the previous state (the same thresholds as keyboard recording).

Per-bar tempo import · per-beat grid (1.1.0, Labs): for performed MIDI whose decimal tempo changes every bar (such as Basic Scriptor per-bar tempo files).

- Tempo import (shown only when the file has decimal tempos): **Fit within tolerance** picks whole-number tempos while watching the accumulated error so every bar line stays within the **tolerance** (20, 30 or 50 ms), and keeps one tempo for as long as it fits. **Round each** rounds every tempo on its own as before, so there are many tempos and bar lines can drift later in the song. The result line shows the tempo count and the largest drift, and places over the tolerance can be reached from a list after importing. For fewer tempos pick 50 ms or use Tidy tempos after importing.
- **Per beat** grid: cuts the music into beats from each bar line and snaps each beat to whichever fits best: eighths, triplets, sixteenths, sextuplets or 32nds (for a quarter-note beat; in a 4/8 bar an eighth is one beat). Swung and straight beats are snapped beat by beat, and Keep triplets and Straighten loose timing are not used. The result line shows beats per grid, the median distance notes moved and how many bars change time signature. Wobbly beat detection leaves bars such as 1/4 or 5/4, so after importing go to those bars from the list and fix them in the time signature dialog.
- When the Basic Scriptor status text says kind=variable and bars=beats, the file opens with fit within 30 ms and per beat from the start. Other Basic Scriptor files with a decimal tempo, even a single one, open with fit within 30 ms and the automatic grid. Files not made by Basic Scriptor open with the default, round each.
- Played timing: importing onto a grid keeps each note's received start and end before snapping (.mme only; output and playback stay the same; files whose status text says grid=beat keep nothing). It follows the notes through edits that move them, and the status bar shows "Played timing on N notes". In the piano roll, Labs → Select & fix ▸ → **Show played timing** draws a tick at each played start (tab and staff draw by cells and note values, so they don't show it). When a song is finished, **Clear played timing** (selected notes / whole song) makes the file smaller.
- To re-snap one passage after importing, pick its notes and open **Snap selected notes to grid** (same menu in piano roll, tab and staff). **Per beat**, **Start and end separately** and Basis: played timing snap that passage again as the import would. **Restore played timing** removes the grid and moves notes to the 64th-note place nearest the performance (the game can't write shorter lengths, so it is at most about 16 ms off at t120; many & ties make the character count grow a lot, so use it for listening and comparing). Snapping keeps the played timing, so you can re-snap as often as you like.
- Add swing (snap dialog): swings straight eighths or sixteenths. The menu is the same in the piano roll, tab and staff.
  1. Select notes and open **Snap selected notes to grid**.
  2. Under **Swing**, choose **1/8 pairs (6-12)** or **1/16 pairs (12-24)**. **Snap** changes to **Start and end separately**. You can choose another value, and turning swing off brings back the value you had before.
  3. Choose the **Swing ratio** and press **Apply**. The lengths in brackets are shown only at 2:1.
  - Beats where swing would bring two notes to the same place, and beats with triplets, are not changed. The dialog shows them as “Beats left as they are”. For example, a beat of four sixteenths stays as it is with 1/8 pairs. When notes on several tracks are selected, that beat is left alone on all of them.
  - For notes joined with &, only the start of the first note and the end of the last note are snapped. The joins between them stay where they are.
- Straighten swing (snap dialog, off at first): in beats snapped to triplet places whose notes sit only at the beat start and the 2/3 place, the 2/3 place moves to 1/2 to make straight eighths. The swing will no longer be heard; Add swing (2:1) can bring it back.
- **Fix bar lines** (Labs → Select & fix ▸, also from the bar number strip menu in the piano roll) changes time signatures only, so notes, tempos and output stay the same. **Move bar line** makes the first selected bar a beat (or half a beat) longer or shorter and moves the bar lines after it; with **Even out at the end of the range** (on at first) the last selected bar changes the other way so later bar lines stay put (4/4, one beat later → first bar 5/4, last bar 3/4). **Merge bars** merges the selected bars two by two. Bar 0 (the pickup) can't be picked; to remove a 1/4 or 5/4 bar that Basic Scriptor inserted, delete that time signature in the time signature dialog.

Apply channel volume and expression to velocity (1.1.0, on by default): the channel volume (CC7) and expression (CC11) at the moment a note is struck are multiplied into its velocity and stored as v.

- String and wind MIDI files with even velocities and dynamics in CC11 no longer come in flat.
- The game cannot change v in the middle of a note, so only the value at the strike is used.
- The switch shows only for files with such values; turn it off to use velocity alone, as before.

Key signature (1.1.0): the key signature in MIDI and MusicXML files is read as the song key (used by key-aware input in the piano roll, the event rows and the staff). Saving as MIDI or MusicXML writes the song key too. MIDI key signatures are written as major. Sound and the MML for the game do not change.

Key suggestion (1.2.0, Labs): when you open a MIDI file without a key signature or transcribe a song from audio, BiNote tells you the key it estimated from the notes. It does so only when the estimate is clear, and it never adds the key by itself.

- Press **Add key signature** in the notice to put the key at the start of the song. One undo takes it back. Notes and the MML for the game do not change.
- In a song without a key signature, the key list next to **Key lock** and the **Key** list in the event window show suggestions at the top: one **Suggested** key when the estimate is clear, or two **Possible** keys when it is not. This is the same in the piano roll, Tab and Staff.
- Labs → Select & fix ▸ → **Suggest a key signature…** opens the key window at the start of the song with the suggestion selected. It is added only when you press **Apply**. It is not available when the song already has a key signature.
- There is no notice for pasted MML, MusicXML or loop-range transcription. Songs estimated as C major / a minor get no notice either, because they look the same as songs without a key signature.
- The estimate can be wrong. Check it especially in songs with many accidentals or key changes. BiNote does not look for key changes; add them on the event row.
- To turn the notice off, go to Settings → **Input** and turn off **Suggest a key for songs without one**. The key lists keep showing suggestions.

---

## 11. Saving and file formats

| Format | Menu | Use |
|---|---|---|
| Project .mme | Save project (Ctrl+S) | Recommended for keeping your work and moving it to another device. Keeps fractional positions, track structure and editor state (older .mmlce files also open) |
| 3MLE .mml | Save as 3MLE (Ctrl+Alt+S) | To open in 3MLE. The default is CP949, and characters it lacks become ?, so save as UTF-8 if needed |
| MabiIcco .mmi | Save as MabiIcco (Ctrl+Alt+Shift+S) | To open in MabiIcco. In the save window you choose the tracks to export and preview how they are packed into MabiIcco tracks (melody, chord 1, chord 2 and song slots): tracks of each score with the same instrument and pan are packed three at a time, in order (Pack automatically). With **Pack by hand** you add and name MabiIcco tracks and choose which one each track goes into and the slot order. Opening an .mmi shows a matching window where you choose the BiNote score for each MabiIcco track (recommended: gather them in order into one score up to 6 chords). In both windows, "Don't ask next time" saves or imports with the recommended settings without the window; undo it in Settings → Save. BiNote tells you about notes that do not fit its grid (96 per quarter note). Opening an .mmi and saving it again keeps the song part, the song instrument, pan and track visibility, and tracks whose source you did not change keep your own notation and start position |
| MIDI .mid | Save as MIDI | For DAWs and similar. Instruments become GM programs, and bass drum and cymbal go on the drum channel. Extra soundpack instruments written only as a number (#42.3 etc.) get the GM program of the instrument found in the loaded pack, and pitches stay as written. Notes of different pitches tied with `&` are saved as separate notes in MIDI |
| WAV | Save as WAV | Renders the whole song with the current sound packs into an audio file (mute and solo as heard). Needs a sound pack. To get one file per track, use **Save tracks as WAV** in the same menu (chapter 12) |
| MML@ text | Export MML | For pasting into the game |

The title, author and memo you enter in Song → **Song info…** are saved in project, 3MLE and MabiIcco files (see Song info in chapter 5).

Just opening and saving a project (.mme) does not remove content this version does not know (information added by a newer BiNote); it is written back as it was. A file saved by a newer BiNote also opens, with a notice, if it says "this version may read it". Files that do not say so are not opened; reload the page to open them with the latest BiNote. Files saved by this version also open in 1.0.0-beta.32.

### Where files are saved

Set this in Settings → **Saving**.

- Chrome and Edge on a PC: the default is **Choose folder and name each time**. As when opening a file, a save dialog opens so you pick the folder and file name, and the next save starts in the folder you used last. For a WAV, press the **Save** button that appears once it is rendered.
- With this setting, once you save a project (.mme) (or open a project with **Open score**), the next save (Ctrl+S) writes straight to the same file without a dialog.
  - For an opened file, the first save asks once for permission to write.
  - To save to a new file, pick File → **Save as…** or press Ctrl+Shift+S.
  - If the file was moved or deleted and cannot be written, the save dialog opens again.
  - On iPad and Safari, browser limits mean every save goes through the share sheet or downloads.
- Chrome and Edge on a PC: pick **Save straight to a set folder** and choose a folder, and every saved file goes there without asking.
  - A file with the same name is overwritten, except that an unnamed new song is saved under a new name such as `new project 2` and keeps that name for later saves.
  - After the browser restarts, the first save may ask you to allow the folder again.
  - Pick **Downloads folder** to save through browser downloads.
- iPad and iPhone: with **Save through the share sheet** (on by default), saving opens the share sheet. Use "Save to Files" to pick a folder, or send the file straight to an app such as Google Drive.
- Other browsers (Firefox and so on) save to the Downloads folder.

What a project (.mme) includes and does not include:

- Included: the scores, editor state, and the file names and alignment values (offset, key positions and so on) of the original and background video
- Not included: sound packs, the original audio or video files themselves, app settings such as theme and language

To continue on another device, prepare the sound packs and the original and video files separately.

- If you pick an original or video with the same name again, the saved alignment values are loaded.
- Opening another song (score or project) closes the previous song's original and background video.
- If the project you open records an original or video with the same name as the one now open, it stays open and that project's alignment values are applied right away.
- A song made by transcribing the loaded original with **Transcribe from audio** also keeps the original and video.
- Removing an original or video you picked by mistake keeps the alignment values recorded in the song for the original file.

### Autosave

The song you are editing is kept in this browser automatically (latest 10, with no time limit). After a reload or closing the tab, open it from the start screen or from File → **Restore recent work**.

- BiNote saves about 1.5 seconds after you stop editing, and every 10 seconds while you keep editing.
- Songs with 3,000 notes or more are saved before they open in the staff view, even if you have only imported them. Songs you have not edited are counted separately, so they never push out songs you edited. When there are more than 10 works, only the most recently opened one is kept.
- If the app closed unexpectedly with a song open, the start screen asks **Continue where you left off?** the next time. **Continue** opens the last autosave. If you press **Close**, the song stays in Recent work.
  - It does not ask after you close the tab or reload. On phones and iPad, swiping the app away looks the same as an unexpected close, so it may ask.
  - If a large song was in the staff view when the app closed, it opens in the piano roll so the same thing does not happen again.
- If autosave fails several times in a row, **Not autosaved** appears in the status bar.
  - Use **Try again** to save again, or **Save as .mme** to keep it in a file.
  - The badge goes away once an autosave succeeds.
  - If it fails because storage is full, the badge appears right away and shows how much space this site uses and how much is left.
  - Removing sound packs you don't use frees space.
  - You can also see used and remaining space in Settings → Sound packs.
- If the same work is open in another tab, it shows as **Open in another tab** in the recent work list. Restoring it opens a copy, so the two tabs do not overwrite each other. The copy asks for a file name the first time you save.
- If an error happens while drawing part of the screen (piano roll, tab, staff or a window), the whole app does not freeze.
  - That spot shows a notice with **Rebuild view** and **Copy diagnostics** buttons (windows and the staff also have **Close**), and the song you are editing is autosaved right away.
  - If an unexpected error happens, BiNote autosaves right away and tells you whether it worked and why.
  - If it keeps happening, please report it with the diagnostics (chapter 16).
- Work autosaved by earlier versions still shows up and can be restored.

> [!WARNING]
> Autosave is for temporary recovery only. It can disappear if you clear browser data or space runs low. Always save songs you want to keep as .mme. On iPad, we recommend keeping them in the Files app.
>
> Safari, and any browser on iPad or iPhone, may clear a site's stored data (autosaves, sound packs) after 7 days without use. Apps added to the Home Screen are exempt.

### Settings file

Settings → **Saving** has a **Settings file** section (1.1.5). Use it to save your settings to one file and move them between devices, browsers, or the beta and stable pages. You can also open it from Command search. The file holds the settings of the piano roll, tab and staff views, whichever view you are in.

- Export settings: choose the groups (Display and views, Input, Shortcuts, Templates and so on) and press **Save to file** to make a `binote-settings-date.json` file.
- Import settings: choose which groups to import from a settings file. Dropping the file on the window or picking it in the score open window shows the same dialog.
  - Your own keymaps, templates and phrase shelf stay, and those in the file are added. Other settings change to the values in the file.
  - **Values that differ by device** (display scale and spacing, panel sizes, master volume, display sync, save method) are not selected when the file comes from a different kind of device, such as a PC file opened on a phone. Select them yourself if you want them.
  - BiNote has to reopen to change the settings. The open song is kept automatically and can be opened again from **Recent work**, but the undo history is lost. Close BiNote in other tabs and windows first.
- Reset all settings to defaults: your language, your own keymaps, templates, phrase shelf, sound packs and songs stay.
- Go back to previous settings: returns to the settings from before the last import or reset. You can go back only once.
- Not in the file: songs, sound packs, recording background images and the save folder.
- When you give the file to someone else, leave out **Playback and volume** and **Templates**. They contain sound pack file names and the names in your templates.

### New versions

When a new version is out, a "A new version is ready" bar appears.

- Click **Reload** and BiNote waits for the autosave of your current song to finish, then switches to the new version.
- If the autosave fails, it does not switch and tells you with **Not autosaved** in the status bar; in that case save as a project (.mme) and click again.
- For important work, saving as .mme before clicking is safer.
- You can also close the notice and keep working.

The app checks for a new version each time it opens, and if it stays open for a long time it checks again at most once an hour when you come back to the window. To check right away, open ? → **About BiNote** in the top bar and press **Check for updates**.

---

### Full backup

Save your automatically kept songs as one .zip file and open songs from it one at a time (1.1.5). Use it before moving to another device or clearing browser data. It works the same in the piano roll, tab and staff views.

- Save backup: open it from Settings → Saving → **Full backup**, **Back up all…** under the recent work list, or **Save full backup** in command search. Uncheck songs you do not need and press **Save as file**. The song open now is included with edits that have not been kept automatically yet.
- Open song from backup: open it from the same places, choose the backup file with Open score, or drop it on the window. The song opens as new work, so work on this device is not overwritten. It is not added to recent work until you edit it, so opening several songs does not push out your latest 10.
- The backup holds one project (.mme) file per song, versions included. You can also unzip it on a computer and open the files one by one.
- Sound packs, reference audio and video files, recording background images and settings are not included. Add sound packs again on each device.
- While Labs is on, the phrase shelf can be included too (1.1.5). Open the backup and press **Add to shelf** to add the phrases to this device. Phrases you deleted on this device are not added again.

## 12. Settings

⚙ in the top bar. Each section groups its settings in boxes. Press ⓘ next to a setting name to show its description under that row, or **Show all descriptions** at the top of the section. In a long section only the contents scroll; the list of sections stays in place.

### Settings tabs

| Section | Items |
|---|---|
| Sound packs | Add and remove, check and change priority (list order), storage status (space this site uses and space left) |
| Playback | Master volume, Light keys while playing, Light selected keys, Display sync, Instrument volumes |
| Display | Interface scale (90–150%: text, buttons, menus and dialogs together; bar numbers and event labels in the piano roll and tab view too; keys and notes use their own zoom buttons; saved on this device only), Screen spacing (Auto (default) · Narrow · Wide: height of buttons, lists and menus, and text size; Auto is wide on touch devices), Input borders (Auto (default) · Standard · Strong), Theme (Follow system · Light · Dark), Color set (Modern minimal (default) · BiNote default), Light background (White (default) · Light gray · Gray · Dark gray, darker in that order: less glare in the piano roll, tab, staff and dialogs while the screen is light; text and track colors get darker too, and on Dark gray the track colors can look a little muted; Modern minimal only), Calm view (fainter grid and black-key rows, dimmer unselected tracks, softer track colors; works with either theme, off by default), Selected track emphasis (fades the other tracks so the selected one stands out; None · Normal · Strong, separately for piano roll, tab and staff, or all at once with the All row; Strong for the roll and Normal for tab and staff by default; each view's ⋯ menu changes that view's value; selected-track notes always get a clear edge in their own track color), Accent color, Note look (Rounded corners · Border · Shade by v · Note names when zoomed in), Note volume numbers (Off · Changes only · All notes), Show timbre zones, Track colors (Fixed per track (default) · By position in score · Hue per score; a color picked in the track menu stays in every mode), MML editor text and text size, Roll during playback (Turn pages · Scroll continuously), Keyboard direction and Wheel direction (horizontal roll: Match key set (default) or your own choice), Maximum editors (the most you can pick in View → Editors, 2 up to the tracks in one score, 4 by default), Instrument picker (Window (default) · List) |
| Input | Tab fret pad (after a number: next cell or line below; triplets and tuplets on the note length pad), MIDI keys Velocity → v |
| Chords | Merge chords when importing MIDI, Distribute chords before splitting into score books |
| Saving | Choose each time, a set folder or Downloads (Chrome and Edge on a PC), Save through the share sheet (iPad and iPhone), Keep a version before big changes (on by default), Full backup, Settings file (export, import, reset all settings to defaults; see chapter 11) |
| Labs | Turn on Labs (off by default; on by default in the beta). Adds a **Labs** menu to the top bar |
| Language | Pick the interface language. At first BiNote follows your browser language (English if it is not Korean, English, Japanese, Traditional or Simplified Chinese) and remembers your choice |
| Shortcuts | Open shortcut settings (Key set: BiNote default / MabiIcco compatible / BiNote shortcuts v2, change keys) |

At the bottom are the version info and links to the guide and **About BiNote**.

The **?** menu next to Settings (⚙) in the top bar has Guide, Shortcuts, What's new in this version and About BiNote. The **About BiNote** window shows the version, checks for updates and links to the source code, licenses and problem reports. **Copy diagnostics** copies information to attach when you report a problem (chapter 16). You can also open this guide from Help in the status bar.

### Labs

**Labs** holds features to try before they are final.

- Turn it on in Settings → Labs to get a **Labs** menu in the top bar; turning it off only hides the menu and leaves your songs as they are.
- Results are plain MML (v and pitch), so the game and other apps play them as usual.
- Lab marks (used for undoing and for the tab display) are saved only in BiNote project files (.mme).
- They work on the selected notes in the piano roll, and on the selected notes (or the note at the cursor) in the tab.

The remaining sections of chapter 12 cover regular and Labs features together, by kind. In 1.1.0 most of them became regular features and work without turning Labs on. Still in Labs: Add pedal, Match note lengths to the reference, Start from chords, Add chord accompaniment, Reharmonize, Add reverb, Tempo from score video bar changes, Turn tempo patches into note lengths, Double or halve the notation, Print score, Match tempo to the reference, Match volume to the reference, Resolve out-of-range tempos into note lengths, Song fix-up, Join another song, Trim original, Transcribe from audio, Original level guide, Tap to sync, Pen input, New chord split for MIDI import, Per-bar tempo import and per-beat grid, Target number of tracks in Merge chords, Merge several scores into one in Merge chords, Choose how to play score books, Lengths outside the game, Chord name row, Ensemble guide, Rearrange sections, Find similar passages, Phrase shelf, Compare instruments and keys, Share, Keep original pitch, Sound map, Show as Symbols, Drum Staff, Drum Sound Names, Accidentals That Match the Key, Key suggestion, View and Print by Part, Staff Clef, MIDI output, and the switches in Settings → Labs (Show button names, Hear edits during playback, Fade notice).

### Staff in detail

- Staff view (view only): turn it on with View → Show ▸ → **Staff view**.
  - Turn it on to draw a staff for each track above the piano roll or tab.
  - It shows the same tracks the piano roll shows.
  - It draws notes, rests, ties (&), dotted notes, tuplets (triplets, quintuplets, sextuplets, septuplets and so on, recognized from the fraction of the note length), time signatures, bar lines, tempo (t) and dynamics (v approximated as pp-ff, only where it changes).
  - The song's key (the key box on the toolbar and key changes in the event row) is drawn as a key signature, and accidentals follow it.
  - Black keys outside the key are written as sharps in sharp keys and C major, and as flats in flat keys.
  - A bar where the key changes gets the new key signature (with naturals cancelling the old one), and in the wrapped layout every line starts with the key signature.
  - A key change in the middle of a bar takes effect from the next bar; the rest of that bar is written in the old key with accidentals.
  - Treble or bass clef is picked from the middle pitch of the track.
  - Notes that don't fit the beat grid (wobbly notes imported from MIDI, lengths such as l37) are moved to the nearest beat for drawing only and drawn in another color; their real position and length in the song stay the same.
  - Very short notes that would become zero length are not drawn, and the header tells you how many.
  - Click a note to select its track and go to that note (the piano roll selects it); click an empty spot to move only the cursor.
  - During playback the staff follows the playhead.
  - Use − and + in the header to change the width, and drag the bottom edge to change the height.
  - Only the bars on screen are drawn, so long songs scroll lightly.
  - The song is not changed. You can't enter or edit notes in this pane; to edit on the staff, open the Staff tab below. Articulations, ornament signs, pedal and repeat signs are not drawn (trills and grace notes are already written out as real notes, so they show as notes).
  - The notation library loads the first time you turn it on (VexFlow, MIT).
- Staff tab: open it with **Staff** in the toolbar view buttons or the View menu.
  - Choose Staff and the whole editing area shows the staff, wrapped into lines that fit the width like printed music and scrolled vertically (each line starts with its clef and name; lines other than the last are stretched toward the full width).
  - Only the lines on screen are drawn, and during playback the view follows the line with the playhead.
  - Click an empty spot to move the cursor to that spot on that line.
  - Each instrument has its own layout (the staff above the editor uses the same): piano, harp, music box and gramophone combine the tracks of one score that use the same instrument into a grand staff split at middle C (o4c), bass drum and cymbal get an unpitched percussion staff (one staff for the whole song when **Drum Staff** in Labs is on), and other instruments get one staff per track.
  - On a grand staff, notes at the same spot with the same length become one chord, and notes that overlap with different lengths go to a second voice (stems down).
  - Guitar is written an octave higher than it sounds, as is usual for guitar music, with an 8 under the clef (8vb); xylophone and music box, which sound an octave higher in the game than the written note, are written at their MML pitch with an 8 over the clef (8va). The Mabinogi Mobile chalumeau, which sounds an octave lower, is also written at its MML pitch, with an 8 under the clef (8vb, 1.1.5). Instruments that sound two octaves higher, such as the Mabinogi violin and cello, get a 15 (15ma).
  - You can select, enter and edit notes in the Staff tab too (see the staff selection, editing and note input items below). Record a MIDI keyboard in the piano roll or Tab, or with Labs on in the staff too (1.1.5).
  - The song file remembers the Staff tab; versions without it open the song in the piano roll.
- Staff slurs and track colors (1.1.0, view only): among notes joined with &, the same pitch is still drawn as a tie, and a chain that changes pitch (a slide, such as c&d&e) is drawn as one slur curve from its first note to its last (same-pitch notes inside the chain also get their tie). & is looked up only within the original track, so on the grand staff a note is never joined to another track's note.
  - Where the chain runs past the drawn range or the end of a line it gets a half curve, like a tie, and where it moves between the upper and lower grand-staff rows it is cut at that point with a half curve on each row.
  - A chord where several tracks are joined at the same spot gets one curve, and percussion rows get none.
  - With **Track colors** on in the header (on by default, saved on this device) each note is drawn in its track's color.
  - On the grand staff every chord head has its own track color; stems, flags, beams, ties and slurs use that color when all heads are from one track and the text color when they mix.
  - The first column of a grand staff lists the joined track names in their colors under the score name, as a legend.
  - While track colors are on, notes off the beat grid are drawn faded instead of in another color.
  - Clicking a chord head goes to that note's track.
  - Light colors that are hard to see on the background are mixed toward the text color.
  - The song is not changed.
- Grand staff split by track (1.1.0, view only): on a grand staff, when one score has two or more tracks, each track goes to the upper or lower staff instead of splitting every note at middle C.
  - A track goes up if the middle value of its pitches is middle C or higher, otherwise down, and its notes stay on that staff with ledger lines even when they cross middle C.
  - Voices are decided per bar: if the tracks on a staff share the same rhythm in that bar they become one line of chords, otherwise the highest track is the stem-up voice and the rest the stem-down voice.
  - Dynamics are counted per track and shown only where that track's v changes, and each staff writes the dynamics of its own tracks.
  - With only one track, when all tracks fall on one staff, or when a track has more than a quarter of its notes six or more ledger lines away, notes are split at middle C.
  - The song is not changed.
- Tempo view and staff drawing (1.1.0): **Tempo** in the staff header (saved on this device) picks how tempo marks are shown.
  - **Brief** (the default) groups a stretch where the tempo changes three or more times, each within a bar of the last, into one mark: rit. if it keeps getting slower, accel. if it keeps getting faster, otherwise rubato, with the range ("rubato ♩ = 40-110") at the start of the stretch and a dashed line to its end (standard score words, not translated).
  - The tempo that stays after the stretch is written as usual ("♩ = N"), and when the line wraps "(rubato)" is written again at the start of the line.
  - Hovering the mark shows how many times the tempo changes and the range; clicking it moves the cursor to the start of the stretch and opens the **Tempo list**.
  - The grouping is based on song time, so zooming does not change it.
  - **All** writes every tempo; from the second one in a bar only the number is written, and marks are measured and pushed right so they never overlap (a pushed mark is joined to its note by a short tick).
  - Bar width counts every note position on every staff and voice and the accidentals of chords; in the brief view grouped tempos take no room, so songs with many tempo changes get a shorter score.
  - Dynamics are written on one line under the staff, second-voice (stems down) rests are not drawn, and a bar where only one voice sounds is drawn as a single voice.
  - Staff height follows the whole song's range, and bar numbers sit above the staff at the left of each bar.
  - The song file and output do not change.
- Staff selection (1.1.0): in the Staff tab, clicking a note selects it (and moves the cursor there).
  - Clicking a note of another track makes that the selected track; you select within one track at a time.
  - Shift (or Ctrl)+click adds or removes a note, and dragging from an empty spot with a mouse or pen selects the notes in the rectangle (a finger drag scrolls).
  - To pick several with a finger, turn on **Add to selection** in the toolbar and tap them one by one.
  - Selected notes get an accent box, and the Staff view pane above the editor shows notes selected in the piano roll or tab with the same box. ←→ selects the previous or next note of the track, and ↑↓ moves the selected notes by a semitone (one scale step when key-locked input is on).
  - On selected notes you can use Select all (selected track), Copy, Cut, Delete, Octave up/down, v up/down and toggle slur (&), and the Transpose, Bulk volume and Fit to key dialogs open with the "selected notes" scope.
  - Commands that change note positions or lengths work from 1.1.0 (see "Staff length and position editing" below).
  - The grace, trill, arpeggio and slide dialogs also work in the staff from 1.1.0.
  - **Tapping a note** in the toolbar ⋯ menu (saved on this device) sets what a single tap does: **Selects it** (default) selects the note and shows an **Open in piano roll** button next to it, and a double tap opens the piano roll.
  - **Goes to piano roll** works as before, switching to the piano roll and selecting the note (Shift+click, drag and Add to selection still select).
  - The selection is carried over when you switch between the Staff tab and the piano roll or tab.
  - Notes too short to draw cannot be clicked but are included in Select all, and the header says "includes N hidden notes".
  - Notes on a locked track can be selected, but edits to them are refused.
  - On the grand staff each chord head selects its own track's note; a chord across several tracks cannot be selected at once.
- Re-enter pitches (1.1.0): turn on **Re-enter pitches** (Alt+E) in the Staff tab toolbar to keep the rhythm and change only the pitches, one note after another.
  - With Labs on, it also works in the piano roll and tab with the same key (1.1.5). See "Tap in rhythm" below.
  - The note to change gets an accent box and a vertical bar; it starts at the first selected note, or else the note at or after the cursor.
  - Pressing a note-name key A-G turns that note into the named note in the octave closest to the current pitch of the note before it (or to the note's own pitch if there is none) and moves to the next note.
  - Note names always follow the key signature of that bar (F in G major gives F#, whatever the key-locked input setting).
  - Fix accidentals afterwards with ↑↓ (semitone) and octaves with Shift+↑↓.
  - A MIDI key enters its pitch as is (no key signature; of keys pressed together only the highest is used; velocity does not change v). ←→ moves to the previous or next note without changing it, clicking a note starts there (regardless of the Tapping a note setting while this is on), Ctrl+Z undoes one note and moves the mark back to it, and Esc or the button again finishes.
  - Positions, lengths, v and & are not changed. Notes joined at the same pitch with & (ties) change together; notes joined at different pitches (slurs) change one by one.
  - Rests and notes too short to draw are skipped (the number skipped is shown), and the end of the track shows "Last note".
  - On the grand staff only the selected track's notes are visited.
  - It cannot be turned on for a percussion staff or during playback, and starting playback turns it off.
  - A-G are not taken while a text field has focus or a dialog is open.
  - Notes on a locked track are not changed and the mark stays put (skip with ←→).
- Staff length and position editing (1.1.0): the Staff tab now takes the same length and position commands as the piano roll for the selected notes.
  - Length ×2/½ (Ctrl+] · Ctrl+[) and dot (.) apply to the selected notes (or to the new-note length when nothing is selected); split (Alt+S) cuts the selected track's note under the edit cursor; join (Alt+G) merges selected notes of the same pitch that touch.
  - Paste (Ctrl+V) places the notes at the edit cursor (or where they were copied from if there is no cursor), selects them and moves the cursor to their end; paste in place (Ctrl+Shift+V) puts them back at the bar and beat they were copied from; duplicate (Ctrl+D) places one more copy right after the selection.
  - Select before/after cursor (Shift+Home · Shift+End) selects the notes of the selected track before or after the edit cursor.
  - The length field in the status bar can be edited too.
  - When a lengthened or pasted note cuts or removes a later note you get the same notice as in the piano roll, with "including N hidden notes" when some of them are too short to be drawn on the staff.
  - A tie (&) across a rest now lengthens the first note, as in the piano roll.
  - Notes drawn on the nearest beat because they sit off the grid are edited at their real (fraction) values, so after an edit the drawing may move to another slot.
  - Overlapping chord groups are refused as in the piano roll.
  - MIDI keyboard recording works in the Staff tab only with Labs on (1.1.5). Multi-track selection and pasting groups from several tracks work from 1.1.0 (see "Staff chord stacking and multi-track selection" below).
- Note entry (1.1.0): turn on **Note entry** (Alt+W) in the Staff tab toolbar to enter notes one at a time at the edit cursor (or after the last note of the selected track when there is no cursor).
  - Digits 1-8 pick the new-note length (1 whole, 2 half, 3 quarter, 4 eighth, 5 16th, 6 32nd, 7 eighth triplet, 8 16th triplet, the same table as MIDI step input); a note-name key A-G enters a note of that length and moves the cursor on.
  - The octave is the one nearest the note just entered (or the note before the cursor, or else the middle of that staff), and note names follow the key signature of the bar.
  - Fix accidentals afterwards with ↑↓ (semitone) and octaves with Shift+↑↓ on the note just entered.
  - Dot (.) and Ctrl+] · Ctrl+[ change only the length of the next note, not the note just entered. 0 is a rest (moves the cursor only; existing notes are not deleted), + (or =) lengthens the note just entered by the current length (drawn with a tie across a barline). ←→ move only the cursor to the previous or next boundary (start or end of a note in the selected track, or a grid cell), and clicking a note moves the cursor to its start (switching to that track if needed). Backspace·Ctrl+Z undo one step and put the cursor back. MIDI keys enter at the cursor just like piano-roll step input, and chords are spread over the next tracks of the same score (with note entry off the staff does not take MIDI notes). Entering over an existing note overwrites that spot without pushing later notes, and cut or removed notes are reported. Each entered note is played briefly, and the note just entered gets a dashed box. Bars are not filled up or snapped to the beat: lengths stay exactly as entered. A note too short to be drawn on the staff still goes into the song and the header says so. On a percussion staff the previous note's pitch is used. If a grand staff is split at middle C BiNote tells you once when you turn it on. Esc or the button ends it, as do starting playback or switching views. It cannot be on together with Re-enter pitches, and cannot be turned on during playback. Keys are not taken while a text field has focus or a dialog is open.
- Input pad (1.1.0): while note entry or pitch re-entry is on, a button pad appears under the staff.
  - It is on from the start on touch and pen devices (iPad, phones); with a mouse turn it on with **Input pad** in the toolbar (remembered on this device; pressing **Input pad** while the Select tool is on switches to note entry and opens it right away).
  - During Note entry, choose **Stack** in the pad's **Next | Stack** switch and the keys stack one chord note on the note you just entered, like Shift+A-G (if there is no note yet, the key enters that note; 1.1.0).
  - The top row has the length buttons (grid, whole to 64th, plus triplets if turned on in Settings → Screen) and dot; the next row has rest, + (lengthen the note just entered), ⌫ (undo one step), ←→ (move the cursor), ♯·♭ (semitone) and 8va·8vb (octave).
  - The bottom is a two-octave on-screen keyboard: the pressed pitch goes in as is, ignoring the key signature (like one MIDI key), and the keyboard follows the note just entered when it moves out of range. ◀▶ shift the keyboard by an octave.
  - Each button does the same as its key; during pitch re-entry the length row, rest and + are hidden.
  - There is no text field, so handwriting never pops up.
- Staff chord stacking and multi-track selection (1.1.0): during Note entry, Shift+A-G adds one chord note with the same start and length as the note just entered (the cursor stays).
  - Its octave is the one closest to the last stacked note (or the note just entered) and it follows the bar's key signature.
  - The chord note goes into the first track of the same score that is empty at that spot (locked tracks are skipped); if there is none, a new track is added up to the score's track limit, and when the limit is reached BiNote tells you and nothing is entered.
  - After stacking, ↑↓ and Shift+↑↓ fix the last stacked note, and the next note is entered with A-G as usual (+ extends only the note just entered).
  - If the chord note goes into a track not drawn on the staff, the track name is shown.
  - Multi-track selection: dragging a box from an empty spot selects notes of every track it touches, Alt+click selects all drawn notes starting at that moment, and Alt+A selects all drawn notes starting in the loop range (or the time the selected notes span).
  - Like the piano roll, these notes are used together by copy, cut, delete, ↑↓ (semitone) and the batch tools (transpose, bulk volume, and so on), and a block copied from several tracks is now pasted into its own tracks in the staff view too (BiNote tells you if a track is gone).
  - Other commands such as length, octave and volume apply only to the selected track's notes, as in the piano roll.
  - Multi-track edits that include a locked track are not done at all.

### Techniques & ornaments

- Ghost notes: plays the selected notes N steps quieter than the notes around them (4 by default). Songs differ in volume, so it follows the v of the nearest normal note in the same track (v9 around → v5). Ghost note numbers look faded in the tab.
- Harmonics: **Natural** uses the fret each note sits on in the tab (fret 12 = open string +12, fret 7 = +19, fret 5 = +24) and shows as `<12>`. **Artificial** is an octave above the fretted note and shows as `3<15>` (only artificial in the piano roll). The volume can be N steps quieter (2 by default).
- **Restore changed notes** in the window returns the selected ghost notes and harmonics to their original v and pitch.
- Add reverb: the game has no reverb, so notes imitate it.
  - The end of a long note is split into smaller notes of the same pitch, each played again a little quieter.
  - The v order is for a note played at v15 (6 3 2 1 by default) and is scaled for other v (a v9 note gets 4 2 1 1).
  - Pick the piece length (1/8 by default) and how much of the start to keep (1/4 by default).
  - It goes on notes this long or longer (1/2 by default) among the selected notes or the whole track; **Only notes followed by a rest** limits it to phrase ends.
  - Fill staccato gaps puts the same note, quietly (v4 by default), in the rest after a short note.
  - Pieces are not tied (the game ignores v after &).
  - No tracks are added but the character count grows, so check the count shown in the window.
- Reverb stamp: turn on the reverb stamp button in the piano roll toolbar (shown when Labs is on) and click a note to split it from that point. In the tab and staff, use Labs → Techniques & ornaments ▸ → **Reverb at cursor** for the note under the cursor. Clicking the start of a note keeps the start and places the tail from the end. It uses the tail settings of Add reverb.
- The reverb method follows the reverb section of a MabiIcco score-making guide.
- Cut short: writes the selected notes (the notes at the cursor if nothing is selected) shorter and leaves a rest in the freed space.
  - It imitates muting: the sound is not cut off, the note is just written shorter (the game ends the sound shortly after the note's length).
  - **Length** is 25, 50 (default) or 75% of the original or a set length (l64-l8); the result is fitted to a length the game can write exactly and never goes below the shortest length (l64).
  - Note starts and the next note's start stay where they are.
  - **Phrase ends only** cuts only the note right before a rest and the last note of the selection.
  - **Volume** stays as it is or goes quieter, like a ghost note (same rule as Ghost note).
  - Same-pitch notes joined with & count as one note and are shortened from their whole length; for notes joined at a different pitch (slides) only the last note is shortened.
  - The window shows how many notes change and each track's character count before and after, and you can listen to the original or the cut version.
  - Locked tracks are left alone. One undo step reverts it, and **Restore original** and **Edit again** in the Edit menu work too.
- Extend to next note (1.1.0, Edit → Techniques & ornaments ▸): the opposite of Cut short. It extends note ends to the start of the next note to fill short gaps, for example when transcribed fast notes sound like staccato. The piano roll, tab and staff views use the same window.
  - Gaps to fill (1.1.5): notes are joined only when the gap from the note's end to the next note is this long or shorter: **Up to a 16th note** (default), **Up to an 8th note** or **All**. Longer gaps stay as rests.
  - Scope: **Selected notes**, **Whole current track**, **All tracks** or **All tracks in the loop (selected bars)**. The window shows how many notes each scope extends.
  - **Whole current track** and **All tracks** work out each track on its own, so right-hand notes never change the rests in the left hand.
  - **Selected notes** and the loop treat notes in several tracks as one line (1.1.5): each note only reaches the next note that starts anywhere in the scope, and notes that already overlap stay as they are. If you pick both hands, notes stop at whichever hand starts first.
  - Fast notes spread over several tracks are not joined with **All tracks**. Select them and apply with **Selected notes**. The window tells you when there are many such places.
  - The window shows how many notes are joined and how many rests are left, and **Listen (original)** and **Listen (joined)** let you compare. If the scope is longer than four bars, you hear four bars from the first changed bar after the cursor.
  - Tied notes count as one sound and their last piece is extended.
  - The last note of a track, notes already touching the next one, notes whose new length can't be written exactly (game lengths in Mabinogi Mobile, tick grid in Mabinogi) and notes in locked tracks are skipped and counted.
  - You can give it a key in Key settings. The key applies to the selected notes at once, using the **Gaps to fill** you last chose in the window, and the status bar shows how many rests are left.
  - Edit → **Restore original** reverts it, and **Edit again** lets you change the gap setting (Edit again from 1.1.5).
- Add pedal (1.1.0, Labs → Techniques & ornaments ▸ → **Add pedal…**, **Let ring…** in the tab view): adds a sustain pedal to notes you already have.
  - The **Range** is selected notes, selected bars, this track or the whole song, as in other tools, and with two or more tracks you choose the **Tracks to pedal**.
  - **Lift** is every bar (default), every half bar, once at the end of the range, or until the same string is played again (tab default).
  - **At every chord change** (1.1.5), under Lift, reads the chords with the same method as the chord name row and lifts the pedal when the chord changes. While the chord stays the same, the pedal is held across bar lines. Where the chord name row is dimmed or empty, the chord is not certain, so the pedal lifts every half bar. The number of spans matched to chords and split by half bar is shown next to it. It also works while the chord name row is hidden.
  - **Lengthen** is the lowest note only (default), the lowest and highest notes, or all notes (tab default).
  - **Longest** (1.1.5) caps how long a lengthened note can be: **One beat** (default), **Half a bar** or **No limit**. A beat follows the time signature, so in 6/8 it is a dotted quarter. It isn't used when only the lowest note is lengthened.
  - Fast notes (1.1.5): notes in one track that follow each other within a 16th are not lengthened (on by default), and the number left out is shown next to the switch. This also leaves out 16th-note arpeggio accompaniments, so turn it off to let those ring.
  - **Let ring** in the tab view starts with **No limit** and fast notes included. If you used this window before 1.1.5, your saved choices start that way in the piano roll and staff too. Change them once and the new values are remembered.
  - If transcribed fast notes sound clipped, press **Extend to next note…** at the top. That window opens with the same range (1.1.5).
  - Compare **Listen (original)** and **Listen (lengthened)** before applying (1.1.5).
  - Notes joined with & count as one sound. A lengthened note stops before the same pitch is struck again and where the instrument has almost faded (30 dB below its peak).
  - If it would overlap the next note it moves to a free track in the same score, or, with no free track, only extends up to the next note (no note is dropped).
  - The window previews how many sounds are lengthened and each track's character count before and after.
  - It is kept in the made-by-tool record, so **Restore original** and **Edit again** in the Edit menu work (one undo step).
  - It opens from the same menu in the piano roll, tab and staff.
  - The **staff** shows each span under that track's staff as `Ped.` with a bracket at the release (once, under the lower staff of a grand staff). Spans added in the tab view are written `let ring` on the staff too.
  - The **tab** shows `let ring` with a dashed bracket under the fretboard, and `let ring throughout` once for a whole song span. The piano roll has no mark; you see the lengthened notes themselves.
  - If you edit a lengthened note yourself, the mark becomes faint. Undo or **Restore original** removes it, and it is hidden while Labs is off.
- Start from chords (1.1.5, **Start from chords** on the start screen, or Labs → Techniques & ornaments ▸ → **Start from chords…**): press chords to lay down an accompaniment, listen to melody options and pick one to start a new song. The same dialog opens in the piano roll, tab and staff.
  - It always starts from an empty song. If the open song has notes, it asks first, as New score does, and switches to a new song. Opening Add chord accompaniment in an empty song also opens this dialog.
  - Set the key, time signature, tempo and number of bars (4, 8, 16 or 32) at the top. The tempo follows the rhythm until you type your own. **End the last bar on the tonic chord** is on by default.
  - Choose a **Progression** to fill the cells and hear it right away, or build your own with the seven **Chords** buttons. Each press sounds the chord, puts it in the current cell and moves to the next one. Blue outlines mark chords that follow the previous one well.
  - If you press fewer chords than there are bars, the rest are filled by repeating them and shown faintly.
  - Press a cell to change its chord type and tensions. A cell you choose directly is always used as is, and **Undo direct selection** releases it. Other cells are changed and marked ◆ when they clash with the melody.
  - **Melody options** come three at a time in 4/4. Change how many notes they have with **Density**, and see more with **More options**. With the same chords and settings, the same number is always the same melody. In other time signatures only the accompaniment is added.
  - With a swing or triplet rhythm, **Add triplets** appears next to Density. When on, some of beats 2 and 4 in the melody become three triplet notes. It starts on for triplet rhythms and off for swing rhythms. It is not used when the density is **Calm**.
  - The options are made by fixed rules and are starting points to rework, not finished songs. One may happen to resemble an existing song, so check before you publish it.
  - On a PC, use number keys 1 to 7 to add chords, Backspace to delete, and ← and → to move between cells. Space listens and Enter adds.
  - **Add** puts 1 melody track and 2 accompaniment tracks in one score, so it can be played solo. One undo takes it all back. With **No melody**, the first track is left empty.
  - Select notes of the melody or accompaniment and open the same menu for **Edit Start from chords again**. If you edited the melody, it is kept and only the accompaniment is rebuilt; press **Replace with an option** to replace it. For settings not found here, such as two players or the swing ratio, use **Edit in Add chord accompaniment…**.
  - If you try to close the window without adding anything, BiNote asks first, but only when you have changed something since opening it.
- Match note lengths to the reference (1.2.0, Labs → Techniques & ornaments ▸ → **Match note lengths to the reference…**): takes only note lengths and pedaling from a piano original and corrects the lengths in your score. Pitch, start, number of notes and volume do not change. Piano roll, tab and staff use the same window.
  - What you need: a song whose notes hold lengths from the original. Importing a MIDI file transcribed with Basic Scriptor in 1.2.0 or later stores them with the notes. It works on PCs, phones and iPad.
  - Range: pick bars and tracks. Locked tracks cannot be picked.
  - **Until the key is released** (default): ends each note where the hand left the key. Some notes become shorter.
  - **Until the pedal is released**: extends notes for as long as the pedal held them in the original. When a note would overlap the next one, it moves to a free track of the same score, or stops before the next note if there is none. To keep notes on their tracks, turn off **Move to a free track of the same score when there is no room**.
  - Gaps shorter than the shortest rest cannot be written in the game, so they are joined to the next note. When this is off, the note is kept shorter instead.
  - The result tables show note counts and characters per track for both lengths side by side. Notes without a match in the original and notes with too large a difference are not changed. Tracks over the character limit are shown in red; you can still apply.
  - The preview strip shows the new lengths as bars. Listen to the score as it is now, each of the two lengths and the original to compare, and click the strip to play from that spot. When a score has 4 or more tracks, **Tracks 1-3 only** plays what is heard when you play alone.
  - The stored lengths are saved in the .mme file. After applying, press **Edit again** to choose again.
- Add chord accompaniment (1.1.0, Labs → Techniques & ornaments ▸ → **Add chord accompaniment…**): adds an accompaniment to a melody. It fills each bar (or half bar) with a chord found in the song or one that fits the melody, and lays an accompaniment on new tracks from those chords. It is the same menu and window in the piano roll, tab and staff views.
  - Pick the melody track and the **range** (bars of selected notes, selected bars, whole song). The **key** is guessed from the key signature and the melody, and you can change it.
  - **Chord range** is Easy (I, IV, V), Wider (adds ii, iii, vi, V7) or Jazz (seventh chords, 1.1.5). Jazz fills the cells with seventh and sixth chords such as Dm7, G7 and CM7.
  - Tensions (1.1.5): tensions are the 9th, 11th and 13th added on top of a chord. **Auto** adds only tensions that are in the key and do not clash with the chord. It turns on when you set the chord range to Jazz; in the other ranges the default is None.
  - Clashes with the melody (1.1.5): with **Avoid** on, accompaniment notes a half step away from a melody note on a strong beat or a long melody note are avoided. CM7 becomes C6 and G7 becomes G7sus4; when there is no chord to switch to, only that note is left out. Changed cells show ◆. Click the cell to see the reason, and use the **Keep** button to fix the original chord. Cells you picked yourself are not changed; they only show ◇ and the reason.
  - Starting chords (1.1.5): **Chords found in the song** (default) fills the cells with the chords of the tracks that are sounding now, read with the same method as the chord name row. Cells where the chord is not certain are suggested from the melody and shown dimmed. A cell with more than one chord uses the one that lasts longest, so for songs that change chords often, set **Change chords** to **Every half bar**. To use only the melody as before, choose **Suggest from the melody**.
  - Click a **chord per cell** button for three suggestions (share of melody notes that are chord tones), a chord you pick yourself (root + type + tensions), or a rest. Cells you pick are underlined and only the others are chosen again. Cells without melody keep the previous chord, and a pickup bar starts as a rest. Tensions that clash are dimmed; hover over or click one to see why. The **Current chord** line shows the notes you actually hear in that cell (1.1.5).
  - **Rhythm** (1.1.5): pick one from the list. Each row shows the meters it works in, a suitable tempo, and the number of tracks and people needed. Rhythms that do not fit the song's meter are dimmed and show the reason. The song's tempo is not changed.
    - Basic: Hold, Every beat and Bass only work in any meter. Broken and Bass + chord work in 2/4, 3/4, 4/4, 2/2, 6/8, 9/8 and 12/8. Broken triplets works in 2/4, 3/4, 4/4 and 2/2 and plays three notes from low to high on every beat.
    - Pop: Ballad, 8-beat, Shuffle (4/4), Triplet beats (2/4, 3/4, 4/4, 2/2)
    - Jazz: Swing Charleston, Reverse Charleston, Swing every beat, Walking bass only, Bossa nova, Swing triplets (4/4), Jazz waltz (3/4), 16th swing (4/4)
    - Dance: March and polka (2/4)
    - Korean (Gugak): Gutgeori (12/8), Semachi (9/8)
    - Japanese: Ondo (4/4, 2/2), Matsuri (4/4)
  - Swing rhythms have a **Swing ratio** (2:1, 3:1, 3:2). At 2:1, eighth-note swing splits two eighths into a 6th and a 12th, and **16th swing** splits two sixteenths into a 12th and a 24th. In Swing Charleston and Swing every beat, **Anticipate the next chord** plays the first chord of a bar early, on the last eighth note of the bar before (1.1.5).
  - The accompaniment is stacked closely below the lowest melody note of each cell, moving as little as possible from the previous chord and staying in the instrument's range. Notes on the same pitch at the same time are left out. New rhythms with a separate bass use the 3rd and 7th of the chord first, then tensions and the 5th if there is room.
  - **Players** (1.1.5): **Solo** adds to the melody's score and **Duo** adds a new score (pick the instrument). One person plays only tracks 1 to 3 of a score, so solo means one melody track and two accompaniment tracks. With more tracks, it does not block; it tells you how many people are needed. If the melody's score has no free track, a new score is used.
  - **Chord notes** (1.1.5) is how many chord notes are played at once (2, 3 or 4). The default is 2 for solo and 3 for duo. Rhythms where the bass and the chord take turns put both on one track to save tracks. How this sounds has not been checked in the game yet. Triplet beats uses up to 2; with 3 or more, the game tends to drop notes.
  - Each new track shows its game character count and limit, in red when over (it does not block). If adding the accompaniment creates spots that drop notes in the game, or borderline spots, it also shows how many (1.1.5). Tracks already in the song with the same instrument are counted too. Start from chords does the same.
  - **Listen** plays it with the melody (change the rhythm or a chord while listening and it continues from there, 1.1.5) and **Add** puts it in (one undo step). Existing notes are left alone. Select the accompaniment notes and open the same menu for **Edit chord accompaniment again**; **Restore original** in that window removes the tracks it made (with the score, if it made a new one). In the piano roll and tab, Restore and Edit again in the Edit menu also work.
  - It uses fixed rules only, so the same song with the same settings always gives the same result.
  - If you picked chords yourself and try to close without adding them, BiNote asks first (1.1.5). When you edit an accompaniment again, it also asks if you changed the settings.
- Reharmonize (1.1.5, Labs → Techniques & ornaments ▸ → **Reharmonize…**): changes the chord in one cell and leaves the melody alone. It works on accompaniment made with Add chord accompaniment and on accompaniment already in the song. Piano roll, tab and staff share the same window; on a phone it slides up from the bottom.
  - Click a name in the **Chord name row** to open that cell. You can also right-click the row, or use the menu or Command search. From the menu, it opens the cell at the playback position.
  - Candidates come from fixed rules: chords in the same key, secondary dominants, adding a ii before, tritone substitution, passing diminished chords and chords borrowed from minor. Each line shows the reason and how well it fits the melody. Songs without seventh chords get triads only.
  - Click a line to hear it with one bar before and after. Compare with **Listen to original**, then press **Change** (one undo step). If the chord you want is not listed, use **Pick yourself** to choose the root and type.
  - Chords that fit the melody less well but are still usable appear under **Colorful candidates**. Chords that clash with the melody or sound the same as now are left out and only counted. Click the count to see the chord names and reasons.
  - In existing accompaniment only the pitches move. Rhythm, lengths, volume and the number of tracks stay the same. The melody track is a guess; if it is wrong, change **Melody track**. Leave tracks out under **Accompaniment tracks to change**.
  - Accompaniment made with Add chord accompaniment is rebuilt in that cell only. Other cells and notes you edited stay as they are, and **Edit chord accompaniment again** shows the new chord in its cell.
  - If the chord in a cell is uncertain, you confirm the current chord first. Character counts of the tracks that change are shown before you apply.
  - Open a changed cell again and **Original chord** is at the top. The record is saved in the project file (.mme). If you export to MML and import it again the record is gone, so the chord name row may read the changed chord as another name.
  - Keyboard: ↑↓ choose a candidate, Space listens, O compares with the sound before the change, ←→ move to the previous or next chord, Enter applies.
- **Insert drum pattern** (1.1.5, Labs → Techniques & ornaments ▸ → **Insert drum pattern…**): turn cells on to make a 1- or 2-bar drum pattern, then repeat it from the bar at the edit cursor. It works on drum, bass drum and cymbal scores. The same panel opens in the piano roll, tab and staff views.
  - Select a track of a drum, bass drum or cymbal score and open the menu. On a PC or tablet the panel opens below the view, and on a phone it fills the screen. The volume lane folds while the panel is open and returns to its previous state when you close it.
  - Each row is one sound. The six most used rows show first. Press **Show 9 more rows** to see all 15.
  - Bass drum and cymbal (trial): every bass drum score and cymbal score in the song gets one row. The pattern goes into both scores at once and is undone in one step. As the scores are separate, you can turn on all rows at the same spot. Scores for missing instruments are not created.
  - Press a cell to turn it on, and press it again to turn it off. Drag sideways to turn several cells on or off. In the game each track plays one sound at a time, so up to 3 cells can be on at one spot.
  - Volume: choose Soft (v8), Medium (v11) or Strong (v15) in **Volume for new cells**. In Mabinogi Mobile songs these are v5, v7 and v10. Right-click a cell, or press and hold it, to change its volume.
  - Press a row name to open its menu. You can fill every 2 cells, every 4 cells or every beat, clear the row, or change the cell length to 16th, 8th or 8th triplet.
  - **Play pattern** repeats the pattern at the tempo of the cursor. It keeps playing while you change cells. **Play with song** plays the song as it would be after inserting. The song is not changed.
  - Set how many bars to fill in **Where to insert**. It stops before a bar with another meter or length, and skips a pickup bar. The track's character count and the number of notes going out always show above the **Insert** button.
  - Note length: **Until the next sound** uses fewer characters, and **One cell** writes short notes. In the game's sound file, drums ring to the end even when written short, so both sound the same. For drums, this has not yet been confirmed with a recording from the game. Bass drums and cymbals stop soon after the written length, so choose **Until the next sound** to let them ring.
  - Drums already in the range are replaced by default (**Replace all of them**). Choose **Replace only the tracks the pattern uses** to keep the other tracks. The notes to be removed are marked in the view before you insert.
  - Sounds are divided between tracks automatically. The current and new character counts are shown for each track. If a track goes over the limit, use **Use one volume** or shorten the number of bars. Frequent volume changes within a track add many characters.
  - **Insert** can be undone in one step. The inserted notes are ordinary notes that you can move or delete. The last pattern stays on this device and is not saved in the song file.
  - Keyboard: move with the arrow keys, turn cells on and off with Space, and press 1, 2 or 3 for Soft, Medium or Strong.
- Bend: joins the selected notes (the notes at the cursor if nothing is selected) with semitone steps and & to imitate a guitar bend.
  - Game MML has no pitch bend, but notes of different pitch joined with & change pitch without being played again, so fast bends sound quite convincing.
  - **Shape** is Bend up (7b9), Bend and release (7b9r7) or Pre-bend and release (7pb9r7), and **Width** is a half step, a full step (default), 1½ or 2 steps.
  - **Selected note is** says whether the selected note is the bent pitch (default; transcribed by ear or from MIDI) or the pre-bend pitch (entered from tab at the fretted pitch).
  - **Speed** Fast (about 30 ms), Normal (about 60 ms, default) or Slow (about 120 ms) picks the nearest game length at the tempo there, or you can set the step length (l64-l8).
  - BiNote tells you when the tempo is too slow to step faster than l64, and when a step is longer than 100 ms so the steps may be audible like a slide.
  - With **Start bending** set to **After holding**, the pre-bend pitch sounds for the set length first (late bend); shapes that come down use **Release at** (1/2, 1/3 or 2/3 of the note, or a length from the note start).
  - Bends narrower than a semitone and volume changes during a bend are not possible in the game.
  - Crossing a timbre boundary (lute and others) makes the later note sound at a wrong pitch in the game. By default the tie is kept and a red dashed line warns in the preview; **Skip that note** is also available.
  - A note tied from the one before is skipped, and an original & to the next note is kept by the last piece.
  - The window shows the added character count and a preview before you apply.
  - In the tab, the chain is written in one box at the pre-bend fret like `7b9`; a chain whose steps you edited by hand shows as a slide again.
  - Locked tracks are left alone. One undo step reverts it, and **Restore original** and **Edit again** in the Edit menu work too.
  - **From below** and **Up and back** in the Trill window's slur shapes moved to this tool and are hidden for new use (old records can still be edited again).
- Arpeggio track folding: has no menu item; a **Fold tracks** box appears under **Roll** in the arpeggio window.
  - Entering a full six-string chord in tab adds tracks; choose e.g. **Into 4 tracks** to keep only the first tracks in track bar order and put the later tracks' chord notes into them.
  - A track plays one note at a time, so the first note, the lowest note (bass) and the last notes ring to the end, and the notes in between stop where the same track's next note starts.
  - With a fast roll (l48, l64) fewer tracks still sound like all six strings were strummed.
  - Chords with a locked track, notes joined by &, the same pitch twice or notes too short are only rolled.
  - You can delete tracks left empty from the track bar, but then Restore original can't be used.
  - Works in the piano roll and tab.
- Tied trill shapes: has no menu item; turning on **Tie with &** in the trill/tremolo window adds **Shape** and **Mix in re-attacks**.
  - Shapes are **Alternate** (as before), **Bend up from below** (starts the interval below and rises a semitone at a time, then stays on the main note), **Up and back** (main → other → main, once), **Trill at the end** (stays on the main note, then alternates only in the last 1/2, 1/3 or 1/4) and **Droop at the end** (falls a semitone at a time at the end).
  - The interval above (in semitones) sets how far it moves, and each step is one note length.
  - The game only uses the first note's v in a tied chain, so v on tied notes does nothing.
  - For loudness changes, use **Mix in re-attacks** to break the tie every 2, 3 or 4 steps or every beat; a re-attack restarts the sample so long wobbles come back to life, and the v shape is applied only to re-attacked notes.
  - Notes whose chain would cross a timbre boundary (o3e, o4e and so on for piano, lute and harp) or exceed the pitch-difference limit are skipped and counted.
  - How it sounds in game has not been checked with recordings yet.

### Select & fix

- Set selected note length (1.1.0, Edit → Edit notes ▸, Ctrl+\): sets the selected notes (in the tab, the note at the cursor if nothing is selected; in the piano roll and staff, every note of a multi-track pick) to one length.
  - Pick from plain, dotted and triplet buttons, the tuplet set in the Tuplet window, or type one (`8.`, `12`, `3/16`; only lengths the game can write exactly).
  - Inside the window, number keys 1-5 pick 1/4-1/64, 6-8 pick 8th, 16th and 32nd triplets, . adds or removes a dot and Enter applies.
  - **Keep starts** moves only the ends; a note that would run into the next note in the same track stops just before it (no note is cut or pushed).
  - If you need the exact length even if it cuts the next note, use the length box in the info panel (it then tells you how many notes were cut).
  - **Back to back from the first note** collects the starts of the selected notes in all tracks as columns and places them again without gaps from the first note.
  - Chords stay in the same column and rests in between disappear.
  - Nothing changes if an unselected note sits between them or the new end would pass the next unselected note (the missing length is shown).
  - Same-pitch notes joined with & count as one sound and become one note (the first note's v); tied chains that change pitch (slides, bends) are skipped.
  - The window counts the changes for each placement beforehand, and one undo reverts it.
- Triplet on/off (1.1.0, Edit → Edit notes ▸, `/`): the partner of the dot key.
  - The selected notes are scaled ×2/3 (to triplets) or ×3/2 (back) from the first note, so starts move too.
  - Three 8th notes become one connected 8th triplet group, leaving an 8th rest of room after it.
  - Dotted, joined or mixed lengths, results that can't be written as one length (l64 in Mabinogi Mobile), and undoing a triplet that would have to stop before the next note are left alone with a notice.
  - With nothing selected it switches the new-note length, such as 8 ↔ 12.
  - With several tracks selected in the piano roll, all tracks change from the same reference, like length ×2/½ and the dot key.
- Drag several note ends together (1.1.0): in the piano roll, with two or more notes selected, grabbing the end of one of them and dragging moves the ends of all selected notes (other tracks' notes too in a multi-track pick) by the same amount.
  - Notes of different lengths keep their difference (use the Set length window for one length).
  - Each note stops on its own: at one grid cell when shortening (or its own length if it was shorter), and before the start of the next note in the same track when lengthening; moving your hand back brings them back.
  - For tied notes only the last piece changes. Grabbing an unselected note still changes only that note.
  - Notes in locked tracks are left out with a notice, and one undo reverts it.
- Play selected notes only (1.1.0, Edit → Select ▸): plays only the selected notes, from the first note to the end of the last, then stops. With nothing selected it plays the current track's notes inside the loop. The song and the tracks' mute and solo are not changed, and selected notes in a muted track are heard too. You can give it a key in Key settings.
- Volume scatter (1.1.0): the Volume (bulk) window gets a **Scatter** mode.
  - It moves each sound's v by a value within ±1-3 steps to loosen mechanically even dynamics (tied notes follow the first note's v, and it never leaves the v range).
  - Different v per note means more game characters, so the window previews the character count of the changed tracks (now → after) and how many tracks would go over the limit.
  - **Reshuffle** gives another result. Timing is not scattered (off-beat lengths make the text long quickly).
- Major/minor change: Song → Change all at once ▸ → **Major/minor change…** turns a major song into the minor key on the same tonic (or back).
  - Only the 3rd, 6th and 7th scale degrees move by a semitone (choose natural, harmonic or melodic minor); note count, lengths, volume and ties stay the same.
  - The window guesses the current key from the notes (within the key signature's major and relative minor when one is set), lets you change it, and shows one line per key-signature section.
  - When changing the whole song, the key signature can change too.
  - Notes outside the scale stay as they are, and percussion tracks are not changed.
  - On the tab, strings are picked again; notes that can no longer be played (an open lowest string going down) are only counted, not deleted, so you can see and fix them in the piano roll.
  - The changed notes stay selected, and one undo brings back the notes and key signature together.
- Section duplicate, marker list, go to bar (1.1.0): Song → Bars & time signature ▸ → **Duplicate section…** inserts a bar range (the loop range's bars if one is set, or typed as `12` or `12-16`) once more with all tracks, tempo, time signature and key, 1 to 8 times, right after it or before bar N, and pushes the rest back.
  - It uses the same path as the insert mode of Paste another song, so tempo and time signature return to the original at the end of the block, and the reference and background video offsets move by the same rules.
  - With **Also copy structure markers** on, the block's structure markers come along; work memos and made-tool marks such as arpeggio are not duplicated (a made record crossing the insert point is cut).
  - The window previews the notes coming in, the notes pushed back, the notes split in two and, per track, the character count (now → after / limit); tracks over the limit are shown in red but not blocked.
  - One undo step reverts it. View → Panels ▸ → **Marker list** is a floating panel that lists structure markers by position (bar:beat), name and time; press a row to go there. With Labs on, the scissors button in a row sets whether score books are split there (1.1.5).
  - **More** (the down arrow) at the end of a row opens buttons below it. **Loop** sets the loop range from that marker to just before the next one, **Duplicate…** opens the duplicate window for the same range, and **Delete marker** deletes the marker.
  - **Go to bar** (Ctrl+G) asks for a bar number and goes to its start, and **Previous marker / Next marker** are Ctrl+Shift+←/→ in the BiNote key layout (changeable in Key settings).
- **Rearrange sections** (1.1.5, only while Labs is on): move, take out or repeat sections to build a new order and open it as a new song. Use it to make a short version without the interlude, or to lift out a drums-only passage and join what is around it. Piano roll, tab and staff open the same window.
  - Open it from Labs → **Whole song ▸** → **Rearrange sections…**, **Rearrange…** in the marker list, or the command finder.
  - Sections start at structure markers. For a song without markers, split every few bars at the top of the window or type places such as `43, 84:3` (`84:3` is beat 3 of bar 84). Select a section and press **Split at a bar…** to split only that one. These places are not added to the current song; they become structure markers in the new song.
  - Drag the bars under **New order**. On the keyboard, ←→ selects, Alt+←→ moves, Delete takes out and Ctrl+Z undoes. On a phone, drag ≡ or use ↑ ↓, and find the rest under **⋯**. Sections taken out stay below; press one to put it back near its original place.
  - ◆ marks a join between sections that were not neighbours. Notes ringing past the edge are cut there, and notes held over from the section before are left out. **Joins and notices** shows how many, and whether the tempo, meter or key changes. Sections that were already neighbours carry on unchanged.
  - Press ◆ for **Suggested cuts**: places in the two sections where the chords carry on, grouped as nearby, in between, and farther but more natural. Try **Listen to 2 bars each side**, choose one, and press **Use this place** to take out that much more. The suggestions follow rules based on the chords read from the song, so listen before you decide. Bars without chords, such as drums only, are not compared.
  - In the same place, **Rest at the join** adds 1 beat, half a bar or 1 bar, and the end of the first section and the start of the next can be moved a beat at a time. If the bar lines no longer line up, one short bar is added.
  - **Open as new song** opens an unsaved song named "title (rearranged)". Work memos are carried over once, where their section first appears, and made-tool records such as arpeggios become plain notes. The original recording and background video are not linked. A section holding the pickup bar can only stay first.
  - The last order stays while the song is open, even if you close the window. It is not saved in the file.
- **Find similar passages** (1.1.5, only while Labs is on): after fixing a passage, copy it to the places in the song where the same passage returns. Piano roll, tab and staff open the same panel.
  - Open it from Labs → Select & fix ▸ → **Find similar passages…**, or the command finder. It opens as a panel on the right on a PC and as a bottom sheet on a phone.
  - The source is the bars and tracks of the selected notes. With nothing selected it is the loop range, or else the bar at the cursor. You can type it under **Source**, such as `9-12` or `9:3-13:2` (from beat 3 of bar 9 up to beat 2 of bar 13), or choose a section by its structure marker. A source with fewer than 3 notes is not searched.
  - The list shows, in bar order, places where at least 60% of the notes match in position and pitch. **Show less similar places** goes down to 40%. For a place that was not found, press **Add a place…** and type its start bar.
  - Select a row to move the view there and mark what would change: green dashes are notes coming in, red hatching or strikethrough is notes going away, and an orange line is a length change. **After copying** shows the notes as they would be. The song cannot be edited while it is on.
  - Check the places and press **Copy to N places**. The change in character count is shown first. One undo step reverts everything.
  - By default **Notes only** keeps the volume already at each place. With **Notes and volume** you can also copy to places where only the volume differs.
  - Notes that start outside the range are never removed or changed in pitch. Made-tool records such as arpeggios are not copied; the copied notes are plain notes. Tempo, meter and other tracks do not change.
- **Phrase shelf** (1.1.5, only while Labs is on): keep passages you use often under a name and insert them at the cursor in any song. Piano roll, tab and staff open the same panel.
  - Save: select notes, then choose Labs → Select & fix ▸ → **Save as phrase…**, or **Save selected notes…** in the panel. A phrase holds up to 6 tracks from one score, with volume and tab strings.
  - Insert: put the cursor where the phrase should go and open Labs → Select & fix ▸ → **Phrase shelf…**. It opens as a panel on the right on a PC and as a bottom sheet on a phone. Select a phrase to see notes coming in (green dashes) and notes going away (red hatching or strikethrough), then press **Insert**. One undo step reverts it.
  - Tracks: the phrase fills tracks in order from the selected track. You can change the receiving track for each phrase track or choose **Leave out**. If there are not enough tracks, choose whether to add new ones.
  - Method: **Overwrite** removes the notes in that place. **Insert and push** moves everything after it back by whole bars, in all tracks.
  - Pitch and volume: when both the phrase and the song have key signatures, the pitch is fitted to the key. Change it by semitones or octaves. Keep the phrase's volume or use **Match this place**.
  - For a phrase that starts partway through a bar, turn on **Same position in the bar** to insert it on the same beat it was saved from.
  - Inserted notes are plain notes. Changing or deleting a phrase on the shelf does not change songs you already inserted it into.
  - The ⋯ button renames, exports to an .mme file or deletes. When you open a phrase file, BiNote asks whether to add it to the shelf or open it as a song.
  - The shelf holds up to 200 phrases in this device's browser. An app added to the home screen and the browser have separate shelves. Use **Export settings** or **Full backup** to move it to another device. It does not sync through Google Drive.
- Join another song (Settings → Labs, only while Labs is on): pastes a bar range of another song into the open song from a chosen bar, all tracks at once.
  - Use it when you wrote the rest of a song elsewhere and want to join it.
  - Open it from Labs → Import & export ▸ → **Join another song…**, by right-clicking the bar-number row of the roll (long-press on iPad) → **Paste another song from here…**, or with **Paste at a bar…** in the **Paste MML@** window.
  - The source is a .mme, .mml or .mmi file or MML@ text (open a MIDI file as a new song first and save it as .mme).
  - The paste bar starts as the bar after this song ends (end rests included), and the source range as the bars from its first note to its last, so a source written after empty bars lines up the same way.
  - Each source track gets a destination (a track of this song, a new track in a score, a new score, or don't import), matched automatically by instrument and order; just fix what you want.
  - If there are notes after the paste bar, **Insert** (push the rest back by the range length) is the default, and the window asks, showing both results side by side (notes pushed; notes deleted and cut).
  - If **Overwrite** deletes notes, the button turns into "Delete N notes and paste".
  - With **Also bring tempo and meter** on (default), the source range's tempo, meter and key come along and the original tempo and meter are restored where the range ends.
  - A source without tempo (MML@ without t) keeps this song's tempo.
  - **Also bring markers and memos** copies the source range's markers. v values are kept as they are (each row shows the average v); the 6-track and character limits are not blocked, only warned about in the preview.
  - Before pasting it checks the result on its own: if sound outside the paste range, a track length (end rests), tempo or memos would change, it leaves the song as it is and says why.
  - One undo reverts it.

### Tempo

- Tempo from score video bar changes: gets a tempo from score videos that shade the current bar with a colored box and move it when the bar changes (such as videos from sheet music practice sites).
  - Open the video with the piano roll toolbar ⋯ → Background video (or File → Import ▸), turn this on from Labs → Tempo ▸ and press **Find bars**: the video plays once, out of sight, to the end while the moments a new box appears are found.
  - It takes as long as the video (half at **Speed** 200%, a little less exact), and the video never leaves your device.
  - Press **Stop** partway to use what was found so far.
  - Changes far from the rest at the very start or end, such as a title or end screen, are left out.
  - Enter which bar the first change starts in **First one is bar** (the initial value is the nearest bar from the current tempo and video offset) and press **Set tempo**: each bar gets a tempo as with bar taps.
  - Merging, flagged taps and waveform snapping follow the tap tempo bar settings, and one undo reverts it.
  - Fix all works within the character limit (2400) by default: if a track goes over, it also distributes chords to tracks with the same instrument (can be turned off), and if it still goes over, it leaves out spots with fewer notes to delay and more characters first, fixing only what fits.
  - A song already split into score books is fixed only as far as the number of books does not grow.
  - Skipped spots are marked in the list, and Fix on a row fixes just that spot.
  - Fixing one spot usually adds about 10 characters.
  - Accuracy is one video frame (about ±33 ms per bar at 30 fps), and spots where the video's maker synced a bar wrong come along as they are, so check the flagged spots.
  - Videos with a sliding playhead line don't work yet.
- Fermata / breath mark: Song → Tempo ▸ → **Fermata / breath mark…** lowers the tempo only while the selected notes sound (or the note under the cursor in the current track, or the first note of the song when there is no cursor).
  - Lengthening the notes would push every later bar back; doing it with tempo keeps bar positions as they are.
  - **Fermata** makes the range sound 1.25, 1.5 or 2 times longer (or type 1.1-4): every tempo in the range is divided by the factor, and the original tempo comes back at the end.
  - **Breath mark** slows only a short slice (l16) just before the end, so the next note comes 0.15, 0.25 or 0.4 seconds later (or the time you type).
  - If one slice is not enough it widens to l8, then l4, and if that is still not enough the delay is as long as it can be.
  - Note lengths are not touched, so sustained instruments just ring longer instead of stopping (shorten the note to make a gap).
  - Before you apply, the window shows the tempo changes (t120 → t80 and so on), how many seconds are added and the actual factor (tempos are whole numbers, so it can differ a little), whether the game tempo range (t32) stops it, scores it cannot write into, and the character count per track.
  - Tempo applies to the whole song, so other tracks sounding there slow down too.
  - Applying it twice to the same notes slows them again.
  - One undo reverts it.
- Tempo list: View → Panels ▸ → **Tempo list** keeps a table of every tempo in the song open (bottom right, so you can work while looking at the song).
  - Each row shows the **position** (bar:beat), the value, the % change from the previous tempo and the time at that point, with marks for **out of range** (outside the game tempo range), **sudden** (a big change within one beat), **same** (same as the previous one, so removing it keeps the speed) and **mid-note** (in the middle of a note in some track).
  - Press a position to move the cursor and view there, edit a value (Enter) to change it right away, and ✕ to delete that tempo.
  - Pick several rows to change them by **± BPM** or %, or delete them together.
  - At the top are **Loop range only**, **Add tempo at cursor** (the Alt+B window), **Remove same values** (a t after the last rest is kept and reported, since removing it would change the game length), and Fill tempo in each score when a score is missing tempos.
  - The list is always rebuilt from the current song, so it follows undo and other edits, and each edit is one undo.
  - A value that is not a whole number or is below 1 is not accepted and goes back to the previous value.
  - If you delete the first tempo of the song, a notice tells you that it now plays at t120. **Undo** in the notice brings it back.
  - When it is open together with **Marker list**, **Per-track volume**, **Dynamics vs. original** or **Song and score MML volume (v)**, the window opened last appears in front, slightly offset. Click a window behind to bring it forward. After you click inside a window, Esc closes only that window and leaves playback and the note selection alone. Esc closes **Work notes** the same way. This works the same in the piano roll, tab and staff.
- Notice in Match note starts to the reference (1.1.5): when the chosen bars have a large tempo gap from the original, the window shows the bar where it starts and its largest value, and asks once more before applying. This tool only looks for original sounds close to each note, so where the tempo gap is large, notes can be matched to the wrong sound. Match the bar tempos first.
- Match tempo to the reference (1.1.5, Labs → Tempo ▸): finds bars with a tempo gap from the original and writes tempos so they meet the original there. Piano roll, tab and staff use the same window. Load the original and set its start with **Offset** first. If the first bars all have about the same large tempo gap, the window tells you the value to set.
  - You can also open it from Dynamics vs. original. When a bar has a tempo gap over 0.3 seconds, that window shows where the gap starts and its largest value, and the **Match tempo to the reference…** button next to it opens this window with those bars selected. After you apply, the dynamics table is worked out again.
  - The window opens with the bars from where the tempo gap starts to the end of the song selected. If there is a loop range, that range is selected.
  - **Unit** is the spacing of the tempos. The default is half a bar; bar and beat are also available. Bars that still don't fit are split finer automatically.
  - The table shows, for each bar, the tempo gap now, the gap afterwards and the tempos to write. Places already within 0.08 seconds are left alone. Press a bar number to go there.
  - **Tempo varies a lot** marks a bar whose speed changes too much inside the bar to match fully. **Out of range** marks a bar that would need a tempo outside the game range.
  - **Then match note starts too** brings each note closer but adds many tempos and characters. **Check lengths** marks bars where neighboring tempos differ by more than 1.4 times, so the note lengths in the score may be worth a look.
  - Some bars may be matched wrongly, more often with mixed recordings or an original whose notes differ a lot from your song. Listen along with the original after applying. One undo brings it back.
- Resolve out-of-range tempos into note lengths (only while Labs is on): when tap tempo / video bar changes, dragging a bar line on the waveform strip, the tempo window (Alt+B) or Match note starts to the reference produce a tempo outside the game range (t32-t255), instead of clamping it to the limit the notes of that tempo piece (up to the next tempo) are doubled (or halved, or 4x / 1/4 if needed) and an in-range tempo is written.
  - For example t300 becomes half lengths at t150, and t20 becomes double lengths at t40.
  - Timing stays the same and the bar length (time signature) changes with it (a 4/4 bar becomes 4/8 or 4/2).
  - Taps and bar line drags resolve right away and report it; the tempo window has a **Write as note lengths** button, and Match note starts has a **Resolve as lengths** button in the unmatched notes list.
  - If halving would create an unwritable length (such as l128) or even 4x doesn't reach the range, the value goes in as before (taps use the limit) and the reason is shown.
  - One undo reverts it. Tempos already clamped to the limit have lost their real value, so this can't fix them; Song check lists tempos equal to the limit (t32 or t255) as info so you can re-fit them with Match note starts.

### Original, import & export

- Trim original: Labs → Import & export ▸ → **Trim original…**, or **Trim…** on the original bar.
  - Pick the parts and order from one or more original files and bake them into one .wav that becomes the original.
  - Use it to follow an arrangement without the interlude, or a mashup such as "verse of song A + chorus of song B".
  - From the top, the window shows **Sources** (Add files…, or drop files on the window), the piece list (▲▼ to reorder, Duplicate, Delete, rests, and **Listen to join** between rows) and the selected piece up close.
  - There, drag a handle, tap the waveform to listen and press **Start here** / **End here**, or type the start and end in 0.01 s steps (← → move 10 ms, with Shift 100 ms).
  - Pieces from the current original show the song's bar lines faintly and the handles snap to them, so you can "cut bars 17-24" by bars.
  - Each piece gets a 10 ms fade at both ends and pieces are butted together without overlap, so the result is exactly as long as the pieces added up.
  - **Bake and use as original** makes the baked sound the original right away; save the 16-bit .wav with **Save wav…** on the finished screen (the original's sound is not stored in the .mme, so keep the file).
  - If the first piece comes from the current original, the original offset moves by the length cut from the front so the bars you already wrote still line up.
  - The piece list (source file names and lengths, starts and ends) is written inside the baked .wav: open that .wav as the original and press Trim to get the list back.
  - Reconnect the sources with **Pick source again…** (same name and length), or keep cutting without them using **Use current sound as one piece**.
  - Dropping two or more audio or video files at once asks whether to join them in this window.
  - Limits: on a PC, 30 minutes and 1 GB per source file and 30 minutes of result; on iPad, phones and Android tablets, 10 minutes and 300 MB per source and 10 minutes of result; up to 6 sources and 24 rows (values before device testing).
  - Video files are baked for their sound only, but **Show video** on the original bar shows the matching spot of the source video by the piece list without re-encoding it (audio pieces and rests show no picture; after a reload, pick the source videos again with **Pick videos…** in the video window).
  - The baked original's waveform strip shows piece boundary lines and source names; click a name to open this window with that piece selected.
  - There is no tempo or pitch matching, overlapping, or per-piece volume.
  - Closing the window keeps the list; reloading the page clears it.
  - The song is not changed.
- Trim original: overlay lanes, volume, bake song, bake-time fixes (1.1.0): each piece row now has a **Lane** box (lane 1, 2, 3).
  - Pieces in the same lane still join in list order, and lanes 2 and 3 play on top of lane 1 from the start of the result (put a rest in that lane to delay it).
  - Use it to lay vocals over a backing track or to stack two songs.
  - The result length follows the longest lane, and the result is still one .wav.
  - Video follow, waveform boundaries and the reference offset use lane 1 only, and Listen to join appears only between neighbouring pieces in the same lane.
  - Each piece has a **Piece volume** (0 dB to -30 dB), and **Lane volume and bake-time fixes** at the bottom sets each lane's volume and **Cut lows** (below 150 Hz, takes out bass to pick the melody), **Cut highs** (above 3 kHz) and **Cut center** (reduces centered vocals; stereo sources only, the result becomes mono-like).
  - Fixes are applied once while baking, so playback costs nothing, and they never apply to your song's (MML) playback.
  - **Normalize** sets the loudest point of the result to -1 dBFS.
  - With overlay lanes, sound is added at a lower level by the number of lanes so it never clips, and normalize always runs.
  - With overlay lanes, ▶ Overlap on a piece row plays 4 seconds from where that piece sits with all lanes mixed (there is still no full play-through before baking).
  - **Bake current song** in the sources row bakes the current song (mute and solo as they are, without per-track volume) with the same sound as Save WAV and adds it as a source; if there are already pieces it goes on lane 2.
  - Use it to lay down a finished backing and keep working with that track muted, or to make one file of the original and your song together.
  - A baked song is a snapshot and doesn't follow later edits; its name ends with the bake time.
  - Without a sound pack the window tells you why.
  - Lanes, volumes and fixes are written in the piece list chunk at the end of the .wav (version 2) and come back when reopened.
  - Lists without them are still written as version 1 so older BiNote can edit them again; older versions use a version 2 list's sound only.
  - Baking still decodes one source at a time and adds it to the result, so the limits (length and size) don't change with more lanes.
- Ensemble guide (1.1.5, Labs): shows the players, instruments, length, tempo and character counts a song needs in the game, and lets you write who plays each part and copy it as a role list.
  - Where: Labs → **Whole song ▸** → **Ensemble guide…**, **Ensemble guide…** in the inspector (when **Whole song** is selected in the left list), or Command search (ensemble guide, role list, players). The same content is at the top of the **Export MML** window. It is the same in the piano roll, tab and staff.
  - How players are counted: the first player plays tracks 1 to 3 of a score, and each track from track 4 on counts as one more player, because tracks from the 4th on make no sound when one person plays a 3-chord instrument alone. One player can sound only one track on a bass drum, cymbal or xylophone, so each of their tracks counts as one player. A track among 1 to 3 with its own instrument also counts as one player. Music boxes and gramophones are listed separately, not as people. Tracks without notes are not counted. For Mabinogi, one score counts as one player (not measured yet).
  - Length: the length played in the game. The rest at the very end of the song is left out because the game drops it. With two or more scores, a score that ends early is filled with rests to the end of the song when you copy it, so the length after filling is shown. The numbers of the filled scores appear at the bottom of the card.
  - Player name: press **Make role list** to show the name boxes. When the boxes are folded, the names you wrote still appear next to the instruments. Names are saved only in the project file (.mme), never in the code you paste into the game or in other file formats. You can undo them.
  - Copy role list: appears after you press **Make role list**. It copies the title, players, length, tempo, and the instrument and player of each part as plain text. It stays within 2,000 characters by first leaving out the bar count and track numbers.
  - Listen: the play button of a part plays only that player's tracks. Press it again to stop, or press another part to switch. Mute and solo in the song stay as they are.
  - Notices: tells you about tracks over the character limit, tempos outside the game range, lengths the game doesn't have, too many tracks, instruments mixed with a music box or gramophone, and scores whose end can't be matched exactly, with a button to the place to fix them. Players playing the same note at once is not reported because it has not been measured yet.
  - Summary after pasting (1.1.5): after **Open as new song** or **Add to current song** in **Paste MML@**, or after opening a song from a share link, a one-line notice shows the players, length, tempo and any tracks over the character limit. Press **Ensemble guide** in the notice to open this window. The notice goes away after 10 seconds and doesn't block your work. It doesn't appear when you overwrite a track or open a file.
- Split between two players (1.1.5, Labs): two players share a score with 4 to 6 tracks. Each player pastes one sheet, and both start together. The first player plays tracks 1 to 3 and the second plays tracks 4 to 6.
  - Where: Labs → Import & export ▸ → **Split between two players** (applies to the score of the selected track), under the score line in the **Export MML** window, the **Split** card in Split into score books, or Command search (split between two players, 3+3). All of them change the same value. It is set for each score and saved in the project file (.mme) and share links.
  - Copying: **Export MML** shows the score as two lines, **1st player** and **2nd player**. Copy one line at a time, and each player pastes their own. Each sheet also carries the other player's tracks silently. The game uses the longest track of a sheet and the tempo from every track, so this keeps both players at the same length and tempo, even when you play several score books in a row.
  - Display: in the track list, the first track of each part has a **1st player** or **2nd player** tag, with a line between the two parts. The piano roll, tab and staff share this list, and the staff also shows the tag above the staff name. Music box and gramophone scores with 4 or more tracks show Music box 1, Music box 2 and so on.
  - In piano or harp staff notation, the song check tells you when one staff holds tracks of both players. The staves don't change.
  - It isn't available when 3 or fewer tracks have notes, or when a track has its own instrument. Music box and gramophone scores are already split across several boxes, so there is nothing to turn on. Bass drum, cymbal and xylophone scores can't use it, because one player can sound only one track. Mabinogi doesn't have this item.
- Share (1.1.5, Labs): turns a short song into a single link to send in Discord or another chat. The song stays inside the link and is never uploaded.
  - Where: Labs → Import & export ▸ → **Share…**, Command search (share, link), or **Share…** in the Ensemble guide at the top of the **Export MML** window. It is the same in the piano roll, tab and staff.
  - Copy link: copies the link. On phones and iPad, **Send link…** also opens the share sheet.
  - Limit: if the whole link is over 2,000 characters, no link is made and the length is shown. About a minute of music usually fits. For longer songs, send or save the project file (.mme) with the button in the same window.
  - In the link: notes and tempo as played in the game, title, author, score and track names, instruments, meter, key signatures, tab tuning and capo. Names hold up to 60 characters.
  - Not in the link: work notes, structure markers, song versions, player names, track colors, mute and solo, strings chosen in the tab, the original recording and sound packs.
  - A song with note lengths the game can't use can't become a link. Fix the lengths first.
  - When you get a link: the **Shared song** screen shows the players, instruments, length, tempo and character counts, and lets you listen first. **Open** opens it as a new song; **Close** leaves your current song as it is. This screen opens even when Labs is off.
  - On iPad and iPhone the link opens in the browser, which stores its data separately from the BiNote installed on the Home Screen. To use the song in the installed app, save it as a project file and open that file there.
- Switch game (Mabinogi, 1.1.5 beta, Labs): edits and exports a song for Mabinogi, the PC online game from 2004, under its rules. Mabinogi Mobile played on a PC is still Mabinogi Mobile. It appears only in beta versions and works the same in the piano roll, tab, and staff.
  - Where: choose **Mabinogi (experimental)** under Labs → Game ▸. If you turned on the no-vocal-part option in the game's compose window, choose **Mabinogi, no vocal part (experimental)**. Notes and tempo do not change, and one undo reverts the switch.
  - Rules: a score has three tracks (melody, chord 1, chord 2) with limits of 1200, 800, and 500 characters (1600, 1200, and 900 without the vocal part). The shortest length is l64 (dotted l64. included). Lengths are written in units of 1/384 of a whole note. The notes and tempo of the song stay at their exact positions; only the text for the game is fitted to these units (a quarter-note quintuplet is 19, 19, 20, 19, 19).
  - Tempo: written where a note or rest starts, not in the middle of a sounding note. If there is no such place, it is written inside the note and you are told.
  - Slurs: notes of different pitches tied with & play with the second note struck again, and Song check points them out. The code you paste into the game leaves out these &, and MIDI and MusicXML exports contain separately struck notes. The screen and saved files keep the & as you wrote it. Techniques that tie different pitches with &, such as slides and bends, are not made. An & between notes of the same pitch still joins them. This comes from a Mabinogi player and has not been checked in the game.
  - Drum: available only in Mabinogi songs. Each note is a different sound: `o2f` bass drum, `o2g` low tom, `o2a` snare, `o2b` rim shot, `o3c` side stick, `o3d` ghost snare, `o3e` middle tom, `o3f` high tom, `o3g` open hi-hat, `o3a` closed hi-hat, `o3b` foot hi-hat, `o4c` crash, `o4d` crash choke, `o4e` ride, `o4f` ride cup. Notes not in this list make no sound, and Song check points them out. Transpose and Major/minor change leave drum, bass drum, snare drum and cymbal notes where they are.
  - Drum Sound Names (1.1.5, Labs → Show ▸ **Drum Sound Names**): when a drum track is selected, the piano roll keys show the sound names listed above instead of octave names. It is on from the start when Labs is on. It only changes the display, so the song and the MML for the game stay the same.
    - The keys become wider only for drum tracks so that every name fits. In the vertical roll the names are turned sideways. Selecting a track with another instrument brings back the usual keys.
    - Rows of notes that make no sound are dimmed. You can still enter notes there, and Song check points them out.
    - When you make the keys small and the rows get low, the names are hidden. Hover over or press a key to see its name.
    - Labs → Show ▸ **Abbreviate Drum Sound Names** shows abbreviations without widening the keys: BD bass drum, LT low tom, SD snare, RS rim shot, SS side stick, GH ghost snare, MT middle tom, HT high tom, OH open hi-hat, CH closed hi-hat, FH foot hi-hat, CR crash, CC crash choke, RD ride, RC ride cup. Hover over or press a key to see its full name.
    - Roll recordings include the sound names but not the dimmed rows.
    - This is only in the piano roll. The tab has no keys, and in the staff view **Drum Staff** gives each sound its own position and head.
    - Assign a key under **Toggle Drum Sound Names** in the shortcut settings. There is no key at first.
  - Importing drums: with **Game for new and imported songs** set to Mabinogi, drums in MIDI and Guitar Pro files are moved to the notes above. When it is set to Mabinogi Mobile they are moved only to bass drum and cymbals.
  - Game for new songs: choose it with **Game for new songs** on the start screen or Labs → Game for new and imported songs ▸. Both are the same setting. New scores, Start from chords, built-in templates, MML@ paste, and 3MLE, MabiIcco, MIDI, MusicXML and Guitar Pro files all open as songs for this game. Projects (.mme) and recent work open for the game they were saved with. Games count note lengths differently, so the same MML text can sound different in each. MabiIcco counts the same way as Mabinogi.
  - Game label: the game of the open song appears above the track list (in the top bar when the track list is collapsed or in the previous layout) as **Mobile** or **Mabinogi**. Press it to switch games. Recent work also shows the game of each song.
  - Things to check after switching: below the toolbar you see counts of instruments missing from the game, notes that make no sound, instruments heard at a different height, tracks over the character limit, and so on. The counts update as you edit, and the notice disappears when nothing is left.
  - Accent color: the accent color turns orange while a Mabinogi song is open. You can pick a color for each game in Settings → Display.
  - Mabinogi songs use that game's instrument list. Added ukulele, whistle, roncadora, tuba, lyre, electric guitar, cello, gayageum, bass guitar, snare drum, five festival instruments, and four tuned instruments. Instruments found only in Mabinogi Mobile are not in the list. Songs that already use them are left as they are, and Song check points them out.
  - Each Mabinogi instrument has a fixed set of notes with sound. Other notes stay silent, and Song check points them out. For instruments that sound octaves above the written note, such as the violin, imported MIDI notes are written that much lower.
  - Load the sound files (.dls) of Mabinogi as sound packs and they are matched to the instruments of Mabinogi songs.
  - Character limits and length counting follow known values and have not been confirmed in game. Instrument ranges and timbre boundaries are read from the game's sound files, and the volume curve is borrowed from Mabinogi Mobile.
- Convert for another game (1.1.5 beta, Labs): converts a Mabinogi Mobile song for Mabinogi, or the other way round. Switch game only changes the game and leaves the notes, while converting matches instruments and octaves so that the pitch and volume heard in the game stay the same. It appears only in beta versions and works the same in piano roll, tab and staff.
  - Where: Labs → Game ▸ → **Convert for another game…**, or Command search. If you switched the game first, open it from the notice shown after switching or from the game label next to the song title. The song check also has a button on the lines about instruments that are not in this game and notes that make no sound.
  - **Original game** is the game the notes were written for. If you only switched the game of this song, choose the game it had before.
  - Instruments: if an instrument with the same name exists, it is used. If another instrument plays more notes at the same pitch, a button shows it with the number of notes. Timbre is not compared, so check it with **Listen**. For an instrument that is not in the target game, choose another one or **Leave as is**.
  - Written octave: the default keeps the pitch you hear. If many notes change octave, you can move the whole score by one or two octaves.
  - Splitting scores: a Mabinogi score has three tracks. Scores with more tracks are split into several scores, and a track with its own instrument becomes its own score. In scores over the character limit, longer tracks move to the slots with a larger limit. Both can be turned off. Whether the order of tracks changes the sound has not been checked in the game.
  - Lengths: shown only when converting for Mabinogi Mobile. It uses the same calculation as Restore tuplets below.
  - Original song: with **Make a copy as new work**, this song stays in recent work and a copy with the game name in its title opens. With **Change this song**, one undo reverts it. Either way, the song before converting is kept in the version list.
  - Things to check afterwards, such as tracks over the character limit or different pitches tied with &, are only counted, not changed. The result has not been checked in the game.
- Restore tuplets (Song → Checks ▸): songs from Mabinogi or MabiIcco have tuplets rounded down to whole ticks. This finds such lengths in a Mabinogi Mobile song and turns them back into tuplets. It can also be opened after switching the game and from the song check, and the result is the same from every place.
  - Range: selected notes, this track, or the whole song. Locked tracks are not changed.
  - Groups that add up (19·19·20·19·19 ticks) and groups that fit into the rest after them are chosen from the start, because the next note keeps its place. Groups are left unchosen if restoring them would stop notes from starting together with other tracks.
  - Groups that push later notes are shown unchosen. If restored, later notes start slightly later until the next rest, so check how many notes move and by how much before choosing. Open **Choose each group** to choose them one by one.
  - If the original code is still there, its length numbers are read. If not, groups are found from runs of equal lengths. A single note is left unchanged because it cannot be told apart from an ordinary length. In MabiIcco files (.mmi) the length numbers stand for ticks, so groups are found only from runs of equal lengths.
- Google Drive (1.1.5): saves a song to your Google Drive so you can continue on another device, such as an iPad or a PC. It needs a Google account and an internet connection.
  - Where: File → Google Drive ▸ → **Save to Drive**, **Open from Drive…**, or Command search (drive, google). It is the same in the piano roll, tab and staff.
  - Sign in: you sign in to Google once on each device. When you come back, the song you were editing opens again. Reopen any original audio or video you had loaded. The Google sign-in screen may show the site address instead of the name BiNote. Sign out in the **Open from Drive…** window.
  - Saving: a song is saved only when you press **Save to Drive**, with the same content as a project file (.mme). To upload automatically, turn on Automatic Drive sync below. Sound packs and original audio are not included, so add them on each device.
  - Location: the first time you save, a **BiNote** folder is created in My Drive, and new songs are saved there. You can move or rename songs or the folder within My Drive and still open and save them.
  - Opening: pick a song in **Open from Drive…** to open it as a new song. Only songs saved with BiNote are listed.
  - If another device saved a newer version, it is not overwritten and you are told. **Save separately** saves the current song as a new file and keeps both versions. **Open the Drive version** opens the song saved on the other device. The song you were editing stays in your recent work.
  - Limit: up to 5 MB per file.
- Automatic Drive sync (1.1.5): a song saved in Drive is uploaded each time you edit it, and changes made on your other devices are received automatically. It is off at first. It is not for editing on two devices at the same moment.
  - Turning it on: turn on **Automatic Drive sync** in Settings → Saving on every device you use. Then save the song once with **Save to Drive**, and open it on the other device with **Open from Drive…**. You can also turn it on and off in File → Google Drive ▸ and Command search. If it is off when you first come back from signing in to Google, the window explains it once and shows a switch. You can close the window without turning it on and still save to and open from Drive. It is the same in the piano roll, tab and staff.
  - Uploading: a song is uploaded about 2 seconds after you stop editing, every 5 to 10 seconds while you keep editing, and when you leave the app. If it can't be uploaded, your changes stay on the device and are uploaded when you are back online or reopen the app.
  - Receiving: Drive is checked when you open or return to the app, and regularly while it is on screen: every 2 seconds if the song changed in the last 5 minutes, otherwise every 10 seconds. A new version replaces the song without asking, and one undo brings the old one back. During playback or input, it waits until you finish. The view and the selected track stay as they are.
  - Status: when a song saved in Drive is open, the status bar shows its state, such as **Same as Drive** or **Not uploaded yet**. Click it for **Sync now**, **Sync backups…** and **Turn off automatic sync**.
  - Edited separately on two devices: nothing is replaced until you choose **Upload this device's song**, **Use the song in Drive** or **Keep both**. The song you don't choose is kept in sync backups. **Keep both** saves this device's song to Drive as a new file.
  - Sync backups: a song you edited on this device is backed up before another device's song replaces it. Restore it or open it as a new song in the **Versions** window. Up to 5 recent backups per song are kept, only on this device. After 90 days, only the newest is kept. To delete them all, press **Delete all…** in Settings → Saving.
  - If the same file is open in two tabs, only the first tab uploads and receives automatically.
  - Signing out: when you sign out in the **Open from Drive…** window, syncing stops right away in every tab. Songs not uploaded yet stay on this device and are uploaded when you sign in again. If you sign in with another Google account, BiNote tells you it can't find the file for songs saved with the earlier account and doesn't upload them automatically.
- Save tracks as WAV (1.1.5): makes one WAV file per track or per score. Use it to adjust the volume and effects of each track in a video editor or DAW, or to send the sound of one player. The song does not change.
  - Where: File → Save in another format ▸ → **Save tracks as WAV…**, Command search, or **Save tracks as WAV…** at the top of the Mixer tab. It is the same in the piano roll, tab and staff. To save a single track, choose **Save only this track as WAV** in the track menu.
  - All files start together and have the same length. Line them up at 0 seconds in an editor to get the whole song.
  - One file per: choose **Track** or **Score**. Turn on **Also save a file with everything mixed** to get one more file with all selected tracks mixed.
  - Where the files go: Chrome and Edge on a PC make a new folder inside the folder you choose and save the files there one by one. Other browsers, iPads and phones save one .zip file. If your save location is set to the download folder, a PC also saves a .zip file.
  - When sound is clipped: after saving, BiNote lists the files whose sound was too loud and got clipped. Press **Lower all files together and save again** to lower every file by the same ratio, so the loudness balance between the files is kept.
  - **Make each file as loud as possible** raises each file to its maximum. The loudness balance between files is then not kept.
  - The per-track volume does not affect the saved sound. Tracks you listen to with another sound are saved with that sound.
  - **Save as WAV** always raises the whole song to its loudest level, so its loudness differs from the track files. In songs with very many tracks, the track files can sound closer to the game than the whole-song file.
  - Limits: songs up to 30 minutes on a PC and 10 minutes on iPads and phones. A .zip file can hold up to 1 GB on a PC and 300 MB on iPads and phones (values before device tests).
- Transcribe from audio: Labs → Import & export ▸ → **Transcribe from audio…** turns audio into notes (MIDI) and hands them to the **Import MIDI** window, where you choose players and chord counts as usual and import them as a new song.
  - The audio defaults to the loaded original; **Other audio…** picks another file.
  - **In browser (basic-pitch)** works on every device including iPad and transcribes inside this browser.
  - The audio never leaves the device; the model and compute code (a few MB) download the first time.
  - It works best on single-instrument audio such as piano; mixed instruments give many wrong notes and overtones.
  - Adjust it with **Notes to find** (Fewer, Normal, More) and **Shortest note**.
  - Audio can be up to 10 minutes (200 MB). If a song is open and its tempo is aligned to the original (with Tap tempo etc.), turn on **Place on the song's tempo** to place notes with that tempo and the original's offset so bar lines match the original.
  - Off, notes are placed on one t120 (audio 0 s = start of the song), and when you transcribed the original its offset is set to 0 after import.
  - Key signature (1.1.5): with **Place on the song's tempo** on, the new song keeps the key signature set in the current song. The notes and the MML for the game are the same either way. Transcribing does not estimate a key.
  - Range to transcribe (1.1.5): when you transcribe the loaded original, choose **Whole song**, **Selected bars only**, **Loop range as is** or **Type bars**. With a range, the notes go to the same place in this song instead of opening as a new song.
    - Transcribe loop range only: set a loop range, then press Labs → Import & export ▸ → **Transcribe loop range only…**. The same window opens with that range chosen. Use it to redo a hard solo or replace a few awkward bars.
    - The menu and windows are the same in the piano roll, tab and staff. The staff does not show the loop range, so there use **Type bars**, for example `12-16`.
    - Notes are placed by this song's tempo and the original's offset. Line up the original with the song first.
    - When it finishes, set the chord count and grid in the **Import MIDI** window and press **Put into range…**. If the range has many short gaps, their number is shown there and you can choose **Join them**. Gaps outside the range are not counted.
    - In the **Put into loop range** window, choose where each track goes. The default is a new track, so nothing is deleted. If you choose an existing track, its notes inside the range are replaced. Your choices are kept until you close the song.
    - The tempo, bar lines and notes outside the range do not change. One undo takes it all back.
    - Notes already sounding before the range are left out, and notes running past its end stop there. A range starting on the first beat of a bar works best.
    - For accuracy, 2 seconds before and 1 second after the range are sent too (values not yet tested on devices). Notes in those parts are not put in.
  - Only use audio you have the right to transcribe.
  - Automatic transcription is a draft with wrong and missing notes, so fix it while listening to the original.
- Dynamics vs. original (view only): in a song with the original (background audio) loaded, Tools → **Dynamics vs. original…** compares, bar by bar, how loud the original is with how loud your song will sound in the game (worked out from v and note lengths).
  - The original's range can't be trusted as is because of the recording's mix and reverb, so it is scaled to the same mean and spread as your song first.
  - The upper graph shows two lines, the original (spread matched) and your song; the bars below show the difference per bar (+ means the bar should be louder to follow the original).
  - The table lists bars off by more than 3 dB with the original time, the difference and a suggested v (worked out on the volume curve from the average v of that bar's melody notes).
  - The per-bar and per-4-bar correlations tell how well your song follows the original's swells and falls (closer to 1 is better). They mean something only when the tempo and the original's offset are aligned.
  - Click a bar number or a bar in the graph to move the cursor there, then fix it yourself with Adjust volume.
  - The window stays open while you edit and recounts as soon as you change a v.
  - **Float small** turns it into a small panel you can drag by its header or collapse to the difference bars with ▾; ⤢ shows it large again.
  - The bar at the playhead or cursor is highlighted in the graph and table.
  - The song is not changed. **Follow tempo drift automatically** (on by default) compares the original's pitches and note onsets with your notes and finds the same spot in the original for every bar, so even when the original's tempo drifts, as in a live recording, you only need to set the original's offset (start position) (within 10 seconds of it).
  - With it on, the **Tempo gap** graph and column show for every bar how far your song is ahead of or behind the original (for example, 2.79 s ahead or 0.12 s behind). If the tempo differs from the original, it grows toward the end. Before 1.1.5 this was called **Drift** and used + and −. Also, bars the original plays more than 0.15 s longer (slower) or shorter (faster) than your song are marked with a red dot and red text.
  - Look at those bars when you want to fix the tempo to match the original (click a red dot to move the cursor there).
  - Match tells how well the original's pitches and onsets fit your song (start position only → after automatic matching).
  - If your notes differ a lot from the original (a heavily changed arrangement, for example) it can match wrongly, so don't trust the tempo gap when this number is low.
  - With automatic matching off, only the start position is aligned as before, which is reliable only when your song's tempo follows the original.
  - To leave out parts such as applause in a live recording, set a loop range and turn on **Only bars in the loop range**.
  - A mixed recording can't give the loudness of each note, so it only looks at whole bars.
  - Turn on **Split bars in half (experimental)** (off by default) to split each bar at its middle beat and compare half bars.
  - In the table and graphs 12 is the first half of bar 12 and 12½ the second half (with an odd number of beats the first half is one beat longer, so 3/4 is 2 + 1 beats).
  - This shows swells inside a bar, but a half where no note starts is left out and the short windows make the numbers shake more when the tempo is slightly off the original, so check the spots that stand out by ear before changing them.
  - Press **Fix…** on a row with a suggestion to open **Adjust volume** with only that cell (bar or half bar) and Shift up/down set to the suggested ±v.
  - The scope starts as the whole song (every track); pick the track in the dialog to change only the melody.
  - Only the notes that start in the cell change, and one undo reverts the change.
  - **Match all…** (1.1.5, only while Labs is on): the button above the table opens **Match volume to the reference**. It raises and lowers the v of the notes starting in each cell by that cell's difference, all at once. Volume differences between notes inside a cell are kept, and v0 notes are not changed.
    - By default every cell with a difference and every track is included. You can choose large differences only, or leave tracks out. Check the number of cells and notes and how far v moves, then apply. One undo brings it back.
    - Comparing by bar gives steadier results than by half bar.
  - During playback the table follows the current bar (1.1.5). If you scroll the table yourself, it waits 4 seconds before following again.
- Import Guitar Pro files (1.1.5, Labs): choose a Guitar Pro 3 to 8 file (.gp3, .gp4, .gp5, .gpx, .gp) in File → **Open score**, or drop it on the window. The same window opens from the piano roll, tab and staff.
  - The first time, BiNote downloads the file reader, so you need an internet connection.
  - Strings, frets, tuning and capo go to the tab as they are. Note positions and lengths are used exactly as written (no grid snapping). Tempo, time signatures, key signatures, dynamics, ties and section names are imported too.
  - Repeats, D.C., D.S. and Coda are written out in playing order. The window shows how many bars became how many.
  - Turn **Import** on or off for each track. Drum tracks start off. Choosing players and chord counts works as in MIDI import.
  - **Let ring**: choose the length of notes marked let ring. By default they extend to the next note on the same string.
  - The **Techniques** table lists the techniques in the file and how many there are. Choose under **How to carry over** whether to bring in each one. At first, everything that can be carried over is.
    - Bends, slides, trills, tremolo picking and grace notes are added as if you had made them in the window of the same name. Hammer-ons and pull-offs are joined with &, and palm mutes and staccato are cut short. Harmonics and ghost notes are added too, and accents raise the volume.
    - **Restore original** and **Edit again** work after importing for bends, slides, hammer-ons and pull-offs, trills, grace notes and notes cut short.
    - The table shows how many could not be carried over, such as bends narrower than a semitone or hammer-ons that cross a timbre boundary. Vibrato, dead notes, tapping, slap and others cannot be carried over.
    - Techniques not carried over can be left as memos at their places (off by default).
  - For gradual tempo changes, only the values at the marked spots are used. A swing mark is only reported; note lengths stay as written.
- MusicXML import & export: exchange scores with notation programs (MuseScore, Finale, Sibelius, Dorico and others).
  - File → Import ▸ → **Import MusicXML…** opens a .musicxml, compressed .mxl or .xml score in the same window as MIDI import.
  - Assigning parts (each staff of a grand staff separately) to players and setting chord counts and drop order works as for MIDI; the difference is that positions and lengths are used exactly as written (no grid snapping, so triplets, quintuplets and irregular lengths stay exact).
  - Ties become one note, dynamic marks (pp-ff) and per-note velocities become v, and tempo, time signatures, transposing instruments (at sounding pitch) and guitar tab string numbers come along.
  - For guitar parts that write the same notes on a standard staff and a TAB staff, only the string numbers are moved onto the standard-staff notes.
  - Trills, arpeggios and similar marks are not carried over (you can choose how to handle slurs and grace notes, see below; pedal, staccato, accents and hairpins are baked in as described in MusicXML marks below), and repeat signs such as repeats and D.C. are not expanded: the score plays once as written (the window tells you how many there were).
  - **Chord attenuation** lowers v by the number of notes played together; it starts off for files exported from BiNote, whose v is already attenuated.
  - **Export as MusicXML** in the same group saves the current song as a .musicxml file: one part per player and one voice per track, lengths such as l7 written exactly as tuplets, and notes crossing a barline split with ties. v is written per note as velocity and as dynamic marks, and tab strings as string numbers.
  - Different pitches joined with & become separate notes with a slur. Those made in the Slide or Bend window get a slide mark instead. v0 notes become rests.
  - The key signature follows the song key (a key changed in the middle of a bar shows from the next bar).
  - Importing an exported file again gives the same sounding notes, tempo and meter, but the split into tracks follows the import window settings.
  - Notes whose length or position cannot be written in game MML (such as 1/128 notes) are moved to the nearest 1/64 or 1/48 spot, decimal tempos are rounded, tempos outside the game range are set to the end of the range, and velocity-0 notes are left out; the import window shows how many of each.
  - **Export as MusicXML with symbols** (1.1.5, Labs → Import & export) writes staccato, grace notes, trills, tremolo and arpeggios as the symbols you see with **Show as Symbols**. The file is for reading in other score apps. The real notes are not written, so the notes can differ when you open it in BiNote again.
- Print score (1.1.5, Labs → **Print…**, Ctrl+P): lays out staff notation, tab and chord names on A4 pages to print or save as a PDF. The song doesn't change. The same window opens from the piano roll, tab and staff.
  - **Score to print**: **Staff**, **Tab** or **Staff and tab**. Opened from the tab view, it starts on Tab; from the other views, on Staff. The piano roll picture itself isn't printed.
    - **Tab** writes fret numbers with the tuning and capo set for the score, with rhythm stems below the numbers. Half notes have a short stem. Ghost notes are written as (5) and harmonics as <12>. Bends and slides aren't printed yet.
    - **Staff and tab** adds one tab line below the staves of each score. Read the rhythm from the staff above.
    - You can turn on **Print chord names** and **Print in track colors**. Without colors, everything prints in black even when the screen is dark.
  - **Tracks to print**: starts with the tracks shown in the current view, without muted tracks. With several scores, choose **Print together as one score** or **Print each score separately**. Printed separately, each score starts on a new page and its page numbers start at 1. On a phone you select one score or all scores.
  - **Header**: the title and author come from Song info. Changing them here changes Song info too, and an empty one isn't printed.
  - **Note size**: **Small**, **Normal** or **Large**. Small uses fewer pages.
  - The preview on the right (at the top on a phone) shows the pages as they will print. **Print…** opens the browser's print screen. To save a PDF, select “Save as PDF” in the printer list.
  - Notes drawn approximately because they don't fit the beat print in gray. The window shows how many notes couldn't be drawn or placed on the tab.
  - **Hide resting staves**: leaves out staves that rest for a whole line. The first line always shows every staff. Two-staff instruments such as the piano are left out only when both staves rest, and when every staff rests the top one stays. It is off at first.
  - **Print marker names as rehearsal marks**: writes each marker name in a box above its bar. Names longer than 12 characters are cut. It does not appear for songs without markers.
  - **Fill short gaps** and **Trim overlaps** do the same as **Tidy up** in the staff view. They start with the staff view's settings, and changing them here does not change the staff view. When some notes are shown with a different length, a note at the bottom of the first page says so.
  - **Print breaks**: enter a bar number and press **Line break** or **Page break** to start a new line or page from that bar. Delete breaks one by one in the list, or press **Remove all**.
    - You can also add them without the print window. Put the edit cursor in the bar and select toolbar ⋯ (or Labs) → Staff Notation ▸ **Add Print Line Break** or **Add Print Page Break**. It works the same in the piano roll, tab and staff. In the piano roll you can also right-click the bar number.
    - Breaks are saved in the song and can be undone. They move with the notes when you insert or delete bars. In the piano roll and tab they appear where work notes do, as ↵ (line) or ▤ (page), but they do not count as things to do. The line breaks on screen do not change.
    - In earlier versions, this file shows them as work notes.
  - To adjust finer details such as note spacing by hand, export as MusicXML and edit in a notation program.
- MusicXML marks (1.1.0): MusicXML import bakes marks that affect the sound into lengths and velocities.
  - The sustain pedal (`Ped.`) extends notes that end while it is down until it is released (or until the same pitch is struck again), with the same rule as MIDI, on both staves of a grand staff (the Pedal box in chapter 10 applies too).
  - Staccato shortens a note to 1/2, staccatissimo to 1/4 and portato to 3/4, leaving a rest for the remainder.
  - **Accent** adds +16 velocity and marcato +32, unless the note has its own velocity.
  - Crescendo and diminuendo hairpins move velocity in proportion to position from the starting dynamic to the next dynamic mark (by 16 if none follows).
  - Turn this off with **Apply staccato and accents** (on by default) in the import window.
  - Grace notes, trills, arpeggios, glissandos, fermatas and the sostenuto pedal are not baked in; they are listed in the window with their positions, and pressing a position takes you there so you can add them with the grace note, trill or arpeggio windows.
  - Slurs (1.1.5): when the score has slurs, choose how to handle them in the import window. **As written**, the default, does not change note lengths. **Join without gaps** lengthens notes under a slur to the start of the next note, including notes shortened by staccato, and each note is still struck. **Join with &** ties touching notes with & so they are not struck again. It applies only to instruments whose sound does not fade, such as flute or violin, and not across timbre boundaries.
  - Add grace notes (1.1.5, off by default): puts the grace notes in the score in as short notes before the main note. Grace notes that do not fit stay in the list in the window.
  - Leave memos for marks not imported (1.1.5, off by default): leaves the names of marks that could not be turned into sound, such as trills and fermatas, as memos at their positions.
  - MusicXML exported by BiNote has none of these marks, so it imports as before.
- Listen closer in Merge chords (listen/view only): has no menu item; it adds to Fit the character limit → **Merge chords**.
  - The Listen row gets a **Highlight dropped** button that plays the song before merging with dropped notes at full volume and the rest about 12 dB quieter (not the real sound, just to hear where notes go).
  - While previewing, a playhead runs on the strip, and clicking the strip plays from there.
  - Choosing a bar with ▶ in the list or ◀ ▶ shows a small roll of that bar under the Listen row: notes in track colors, dropped notes with a red hatched outline, notes moving to another track with a dashed outline in the receiving track's colour, and a playhead while listening.
  - When listening to After, dropped notes are dimmed; for Dropped only and Highlight, the rest is dimmed.
  - Clicking a dropped note highlights its row in the list (view only).
  - While the tab is open, notes to be dropped get a red dashed outline on the piano roll and tab, and a red notehead on the staff.
  - Technique groups that change (1.1.5) get a pale blue box on the piano roll and a blue bracket above the notes on the tab and staff. Notes that will start earlier get a faint dashed outline at the new start on the piano roll, and a blue bar to their left on the tab and staff.
  - The song is not changed.

### Recording, video & listening

- MIDI keyboard recording: Tools → **MIDI keyboard recording** shows the recording bar (a regular feature from 1.1.0).
  - Press **Record** (or R while the bar is open) to hear a one-bar count-in from the bar with the cursor; the song then plays and the keys you play are collected with the lengths you held them.
  - You can record without a soundpack, hearing only the metronome.
  - Record to: notes go into the tracks that are on among the track buttons of the score that holds the selected track (at first the selected track and the tracks after it, locked tracks left out).
  - Chords and overlapping notes go one note per track, highest note first, in this order; with **Add tracks if needed** on, tracks are added up to the score's track limit (not possible when the same player has a later score).
  - If a chord still has too many notes, the **If too many** setting decides: **Drop middle notes** (default) keeps the top and bottom notes and drops the middle ones, and **Spill into next score** adds tracks at the end of the player so tracks past the limit become the next score (up to 3 more scores; in game another player has to play it along).
  - While you play, you see exactly what will go in: boxes in the color of the track they will go to with a recording-color outline in the piano roll, faint dashed boxes for notes that will be dropped because tracks ran out, and recording-color fret numbers in the tab.
  - When you stop (Stop or Play button, Space, R), the notes go in as shown, snapped to the chosen **Grid** (8th, 8th triplet, 16th (default), 16th triplet, 32nd).
  - **Overdub** (default) never removes existing notes; spots that are taken go to the next track.
  - **Replace** clears the recording tracks in the bars your notes touch, then fills them (notes to be cleared are dimmed while you play; tied chains count from their first note).
  - Recording at a lower **Speed** (100/75/50%) still places notes where they belong at the original speed, and the **Metronome** can be turned off.
  - Pedal: notes released while the sustain pedal is down are extended until the pedal is released (or the same key is struck again).
  - **Trim tails first** (default) shortens the pedal tails (the part after you lift your finger) before any played note is dropped when tracks run short, so tails never drop a played note or add a score (earliest tail first, lowest note last).
  - **Keep full length** lets tails take up tracks like played notes and follows **If too many** when they overflow (with Spill into next score the full sound is kept; with Drop middle notes a note you just played can be dropped).
  - **Ignore** does not use the pedal for lengths.
  - Tails end before existing notes, Replace clears bars by the length you actually held, and tails are drawn lighter while you play.
  - While the pedal is down, the key sound keeps ringing after you lift your finger.
  - While a keyboard is connected, the recording bar shows the pedal state the app sees (**Down**/**Up**).
  - If it shows **Down** while your foot is off (notes sustain without the pedal and cut off when you press it), the pedal plugged into the keyboard is reversed: turn on **Reverse pedal** (remembered in this browser).
  - Turning the keyboard off and on with the pedal plugged in may also fix it.
  - One undo reverts it.
- Record several takes and choose (1.1.5, Labs): with Labs on, each recording is kept as you played it, so you can record the same spot several times, compare and choose. It works the same way in the piano roll, Tab and staff.
  - When you stop recording, the row below the recording bar shows the bars and the buttons **Original**, 1, 2. Click a number to switch the song to that take, or **Original** for the notes from before recording. However often you switch, one undo goes back to before the recording.
  - Hover over a number to see that take's notes faintly over the song. In the staff they appear as dashed note heads with a line showing the length. Right-click or long-press a number to delete the take.
  - Record again (Shift+R): records the same range once more. Earlier takes are kept.
  - Record only the wrong bars again: set a loop and only that range is recorded. Labs → Recorded takes → **Loop these bars** loops the bars that hold the selected notes (or the bar with the cursor if nothing is selected). Recording starts one bar early and stops at the end of the range. At the first bar of the song you hear a one-bar count-in instead.
  - Mute the range (on by default): the notes already in this range of the recording tracks stay silent while you record. Other tracks play as usual. Only used with **Replace**.
  - **Replace** only changes the bars your notes touch, also when recording a range. Bars you did not play keep their original notes. Middle notes of chords that are too large are dropped, and nothing spills into the next score.
  - Loop recording: repeats the loop until you stop and keeps one take per pass. Passes with no notes are not kept. When you stop, the last complete pass is chosen; a pass you stopped partway is kept under its number too.
  - Choose by bar…: use a different take for each bar. Click a cell in the table to change that bar right away; the number in it is how many notes were played there. Notes are cut at bar lines where the take changes.
  - Changing **Grid** in this row snaps the original playing to the new grid.
  - If you edit the range by hand after recording, **Edited** is shown, and clicking a number asks before replacing your edits.
  - **Finish choosing** keeps the current notes and deletes the takes in that range. Until then the takes are saved in the project (.mme) file and the automatic copy. MML, other formats and the character count are not affected.
  - In the staff, notes are not drawn while you play. They appear when you stop recording.
- Tap in rhythm (1.1.5, Labs): tap the screen or a key while you listen to the original or the song, and notes are entered in that rhythm. When transcribing by ear, you can enter the rhythm first and fill in the pitches later. Open it from Labs → **Tap in rhythm…**. It works the same way in the piano roll, tab and staff.
  - Select a track, put the cursor in the bar to start from and press **Record** (R). After a one-bar count-in, tap with the F or J key, or on the pad at the bottom on touch devices. Press **Stop** (R) to enter the notes. Taps during the count-in are not entered.
  - For fast songs, lower the **Playback speed** first. The notes still go where they belong at the original speed. With **Keep original pitch** on, the original keeps its pitch when slowed down.
  - Pitch: every tap is entered at this pitch. Change it with − and ＋, or press a key on the left keyboard in the piano roll.
  - Grid: taps are aligned to this grid. Two taps in the same step become one note, and the result shows how many were combined.
  - Length: choose **To the next note** (default), **As held** or **One grid step**.
  - Existing notes: **Empty places only** (default) does not enter taps that overlap existing notes. **Replace** clears the bars you tapped in first.
  - Tap sound: turning it off makes timing easier on devices with delayed sound, such as Bluetooth earphones.
  - Afterwards, use **One grid step earlier** or **One grid step later** in the result row to move all the tapped notes, or **Record again** to undo them and tap again from the same place. One undo also removes them. **Record again** is not available after you fill in pitches or edit the song.
  - If every note comes in late or early, adjust **Display sync** in Settings.
  - Fill in pitches: press **Fill in pitches** in the result row to start **Re-enter pitches** (Alt+E) from the first note you tapped. Notes without a pitch yet are marked.
    - Piano roll: enter pitches with A-G, the left keyboard or MIDI keys. ↑↓ moves the last note by a semitone.
    - Tab: enter pitches with fret numbers or MIDI keys. ↑↓ changes the string, and Alt+↑↓ moves the last note by a semitone. For two-digit frets, press both digits in a row.
    - Staff: enter pitches with A-G or MIDI keys, as described in "Re-enter pitches" above.
    - In all three views, ←→ skips without changing and Esc finishes.
- Hear edits during playback (Settings → Labs, on from the start once Labs is on): edits to the instrument, volume (v) and notes are heard about 0.3 s later without stopping playback (undo and redo too).
  - A note already sounding ends with its old instrument and volume and the change starts from the next note; the game also ignores v after &, so it behaves the same.
  - A note newly put between notes that just played is heard from the next playback.
  - Changing the tempo, mute, solo or the track layout restarts playback from the spot you are hearing now (counted in beats).
  - It is not used while recording or for short previews of a fix.
  - Rapid changes, such as drawing in the volume lane, are applied once every 0.12 s; if the sound breaks up on a large song or on iPad, turn it off.
  - The song is not changed.
- Per-track volume (1.1.0, View → Panels ▸): a floating panel with a fader per track (-30 dB to +6 dB, in 0.5 dB steps) that is applied only when listening in the app.
  - Moving it during playback is heard right away.
  - It belongs to the listening layer, so it never touches the song, the game text (MML), the song check or WAV export; it is kept with the project file (.mme) and autosave as editor state (unrelated to undo).
  - Boosting cannot make notes already at full strength (v15) any louder.
  - While any fader is in use the status bar shows **Per-track volume on** to remind you the app sounds different from the game; press it to open the panel.
  - **Game-like listening** turns all faders off for a while without clearing them.
  - Once the balance sounds right, **Move to v** at the end of a row shifts each sound to the v nearest to its current dB plus the fader, by the game's volume law (the volume curve, v15 = 0 dB), and returns the fader to 0.
  - Differences between notes (such as chord attenuation) are kept, and tied notes move with the first note's v. v has 16 steps, so before moving it shows the target and actual average dB and how many sounds stop at the v limit.
  - One undo step brings the v back, but the fader stays at 0.
  - Locked tracks are not moved. In Mabinogi the volume law is not measured yet, so the button says "not measured yet".
- Listen with another sound (1.1.0; called Listening sound before 1.1.5): press an instrument button and unfold **Listen with another sound** in the **Instrument and sound** window (chapter 1; the same window in the piano roll, tab and staff views and on phones). With several sound packs, choose the pack first; you can search by sound name or number. Choose **Hear the game instrument** to turn it off. Pick one to hear that track with it in the app. Use it to load a general soundfont (.sf2, .sf3, .dls) with instruments the game doesn't have (sax, bass, synth and so on) and compare with the original or try an arrangement with other timbres; in the game the chosen game instrument still plays. It belongs to the listening layer, so it never touches the song, MML, character count, song check or MabiIcco, 3MLE and MIDI export, and it is not part of undo; it is kept with the project file (.mme) and autosave, follows a duplicated track and is cleaned up for deleted tracks when saving. Note lengths and the cut at the sample end still follow the game instrument and only the timbre changes, so even a long sustaining preset stops at the game instrument's sample length; re-voicing across timbre boundaries is not done on these tracks. How loud v feels differs from the game, so opening Adjust volume, Dynamics vs. original or Move to v with such a track shows a notice once. Pressing notes on the keyboard, roll, tab or staff also uses the chosen sound, while the short listens in the song check, fix windows and Fit the character limit always use the game instrument. Tracks using it show the sound name on the instrument button, like Piano · ♪ Alto Sax (only ♪ on narrow rows), and the status bar shows **Another sound on**; **Game-like listening** turns these sounds off together with playback volume (the choices stay). WAV export and roll recording are made as you hear them, with a notice that they differ from the game (turn on Game-like listening to make them with the game sound); "Bake current song" in Trim original always uses the game sound. If the chosen pack isn't on this device, the game instrument plays and the box shows "(missing)"; load the pack again to get it back. If a file with the same name has a different preset name, it shows "(name differs)". Every sound in a soundfont can be picked, including other banks and drum kits (from 1.1.5). The list is split into **Drum kits** and **Instrument sounds**, and sounds outside bank 0 show **Bank 8** and so on at the end of the row; the basic sound's presets are listed too. Drum kit sounds ring to their end instead of stopping with the note (up to 4 seconds). On bass drum, cymbal and snare drum tracks every note plays one sound of the kit (36, 49 and 38 by default), which you can change in **Sound from the kit**. On the Drum of a Mabinogi song the 15 parts play the same parts of the kit, listed below the sounds; parts the kit doesn't have show **no sound**. On other instruments the pitch is used as the kit number (`o4c` = 60). Mabinogi Mobile songs lose the snare and hi-hat when a MIDI or Guitar Pro file is imported, so a drum kit can't play them; to edit while hearing the full drums, set Labs → Game for new and imported songs to Mabinogi and import the file again (beta versions only). If many sound packs use up the banks, some sounds are grayed out and can't be chosen; remove packs you don't use, then add that pack again. Big soundfonts are loaded into memory whole, so loading a pack larger than the recommended size for the device (512 MB on PC, 128 MB elsewhere, not measured yet) shows a notice.
- MIDI output (1.1.5, Labs): hear chosen tracks through a connected synthesizer or a virtual instrument (VST) on your PC instead of the app. The piano roll, tab, and staff use the same window. The song, its MML, and Song check do not change. It works in Chrome and Edge on a PC or Android, not on iPad or iPhone.
  - Turning it on: choose the instrument button → **Listen with another sound** → **External MIDI** and the **MIDI output** window opens. Turn on **Use MIDI output**, allow it if the browser asks, and choose the **Output device**. Labs → Import & export ▸ → **MIDI output…** opens the same window. Choosing it from a score's instrument button applies it to every track of that score.
  - Synthesizer or sound module: connect it by USB and it appears in the output device list.
  - Virtual instrument or DAW on the PC: create a virtual MIDI port, choose that port as the MIDI input in the program that opens the virtual instrument, then choose the same port as the output device in BiNote. On a Mac, turn on the IAC Driver in Audio MIDI Setup → MIDI Studio to get a port. On Windows, install a virtual MIDI port program or Microsoft's MIDI Settings app to make one. MIDI Settings is for Windows 11, comes in the Tools package on the [Windows MIDI Services download page](https://github.com/microsoft/MIDI/releases) and is still a preview version. Its loopback ports come as a pair, (A) and (B): if you choose (A) in BiNote, choose (B) in the program that opens the virtual instrument. If the port is not in the list, update Windows and check again. BiNote does not open virtual instruments itself.
  - Channels: with **Automatic**, each score uses one channel and percussion uses channel 10. Set **Channels** in the MIDI output window to **Per track** to give each track its own. When channels run out, the remaining scores play with the game instruments.
  - Percussion: the bass drum, cymbals and snare drum always send one fixed sound, whatever the pitch (bass drum 36, cymbals 49, snare drum 38). To hear the snare or hi-hat of the external instrument from one track too, turn on **Send pitches as written** (1.1.5-beta.10). The pitch then chooses a sound from the drum map: `o2c` is bass drum, `o2d` is snare and `o2f+` is closed hi-hat. This applies only when you listen through the external instrument. The game, WAV and MIDI files keep the one sound of the current instrument.
  - A **Program** and **Bank** are sent when playback starts. Leave them empty and nothing is sent, so you hear the sound selected on the instrument. **Test sound** sends one note.
  - Slides: bent when the note is the only one sounding on its channel, struck again inside a chord. If the pitch sounds wrong, match **Bend range** to your instrument or turn on **Strike slides again** under **Details**.
  - Timing: if the external sound is out of step with the app, press **Try it** and adjust until the app's click and the external note sound together. The value is remembered on this device for each output device.
  - If notes keep ringing, press **Stop all notes**.
  - WAV files and roll recordings do not include the external device. You are told before saving, and those tracks are saved with the game instruments.
  - If the device is disconnected, you are told and playback goes on with the game instruments. Reconnect it and output continues. In Chrome and Edge on Windows, turn MIDI output off before unplugging the device. Unplugging while it is on can freeze the browser.
  - If notes sent to a virtual port come back through the MIDI keyboard connection, that input is ignored automatically.
  - The External MIDI choice, channel, and program are kept in the project file (.mme). The device and timing stay on this device. Saving the file in a version before 1.1.5-beta.9 removes the External MIDI choice.
- Mixer tab (1.1.0, new layout): the **Mixer** tab next to MML · List in the bottom pane shows one row per track with mute, solo, MML volume (v) −/+, the per-track volume fader, reset to 0 and Move to v. The fader shares the Per-track volume panel's values, so it never reaches the song, MML, song check or WAV; MML volume (v) −/+ changes the song (chapter 7, Track MML volume (v)). In the new layout the Per-track volume menu item and the **Per-track volume on** badge open this tab.
- Record roll: Tools → **Record roll…** plays the piano roll (or tab) area you are viewing and records just that area to a video file.
  - No menus, cursor or selection marks, at a fixed size (1280x720, 1920x1080, or portrait 720x1280, 1080x1920).
  - It records the loop range if one is set, otherwise the whole song from start to end, and adds a 1.5 second sound tail.
  - The piano roll keeps the view you have (visible tracks, zoom, pitch range, horizontal/vertical, flow, note colors, theme), leaves out the volume lane, waveform strip and editing marks, and draws every track at the same strength.
  - The pitch axis stays as on screen and only the time span changes to fit the output shape.
  - A background video goes in under the roll with the same opacity and fit (its sound is not included, and a video shorter than the song is not drawn after it ends).
  - **Include reference audio** adds the reference at its current volume and offset.
  - The tab is recorded by copying the screen picture (tab lines + volume lane), so its sharpness follows the screen size.
  - The staff view is not recorded. Recording takes as long as the song and always runs at 1x, once, without the metronome (your playback settings are kept).
  - The dialog sits in a corner while recording and editing is blocked.
  - Switching tabs, minimizing the window or a change of sound output keeps only the part up to then and tells you.
  - When it is done, **Save** stores `song.mp4` (`song_bars12-24.mp4` for a range).
  - Browsers that can't record MP4 record WebM. For PC Chrome and Edge; hidden on iPad until checked on a device.
  - If the reference audio or background video is someone else's work, whoever uploads the video is responsible.
  - The song is not changed.
  - If you try to close the window before saving the video, BiNote asks first (1.1.5).
- Record roll on phones and iPads (1.1.0): on Android phones the save dialog opens as soon as you press **Save** after recording, and the video is saved as a video file (MP4 or WebM) that the gallery and share sheet recognize.
  - If the save dialog cannot open, BiNote tells you it was saved to the Downloads folder.
  - On iPad and iPhone Record roll now appears as a trial: it records up to 720p and 10 minutes and saves through the share sheet (Save Video to Photos, Save to Files).
- Pick bars in Record roll: In the Record roll range, choose **Pick bars** and type the first and last bar in two number fields to record only those bars, to the end of the last bar, without closing the window and drawing a loop on the roll.
  - The fields start at the loop range if there is one, otherwise from the bar at the playhead (or the cursor when stopped) to the last bar of the song.
  - With a pickup bar you can start from bar 0. A reversed range is read the other way round, a last bar past the song end is lowered to the last bar, and the start button is disabled if the first bar is past the song end.
  - The bars are remembered for the song while the app is open, and the loop range on the roll is not changed.
  - **Add 1 second before the start** (off by default) records the first frame silently for one second before it moves (for joining videos).
  - When a loop range or selected bars end mid-song and reference audio is included, the reference in the video fades out over 0.3 seconds up to the range end (what you hear is unchanged).
- Recording backdrop: In the **Backdrop** section of the Record roll window, **Choose image…** (or drop an image on the window) to fill the video background with it; the piano roll is drawn on top.
  - Choose **Darken** (0-80%), **Blur** (off, soft, strong), **Keep** (which part stays when the top and bottom are cut) and **Slow zoom** (up to 1.06× over the recording), and check them in the preview.
  - The video fades in over the first 0.4 seconds and fades out over the last second of the sound tail.
  - The image stays on this device (a copy with the long side reduced to 2560, without data such as the shooting location); the song file (.mme) keeps only its name and the settings.
  - Reopening the song on this device uses the image again; on another device you are asked to choose it again.
  - If a background video is open, the video is used instead.
  - Not available for tab recordings yet. The image goes into the recorded video, so make sure you may use it.
- Recording backdrop visualizer: In the same section, **Visualizer** adds one of the six MOBICAT progress-bar shapes (Wave, Clear wave, Bars, Mirror bars, Recorded waveform, Light band), moving with the loudness of the recorded sound (including the reference audio if added).
  - **Placement** is Progress strip (on the video edge: bottom for a horizontal roll, top for a vertical one; it also works as a progress bar) or Wide (a large wave behind the bottom of the roll, Wave only).
  - **Strength** is Subtle or Strong. The wave can also use **Center wave** (a semi-transparent wave behind the roll, mirrored above and below a center line), and you pick its **Color** (accent, gray, white) and **Opacity** (10-100%).
  - In the recording window, **Include work memos** and **Tempo and meter marks** (lines across the roll · top row only · hide) decide which editing marks go into the video.
  - Turn on **Show on the editing roll too** (off by default) to preview the background image and visualizer on the piano roll you edit in.
  - It works without a background image and together with a background video.
  - The default is None.

### Song checks

- Fade notice (Settings → Labs, only while Labs is on): instruments that fade after the attack, such as guitar, piano and harp, get quiet long before the game sample ends.
  - With this on, the checks in the status bar point out notes that keep going after they have faded 30 dB below their loudest point and are barely audible (notes whose sample ends first still get only the sample-end notice), and when you select a single note the status bar shows how much quieter it is at its end (like **end -12 dB**).
  - One v step is about 1 dB near v15 and about 2 dB near v8, which helps when balancing long notes.
  - The values come from game recordings. Within one zone (between timbre boundaries) higher notes fade faster, and the note just above a boundary rings long again.
  - For example, guitar takes 2-4 seconds to fall 20 dB up to o5e, but under a second from o5f up.
  - The song is not changed.
- The fade notice adds two more things. The status-bar checks point out notes ringing over a second that fade to more than 12 dB below the notes the other tracks of the same score strike, with "raising v by N helps".
  - The **Adjust volume** dialog gets **Match long notes**, which raises v per sound in the chosen range so its average loudness while ringing matches a 0.5-second note (raise only, up to 3 steps by default, notes of 0.5 s or less stay as they are, one undo).
  - Raising v also makes the attack louder, so keep the max small and adjust by ear.
- Missing-note check: flags spots where the game drops notes (often called notes being "eaten") in the status-bar checks as not yet measured.
  - Why notes drop: one sample zone of an instrument (piano, lute and harp change zone at o3e, o4e and o5f; it differs by instrument) can play 8 sounds at once. An ended sound keeps its place for about 0.28 seconds. A note that starts when no place is free is dropped, and it can be the melody. Everyone playing the same instrument shares the places. Percussion is not flagged.
  - Borderline spots are full with 8 sounds. In an ensemble, a note sometimes drops there. The piano roll, tab and staff outline dropped notes with a solid line and borderline notes with a dashed line.
  - **Fix missing notes…** on that line (or the same item in **Song → Checks ▸**) opens the fix window. Under **How much to fix**, choose **0 Mark only** (adds markers and changes no notes), **1 Overfull spots** (default) or **2 Keep one place free** (at most 7 sounds). One undo reverts it.
  - Under **How to fix**, choose **Remove less** (default) or **Play it safe**. Both keep the notes of the **melody tracks** and work in this order: shorten the ends of earlier notes, remove doubled accompaniment notes, remove chord notes from the quietest, and last remove notes that double the melody. **Remove less** takes those only where more than 8 sounds play and keeps the lowest note. **Play it safe** removes those and the lowest note too where spots remain.
  - Notes to remove look faded in all three views. A note to shorten shows a line and hatching at its new end in the piano roll, a line after the number in the tab, and a rest after the note in the staff. You can listen to each spot before and after, fix only that spot, and add markers at the spots that remain.
  - If shortening would push a track over the character limit, the next method is used instead.
  - **Move by an octave** lists tracks that would drop fewer notes one octave away, and the tracks already playing at that height. The numbers are not a recommendation, so listen before you choose.
  - **Start the melody early** is another way to treat the spots left. Instead of removing notes, it moves the melody and backing melody slightly earlier so that the accompaniment is dropped instead, either by phrase or for the whole track. It moves them at least 0.045 seconds earlier and starts turned off. The melody is not always kept: in an in-game test with two lutes, some notes that started early were still dropped on the other player's PC, and it had no effect between tracks played by the same player. A phrase moves only if the rest before it is long enough. The whole track may add fewer characters but also separates the melody from the accompaniment elsewhere.
- Song fix-up (Labs → Select & fix ▸ **Song fix-up…**, or the button at the bottom of the song check panel): gathers the fixable song-check findings in one window and applies them to a range (bars, tracks) at once. **Trim tails after the sample ends** and **Break & at timbre boundaries** keep the sound and start on; **Find off-beat lengths**, **Trim nearly inaudible tails** and **Fix missing notes** may change the sound, and **Tidy MML text** only changes the editor text, so they start off. Each item shows its places, character change, show places, and listen to the original or the fixed version; the bottom shows sounding notes and the longest track's characters (with its limit) before and after. Notes are removed only when **Fix missing notes** is on, and locked tracks and tool-made notes are left alone. A rest often adds characters, so places where characters would grow are left as they are at first. Nearly inaudible tails are only trimmed in ranges measured to that depth, and tails that sound alone are kept. Decisions use values measured in the game, not the preview sound. One undo reverts it.
  - The **Fix missing notes** row shows the number of notes to fix and the number of spots left.
  - Windows opened from here, such as **Fix missing notes**, appear in front. Click a window behind to bring it forward. Esc closes only the front window.

### Versions, templates & memos

- Song versions (snapshots) (1.1.0): in File → Versions & templates ▸ → **Versions…**, keep the current song under a name (left empty, the date and time is used).
  - Each row shows the name, when it was kept and the track and note counts, with marks for automatic versions and versions for another game.
  - Pick a row and press **Restore this version** (or double-click) to turn the whole song back into that version.
  - It is one undo step, and the song just before restoring is kept as an automatic version ("Before restoring …"), so it is not lost even after closing the file.
  - Mute, solo and the view stay as they are now.
  - After restoring, **Undo** in the notice brings the song back. The notice also tells you if the version is for another game. If some tracks are locked, you are asked first.
  - The list is saved inside the .mme file (outside the song) and in autosave, and undo does not touch it.
  - Tracks that did not change between versions are written to the file only once, so the file does not grow by a full copy per version.
  - Up to 20 named versions and 10 automatic ones (oldest deleted first). The latest version made before a restore is never deleted this way.
  - Automatic versions before big changes (1.1.5): when you apply a tool that changes much of the song, the song as it was is kept as an automatic version named after the tool, such as "Before Merge chords". Nothing is added if the song did not change or the same song is already kept. It works the same in the piano roll, tab and staff views.
    - Always kept before: Merge chords, Distribute chords, Change all tempos, Double or halve the notation, Match tempo to the reference, Match note lengths to the reference, pasting MML (adding it as a score or replacing this track), Join another song, Song fix-up, Whole-song plan, Adjust to the limit, Fix missing notes (including Move by an octave and Start the melody early), Reduce score books, Transcribe loop range only, applying from Compare instruments and keys, matching everything in Match volume to the reference
    - Kept only when applied to the whole song: Extend to next note, Add pedal (Let ring in the tab view), Convert keeping real time, Turn tempos into note lengths, Match note starts to the reference, Tidy tempos, Transpose, Major/minor change, Fit to key signature, Adjust volume, Chord attenuation, Restore tuplets
    - If you apply several times while the Fix missing notes window stays open, only the song before the first change is kept.
    - **Delete all automatic versions** removes them at once. To stop keeping them, turn off Settings → Saving → **Keep a version before big changes**. The song before a restore is still kept.
  - Saving to 3MLE, MabiIcco or MIDI leaves versions out. If the song has named versions, BiNote reminds you once per song.
  - Opening and saving in 1.0.x keeps the list.
- Compare, listen, take a track, undo history (1.1.0): pick a version in Versions and press **Compare** to see, per track, changed / same / new track / not in current song, the note count, the game character count (version → now) and the bars whose notes differ.
  - Press a row to close the window and go to that track's first differing bar.
  - Differences in time signature, tempo or game are noted below.
  - **Listen to this version** plays it from the edit cursor without restoring it and stops when you close the window (the window blocks editing while it is open).
  - **Overlay on roll** closes the window and shows that version's notes of the selected track as dashed outlines on the piano roll; turn it off with File → Versions & templates ▸ → **Hide version overlay**.
  - **Take this track** on a changed row replaces only that track with the version's one (one undo step).
  - Mute, solo, its score, work memos and comments stay as they are now, and made-tool marks such as arpeggio are removed so the notes come in as plain notes.
  - Locked tracks and tracks not in the current song are not taken (restore the whole version for those), and if the version's time signature or tempo differs, the notice says that bars may look shifted.
  - **Undo history** at the bottom lists the edits since opening; press a row to go right after that edit (undo or redo repeated that many times).
  - Italic rows are edits you can redo.
- Templates (1.1.0): open them with File → Versions & templates ▸ → **New from template…** and **Track templates…**.
  - A song template holds scores, instruments and tab tunings, track names, colors, roles and track instruments, the opening tempo, meter and key, and the game, but no notes (structure markers with **Include structure markers**, never work notes).
  - Built-in templates: solo and ensembles of 2-4.
  - Pick one and press **New song from this** to start a new untitled song.
  - A **track template** holds one track's name, color, role and instrument and is added as a track to the score of the selected track (one undo step).
  - On scores that can't change instruments per track, such as the music box, it is added without the instrument.
  - If the template's game differs from the current song, you are told after it is added.
  - Up to 50 templates are kept in this browser. Browser storage can be cleared, so keep .mme files with **Export file**.
  - A template file can be added back with **Import file…** or opened directly with File → Open score; it always opens as a new untitled song, so saving never overwrites the template file.
  - Importing a normal .mme file makes a song template without its notes.
- Work notes: Song → Bars & time signature ▸ → **Add note…** (Alt+N) pins a to-do note on the marker row ("check again from here", "bar 17 volume +1" and so on).
  - With a loop range set it becomes a range note spanning it; otherwise it goes at the edit cursor.
  - Notes are drawn in a different color from structure markers (A, B, Chorus) with a ✎ mark, and finished notes show ✓ and are faded.
  - View → Panels ▸ → **Work notes** opens a panel that stays open while you edit: it lists the notes in order, lets you tick them done, and jumps there when you click one (**Open only** filters).
  - The ✎ button, or clicking a note on the event row, opens the edit window where you can change the text, delete it or turn it into a marker.
  - Markers you used as to-dos can be turned into notes under **Turn markers into notes** at the bottom of the list.
  - Notes are dragged like markers and move along when you insert or delete bars or convert tempo; if deleting bars removes unfinished notes, the confirmation window or a notice tells you how many.
  - Work notes are saved only in the project file (.mme) and never go into MML, MabiIcco, 3MLE or MIDI exports or score book splitting.
  - Songs keep their notes in any version (older BiNote versions show them as ordinary markers).
  - With **Note row** on (View → Show ▸, on at first), the piano roll and tab get a thin row with only notes just above the bar number row, and notes show there instead of in the event rows (even with events hidden).
  - Click a note to edit it, drag to move it, and double-click an empty spot (long-press on touch) to add one there; text that runs into the next note is cut with an ellipsis and hovering shows it in full. /* */ comments in the MML box also become work notes of their track.
  - When you open a song, every comment is moved over to a note once (the text does not change by a single character), and after that the note is the original.
  - Editing a note or ticking it done in the list or the edit window also changes the comment in the text (a finished note is written as `[x]` at the start of the comment, e.g. `/* [x] bar 17 volume */`), and deleting the note deletes the comment.
  - The other way round, writing, editing or deleting a comment in the MML box updates the notes in the same undo step.
  - Typing `/*` in the MML box adds `*/` right after it (so the notes after it are not silenced), and Ctrl+/ wraps or unwraps the selected text in a comment.
  - Notes that come from comments show the track name and a track-color dot in the list (a dot on the note row too), are saved as comments in 3MLE (.mml) files (left out of the text for the game), and are not dragged: move the comment in the MML box instead.
  - If the track is deleted, its notes stay as song notes.
  - If you reopen a .mme whose comments were edited in an older version that does not know notes, the comments are rewritten from the notes.
  - Empty comments (`/**/`) and unclosed comments are not moved to notes.

### Screen & input

- Show button names (Settings → Labs, only while Labs is on): hover with a mouse or a hovering pen, or reach an icon button with the keyboard, to see its name above it. On touch, long-press. It works on the icon buttons in the piano roll and tab toolbars and on the zoom buttons in the roll corner. Buttons near the top show the label below them, buttons near the bottom show it above. Nothing is saved to the song.
- Pen input (Apple Pencil, S Pen) (Settings → Labs, only while Labs is on): when a pen touches the roll or tab, **Pen mode** appears in the status bar.
  - In Pen mode the pen edits as before, and fingers only move the view (drag with one finger) and zoom (two fingers).
  - Tapping with a finger does nothing, so a palm or little finger brushing the screen while you write does not add notes.
  - The bar number row, waveform strip and keyboard strip work with fingers as before.
  - Touches while the pen is down, or less than 0.3 seconds after it lifts, are treated as a palm and ignored.
  - Hovering the pen just above the screen shows the tab cell it would press and the volume lane value, like a mouse (on devices that support hover).
  - To edit with fingers, press **Pen mode** in the status bar to turn it off; it turns on again when the pen touches.
  - Choose **Edit like the pen** under Settings → Labs **When using a pen, fingers** to keep only palm rejection without Pen mode.
  - Apple Pencil squeeze, double-tap and barrel roll, and the S Pen side button, send no signal to web apps and are not used.
  - The **Pen signal check** box at the bottom of the same page shows the signals your pen sends as text.
  - If the pen behaves oddly, paste the text from [Copy signals] into your report.
- Song minimap (1.1.5, View → Show ▸ → **Song minimap**): shows a strip with the whole song in miniature above the piano roll, tab and staff. It starts on for PCs and tablets and off for phones, and your choice is remembered once you turn it on or off. It only moves the view, so the song and the undo list do not change.
  - The selected track is drawn strong and the others faint. The frame marks the part now on screen. Markers, the loop, the edit position and the playback line are shown too.
  - Click the strip or drag the frame to move the view there. The edit position stays where it is. The staff moves one line at a time.
  - During playback, a click on the strip continues playing from that spot.
  - Double-click to move the edit position to the start of that bar.
  - Turn the wheel over the strip to move the view back and forth. Hover with the mouse to see the bar number.
  - The strip is thinner on phones and short screens. It hides when the view is too short (a phone held sideways, for example) or while the model score of an example song is shown.
  - Set a key for **Show or hide the song minimap** in the Shortcuts window. It has no key at first.
- Chord name row (1.1.5, Labs → Show ▸ **Chord name row**): shows the names of the chords sounding at each point (C, Am, G7) in one row in the piano roll, tab and staff. It is on from the start when Labs is on. It is display only, so the song and the undo list do not change.
  - The row is at the bottom of the ruler in the piano roll and tab, and above the top staff of each line in the staff. In the vertical piano roll it is at the note side of the ruler.
  - Only tracks you can hear are read. The names change when you mute or solo a track. Percussion is left out.
  - Where Add chord accompaniment made the notes, the row shows the chord that was chosen instead of guessing from the sounding notes. A Dm9 without its root no longer appears as FM7. If you edit the made notes in a cell, that cell is read from the sounding notes again.
  - Faint text with ? marks an uncertain chord. Places where no chord can be recognized stay empty.
  - Hover over or long-press a name to see the notes in the chord. For an uncertain chord, the next candidate is shown too.
  - Click a name to open the **Reharmonize** window (1.1.5).
  - When you zoom out and space runs short, the first chord of each bar is kept first and … marks hidden names. Zoom in to see them all.
  - If a song has almost no names, such as a single melody line, a hint button appears at the start of the row. You can open **Add chord accompaniment** from it.
  - Right-click the row to hide it. You can turn off **Show seventh chords** and **Show uncertain chords** in Settings → Display → **Chord name row**.
  - The row is recorded in roll videos only when you select **Include the chord name row** in the recording window.
  - Set a key for **Show or hide the chord name row** in the Shortcuts window. It has no key at first.
- Show as Symbols (1.1.5, Labs → Show ▸ **Show as Symbols**): shows short notes made with BiNote's tools as notation symbols in the staff and tab. It is on from the start when Labs is on. It is display only, so the song and the MML for the game do not change.
  - These are shown as symbols: Cut short (staccato dots, or wedges at 1/3 of the original length or less), Add grace notes (small notes), trill (tr) and tremolo (slashes), and the roll style of Arpeggio (a wavy line).
  - In the tab, grace notes are small fret numbers, and a trill shows the other fret, as in `tr(5)`.
  - The piano roll always shows the real notes. The staff also shows them while you are entering notes or re-entering only pitches.
  - Selecting a symbol selects all the notes in it. In the tab, changing the fret number of a trill or of a note with grace notes moves all its notes, and deleting it deletes them all. Turn this off to change lengths and ties.
  - These stay as real notes: places where you edited only some of the notes afterwards, trills with a note other than 1 or 2 semitones above, short notes you entered yourself, and staccato and pedal imported from files.
  - Turn it on or off with the **Symbols** button above the staff or in the Labs menu. Set a key for **Toggle Show as Symbols** in the Shortcuts window. It has no key at first.
- Drum Staff (1.1.5, Labs → Show ▸ **Drum Staff**): gathers bass drum and cymbal tracks onto one staff in the staff view, like a drum score. Tracks in different scores are gathered too. It is on from the start when Labs is on. It is display only, so the song and the MML for the game do not change.
  - Cymbals are drawn above the staff with × heads and stems up. The bass drum is drawn in the bottom space with round heads and stems down.
  - In Mabinogi songs, each of the 15 sounds of the **Drum** instrument has its own position and head shape, and the snare drum instrument uses the snare position.
  - Click a note to select the track it belongs to. When several tracks hit the same instrument at the same time, one head is drawn.
  - The gathered staff is placed where the first percussion track is.
  - Even when Layer is **Score**, selecting a bass drum or cymbal score also shows the percussion of the other scores. With **Selected track**, only that track is shown. Tracks you have hidden are not gathered.
  - Printed scores look the same. When you print **Staff and tab**, the gathered staff has no tab. MusicXML export keeps the tracks separate and writes only the note positions and head shapes the same way.
  - This works in the staff view only. The piano roll and tab still show each track.
  - Set a key for **Toggle Drum Staff** in the Shortcuts window. It has no key at first.
- Accidentals That Match the Key (1.1.5, Labs → Show ▸ **Accidentals That Match the Key**): in the staff view, notes outside the key signature get the name that key normally uses. It is on from the start when Labs is on. It is display only, so the song and the MML for the game do not change.
  - In C major, for example, E♭ is shown instead of D♯, or D♯ when an E follows right after. The same note keeps the same name within a bar.
  - Double sharps (𝄪) and double flats (𝄫) are used only when the note moves by a semitone to the next note and fits it exactly.
  - It also applies to score printing and MusicXML export. The piano roll and tab have no accidentals, so they stay the same.
- View by part (1.1.5, Labs): groups the tracks that use the same instrument in the same score into one part. Select **Part** as the layer in the piano roll or staff to show only the part with the selected track. When **Drum Staff** is on, all percussion is one part, even across scores. The tab view already shows one score, so it stays the same.
  - The staff gathers the tracks of a violin, lute, mandolin, folk guitar, ukulele, electric guitar, bass guitar or cello onto one staff. Festival and tuned instruments work the same way. Click a note to select the track it belongs to.
  - If many notes overlap, the lowest track gets its own staff below. A note drawn shorter than it sounds has a short curve after it. No note is left out.
  - To keep one staff per track, turn off Labs → Show ▸ **Strings on One Staff in Parts**. The other layers always use one staff per track.
  - Turn on Labs → Show ▸ **Write Parts at Sounding Pitch** to write instruments that sound in a different octave from the MML at the pitch you hear. The Mabinogi violin and cello are written two octaves higher. Use it to play along on another instrument. It is off at first and applies only to the staff with the **Part** layer and to score printing.
  - In the Print window, select **Print each part separately** to start each part on a new page. Page numbers start from 1 in each part, and the part name is at the bottom of the page. It works for staff, tab, and staff with tab. Parts without notes are not printed.
- Staff Clef (1.1.5, Labs, track menu → **Staff Clef…**): choose auto, treble, bass, alto or tenor clef for each track. The choice is saved in the song and can be undone. The clef cannot change in the middle of a song.
  - With auto, the cello and bass guitar use the bass clef, and the lute and folk guitar are written an octave higher with an 8 under the clef. Other instruments follow the middle of their pitch range.
  - It isn't available for instruments shown on two staves, such as the piano and harp, or for percussion. The piano roll and tab have no clef, so they stay the same. It also applies to score printing and MusicXML export.
- Staff Notation (1.1.5, Labs or toolbar ⋯ → Staff Notation ▸): changes how the selected notes are written on the staff. The menu and shortcuts also work in the piano roll and tab, and the result appears in the staff, printed scores and MusicXML. It is saved in the song and can be undone. The sound, MML and character count do not change.
  - **Next Accidental Name** (Alt+J) and **Previous Accidental Name** (Alt+Shift+J) go through the names with the same pitch. C♯, for example, can be written as D♭ or B𝄪. **Automatic Accidental Name** goes back to the automatic name. A name you chose is dropped when the pitch changes, but stays when you only move the note by an octave.
  - **Add 8va** and **Add 8vb** write the selected notes an octave lower or higher under a bracket, so fewer ledger lines are needed. The bracket covers the whole staff, so when you add it in the staff view, other notes sounding on the same staff get it too. To remove it, select **Remove Octave Mark**.
  - When notes sounding together have different marks, no bracket is drawn and they are written at their original pitch. The number of such notes appears above the staff.
  - It does not apply to percussion. MusicXML import does not read 8va brackets. If an 8va cannot share one staff because another track of the same score sounds with it, MusicXML export writes separate staves, as in the staff view. When you import that file again, each staff becomes its own part.
- Tidy up (1.1.5, Labs, **Tidy up** above the staff): shows fewer tiny rests and ties so the score is easier to read. It applies only to the staff and to score printing, and the song and MML do not change. Everything is off at first, and the settings are saved on this device.
  - **Fill short gaps**: when the gap before the next note is within the limit (**Up to a 16th** or **Up to an 8th**), the note is drawn up to the next one. A gap longer than half the note is treated as a deliberate break and left alone.
  - **Trim overlaps**: on a staff that gathers several tracks, a note that overlaps the next one by a 16th or less is drawn as if it ended there. Notes never overlap within one track, so nothing changes with one staff per track.
  - While it is on, **Gaps filled** or **Overlaps trimmed** appears above the staff. Real lengths are shown while you enter notes or re-enter pitches. MusicXML always gets the real lengths.
- Click to place notes on the staff, with a preview (1.1.5, Labs): with **Note entry** on in the staff, click an empty line or space with a mouse or pen to place a note there. It follows the key signature, so use ↑↓ afterwards to move a note by semitones.
  - Hover with a mouse or pen to see a faint preview of the note. The piano roll shows it with the **Draw** tool, and the tab outlines the target cell. Pen hover works only on devices that support it.
  - Clicking a note selects it instead of placing one. Tapping with a finger only moves the edit cursor.
- Command search (1.1.0): open it with Ctrl+K (Cmd+K on Mac), the magnifier button on the top bar, or ? → **Command search…**.
  - Find any command in the menus (File, Edit, Song, View, Tools, Labs, play options, ?, Settings) by name and run it with Enter or a tap.
  - Each row shows its menu place (for example Song › Tempo) and shortcut, and on/off items get a ✓.
  - Names in all five languages work, and words separated by spaces also match the menu place ("panels list").
  - Commands you can't use right now are grayed out and don't run.
  - Running one is the same as clicking the menu, so a song change is one undo step.
  - Move with ↑↓; close with Esc, Ctrl+K, or a click outside

---

## 13. Shortcuts

These are BiNote's default keys for the piano roll and elsewhere. You can change them in Settings → Shortcuts (Ctrl+/) or switch to the **MabiIcco compatible** key set. On Mac you can use Cmd instead of Ctrl.

While typing in the MML editor, only Ctrl/Alt combinations and F keys work as shortcuts. Of those, Ctrl+A, C, X, V and Length ×2 / ½ are used for text editing, and Ctrl+D (select the next same text) and Ctrl+←→ (jump by word) are the editor's own actions too. Shortcuts that change notes, tracks or events (Alt+S, G, B, M, L, P, Alt+↑↓ and so on) do not run. Saving, playback, undo, find and replace still work.

If you bound a key to another command yourself in the shortcut settings, that command keeps the key even when a new version makes it a new default key (for example Ctrl+D for Duplicate).

My keymaps (1.1.0): the built-in keymaps (BiNote default, MabiIcco compatible, BiNote shortcuts v2) never change. If you add or remove a key while a built-in keymap is selected, a separate keymap such as "BiNote default (edited)" is created and the change goes there; later edits go to the same copy. Edits to your own keymaps are saved right away. The picker has two groups, "Built-in" and "My keymaps", and switching keymaps never erases anyone's changed keys. **Reset to key set** appears only for your own keymaps and asks first. The window header has a **⋯** button and a search box. ⋯ has Save as, Rename, Delete, **Export to file** (`binote-keys-name.json`) and **Import from file**. An imported file is always added as a new keymap (nothing is overwritten) and selected. Commands this version doesn't have and unusable keys are skipped and counted. If the file puts one key on two commands, those rows turn red and the "N clashing keys" button shows only them (the command higher in the list gets the key). You can keep up to 20 keymaps. The search box filters by command name and key text (e.g. Ctrl+D). Alt+digit and Alt+` (set v of selected notes) can't be assigned; keys the browser may take first (Ctrl+T, Ctrl+W …) and keys shared by the three apps (Ctrl+S, Ctrl+Z …) only show a note. A keymap file moves your keys between PC and iPad, the browser and the installed app, or the beta and main sites.

| Category | Key | Description |
|---|---|---|
| File | Ctrl+O | Open file |
| | Ctrl+S | Save project |
| | Ctrl+Shift+S | Save as (downloads a new file in browsers that cannot ask where to save) |
| | Ctrl+Alt+Shift+S | Save as MabiIcco |
| | Ctrl+Alt+S | Save as 3MLE |
| | Ctrl+Shift+C | Open Export MML |
| | Alt+J, Alt+Shift+J | Change the selected notes to the next or previous accidental name (with Labs on) |
| | Ctrl+P | Open Print score (with Labs on; otherwise the browser's own print) |
| Playback | Space | Play / pause |
| | F5 | Play |
| | Esc | Stop |
| | Home / End | Move the edit cursor to the start / end of the song (Home and F3 in MabiIcco compatible) |
| | Ctrl+← / Ctrl+→ | Move the edit cursor to the start of the previous / next bar (F4 / F6 in MabiIcco compatible) |
| | Ctrl+G | Go to bar |
| | Alt+R | Turn the loop range on or off (same as the loop button in the playback bar) |
| Edit | Ctrl+Z / Ctrl+Y, Ctrl+Shift+Z | Undo / Redo |
| | Ctrl+A | Select all notes in the current track. Press again for this score, and again for all shown tracks (the tab starts at this score; the staff widens too from 1.1.0) |
| | Shift+Home / Shift+End | Select all notes before / at and after the edit cursor (in the tab: every track of this score) |
| | Alt+A | Select notes on all tracks in the loop range |
| | Ctrl+C / X / V | Copy / cut / paste |
| | Ctrl+Shift+V | Paste in place (where the notes were copied from) |
| | Ctrl+D | Duplicate the selected notes right after themselves |
| | Delete, Backspace | Delete selected notes |
| | Ctrl+] / Ctrl+[, + / - | Length ×2 / ½ (new-note length when nothing is selected) |
| | . | Add / remove dot (new-note length when nothing is selected) |
| | / | Triplet on / off |
| | Ctrl+\ | Open Set selected note length |
| | Alt+P | Transpose |
| | Alt+K | Toggle piano roll key lock |
| | Ctrl+F / Ctrl+H, Ctrl+Alt+F | Find / find and replace in the MML editor (⌘F / ⌘⌥F on Mac; macOS uses ⌘H to hide the app) |
| | F3 / Shift+F3 | Find next / previous (in MabiIcco compatible, F3 goes to the song start, so press Enter in the find box to find the next match) |
| Note | Shift+↑ / ↓ | Octave up / down |
| | Alt+↑ / ↓ | Volume up / down |
| | Alt+L | Tie or untie to the next note with & |
| | Alt+S | Split at the edit cursor (in the tab, at the tab cursor) |
| | Alt+G | Glue touching notes of the same pitch |
| Events | Alt+B | Add or edit a tempo |
| | Alt+M | Add a marker |
| | Alt+Shift+M | Split score books at cursor on or off (Labs) |
| | Alt+N | Add a work note |
| | T | Tap tempo (while the tap tempo bar is open) |
| | R | Start recording / stop and insert (while the MIDI keyboard recording bar is open) |
| | Shift+R | Record the same range again (while the recording bar is open, 1.1.5 Labs) |
| | [ · ] | Previous take · next take (while the recording bar is open, 1.1.5 Labs) |
| | F · J | Tap (only while recording with Tap in rhythm, 1.1.5 Labs). The keys return to their usual functions when recording ends |
| Bars | Alt+I | Insert bar (at the cursor, or the song start if there is none) |
| | Alt+Shift+I | Delete bar |
| Track | PageUp / PageDown | Previous / next track |
| | Alt+Shift+↑ / ↓ | Move track up / down |
| | Ctrl+↑ / ↓ | Previous / next instrument (current track, in track instrument menu order; music box and gramophone are skipped. On Mac use Cmd+↑ / ↓, since Mission Control takes Ctrl+↑ / ↓) |
| | Ctrl+Shift+↑ / ↓ | Current track MML volume (v) up / down (every note in the track) |
| Grid | 1 2 3 4 5 | 1/4 · 1/8 · 1/16 · 1/32 · 1/64 |
| | 6 7 8 | Triplets 1/12 · 1/24 · 1/48 |
| | Shift+] / Shift+[ | Grid ×2 (twice the cell, 1/16 → 1/8) / ½ (half the cell, 1/16 → 1/32). Triplet grids stay triplets |
| While MIDI keys are on | 1 2 3 4 5 6 | New note length: whole · half · quarter · 8th · 16th · 32nd (instead of the grid) |
| | 7 8 | 8th · 16th triplet |
| | 0 | Rest (moves the cursor by the new note length) |
| View | Alt+T | Piano roll / tab |
| | Alt+O | Horizontal / vertical roll |
| | Alt+E | Re-enter pitches in the staff on or off |
| | Alt+W | Note entry in the staff on or off |
| | Alt+[ / Alt+] | Show or hide the track list / the inspector |
| | Alt+\ | Fold or unfold the bottom pane |
| | Ctrl+/ | Shortcut settings |
| | Ctrl+/ (in the MML box) | Wrap or unwrap the selected text in a comment |
| | Ctrl+K | Command search |
| | Ctrl+, | Settings (also works in a browser tab) |
| | F1 | Open the guidebook. Works only in the installed app window. In a browser tab, F1 opens Chrome/Edge help, so use the guidebook item in the ? menu or Ctrl+K (command search) |

View keys (1.1.0): keys that only work inside a view are now listed in the shortcut window and can be changed. The window is grouped into **Everywhere · Piano roll · Tab · Staff · Re-pitch · Note input · Step input**. A key goes to the active input mode (note input, re-pitch, step input) first, then the current view, then Everywhere. The same key in different groups is not a conflict (1 in Tab is a fret, 1 Everywhere is the grid). If a view key has nothing to do (for example ←→ in the piano roll with nothing selected), it falls through to Everywhere. When an Everywhere key is hidden in some view, its row says why. Keys taken as a set (tab frets 0-9, staff A-G, Alt+digit v) are shown as gray rows and can't be changed. Tab `L` (tie) is now read by key position, so it also works with a Korean layout.

| Group | Keys | Description |
|---|---|---|
| Piano roll | ↑ / ↓ | Selected notes a semitone (a scale step with key lock). Vertical roll: → / ← |
| | ← / → | Selected notes one grid step earlier / later. Vertical roll: ↓ / ↑ |
| | P / E / D / C | Draw / Select / Eraser / Scissors tool (also right after clicking a tool button; not used in the tab and staff) |
| Tab | ← → ↑ ↓ (Shift+↑ ↓) | Cursor one cell / one string |
| | Shift+← / → | Extend or shrink the selection from the cursor |
| | + = - (keypad + -) | Length ×2 / ½ |
| | L, & | Tie or untie |
| | Delete, Backspace | Delete selected notes or the note at the cursor |
| | Esc | Clear the selection, or close the number pad if nothing is selected |
| | 0-9 (fixed) | Enter a fret |
| Staff | ← / → | Select the previous / next note on the same track |
| | ↑ / ↓ | Selected notes a semitone (a scale step with key lock) |
| Re-pitch | A-G (fixed) | Give the target that pitch and move on |
| | ← / → | Move the target back / forward |
| | ↑ / ↓ | Last note a semitone (ignores key lock: for accidentals) |
| | Esc | Turn off |
| Note input | A-G (fixed) | Enter a note of that pitch |
| | Shift+A-G (fixed) | Stack a chord note on the note just entered |
| | ← / → | Cursor to the previous / next boundary |
| | ↑ / ↓, Shift+↑ / ↓ | Note just entered a semitone, an octave |
| | + = | Lengthen the note just entered |
| | Backspace | Undo |
| | Esc | Turn off |
| Step input | 1-8, 0 | New note length (1 whole · 2 half · 3 quarter · 4 eighth · 5 16th · 6 32nd · 7 12th · 8 24th), 0 rest. With the MIDI keyboard on and in staff note input |

BiNote shortcuts v2 (1.1.0): a third built-in keymap with keys aligned across the three views. From 1.1.0, a device that opens BiNote for the first time starts with it. Devices that already used BiNote are not switched; pick it in the Shortcuts window. It differs from BiNote default only here.

| Keys | Description |
|---|---|
| ← / → (nothing selected) | Move the edit position one grid step (piano roll; tab and staff as before) |
| Shift+← / → | Extend or shrink the selection from the position (all three views; staff adds the neighbour note) |
| Alt+Shift+← / → | Move selected notes one grid step (all three views) |
| Alt+, / Alt+. | Select the previous / next note on the same track (all three views; from the position if nothing is selected) |
| Esc | One layer at a time: input mode off → stop → clear selection → close the tab number pad |

With notes selected, plain ←→ still differ per view (piano roll moves notes, staff selects the neighbour, tab moves the cursor). These commands are also in BiNote default and MabiIcco compatible without keys, so you can assign just the ones you want.

All three keymaps (1.1.0): F2 renames the current track. Alt+digit (v of selected notes) works in the piano roll, tab and staff. MabiIcco compatible also has Space (play/pause), PageUp/PageDown (previous/next track), Alt+T, Alt+O, Ctrl+/, Ctrl+Shift+←→ (previous/next marker) and Ctrl+←→ (previous/next bar, alongside F4/F6). In the tab view Esc stops playback while playing. Bound keys never fall through to the browser's back navigation or menu, even when there is nothing to do. On Mac and iPad the windows and menus show ⌘ instead of Ctrl and ⌥ instead of Alt. On Korean keyboards the right Alt key is the Korean/English key, so press Alt combinations with the left Alt.

Keys changed in 1.1.5: Ctrl+Shift+S now runs **Save as** instead of Save as MabiIcco, which moved to Ctrl+Alt+Shift+S. In MabiIcco compatible, F3 now goes to the **song start** instead of the next match. To go back, open the Shortcuts window, press **+ key** on the **Save as mmi** row and press Ctrl+Shift+S, and do the same with F3 on the **Find next** row. Keys you set yourself and keymaps you made earlier do not change. Commands without a key (playback metronome, mute and solo for the current track, and so on) get a key the same way.

---

## 14. Using an iPad or phone

- **Panel beside** is the default for touch. In portrait on iPad (or a tall PC window), the screen is split top and bottom, and **Structure | MML** in the panel header picks which one you see. In MML, switch tracks from the track strip above the editor.
- Phone top bar (1.1.0): Menu, command search, undo and redo, play and stop, the current time, and a volume icon. Tap the volume icon and the master volume slider opens right away. Wider phones also show the **Export MML** button; when there is no room, it is in the menu (1.1.1). Back to start, Loop on/off, Draw loop, and the metronome, count-in and speed are in **Menu → Play**. On short screens such as a phone turned sideways, the bottom editor grows to half the height at most so it never covers the whole roll.
- To select notes, the Select tool is safest (it never adds or moves notes). To delete, use the **Eraser**.
- Long-press a track to open its menu (Move up, Move down, duplicate, move, Open in lower editor).
- Long-press an empty spot in the event rows to add a tempo or marker.
- Zoom and scroll the roll with two fingers.
- Turn on **MML keypad** (View → Input pads ▸) to type MML characters without the on-screen keyboard.
- Enter tab with the **Tab fret pad**.
- Safari and Chrome on iPad use the same engine (WebKit), so stored data may be cleared. Save .mme files to the Files app.
- On iPad and iPhone, home screen apps and Safari tabs have separate storage, so you need to add sound packs in each, and their autosaves do not show up in the other.
- MIDI keyboards cannot be used on iPad.
- BiNote installed on Android appears in the **Share** menu. Share MML@ text or a score or audio file from another app, and it opens right away in BiNote (see Opening BiNote in chapter 1).

### Minimum and recommended devices

These are the guidelines for using BiNote on iPad, iPhone and Android (1.1.5, not yet tested on devices).

| Device | Minimum | Recommended for large scores |
|---|---|---|
| iPad and iPhone | 4 GB memory, iPadOS or iOS 17 | 6 GB memory |
| Android | 6 GB memory, Android 11 | 8 GB memory |

- A large score is a song with many tracks and notes. If you often edit songs like that, use a device that meets the recommendation.
- BiNote still opens on devices below the minimum, with the same features. The screen may be slow, or the page may reload when memory runs out.
- A large sound pack and a long original recording open together use a lot of memory. If the page keeps reloading, remove one of them, and save the song you are working on as .mme.

---

## 15. Frequently asked questions

Where do I add tracks and scores?
Any of these works: the `+ Track` / `+ Score` buttons in the structure list, the `+` at the end of the track strip above the editor, **Add track below** in the track menu, or **Add track** / **Add score…** in the Song menu (chapter 3, Track panel).

It looks complicated. Where do I start?
Follow just the seven steps of [chapter 0, Quick guide](#0-quick-guide). Find other features when you need them in the [Quick links by task](#quick-links-by-task) table.

There is no sound.
Check the status bar to see whether a sound pack is added. If "Instruments not found in any sound pack" appears, add a pack that has that instrument. If another pack's sound is used first, change the order with ▲▼ in the sound pack list in Settings. On iPhone and iPad, also check the silent switch.

I get an error when I paste into the game.
Check the error and warning counts in the Export MML window, then find and fix the spots with Checks in the status bar. Also make sure each paste holds one MML@ text.

The preview sounds different from the game.
The preview plays with the sounds of the sound packs you added and BiNote's own playback. Depending on the pack and how instruments are mapped, it can sound different from the game. Check range folding (gray notes) and long notes whose sample runs out in the check results.

The character count keeps going over.
In the Song menu → Fit the character limit window, try Distribute chords → Split into score books, in that order (chapter 9). Tidy MML text does not reduce the in-game character count.

My work disappeared.
Look in File → Restore recent work. Work open in another tab shows as "Open in another tab" and opens as a copy.

- If **Not autosaved** shows in the status bar, autosave is not working, so save as .mme right away.
- On iPad and iPhone, autosaves of home screen apps and Safari tabs are not visible to each other.
- If the site address differs (for example a test address and the official address), storage differs too, and autosaves do not carry over.
- Save songs you want to keep as .mme.

Part of the screen changed to "Something went wrong while drawing this part of the screen".
Your song is unchanged and is autosaved right away. Press **Rebuild view**. If it keeps happening, please report it with the text copied by **Copy diagnostics** (chapter 16).

It says the project was saved by a newer BiNote and cannot be opened.
Reload the page to open it with the latest BiNote. Even a file from a newer version opens, with a notice, if it says "this version may read it" (chapter 11).

Characters became ? after saving as 3MLE.
Those characters are not in 3MLE's default encoding (CP949). Save as UTF-8 or change the name.

I get an error when opening in MabiIcco.
If some notes do not fit the MabiIcco grid (96 per quarter note), BiNote tells you when saving. Adjust those notes' lengths to fit the grid.

Tuplets drift in a song saved for MabiIcco.
MabiIcco counts a quarter note as 96 ticks, so tuplets that don't fit them, such as 5-, 7- or 9-tuplets, come a little earlier with every note.

- Saving again in MabiIcco also rewrites the lengths to the drifted values (`l36` → `l38`, and so on), and that text drifts in the game too.
- Triplets (`l12`, `l24`) are fine. 3MLE also counts a quarter note as 960 ticks, so such tuplets drift very slightly there too, and BiNote tells you when saving as 3MLE.
- Copy the text for the game from BiNote, and open files saved in MabiIcco in BiNote and fix them with **Find off-beat lengths**.

---

## 16. Reporting problems and translations

Use **Report a problem or translation** at the bottom of Settings, or open an [issue](https://github.com/EarlGreyPie/BiNote/issues/new/choose) in the repository.

- Press ? → **About BiNote** → **Copy diagnostics** to copy the version, build, browser, Labs features turned on, note and track counts, screen freezes with what was being done at the time, and recent errors. Paste it into your report (the diagnostics field of the bug report form). Song content is not included. If copying does not work, select the text shown in the window and copy it yourself.
- If you cannot attach diagnostics, it helps to include the version info (at the bottom of Settings: "BiNote v… · commit …") and your device and browser.
- If a song is needed, MML@ text or a short example is enough. Do not attach sound pack files.
- If a translation is wrong or awkward, choose "translation report". Telling us the official in-game term is especially helpful.

---

This is an unofficial, user-made tool and is not affiliated with Nexon or devCAT.
