<script lang="ts">
  import { rangeFill } from "@mmlce/ui/rangeFill";
  import { allocateMidiChannels, audibleTrackIds, isBasicSoundBank, programForPack, velocityForVolume, type InstrumentGains, type MidiRoute, type SoundPackInfo } from "@mmlce/audio/browser";
  import { scoreParts, staffKindOf, joinsPitches,
  velocityToVolume,
  bpmAt,
    add,
    clearPlayed,
    cmp,
    pendingItem,
    isPending,
    eq,
    sub,
    normalizeTempo,
    positionToSeconds,
    secondsToWhole,
    toFloat,
    History,
    planReverbStamp,
    maxChordsOf,
    charLimitAt,
    DEFAULT_PROFILE,
    songProfile,
    withPromise,
    planLegato,
    chainFadeEnd,
    mul,
    notesRange,
    pedalSpansText,
    type PedalResult,
    planLengthSet,
    commonSoundLength,
    type LengthSetMode,
    type LengthSetResult,
    type ArpResult,
    type SlidesResult,
    type BendResult,
    type GraceResult,
    type TrillResult,
    type GateResult,
    type LegatoResult,
    type LabResult,
    isSoloInstrument,
    barBeatAt,
    barsOfRange,
    barBounds,
    headsInBars,
    headsInSpan,
    chainsInBars,
    type BarRange,
    meterAt,
    pickupOf,
    keyAt,
    keyStartAt,
    fitNotesToKey,
    followsKey,
    keptPitches,
    inputKeyAt,
    barAt,
    chordTones,
    tempoClock,
    inBars,
    meterMap,
    meterGrid,
    measureStart,
    ZERO,
    isOutOfRange,
    rat,
    type TimeSigEvent,
    clipOverlaps,
    transposeNotes,
    instrumentsOf,
    changeVolumes,
    attenuateChordVolumes,
    tieChains,
    volumeSpan,
    quietestVolume,
    type VolumeChange,
    type AttenuationResult,
    DOUBLE,
    HALF,
    STANDARD_TUNING,
    trackInstrument,
    playedCount,
    playedOf,
    replaceSong,
    restoreSong,
    breakTimbreTies,
    madeOf,
    madeTracks,
    fuseSounds,
    guessArpeggioAround,
    soundPieces,
    type FusedSounds,
    restoreMade,
    sameNotes,
    type MadeRestore,
    type Note,
    type OttavaMark,
    type Rat,
    setRole,
    duoPlayBlock,
    duoPlays,
    type Command,
    type GameProfile,
    type Song,
    type TabTuning,
    type TempoEvent,
    type Track,
    structureMarkers,
    sectionMarkers,
    cutMarkers,
    PROFILES,
    usesTicks,
    retimed,
    memoText,
    shortestLength,
    gmDrumKey,
    gmDrumKeyOf,
    printBreakOf,
    type PrintBreak,
    LENGTH_FIT,
    heardOf,
  } from "@mmlce/core";
  import {
    encode3mle,
    isProjectFileName,
    looksLikeMmlAt,
    shareText,
    readMmlAt,
    PROJECT_EXTENSION,
    PROJECT_EXTENSIONS,
    projectFromObject,
    sameSongFile,
    ProjectError,
    writeMmi,
    type WriteMmiOptions,
    groupMmiPlayers,
    recommendedMmiGroups,
    writeProject,
    readProject,
    type FileDiagnostic,
    type ProjectSnapshot,
  } from "@mmlce/fileio";
  import { LOCALES, type MessageKey } from "@mmlce/i18n";
  import {
    addPlayer,
    addTrack,
    addTrackWithNotes,
    appendSong,
    planPasteAt,
    pasteSongAt,
    promiseGuard,
    type PasteAtOptions,
    type PasteTarget,
    compactResult,
    compactSong,
    deleteTime,
    deleteBars,
    lostOpenMemos,
    checkDeleteBars,
    barSpans,
    referenceShiftForDelete,
    referenceShiftForInsert,
    type ReferenceShiftPlan,
    distributeSong,
    insertTime,
    newSong,
    applyPlan,
    planMergeTracks,
    planMoveNotes,
    planVoiceByPitch,
    removeTrack,
    renamePlayer,
    renameTrack,
    setTrackColor,
    duplicateTrack,
    moveTrack,
    moveTrackToNewPlayer,
    blockedSplitBack,
    duplicateTrackToNewPlayer,
    shiftTrack,
    trackMoveBlock,
    setMeter,
    setPickup,
    removeMeter,
    setMarker,
    moveMarker,
    removeMarker,
    setMemo,
    setMemoDone,
    setMarkerMemo,
    setMarkerCut,
    setMarkerPause,
    setCheckMarkers,
    type SplitResult,
    clearMarkerCuts,
    moveMarkerCut,
    cutPlaces,
    setKeyAt,
    removeKeyAt,
    moveKey,
    setTempoAt,
    removeTempoAt,
    moveTempo,
    setTempos,
    changeTemposInSpans,
    changeTemposInSpansResult,
    changeTemposKeepTimeInSpansResult,
    tempoJumps,
    tempoToLengthsResult,
    tempoChangeTargetsInSpans,
    type TempoSpan,
    type TimeScaleFactor,
    rampTemposInSpans,
    rampTemposInSpansResult,
    breath,
    breathResult,
    changeTemposAt,
    removeSameTempos,
    removeSameTemposResult,
    fermata,
    fermataResult,
    barBeatSpans,
    convertTempoResult,
    type TempoRamp,
    type TempoChange,
    fillScoreTempo,
    keepScoreTempo,
    scoresMissingTempo,
    setPlayerInstrument,
    setPlayerTab,
    setTrackInstrument,
    setNotesAndAddTracks,
    applyMadeRestore,
    madeCommand,
    madeCommands,
    type MadeStep,
    restoreMadeCommand,
    adoptMadeCommand,
    setTracksNotesAddingTracks,
    setPlayerPack,
    setTrackPack,
    type ProgramForPack,
    type SoloSplit,
    setTrackClef,
    setTrackRole,
    setNoteMarks,
    setTracksNotes,
    setNotesAndKeys,
    applyCase,
    caseSong,
    instrumentSlots,
    shiftKeys,
    type CaseOptions,
    type CaseStats,
    type InstrumentCase,
    canWriteExactly,
    setTrackNotes,
    setTrackText,
    trackSource,
    keepTrackComments,
    deleteSpansTime,
    settleCommentMemos,
    linkCommentMemos,
    setTrackMemoText,
    commentMemoLocked,
    findOffgrid,
    songFixCommand,
    type SongFixHit,
    type SongFixPlan,
    fixOffgrid,
    type OffgridFix,
    type BookPlan,
    type BookProgress,
    type BookWay,
    type FewerBooks,
    gameChars,
    widestLimit,
    reviewFolds,
    applyFoldShifts,
    type FoldPhrase,
    faultRules,
    octaveCommand,
    octaveSong,
    planVoiceFix,
    planVoiceShift,
    songWithDrops,
    voiceDrops,
    voiceFixCommand,
    voiceShiftCommand,
    type OctaveOptions,
    type OctaveShift,
    type VoiceFixPlan,
    type VoiceShiftPlan,
    type VoicePlace,
    type BookFit,
    foldTempoRangeResult,
    songProfileChange,
    setSongProfile,
    gameCheckCount,
    gameChecks,
    type GameChecks,
    lastTextFrozen,
    restoreTuplets,
    restoreTupletsSong,
    gameMove,
    type GameMoveOptions,
    type GameMovePlan,
    gameCharCounts,
    trackLimits,
    ensembleSummary,
    setDuoPlay,
    scoreEnd,
    limitOf as slotLimitOf,
    paintByScore,
    paintScoreColors,
    paintSixTrackColors,
    scoreTone,
    setScoreTone,
    setScoreTones,
    SCORE_TONES,
    clearPrintBreaks,
    setPrintBreak,
    lengthFitCommand,
    lengthFitRecords,
  } from "@mmlce/mml";
  import { copyToSpansCommand, planCopyToSpans, type DrumGroup, type DrumLoop, type PhrasePlan, type SpanSource } from "@mmlce/mml";
  import { barBeat, mergeBars, mergeBarsResult, shiftBarLine, shiftBarLineResult, type BarLineResult } from "@mmlce/mml";
  import type { GhostNote } from "./lib/rollDraw";
  import type { MergeMarks } from "./lib/mergeReport";
  import type { FitPlanCompare, FitPlanMarks } from "./lib/fitPlanJob";
  import { mergeGhosts, mergeMarksOf, type MergeShown } from "./lib/mergeTechnique";
  import { AnalysisGate } from "./lib/analysisGate";
  import { analyzeSong, heaviestLevel, noteSpan, spanAt, textCursorAt, textTimeline, trackChecks } from "./lib/analysis";
  import { heldLossDb, noteEndFadeDb, trackSoundingInstrument, trackSoundingRange, type CanonicalOf } from "./lib/instrumentRange";
  import { emptyViewMemory, fromCurrentView, rememberView, type ViewPlace } from "./lib/viewCarry";
  import { freshSongView } from "./lib/songView";
  import type { TabAlign } from "./lib/tabAlign";
  import type { StaffTools } from "./lib/staffSelect";
  import { Engine, MASTER_MAX } from "./lib/engine";
  import { inEveryLocale, diag, i18n, instrumentLabel, instrumentName, LOCALE_LABELS, setLocale, t } from "./lib/i18n.svelte";
  import { openScore } from "./lib/load";
  import { confirmedSave } from "./lib/projectSave";
  import {
    asksSaveDialog,
    makeFilesFolder,
    needsTapToSave,
    sendsByShare,
    canAskSave,
    canOpenFile,
    loadSaveTarget,
    pickOpenFile,
    recallProjectFile,
    rememberProjectFile,
    saveFile,
    saveProject as saveProjectFile,
    type SaveData,
    type SavedFile,
  } from "./lib/saveTarget.svelte";
  import { importedName, saveBaseName } from "./lib/saveName";
  import { hasNoTitleBar, songLabel, windowTitle } from "./lib/windowTitle";
  import { restoreWorkFile, sameAutosave, type AutosaveState as WorkAutosave } from "./lib/workFile";
  import { flushAllEditors, searchEditor } from "./lib/MmlEditor.svelte";
  import ReferenceBar from "./lib/ReferenceBar.svelte";
  import Backup, { type BackupSource } from "./lib/Backup.svelte";
  import { ZIP_MIME } from "./lib/zipStore";
  import EnsembleBand from "./lib/EnsembleBand.svelte";
  import EnsembleDialog from "./lib/EnsembleDialog.svelte";
  import { ensembleLine, heardSong } from "./lib/ensembleText";
  import DriveDialog, { type DriveSong } from "./lib/DriveDialog.svelte";
  import DriveBackups from "./lib/DriveBackups.svelte";
  import DriveConflictDialog from "./lib/DriveConflictDialog.svelte";
  import DriveStatus, { driveStateText } from "./lib/DriveStatus.svelte";
  import { deviceName, driveAutoActive, driveAutoPrefs, driveAutoShown, offerDriveAuto, setDriveAuto } from "./lib/driveAutoPrefs.svelte";
  import { clearDriveBackups, dropDriveBackup, readDriveBackup, type DriveBackup } from "./lib/driveBackups";
  import { driveLinkOf, dropDriveLink } from "./lib/driveLinks";
  import { driveLogin as driveLoginState } from "./lib/driveLogin";
  import { songPrint } from "./lib/songPrint";
  import type { LocalSong, ReadSong, SyncNote } from "./lib/driveSync";
  import type { DriveAuto } from "./lib/driveSyncRun.svelte";
  import { driveRows, driveTurn, localPrint, NewerSong } from "./lib/driveSyncStore";
  import { driveLoginUrl, driveReturn, withoutDriveReturn } from "./lib/driveReturn";
  import ShareDialog from "./lib/ShareDialog.svelte";
  import SharedSongDialog from "./lib/SharedSongDialog.svelte";
  import { isTouchWebKit } from "./lib/audioHealth";
  import { currentIsBeta } from "./lib/labsStart";
  import { keyInHash } from "./lib/bsKey";
  import { hideScriptor, restoreScriptorKey, scriptorOn, takeScriptorKey, watchScriptorKey } from "./lib/scriptorGate.svelte";
  import { hasShareLink, readShareLink, shareBase, type SharedLink } from "./lib/shareLink";
  import { SHARE_TEST_ON } from "./lib/shareLimits";
  import StemExportDialog from "./lib/StemExportDialog.svelte";
  import StemJobRows from "./lib/StemJobRows.svelte";
  import { StemExport, type StemEnd, type StemFile } from "./lib/stemExport.svelte";
  import { canStem, planStems, type StemLabels, type StemUnit } from "./lib/stemPlan";
  import { stemTooBig } from "./lib/stemLimits";
  import { safeNamePart } from "./lib/entryNames";
  import ReferenceCutDialog from "./lib/ReferenceCutDialog.svelte";
  import { CutSession, probeSeconds } from "./lib/referenceCutSession.svelte";
  import { readCutListFromBlob, bakedOffset, matchesSource, type CutPlan } from "./lib/referenceCut";
  import { referenceCutLimits } from "./lib/referenceCutLimits";
  import { referenceBarMarks } from "./lib/referenceCutBars";
  import ReferenceSavedBar from "./lib/ReferenceSavedBar.svelte";
  import { savedReferenceHint, signedMs } from "./lib/referenceSaved";
  import { defaultTargets, sourceKeys, type LoopSpan } from "./lib/loopTranscribe";
  import { clipKeepsReference, clipSeconds, planClipFit } from "./lib/bsClipFit";
  import TapBar from "./lib/TapBar.svelte";
  import TapEntryBar from "./lib/TapEntryBar.svelte";
  import TapPad from "./lib/TapPad.svelte";
  import RepitchRow from "./lib/RepitchRow.svelte";
  import { TapEntry, type TapGhost } from "./lib/tapEntryState.svelte";
  import { percussionTrack, TAP_KEYS } from "./lib/tapEntry";
  import { scopeCommandOf } from "./lib/activeKeys.svelte";
  import { RepitchSession } from "./lib/repitchSession.svelte";
  import ReferenceVideo from "./lib/ReferenceVideo.svelte";
  import { cutVideoSources, isVideoFile } from "./lib/referenceVideo";
  import RecordBar from "./lib/RecordBar.svelte";
  import { MidiRecorder, quantizeTake, RecordFlow, withoutPedal, sameTake, type RecordJob, type RecordStatus, type TakeCapture, type TakeKey, type TakeNote } from "./lib/midiRecord";
  import { barLabel } from "./lib/record/barLabel";
  import { recordBand, type RecordBand } from "./lib/record/bands";
  import { planPunch, PunchPreview, type PunchPlan } from "./lib/record/punch";
  import RecordTakesRow from "./lib/record/RecordTakesRow.svelte";
  import TakeBarsDialog from "./lib/record/TakeBarsDialog.svelte";
  import { hoverGhosts, pickLabel, plainGroup, takeSummary, takeText } from "./lib/record/summary";
  import { barRange, BASE, covers, groupAt, isPicked, type RecordTakeGroup } from "./lib/record/takes";
  import { fittingTakes, RecordTakes } from "./lib/record/takesState.svelte";
  import { assignTake, liveTarget, planChanges, recordTarget, takeGhosts, type RecordGhost, type RecordMode, type RecordOverflow, type RecordPedal, type RecordTarget } from "./lib/recordPlan";
  import { alignBarTempo, attackStarts, boundToSong, barStart, nearestBar, nearestBeat, offIntervals, onsetNear, pairBarTempo, previousBar, snapTaps, tapMarks, tapTempos, type BarDragMode, type TapReview, type TapUnit, type TempoPlan } from "./lib/tempoSync";
  import SongChecks from "./lib/SongChecks.svelte";
  import TrackPane from "./lib/TrackPane.svelte";
  import GameChip from "./lib/GameChip.svelte";
  import GameNotice from "./lib/GameNotice.svelte";
  import { GAME_KINDS, gameKind, gameName, gameShort } from "./lib/gameLook";
  import type { TrackActions } from "./lib/trackActions";
  import type { Peaks } from "./lib/waveform";
  import { noteClipboard } from "./lib/noteClipboard.svelte";
  import { APPEARANCE_STORAGE, LIGHT_BACKGROUNDS, OTHER_TONES, applyAppearance, paletteThemeOf, parseAppearance, sharedOtherTone, themeKeyOf, withOtherTone, type Appearance, type OtherTone, type ToneView } from "./lib/appearance";
  import { uiScaleNow } from "./lib/uiScaleNow.svelte";
  import VideoBar from "./lib/VideoBar.svelte";
  import VideoBarsBar from "./lib/VideoBarsBar.svelte";
  import { pickBarStarts } from "./lib/videoBars";
  import { scanVideo } from "./lib/videoScan";
  import { MidiKeys } from "./lib/midiKeys.svelte";
  import { loadStored, parseJson, saveStored } from "./lib/persist";
  import { flushSync, tick, untrack } from "svelte";
  import { speedPickAllows } from "./lib/videoSpeed";
  import { repitchTakesMidi, toggledTabView, viewAllows, viewTakesNoteInput, viewTakesRecording, type ViewMode } from "./lib/viewRules";
  import { clock } from "./lib/time";
  import { forgetPack, loadPacks, savePack, savePackOrder } from "./lib/packStore";
  import { BASIC_SOUND_LABEL, BASIC_SOUND_VERSION, basicPref, basicSoundMB, downloadBasic, forgetBasic, loadBasic, saveBasic, setBasicPref } from "./lib/basicSound";
  import { fileAccept, hasExtension } from "./lib/fileAccept";
  import { DragDepth, draggingFiles, draggingText, launchedFiles, launchQueueOf, planIncoming } from "./lib/fileDrop";
  import { isShareLaunch, takeShared, withoutShareQuery } from "./lib/shareInbox";
  import { AutosaveClock, AutosaveQueue, AutosaveTracker, BIG_SONG_NOTES, noteSave, SAVE_HEALTHY, saveTrouble, STAFF_SAVE_WAIT_MS, type SaveHealth } from "./lib/autosave";
  import { clearOpenWork, markOpenWork, openWorksLeft, resumeOffer, type ResumeOffer } from "./lib/openWork";
  import { booksJob, soundMapJob, gpJob, splitJob, wavJob } from "./lib/jobs";
  import { BookWaysView, type WaysInput } from "./lib/bookWaysView.svelte";
  import { errorLog, errorText, watchUncaught } from "./lib/diagnostics";
  import { setSongSize, sizeOf, stallLog, watchStalls } from "./lib/stalls";
  import ViewGuard from "./lib/ViewGuard.svelte";
  import NoteList from "./lib/NoteList.svelte";
  import Inspector from "./lib/Inspector.svelte";
  import InspectorScope from "./lib/InspectorScope.svelte";
  import InspectorSong from "./lib/InspectorSong.svelte";
  import { sameInstrumentIds, scopeGroup, scoreScope, SONG_SCOPE, type PaneScope } from "./lib/paneScope";
  import VolumeScopeSheet from "./lib/VolumeScopeSheet.svelte";
  import { songSummary } from "./lib/songSummary";
  import { keyOptionLabel } from "./lib/keyLabel";
  import { keyToOffer, suggestKeyFor } from "./lib/keySuggest";
  import { keySuggestPrefs } from "./lib/keySuggestPrefs.svelte";
  import SidePane from "./lib/SidePane.svelte";
  import StructureList from "./lib/StructureList.svelte";
  import SongMinimap from "./lib/SongMinimap.svelte";
  import { minimapShape } from "./lib/songMinimap";
  import { minimapOn, toggleMinimap } from "./lib/minimapPrefs.svelte";
  import { chordPick, chordRowOn, createChordRow, setChordRow } from "./lib/chordRow.svelte";
  import { noteSymbolsOn, setNoteSymbols } from "./lib/noteSymbols.svelte";
  import { drumNamesOn, drumNamesPref, setDrumNames, setDrumNamesShort } from "./lib/drumNames.svelte";
  import { drumStaffOn, setDrumStaff } from "./lib/drumStaff.svelte";
  import { planOttava, planRename, type NoteMarkChange } from "./lib/staffMarks";
  import { partPrefs, setPartPref, type PartPref, keyNamesOn, setKeyNames, staffStyle } from "./lib/staffStyle.svelte";
  import { trackWriting, withAllDrums } from "./lib/staffRows";
  import type { ChordLabel } from "./lib/chordRow";
  import type { ReharmOutcome } from "./lib/reharmEdit";
  import ReharmPopup from "./lib/ReharmPopup.svelte";
  import ChordRowPopups from "./lib/ChordRowPopups.svelte";
  import VoiceTip from "./lib/VoiceTip.svelte";
  import MenuTip from "./lib/MenuTip.svelte";
  import { voiceMarksOf, type VoiceEdits } from "./lib/voiceMarks";
  import { barBeatCell, bottomFoldChange, bottomFoldedOf, clampPaneWidth, FOLD_STEPS, foldedSteps, isLowShell, LEFT_WIDTH, loadShellPrefs, RIGHT_WIDTH, saveShellPrefs, shellPlan, type BottomTab, type ShellPrefs } from "./lib/shellLayout";
  import { adoptStashedWorks, forgetWork, listWorks, loadWork, newWorkId, saveWork, stashWork, type WorkRecord, type WorkSaveResult, type WorkSummary } from "./lib/workStore";
  import { WorkLocks } from "./lib/workLock";
  import { formatBytes, freeBytes } from "./lib/storageSpace";
  import { editorStateKey, keptFields, parseEditorState, projectWriteOptions, withTrackView, type EditorState, type KeptFields, type ReferenceFit, type TrackViewState, type VideoFit, keepOpenMedia, keptFit, pitchFields, referenceFitOf, videoFitOf, withVideoFit } from "./lib/projectEditor";
  import StartScreen from "./lib/StartScreen.svelte";
  import { openExtensions } from "./lib/startScreen";
  import { GP_MAX_BYTES, isGpFileName } from "./lib/gpFiles";
  import { gpOpened } from "./lib/gpOpen";
  import RecoverDialog from "./lib/RecoverDialog.svelte";
  import NoteInfo from "./lib/NoteInfo.svelte";

  const SCORE_EXTENSIONS = [...PROJECT_EXTENSIONS, ".mml", ".mmi", ".txt", ".mid", ".midi"];
  /** 고르기 창 목록: MusicXML도 (시작 화면 "불러올 수 있는 것"과 맞게) */
  const openScoreExtensions = openExtensions(SCORE_EXTENSIONS);
  const SCORE_FILES = openScoreExtensions.join(",");
  const PACK_FILES = ".dls,.sf2,.sf3";
  import Menu, { type MenuAction, type MenuItem, type MenuSub } from "./lib/Menu.svelte";
  import CommandPalette from "@mmlce/ui/CommandPalette.svelte";
  import type { CommandEntry } from "@mmlce/ui/commandSearch";
  import { menuCommands } from "./lib/commandFind";
  import FirstSteps from "./lib/FirstSteps.svelte";
  import GuideBar from "./lib/guide/GuideBar.svelte";
  import GuideFrame from "./lib/guide/GuideFrame.svelte";
  import { back as guideBack, brokenNeed, check as guideCheck, corePart, currentStep, goTo as guideGoTo, isDone, moreParts, next as guideNextStep, partOf, progressKey, startPart, stepNumber, topicStatus } from "./lib/guide/engine";
  import { BASICS_TOPICS, EXAMPLE_TOPICS, GUIDE_TOPICS, guideTopic } from "./lib/guide/topics";
  import { BASICS_TOUCH_TOPIC } from "./lib/guide/topics/basicsTouch";
  import { BASICS_COMMANDS } from "./lib/guide/topics/basics";
  import { techniquesOf } from "./lib/guide/techniques";
  import { loadGuideState, saveGuideState, type GuideState } from "./lib/guide/progress";
  import type { GuideActionId } from "./lib/guide/actions";
  import type { GuideFacts, RecordSummary } from "./lib/guide/types";
  import ModelBand from "./lib/ModelBand.svelte";
  import { boundIn, guideKeys, keyParams } from "./lib/guide/keys";
  import { EXAMPLES, localizeExample, practiceOf, readExample, setFirstStepsClosed, type ExampleId } from "./lib/examples";
  import { buildMenu, GROUP_LABELS, MENU_LAYOUT, type MenuGroupId, type MenuSlot, type SlotFill } from "./lib/menuLayout";
  import MmlKeyPad from "./lib/MmlKeyPad.svelte";
  import MasterVolume from "./lib/MasterVolume.svelte";
  import AddScoreDialog from "./lib/AddScoreDialog.svelte";
  import AddTrackFullDialog from "./lib/AddTrackFullDialog.svelte";
  import { addTrackPlan, type AddTrackPlan } from "./lib/addTrackPlan";
  import MmiExportDialog from "./lib/MmiExportDialog.svelte";
  import MmiImportDialog from "./lib/MmiImportDialog.svelte";
  import { mmiPrefs } from "./lib/mmiPrefs.svelte";
  import SongInfoDialog from "./lib/SongInfoDialog.svelte";
  import { setSongInfo, songInfoOf, type SongInfo } from "./lib/songInfo";
  import HelpPopover from "./lib/HelpPopover.svelte";
  import Icon from "./lib/Icon.svelte";
  import MeterDialog, { type PickupChoice } from "./lib/MeterDialog.svelte";
  import { nextTrackName } from "./lib/trackName";
  import TupletDialog from "./lib/TupletDialog.svelte";
  import { newlyReprintedOutOfRange, newOutOfRangeTrack, newUnwritable, newUnwritableTrack } from "./lib/writable";
  import { fitGridDivision, gridDivisions, isGridDivision, stepGrid, tupletFits, tupletGrid, tupletName, withLengths, type Tuplet } from "./lib/tuplet";
  import { setTuplet, tupletPrefs } from "./lib/tupletPrefs.svelte";
  import { fretPadPrefs } from "./lib/fretPadPrefs.svelte";
  import EventDialog from "./lib/EventDialog.svelte";
  import type { EventChanges } from "./lib/eventChanges";
  import TempoChangeDialog, { type TempoTarget } from "./lib/TempoChangeDialog.svelte";
  import TempoRampDialog, { type TempoRampPreview } from "./lib/TempoRampDialog.svelte";
  import TempoListPanel from "./lib/TempoListPanel.svelte";
  import MarkerListPanel from "./lib/MarkerListPanel.svelte";
  import SectionCopyDialog, { type SectionCopyPreview } from "./lib/SectionCopyDialog.svelte";
  import { planSectionCopy, sectionCopyCommand, type SectionCopyOptions } from "./lib/sectionCopy";
  import VersionsDialog from "./lib/VersionsDialog.svelte";
  import TemplatesDialog from "./lib/TemplatesDialog.svelte";
  import { compareVersions, planTakeTrack, type VersionDiff } from "./lib/versionCompare";
  import LengthFitDialog, { type LengthFitApply } from "./lib/LengthFitDialog.svelte";
  import { lengthFitMade, parseLengthFitMade, type LengthFitMade, type LengthFitStart } from "./lib/lengthFit";
  import { AUTO_TASKS, type AutoTask } from "./lib/autoVersion";
  import { autoVersionPrefs } from "./lib/autoVersionPrefs.svelte";
  import { addSnapshot, keepAuto, removeAutos, removeSnapshot, SNAPSHOT_NAMED_MAX, renameSnapshot, restoredSong, snapshotName } from "./lib/snapshots";
  import {
    addTrackFromTemplate,
    builtInTemplates,
    loadTemplates,
    readStoredTemplate,
    songFromTemplate,
    songTemplateOf,
    storeTemplates,
    TEMPLATE_MAX,
    templateFileName,
    templateId,
    templateText,
    trackTemplateOf,
    type StoredTemplate,
    type Template,
    type TemplateKind,
  } from "./lib/templates";
  import FermataDialog, { type FermataPreview, type StretchKind } from "./lib/FermataDialog.svelte";
  import type { RampTarget } from "./lib/BarTargetRow.svelte";
  import TempoSnapDialog, { type TempoSnapPreview, type TempoSnapSettings } from "./lib/TempoSnapDialog.svelte";
  import InstrumentKeyDialog from "./lib/InstrumentKeyDialog.svelte";
  import PrintDialog from "./lib/PrintDialog.svelte";
  import TimeScaleDialog from "./lib/TimeScaleDialog.svelte";
  import TempoFitDialog, { type TempoFitPreview } from "./lib/TempoFitDialog.svelte";
  import { barDrifts, driftBeyond, firstDriftBars, offsetDrift, tempoFitView, type BarDrift, type FitSource, type FitUnit } from "./lib/tempoFit";
  import { tempoGapText } from "./lib/tempoGap";
  import type { VolumeFit } from "./lib/volumeFit";
  import { stringPlayable } from "./lib/tabFit";
  import { timeScaleDoneText, timeScaleView, type TimeScaleView } from "./lib/timeScaleView";
  import { movedSpot, restoredSpot, type ViewSpot } from "./lib/viewSpot";
  import TempoLengthDialog, { type TempoLengthPreview, type TempoLengthSettings } from "./lib/TempoLengthDialog.svelte";
  import { respaceAnchors } from "./lib/tempoLength";
  import { applyTempoPlan, maxOnsetShift, snapTemposToOnsets, tidyTempos } from "./lib/tempoSnap";
  import OffgridDialog from "./lib/OffgridDialog.svelte";
  import RestoreTupletsDialog from "./lib/RestoreTupletsDialog.svelte";
  import GameMoveDialog, { type GameMoveHow } from "./lib/GameMoveDialog.svelte";
  import FoldReviewDialog from "./lib/FoldReviewDialog.svelte";
  import FastRunDialog, { type VoiceFixChoice, type VoiceShiftChoice, type VoiceShiftPick } from "./lib/FastRunDialog.svelte";
  import SongFixDialog from "./lib/SongFixDialog.svelte";
  import { raiseFloat } from "./lib/floatWindow";
  import SettingsDialog from "./lib/SettingsDialog.svelte";
  import SettingsFile, { hasSettingsBackup } from "./lib/SettingsFile.svelte";
  import { levelClass } from "./lib/levelClass";
  import StatusBar, { type StatusPanel } from "./lib/StatusBar.svelte";
  import ListenMixPanel from "./lib/ListenMixPanel.svelte";
  import MixerTab from "./lib/MixerTab.svelte";
  import { listenDbMap, moveToV, withListenDb } from "./lib/listenMix";
  import { megabytes, packTooBig, soundPackLimitNow } from "./lib/soundPackLimits";
  import { copyListenVoice, isMidiVoice, keepListenVoices, listenVoiceGroups, listenVoiceMap, listenVoiceState, midiVoices, packVoice, withListenVoice, type ListenVoice, type ListenVoiceFieldOf, type ListenVoices, type MidiVoiceField, type TrackVoice } from "./lib/listenVoice";
  import Toolbar, { type RollLayer } from "./lib/Toolbar.svelte";
  import { coarsePointer, mmlPad } from "./lib/mmlPad.svelte";
  import { composing } from "./lib/ime";
  import AskDialog from "./lib/AskDialog.svelte";
  import ToastHost from "./lib/ToastHost.svelte";
  import { ask, asks, askText, type AskOptions } from "./lib/ask.svelte";
  import { dismissToast, toast, toasts, type Toast } from "./lib/toast.svelte";
  import { parseTabPad, TAB_PAD_KEY } from "./lib/tabPad";
  import { FOLLOW_CURSOR_KEY, parseFollowCursor } from "./lib/tabFollow";
  import InstrumentPicker from "./lib/InstrumentPicker.svelte";
  import { heardVoice, packState, provideInstrumentPick, shortPackName, type InstrumentTarget, type PickAnchor } from "./lib/instrumentPick";
  import VoiceDialog, { parseVoicePrefs, VOICE_STORAGE, type VoiceMode, type VoiceOptions, type VoicePreview } from "./lib/VoiceDialog.svelte";
  import RetuneDialog, { type RetuneCheck } from "./lib/RetuneDialog.svelte";
  import { retuneCommand, retuneKeepingTab } from "./lib/retune";
  import { shiftMs, shiftVideoOffset, stepHistory, withReferenceShift } from "./lib/referenceShift";
  import TransposeDialog, { type TransposeCheck, type TransposeScope } from "./lib/TransposeDialog.svelte";
  import SnapDialog from "./lib/SnapDialog.svelte";
  import LengthSetDialog from "./lib/LengthSetDialog.svelte";
  import LegatoDialog from "./lib/LegatoDialog.svelte";
  import { legatoAcross, legatoListenRange, legatoMaxGap, LEGATO_GAP_KEY, parseLegatoGap, parseLegatoMade, type LegatoGap, type LegatoMade, type LegatoScope } from "./lib/legatoOptions";
  import AccompDialog from "./lib/AccompDialog.svelte";
  import ChordStartDialog from "./lib/ChordStartDialog.svelte";
  import SimilarSpansPanel from "./lib/SimilarSpansPanel.svelte";
  import PhrasePanel from "./lib/PhrasePanel.svelte";
  import DrumPatternPanel from "./lib/DrumPatternPanel.svelte";
  import PhraseSaveDialog from "./lib/PhraseSaveDialog.svelte";
  import { addPhrase, loadPhrases, looksLikePhrase, mergePhrases, phraseFileName, readPhraseFile, type StoredPhrase } from "./lib/phrases";
  import { phraseShelf } from "./lib/phrases.svelte";
  import SimilarSpansStrip from "./lib/SimilarSpansStrip.svelte";
  import { sourceFrom, type SpanMarks, type SpanRow } from "./lib/similarSpans";
  import SectionOrderDialog, { type OrderListen } from "./lib/SectionOrderDialog.svelte";
  import { reopenOrder, type OrderState } from "./lib/sectionOrder";
  import { reopenStart, startRecordOf, type StartReopen } from "./lib/chordStart";
  import { ACCOMP_SCOPES, accompMadeOptions, parseAccompMade, type AccompMade, type AccompScope, type AccompTarget } from "./lib/accompOptions";
  import PedalDialog from "./lib/PedalDialog.svelte";
  import { PEDAL_SCOPES, parsePedalMade, type PedalChoice, type PedalScope, type PedalTarget } from "./lib/pedalOptions";
  import { planSnap, type SnapOptions } from "./lib/snapGrid";
  import PickNotesDialog, { type PickScope } from "./lib/PickNotesDialog.svelte";
  import { candidatesOf, pickNotes, type PickRule } from "./lib/notePick";
  import BarSelection, { barsText, type BarTarget } from "./lib/BarSelection.svelte";
  import VolumeDialog, { isVolumeSpan, type VolumeCheck, type VolumeSpan, type VolumeWhere } from "./lib/VolumeDialog.svelte";
  import { typedAccidental } from "./lib/keyTyping";
  import KeyFitDialog, { type KeyFitCheck } from "./lib/KeyFitDialog.svelte";
  import KeyModeDialog, { type KeyModeCheck } from "./lib/KeyModeDialog.svelte";
  import { isFixedTrack, keyModeEnd, keyModeSegments, keyModeTargets, keyModeWarnings, planKeyMode, type KeyModeOptions, type KeyModeSegment } from "./lib/keyMode";
  import DeleteBarsDialog from "./lib/DeleteBarsDialog.svelte";
  import BarLineDialog, { type BarLineOp, type BarLinePreview } from "./lib/BarLineDialog.svelte";
  import ChordAttenuationDialog, { type ChordAttCheck } from "./lib/ChordAttenuationDialog.svelte";
  import { attenuationOptions, loadChordAttPrefs, saveChordAttPrefs, type ChordAttPrefs } from "./lib/chordAttPrefs";
  import ArpeggioDialog from "./lib/ArpeggioDialog.svelte";
  import { tabStringsOf } from "./lib/tabMarks";
  import SlideDialog from "./lib/SlideDialog.svelte";
  import GraceDialog from "./lib/GraceDialog.svelte";
  import TrillDialog from "./lib/TrillDialog.svelte";
  import GateDialog from "./lib/GateDialog.svelte";
  import BendDialog from "./lib/BendDialog.svelte";
  import MadeRestoreDialog from "./lib/MadeRestoreDialog.svelte";
  import LabNoteDialog from "./lib/LabNoteDialog.svelte";
  import ReverbDialog from "./lib/ReverbDialog.svelte";
  import LoudnessCompareDialog from "./lib/LoudnessCompareDialog.svelte";
  import RollRecordDialog, { type RollRecordPhase, type RollRecordScene, type RollRecordSettings } from "./lib/RollRecordDialog.svelte";
  import { bodyPosition, DEFAULT_LOOK, parseSceneLook, prepareBackdrop, sceneCover, sceneFit, type BackdropProblem, type RecordSceneFit, type SceneImage, type SceneLook, type SceneVizInput } from "./lib/recordScene";
  import { dropBackdrop, getBackdrop, putBackdrop } from "./lib/backdropStore";
  import {
    barsSpan,
    fadesReference,
    pickRecordFormat,
    RECORD_LEAD,
    RECORD_REFERENCE_FADE,
    songBars,
    songUntil,
    recordFileName,
    recordPhase,
    recordSeconds,
    recordSize,
    recordSpan,
    RollRecorder,
    rollRecordShown as canShowRollRecord,
    touchRecordTrial,
    TOUCH_RECORD_MAX_SECONDS,
    StallWatch,
    type RecordMarks,
  } from "./lib/rollRecord";
  import MemoPanel from "./lib/MemoPanel.svelte";
  import MemoEditDialog from "./lib/MemoEditDialog.svelte";
  import { memoWhere } from "./lib/memos";
  import { modalOpen } from "./lib/modalOpen";
  import type { ReferencePower } from "./lib/loudnessCompare";
  import { fitGuide, guideOnsets } from "./lib/loudnessGuide";
  import { holdVolumeLane, volumeLane } from "./lib/volumeLane.svelte";
  import { HOP_SECONDS, type AlignFeatures } from "./lib/tempoAlign";
  import { reverbPrefs, stampTail } from "./lib/reverbPrefs.svelte";
  import { FADE_DB, fadeOn, gameChoiceOn, LAB_FEATURES, labs, liveEditOn, newSongProfile, DRIVE_ON, PASTE_AT_ON, PC_GAME_ON, setImportGame, setLabs, tempoFoldOn } from "./lib/labs.svelte";
  /** 고른 음을 바꾸는 창(LabNoteDialog)으로 여는 손질: 고스트 노트·하모닉스 */
  type NoteLabId = "ghost" | "harmonic";
  import { syncRecheckHint } from "./lib/tapCalibration";
  import { foldDoneText, foldFailedText, foldOffer, foldPlan, maxShiftMoved, planOutOfRange } from "./lib/tempoFold";
  import type { EnsembleNotice, TempoFoldResult } from "@mmlce/mml";
  import { Playback, type RecordRun } from "./lib/playback.svelte";
  import { CUSTOM_TUNING, scoreTuningOf, stringsLabel, TUNINGS, tuningStrings, type ScoreTuning, type TuningName } from "./lib/tunings";
  import CustomTuningDialog from "./lib/CustomTuningDialog.svelte";
  import PianoRoll from "./lib/PianoRoll.svelte";
  import TabView from "./lib/TabView.svelte";
  import StaffView from "./lib/StaffView.svelte";
  import type { NoteEditor } from "./lib/noteEditor";
  import { KEY_SIDE_LABEL, ROLL_HABITS, WHEEL_LABEL } from "./lib/rollHabit";
  import { rollHabit, setRollKeySide, setRollWheel } from "./lib/rollHabit.svelte";
  import KeymapDialog from "./lib/KeymapDialog.svelte";
  import AboutDialog from "./lib/AboutDialog.svelte";
  import ReleaseNotesDialog from "./lib/ReleaseNotesDialog.svelte";
  import FitDialog from "./lib/FitDialog.svelte";
  import type { TrimMarks } from "./lib/trimPlan";
  import { joinBooks } from "./lib/bookJoin";
  import { afterCutsRemoved, bookMarks, fixedAfterDelete, fixedAfterInsert, staleMarks, withFixed, type BookMark, type CutStep, type FitTab } from "./lib/splitView";
  import { setSplitPreview, setSplitSpread, setSplitThorough, splitPrefs } from "./lib/splitPrefs.svelte";
  import { lowRate, mapColumns } from "./lib/soundMap";
  import { wholeToSecondsFn } from "./lib/waveform";
  import { SoundMap, type MapLayer } from "./lib/soundMapDraw";
  import { clampPitch, NO_PITCH, pitchShift, type ReferencePitch } from "./lib/referencePitch";
  import { playPrefs, setKeepPitch, setPlayCountIn, setPlayMetronome, setPlaySpeed } from "./lib/playPrefs.svelte";
  import { PLAY_SPEEDS } from "./lib/playSpeed";
  import LooseLengthDialog from "./lib/LooseLengthDialog.svelte";
  import LooseNotice, { type LoosePlace } from "./lib/LooseNotice.svelte";
  import type { ExportResume } from "./lib/output";
  import { editLimit, looseCounts, sumOf, type LooseResume } from "./lib/looseLength";
  import { appendedIds, noVolumePlan, replacedIds } from "./lib/noVolume";
  import { looseView } from "./lib/looseView.svelte";
  import { duoBlockText, partTags } from "./lib/duoPlay";
  import OutputPanel from "./lib/OutputPanel.svelte";
  import OptimizePreview from "./lib/OptimizePreview.svelte";
  import { outputRows, previewRows, tempoAdvice, type TempoAdvice } from "./lib/output";
  import { brokenRewrittenTracks, changedTrackIds, tempoConvertFailedText, tempoConvertPlan, type TempoConvertOutcome } from "./lib/tempoConvert";
  import { INPUT_LABEL, STACK_LABEL } from "./lib/staffInput";
  import { stepLengthOf, notesEnd, placeChord, previousVolume, stackNote } from "./lib/midiInput";
  import { fillEditorTracks, oldestEditor, parseEditorCount, parseEditorMax, swapIntoEditors } from "./lib/editors";
  import { keepShownColors, melodyTrackIds, peakPolyphony, scoreGroups, soundingAt, toneColor, trackColors, type ColorScheme } from "./lib/scores";
  import { pasteChoices } from "./lib/pasteOptions";
  import { songTitle } from "./lib/pasteTitle";
  import PasteDialog from "./lib/PasteDialog.svelte";
  import PasteAtDialog from "./lib/PasteAtDialog.svelte";
  import BarMenu from "./lib/BarMenu.svelte";
  import MidiDialog from "./lib/MidiDialog.svelte";
  import LossList from "./lib/LossList.svelte";
  import type { AccompChord, InstrumentRef, LossItem, MadeRecord, Tension } from "@mmlce/core";
  import TranscribeDialog from "./lib/TranscribeDialog.svelte";
  import { pcEnvironmentNow, type ScriptorNotice } from "./lib/basicScriptor";
  import { analyzeMidi, decodeXml, isZip, looksLikeMusicXml, playedKeyPitch, readMusicXml, readMxl, readSmf, SmfError, songToMusicXml, songToSmfReport, writeSmf, type BsClip, type GpReport, type MidiAnalysis, type MusicXmlReport } from "@mmlce/midi";
  import {
    allowedWhileTyping,
    commandFor,
    COMMANDS,
    scopedCommand,
    GRID_DIVISIONS,
    isLeakKey,
    keyLabel,
    keyName,
    keysIn,
    shownKeys,
    resolve,
    volumeForDigit,
    type CommandId,
    type KeyScope,
  } from "./lib/keymap";
  import { stepInstrument } from "./lib/instrumentStep";
  import { barSounds, planVolumeStep, tracksBarSounds, tracksVolumeSpan, volumeSpanText, type BarVolumeStepper, type VolumeStepOutcome, type VolumeStepper, type VolumeStepScope } from "./lib/trackVolumeStep";
  import { activeKeys } from "./lib/activeKeys.svelte";
  import { penMode } from "./lib/penMode.svelte";
  import { neighborNote } from "./lib/staffSelect";
  import { isApplePlatform } from "./lib/applePlatform";
  import { requestRename } from "./lib/renameSignal.svelte";
  /** 맥·아이패드: 단축키를 ⌘·⌥ 로 적는다 */
  const applePlatform = isApplePlatform();
  import { freshInstall } from "./lib/freshInstall";
  import { activeSettings, activeUser, loadStore, newKeymapId, select as selectKeymap, type KeymapStore } from "./lib/keymapStore";
  import { nextBarStart, prevBarStart, songEnd } from "./lib/editNav";
  import { spanOf } from "./lib/multiTrack";
  import { canListenAll, listenAllTracks, type ListenAll } from "./lib/listenAll";
  import { applyUpdate, checkSpace, checkStorage, pwa, requestPersistentStorage } from "./lib/pwa.svelte";
  import { isBetaVersion } from "./lib/appName";
  import { BASIC_SCRIPTOR_URL, guideUrl } from "./lib/links";
  import MidiOutDialog, { type MidiOutRow } from "./lib/MidiOutDialog.svelte";
  import { midiOut } from "./lib/midiOut.svelte";
  import { clampRollShare, maxRollShare, paneMinHeight, ROLL_SHARE_MAX, ROLL_SHARE_MIN } from "./lib/paneSplit";
  import { meterEditAt } from "./lib/meterTarget";
  import { pausePlace, placeBarStart, placeOrStart } from "./lib/place";
  import { firstLevel, nextLevel, scopeIds, scopeOf, type ScopeLevel, type ScopeTrack } from "./lib/selectScope";
  import { lengthLoss, pitchText, positionText } from "./lib/noteInfo";
  import { dotFactor, toggleDot } from "./lib/dotLength";
  import { toggleTriplet, tripletFactor } from "./lib/tripletLength";
  import { overlapNotice } from "./lib/overlapNotice";
  import { arpMadeOfGuess, parseArpMade, type ArpMade } from "./lib/arpeggioOptions";
  import { parseSlideMade, type SlideChoice } from "./lib/slideOptions";
  import { oneScoreTrack, pickedMade, pickedNow, type Picked, type PickedInput } from "./lib/picked";
  import { targetLines } from "./lib/pickedText";
  import { soundPicks, unfuse } from "./lib/soundPicks";
  import { TOOL_RULES } from "./lib/toolRules";
  import { parseBendMade, type BendChoice } from "./lib/bendOptions";
  import { mainNoteOf } from "./lib/pickLines";
  import { parseGraceMade, type GraceChoice } from "./lib/graceOptions";
  import { parseTrillMade, type TrillChoice } from "./lib/trillOptions";
  import { parseGateMade, type GateChoice } from "./lib/gateOptions";
  import { VIDEO_DEFAULTS, exactTime, tempoChanges, lengthsFor, noteLengthOf, snapNearest, stepNoteLength, type BackgroundVideo, type EventKind, type EventLabel, type EventRef, type NoteLength, type Orientation, type RollTool } from "./lib/roll";
  import { loopEnds } from "./lib/loopRange";


  const engine = new Engine();
  /**
   * 소리를 낸 뒤 소리 장치가 바뀌었다 (무선 헤드셋 켜고 끄기 등). 소리·원곡·영상 싱크가 밀릴 수 있어
   * 메시지 칸에 오디오 다시 만들기를 권한다. 다시 만들거나 닫으면 다음 바뀜까지 조용하다
   */
  let audioChanged = $state(false);
  engine.onoutputchange = () => (audioChanged = true);
  async function rebuildAfterChange() {
    audioChanged = false;
    await engine.rebuildNow();
  }
  let history: History | undefined;

  let song = $state.raw<Song | undefined>(undefined);
  let canUndo = $state(false);
  let canRedo = $state(false);
  let fileName = $state("");
  /** 저장할 때 생긴 알림 */
  let notices = $state.raw<FileDiagnostic[]>([]);
  /** 마지막 내보내기·가져오기에서 잃거나 바꾼 것 (공통 손실 목록, 자리 단추로 그리로 간다) */
  let losses = $state.raw<{ readonly title: string; readonly items: readonly LossItem[] } | undefined>(undefined);
  let offerUtf8 = $state(false);
  let packs = $state.raw<readonly SoundPackInfo[]>([]);
  let loadingPack = $state("");
  let error = $state("");
  const playback = new Playback(engine);
  let activeTrackId = $state<string | undefined>(undefined);
  /** 최근에 고른 트랙 (새 것이 뒤). 실행 취소로 고른 트랙이 사라지면 그 전에 보던 트랙으로 돌아간다 */
  let recentTrackIds: string[] = [];
  $effect(() => {
    const id = activeTrackId;
    if (id === undefined) return;
    recentTrackIds = [...recentTrackIds.filter((r) => r !== id).slice(-31), id];
  });
  /**
   * 왼쪽 목록에서 곡 전체나 악보를 골랐으면 그것과, 그때 편집하던 트랙 (paneScope.ts). 살펴보기 칸만 바뀌고 편집기는 그대로다.
   * 편집하는 트랙이 바뀌면(어느 길로든) 다시 고른 트랙을 보인다
   */
  let paneScope = $state.raw<{ scope: PaneScope; at: string | undefined } | undefined>(undefined);
  $effect(() => {
    if (paneScope && paneScope.at !== activeTrackId) paneScope = undefined;
  });
  /** 곡·악보 MML 볼륨(v) 창이 보이는 범위. 닫혀 있으면 undefined */
  let volumeSheet = $state.raw<PaneScope | undefined>(undefined);
  let orientation = $state<Orientation>("horizontal");
  let division = $state(16);
  /** 새 음 길이 (격자대로 또는 l4·l8. 같은 MML 길이) */
  let noteLength = $state<NoteLength>("grid");
  /** 보기 → 타브 숫자판: 마우스로 지판을 눌러도 프렛 숫자판을 연다. 이 브라우저에 기억한다 */
  let tabPadOn = $state(loadStored(TAB_PAD_KEY, parseTabPad));
  function toggleTabPad() {
    tabPadOn = !tabPadOn;
    saveStored(TAB_PAD_KEY, tabPadOn ? "1" : "0");
  }
  /** 보기 → 커서 따라가기 (기본 켬). 지금은 타브에만 쓴다. 이 브라우저에 기억한다 */
  let followCursor = $state(loadStored(FOLLOW_CURSOR_KEY, parseFollowCursor));
  function toggleFollowCursor() {
    followCursor = !followCursor;
    saveStored(FOLLOW_CURSOR_KEY, followCursor ? "1" : "0");
  }
  const newNoteDur = $derived(noteLengthOf(noteLength, division));
  const DIVISIONS = GRID_DIVISIONS;
  /** 새 음 → 잇단음… 창 */
  let tupletOpen = $state(false);
  /** 잇단음을 정한다: 새 음 길이로 삼고, grid면 격자도 그 칸으로 */
  function applyTuplet(tuplet: Tuplet, grid: boolean) {
    setTuplet(tuplet);
    noteLength = tupletName(tuplet);
    if (grid && isGridDivision(tupletGrid(tuplet), profile.length)) division = tupletGrid(tuplet);
  }
  let viewMode = $state<ViewMode>("roll");
  /**
   * 타브 ↔ 피아노롤을 바꿔도 이어 보는 자리: 보던 시간 자리(같이 씀), 롤·타브 확대(따로), 타브 커서.
   * 보기를 바꾸면 컴포넌트를 새로 만들므로 여기 두고 넘긴다. 화면을 다시 그릴 일이 아니라 반응 상태로 두지 않는다.
   * 타브 커서의 시간은 앱의 자리(cursor) 하나를 쓰므로, 여기에는 타브 커서의 줄만 기억한다
   */
  const viewMemory = emptyViewMemory();
  /** 지금 보기에 보이는 구간 (곡 전체 미니맵의 틀). 보기가 알릴 때마다 바뀌고, 곡을 새로 열거나 보기가 그리다 멈추면 지운다 */
  let shownPlace = $state.raw<ViewPlace | undefined>(undefined);
  /** 타브 지판 위치 (TabView가 알린다. PC 위 도구줄 단추 글자·안내용) */
  let tabAlign = $state<TabAlign>("middle");
  /** 타브 고르기·화음 (숫자판과 도구 줄 도구 묶음이 같은 값을 본다) */
  let tabSelecting = $state(false);
  let tabChord = $state(false);
  /** 오선보 탭 편집 도구 상태 (도구 줄 ① 자리가 그린다) */
  let staffTools = $state<StaffTools | undefined>(undefined);
  // 화면 모양: 테마·강조색·음 모양. 시스템 테마가 바뀌어도 롤·타브 캔버스를 다시 그리게 themeKey를 바꾼다
  let appearance = $state<Appearance>(loadStored(APPEARANCE_STORAGE, parseAppearance));
  let systemDark = $state(typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches);
  /** 주 입력이 터치인지: 화면 간격 "자동"이 따른다. 태블릿에 마우스를 꽂거나 빼면 바로 바뀐다 */
  let coarseNow = $state(typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches);
  function setAppearance(next: Appearance) {
    // 롤 캔버스가 다시 그릴 때 새 색을 읽도록 문서 테마를 먼저 바꾼다 (효과 순서에 기대지 않는다)
    applyAppearance(next, document.documentElement, { systemDark, coarse: coarseNow, game: themeGame });
    appearance = next;
    saveStored(APPEARANCE_STORAGE, JSON.stringify(next));
  }
  $effect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    // 문서 테마를 먼저 바꾼다 (setAppearance와 같은 까닭). 아래 효과는 롤·타브·오선보의 그리기 효과보다 늦게 돌아서,
    // systemDark만 바꾸면 화면이 옛 테마 색으로 그려진 채 남는다 (아이패드에서 절전 뒤 타브만 하얗던 것)
    const on = () => {
      applyAppearance(appearance, document.documentElement, { systemDark: mq.matches, coarse: coarseNow, game: themeGame });
      systemDark = mq.matches;
    };
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  });
  $effect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia("(pointer: coarse)");
    const on = () => (coarseNow = mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  });
  const themeKey = $derived.by(() => themeKeyOf(appearance, systemDark, themeGame));

  const COLOR_STORAGE = "mmlce.colorScheme";
  let colorScheme = $state<ColorScheme>(loadStored(COLOR_STORAGE, (raw) => (raw === "score" || raw === "position" ? raw : "stored")));
  function setColorScheme(v: ColorScheme) {
    colorScheme = v;
    saveStored(COLOR_STORAGE, v);
  }
  // 피아노롤에 그릴 트랙: 고른 트랙 / 악보 / 전체 (기억)
  const LAYER_KEY = "mmlce.rollLayer";
  let rollLayer = $state<RollLayer>(loadStored(LAYER_KEY, (raw) => (raw === "track" || raw === "part" || raw === "all" ? raw : "score")));
  /** 지금 쓰는 레이어: 실험실을 끄면 "파트" 대신 "악보" */
  const layerNow = $derived<RollLayer>(rollLayer === "part" && !labs.on ? "score" : rollLayer);
  function setRollLayer(v: RollLayer) {
    rollLayer = v;
    saveStored(LAYER_KEY, v);
  }
  // 세로 화면(아이패드 세로·폰): 롤 위, 트랙 패널 아래로 나누고 도구줄 일부는 ⋯ 메뉴로
  const portraitQuery = typeof matchMedia === "undefined" ? undefined : matchMedia("(max-aspect-ratio: 1/1)");
  let portraitMedia = $state(portraitQuery?.matches ?? false);
  $effect(() => {
    const onchange = () => (portraitMedia = portraitQuery?.matches ?? false);
    portraitQuery?.addEventListener("change", onchange);
    return () => portraitQuery?.removeEventListener("change", onchange);
  });
  // 도구줄이 한 줄에 안 들어가는 폭(아이패드 가로 포함)에서는 일부를 ⋯ 메뉴로 넘긴다
  const compactQuery = typeof matchMedia === "undefined" ? undefined : matchMedia("(max-width: 1700px), (max-aspect-ratio: 1/1)");
  let narrow = $state(compactQuery?.matches ?? false);
  $effect(() => {
    const onchange = () => (narrow = compactQuery?.matches ?? false);
    compactQuery?.addEventListener("change", onchange);
    return () => compactQuery?.removeEventListener("change", onchange);
  });
  /**
   * 새 배치 (설계_창배치_새로짜기.md, shellLayout.ts). 1.1.0-beta.12부터 처음 값이고, 이전 배치는 보기 → 화면 배치 ▸ · 도구 줄 ⋯ · 명령 찾기에서 고른다. 있는 요소를 옮기지 않고 .app.shell2의 격자 자리만 바꾸고
   * 옆 칸 둘을 더한다. 고른 배치·칸 폭·여닫음은 기기에 남고(mmlce.shell) 곡·되돌리기에는 들어가지 않는다
   */
  let shellPrefs = $state.raw<ShellPrefs>(loadShellPrefs());
  function setShell(change: Partial<ShellPrefs>) {
    shellPrefs = { ...shellPrefs, ...change };
    saveShellPrefs(shellPrefs);
  }
  const newLayout = $derived(shellPrefs.layout === "new");
  /** 아래 칸 탭 (믹서 탭은 1.1.0에 정식) */
  const bottomTab = $derived(shellPrefs.bottomTab);
  /** 앱 폭 (rem). 화면 배율을 키우면 같은 창도 좁은 단계로 간다 */
  let appEl = $state<HTMLElement | undefined>(undefined);
  let appRem = $state(100);
  /** 1rem의 px (화면 배율) */
  let remPx = $state(16);
  /** 낮은 화면(작은 노트북·폰 가로): 아래 칸을 접은 채 시작한다 (설계_낮은화면_배치) */
  let lowShell = $state(false);
  $effect(() => {
    const el = appEl;
    void appearance.uiScale;
    if (!el) return;
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const width = el.clientWidth / rem;
      // 화면 글쇠판이 창 높이를 줄이는 브라우저에서 글을 치는 도중 편집기가 접히지 않게, 폭이 그대로인 채 낮아진 것은 글 칸에 초점이 있는 동안 무시한다
      const typing = coarsePointer && width === appRem && !!document.activeElement?.matches("input, textarea, [contenteditable='true']");
      if (!typing) lowShell = isLowShell(el.clientHeight / rem);
      appRem = width;
      remPx = rem;
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  });
  /** 지금 서랍으로 띄운 옆 칸 (한 번에 하나) */
  let drawer = $state<"left" | "right" | undefined>(undefined);
  /** 곡이 없는 첫 화면은 옆 칸 없이 전체 폭을 쓴다 */
  const plan = $derived(newLayout && song ? shellPlan(appRem, shellPrefs, drawer) : undefined);
  const shell2 = $derived(!!plan && plan.width !== "phone");
  /** 세로 화면 나눔(롤 위 · [구조 | MML] 아래). 새 배치는 폰이 아니면 세로 화면에서도 롤 아래 편집기 + 옆 칸 서랍이다 */
  const portrait = $derived(portraitMedia && !shell2);
  /** 옆 칸 여닫기. 붙은 칸은 닫고(기억), 닫힌 칸은 붙일 수 있으면 붙이고 아니면 서랍으로 연다. 롤 녹화 중에는 녹화 판 크기가 바뀌지 않게 막는다 */
  function togglePane(side: "left" | "right"): boolean {
    if (!plan || !shell2 || rollRecording) return false;
    const mode = plan[side];
    if (mode === "dock") setShell(side === "left" ? { left: false } : { right: false });
    else if (mode === "drawer") drawer = undefined;
    else {
      const next = shellPlan(appRem, { ...shellPrefs, [side]: true }, undefined);
      setShell(side === "left" ? { left: true } : { right: true });
      drawer = next[side] === "dock" ? undefined : side;
    }
    return true;
  }
  /** 낮은 화면에서 글 자리로 가기·찾기가 잠깐 편 아래 칸 (기억하지 않는다. 직접 접고 펴면 풀린다) */
  let bottomPeek = $state(false);
  const bottomFolded = $derived(bottomFoldedOf(shellPrefs, lowShell, bottomPeek));
  /** 아래 칸을 직접 접거나 편다 (탭을 누르면 그 탭으로 편다). 화면 높이에 맞는 쪽에 기억한다 */
  function setBottom(folded: boolean, tab: BottomTab = bottomTab) {
    bottomPeek = false;
    setShell({ bottomTab: tab, ...bottomFoldChange(lowShell, folded) });
  }
  function toggleBottomFold(): boolean {
    if (!shell2) return false;
    setBottom(!bottomFolded);
    return true;
  }
  function setLayout(layout: ShellPrefs["layout"]) {
    drawer = undefined;
    setShell({ layout, layoutPicked: true });
  }
  // 서랍은 폭이 바뀌어 붙게 되거나 새 배치를 벗어나면 닫는다
  $effect(() => {
    if (!shell2 || (drawer && plan?.[drawer] !== "drawer")) untrack(() => (drawer = undefined));
  });
  let statusPanel = $state<StatusPanel | undefined>(undefined);
  let settings = $state<{ section: "packs" | "playback" | "display" | "save" | "language" | "keys" | "labs"; tapSync?: boolean; other?: boolean } | undefined>(undefined);
  let meterOpen = $state(false);
  /** 새 배치 숫자판에서 연 박자 창: 판에 보이던 자리(재생 중이면 재생선)가 든 마디 처음. 없으면 meterPos 규칙 */
  let meterFixedAt = $state.raw<Rat | undefined>(undefined);
  /** 곡 정보 창 (제목·지은이·메모) */
  let songInfoOpen = $state(false);
  let addScoreOpen = $state(false);
  /** 트랙을 더하려는 악보가 다 찼을 때 묻는 창 (트랙 더하기 자리) */
  let addTrackFull = $state<AddTrackPlan | undefined>(undefined);
  /** 마비꼬로 저장 창 (내보낼 트랙 고르기) */
  let mmiExportOpen = $state(false);
  let tuningName = $state<TuningName>("standard");
  let capo = $state(0);
  let unplayable = $state(0);
  /** 배경 영상은 사용자가 고른 로컬 파일만 쓴다 */
  let video = $state<BackgroundVideo | undefined>(undefined);
  let videoName = $state("");
  /** 곡 없이 배경 영상만 재생 중. 곡을 재생하면 곡 시계로 넘어간다 */
  let videoPlay = $state(false);
  /** 영상 속도 직접 재기 단계 (PianoRoll과 묶음) */
  let speedStep = $state<0 | 1 | 2 | 3>(0);
  // 영상 속도를 직접 재는 동안에는 곡을 바꾸는 입구를 모두 닫는다 (규칙은 speedPickAllows 한 곳).
  // 단축키·메뉴·실행 취소·MIDI 건반·롤에서 넘어오는 편집·글 입력이 모두 여기서 막힌다. 그만두기는 Esc나 도구줄의 취소
  const picking = $derived(speedStep !== 0);
  /**
   * 피아노롤 ↔ 타브. 재는 중에 롤을 떠나면 재기를 그만두고, 재기 전 화면 자리를 보기 기억에 먼저 적은 뒤 바꾼다
   * (타브는 만들어질 때 그 기억을 읽으므로, 롤이 사라지며 적으면 늦다)
   */
  function showView(mode: ViewMode) {
    if (mode !== viewMode && picking) {
      roll?.cancelSpeedPick();
      flushSync();
    }
    // 오선보 탭으로 가거나 오선보 탭에서 나올 때 고른 음을 가지고 간다 (새 보기가 만들어진 다음 고른다)
    // 여러 트랙에서 함께 고른 음도 가지고 간다. 타브는 지금 악보만 보이므로 다른 악보의 음은 뺀다
    // 오선보가 저장을 기다리는 동안 다시 나오면 들고 있던 음을 그대로 가지고 나온다
    const carry = mode !== viewMode && (mode === "staff" || viewMode === "staff") ? (staffCarry.length > 0 ? staffCarry : pickedNotes().map((n) => n.id)) : [];
    staffCarry = [];
    viewMode = mode;
    if (carry.length > 0 && mode === "staff" && staffHeld) {
      staffCarry = carry;
    } else if (carry.length > 0) {
      flushSync();
      const inTab = mode === "tab" ? new Set(tabTracks().flatMap((tr) => tr.notes.map((n) => n.id))) : undefined;
      selectNoteIds(inTab ? carry.filter((id) => inTab.has(id)) : carry);
    }
  }
  // 롤이 사라지면(타브로 바꾸기) 재기 단계를 남기지 않는다 (남으면 위 규칙이 타브에서도 키를 막는다)
  $effect(() => {
    if (viewMode !== "roll") untrack(() => (speedStep = 0));
  });
  /** 영상 속도 재기 결과 한 줄 */
  let speedNote = $state("");
  /** 배경 영상 길이(초). 롤이 영상을 읽으면 안다 (마디 편집 때 영상이 끝난 뒤인지 본다) */
  let videoDuration = $state<number | undefined>(undefined);
  /** 열자마자 속도를 한 번 재 볼 영상 (url). 한 번 재 보면 지운다 (롤을 다시 만들어도 또 재지 않게) */
  let autoSpeed: string | undefined;
  /** 롤이 읽으면 영상 건반에 한 번 맞출 영상 (url). 읽고 나면 지운다 (보기를 바꿔 롤을 다시 만들면 기억한 확대를 지킨다) */
  let fitOnLoad = $state<string | undefined>(undefined);
  /** 자동 속도 재기가 도는 중 (속도 맞추기·직접 재기 단추를 막는다) */
  let measuringSpeed = $state(false);
  /** 도는 자동 속도 재기 (끝나기를 기다릴 때. 끝나면 measuringSpeed도 이미 false) */
  let speedRun: Promise<boolean | undefined> | undefined;
  /** 자동 속도 재기 한 번. 이미 도는 중이면 겹쳐 돌리지 않고 undefined */
  function measureSpeedOnce(at?: number): Promise<boolean | undefined> {
    const r = roll;
    if (measuringSpeed || !r) return Promise.resolve(undefined);
    measuringSpeed = true;
    const run = (async () => {
      try {
        return await r.measureVideoSpeed(at);
      } finally {
        measuringSpeed = false;
        speedRun = undefined;
      }
    })();
    speedRun = run;
    return run;
  }
  /**
   * 롤이 영상을 읽었을 때: 길이를 적고, 새로 연 영상이면 속도 자동 재기를 한 번 해 본다
   * (건반 맞춤이 켜져 있고 속도가 없고 직접 재는 중이 아닐 때만). 못 재면 직접 재기로 넘어가지 않고 안내만 보인다
   */
  async function onVideoReady(info: { duration: number }) {
    videoDuration = Number.isFinite(info.duration) && info.duration > 0 ? info.duration : undefined;
    const url = video?.url;
    if (url && fitOnLoad === url) fitOnLoad = undefined;
    if (!url || autoSpeed !== url) return;
    autoSpeed = undefined;
    // 앞 영상을 재던 중에 이 영상으로 바꿨으면 그 재기는 곧 그만둔다(영상이 바뀐 것을 보고). 끝나기를 기다렸다가 이 영상을 잰다
    if (speedRun) await speedRun;
    if (video?.url !== url) return;
    // 곡 재생 중이면 재지 않고 조용히 넘어간다 (영상을 옮겨 잴 수 없다. 못 쟀다는 안내는 오해를 부른다)
    if (!video.fit || video.speed || picking || playing || measuringSpeed) return;
    speedNote = t("ui.videoSpeedMeasuring");
    // 첫 장면은 음이 없는 제목 화면이 많아 조금 들어간 자리에서 잰다 (재고 나면 원래 장면으로 돌아온다)
    const at = videoDuration ? Math.min(videoDuration * 0.2, 20) : undefined;
    // 방금 한 롤 맞춤이 화면에 반영된 뒤에 잰다
    await tick();
    const ok = await measureSpeedOnce(at);
    // 다른 영상으로 바꿨거나 직접 재기가 시작됐으면 안내를 덮어쓰지 않는다
    if (video?.url !== url || picking) return;
    // 재생을 시작해 그만뒀으면 "재는 중" 안내만 지운다 (못 쟀다는 안내는 오해를 부른다)
    if (ok === undefined) {
      if (speedNote === t("ui.videoSpeedMeasuring")) speedNote = "";
      return;
    }
    speedNote = ok && video.speed ? t("ui.videoSpeedDone", { speed: Math.round(video.speed) }) : t("ui.videoSpeedAutoFailed");
  }
  /** 속도 맞추기: 자동으로 재고, 못 재면 직접 재기로 넘어간다 */
  async function matchVideoSpeed() {
    if (measuringSpeed) return;
    const url = video?.url;
    speedNote = t("ui.videoSpeedMeasuring");
    const ok = await measureSpeedOnce();
    // 재는 사이에 다른 영상으로 바꿨거나 재생을 시작해 그만뒀으면 직접 재기로 넘어가지 않는다
    if (video?.url !== url) return;
    if (ok === undefined) {
      speedNote = "";
      return;
    }
    if (ok && video?.speed) speedNote = t("ui.videoSpeedDone", { speed: Math.round(video.speed) });
    else {
      speedNote = t("ui.videoSpeedAutoFailed");
      roll?.startSpeedPick();
    }
  }

  /** 옛 키 설정 칸({ preset, overrides }). 처음 한 번 새 칸으로 옮겨 오고 지우지 않는다 (옛 판으로 돌아가도 남게) */
  const KEYMAP_STORAGE_OLD = "mmlce.keymap";
  /** 내 키 설정 묶음 (keymapStore.ts). 실험실과 상관없이 늘 이 모양으로 읽고 쓴다 */
  const KEYMAP_STORAGE = "mmlce.keymaps";
  const keymapLoaded = loadStore(
    loadStored(KEYMAP_STORAGE, (raw) => parseJson(raw)),
    loadStored(KEYMAP_STORAGE_OLD, (raw) => parseJson(raw)),
    t("ui.keymapMigratedName"),
    newKeymapId,
    freshInstall,
  );
  // 옮겨 온 결과를 바로 새 칸에 적어 둔다 (다음에 열 때 같은 id로 읽게)
  if (loadStored(KEYMAP_STORAGE, (raw) => raw) === null) saveStored(KEYMAP_STORAGE, JSON.stringify(keymapLoaded));
  let keymapStore = $state.raw<KeymapStore>(keymapLoaded);
  const keymap = $derived(activeSettings(keymapStore));
  let showKeymap = $state(false);
  /** 설정 내보내기·가져오기 (SettingsFile.svelte) */
  let settingsFile = $state<ReturnType<typeof SettingsFile> | undefined>(undefined);
  /** 설정 파일(.json)이면 악보로 열지 않고 설정 가져오기 창을 연다 */
  function takeSettingsFile(file: File): boolean {
    if (!/\.json$/i.test(file.name)) return false;
    void settingsFile?.openFile(file);
    return true;
  }
  /** BiNote 정보 창 */
  let about = $state(false);
  /** 바뀐 내용 창: 받아 둔 새 판(waiting) 또는 지금 판(current) */
  let releaseNotes = $state<"waiting" | "current" | undefined>(undefined);
  const bindings = $derived(resolve(keymap));
  // 보기(피아노롤·타브·오선보)가 자기 범위 키를 읽는 곳 (activeKeys.svelte.ts)
  $effect.pre(() => {
    activeKeys.bindings = bindings;
    activeKeys.preset = keymap.preset;
  });
  let roll = $state<ReturnType<typeof PianoRoll> | undefined>(undefined);
  let tab = $state<ReturnType<typeof TabView> | undefined>(undefined);
  /** 오선보 탭. 세 번째 편집기: 녹음만 받지 않는다 (viewRules.ts) */
  let staff = $state<ReturnType<typeof StaffView> | undefined>(undefined);
  /**
   * 고른 음 편집을 받는 쪽: 피아노롤, 타브, 오선보 (NoteEditor 약속, noteEditor.ts).
   * 길이·자리를 바꾸는 명령(길이 ×2·½, 점, 자르기, 붙이기, 복제, 붙여넣기)도 이 약속으로 부른다 (오선보는 입력 3-가부터)
   */
  const editor: NoteEditor | undefined = $derived(viewMode === "roll" ? roll : viewMode === "tab" ? tab : staff);
  /** 길이·자리를 바꾸는 편집을 받는 쪽 (세 편집기 모두. 예전 이름을 남겨 둔다) */
  const lengthEditor = $derived(editor);
  let openInput: HTMLInputElement;
  let packInput: HTMLInputElement;
  /** MML@ 붙여넣기 창. 열려 있으면 처음 채울 글 */
  let paste = $state<{ text: string } | undefined>(undefined);
  /** MIDI 가져오기 창 */
  /**
   * 가져오기 창 (MIDI, 실험실이 켜져 있으면 MusicXML도). musicXml: MusicXML에서 읽었을 때 건너뛴 것·지은 프로그램.
   * alignReference: 원곡을 받아 적은 것이라, 불러온 뒤 원곡 어긋남을 0으로 맞춘다 (MIDI 0초 = 원곡 0초)
   */
  /** withReference: 이 MIDI·MusicXML 파일과 함께 끌어다 놓아 연 원곡 이름. 가져오기를 마쳐도 그 원곡은 새 곡 것이라 둔다 */
  let midi = $state.raw<
    | { analysis: MidiAnalysis; name: string; musicXml?: MusicXmlReport; musicXmlSource?: string; gp?: GpReport; alignReference?: boolean; fromReference?: boolean; withReference?: string; notices?: readonly ScriptorNotice[]; insert?: LoopSpan & { readonly label: string; readonly ringing: number } }
    | undefined
  >(undefined);
  let musicXmlInput: HTMLInputElement;

  function setKeymap(next: KeymapStore) {
    keymapStore = next;
    saveStored(KEYMAP_STORAGE, JSON.stringify(next));
  }

  /** 키 설정·설정 파일 저장 (지금 저장과 같은 길: 고른 폴더 또는 내려받기) */
  async function saveTextFile(text: string, name: string) {
    const saved = await saveFile(new TextEncoder().encode(text), name, { fresh: true });
    report(saved, name, true);
  }

  /** 버튼 툴팁에 붙일 첫 번째 키 */
  function hint(command: CommandId): string {
    const k = keyOf(command);
    return k ? ` (${k})` : "";
  }

  function onVideo(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    // 안드로이드는 고르기 창에서 거르지 않으므로 여기서 영상인지 본다
    if (file.type && !file.type.startsWith("video/")) {
      error = t("ui.openFailed", { name: file.name });
      return;
    }
    if (video) URL.revokeObjectURL(video.url);
    // 바꾸기 전 영상의 지금 맞춤값 (영상 빼기와 같이 곡에 남겨, 마디 편집 실행 취소가 그 영상의 어긋남을 맞게 옮기게 한다)
    const old = video && videoName ? videoFitOf(videoName, video) : undefined;
    // 같은 영상을 다시 열면 방금까지 쓰던 맞춤값을, 곡에 남긴(프로젝트에 적힌) 같은 이름 영상이면 그 맞춤값을 쓴다
    const saved = old?.name === file.name ? old : savedFits.video?.name === file.name ? savedFits.video : undefined;
    savedFits = { ...savedFits, video: keptFit(savedFits.video, old) };
    // 맞춤 설정은 영상을 바꿔도 이어 쓴다 (같은 채널 영상을 여러 개 찍을 때)
    const keep: VideoFit | typeof VIDEO_DEFAULTS | Omit<VideoFit, "name" | "opacity" | "offset"> =
      saved ?? (video ? { fit: video.fit, low: video.low, high: video.high, keyLine: video.keyLine, stretch: video.stretch, ...(video.fill === false ? { fill: false } : {}), ...(video.speed ? { speed: video.speed } : {}), ...(video.keyShape === "piano" ? { keyShape: "piano" as const } : {}) } : VIDEO_DEFAULTS);
    video = {
      url: URL.createObjectURL(file),
      opacity: saved?.opacity ?? video?.opacity ?? 0.5,
      offset: saved?.offset ?? 0,
      sound: false,
      fit: keep.fit,
      low: keep.low,
      high: keep.high,
      keyLine: keep.keyLine,
      stretch: keep.stretch,
      ...("fill" in keep && keep.fill === false ? { fill: false } : {}),
      ...("speed" in keep && keep.speed ? { speed: keep.speed } : {}),
      // 건반 모양: 저장된 맞춤값에 없으면 반음 같은 폭 (그때 맞춘 끝 건반이 그대로 맞게), 새 영상은 피아노 모양
      ...("keyShape" in keep && keep.keyShape === "piano" ? { keyShape: "piano" as const } : {}),
    };
    videoName = file.name;
    videoDuration = undefined;
    // 프로젝트에 맞춰 둔 영상은 그 맞춤 그대로 둔다: 열자마자 속도를 재 보는 것은 맞춤값이 없을 때만
    autoSpeed = saved ? undefined : video.url;
    fitOnLoad = video.url;
    speedNote = "";
  }

  /** 프로젝트·지난 작업에 적혀 있던 원곡·영상 맞춤값. 같은 이름 파일을 불러오면 쓴다 */
  let savedFits = $state.raw<{ reference?: ReferenceFit | undefined; video?: VideoFit | undefined }>({});
  let toolbar = $state<ReturnType<typeof Toolbar> | undefined>(undefined);
  /** 트랙 눈(롤에서 숨김)·잠금(편집 막기). 듣기(M/S)와 따로이고 실행 취소에 안 들어간다. 프로젝트 파일에 남는다 */
  let trackView = $state.raw<Readonly<Record<string, TrackViewState>>>({});
  // 트랙별 볼륨 (1.1.0-beta.6): 트랙마다 앱에서만 더하는 dB와 게임처럼 듣기. 곡 밖(화면 상태)이라 실행 취소·MML·곡 검사에 닿지 않는다
  let listenDb = $state.raw<Readonly<Record<string, number>>>({});
  let listenGame = $state(false);
  let listenOpen = $state(false);
  // 듣기 소리 (1.1.0-beta.10): 트랙마다 게임 악기 대신 들려줄 사운드팩 프리셋. 곡 밖이라 실행 취소·MML·곡 검사에 닿지 않는다
  let listenVoice = $state.raw<ListenVoices>({});
  const hiddenIds = $derived(new Set(Object.keys(trackView).filter((id) => trackView[id]?.hidden)));
  const lockedIds = $derived(new Set(Object.keys(trackView).filter((id) => trackView[id]?.locked)));
  /** 잠근 트랙이 아닐 때만 true. 잠갔으면 짧게 알린다 */
  function editable(trackId: string): boolean {
    if (!lockedIds.has(trackId)) return true;
    flash(t("ui.trackLockedFlash"));
    return false;
  }

  // 원곡 동시재생: 템포를 찾을 때 원곡과 MML을 같은 시계로 같이 튼다. 어긋남은 ms, 원곡이 늦으면 양수
  let reference = $state<(ReferenceFit & { duration: number }) | undefined>(undefined);
  /** 원곡 파형 요약 (피아노롤 마디 줄 아래 띠). 원곡을 불러올 때 한 번 만든다 */
  let referencePeaks = $state.raw<Peaks | undefined>(undefined);
  /** 원곡 줄에 늘 보일 프로젝트의 원곡 맞춤값 (안 불러왔거나, 다른 이름으로 불러온 때) */
  const savedReference = $derived(savedReferenceHint(reference, savedFits.reference));
  /** 원곡 파형 띠 보이기 */
  let showWave = $state(true);
  let loadingReference = $state(false);
  /** 불러온 원곡 파일 (실험실 받아 적기의 기본 음원) */
  let referenceFile = $state.raw<File | undefined>(undefined);
  /** 원곡이 영상 파일이면 그 화면을 떠 있는 창으로 띄울 수 있다 */
  const referenceIsVideo = $derived(!!referenceFile && isVideoFile(referenceFile));
  /** 원곡 영상 떠 있는 창 열림 */
  let referenceVideoOpen = $state(false);

  async function onReference(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (file) await loadReferenceFile(file);
  }

  /**
   * 원곡 음원(또는 영상의 소리)을 불러온다. 고르기 창·끌어다 놓기·공유·원곡 다듬기가 함께 쓴다.
   * cut: 원곡 다듬기로 구운 소리 (어긋남을 정해 넘기고, 조각 목록은 다시 읽지 않는다). 성공하면 true
   */
  async function loadReferenceFile(file: File, cut?: { readonly offsetMs: number | undefined; readonly plan: CutPlan }): Promise<boolean> {
    loadingReference = true;
    try {
      const duration = await engine.loadReference(file);
      const saved = savedFits.reference?.name === file.name ? savedFits.reference : undefined;
      // 음높이 조절은 원곡마다 다르다: 같은 이름의 원곡이나, 지금 원곡을 다듬어 만든 소리일 때만 이어 쓴다
      const tuned = cut ? reference : (saved ?? (reference?.name === file.name ? reference : undefined));
      const was = saved ?? reference ?? { offsetMs: 0, volume: 0.8 };
      const keep = cut?.offsetMs !== undefined ? { offsetMs: cut.offsetMs, volume: reference?.volume ?? was.volume } : was;
      reference = { name: file.name, duration, offsetMs: keep.offsetMs, volume: keep.volume, ...pitchFields(tuned ?? {}) };
      // 원곡 다듬기로 구운 .wav면 조각 목록을 들고 있다 (다듬기 창을 다시 열면 되살린다)
      referenceCutPlan = cut ? cut.plan : /\.wav$/i.test(file.name) || file.type === "audio/wav" ? await readCutListFromBlob(file) : undefined;
      // 보통 원곡 바꾸기면 남겨 둔 다듬기 목록을 버린다 (이름이 같은 다른 파일에 옛 조각을 쓰지 않게). 구운 소리로 바꿀 때만 이어 쓴다
      if (!cut) {
        cutSession = undefined;
        cutVideoPicked = new Map();
      }
      referenceFile = file;
      referencePeaks = engine.referencePeaks();
      referencePower = undefined;
    referenceAlign = undefined;
      engine.setReferenceOffset(keep.offsetMs / 1000);
      engine.setReferenceVolume(keep.volume);
      dropSoundMap();
      void prepareSoundMap();
      return true;
    } catch (e) {
      error = t("ui.referenceFailed", { name: file.name });
      console.error(e);
      return false;
    } finally {
      loadingReference = false;
    }
  }

  // ---- 실험실 원곡 다듬기 ----
  // ---- 실험실 소리 지도 ----
  const SOUND_MAP_OPACITY = "mmlce.soundMapOpacity";
  let soundMapOn = $state(false);
  let soundMapOpacity = $state(
    loadStored(SOUND_MAP_OPACITY, (raw) => {
      const v = raw === null ? NaN : Number(raw);
      return v >= 0.1 && v <= 1 ? v : 0.7;
    }),
  );
  /** 계산한 지도 (메모리에만 둔다. 원곡을 닫거나 바꾸면 버린다). version은 조각이 들어올 때마다 는다 */
  let soundMapData = $state.raw<{ readonly map: SoundMap; readonly version: number } | undefined>(undefined);
  let soundMapProgress = $state<number | undefined>(undefined);
  const mapJob = soundMapJob();
  let mapTurn = 0;
  /** 타브·오선보에서 피아노롤을 나란히 열었는지, 안내를 닫았는지 */
  let soundMapBeside = $state(false);
  let soundMapNoticeShut = $state(false);
  const soundMapShown = $derived(labs.on && soundMapOn && !!reference);
  const soundMapLayer = $derived.by<MapLayer | undefined>(() => {
    if (!soundMapShown || !soundMapData || !reference) return undefined;
    return { ...soundMapData, offset: reference.offsetMs / 1000, shift: pitchShift(referencePitch), opacity: soundMapOpacity };
  });

  function dropSoundMap() {
    mapTurn++;
    mapJob.cancel();
    soundMapData = undefined;
    soundMapProgress = undefined;
  }
  /** 켜져 있고 아직 없으면 계산한다. 보이는 자리부터 해서 된 만큼 그린다 */
  async function prepareSoundMap() {
    const buffer = engine.referenceBuffer();
    if (!soundMapOn || !labs.on || !buffer || !song || !reference || soundMapData || soundMapProgress !== undefined) return;
    const turn = ++mapTurn;
    soundMapProgress = 0;
    const place = shownPlace?.start ?? viewMemory.place?.start ?? 0;
    const first = Math.max(0, wholeToSecondsFn(song.tempo)(place) + reference.offsetMs / 1000);
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    const low = await lowRate(channels, buffer.sampleRate, () => turn !== mapTurn);
    if (!low || turn !== mapTurn) return;
    const map = new SoundMap(mapColumns(low.mono.length / low.rate));
    let version = 0;
    const done = await mapJob.run({ ...low, first }, (chunk) => {
      if (turn !== mapTurn) return;
      map.add(chunk);
      soundMapData = { map, version: ++version };
      soundMapProgress = chunk.done;
    });
    if (turn !== mapTurn) return;
    soundMapProgress = undefined;
    if (!done) {
      dropSoundMap();
      soundMapOn = false;
      flash(t("ui.soundMapFailed"));
    }
  }
  function toggleSoundMap() {
    soundMapOn = !soundMapOn;
    soundMapNoticeShut = false;
    if (soundMapOn) void prepareSoundMap();
    // 계산하던 중에 끄면 그만둔다 (다 된 지도는 남겨 두고, 다시 켜면 바로 보인다)
    else if (soundMapProgress !== undefined) dropSoundMap();
    if (!soundMapOn) soundMapBeside = false;
  }
  function setSoundMapOpacity(v: number) {
    soundMapOpacity = v;
    saveStored(SOUND_MAP_OPACITY, String(v));
  }
  /** 지금 원곡(.wav)에 적힌 조각 목록 (원곡 다듬기로 구운 소리) */
  let referenceCutPlan = $state.raw<CutPlan | undefined>(undefined);
  /** 창을 닫아도 남겨 두는 목록 (같은 세션에서 다시 열면 그대로, 곡을 바꾸면 비운다) */
  let cutSession = $state.raw<CutSession | undefined>(undefined);
  let referenceCutOpen = $state(false);
  /** 창을 연 채(또는 열며) 놓은 음원·영상 */
  let cutIncoming = $state.raw<readonly File[]>([]);
  /** 여러 음원과 함께 놓아 열린 MIDI·MusicXML 가져오기의 파일 이름 (구운 원곡을 그 가져오기의 원곡으로 남긴다) */
  let cutForImport: string | undefined;
  /** 창을 열 때의 마디선 (지금 원곡 시간) */
  let cutBars = $state.raw<readonly { bar: number; at: number }[]>([]);
  const referenceCutOn = $derived(labs.on);

  /** 구운 원곡의 조각 목록에 영상 원본이 있으면 그 목록 (영상 띄우기가 조각을 따라간다, 실험실) */
  const referenceCutVideo = $derived(referenceCutOn && referenceCutPlan && cutVideoSources(referenceCutPlan).length > 0 ? referenceCutPlan : undefined);
  /** 영상 띄우기에서 다시 고른 영상 원본 (원본 id → 파일). 보통 원곡으로 바꾸거나 원곡을 빼면 비운다 */
  let cutVideoPicked = $state.raw<ReadonlyMap<string, File>>(new Map());
  /** 구운 원곡의 영상 원본 파일: 다시 고른 것, 없으면 다듬기 창에 남아 있는 것 (이름이 같은 원본만) */
  const cutVideoFiles = $derived.by(() => {
    const out = new Map<string, File>();
    if (!referenceCutVideo) return out;
    for (const src of cutVideoSources(referenceCutVideo)) {
      const kept = cutSession?.plan.sources.some((x) => x.id === src.id && x.name === src.name) ? cutSession.files.get(src.id) : undefined;
      const f = cutVideoPicked.get(src.id) ?? kept;
      if (f) out.set(src.id, f);
    }
    return out;
  });
  /** 원곡 줄·탭 템포 줄의 [영상 띄우기]: 원곡이 영상이거나, 구운 원곡의 조각에 영상이 있을 때 */
  const canReferenceVideo = $derived(referenceIsVideo || !!referenceCutVideo);

  /** 구운 원곡의 영상 원본을 다시 고른다: 이름이 같고 길이가 맞는(0.1초 안) 원본에 붙인다. 길이를 못 읽으면 이름만 본다 */
  async function pickCutVideos(files: readonly File[]) {
    const plan = referenceCutVideo;
    if (!plan) return;
    const next = new Map(cutVideoPicked);
    const unmatched: string[] = [];
    for (const f of files) {
      const duration = await probeSeconds(f);
      const src = cutVideoSources(plan).find((s) => !next.has(s.id) && (duration !== undefined ? matchesSource(s, { name: f.name, duration }) : s.name === f.name));
      if (src) next.set(src.id, f);
      else unmatched.push(f.name);
    }
    // 고르는 사이 원곡이 바뀌었으면 버린다
    if (referenceCutVideo !== plan) return;
    cutVideoPicked = next;
    if (unmatched.length > 0) flash(t("ui.referenceVideoCutNoMatch", { names: unmatched.join(", ") }));
  }

  /** 피아노롤·타브의 원곡 파형 띠. 구운 원곡이면 조각 경계·원본 이름도 (실험실 원곡 다듬기) */
  const waveStrip = $derived(showWave && reference && referencePeaks ? { peaks: referencePeaks, offset: reference.offsetMs / 1000, cuts: referenceCutOn ? referenceCutPlan : undefined } : undefined);

  /** 파형 띠의 조각 이름을 누르면 다듬기 창을 그 조각을 고른 채 연다 */
  function openCutPiece(id: string) {
    openReferenceCut([], id);
  }

  /** 원곡 다듬기 창을 연다. files: 함께 더할 음원·영상 (여러 개를 놓았을 때). piece: 고른 채 열 조각 id (파형 띠의 이름) */
  function openReferenceCut(files: readonly File[] = [], piece?: string) {
    if (!referenceCutOn) return;
    // 이미 열려 있으면 받은 파일만 더한다
    if (referenceCutOpen) {
      if (files.length > 0) cutIncoming = [...cutIncoming, ...files];
      return;
    }
    // MIDI 건반 녹음·롤 녹화가 도는 동안에는 열지 않는다
    if (recordStatus !== undefined || tapEntry.active || rollRecordOpen) {
      flash(t("ui.cutBusy"));
      return;
    }
    stop();
    const refName = reference?.name;
    if (!cutSession || cutSession.refName !== refName) {
      const session = new CutSession(refName, t("ui.cutDefaultSuffix"));
      if (reference && referenceFile) {
        if (referenceCutPlan) session.restore(referenceCutPlan, reference.name);
        else session.addReference(referenceFile, reference.duration, engine.referenceBuffer()?.numberOfChannels, referencePeaks);
      }
      cutSession = session;
    }
    // 남겨 둔 목록을 그 뒤에 고쳐 그 조각이 없으면 고른 줄은 그대로 둔다
    if (piece !== undefined && cutSession.plan.pieces.some((p) => p.id === piece)) cutSession.selected = piece;
    cutBars = song && reference ? referenceBarMarks(song, reference.offsetMs / 1000, reference.duration) : [];
    cutIncoming = files;
    referenceCutOpen = true;
  }

  /** 구운 소리를 원곡으로 쓴다. 첫 조각이 지금 원곡에서 왔으면 어긋남을 옮기고, 굽기 전 어긋남은 옛 이름으로 맞춤값에 남긴다 */
  async function useBakedReference(file: File, plan: CutPlan): Promise<boolean> {
    const session = cutSession;
    const offsetMs = reference && session ? Math.round(bakedOffset(plan, reference.offsetMs / 1000, session.oldTime) * 1000) : undefined;
    if (reference) savedFits = { ...savedFits, reference: keptFit(savedFits.reference, referenceFitOf(reference)) };
    referenceVideoOpen = false;
    const ok = await loadReferenceFile(file, { offsetMs, plan });
    const done = ok && reference?.name === file.name;
    if (done && cutForImport !== undefined && midi?.name === cutForImport) midi = { ...midi, withReference: file.name };
    return done;
  }

  /** 구운 .wav 저장 (WAV 내보내기와 같은 저장 길). 저장했으면 true */
  async function saveBakedReference(file: File): Promise<boolean> {
    const result = await saveFile(new Uint8Array(await file.arrayBuffer()), file.name, { fresh: true });
    report(result, file.name, true);
    return result.outcome !== "cancelled" && result.outcome !== "retry" && result.outcome !== "full";
  }

  /** restart: 재생 중이면 원곡을 새 자리로 다시 맞춘다 (끄면 다음 재생부터) */
  function setReferenceOffset(ms: number, restart = true) {
    if (!reference || !Number.isFinite(ms)) return;
    reference = { ...reference, offsetMs: ms };
    engine.setReferenceOffset(ms / 1000, restart);
  }

  /**
   * BS 구간 마커대로 원곡 어긋남을 맞춘다. 열린 원곡이 그 원본이면 바로, 아니면 곡의 원곡 맞춤값으로 적어 두어
   * 그 이름의 원곡을 불러올 때 쓰이게 한다 (다른 이름으로 불러오면 원곡 줄의 맞춤값 단추가 묻는다)
   */
  function applyClip(clip: BsClip, sameSource: boolean) {
    const plan = planClipFit(clip, reference, sameSource);
    const ms = signedMs(plan.kind === "apply" ? plan.offsetMs : plan.fit.offsetMs);
    if (plan.kind === "apply") {
      setReferenceOffset(plan.offsetMs);
      flash(t("ui.clipApplied", { start: clipSeconds(clip.start), ms }));
    } else {
      savedFits = { ...savedFits, reference: plan.fit };
      flash(t("ui.clipWaiting", { src: clip.src, ms }));
    }
  }

  /**
   * 원곡 어긋남을 ms만큼 옮긴다 (마디 지우기와 그 실행 취소·다시 실행). 원곡을 불러오지 않았으면
   * 프로젝트에 적힌 맞춤값을 옮겨, 나중에 그 원곡을 불러와도 지운 뒤 곡과 맞게 한다
   */
  function moveReference(ms: number, name: string | undefined) {
    if (ms === 0 || name === undefined) return;
    // 같은 이름의 원곡만 옮긴다 (그 사이 원곡을 빼고 다른 파일을 불러왔으면 그 파일은 그대로)
    if (reference?.name === name) {
      // 재생이 고친 곡을 따라가지 않으면(바로 듣기 꺼짐) 지금 울리는 옛 곡에 맞춰 둔 원곡을 다음 재생부터 옮긴다
      setReferenceOffset(reference.offsetMs + ms, !playing || liveEditOn());
    }
    // 프로젝트 맞춤값도 같은 원곡이면 함께 옮겨, 원곡을 뺐다 다시 불러와도 맞게 한다
    if (savedFits.reference?.name === name) savedFits = { ...savedFits, reference: { ...savedFits.reference, offsetMs: savedFits.reference.offsetMs + ms } };
  }

  /**
   * 배경 영상 어긋남을 ms만큼 옮긴다 (마디 편집과 그 실행 취소·다시 실행). 원곡처럼 같은 이름 영상만 옮기고,
   * 프로젝트에 적힌 같은 영상의 맞춤값도 함께 옮겨 나중에 그 영상을 다시 열어도 맞게 한다
   */
  function moveVideo(ms: number, name: string | undefined) {
    if (ms === 0 || name === undefined) return;
    if (video && videoName === name) video = { ...video, offset: shiftVideoOffset(video.offset, ms) };
    if (savedFits.video?.name === name) savedFits = { ...savedFits, video: { ...savedFits.video, offset: shiftVideoOffset(savedFits.video.offset, ms) } };
  }

  /** 마디 편집이 옮길 배경 영상: 연 영상, 없으면 프로젝트에 적힌 맞춤값 (둘 다 없으면 undefined) */
  function videoTarget(): { name: string; offset: number; duration: number | undefined } | undefined {
    if (video && videoName) return { name: videoName, offset: video.offset, duration: videoDuration };
    const v = savedFits.video;
    return v ? { name: v.name, offset: v.offset, duration: undefined } : undefined;
  }

  /** 마디 편집 때 원곡 대조 위치와 배경 영상 위치를 어떻게 맞출지 (없는 쪽은 undefined) */
  interface BarEditPlan {
    readonly reference?: ReferenceShiftPlan | undefined;
    readonly video?: ReferenceShiftPlan | undefined;
  }

  /** 곡에서 spans 구간을 지울 때 원곡 대조 위치를 어떻게 맞출지. 원곡(맞춤값)이 없으면 undefined */
  function deleteReferencePlan(target: Song, spans: readonly (readonly [Rat, Rat])[]): ReferenceShiftPlan | undefined {
    const offsetMs = reference?.offsetMs ?? savedFits.reference?.offsetMs;
    if (offsetMs === undefined || spans.length === 0) return undefined;
    return referenceShiftForDelete(target, spans, offsetMs / 1000, reference?.duration);
  }

  /** 곡에서 spans 구간을 지울 때 배경 영상 위치를 어떻게 맞출지 (원곡과 같은 규칙). 영상(맞춤값)이 없으면 undefined */
  function deleteVideoPlan(target: Song, spans: readonly (readonly [Rat, Rat])[]): ReferenceShiftPlan | undefined {
    const v = videoTarget();
    if (!v || spans.length === 0) return undefined;
    return referenceShiftForDelete(target, spans, v.offset, v.duration);
  }

  function deletePlan(target: Song, spans: readonly (readonly [Rat, Rat])[]): BarEditPlan {
    return { reference: deleteReferencePlan(target, spans), video: deleteVideoPlan(target, spans) };
  }

  /** at에 length만큼 마디를 넣을 때 원곡·배경 영상 위치를 어떻게 맞출지 */
  function insertPlan(target: Song, at: Rat, length: Rat): BarEditPlan {
    const offsetMs = reference?.offsetMs ?? savedFits.reference?.offsetMs;
    const v = videoTarget();
    return {
      reference: offsetMs === undefined ? undefined : referenceShiftForInsert(target, at, length, offsetMs / 1000, reference?.duration),
      video: v ? referenceShiftForInsert(target, at, length, v.offset, v.duration) : undefined,
    };
  }

  /** 어긋남 하나로 맞출 수 없는 쪽을 알리는 글 (원곡·영상 차례). 모두 맞췄으면 빈 글 */
  function barEditOffNotice(kind: "insert" | "delete", plan: BarEditPlan): string {
    const out: string[] = [];
    const r = plan.reference?.brokenBar;
    const v = plan.video?.brokenBar;
    if (r !== undefined) out.push(t(kind === "insert" ? "ui.insertBarReferenceOff" : "ui.deleteBarsReferenceOff", { bar: r }));
    if (v !== undefined) out.push(t(kind === "insert" ? "ui.insertBarVideoOff" : "ui.deleteBarsVideoOff", { bar: v }));
    return out.join(" ");
  }

  /**
   * 마디를 지우거나 넣는 명령을 실행 취소 한 칸으로 넣는다. 고친 자리가 원곡·배경 영상보다 앞(또는 곡 처음)이면
   * 그 위치도 지운(넣은) 만큼 옮기고, 그 옮김을 명령에 붙여 실행 취소·다시 실행이 함께 되돌린다. 곡이 바뀌어 기록에 넣었으면 true
   */
  function commitBarEdit(command: Command, plan: BarEditPlan, moveFixed: (list: readonly Rat[]) => Rat[], task?: AutoTask): boolean {
    const ms = plan.reference ? shiftMs(plan.reference.shiftSec) : 0;
    const videoMs = plan.video ? shiftMs(plan.video.shiftSec) : 0;
    const was = history?.song;
    const name = reference?.name ?? savedFits.reference?.name;
    const vName = videoTarget()?.name;
    const next = commitBig(task, withReferenceShift(command, ms, name, { ms: videoMs, name: vName }));
    // 거절했거나 바뀐 것이 없으면(기록에 안 들어감) 어긋남도 그대로 둔다
    if (!next || next === was) return false;
    moveReference(ms, name);
    moveVideo(videoMs, vName);
    keepFixedAcross(moveFixed(splitFixed));
    return true;
  }

  function setReferenceVolume(volume: number) {
    if (!reference) return;
    reference = { ...reference, volume };
    engine.setReferenceVolume(volume);
  }

  /** 원곡 음높이 조절 (듣기만 바꾼다. 실행 취소 기록 밖, 원곡마다 맞춤값에 남는다) */
  function setReferencePitch(pitch: ReferencePitch) {
    if (!reference) return;
    const { semitones: _s, cents: _c, ...rest } = reference;
    reference = { ...rest, ...pitchFields(pitch) };
  }
  const referencePitch = $derived(clampPitch(reference?.semitones, reference?.cents));

  function removeReference() {
    // 지금 맞춘 어긋남·크기를 프로젝트 맞춤값에 남겨, 같은 원곡을 다시 불러오면 그대로 쓰고 마디 지우기 실행 취소도 맞게 옮긴다
    // (곡에 다른 원곡의 맞춤값이 적혀 있으면 그것을 지킨다: 잘못 불러온 원곡을 뺐을 때)
    if (reference) savedFits = { ...savedFits, reference: keptFit(savedFits.reference, referenceFitOf(reference)) };
    closeReference();
  }
  /** 원곡을 닫는다 (맞춤값은 남기지 않는다. 곡을 바꿀 때는 앞 곡 것이라 새 곡에 남기지 않는다) */
  function closeReference() {
    engine.clearReference();
    dropSoundMap();
    soundMapOn = false;
    soundMapBeside = false;
    reference = undefined;
    referenceCutPlan = undefined;
    cutVideoPicked = new Map();
    referenceFile = undefined;
    referenceVideoOpen = false;
    referencePeaks = undefined;
    referencePower = undefined;
    referenceAlign = undefined;
    loudnessOpen = false;
  }

  function removeVideo() {
    // 원곡 빼기와 같이 지금 맞춤값을 남겨, 같은 영상을 다시 열면 그대로 쓰고 마디 편집 실행 취소도 맞게 옮긴다
    // (곡에 다른 영상의 맞춤값이 적혀 있으면 그것을 지킨다: 잘못 고른 영상을 뺐을 때)
    if (video && videoName) savedFits = { ...savedFits, video: keptFit(savedFits.video, videoFitOf(videoName, video)) };
    closeVideo();
  }
  /** 배경 영상을 닫는다 (맞춤값은 남기지 않는다. 곡을 바꿀 때는 앞 곡 것이라 새 곡에 남기지 않는다) */
  function closeVideo() {
    if (video) URL.revokeObjectURL(video.url);
    video = undefined;
    videoName = "";
    videoDuration = undefined;
    autoSpeed = undefined;
    fitOnLoad = undefined;
    videoPlay = false;
  }
  /** 타브에서 화음 음을 넣다가 트랙을 더할 수 있는 한도 (악기별 게임 한도, 오르골·축음기 3) */
  const tabMaxTracks = $derived.by(() => {
    const p = song?.players.find((pl) => pl.id === tabScore);
    return maxChordsOf(profile, p?.instrument.canonical);
  });
  /** 고른 트랙의 악보. 타브 튜닝은 이 악보 것을 보이고 바꾼다 */
  const tabScore = $derived(song?.tracks.find((t) => t.id === activeTrackId)?.playerId);
  // 악보마다 고른 튜닝은 곡의 악보(Player.tab)에 있어 실행 취소·다시 실행을 곡과 함께 따른다. 고르지 않은 악보는 tuningName·capo
  const scoreTuning = $derived.by<ScoreTuning>(() => scoreTuningOf(song?.players.find((p) => p.id === tabScore)?.tab) ?? { tuning: tuningName, capo });
  const tuning = $derived<TabTuning>({ ...STANDARD_TUNING, strings: tuningStrings(scoreTuning), capo: scoreTuning.capo });
  /** 악보마다 그 악보 튜닝으로 타브 화면과 같이 놓은 줄 (음 id → 줄, 켜진 트랙) */
  function songTabStrings(s: Song): Map<string, number> {
    const out = new Map<string, number>();
    for (const p of s.players) {
      const st = scoreTuningOf(p.tab) ?? { tuning: tuningName, capo };
      const tun: TabTuning = { ...STANDARD_TUNING, strings: tuningStrings(st), capo: st.capo };
      for (const [id, str] of tabStringsOf(s.tracks.filter((tr) => tr.playerId === p.id && !tr.mute), tun)) out.set(id, str);
    }
    return out;
  }
  function setScoreTuning(change: Partial<ScoreTuning>) {
    if (tabScore === undefined) {
      // 직접 입력 튜닝은 악보에만 적는다 (악보가 없으면 고를 칸도 없다)
      if (change.tuning && change.tuning !== CUSTOM_TUNING) tuningName = change.tuning;
      if (change.capo !== undefined) capo = change.capo;
      return;
    }
    // 튜닝은 보는 방법이라 실행 취소 기록에 넣지 않는다 (음소거처럼). 되돌리기가 튜닝을 표준으로 돌리지 않게
    if (!history) return;
    const next = setPlayerTab(tabScore, { ...scoreTuning, ...change }).apply(history.song);
    if (next !== history.song) sync(history.amend(next));
  }


  const profile = $derived(song ? songProfile(song) : newSongProfile());
  /** 화면 강조색이 따르는 게임: 열린 곡의 게임, 곡이 없으면 새로 만들 곡의 게임. 게임을 고르는 화면이 없으면 늘 처음 색 */
  const themeGame = $derived(gameChoiceOn() ? gameKind(profile.id) : "mobile");
  // 곡의 게임이 바뀌면 롤·타브·오선보가 그리기 전에 색부터 바뀌어야 한다. 그리기 효과보다 먼저 도는 pre로 건다
  $effect.pre(() => {
    // 모던 미니멀은 시스템 밝기에 따라 이름이 바뀐다 (읽어 두어 바뀌면 다시 건다)
    applyAppearance(appearance, document.documentElement, { systemDark, coarse: coarseNow, game: themeGame });
    uiScaleNow.factor = appearance.uiScale / 100;
  });
  /** 격자·새 음 길이에 쓰는 한도: 실험실 "게임 밖 길이 허용"을 켜면 게임보다 한 단계 짧은 칸(모바일 1/128·1/96)까지 */
  const gridLimit = $derived(editLimit(profile.length, labs.on));
  /** 고를 수 있는 새 음 길이: 게임 음길이 한도(곡 프로필)로 거른 목록. 고른 길이가 목록 밖이면(프로필이 바뀜 등) 격자로 */
  /** 정해 둔 잇단음 길이 ("20"). 게임이 받지 못하면(곡 프로필이 바뀜 등) 없다 */
  const tupletLength = $derived(tupletFits(tupletPrefs.tuplet, profile.length) ? tupletName(tupletPrefs.tuplet) : undefined);
  /** 잇단음 길이와, 파일에서 읽은 지금 길이(다른 잇단음)도 게임이 받으면 목록에 둔다 */
  const noteLengths = $derived(withLengths(lengthsFor(gridLimit), [...(tupletLength ? [tupletLength] : []), noteLength], gridLimit));
  /**
   * 고를 수 있는 격자: 목록 칸 + 잇단음 칸 + 새 음 길이에 맞는 칸(l20.이면 1/40) + 지금 격자.
   * 새 음을 같은 길이로 이어 넣을 자리가 칸에 맞아야 롤에서 눌러 넣고 고칠 수 있다.
   * 칸 하나가 게임 최단 토막보다 짧은 격자(1/128 등)는 게임 밖 길이를 허용할 때만 넣는다 (gridLimit)
   */
  const divisions = $derived(
    gridDivisions(GRID_DIVISIONS, [...(tupletLength ? [tupletGrid(tupletPrefs.tuplet)] : []), ...(noteLength !== "grid" ? [noteLengthOf(noteLength, 1).d] : []), division], gridLimit),
  );
  $effect(() => {
    if (!noteLengths.includes(noteLength)) noteLength = "grid";
  });
  // 곡 프로필이 바뀌어(PC 곡 → 모바일 곡) 지금 격자를 쓸 수 없으면 같은 갈래의 쓸 수 있는 칸으로 (1/128 → 1/64)
  $effect(() => {
    const fit = fitGridDivision(division, gridLimit);
    if (fit !== division) division = fit;
  });
  /** 피아노롤에 보일 음 높이: C0~B8 (게임 프로필의 옥타브 범위가 더 좁으면 그 안) */
  const pitchRange = $derived<readonly [number, number]>([
    Math.max(12, (profile.octave.min + 1) * 12),
    Math.min(119, (profile.octave.max + 1) * 12 + 11),
  ]);
  /**
   * 번호로만 아는 악기(추가 사운드팩의 #42.3 등)의 실제 악기. 재생과 같은 해석으로 진단·롤 음역을 정한다.
   * 올린 팩에 따라 달라지므로 팩 목록이 바뀌면 새 함수가 되어 진단과 롤을 다시 계산한다
   */
  const canonicalOf = $derived.by<CanonicalOf>(() => {
    void packs;
    return (instrument, program, pack) => engine.canonicalOf(instrument, program, pack);
  });
  // 실험실: 소리 줄어듦 알림(fadeDb)과 연주 누락음(voiceDrop, 늘 켬)은 옵션으로 검사에 더한다
  // 음이 많은 곡에서는 잇달아 고치는 동안 검사를 미루고 손이 멈추면 한 번만 한다 (AnalysisGate). 그동안 MML 글과 검사 목록은 바로 전 것을 보인다
  const analysisGate = new AnalysisGate<{ readonly profile: GameProfile; readonly canonicalOf: CanonicalOf; readonly fade: boolean; readonly tempoFold: boolean }, ReturnType<typeof analyzeSong>>();
  let analysisTurn = $state(0);
  const analyzed = $derived.by(() => {
    void analysisTurn;
    if (!song) return undefined;
    const s = song;
    const key = { profile, canonicalOf, fade: fadeOn(), tempoFold: tempoFoldOn() };
    // 글이나 결과를 바로 쓰는 창이 열려 있으면 미루지 않는다. 편집기에서 치는 중이면 옛 글이 친 글과 섞이지 않게 늘 바로 한다
    const mayHold = !outputOpen && !fitOpen && !document.activeElement?.closest(".cm-editor");
    return analysisGate.read(
      s,
      key,
      (a, b) => a.profile === b.profile && a.canonicalOf === b.canonicalOf && a.fade === b.fade && a.tempoFold === b.tempoFold,
      mayHold,
      () => {
        stallLog.action("check");
        return analyzeSong(s, key.profile, { canonicalOf: key.canonicalOf, ...(key.fade ? { fadeDb: FADE_DB } : {}), voiceDrop: true, ...(key.tempoFold ? { tempoAtLimit: true } : {}) });
      },
    );
  });
  const analysis = $derived(analyzed?.result);
  $effect(() => {
    void [song, analyzed];
    if (!analysisGate.held) return;
    const timer = setTimeout(() => {
      analysisGate.release();
      analysisTurn++;
    }, analysisGate.wait);
    return () => clearTimeout(timer);
  });
  /** 미뤄 둔 검사를 지금 한다: 롤 밖을 누르거나(단추를 키로 누를 때도) MML 편집기로 들어가기 앞, 글 자리를 셈하기 앞 (옛 글을 보고 고치면 방금 넣은 음을 잃는다) */
  function settleAnalysis() {
    if (!analysisGate.held) return;
    analysisGate.release();
    analysisTurn++;
    flushSync();
  }
  $effect(() => {
    const onpress = (e: Event) => {
      if (!(e.target instanceof HTMLCanvasElement)) settleAnalysis();
    };
    const onfocus = (e: Event) => {
      if (e.target instanceof Element && e.target.closest(".cm-editor")) settleAnalysis();
    };
    window.addEventListener("pointerdown", onpress, true);
    // Enter·Space로 누른 단추에는 pointerdown이 없다 (MML 키판은 편집기에 초점을 주지 않고 글을 넣는다)
    window.addEventListener("click", onpress, true);
    window.addEventListener("focusin", onfocus, true);
    return () => {
      window.removeEventListener("pointerdown", onpress, true);
      window.removeEventListener("click", onpress, true);
      window.removeEventListener("focusin", onfocus, true);
    };
  });
  // 악보 하나에 담는 트랙 수는 악기마다 (오르골 3)
  const chordsOf = $derived((playerId: string) => maxChordsOf(profile, song?.players.find((p) => p.id === playerId)?.instrument.canonical));
  const groups = $derived(song ? scoreGroups(song, chordsOf) : []);
  /** 둘이 나눠 연주하는 악보와 여러 대로 나뉜 오르골·축음기의 이름표 (트랙 목록과 오선보) */
  const parts = $derived(song ? partTags(song, groups, profile, labs.on, { say: t, instrument: instrumentName }) : undefined);
  /** 실험실 duoPlay: 이 악보를 둘이 나눠 연주하게 켜고 끈다 (메뉴·명령 찾기·MML로 내보내기 창이 같은 값을 바꾼다) */
  function setDuo(playerId: string, on: boolean) {
    runIfChanged(setDuoPlay(playerId, on, t("ui.duoPlay")));
    // 붙여넣은 직후 요약의 인원이 달라졌다
    dropSummary();
    flash("");
  }
  function duoItem(): MenuAction | undefined {
    if (!profile.ensembleSeats) return undefined;
    const id = song?.tracks.find((tr) => tr.id === activeTrackId)?.playerId ?? song?.players[0]?.id;
    const block = song && id ? duoPlayBlock(song, id, profile) : undefined;
    const on = !!song && !!id && duoPlays(song, id, profile);
    return {
      label: t("ui.duoPlay"),
      title: duoBlockText(block, profile, t) ?? t("ui.labDuoPlayHelp"),
      checked: on,
      disabled: !song || !id || block !== undefined,
      run: () => id && setDuo(id, !on),
    };
  }
  /**
   * 트랙마다 내보낼 때(악보 단위로 다시 쓴 게임 글) 글자 수. 원문은 주석·줄바꿈·겹친 v·l까지 세어 게임 글보다 길 수 있어
   * 트랙 목록·편집기·상태줄의 한도 표시는 이 수로 한다. 다시 쓰기는 무거우므로 고친 뒤 잠깐 쉬었을 때 센다 (처음 열 때는 바로)
   */
  let exportCount = $state.raw<{ readonly song: Song; readonly chars: ReadonlyMap<string, number>; readonly limits: ReadonlyMap<string, number> } | undefined>(undefined);
  const exportChars = $derived(exportCount?.chars);
  /** 트랙마다 글자 수 한도: 붙여넣는 자리마다 한도가 다른 게임이면 그 트랙 자리의 한도 (아직 안 셌으면 트랙 한도) */
  const charLimitOf = $derived((trackId: string) => exportCount?.limits.get(trackId) ?? widestLimit(profile));
  $effect(() => {
    const s = song;
    const chords = chordsOf;
    const pasteLimit = profile.maxChordsPerPlayer;
    const limit = widestLimit(profile);
    if (!s) {
      exportCount = undefined;
      return;
    }
    const count = () => {
      try {
        const r = gameChars(s, chords, pasteLimit, limit);
        exportCount = { song: s, chars: r.counts, limits: r.limits };
      } catch {
        exportCount = undefined;
      }
    };
    // 다른 곡을 열었거나 트랙이 늘고 줄면 바로 센다 (옛 곡의 수를 잠깐이라도 보이지 않게)
    const before = untrack(() => exportCount);
    const same = before !== undefined && before.song.meta === s.meta && before.song.tracks.length === s.tracks.length && before.song.tracks.every((t, k) => t.id === s.tracks[k]!.id);
    const timer = setTimeout(count, same ? EXPORT_CHARS_DELAY_MS : 0);
    return () => clearTimeout(timer);
  });
  /** 멜로디 트랙 (음량 레인 여러 트랙 그리기) */
  const melodyIds = $derived(song ? melodyTrackIds(song, groups) : new Set<string>());
  /** 편집 중인 트랙과 함께 선택한 트랙 (트랙 목록 Ctrl+클릭, 트랙 메뉴). MML 볼륨(v) −/+가 함께 바꾸고 볼륨 레인에 함께 그린다 */
  let laneExtra = $state<readonly string[]>([]);
  function toggleLaneTrack(id: string) {
    if (id === activeTrackId) return;
    laneExtra = laneExtra.includes(id) ? laneExtra.filter((x) => x !== id) : [...laneExtra, id];
  }
  /** 함께 선택한 트랙 id (편집 중인 트랙 포함, 곡 순서). 함께 선택한 것이 없으면 undefined */
  const togetherIds = $derived.by(() => {
    if (!song || !activeTrackId) return undefined;
    const ids = song.tracks.filter((tr) => tr.id === activeTrackId || laneExtra.includes(tr.id)).map((tr) => tr.id);
    return ids.length > 1 ? ids : undefined;
  });
  /** 음량 레인 한 획이 여러 트랙을 바꿀 때 (잠근 트랙은 뺀다) */
  function editVolumes(changes: { trackId: string; notes: Note[] }[], label: string) {
    const open = changes.filter((c) => editable(c.trackId));
    if (open.length > 0) commit(setTracksNotes(open, label));
  }
  // 트랙 색은 지금 보이는 테마(밝게·어둡게)에 맞춘 짝을 쓴다
  const paletteTheme = $derived(paletteThemeOf(appearance, systemDark));
  const colors = $derived(song ? trackColors(song, groups, colorScheme, paletteTheme, appearance.calm) : new Map<string, string>());
  // 악보마다 톤 (1.1.0에 정식): 새 트랙·새 악보·다른 곡 더하기가 악보마다 톤으로 색을 받는다 (명령이 읽는 값이라 먼저 맞춘다)
  setScoreTones(true);
  /** 가져온 곡(MIDI·MusicXML·MML 글·3MLE·마비꼬)의 색: 악보마다 톤으로 칠한다 (악보가 하나면 지금 6색 그대로) */
  const importColors = (s: Song): Song => paintByScore(s);
  // 롤 레이어에 따라 그릴 트랙 (고른 트랙은 롤이 항상 그린다)
  const rollTracks = $derived.by(() => {
    const layer =
      layerNow === "all" || !activeTrackId
        ? undefined
        : layerNow === "track"
          ? [activeTrackId]
          : layerNow === "part" && song
            ? (scoreParts(song, { drums: drumStaffOn() }).find((p) => p.trackIds.includes(activeTrackId!))?.trackIds ?? [activeTrackId])
            : (groups.find((g) => g.trackIds.includes(activeTrackId!))?.trackIds ?? [activeTrackId]);
    if (hiddenIds.size === 0) return layer;
    // 눈을 끈 트랙은 롤에서 뺀다 (고른 트랙은 늘 보인다)
    return (layer ?? song?.tracks.map((tr) => tr.id) ?? []).filter((id) => id === activeTrackId || !hiddenIds.has(id));
  });
  /** 오선보에 그릴 트랙: 드럼보로 모아 보기가 켜져 있으면 레이어가 "악보"여도 다른 악보의 타악기까지 (눈을 끈 트랙은 뺀다). "선택한 트랙"은 그 트랙만 */
  const staffTracks = $derived(rollTracks && song && layerNow !== "track" && drumStaffOn() ? withAllDrums(song, rollTracks, hiddenIds) : rollTracks);
  // 재생 커서와 반복 구간(온음표 단위). 피아노롤에서 Shift+클릭 / Shift+끌기
  let cursor = $state<number | undefined>(undefined);
  /**
   * 편집 위치를 분수로 정확히 알 때(검사 위치·MIDI 입력·붙여넣기 끝) 그 값. 화면 커서(cursor)는 그리기용 소수라,
   * 편집에 쓸 때는 cursor가 이 값 그대로면 이 분수를, 다르면(사용자가 화면에서 옮김) 칸에 맞춘 값을 쓴다
   */
  let cursorExact = $state.raw<Rat | undefined>(undefined);
  function setCursor(at: Rat) {
    cursorExact = at;
    cursor = toFloat(at);
  }
  /** 편집 커서 (분수, 오선보 음 넣기가 넣을 자리) */
  const cursorExactAt = $derived.by(() => (cursor === undefined ? undefined : editCursor()));
  /** 편집에 쓸 커서 위치 (분수). l7처럼 칸에 안 맞는 자리도 반올림하지 않는다 */
  function editCursor(): Rat | undefined {
    if (cursor === undefined) return undefined;
    return cursorExact && toFloat(cursorExact) === cursor ? cursorExact : asRat(cursor);
  }
  let loop = $state<readonly [number, number] | undefined>(undefined);
  /**
   * 반복 구간을 잡을 때의 격자로 맞춘 분수 끝점. 그 뒤 격자를 바꾸면 화면 소수(loop)를 새 격자로 되돌릴 수 없어
   * 1/960로 반올림되고, 마디선이 1/960에 안 맞는 곡(실제 시간 지키며 t140→t120 등)에서는 고른 마디 밖 마디까지 걸린다.
   * 그래서 잡을 때 분수를 기억하고, loop가 그 값 그대로면 이 분수를 쓴다 (editCursor와 같은 방식)
   */
  let loopExact = $state.raw<readonly [Rat, Rat] | undefined>(undefined);
  function setLoop(range: readonly [number, number] | undefined) {
    loop = range;
    if (range) {
      loopExact = [asRat(range[0]), asRat(range[1])];
      // 반복 구간 긋기 단추는 한 번 긋고 꺼진다 (켜 둔 채 펜으로 누르다 또 생기지 않게)
      loopDraw = false;
    }
  }
  /** 분수로 정한 반복 구간 (격자로 반올림하지 않는다) */
  function setLoopExact(range: readonly [Rat, Rat]) {
    loop = [toFloat(range[0]), toFloat(range[1])];
    loopExact = range;
    loopDraw = false;
  }
  /** 선택한 음(없으면 편집 커서)이 든 마디를 반복 구간으로. 끌어서 긋지 않는 오선보에서도 구간을 잡는 길이다 */
  function loopBars(): boolean {
    if (!song) return false;
    const picked = pickedNotes();
    const at = editCursor() ?? ZERO;
    const from = picked.reduce((m, n) => (cmp(n.start, m) < 0 ? n.start : m), picked[0]?.start ?? at);
    const to = picked.reduce((m, n) => (cmp(add(n.start, n.dur), m) > 0 ? add(n.start, n.dur) : m), from);
    const range = barRange(song.timeSig, [from, to]);
    setLoopExact(range);
    flash(t("ui.loopBarsDone", { bars: barLabel(song.timeSig, range) }));
    return true;
  }
  /**
   * 반복 구간 긋기 단추: 켜면 마디 번호 줄을 끌어 반복 구간을 정한다. 아이패드에서 펜으로 마디 번호 줄을 누를 때
   * 조금만 미끄러져도 반복 구간이 생겨, 펜·손가락은 이것을 켰을 때만 긋는다 (마우스 끌기·Shift+끌기는 그대로)
   */
  let loopDraw = $state(false);
  /** 편집에 쓸 반복 구간 (분수). 없으면 undefined */
  function loopRat(): readonly [Rat, Rat] | undefined {
    return loopEnds(loop, loopExact, asRat);
  }
  /** 이번 재생을 시작한 곡 시각(초). position은 여기서부터 흐른 시간 */
  const playing = $derived(playback.playing);
  // 실험실 "재생 중 고친 것 바로 듣기": 재생 중에 곡이 바뀌면(악기·세기·음, 되돌리기 포함) 멈추지 않고 이어 붙인다
  $effect(() => {
    const s = song;
    // 구간 녹음 중에는 녹음할 자리를 비운 곡을 들려주므로 진짜 곡으로 바꾸지 않는다
    if (!s || !playing || punching || tapEntry.punchRange || !liveEditOn()) return;
    const l = loop;
    untrack(() => playback.followEdit(s, l));
  });
  $effect(() => {
    if (playing) videoPlay = false;
  });
  /**
   * 롤 녹화 중의 곡 시각(초): 녹화 시계(Engine.captureSeconds)를 구간 표(recordPhase)로 거른 값. 녹화 중이 아니면 undefined.
   * 녹화하는 동안은 보기들이 받는 재생 위치·배경 영상 시각을 이 값으로 바꿔, 화면·타브 복사·배경 영상이 파일 속 소리와 같은 시계를 쓴다
   */
  let recordAt = $state<number | undefined>(undefined);
  const songSeconds = $derived(recordAt ?? playback.seconds);
  // 구간 순서 바꾸기 창에서 듣는 곡은 지금 곡과 순서가 달라 따라갈 자리가 없다. 재생 자리는 그 창이 보인다
  const playhead = $derived.by(() => (recordAt !== undefined && song ? secondsToWhole(song.tempo, recordAt) : sectionOrder || (playback.playing && drumLooping) ? undefined : playback.playhead(song)));
  /** 화면 위치(소수) → 분수. 지금 격자 칸에 있으면 그 칸 그대로(1/28 등), 아니면 1/960 칸 */
  const asRat = (time: number) => exactTime(time, division);
  // 동시발음 모니터: 재생 중이면 재생선, 아니면 커서 자리. 곡 전체 최대도 함께
  const peak = $derived(song ? peakPolyphony(song) : { count: 0, at: 0 });
  const nowAt = $derived(playhead ?? cursor);
  /** 멈춘 뒤에도 MML 입력창에 그 자리 음 표시 (기억, 기본 켬) */
  const PAUSE_MARK_KEY = "mmlce.pauseMark";
  let pauseMark = $state(loadStored(PAUSE_MARK_KEY, (raw) => raw !== "0"));
  function togglePauseMark() {
    pauseMark = !pauseMark;
    saveStored(PAUSE_MARK_KEY, pauseMark ? "1" : "0");
  }
  /** 오선보 칸: 편집기 위 칸 (기억, 기본 끔) */
  const STAFF_KEY = "mmlce.staffView"; // diagnosticReport.ts도 이 키를 읽는다
  let staffOn = $state(loadStored(STAFF_KEY, (raw) => raw === "1"));
  const staffShown = $derived(staffOn && viewMode !== "staff");
  function toggleStaff() {
    staffOn = !staffOn;
    saveStored(STAFF_KEY, staffOn ? "1" : "0");
  }
  /** 오선보에서 음을 누르면: 그 트랙을 고르고 그 음으로 (피아노롤은 그 음을 고르고, 타브는 커서를 옮긴다) */
  function pickFromStaff(trackId: string, noteId: string) {
    // 큰보표는 악보의 트랙을 합쳐 그려서, 누른 음이 단의 대표 트랙이 아닌 다른 트랙 음일 수 있다
    const has = (tr: { notes: readonly { id: string }[] }) => tr.notes.some((n) => n.id === noteId);
    const given = song?.tracks.find((tr) => tr.id === trackId);
    const track = given && has(given) ? given : song?.tracks.find(has);
    const note = track?.notes.find((n) => n.id === noteId);
    if (!track || !note) return;
    // 오선보 보기에서 누르면 고칠 수 있게 피아노롤로 바꾼 뒤 그 음을 고른다 (롤이 만들어진 다음 고르도록 먼저 그린다)
    if (viewMode === "staff") {
      showView("roll");
      flushSync();
    }
    goToCheck(track, note);
    if (viewMode === "tab") tab?.moveCursorTo(note.start);
  }
  // 재생 중 트랙 글에서 지금 울리는 음 (고른 트랙). 음이 바뀔 때만 새 값을 낸다.
  // "멈춘 자리 MML에 표시"를 켜면 멈춘 뒤에도 커서(일시정지한 자리) 음을 표시한다
  const markAt = $derived(playhead ?? (pauseMark ? cursor : undefined));
  const playingSpans = $derived.by(() => {
    const out = new Map<string, readonly [number, number]>();
    const at = markAt;
    // 편집기에 보이는 글의 곡으로 셈한다 (검사를 미루는 동안은 바로 전 곡)
    const shown = analyzed?.song;
    if (!shown || at === undefined) return out;
    // 편집기에 열린 트랙만 (고른 트랙 + 아래 편집기들)
    for (const id of [activeTrackId, ...extraTrackIds]) {
      const tr = shown.tracks.find((x) => x.id === id);
      const span = tr ? spanAt(textTimeline(shown, tr), at) : undefined;
      if (tr && span) out.set(tr.id, span);
    }
    return out;
  });
  const soundingNow = $derived(song && nowAt !== undefined ? soundingAt(song, nowAt) : undefined);
  // 위쪽 시계: 지금 템포(재생선 또는 커서 자리)와 곡 전체 길이.
  // 첫 템포보다 앞(곡 처음에 t를 적지 않은 곡)은 게임처럼 기본 t120
  const tempoNow = $derived.by(() => {
    if (!song) return undefined;
    return bpmAt(song.tempo, nowAt ?? 0);
  });
  const totalSeconds = $derived.by(() => {
    if (!song) return 0;
    let end = rat(0);
    for (const tr of song.tracks) for (const n of tr.notes) if (cmp(add(n.start, n.dur), end) > 0) end = add(n.start, n.dur);
    return positionToSeconds(song.tempo, end);
  });
  const clockNow = $derived(playing ? songSeconds : song && cursor !== undefined ? positionToSeconds(song.tempo, asRat(cursor)) : 0);

  /** restore: 실행 취소·다시 실행일 때만 true. 사라진 트랙 대신 그 전에 보던 트랙으로 돌아간다 */
  function sync(next: Song, restore = false) {
    song = next;
    // 고른 트랙이 사라지면: 실행 취소·다시 실행은 그 전에 보던 트랙으로 (새 악보를 되돌리면 첫 악보가 아니라 보던 악보·튜닝으로), 그 밖에는 첫 트랙
    if (activeTrackId !== undefined && !next.tracks.some((tr) => tr.id === activeTrackId)) {
      const live = new Set(next.tracks.map((tr) => tr.id));
      activeTrackId = (restore ? [...recentTrackIds].reverse().find((id) => live.has(id)) : undefined) ?? next.tracks[0]?.id;
    }
    // 지운 트랙은 음량 레인 같이 그리기에서도 뺀다 (같은 id로 다시 더한 트랙에 선택이 이어지지 않게)
    if (laneExtra.some((id) => !next.tracks.some((tr) => tr.id === id))) laneExtra = laneExtra.filter((id) => next.tracks.some((tr) => tr.id === id));
    canUndo = history?.canUndo ?? false;
    canRedo = history?.canRedo ?? false;
  }

  function editText(trackId: string, text: string, task?: AutoTask) {
    if (!history) return;
    const track = history.song.tracks.find((tr) => tr.id === trackId);
    // 편집기가 닫히며 남은 입력을 저장할 때 그 트랙이 이미 지워졌을 수 있다
    // 그대로인지는 화면에 보이던 글(trackSource)과 견준다. 다른 게임 셈으로 쓴 원문이 남은 곡에서는 원문과 보이는 글이 다르다
    if (!track || trackSource(history.song, track).text === text || !editable(trackId) || picking) return;
    // MML 글 직접 입력은 검사하지 않는다: 쓴 글이 곧 출력이고, 입력하는 중간 글을 거절하면 타이핑이 막힌다 (굳음 검사는 History가 늘 한다)
    if (!commitBig(task, setTrackText(trackId, text), { unchecked: true })) return;
    // 고친 글을 곡과 맞추지 못해 트랙 전체를 글에서 읽었으면(PC 틱 셈) 틱 값이 된 음 수를 알린다 (조용히 굳지 않게)
    const frozen = lastTextFrozen();
    if (frozen > 0) refuse(t("ui.textFrozen", { count: frozen }));
  }

  /**
   * 타브 붙이기: 있는 트랙의 바뀐 음과 이 악보에 더할 새 트랙(트랙 나눔 그대로 붙인 화음)을 한 명령으로 (실행 취소 한 칸).
   * 새 트랙은 고른 트랙에 따로 정한 악기를 따른다 (타브 입력이 트랙을 더할 때와 같다)
   */
  function pasteLayers(base: Song, changes: { trackId: string; notes: Note[] }[], added: Note[][], playerId: string, label: string): Command {
    const instrument = base.tracks.find((tr) => tr.id === activeTrackId && tr.playerId === playerId)?.instrument;
    const command: Command = {
      label,
      apply(song) {
        let next = changes.length > 0 ? setTracksNotes(changes, label).apply(song) : song;
        for (const notes of added) {
          const n = next.tracks.filter((tr) => tr.playerId === playerId).length + 1;
          next = addTrackWithNotes(playerId, t("ui.newTrackName", { n }), notes, label, instrument).apply(next);
        }
        return next;
      },
      invert: (before) => ({ label, apply: () => before, invert: () => command }),
    };
    return command;
  }

  /**
   * 새 곡의 실행 취소 기록. 모든 편집이 지나는 run에 쓸 수 없는 길이 검사(guardEdit)를 건다.
   * 곡은 게임과 상관없이 늘 정확한 분수라 편집 결과를 틱 칸에 맞추지 않는다 (틱 모양은 글을 쓸 때 gameView가 계산한다)
   */
  /**
   * 기록의 다듬기: 원문을 잃은 트랙의 주석·줄바꿈 지키기(keepTrackComments) 다음에 작업 메모와 글 속 주석 맞추기(settleCommentMemos).
   * 실험실을 켰으면 바뀐 트랙 가운데 아직 옮기지 않은 트랙의 주석을 메모로 옮긴다 (MML 칸에서 처음 쓴 주석 포함)
   */
  function settleEdit(before: Song, after: Song, command: Command): Song {
    return settleCommentMemos(before, keepTrackComments(before, after, command), command, { link: true, onfail: noteMemoLinkFailed });
  }
  /** 주석을 메모로 옮기지 못한 트랙을 알린다 (그 트랙은 원문 그대로 둔다) */
  function noteMemoLinkFailed(ids: readonly string[]) {
    const names = ids.map((id) => history?.song.tracks.find((tr) => tr.id === id)?.name ?? id).join(", ");
    flash(t("ui.memoLinkFailed", { tracks: names }));
  }

  function newHistory(next: Song): History {
    return new History(next, guardEdit, settleEdit);
  }

  /**
   * 곡을 바꾸는 모든 편집의 검사 (실행 취소 기록 run 한 곳에서 부른다).
   * 결과 곡에 게임에 정확히 쓸 수 없는 길이(1/70 쉼표 등)가 새로 생기면 곡을 그대로 두고 이유를 알린다
   * (실험실 "게임 밖 길이 허용"을 켜면 받아들이고 자리만 알린다. 게임에 넣는 글은 내보내기 관문이 막는다). 받아들이는 편집은 옥타브째 옮겨 써질 음이 생기는지 보고 알리기만 한다
   */
  function guardEdit(before: Song, after: Song, command: Command): boolean {
    // 명령이 약속(트랙 끝·템포·메모·구간 밖 소리)을 들고 있으면 만드는 코드와 따로 앞뒤 곡을 견준다 (이어 붙이기, 짧게 끊기)
    if (!promiseGuard(before, after, command)) {
      error = t("ui.promiseEdit");
      return false;
    }
    // 편집 결과 곡의 프로필로 본다 (게임 바꾸기는 검사 없이 넣으므로 보통 지금 곡과 같다)
    const profile = songProfile(after);
    // 쓸 수 있는 음 높이 밖의 음 (직접 튜닝 G9 위에 카포·프렛, C0 아래로 반음 내리기 등)
    const outside = newOutOfRangeTrack(before, after, profile.octave);
    if (outside !== undefined) {
      error = t("ui.pitchOutOfRangeEdit", { track: after.tracks.find((tr) => tr.id === outside)?.name ?? "" });
      return false;
    }
    const bad = newUnwritable(before, after, profile.length);
    if (bad === undefined) {
      noteReprintedOutOfRange(before, after);
      return true;
    }
    // 어느 트랙 몇 마디 몇 박에 어떤 조각이 생기는지 알리고, [그 자리 보기]로 그 자리를 보인다
    const badTrack = after.tracks.find((tr) => tr.id === bad.trackId);
    const name = badTrack?.name ?? "";
    const { spot } = bad;
    const { bar, beat } = barBeatAt(after.timeSig, spot.at);
    const params = { track: name, bar, beat: Number.isInteger(beat) ? beat : beat.toFixed(2), length: `${spot.len.n}/${spot.len.d}` };
    const accept = labs.on;
    const head = t(accept ? "ui.looseEditHead" : "ui.unwritableEditHead", { max: profile.length.max });
    const where = t(spot.kind === "r" ? "ui.unwritableEditRest" : "ui.unwritableEditNote", params) + (bad.count > 1 ? ` ${t("ui.unwritableEditMore", { n: bad.count })}` : "");
    const hint = t(accept ? "ui.looseEditHint" : "ui.unwritableEditHint");
    const message = `${head} ${where} ${hint}`;
    const place: LoosePlace = { message, head, where, hint, trackId: bad.trackId, playerId: badTrack?.playerId, at: spot.at, len: spot.len, kind: spot.kind };
    if (accept) {
      if (!looseMuted) {
        looseNotice = place;
        dismissedSig = "";
      }
      noteReprintedOutOfRange(before, after);
      return true;
    }
    error = message;
    unwritablePlace = place;
    return false;
  }

  /**
   * 마지막으로 막은 짧은 조각 편집의 자리. 알림 글(message)이 지금 오류 글과 같을 때만 알림을 세 줄(막은 까닭 · [그 자리 보기] 자리 · 도움말)로
   * 나눠 보인다 (한 덩이 글은 어디인지 찾기 어렵다)
   */
  let unwritablePlace = $state.raw<LoosePlace | undefined>(undefined);
  /** 받아들인 편집이 게임 밖 길이를 만들었다는 알림. 다음 편집·실행 취소에서 사라진다. [이 곡에서는 그만 알리기]는 곡을 열면 풀린다 */
  let looseNotice = $state.raw<LoosePlace | undefined>(undefined);
  let looseMuted = $state(false);

  /**
   * 게임 밖 길이 창 (실험실 → 고르기·고치기 ▸, 상태 줄 배지, 알림). 내보내다 막혀 열었으면 그 트랙만 보이고(trackIds),
   * 다 고치면 하려던 내보내기로 돌아간다(resume). 이 관문은 실험실을 꺼도 열린다
   */
  let loose = $state.raw<{ readonly trackIds?: ReadonlySet<string> | undefined; readonly resume?: LooseResume | undefined } | undefined>(undefined);
  /** 게임 밖 길이를 고치고 내보내기 창으로 돌아올 때 이어서 복사할 것 */
  let outputResume = $state.raw<ExportResume | undefined>(undefined);
  $effect(() => looseView.update(song, profile.length, labs.on));
  function openLoose(trackIds?: readonly string[], resume?: LooseResume) {
    if (!song) return;
    statusPanel = undefined;
    loose = { trackIds: trackIds && new Set(trackIds), resume };
    raiseFloat("loose");
  }
  looseView.open = () => openLoose();
  function applyLoose(command: Command) {
    if (!history || !changedTrackIds(history.song, command.apply(history.song)).every((id) => editable(id)) || !commit(command)) return;
    if (loose?.resume && song && sumOf(looseCounts(song, profile.length), loose.trackIds) === 0) resumeExport();
  }
  function resumeExport() {
    const resume = loose?.resume;
    loose = undefined;
    if (resume?.kind === "split") openFit("split");
    else if (resume?.kind === "file") resume.save();
    else if (resume) {
      outputResume = resume.pick;
      outputOpen = true;
    }
  }
  /** 파일에 게임 밖 길이가 그대로 적히게 되면 저장하지 않고 창을 연다 (그대로 저장할 수도 있다). 막았으면 true */
  function fileGate(diagnostics: readonly FileDiagnostic[], trackIds: readonly string[] | undefined, name: string, save: () => void): boolean {
    if (!song || usesTicks(profile.length) || !diagnostics.some((d) => d.code === "file-outside-length")) return false;
    if (sumOf(looseCounts(song, profile.length), trackIds && new Set(trackIds)) === 0) return false;
    openLoose(trackIds, { kind: "file", name, save });
    return true;
  }
  /**
   * 막은 편집이 짧은 조각을 만들 자리로: 그 트랙을 고르고 커서·화면을 옮긴 뒤, 지금 곡(편집 전)에서 그 자리 음을 고른다.
   * 음 조각이면 그 구간에 걸친 음, 쉼표 조각이면 빈틈 앞뒤 음(빈틈에 걸친 음 포함). 편집은 하지 않았으므로 고친 뒤 모양이 아니라 지금 모양이다.
   * 편집이 새로 더하려던 트랙이라 지금 곡에 없으면, 같은 악보의 마지막 트랙(악보도 없으면 지금 트랙)에서 그 자리로만 옮긴다 (고를 음이 없다)
   */
  async function goToUnwritable(place: { trackId: string; playerId?: string | undefined; at: Rat; len: Rat; kind: "n" | "r" } | undefined = unwritablePlace) {
    if (!place || !song) return;
    const own = song.tracks.find((tr) => tr.id === place.trackId);
    const track = own ?? song.tracks.filter((tr) => tr.playerId === place.playerId).at(-1) ?? song.tracks.find((tr) => tr.id === activeTrackId);
    if (!track) return;
    const end = add(place.at, place.len);
    const touches = (n: Note) => {
      const noteEnd = add(n.start, n.dur);
      if (cmp(n.start, end) < 0 && cmp(noteEnd, place.at) > 0) return true;
      return place.kind === "r" && (cmp(noteEnd, place.at) === 0 || cmp(n.start, end) === 0);
    };
    const notes = own ? track.notes.filter(touches) : [];
    activeTrackId = track.id;
    jumpTo(place.at);
    await tick();
    const ids = notes.map((n) => n.id);
    if (viewMode === "tab") tab?.selectIds(ids);
    else if (viewMode === "staff") {
      // 오선보에는 롤이 없다: 오선보에서 그 자리로 넘기고 고른다
      staff?.revealPlace(place.at);
      staff?.selectIds(ids);
    } else {
      roll?.reveal(toFloat(place.at), notes[0]?.pitch);
      roll?.selectIds(ids);
    }
  }

  /**
   * 편집을 받아들일 때: 원문에 이미 MML로 쓸 수 없는 높이의 음이 있던 트랙이 이 편집으로 원문을 잃어 출력기가 다시 쓰게 되면
   * 그 음은 옥타브째 옮겨 써지므로 알린다 (막지는 않는다. 원문을 잃는 처음 한 번만 알린다)
   */
  function noteReprintedOutOfRange(before: Song, after: Song) {
    const ids = newlyReprintedOutOfRange(before, after, profile.octave);
    if (ids.length === 0) return;
    const names = ids.map((id) => after.tracks.find((tr) => tr.id === id)?.name || id).join(", ");
    // 같은 글을 전에 닫았어도 이번 편집에서 새로 원문이 지워졌으니 다시 보인다 (refuse와 같다)
    refuse(t("ui.pitchReprintedEdit", { tracks: names, min: profile.octave.min, max: profile.octave.max }));
  }

  /**
   * 명령을 실행 취소 기록에 넣고 화면을 맞춘다. 검사가 거절했으면 undefined (곡은 그대로).
   * replace: 기록 맨 위의 이 명령을 되돌리고 그 자리에 넣는다 (건반 녹음을 바꿔 골라도 실행 취소가 한 칸이게)
   */
  function commit(command: Command, options?: { readonly unchecked?: boolean; readonly replace?: Command | undefined }): Song | undefined {
    // 영상 속도를 재는 동안에는 곡을 바꾸지 않는다: run()을 거치지 않는 메뉴·창도 여기서 막힌다 (speedPickAllows와 같은 규칙)
    if (!history || picking) return undefined;
    // 비슷한 구간 찾기의 "옮긴 모습"은 아직 곡이 아니다. 그 화면에서 온 편집이 곡에 섞이지 않게 여기서 막는다
    if (spansShown?.after) {
      refuse(t("ui.spansAfterLocked"));
      return undefined;
    }
    looseNotice = undefined;
    stallLog.action(playing ? `edit:${viewMode} (playing)` : `edit:${viewMode}`);
    const next = options?.replace ? history.replaceLast(options.replace, command) : history.run(command, options);
    // 검사가 거절했으면 검사가 이미 까닭을 알렸다. 계산 범위를 넘어 거절했으면 여기서 알린다
    if (history.refusal === "range") error = t("ui.rangeEdit");
    if (history.refusal === "frozen") error = t("ui.frozenEdit");
    if (history.refused) return undefined;
    const was = song;
    sync(next);
    if (was) resetCuts(was, next);
    takes.afterRun(command, next);
    return next;
  }

  /**
   * 큰 작업의 명령을 넣고, 곡이 실제로 바뀌었으면 바꾸기 직전 곡을 자동 버전으로 남긴다 (자동 버전을 만드는 곳은 여기 하나다).
   * task가 없으면 commit과 같다 (범위가 좁아 남기지 않을 때). "restore"는 버전 되살리기로, 이름을 함께 넘기고 설정을 꺼도 남긴다.
   * 작업 이름을 더 자세히 적을 때는 {task, name}으로 넘긴다
   */
  function commitBig(task: AutoTask | { readonly task: AutoTask; readonly name: string } | { readonly restore: string } | undefined, command: Command, options?: { readonly unchecked?: boolean }): Song | undefined {
    const before = history?.song;
    const next = commit(command, options);
    if (!task || !before || !next || next === before) return next;
    const version = typeof task === "string" ? { name: t(AUTO_TASKS[task]), task } : "restore" in task ? { name: task.restore } : task;
    if ((!("restore" in Object(task)) && !autoVersionPrefs.on) || sameSongFile(before, next)) return next;
    snapshots = keepAuto(snapshots, before, version);
    // 방금 남긴 버전이 저장소에 없는 틈을 줄인다 (1.5초를 기다리지 않는다)
    flushAutosave().catch(() => {});
    return next;
  }

  /**
   * 곡을 바꾸기 전에 묻는다. 묻는 동안에도 앱은 돌아가므로, 답하기 전에 곡이 바뀌었으면(녹음이 끝나 음이 들어가는 등)
   * 옛 곡으로 세운 계획을 넣지 않고 알린다
   */
  async function askSong(options: AskOptions): Promise<boolean> {
    const before = history?.song;
    if (!(await ask(options))) return false;
    if (history?.song === before) return true;
    flash(t("ui.askSongMoved"));
    return false;
  }
  /**
   * 잠근 트랙을 바꾸는 편집 앞의 물음 (모든 도구가 같이 쓴다). 되돌릴 수 있는 일이지만, 바꾸지 않겠다고 잠가 둔 것이라 묻는다.
   * 잠근 트랙이 없을 때는 부르지 않는다: 기다리지 않고 바로 넣어야 이어지는 일(탭을 넣고 다시 재생하기 등)이 바뀐 곡을 본다
   */
  function askLocked(names: string): Promise<boolean> {
    return askSong({ title: t("ui.askLocked"), body: t("ui.askLockedBody", { names }), action: t("ui.askChange") });
  }

  /** 묻지 않고 한 편집의 알림: "실행 취소" 단추를 함께 보인다. 곡이 더 바뀌면 다른 것을 되돌리게 되므로 치운다 */
  let undoToast: { readonly toast: Toast; readonly song: Song } | undefined;
  function toastUndo(text: string) {
    if (!history) return;
    undoToast = { toast: toast({ text, action: t("ui.undo"), run: undo }), song: history.song };
  }
  $effect(() => {
    const now = song;
    if (undoToast && now !== undoToast.song) {
      dismissToast(undoToast.toast);
      undoToast = undefined;
    }
  });

  /**
   * 조표 제안 (실험실 keySuggest): 조표가 없는 곡을 받아 적거나 MIDI로 연 직후, 확실할 때만 알리고 누를 때만 넣는다.
   * 다른 알림이 떠 있으면 사라진 뒤에 띄운다. 한 곡에 한 번만 알린다
   */
  let keyOffer = $state.raw<number | undefined>(undefined);
  let keyToast: Toast | undefined;
  function offerKey() {
    // 기능 따라 하기 중에는 안내를 가리지 않게 띄우지 않는다
    if (!labs.on || !keySuggestPrefs.on || !history || guideRun) return;
    keyOffer = keyToOffer(history.song, songProfile(history.song));
  }
  function dropKeyOffer() {
    keyOffer = undefined;
    if (keyToast) dismissToast(keyToast);
    keyToast = undefined;
  }
  function putSuggestedKey(fifths: number) {
    if (!history || history.song.keys?.length) return;
    if (runIfChanged(setKeyAt(rat(0), fifths, t("ui.keyLabel")))) toastUndo(t("ui.keySuggestDone", { key: keyOptionLabel(fifths) }));
  }
  $effect(() => {
    // 알리기 전이나 알림이 떠 있는 동안 조표를 직접 넣었거나 실험실을 껐으면 치운다
    if (!labs.on || song?.keys?.length) return dropKeyOffer();
    const fifths = keyOffer;
    if (fifths === undefined || toasts.now) return;
    keyOffer = undefined;
    keyToast = toast({ text: t("ui.keySuggestToast", { key: keyOptionLabel(fifths) }), action: t("ui.keySuggestPut"), run: () => putSuggestedKey(fifths), behind: true });
  });
  /** 조표 창과 도구 줄 조표 칸의 추천. 열 때 부른다 (곡이 그대로면 다시 세지 않는다) */
  let keySuggested: { readonly song: Song; readonly value: ReturnType<typeof suggestKeyFor> } | undefined;
  function keySuggestion() {
    if (!labs.on || !song) return undefined;
    if (keySuggested?.song !== song) keySuggested = { song, value: suggestKeyFor(song, profile) };
    return keySuggested.value;
  }

  /** 타브 프렛 숫자 하나를 넣은 바로 뒤의 곡. 둘째 숫자가 이 곡에 이어 들어올 때만 앞 칸과 묶는다 (그사이 실행 취소나 다른 편집이 없었다) */
  let tabDigitSong: Song | undefined;
  /**
   * 타브 편집을 넣는다. 두 자리 프렛(12 등)은 첫 숫자로 넣은 음을 둘째 숫자가 바꾸는 편집 두 번으로 들어오므로,
   * 둘째 숫자는 앞 칸과 한 칸으로 묶는다. 묶지 않으면 실행 취소 한 번 뒤에 친 적 없는 1프렛 음이 남았다
   */
  function commitTabInput(command: Command, digit: "first" | "join" | undefined) {
    const joins = digit === "join" && !!history && history.song === tabDigitSong;
    tabDigitSong = undefined;
    // 타브에서 직접 친 편집이라 굳음 검사를 건너뛴다 (편집 화면과 같다)
    if (!commit(retimed(command)) || !history) return;
    if (joins) history.mergeLast();
    else if (digit === "first") tabDigitSong = history.song;
  }

  /** 곡에 넣었으면 true (잠근 트랙·영상 속도 재는 중·검사에서 거절되면 false) */
  function editNotes(trackId: string, notes: Note[], label: string): boolean {
    // 편집 화면(피아노롤·정보 칸·단축키)에서 사용자가 직접 정한 값이라 PC 곡 굳음 검사를 건너뛴다 (retimed)
    return !!(history && editable(trackId) && !picking && commit(retimed(setTrackNotes(trackId, notes, label))));
  }

  /** 롤·오선보의 여러 트랙 고르기 명령: 잠근 트랙이 하나라도 끼면 통째로 하지 않는다 (타브와 같다) */
  function editNotesMany(changes: readonly { trackId: string; notes: readonly Note[] }[], label: string): boolean {
    if (!history || picking || changes.length === 0 || !changes.every((c) => editable(c.trackId))) return false;
    return commit(retimed(setTracksNotes(changes, label))) !== undefined;
  }

  /** MML로 내보내기 창. 열려 있는 동안 곡이 바뀌면 바로 다시 센다 */
  let outputOpen = $state(false);
  /** 내보내기 창에서 복사한 트랙 (트랙 id → 복사할 때 도장). 창을 닫았다 열어도 남고, 곡을 열면 비운다 */
  let exportCopied = $state.raw<ReadonlyMap<string, string> | undefined>(undefined);
  const output = $derived(outputOpen && song && analysis ? { rows: outputRows(song, profile, analysis), tempo: tempoAdvice(song, profile.tempo) } : undefined);
  function openOutput() {
    if (!song) return;
    outputResume = undefined;
    outputOpen = true;
  }

  /** 실험실 합주 안내: 따로 여는 창과 내보내기 창 위의 띠. 둘이 같은 값을 쓰고, 열려 있을 때만 센다 */
  let ensembleOpen = $state(false);
  const ensembleValue = $derived(labs.on && song && (ensembleOpen || outputOpen) ? ensembleSummary(song, profile) : undefined);
  /**
   * 붙여넣은 직후 요약 (1.1.5): 곡이 바뀐 뒤 필요한 인원·길이·템포·글자 수 한 줄. 버튼은 합주 안내 창을 연다.
   * 창으로 막지 않고 포커스도 가져가지 않는다. 놓치면 상태줄과 살펴보기 칸에서 다시 볼 수 있다
   */
  let summaryToast: Toast | undefined;
  /** v 없는 글 알림(noteNoVolume)이 떠 있으면 그 알림을 덮지 않고 상태줄에만 적는다 (알림 자리는 하나다) */
  function noteSummary() {
    if (!labs.on || !history) return;
    const summary = ensembleSummary(history.song);
    if (summary.seats.length === 0) return;
    const text = ensembleLine(summary, { say: t, instrument: instrumentName }, false);
    const taken = volumeToast !== undefined && toasts.now === volumeToast;
    if (!taken) summaryToast = toast({ text, action: t("ui.labEnsemble"), run: () => (ensembleOpen = true), behind: true });
    // 폰의 상태줄 알림은 바로 아래 한 줄로 떠서 같은 글이 겹친다
    if (taken || !window.matchMedia("(max-width: 599px)").matches) flash(text);
  }

  /**
   * v 없이 시작하는 글을 연 뒤 한 번 알린다 (noVolume.ts). 읽은 크기는 그대로 두고, 버튼을 누르면 v가 나오기 전의 음만
   * 게임에서 나던 크기로 바꾼다 (실행 취소 한 칸). 보기와 상관없이 같다
   */
  let volumeToast: Toast | undefined;
  function noteNoVolume(ids: readonly string[]) {
    const plan = history && noVolumePlan(history.song, ids);
    if (!plan) return;
    const { read, game } = plan;
    volumeToast = toast({
      text: t("ui.noVolumeRead", { count: plan.changes.length, read, game }),
      action: t("ui.noVolumeRaise", { game }),
      run: () => void raiseNoVolume(ids),
      behind: true,
    });
  }
  async function raiseNoVolume(ids: readonly string[]) {
    // 알림이 떠 있는 동안 고쳤을 수 있으므로 지금 곡으로 다시 센다
    const plan = history && noVolumePlan(history.song, ids);
    if (!plan) return;
    const locked = lockedNames(plan.changes.map((c) => c.trackId));
    if (locked && !(await askLocked(locked))) return;
    const text = t("ui.noVolumeRaised", { count: plan.changes.length, game: plan.game });
    if (commit(setTracksNotes(plan.changes, t("ui.noVolumeRaise", { game: plan.game })))) toastUndo(text);
  }
  function dropSummary() {
    if (summaryToast) dismissToast(summaryToast);
    summaryToast = undefined;
  }
  // 같은 값을 보이는 창이 열리면 치운다
  $effect(() => {
    if (ensembleOpen || outputOpen || shareOpen || shared) dropSummary();
  });

  /** 실험실 공유 (1.1.5): 보내는 창. 곡은 링크 안에만 담고 어디에도 올리지 않는다 */
  let shareOpen = $state(false);
  function openShare() {
    if (!song) return;
    // 편집기에 아직 반영 안 된 입력까지 담는다
    flushAllEditors();
    shareOpen = true;
  }
  const sharing = $derived(
    shareOpen && song
      ? {
          summary: ensembleSummary(song, profile),
          // 악보에 정한 조율이 없으면 지금 앱의 조율로 보이므로 그것을 담는다. 기본 조율이면 적지 않는다
          text: shareText(song, (p) => {
            const st = scoreTuningOf(p.tab) ?? { tuning: tuningName, capo };
            return st.tuning === "standard" && st.capo === 0 ? undefined : st;
          }),
        }
      : undefined,
  );

  /** 구글 드라이브 (1.1.5): 누를 때만 저장하고 연다. 곡 파일을 다뤄 세 보기에서 같다 */
  let driveOpen = $state.raw<{ readonly mode: "save" | "open"; readonly loginError?: string | undefined; readonly afterLogin?: boolean } | undefined>(undefined);
  /** 드라이브에 저장할 지금 곡 (프로젝트 저장과 같은 내용) */
  function driveSong(): DriveSong | undefined {
    if (!song) return undefined;
    flushAllEditors();
    const current = history?.song ?? song;
    const editor = editorState();
    const list = snapshots;
    const groups = takes.groups;
    const tabs = tabsKey;
    const work = workId;
    return {
      workId: work,
      name: `${baseName()}${PROJECT_EXTENSION}`,
      text: writeProject(current, projectWriteOptions(editor, kept, APP_VERSION, list, groups)),
      saved: async () => {
        if (work === workId) projectSaved = { song: current, editor: editorStateKey(editor), snapshots: list, recordTakes: groups };
        await noteDriveMatch(work, songPrint({ song: current, snapshots: list, recordTakes: groups, tabs }), true);
        driveAuto?.now();
      },
    };
  }
  /** 수동으로 저장하거나 연 곡이 드라이브와 같다고 적는다. 자동 이어 쓰기를 나중에 켜도 어디까지 같았는지 안다 */
  async function noteDriveMatch(work: string, print: string, touched: boolean) {
    if (!driveAutoShown()) return;
    // 고치지 않은 곡은 자동 보존이 적지 않는다. 드라이브와 같다고 보이기 전에 적어, 바로 새로 고쳐도 지난 작업에서 다시 연다
    if (driveAuto && work === workId) await persistForDrive().catch(() => undefined);
    const link = await driveLinkOf(work);
    if (!link?.fileId) return;
    const at = { workId: work, fileId: link.fileId, base: link.base, touched, syncedAt: Date.now() };
    // 저장이 끝난 것을 확인하지 못했으면 무엇과 같은지 모른다. 자동 이어 쓰기가 이어서 확인한다
    if (link.pending) await driveRows.put({ ...at, print: "" }).catch(() => undefined);
    // 창을 닫고 기다리는 사이에 고치거나 다른 곡을 열었을 수 있어, 이 기기의 곡과 견준 뒤에만 올릴 것이 없다고 적힌다
    else await driveRows.matched({ ...at, print }, () => localPrint({ current: driveLocal, stored: driveStored, read: readDriveSong }, work)).catch(() => undefined);
  }
  /** 드라이브에서 연 곡과 연 그대로의 지문. 연결을 적는 사이에 고친 것을 드라이브의 곡으로 보지 않게 한다 */
  let driveJustOpened: { readonly work: string; readonly print: string } | undefined;
  async function driveOpened(work: string) {
    if (driveJustOpened?.work === work) await noteDriveMatch(work, driveJustOpened.print, false);
    driveAuto?.now();
  }
  /** 드라이브에 저장한 뒤 한 번만 자동 이어 쓰기를 권한다 */
  function driveSaved(text: string) {
    if (offerDriveAuto()) toast({ text, action: t("ui.driveAutoOn"), run: () => switchDriveAuto(true) });
    else flash(text);
  }

  // ---- 드라이브 자동 이어 쓰기 (설계 "드라이브 자동 이어 쓰기") ----
  // 판단은 lib/driveSync.ts, 시계와 저장소는 lib/driveSyncRun.svelte.ts. 여기는 지금 곡을 보여 주고 바꾸는 일만 한다.
  // 곡 파일 전체를 다뤄 세 보기에서 같다. 켠 기기에서만 코드를 불러온다
  let driveAuto = $state.raw<DriveAuto | undefined>(undefined);
  /** 지난 작업을 되살리는 중: 튜닝까지 다 되살리기 전의 곡을 고친 곡으로 보지 않게 한다 */
  let workOpening = $state(false);
  /** 마지막으로 누르거나 입력한 때, 누르고 있는지, 한글 조합 중인지 */
  const touch = { at: 0, down: false, composing: false };
  const INPUT_REST_MS = 3000;
  let drivePrint: { readonly song: Song; readonly snapshots: unknown; readonly takes: unknown; readonly tabs: string; readonly print: string } | undefined;
  /** 이 기기의 자동 보존에 적혀 있는 것을 확인한 작업 */
  let driveKept = "";

  function driveLocal(): LocalSong | undefined {
    const current = history?.song;
    if (!current || workOpening) return undefined;
    const [list, groups, tabs] = [snapshots, takes.groups, tabsKey];
    if (drivePrint?.song !== current || drivePrint.snapshots !== list || drivePrint.takes !== groups || drivePrint.tabs !== tabs)
      drivePrint = { song: current, snapshots: list, takes: groups, tabs, print: songPrint({ song: current, snapshots: list, recordTakes: groups, tabs }) };
    return {
      workId,
      print: drivePrint.print,
      name: `${baseName()}${PROJECT_EXTENSION}`,
      ...songCounts(current),
      text: () => writeProject(current, projectWriteOptions(editorState(), kept, APP_VERSION, list, groups)),
    };
  }
  const songCounts = (s: Song) => ({ tracks: s.tracks.length, notes: s.tracks.reduce((sum, tr) => sum + tr.notes.length, 0) });

  /** 드라이브에서 받은 곡을 읽는다. 이 기기에서 연 것과 같은 모양으로 맞춰야 지문을 견줄 수 있다 */
  function readDriveSong(text: string): ReadSong & { readonly song: Song } {
    let result: ReturnType<typeof projectFromObject>;
    try {
      result = projectFromObject(JSON.parse(text));
    } catch (e) {
      throw e instanceof ProjectError && e.code === "project-newer" ? new NewerSong() : e;
    }
    const state = parseEditorState(result.editor, result.song);
    const next = withOldTunings(asOpened(result.song).song, state.scoreTunings);
    const groups = fittingTakes(result.recordTakes, next);
    const tabs = tabsKeyOf(state.tuning ?? "standard", state.capo ?? 0, state.recordScene);
    const apply = () => {
      endRecording();
      stop();
      const before = history?.song;
      if (!before) throw new Error("no song");
      const shown = restoredSong(next, before);
      // 버전 목록이나 튜닝만 바뀌었으면 실행 취소 칸을 만들지 않는다
      if (!sameSongFile(before, shown) && !commit(retimed(restoreSong(t("ui.driveReceiveLabel"), shown)))) throw new Error("refused");
      snapshots = result.snapshots;
      takes.load(result.recordTakes, history!.song);
      kept = keptFields(result);
      tuningName = state.tuning ?? "standard";
      capo = state.capo ?? 0;
      if (state.recordScene?.name !== recordScene?.name) dropSceneImage();
      recordScene = state.recordScene;
      // 원곡·영상 맞춤값은 이 기기에서 열어 둔 것이 없을 때만 받는다. 보기 방식·선택한 트랙·재생 볼륨은 이 기기의 것을 둔다
      savedFits = { reference: reference ? savedFits.reference : (state.reference ?? savedFits.reference), video: video ? savedFits.video : (state.video ?? savedFits.video) };
    };
    return { song: next, print: songPrint({ song: next, snapshots: result.snapshots, recordTakes: groups, tabs }), ...songCounts(next), apply };
  }
  /** 열려 있지 않은 작업의 곡 파일 글 */
  async function driveStored(id: string): Promise<string | "busy" | undefined> {
    // 방금 닫은 곡은 마지막 편집을 아직 적는 중일 수 있다. 앞 내용을 읽으면 다 올린 것으로 안다
    await autosaveQueue.idle();
    return (await workLocks.heldElsewhere()).has(id) ? "busy" : (await loadWork(id))?.project;
  }
  /** 자동 보존에 적는다. 고친 것이 없어 아직 적지 않은 곡도 적는다 (앱을 닫아도 드라이브에 이어진 채로 다시 열게) */
  async function persistForDrive() {
    await flushAutosave();
    const work = workId;
    if (driveKept === work) return;
    if (!(await loadWork(work))) {
      const now = autosaveState();
      if (work !== workId || !now) throw new Error("moved");
      if (!noteAutosave(await saveWork(workRecord(now)))) throw new Error("not saved");
    }
    driveKept = work;
  }
  let driveNotedAt = -Infinity;
  function driveNote(note: SyncNote) {
    if (note.kind === "split") return flash(t("ui.driveSplitAuto", { copy: note.copies.join(", ") }));
    // 다른 기기에서 계속 고치는 동안에는 몇 초마다 받으므로 처음 한 번만 알린다 (백업했으면 늘 알린다)
    const again = Date.now() - driveNotedAt < 60_000;
    driveNotedAt = Date.now();
    if (again && !note.backedUp) return;
    flash([note.device ? t("ui.driveReceived", { device: note.device }) : t("ui.driveReceivedPlain"), ...(note.backedUp ? [t("ui.driveReceivedBackup")] : [])].join(" "));
  }
  function switchDriveAuto(on: boolean) {
    setDriveAuto(on);
    if (statusPanel === "drive") statusPanel = undefined;
    flash(t(on ? "ui.driveAutoTurnedOn" : "ui.driveAutoTurnedOff"));
  }
  async function driveLogin() {
    const work = await keepForLogin();
    if (work === undefined) error = t("ui.driveKeepFailed", { ext: PROJECT_EXTENSION });
    else location.assign(driveLoginUrl(shareBase(location.href), { mode: "sync", workId: work || undefined }));
  }
  const driveText = $derived(driveAuto ? driveStateText(driveAuto.state) : undefined);

  $effect(() => {
    if (!driveAutoActive()) return;
    let run: DriveAuto | undefined;
    let over = false;
    void import("./lib/driveSyncRun.svelte").then(
      ({ DriveAuto }) => {
        if (over) return;
        run = new DriveAuto({
          base: shareBase(location.href),
          device: deviceName,
          current: (flush) => {
            if (flush) flushAllEditors();
            return driveLocal();
          },
          // 비슷한 구간 찾기의 "옮긴 모습"을 보는 동안에는 곡을 바꿀 수 없다(commit이 거절한다). 끝날 때까지 받기를 미룬다
          busy: () => playing || recordFlow.busy || tapEntry.busy || !!spansShown?.after || picking || touch.down || touch.composing || Date.now() - touch.at < INPUT_REST_MS || modalOpen(document.querySelectorAll("dialog[open]")),
          read: readDriveSong,
          persist: persistForDrive,
          stored: driveStored,
          onnote: driveNote,
          onsynced: (same) => {
            const current = history?.song;
            const now = driveLocal();
            // 확인한 그 내용일 때만 저장된 곡으로 친다. 보기 방식처럼 내용이 아닌 것은 올리지 않으므로 지금 것을 적는다
            if (!current || now?.workId !== same.workId || now.print !== same.print) return;
            projectSaved = { song: current, editor: editorStateKey(editorState()), snapshots, recordTakes: takes.groups };
            // 수동으로 저장하거나 열기만 한 곡도 이 기기에 적어, 앱을 다시 열면 지난 작업에서 이어 쓰게 한다
            if (driveKept !== workId) void persistForDrive().catch(() => undefined);
          },
        });
        driveAuto = run;
      },
      // 코드를 받지 못했으면(연결이 없을 때 처음 켰다) 다음에 앱을 열 때 다시 받는다
      () => (error = t("ui.driveOffline")),
    );
    const noted = new AbortController();
    const on = (type: string, act: () => void) => window.addEventListener(type, act, { capture: true, passive: true, signal: noted.signal });
    const now = () => (touch.at = Date.now());
    on("pointerdown", () => (now(), (touch.down = true)));
    for (const type of ["pointerup", "pointercancel"]) on(type, () => (now(), (touch.down = false)));
    on("keydown", now);
    on("compositionstart", () => (touch.composing = true));
    on("compositionend", () => (now(), (touch.composing = false)));
    return () => {
      over = true;
      noted.abort();
      Object.assign(touch, { at: 0, down: false, composing: false });
      run?.stop();
      driveAuto = undefined;
    };
  });
  // 다른 곡을 열었다
  const driveSongOpen = $derived(song !== undefined);
  $effect(() => {
    void workId;
    void driveSongOpen;
    const run = driveAuto;
    if (run && !workOpening) untrack(() => run.opened());
  });

  /** 백업의 곡으로 바꾼다 (실행 취소 한 칸). 버전 목록과 튜닝은 지금 것을 둔다 */
  async function restoreDriveBackup(id: string) {
    if (!history || picking) return;
    flushAllEditors();
    let read: ReturnType<typeof readDriveSong>;
    try {
      read = readDriveSong(await readDriveBackup(id));
    } catch {
      error = t("ui.driveBackupUnread");
      return;
    }
    const locked = lockedNames(history.song.tracks.map((tr) => tr.id));
    if (locked && !(await askLocked(locked))) return;
    endRecording();
    if (!history) return;
    if (!commitBig({ restore: t("ui.driveBeforeBackup") }, retimed(restoreSong(t("ui.driveBackupRestore"), restoredSong(read.song, history.song))))) return;
    toastUndo(t("ui.driveBackupRestored"));
  }
  async function openDriveBackup(backup: DriveBackup) {
    try {
      const done = await openFromBackup(new File([await readDriveBackup(backup.id)], backup.name, { type: "application/json" }));
      if (done === "opened") closeVersions();
    } catch {
      error = t("ui.driveBackupUnread");
    }
  }
  async function removeDriveBackup(backup: DriveBackup) {
    if (await ask({ title: t("ui.driveBackupAskRemove", { when: new Date(backup.at).toLocaleString() }), body: t("ui.askNoUndo"), action: t("ui.askRemove"), danger: true })) await dropDriveBackup(backup.id).catch(() => undefined);
  }
  async function removeDriveBackups() {
    if (!(await ask({ title: t("ui.driveBackupsAskClear"), body: t("ui.askNoUndo"), action: t("ui.askRemove"), danger: true }))) return;
    await clearDriveBackups().then(() => flash(t("ui.driveBackupsCleared")), () => undefined);
  }
  async function openFromDriveFile(file: File): Promise<{ workId: string } | "cancelled" | { problem: string }> {
    const done = await openFromBackup(file);
    if (done !== "opened") return done;
    const now = driveLocal();
    driveJustOpened = now && { work: now.workId, print: now.print };
    return { workId };
  }
  /** 로그인하러 떠나기 전에 지금 곡을 이 기기에 적는다. 고친 것이 없어 자동 보존에 없는 곡도 적어야 돌아와서 다시 연다 */
  async function keepForLogin(): Promise<string | undefined> {
    if (!song) return "";
    flushAllEditors();
    await flushAutosave().catch(() => {});
    const now = autosaveState();
    if (!now) return "";
    const work = workId;
    return noteAutosave(await saveWork(workRecord(now))) ? work : undefined;
  }

  /** 공유 링크로 들어온 것. 받는 쪽은 실험실을 꺼도 연다. [열기]를 누르기 전에는 지금 곡을 건드리지 않는다 */
  let shared = $state.raw<SharedLink | undefined>(undefined);
  const sharedValue = $derived(shared?.kind === "song" ? ensembleSummary(shared.song) : undefined);
  /** 지금 보이는 링크의 # 뒤 */
  let sharedHash = "";
  let sharedTurn = 0;
  async function takeShareLink(text: string) {
    const turn = ++sharedTurn;
    const hash = location.hash;
    const link = await readShareLink(text);
    // 읽는 사이 다른 링크가 들어왔으면 그것을 보인다
    if (turn !== sharedTurn || !link) return;
    shared = link;
    sharedHash = hash;
  }
  /** which: 닫힌 창의 링크. 닫히는 사이 다른 링크가 들어왔으면 그 링크는 남긴다 */
  function closeShared(which = shared) {
    if (!which || which !== shared) return;
    stopPreview();
    shared = undefined;
    // 새로고침해도 다시 묻지 않게 주소에서 링크를 뗀다
    if (hasShareLink(location.hash) && location.hash === sharedHash) window.history.replaceState(window.history.state, "", `${location.pathname}${location.search}`);
  }
  async function openSharedSong(opened: Song): Promise<boolean> {
    if (!(await askReplaceSong("song"))) return false;
    stopPreview();
    openSong(importColors(opened), "");
    if (labs.on) noteSummary();
    else flash(t("ui.sharedOpened"));
    return true;
  }
  $effect(() => {
    const read = () => {
      if (hasShareLink(location.hash)) void takeShareLink(location.href);
    };
    read();
    // 앱이 열린 탭의 주소 칸에 링크를 붙여넣은 때
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  });

  /** Basic Scriptor에서 연 링크(#bs-key=)로 연결을 켠다. 실험실이 꺼져 있으면 채보 창이 열리지 않으므로 함께 켠다 */
  async function openScriptorKey(text: string) {
    if (!pcEnvironmentNow()) {
      error = t("ui.scriptorKeyPcOnly");
      return;
    }
    const result = await takeScriptorKey(text);
    if (result === "ok" || result === "unsaved" || result === "same") {
      const turnOn = !labs.on;
      if (result === "same" && !turnOn) return;
      if (turnOn) setLabs(true);
      // 켤 때 저장해 둔 옛 열쇠의 기한이 지났다고 알린 뒤 새 열쇠를 받았으면 그 알림은 지난 일이다
      if (error === t("ui.scriptorKeyExpired")) error = "";
      flash([t("ui.scriptorKeyOk"), turnOn && t("ui.scriptorKeyLabs"), t("ui.scriptorKeyWhere", { labs: t("ui.menuLabs"), menu: t("ui.menuImportExport"), item: t("ui.labTranscribe") }), result === "unsaved" && t("ui.scriptorKeyUnsaved")].filter(Boolean).join(" "), 12_000);
    } else if (result) error = t(SCRIPTOR_KEY_ERRORS[result]);
  }
  const SCRIPTOR_KEY_ERRORS = { bad: "ui.scriptorKeyBad", newer: "ui.scriptorKeyNewer", unchecked: "ui.scriptorKeyUnchecked", expired: "ui.scriptorKeyExpired" } as const;
  $effect(() => {
    const read = () => {
      const key = keyInHash(location.hash);
      if (key === undefined) return;
      // 맞는지 보기 전에 주소에서 지운다
      window.history.replaceState(window.history.state, "", `${location.pathname}${location.search}`);
      void openScriptorKey(key);
    };
    void restoreScriptorKey().then((result) => {
      if (result === "expired") error = t("ui.scriptorKeyExpired");
    });
    untrack(read);
    window.addEventListener("hashchange", read);
    const unwatch = watchScriptorKey();
    return () => {
      window.removeEventListener("hashchange", read);
      unwatch();
    };
  });

  function assignRole(seat: string, who: string) {
    runIfChanged(setRole(seat, who, t("ui.ensembleWho")));
  }
  function fixEnsemble(notice: EnsembleNotice) {
    if (notice.kind === "chars") openFit("spread", notice.trackIds[0]);
    else if (notice.kind === "blocked") openLoose(notice.trackIds);
    else if (notice.kind === "tempo") openOutput();
  }

  /**
   * 내보내기 창의 범위 밖 템포 안내 한 줄을 실제 시간 유지 템포 변환으로 고친다 (점검 S13).
   * 그 템포 자리부터 다음 템포 앞까지 템포와 음 길이·박자표를 함께 바꿔 들리는 빠르기를 지킨다.
   * 결과를 한 번만 계산해 거절할 까닭을 먼저 보고, 바꿀 수 있으면 그 곡을 실행 취소 한 칸으로 넣는다 (commit → 편집 검사도 지난다).
   * 잠근 트랙이 바뀌면 묻고, 그만두면 undefined
   */
  async function convertAdviceTempo(advice: TempoAdvice): Promise<TempoConvertOutcome | undefined> {
    const before = history?.song;
    if (!before || picking) return undefined;
    const plan = tempoConvertPlan(before, advice, profile.tempo);
    if (!plan) return undefined;
    let result: ReturnType<typeof convertTempoResult>;
    try {
      result = convertTempoResult(before, plan.scale, plan.from, plan.to);
    } catch (e) {
      // 분수 값이 안전한 정수 범위를 넘으면 앱을 멈추지 않고 이 편집만 거절한다 (History.run과 같은 규칙)
      if (!(e instanceof RangeError)) throw e;
      return { kind: "refused", message: t("ui.rangeEdit") };
    }
    if (result.failed.length > 0) return { kind: "failed", result };
    if (result.song === before) return { kind: "nothing" };
    // 문법 오류가 있는 원문을 출력기로 다시 쓰면 들리던 것이 바뀌므로 먼저 고치게 한다
    const broken = brokenRewrittenTracks(before, result.song);
    if (broken.length > 0) return { kind: "refused", message: t("ui.outputTempoConvertBroken", { names: broken.join(", ") }) };
    const locked = lockedNames(changedTrackIds(before, result.song));
    if (locked && !(await askLocked(locked))) return undefined;
    // 편집 검사가 거절하면 검사가 까닭을 error에 적는다. 창에 가려 상태줄이 안 보이므로 그 글을 창에도 보인다
    const was = error;
    error = "";
    // 템포가 하나뿐인 곡처럼 곡 전체를 바꿀 때만 직전 곡을 버전으로 남긴다
    const next = commitBig(plan.from.n === 0 && !plan.to ? "tempoConvert" : undefined, replaceSong(t("ui.outputTempoConvert"), result.song, result.move));
    // 템포 변환은 그 구간 음 자리를 늘이거나 줄이므로 고정 자리는 풀고, 실행 취소하면 되돌린다
    if (next && next !== before) keepFixedAcross([]);
    if (next) {
      // 편집 검사가 받아들이며 남긴 알림(원문을 잃어 옥타브째 옮겨 쓰는 음)은 지우지 않는다
      if (!error) error = was;
      return { kind: "done", song: next, result };
    }
    return { kind: "refused", message: error || t("ui.rangeEdit") };
  }

  /** 나누기 결과. song은 나눌 때의 곡(바뀌면 지운다), plan.song은 실제로 나눈 곡(화음을 고르게 나눴으면 옮긴 곡) */
  let split = $state.raw<{ song: Song; plan: BookPlan; locked: string } | undefined>(undefined);
  /** 악보책 나누기에서 고정한 자르는 자리 (이 곡을 여는 동안만. 바꾸면 다시 나눈다) */
  let splitFixed = $state.raw<readonly Rat[]>([]);
  /**
   * 시간을 옮기는 편집(마디 넣기·빼기, 템포 변환)의 기록 칸(명령)마다 앞뒤 고정 자리. 고정 자리는 곡이 아니라 화면 상태라
   * 실행 취소·다시 실행이 그 칸을 지날 때 이것으로 고정 자리도 되돌린다 (점검: 마디를 넣은 뒤 옛 자리에서 자름).
   * 다시 실행은 명령을 새로 적용해 새 곡 객체를 만드므로 곡이 아니라 기록에 남은 명령으로 찾는다
   */
  const fixedByCommand = new WeakMap<Command, CutStep>();
  /** 방금 기록에 넣은 칸에 앞뒤 고정 자리를 적고 옮긴 자리로 바꾼다 */
  function keepFixedAcross(moved: readonly Rat[]) {
    const command = history?.undoCommand;
    // 같은 칸이 나눌 자리 마커도 지웠으면(resetCuts) 그때 적은 앞 상태를 지킨다
    const step = command && fixedByCommand.get(command);
    if (command) fixedByCommand.set(command, { ...step, before: step?.before ?? splitFixed, after: moved });
    splitFixed = moved;
  }
  /**
   * 이 곡에서 악보책 나누기를 실행했는지. 실행하기 전에는 자동으로 나눈 자리를 세 보기에 그리지 않는다.
   * 나눌 자리 마커를 모두 지우면 처음으로 돌아간다 (resetCuts)
   */
  let splitRan = $state(false);
  /**
   * 편집이 나눌 자리 마커를 지웠으면(목록·창·단축키·마디 지우기 어디서든) 그 마커로 정한 나누기도 지운다: 그 자리에 남은 고정 자리를 풀고,
   * 마커가 하나도 남지 않으면 고정 자리를 모두 풀고 나누기를 실행하기 전으로 돌아간다. 실행 취소·다시 실행이 함께 되돌리게 그 칸에 적는다
   */
  function resetCuts(was: Song, now: Song) {
    const left = afterCutsRemoved(was, now, splitFixed);
    const command = history?.undoCommand;
    if (!left || !command) return;
    const ran = left.none ? false : splitRan;
    fixedByCommand.set(command, { before: splitFixed, after: left.fixed, ran: { before: splitRan, after: ran } });
    splitFixed = left.fixed;
    splitRan = ran;
  }
  /** 실행 취소·다시 실행이 지나는 칸이 바꾼 고정 자리와 나누기 실행 여부를 되돌린다 */
  function stepCuts(command: Command | undefined, way: "undo" | "redo") {
    const step = command && fixedByCommand.get(command);
    if (!step) return;
    splitFixed = way === "undo" ? step.before : step.after;
    if (step.ran) splitRan = way === "undo" ? step.ran.before : step.ran.after;
  }
  /** 커서·반복 구간·격자를 함께 옮긴 기록 칸마다 앞뒤 상태 (fixedByCommand와 같은 방식) */
  const spotByCommand = new WeakMap<Command, { readonly before: ViewSpot; readonly after: ViewSpot }>();
  const viewSpot = (): ViewSpot => ({ cursor, cursorExact, loop, loopExact, loopStash, division });
  function setViewSpot(spot: ViewSpot) {
    ({ cursor, cursorExact, loop, loopExact, loopStash, division } = spot);
  }
  /** 방금 기록에 넣은 칸이 곡 시간을 move로 옮겼다: 화면 자리도 옮기고 그 칸에 적는다 */
  function moveSpotAcross(move: (at: Rat) => Rat, grid: number | undefined) {
    const before = viewSpot();
    const after = movedSpot(before, { cursor: editCursor(), loop: loopRat(), asRat }, move, grid);
    const command = history?.undoCommand;
    if (command) spotByCommand.set(command, { before, after });
    setViewSpot(after);
    // 옛 자리를 가리키는 표시는 지운다
    pickedEvent = undefined;
    tapReview = undefined;
    videoBarsReview = undefined;
  }
  function stepSpot(command: Command | undefined, way: "undo" | "redo") {
    const step = command && spotByCommand.get(command);
    if (step) setViewSpot(way === "undo" ? restoredSpot(viewSpot(), step.after, step.before) : restoredSpot(viewSpot(), step.before, step.after));
  }
  /** 나누기에 실패한 곡 (글자 수 맞추기 창이 같은 곡을 거듭 나누지 않게) */
  let splitFailed = $state.raw<Song | undefined>(undefined);
  /** 글자 수 맞추기 창: 연 칸과 화음 분산 칸에서 처음 고를 보내는 트랙 */
  let fitOpen = $state<{ tab: FitTab; source?: string | undefined; target?: number | undefined; showCut?: number | undefined } | undefined>(undefined);
  /** showCut: 악보책 나누기 칸에서 먼저 보일 자르는 자리 (온음표 단위) */
  function openFit(tab: FitTab, source?: string, showCut?: number) {
    fitOpen = { tab, ...(source ? { source } : {}), ...(showCut === undefined ? {} : { showCut }) };
  }
  /** 자르는 자리를 고정하거나 풀고 다시 나눈다 */
  function fixCut(at: Rat, on: boolean) {
    // 실험실 cutMarker: 고정은 곡의 나눌 자리 마커로 저장한다. 푸는 것은 실험실을 껐어도 곡에 있는 마커에 듣는다
    if (on && labs.on) return setCut(setMarkerCut(undefined, at, true, cutNames(), t("ui.labCutMarker")));
    splitFixed = withFixed(splitFixed, at, on);
    if (on) void runSplit();
    else setCut(setMarkerCut(undefined, at, false, cutNames(), t("ui.labCutMarker")));
  }
  function moveCut(from: Rat, to: Rat) {
    splitFixed = withFixed(splitFixed, from, false);
    setCut(moveMarkerCut(from, to, cutNames(), t("ui.cutMarkerMove")));
  }
  /** 자르는 자리가 넘어가는 방법을 바꾼다. 자동으로 나눈 자리에서 소리 지키기를 선택하면 나눌 자리 마커가 생긴다 */
  function pauseCut(at: Rat, on: boolean) {
    stopPreview();
    setCut(setMarkerPause(undefined, at, on, cutNames(), t("ui.bookTurn")));
  }
  function unfixAll() {
    splitFixed = [];
    setCut(clearMarkerCuts(cutNames(), t("ui.cutMarkerClear")));
  }
  /** 나눌 자리 마커를 바꾸고 다시 나눈다 (곡이 바뀌지 않았으면 고정 자리만 바뀐 것이다) */
  function setCut(command: Command) {
    runIfChanged(command);
    void runSplit();
  }
  /** 이름 없이 넣는 나눌 자리 마커의 이름 (지금 언어 먼저). 다른 언어로 넣은 것도 기본 이름으로 알아본다 */
  const cutNames = () => inEveryLocale("ui.cutMarkerName");
  /** 이어 읽는 악보집(PC)은 글자 수로만 잘려 나눌 자리를 정할 수 없다 */
  const cutMarkerOn = $derived(labs.on && !profile.scoreBook.perPart);
  const cutList = $derived(song ? cutPlaces(song) : []);
  /** 세 보기에서 흐리게 그릴, 쓸 수 없는 나눌 자리 마커 */
  const deadCuts = $derived(new Set(cutList.filter((c) => c.trouble || profile.scoreBook.perPart).map((c) => c.marker.id)));
  /** 악보책 나누기 창이 세는 고정 자리: 곡의 나눌 자리 마커와 이 곡을 여는 동안만 고정한 자리 */
  const fixedCuts = $derived(cutList.filter((c) => !c.trouble).reduce<readonly Rat[]>((list, c) => withFixed(list, c.marker.at, true), splitFixed));
  /** 편집 커서 자리의 나눌 자리 마커를 켜거나 끈다 (Alt+Shift+M, 곡 메뉴). 창을 띄우지 않고 알림만 보인다 */
  function toggleCutHere(): boolean {
    if (!cutMarkerOn || !song || !history) return false;
    const at = placeForCommand();
    if (!at) {
      flash(t("ui.cutMarkerNoCursor"));
      return true;
    }
    const on = !cutMarkers(song.markers).some((m) => cmp(m.at, at) === 0);
    const next = runIfChanged(setMarkerCut(undefined, at, on, cutNames(), t("ui.labCutMarker")));
    if (!next) return true;
    if (on && !showEvents) showEvents = true;
    const { bar, beat } = barBeatAt(next.timeSig, at);
    if (!on || !warnUnusableCut(next, at)) flash(t(on ? "ui.cutMarkerOn" : "ui.cutMarkerOff", { place: t("ui.checkPlace", { bar, beat }) }));
    return true;
  }
  /** 편집 커서 자리의 넘어가는 방법을 바꾼다 (명령 찾기, 곡 메뉴). 나눌 자리가 아니면 나눌 자리 마커를 소리 지키기로 넣는다 */
  function toggleTurnHere(): boolean {
    if (!cutMarkerOn || !song || !history) return false;
    const at = placeForCommand();
    if (!at) {
      flash(t("ui.cutMarkerNoCursor"));
      return true;
    }
    const on = !cutMarkers(song.markers).some((m) => cmp(m.at, at) === 0 && m.pause);
    const next = runIfChanged(setMarkerPause(undefined, at, on, cutNames(), t("ui.bookTurn")));
    if (!next) return true;
    if (on && !showEvents) showEvents = true;
    const { bar, beat } = barBeatAt(next.timeSig, at);
    if (!warnUnusableCut(next, at)) flash(t("ui.bookTurnSet", { place: t("ui.checkPlace", { bar, beat }), way: t(on ? "ui.bookTurnSound" : "ui.bookTurnTime") }));
    return true;
  }
  /** at 자리 나눌 자리 마커를 쓸 수 없으면 까닭을 알린다 */
  function warnUnusableCut(s: Song, at: Rat): boolean {
    const trouble = cutPlaces(s).find((c) => cmp(c.marker.at, at) === 0)?.trouble;
    if (!trouble) return false;
    const { bar, beat } = barBeatAt(s.timeSig, at);
    const reason = t(trouble === "front" ? "ui.cutMarkerFront" : "ui.cutMarkerEnd");
    flash(t("ui.cutMarkerUnusable", { list: t("ui.cutMarkerUnusableItem", { name: t("ui.cutMarkerName"), place: t("ui.checkPlace", { bar, beat }), reason }) }));
    return true;
  }
  /** 잠금 상태 비교용 */
  const lockKey = (ids: Iterable<string>) => [...ids].sort().join("\n");
  /** 나누는 중이면 단계와 진행률 (0~1). 계산은 Web Worker에서 한다 */
  let splitProgress = $state<BookProgress | undefined>(undefined);
  const splitting = $derived(splitProgress !== undefined);
  const splitRunner = splitJob();
  /** 나눈 뒤 트랙 사이 음을 고르게 옮기면 권이 줄어드는지. checking이면 계산 중 */
  let fewer = $state.raw<{ song: Song; value: FewerBooks | "checking" | undefined } | undefined>(undefined);
  const booksRunner = booksJob();
  /** 실험실 bookPeople: 사람을 더해 권 수를 줄이는 연주 방법 (글자 수 맞추기 → 악보책 나누기) */
  const bookWaysView = new BookWaysView((s, playerId) => nextTrackName(s, playerId, undefined, (n) => t("ui.newTrackName", { n })));
  /** 나누기 요청 번호 (WAV의 wavToken과 같은 쓰임) */
  let splitToken = 0;
  /** WAV로 저장하는 중이면 진행률 (0~1). 그리기는 Web Worker에서 한다 */
  let wavProgress = $state<number | undefined>(undefined);
  /** 다 만들었지만 아직 저장하지 않은 WAV. 저장 창은 누른 직후에만 뜨므로 저장 단추를 눌러 저장한다 */
  let wavReady = $state<{ bytes: Uint8Array; name: string } | undefined>(undefined);
  const wavRunner = wavJob();
  /** WAV 저장 요청 번호. 취소하거나 새로 시작하면 바뀌어, 앞 요청의 늦은 진행률·결과를 버린다 */
  let wavToken = 0;
  /** 원곡 다듬기의 "지금 곡 굽기"가 도는 중 */
  let bakingSong = $state(false);
  /** 트랙별 WAV 저장: 진행과 결과는 아래쪽 일 줄(StemJobRows)에 보인다 */
  const stems = new StemExport(stemsEnded);
  let stemOpen = $state(false);
  let stemReady = $state.raw<StemFile | undefined>(undefined);
  /** 실패 알림 글: 까닭을 알면 뒤에 붙이고, 진단 정보(최근 오류)에도 남긴다 */
  function failedWith(where: string, message: string, reason: string | undefined): string {
    if (!reason) return message;
    errorLog.note(where, reason);
    return t("ui.withReason", { message, reason });
  }
  /** 상태줄에 잠깐 보여 주는 글 (글자 수 줄이기 결과) */
  let compactNote = $state("");
  let flashTimer: ReturnType<typeof setTimeout> | undefined;
  function flash(text: string, ms = 5000) {
    compactNote = text;
    clearTimeout(flashTimer);
    flashTimer = text ? setTimeout(() => (compactNote = ""), ms) : undefined;
  }

  /** 다른 게임 곡에서 복사한 음을 붙이면서 옥타브가 달라진 음이 있으면 알린다. 붙이기가 방금 띄운 알림이 있으면 그 뒤에 잇는다 */
  function notePastedOctaves() {
    const count = noteClipboard.octaves;
    if (count > 0) flash([compactNote, t("ui.pasteOctaves", { count })].filter(Boolean).join(" · "));
  }

  function totalChars(s: Song): number {
    return analyzeSong(s, profile).tracks.reduce((sum, tr) => sum + tr.text.length, 0);
  }

  /** 글자 수 줄이기 미리보기. 적용하면 같은 명령을 실행 취소 한 칸으로 넣는다 (화음 분산·병합은 각자 창) */
  let optimizing = $state.raw<{ before: Song; after: Song; kept?: "notes" | "tempo" } | undefined>(undefined);

  function compact() {
    if (!song) return;
    const r = compactResult(song, profile, lockedIds);
    optimizing = { before: song, after: r.song, ...(r.kept ? { kept: r.kept } : {}) };
  }


  function applyOptimize() {
    if (!history || !song || !optimizing || optimizing.before !== song) return;
    const before = totalChars(song);
    const next = commit(compactSong(profile, undefined, lockedIds));
    if (!next) return;
    flash(t("ui.compactDone", { before, after: totalChars(next) }));
  }

  /** 재생 중 앞 마디로: 마디 첫머리를 지난 지 이만큼(초, 실제로 듣는 시간) 안이면 그 마디가 아니라 한 마디 더 앞으로 간다 */
  const PREV_BAR_GRACE = 0.5;
  /** 이동 명령(처음·끝·마디 앞뒤·마커): 자리를 옮기고 그 자리를 보인다. 재생 중이면 거기서 이어 재생 */
  function jumpTo(at: Rat) {
    seekTo(at);
    if (playing) void play();
  }

  /**
   * 자리를 옮기고 지금 보기를 그 자리로 (이동 명령, MML로 내보내기·메모 목록·원곡 대조 셈여림 창 등의 [그 자리로]).
   * 타브 커서는 앱의 자리를 따라가지만(줄은 그대로), 화면에 보이게 하려고 여기서 바로 옮겨 보인다
   */
  function seekTo(at: Rat) {
    setCursor(at);
    roll?.reveal(toFloat(at));
    staff?.revealPlace(at);
    if (viewMode === "tab") {
      tab?.moveCursorTo(at);
      tab?.revealCursor();
    }
  }

  /** 화음 분산·병합 창의 명령을 넣고 글자 수 변화를 잠깐 알린다 */
  /** into: 여러 악보를 하나로 병합한 결과 악보. 고른 트랙이 없어졌으면 그 악보의 첫 트랙을 고른다 */
  function applyChordTool(command: Command, task?: AutoTask, into?: string) {
    if (!song) return;
    const active = activeTrackId;
    const before = totalChars(song);
    const next = commitBig(task, command);
    if (next && into && !next.tracks.some((tr) => tr.id === active)) activeTrackId = next.tracks.find((tr) => tr.playerId === into)?.id ?? activeTrackId;
    if (next) flash(t("ui.compactDone", { before, after: totalChars(next) }));
  }

  /** 미리보기 표에서 트랙 앞에 붙일 악보 이름 */
  function scoreLabel(trackId: string): string {
    const g = groups.find((x) => x.trackIds.includes(trackId));
    return g ? t("ui.scoreN", { n: g.number }) : "";
  }

  /** 나누기 단계별 진행 표시 글 */
  const SPLIT_STAGE = { spread: "ui.splitStageSpread", split: "ui.splitting", thorough: "ui.splitStageThorough" } as const;
  /** 지금 나누고 있는 곡과 그 계산에 쓴 잠금 */
  let splitTarget: Song | undefined;
  let splitLocked = "";
  /** 마지막으로 나눈 요청과 그때의 첫 연주자 트랙 수. split이 있으면 늘 이 요청의 결과다 */
  let splitRequest: (Omit<WaysInput, "plan"> & { readonly spread: boolean }) | undefined;
  let splitSeat: number | undefined;
  async function runSplit() {
    if (!song) return;
    splitRan = true;
    const target = song;
    splitTarget = target;
    split = undefined;
    bookWaysView.stop();
    splitProgress = { stage: splitPrefs.spread ? "spread" : "split", fraction: 0 };
    const token = ++splitToken;
    splitFailed = undefined;
    const request = {
      song: target,
      profile: bookWaysView.profileFor($state.snapshot(profile) as GameProfile, song),
      spread: splitPrefs.spread,
      thorough: splitPrefs.thorough,
      locked: [...lockedIds],
      fixed: [...splitFixed],
      choices: true,
    };
    const locked = lockKey(request.locked);
    splitLocked = locked;
    splitRequest = request;
    splitSeat = bookWaysView.firstSeat;
    const plan = await splitRunner.run(request, (p) => {
      if (token === splitToken) splitProgress = p;
    });
    // 취소했거나 다른 나누기가 시작됐으면 버린다
    if (token !== splitToken) return;
    splitTarget = undefined;
    splitProgress = undefined;
    // 계산이 실패했으면 진단 정보에 남긴다 (나누기 표는 비어 있는 채로)
    if (!plan && splitRunner.lastError) errorLog.note("split", splitRunner.lastError);
    if (!plan && song === target) splitFailed = target;
    // 계산하는 동안 잠금이 바뀌었으면 옛 잠금으로 옮긴 결과이므로 버리고 다시 나눈다
    if (plan && song === target && lockKey(lockedIds) !== locked) return void runSplit();
    if (plan && song === target) {
      split = { song: target, plan, locked };
      // 화음을 고르게 나누지 않았을 때만: 나눈 뒤 옮기면 줄어드는지 따로 알려 준다
      if (!request.spread && plan.result.needed) void checkFewer(target, plan.result.parts.length);
      if (labs.on && fitOpen) void bookWaysView.start({ ...request, plan });
    }
  }

  /**
   * 창을 닫으면 나눈 결과(split)는 남고 딸린 계산(연주 방법, 권 줄이기)만 비운다. 나눈 결과가 남은 채 다시 열면 그 계산만 이어서 한다.
   * 닫을 때 첫 연주자 트랙 수가 처음 값으로 돌아가 결과와 어긋나면(나누는 중이어도) 처음부터 다시 나눈다
   */
  function resumeSplit(now: Song) {
    if (splitSeat !== bookWaysView.firstSeat) return void runSplit();
    if (split?.song !== now || !splitRequest) return;
    if (labs.on && !bookWaysView.waysOf(now)) void bookWaysView.start({ ...splitRequest, plan: split.plan });
    if (!splitRequest.spread && split.plan.result.needed && fewer?.song !== now) void checkFewer(now, split.plan.result.parts.length);
  }

  /** 나눈 결과보다 권을 줄일 수 있는지 뒤에서 따로 계산한다 (나누기 결과는 먼저 보여 준다) */
  async function checkFewer(target: Song, books: number) {
    fewer = undefined;
    if (books < 2) return;
    fewer = { song: target, value: "checking" };
    const locked = lockKey(lockedIds);
    const value = await booksRunner.run({ song: target, profile: $state.snapshot(profile) as GameProfile, books, locked: [...lockedIds], fixed: [...splitFixed] });
    // 잠금이 바뀌었으면 쓰지 않는다 (다시 나누면서 새로 계산한다)
    if (fewer?.song === target && lockKey(lockedIds) === locked) fewer = { song: target, value };
  }

  /** 트랙 사이 음을 고르게 옮기고(실행 취소 한 칸) 다시 나눈다 */
  function applyFewer(fit: BookFit | undefined) {
    if (!history || !song) return;
    booksRunner.cancel();
    fewer = undefined;
    // 적용할 때의 잠금으로 다시 옮긴다 (계산한 뒤 잠금이 바뀌었어도 잠근 트랙은 건드리지 않는다)
    if (commitBig("splitFewer", distributeSong(profile, t("ui.splitFewerUndo"), fit, lockedIds))) void runSplit();
  }
  /** 선택한 연주 방법대로 트랙을 더하고 음을 옮긴다 (실행 취소 한 칸, 앞 곡은 자동 버전으로). 보여 준 결과 그대로 넣는다 */
  function applyWay(way: BookWay) {
    if (!song || !bookWaysView.waysOf(song)?.includes(way)) return;
    stopPreview();
    commitBig("splitFewer", replaceSong(t("ui.bookWayUndo"), way.plan.song));
  }
  function cancelSplit() {
    booksRunner.cancel();
    bookWaysView.stop();
    splitToken++;
    splitTarget = undefined;
    splitRunner.cancel();
    splitProgress = undefined;
  }
  // 나눈 뒤나 나누는 중에 트랙 잠금이 바뀌면 다시 나눈다: 화음 분산 결과가 잠금에 따라 달라진다
  // (나누는 중이면 옛 잠금의 계산은 멈추고 새로 시작한다)
  $effect(() => {
    const now = lockKey(lockedIds);
    untrack(() => {
      const stale = (split && split.song === song && split.locked !== now) || (splitTarget && splitTarget === song && splitLocked !== now);
      if (stale) void runSplit();
    });
  });
  /**
   * 피아노롤 위 예상 분할 위치 (보기 메뉴). 이 곡에서 나누기를 한 번 실행한 뒤에만 보인다 (splitRan). 나누기 창 결과가 지금 곡 것이면 그것을 쓰고, 아니면 고친 뒤 잠깐 쉬었을 때
   * 뒤(Web Worker)에서 빠른 나누기로 다시 나눠 본다 (꼼꼼히 나누기는 하지 않는다). 다시 세는 동안은 앞 결과를 보인다 (staleMarks)
   */
  let previewSplit = $state.raw<{ song: Song; key: string; marks: BookMark[] } | undefined>(undefined);
  const previewRunner = splitJob();
  let previewToken = 0;
  $effect(() => {
    const on = splitPrefs.preview && splitRan;
    const s = song;
    const fixed = splitFixed;
    const spread = splitPrefs.spread;
    const locked = [...lockedIds];
    if (!on || !s) {
      previewToken++;
      previewRunner.cancel();
      return;
    }
    // 곡이 같아도 잠금·고정 자리·분산 설정이 바뀌면 나누는 자리가 달라지므로 그 값까지 함께 견준다
    const key = previewKey(spread, locked, fixed);
    // 앞 곡으로 하던 계산은 여기서 버린다. 실행 취소로 이미 나눠 본 곡에 돌아오면 새로 세지 않으므로, 버리지 않으면 되돌린 곡의 결과가 늦게 와서 덮는다
    const token = ++previewToken;
    const done = untrack(() => {
      if (previewSplit?.song === s && previewSplit.key === key) return true;
      if (split?.song !== s || split.locked !== lockKey(locked)) return false;
      // 창의 결과를 쓰는 동안에도 앞 결과를 맞춰 둔다: 다음 편집 때 그보다 오래된 결과(되돌린 마커의 선)가 다시 나오지 않게
      previewSplit = { song: s, key, marks: bookMarks(split.plan.result) };
      return true;
    });
    if (done) return previewRunner.cancel();
    const timer = setTimeout(async () => {
      const plan = await previewRunner.run({ song: s, profile: $state.snapshot(profile) as GameProfile, spread, thorough: false, locked, fixed: [...fixed] });
      if (token === previewToken && plan) previewSplit = { song: s, key, marks: bookMarks(plan.result) };
    }, SPLIT_PREVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  });
  /** 롤 미리보기를 다시 셀지 견주는 값: 나누기 입력 가운데 곡 밖에 있는 것 */
  function previewKey(spread: unknown, locked: readonly string[], fixed: readonly Rat[]): string {
    return JSON.stringify([spread, lockKey(locked), fixed.map((r) => `${r.n}/${r.d}`)]);
  }
  /** 피아노롤에 그릴 자르는 자리 */
  const rollBooks = $derived.by((): readonly BookMark[] | undefined => {
    if (!splitPrefs.preview || !splitRan || !song) return undefined;
    if (split?.song === song) return bookMarks((bookWaysView.chosen(song)?.plan ?? split.plan).result);
    return staleMarks(previewSplit?.marks, fixedCuts);
  });
  // 글자 수 맞추기 창의 악보책 나누기 칸을 보는 동안은 곡이 바뀌면(칸에서 적용·실행 취소) 다시 나눈다
  $effect(() => {
    const now = song;
    const want = fitOpen?.tab === "split";
    untrack(() => {
      if (!want || !now) return;
      if (split?.song === now || splitTarget === now) resumeSplit(now);
      else if (splitFailed !== now) void runSplit();
    });
  });
  // 나누는 동안 곡이 바뀌면 (편집·열기) 계산을 멈춘다: 결과가 옛 곡 것이라 쓸 수 없다
  $effect(() => {
    const now = song;
    untrack(() => {
      if (splitTarget && now !== splitTarget) cancelSplit();
    });
  });


  function undo() {
    if (!history || picking) return;
    looseNotice = undefined;
    // 마디 지우기처럼 원곡 대조 위치도 함께 옮긴 단계면 그 위치도 같이 되돌린다
    const command = history.undoCommand;
    const was = history.song;
    const step = stepHistory(history, "undo");
    sync(step.song, true);
    staff?.historyStepped("undo", command?.label, was, step.song);
    repitchHere.stepped("undo", command?.label, was, step.song);
    if (command) takes.afterUndo(command, step.song);
    stepCuts(command, "undo");
    stepSpot(command, "undo");
    noteClipboard.stepped(command, "undo");
    moveReference(step.referenceShiftMs, step.referenceName);
    moveVideo(step.videoShiftMs, step.videoName);
    if (command) guideCount("edit.undo");
  }

  function redo() {
    if (!history || picking) return;
    looseNotice = undefined;
    const command = history.redoCommand;
    const was = history.song;
    const step = stepHistory(history, "redo");
    sync(step.song, true);
    staff?.historyStepped("redo", command?.label, was, step.song);
    repitchHere.stepped("redo", command?.label, was, step.song);
    if (command) takes.afterRun(command, step.song);
    stepCuts(command, "redo");
    stepSpot(command, "redo");
    noteClipboard.stepped(command, "redo");
    moveReference(step.referenceShiftMs, step.referenceName);
    moveVideo(step.videoShiftMs, step.videoName);
  }

  async function onOpen(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (file && !takeSettingsFile(file) && !takeBackup(file) && !(await takePhraseFile(file)) && (gpBlocked(file) || (await askReplaceSong({ name: file.name })))) await openPicked(file);
  }

  /** 악보 열기. 열기 창을 띄울 수 있는 브라우저(PC 크롬·엣지)는 연 프로젝트 파일을 기억해 다음 저장에서 바로 쓴다 */
  async function openScoreFile() {
    if (!canOpenFile) return openInput.click();
    const picked = await pickOpenFile([...openScoreExtensions, ".zip"]);
    if (picked === "cancelled") return;
    if (!picked) return openInput.click();
    if (takeSettingsFile(picked.file)) return;
    if (takeBackup(picked.file)) return;
    if (await takePhraseFile(picked.file)) return;
    if (!(gpBlocked(picked.file) || (await askReplaceSong({ name: picked.file.name })))) return;
    // 프로젝트가 아닌 파일(.mml·.mmi·.mid 등)은 기억하지 않는다: 저장할 때 그 파일을 프로젝트로 덮어쓰지 않게
    const isProject = PROJECT_EXTENSIONS.some((ext) => picked.file.name.toLowerCase().endsWith(ext));
    await openPicked(picked.file, isProject ? picked.handle : undefined);
  }

  const gpRunner = gpJob();
  /** 실험실이 꺼져 있어 열지 않을 기타 프로 파일인지 (곡을 바꿀지 먼저 묻지 않는다. 까닭은 openGp가 알린다) */
  const gpBlocked = (file: File) => !labs.on && isGpFileName(file.name);
  /** 실험실 gpImport: 기타 프로 파일을 MIDI 가져오기 창으로 연다. 읽는 기능(1.6 MB)은 처음 열 때 받는다 */
  async function openGp(file: File) {
    if (!labs.on || picking) {
      error = t(labs.on ? "ui.importWhilePicking" : "ui.gpLabOff");
      return;
    }
    error = "";
    flash(t("ui.gpReading"));
    const small = file.size <= GP_MAX_BYTES;
    const read = small ? await gpRunner.run(await file.arrayBuffer()) : undefined;
    // 읽는 동안 다른 기타 프로 파일을 열었으면 이 결과는 버린다
    if (small && !read && !gpRunner.lastError) return;
    const opened = gpOpened(read);
    flash("");
    if ("error" in opened) error = t(opened.error, { name: file.name });
    else midi = { ...opened, name: file.name };
  }

  /** 고른 파일을 연다. handle: 다시 쓸 수 있는 프로젝트 파일 */
  async function openPicked(file: File, handle?: FileSystemFileHandle) {
    if (/\.(musicxml|mxl|xml)$/i.test(file.name)) {
      await openMusicXml(file);
      return;
    }
    if (isGpFileName(file.name)) {
      await openGp(file);
      return;
    }
    if (/\.midi?$/i.test(file.name)) {
      try {
        midi = { analysis: analyzeMidi(readSmf(new Uint8Array(await file.arrayBuffer()))), name: file.name };
        error = "";
      } catch (e) {
        // 깨진 MIDI는 까닭을 함께 알린다 (잘림, PPQ 0 등)
        error = e instanceof SmfError ? `${file.name}: ${diag(e)}` : t("ui.openFailed", { name: file.name });
      }
      return;
    }
    try {
      const result = await openScore(file);
      // 마비꼬 .mmi: 마비꼬 트랙마다 넣을 악보를 고르는 창을 먼저 연다 (권장 설정으로 바로 열게 해 두었으면 창 없이 모은다)
      if (!result.editor && /\.mmi$/i.test(file.name)) {
        if (mmiPrefs.importQuick) openMmi(groupMmiPlayers(result.song, recommendedMmiGroups(result.song, mmiChordsOf(result.song))), result.noVolume ?? [], file.name, handle);
        else mmiImport = { song: result.song, noVolume: result.noVolume ?? [], name: file.name, handle };
        return;
      }
      // 템플릿 파일은 늘 이름 없는 새 곡으로 연다 (저장이 템플릿 파일을 덮어쓰지 않게 파일도 이름도 묶지 않는다)
      if (result.template?.kind === "phrase") {
        // 악구 파일을 곡으로: 저장이 악구 파일을 덮어쓰지 않게 이름 없는 새 곡으로 연다
        openSong(result.song, "");
        return;
      }
      if (result.template) {
        openSong(songFromTemplate(result.song), "");
        flash(t("ui.templateOpenedAsNew", { name: result.template.name || file.name }));
        return;
      }
      const state = result.editor ? parseEditorState(result.editor, result.song) : undefined;
      openSong(result.editor || /\.mme$/i.test(file.name) ? result.song : importColors(result.song), file.name, handle, { recorded: state });
      if (result.snapshots && result.snapshots.length > 0) snapshots = result.snapshots;
      if (result.recordTakes && history) takes.load(result.recordTakes, history.song);
      if (result.editor && state) {
        kept = keptFields(result);
        applyEditor(state);
        notices = [...result.diagnostics, ...fitNotices()];
        losses = undefined;
      } else {
        noteNoVolume(result.noVolume ?? []);
        offerOffgrid(result.song);
      }
    } catch (e) {
      error = e instanceof ProjectError ? `${file.name}: ${diag(e)}` : t("ui.openFailed", { name: file.name });
    }
  }

  /** 마비꼬 가져오기 창에 띄운 곡 (readMmi로 읽은 그대로, 마비꼬 트랙 하나 = 연주자 하나) */
  // 통째로만 바꾼다($state.raw): 속까지 반응형이면 연 곡 전체가 Proxy가 된다
  let mmiImport = $state.raw<{ song: Song; noVolume: readonly string[]; name: string; handle?: FileSystemFileHandle | undefined } | undefined>();
  /** 곡 프로필의 악기별 악보 화음 수 */
  function mmiChordsOf(opened: Song): (instrument: string) => number {
    const p = songProfile(opened);
    return (instrument) => maxChordsOf(p, instrument);
  }
  /** 마비꼬 트랙을 악보로 모은 곡을 연다 (3MLE처럼 어긋난 길이 찾기를 이어서 띄운다) */
  function openMmi(grouped: Song, noVolume: readonly string[], name: string, handle?: FileSystemFileHandle) {
    openSong(importColors(grouped), name, handle);
    noteNoVolume(noVolume);
    offerOffgrid(grouped);
  }

  /** 실험실: MusicXML(.musicxml·.xml, 압축 .mxl)을 MIDI 가져오기 창으로 연다 */
  async function openMusicXml(file: File) {
    if (picking) {
      error = t("ui.importWhilePicking");
      return;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const text = isZip(bytes) ? await readMxl(bytes) : decodeXml(bytes);
      // .xml만 MusicXML인지 먼저 본다 (.musicxml·.mxl은 읽기가 가린다)
      if (/\.xml$/i.test(file.name) && !looksLikeMusicXml(text)) throw new Error("not MusicXML");
      // 스타카토는 프로필의 가장 짧은 길이보다 짧게 하지 않는다 (가져오기 창의 스위치로 끄면 창이 다시 읽는다)
      const { analysis, report } = readMusicXml(text, { shortest: shortestLength(newSongProfile().length) });
      if (analysis.parts.length === 0) throw new Error("no notes");
      midi = { analysis, name: file.name, musicXml: report, musicXmlSource: text };
      error = "";
    } catch {
      error = t("ui.openFailed", { name: file.name });
    }
  }

  /**
   * 바깥에서 들어온 파일을 연다: 창에 끌어다 놓기, 설치한 앱으로 열기(file_handlers), 폰 공유(share_target).
   * 악보는 열기 메뉴와 같은 길(openPicked)로 하나만 열고, 원곡 음원·사운드팩은 각자 불러오기 길로 보낸다.
   * 악보를 먼저 열어야 프로젝트에 적힌 원곡 맞춤값을 같이 놓은 원곡에 쓴다.
   * 프로젝트로 저장하지 않고 고친 곡이 있으면 바꾸기 전에 묻는다 (앞 곡은 자동 보존에 남는다)
   */
  async function openIncoming(items: readonly { file: File; handle?: FileSystemFileHandle | undefined }[]) {
    const scores = openScoreExtensions.join(",");
    // 원곡 다듬기 창이 열려 있으면 놓은 음원·영상은 묻지 않고 원본에 더한다 (악보 등은 건너뛴다)
    if (referenceCutOpen) {
      const media = planIncoming(items, (i) => i.file, { scores, packs: PACK_FILES, multiMedia: true });
      const files = [...(media.reference ? [media.reference] : []), ...media.moreMedia].map((i) => i.file);
      // 앞에 놓은 것 뒤에 붙인다 (창이 아직 받지 않은 것이 있어도 빠지지 않게)
      if (files.length > 0) cutIncoming = [...cutIncoming, ...files];
      return;
    }
    // 설정 파일은 하나만 놓았을 때 받는다 (악보와 함께 놓으면 건너뛴 파일로 알린다)
    if (items.length === 1 && takeSettingsFile(items[0]!.file)) return;
    // 백업 파일은 하나만 놓았을 때 받는다 (악보와 함께 놓으면 건너뛴 파일로 알린다)
    if (items.length === 1 && takeBackup(items[0]!.file)) return;
    if (labs.on && items.every((i) => isProjectFileName(i.file.name))) {
      // 보관함이 열려 있으면 놓은 악구 파일은 묻지 않고 더한다. 닫혀 있으면 하나일 때 묻는다
      if (phraseOpen && (await Promise.all(items.map(async (i) => looksLikePhrase(await i.file.text().catch(() => ""))))).every(Boolean)) return void (await importPhrases(items.map((i) => i.file)));
      if (items.length === 1 && (await takePhraseFile(items[0]!.file))) return;
    }
    const plan = planIncoming(items, (i) => i.file, { scores, packs: PACK_FILES, multiMedia: referenceCutOn });
    error = "";
    const before = midi;
    if (plan.score) {
      const { file, handle } = plan.score;
      // 열기 메뉴처럼 프로젝트 파일만 기억해 다음 저장에서 그 파일에 쓴다
      if (gpBlocked(file) || (await askReplaceSong({ name: file.name })))
        await openPicked(file, handle && isProjectFileName(file.name) ? handle : undefined);
    }
    // 음원·영상을 두 개 이상 놓았으면 원곡 다듬기 창에서 이어 붙일지 묻는다 (첫 파일만, 또는 Esc: 첫 파일을 원곡으로 쓰고 나머지는 건너뜀)
    if (plan.reference && plan.moreMedia.length > 0) {
      const all = [plan.reference, ...plan.moreMedia].map((i) => i.file);
      const join = await ask({ title: t("ui.askCutDrop", { count: all.length }), body: t("ui.askCutDropBody"), action: t("ui.askCutDropJoin"), other: t("ui.askCutDropFirst") });
      if (join) {
        // 함께 놓은 MIDI·MusicXML의 가져오기 창이 열렸으면, 구운 원곡을 그 가져오기의 원곡으로 남긴다 (음원 하나일 때와 같게)
        cutForImport = midi && midi !== before ? midi.name : undefined;
        openReferenceCut(all);
        if (plan.packs.length > 0) {
          void requestPersistentStorage();
          await addPackFiles(plan.packs.map((i) => i.file));
        }
        if (plan.skipped.length > 0 && !error) error = t("ui.dropSkipped", { names: plan.skipped.map((i) => i.file.name).join(", ") });
        return;
      }
    }
    const skipped = [...plan.skipped, ...plan.moreMedia];
    if (plan.reference) {
      await loadReferenceFile(plan.reference.file);
      // 함께 놓은 MIDI·MusicXML은 가져오기 창만 열렸다. 가져오기를 마치면 곡이 바뀌어도 이 원곡은 새 곡 것이라 남긴다
      const pending = midi;
      if (pending && pending !== before && reference?.name === plan.reference.file.name)
        midi = { ...pending, withReference: reference.name };
    }
    if (plan.packs.length > 0) {
      void requestPersistentStorage();
      await addPackFiles(plan.packs.map((i) => i.file));
    }
    if (skipped.length > 0 && !error) error = t("ui.dropSkipped", { names: skipped.map((i) => i.file.name).join(", ") });
  }

  /** 창 전체 끌어다 놓기. 파일을 끄는 동안 안내를 띄운다 */
  let draggingIn = $state(false);
  const dragDepth = new DragDepth();
  function onDragEnter(event: DragEvent) {
    if (!draggingFiles(event.dataTransfer?.types)) return;
    event.preventDefault();
    draggingIn = dragDepth.enter();
  }
  function onDragOver(event: DragEvent) {
    const types = event.dataTransfer?.types;
    // 파일: 막지 않으면 브라우저가 놓은 파일을 새 페이지로 열어 이 화면을 떠난다.
    // 글: 편집 칸 밖에서 막지 않으면 놓아도 drop이 오지 않는다 (편집 칸은 브라우저에 맡긴다)
    if (!draggingFiles(types) && !(draggingText(types) && canTakeMmlText(event.target))) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  }
  function onDragLeave(event: DragEvent) {
    if (!draggingFiles(event.dataTransfer?.types)) return;
    draggingIn = dragDepth.leave();
  }
  function onDrop(event: DragEvent) {
    const data = event.dataTransfer;
    if (draggingFiles(data?.types)) {
      // 편집 칸(코드미러)이 파일 글을 그대로 끼워 넣지 않게 먼저 받는다
      event.preventDefault();
      event.stopPropagation();
      draggingIn = dragDepth.reset();
      const files = [...(data?.files ?? [])];
      // 녹화 창이 떠 있으면 곡을 열지 않는다. 꾸미기 칸이 있으면 놓은 이미지를 배경 이미지로 쓴다
      if (rollRecordOpen) {
        const image = files.find((f) => f.type.startsWith("image/"));
        if (image && viewMode === "roll" && rollRecordPhase.kind === "setup") void pickSceneImage(image);
        return;
      }
      if (files.length > 0) void openIncoming(files.map((file) => ({ file })));
      return;
    }
    // 편집 칸 밖에 MML@ 글을 끌어다 놓으면 붙여넣기와 같이 붙여넣기 창을 연다
    if (!canTakeMmlText(event.target)) return;
    const text = data?.getData("text/plain") ?? "";
    if (!looksLikeMmlAt(text)) return;
    event.preventDefault();
    paste = { text };
  }

  // 설치한 앱(PC 크롬·엣지)에서 .mme·.mml·.mmi·.mid 파일을 이 앱으로 열면 새 창으로 열리고 여기로 파일이 온다
  launchQueueOf()?.setConsumer((params) => {
    void launchedFiles(params).then((items) => {
      if (items.length > 0) void openIncoming(items);
    });
  });

  /** 폰 공유 시트로 받은 것을 연다 (서비스 워커가 담아 두고 ./?share-target으로 연 때) */
  async function openShared() {
    window.history.replaceState(window.history.state, "", withoutShareQuery(location.href));
    const shared = await takeShared();
    const text = shared.texts.find((x) => looksLikeMmlAt(x));
    const link = shared.texts.find(hasShareLink);
    if (shared.files.length > 0) await openIncoming(shared.files.map((file) => ({ file })));
    if (link !== undefined) await takeShareLink(link);
    else if (text !== undefined) paste = { text };
    else if (shared.files.length === 0) error = t("ui.shareNothing");
  }
  if (typeof location !== "undefined" && isShareLaunch(location.search)) void openShared();

  async function onMusicXmlPicked(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    // 다른 열기와 같게 먼저 묻는다 (끌어다 놓기와 악보 열기는 그 길에서 이미 물었다)
    if (file && (picking || (await askReplaceSong({ name: file.name })))) await openMusicXml(file);
  }

  /** symbols = 만든 음(짧게 끊기·꾸밈음·트릴·트레몰로·아르페지오)을 악보 기호로 묶어 적는다 (실험실) */
  function saveMusicXml(symbols = false) {
    if (!song) return;
    const today = new Date();
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    let text: string;
    try {
      text = songToMusicXml(song, { volumeMax: profile.volume.max, canonicalOf: engine.canonicalOf, date, symbols, drumStaff: drumStaffOn(), keyNames: keyNamesOn(), clefs: labs.on, noteMarks: labs.on });
    } catch {
      // 서로 다른 홀수 길이가 너무 많이 섞여 divisions가 정수 범위를 넘는 곡
      error = t("ui.musicXmlExportFailed");
      return;
    }
    void store(new TextEncoder().encode(text), `${baseName()}.musicxml`);
  }

  /** 1.0.0-beta.8 파일이 화면 상태에 적은 악보별 튜닝을 곡의 악보로 옮긴다 */
  function withOldTunings(s: Song, old: EditorState["scoreTunings"]): Song {
    if (!old || Object.keys(old).length === 0) return s;
    return { ...s, players: s.players.map((p) => (Object.hasOwn(old, p.id) && !p.tab ? { ...p, tab: old[p.id]! } : p)) };
  }
  /** 프로젝트·지난 작업에 적힌 편집 화면 상태를 되살린다 */
  function applyEditor(state: EditorState) {
    if (state.activeTrackId) activeTrackId = state.activeTrackId;
    if (state.division) division = state.division;
    noteLength = state.noteLength ?? "grid";
    if (state.viewMode) viewMode = state.viewMode;
    // 튜닝을 적지 않은 옛 파일은 기본 튜닝으로 연다 (앞 곡의 튜닝·카포를 이어 쓰지 않는다)
    tuningName = state.tuning ?? "standard";
    capo = state.capo ?? 0;
    // 1.0.0-beta.8 파일은 악보별 튜닝을 화면 상태에 적었다: 연 곡의 악보로 옮긴다 (막 연 곡이라 실행 취소 기록 없이)
    const next = history && withOldTunings(history.song, state.scoreTunings);
    if (history && next && next !== history.song) {
      history = newHistory(next);
      sync(next);
    }
    // 녹화 꾸미기: 손잡이 값과 이미지 이름만 (이미지는 녹화 창을 열 때 이 기기 저장소에서 찾는다)
    recordScene = state.recordScene;
    dropSceneImage();
    // 파일에 적힌 튜닝·꾸미기를 되살린 것은 고친 것이 아니다: 연 그대로의 상태로 다시 잡는다
    autosaved.reset(autosaveState());
    savedFits = { reference: state.reference, video: state.video };
    trackView = state.trackView ?? {};
    listenDb = state.listenDb ?? {};
    listenGame = state.listenGame === true;
    listenVoice = state.listenVoice ?? {};
    // 같은 원곡이 이미 열려 있으면 맞춤값을 바로 쓴다
    if (state.reference && reference?.name === state.reference.name) {
      setReferenceOffset(state.reference.offsetMs);
      setReferenceVolume(state.reference.volume);
      setReferencePitch(clampPitch(state.reference.semitones, state.reference.cents));
    }
    // 같은 배경 영상이 열려 있어도 맞춤값을 바로 쓴다 (새로 만든 롤이 영상을 읽으면 건반에 맞춘다)
    if (state.video && video && videoName === state.video.name) {
      video = withVideoFit(video, state.video);
      fitOnLoad = video.url;
    }
  }

  /** 다시 불러오면 맞춤값을 이어 쓸 원곡·영상 알림 */
  function fitNotices(): FileDiagnostic[] {
    const out: FileDiagnostic[] = [];
    const r = savedFits.reference;
    if (r && reference?.name !== r.name) out.push({ level: "info", code: "project-reference", params: { name: r.name }, span: [0, 0], where: "" });
    const v = savedFits.video;
    if (v && videoName !== v.name) out.push({ level: "info", code: "project-video", params: { name: v.name }, span: [0, 0], where: "" });
    return out;
  }

  /** 지금 편집 화면 상태 (프로젝트 저장·자동 보존) */
  function editorState(): EditorState {
    const ref: ReferenceFit | undefined = reference ? referenceFitOf(reference) : savedFits.reference;
    const vid: VideoFit | undefined =
      video && videoName
        ? videoFitOf(videoName, video)
        : savedFits.video;
    return {
      ...(activeTrackId ? { activeTrackId } : {}),
      division,
      ...(noteLength !== "grid" ? { noteLength } : {}),
      viewMode,
      tuning: tuningName,
      capo,
      ...(ref ? { reference: ref } : {}),
      ...(vid ? { video: vid } : {}),
      ...(Object.keys(trackView).length > 0 ? { trackView } : {}),
      ...(Object.keys(listenDb).length > 0 ? { listenDb } : {}),
      ...(listenGame ? { listenGame: true as const } : {}),
      ...(song && Object.keys(keepListenVoices(listenVoice, song.tracks.map((tr) => tr.id))).length > 0 ? { listenVoice: keepListenVoices(listenVoice, song.tracks.map((tr) => tr.id)) } : {}),
      ...(recordScene ? { recordScene } : {}),
    };
  }

  const APP_VERSION = `${__MMLCE_BUILD__.version}${__MMLCE_BUILD__.commit ? ` · ${__MMLCE_BUILD__.commit}` : ""}`;

  /** 지금 곡의 프로젝트 파일 (저장 창으로 저장했거나 열기 창으로 연 .mme). 있으면 다음 저장에서 창 없이 바로 쓴다 */
  let projectFile: FileSystemFileHandle | undefined;

  /** 연 프로젝트 파일에 있던, 이 판이 모르는 필드 (openSong이 비운다). 저장할 때 그대로 다시 적는다 */
  let kept: KeptFields = {};

  /** 되살린 곡의 이름을 믿을 수 없다 (자동 보존 기록과 저장한 이름이 어긋남). 다음 저장은 이름 없는 곡처럼 덮어쓰지 않는다 */
  let nameUnsure = false;

  /**
   * 지금 곡의 저장한 이름과 프로젝트 파일을 바꾸고, 새로고침 뒤 복구해도 이어 쓰게 작업 id로 적어 둔다.
   * name이 없으면 (저장한 적 없는 곡) 적어 둔 것을 지운다
   */
  function setProjectFile(file: FileSystemFileHandle | undefined, name?: string) {
    projectFile = file;
    rememberProjectFile(workId, name ? { name, ...(file ? { file } : {}) } : undefined).catch(() => {});
  }

  /** 프로젝트로 저장한다. saveAs: 다른 이름으로 저장 (언제나 저장 창) */
  function saveProject(saveAs = false) {
    if (!song) return;
    // 편집기에 아직 반영 안 된 입력까지 넣고 저장한다
    flushAllEditors();
    const current = history?.song ?? song;
    const editor = editorState();
    const list = snapshots;
    const groups = takes.groups;
    const name = `${baseName()}${PROJECT_EXTENSION}`;
    const fresh = !fileName || nameUnsure;
    const work = workId;
    void saveProjectFile(new TextEncoder().encode(writeProject(current, projectWriteOptions(editor, kept, APP_VERSION, list, groups))), name, { file: projectFile, saveAs, fresh }).then((saved) => {
      const { outcome } = saved;
      report(saved, name, fresh);
      if (saved.directFailed) {
        const was = projectFile?.name ?? name;
        if (outcome === "written") error = t("ui.saveDirectFailedPicked", { name: was });
        else if (outcome === "downloaded") error = t("ui.saveDirectFailedDownloaded", { name: was });
        else if (outcome === "cancelled") error = t("ui.saveDirectFailedCancelled", { name: was });
      }
      // 저장하는 사이 다른 곡을 열었으면 그 곡의 이름·파일은 건드리지 않는다
      if (work === workId) {
        // 폴더·저장 창에 쓴 이름을 이 곡의 이름으로 삼는다: 다시 저장하면 그 파일을 덮어쓰고, 다른 형식도 같은 이름을 쓴다
        // (다운로드·공유는 실제 이름을 알 수 없어 그대로 둔다)
        if (outcome === "written" && saved.name) {
          fileName = saved.name;
          nameUnsure = false;
          // 저장 창·바로 쓰기로 쓴 파일은 기억하고, 폴더에 쓴 것은 (파일 핸들이 없어) 기억한 파일을 버린다. 이름은 언제나 적어 둔다
          setProjectFile(saved.file, saved.name);
          if (!saved.directFailed && !renamedInFolder(saved, name, fresh)) flash(t("ui.savedTo", { name: saved.name }));
        } else if (saved.directFailed) setProjectFile(undefined, fileName);
      }
      // 폴더에 썼거나 공유 창에서 보냈으면 저장을 확인한 것: 자동 보존이 안 돼도 이 곡·편집 상태로는 새 판으로 바꿀 수 있다
      if (work !== workId) return;
      // 쓰지 못해 다운로드로 물러났거나 기억한 파일에 바로 쓰지 못했으면 전에 확인한 저장도 믿지 않는다
      // (저장 창에서 고른 그 파일은 이미 비었을 수 있고, 기억한 파일은 지워졌을 수 있다)
      projectSaved = confirmedSave(projectSaved, saved, { song: current, editor: editorStateKey(editor), snapshots: list, recordTakes: groups });
    });
    notices = [];
    losses = undefined;
    offerUtf8 = false;
  }

  /** 프로젝트 파일로 저장한 것이 확인된 곡과 그때의 편집 상태(원곡·영상 맞춤 등, 파일에 함께 들어간다).
   *  다운로드는 끝났는지 알 수 없어 넣지 않는다 */
  let projectSaved = $state.raw<{ song: Song; editor: string; snapshots: readonly ProjectSnapshot[]; recordTakes: readonly RecordTakeGroup[] } | undefined>(undefined);

  /** 지금 곡과 편집 상태가 확인된 프로젝트 저장과 같은지 */
  function savedAsProject(): boolean {
    return !!history && !!projectSaved && history.song === projectSaved.song && snapshots === projectSaved.snapshots && takes.groups === projectSaved.recordTakes && editorStateKey(editorState()) === projectSaved.editor;
  }

  // 창 제목에 작업 중인 파일 이름. 프로젝트로 저장한 뒤 고친 곳이 있으면 ● (저장한 적 없는 곡은 표시하지 않는다)
  // 설치한 앱(크롬·엣지)은 앱 이름으로 시작하는 제목만 제목줄에 보여 주므로 순서를 바꾼다 (windowTitle.ts)
  const standaloneQuery = typeof matchMedia !== "undefined" ? matchMedia("(display-mode: standalone)") : undefined;
  let installed = $state(!!standaloneQuery?.matches);
  $effect(() => {
    if (!standaloneQuery?.addEventListener) return;
    const update = () => (installed = standaloneQuery.matches);
    standaloneQuery.addEventListener("change", update);
    return () => standaloneQuery.removeEventListener("change", update);
  });
  const unsavedMark = $derived(!!projectSaved && !savedAsProject());
  $effect(() => {
    document.title = windowTitle(fileName, !!song, unsavedMark, installed);
  });
  /** 제목줄이 없는 설치 앱(아이패드 홈 화면 앱 등)은 창 제목이 보이지 않아 위 띠에 곡 이름을 적는다 */
  /**
   * 좁은 위 띠 접기 (공통 UI 규격 A13). 폭 숫자나 기기 종류로 끊지 않고, 지금 언어·화면 배율로 한 줄에 들어가는지 재서
   * 잃는 것이 적은 차례로 한 단계씩 접는다:
   * 1 전체 음량·템포 표시 → 재생 선택 판, 2 BINOTE 이름 → 아이콘, 3 메뉴 다섯·도움말·설정 → 메뉴 단추 하나,
   * 4 폰 폭: 메뉴 단추, 되돌리기·다시, 재생·정지·시간, 음량 아이콘만 (재생 선택은 메뉴 단추 안으로), 5 앱 아이콘, 6 되돌리기·다시.
   * 처음으로·재생·정지·반복은 3단계까지 그대로 둔다
   */
  let topbarEl = $state<HTMLElement | undefined>(undefined);
  let barFold = $state(0);
  /** 폰 단계인데 자리가 남아 내보내기 아이콘을 위 띠에 둔 상태 */
  let phoneExport = $state(false);
  /** 접는 차례는 배치마다 다르다 (shellLayout.ts FOLD_STEPS). 새 배치는 숫자판 → 내보내기 글 → 보기 전환 → 이름 → 메뉴 → 폰 */
  const barLayout = $derived(shell2 ? "new" : "classic");
  const folded = $derived(foldedSteps(barLayout, barFold));
  function fitTopbar() {
    const el = topbarEl;
    if (!el) return;
    const max = FOLD_STEPS[barLayout].length;
    // 1px는 반올림 여유 (화면 배율에서 소수 px)
    const fits = () => {
      flushSync();
      return el.scrollWidth <= el.clientWidth + 1;
    };
    phoneExport = false;
    for (let fold = 0; fold <= max; fold++) {
      barFold = fold;
      if (fits()) break;
    }
    // 폰 단계까지 접고도 자리가 남으면 내보내기 아이콘을 꺼낸다. 다른 단추를 더 접어 가며 넣지는 않는다
    if (!folded.has("phone") || folded.has("undo")) return;
    phoneExport = true;
    if (!fits()) {
      phoneExport = false;
      flushSync();
    }
  }
  $effect(() => {
    const el = topbarEl;
    if (!el) return;
    const observer = new ResizeObserver(() => fitTopbar());
    observer.observe(el);
    // 글꼴을 다 받으면 글 폭이 바뀐다
    void document.fonts?.ready.then(() => fitTopbar());
    return () => observer.disconnect();
  });
  // 위 띠에 드는 글이 바뀌면 다시 잰다 (언어, 실험실 메뉴, 곡 유무, 재생 속도 표시, 템포 표시, 곡 이름, 화면 배율, 시간의 자릿수)
  $effect(() => {
    void [i18n.locale, labs.on, !!song, playRate !== 1, keepPitchOn, tapOpen, !!reference, tempoNow === undefined, barSongName, appearance.uiScale, shell2, plan?.left, plan?.right, clockDigits, gameChoiceOn(), profile.id];
    queueMicrotask(fitTopbar);
  });
  const clockDigits = $derived(clock(clockNow).length);
  /**
   * 게임 표시(GameChip)를 둘 자리: 보통은 위 띠의 곡 이름 옆. 새 배치에서 왼쪽 트랙 칸이 붙어 있으면 그 머리에 둔다
   * (위 띠에 두면 숫자판의 템포·박자 칸이 접힌다). 폰 폭은 위 띠에 자리가 없어 곡 이름이 있는 트랙 창 머리에 두고,
   * 그 머리가 없는 배치면 도구 줄 맨 앞에 둔다. 세 보기에서 자리가 같다
   */
  const gameChipAt = $derived<"bar" | "side" | "pane" | "tools" | undefined>(!song || !gameChoiceOn() ? undefined : shell2 && plan?.left === "dock" ? "side" : !folded.has("phone") ? "bar" : portrait && !shell2 ? "pane" : "tools");
  const gameChipItems = $derived.by((): MenuItem[] => {
    const items = menuSlots["lab.game"]();
    const switches: MenuItem[] = items === undefined ? [] : Array.isArray(items) ? items : [items];
    const from = songProfile({ meta: { profileId: gameNotice?.to === profile.id ? gameNotice.from : profile.id } });
    if (!openGameMove || gameKind(from.id) === gameKind(profile.id)) return switches;
    return [...switches, { separator: true }, { label: `${t("ui.gameMoveTo", { game: gameName(gameKind(profile.id)) })}…`, run: () => openGameMove?.(from.id, profile.id) }];
  });
  /** 새 배치: 접힌 트랙 목록 칸을 펴는 버튼을 도구 줄 앞에 둘지 */
  const paneCanExpand = $derived(shell2 && !!plan && plan.left !== "dock" && plan.left !== "drawer");
  const barSongName = $derived(song && installed && hasNoTitleBar(navigator.userAgent, navigator.maxTouchPoints ?? 0) ? songLabel(fileName, unsavedMark) : "");

  /** 새 판으로 바꾸는 동안 화면 입력과 MIDI 건반 입력을 막는다 */
  function lockForUpdate(on: boolean) {
    document.body.inert = on;
    document.body.style.cursor = on ? "wait" : "";
    midiKeys.paused = on;
  }

  /** 자동 보존을 이만큼 기다려도 끝나지 않으면 실패로 본다 (막은 화면이 풀리지 않는 일이 없게) */
  const UPDATE_SAVE_WAIT_MS = 15_000;
  /** 고친 뒤 이만큼 쉬면 내보낼 때 글자 수를 다시 센다 */
  const EXPORT_CHARS_DELAY_MS = 300;
  /** 피아노롤 예상 분할 위치: 고친 뒤 이만큼 쉬면 다시 나눠 본다 (ms) */
  const SPLIT_PREVIEW_DELAY_MS = 1200;
  /** 게임을 바꾼 뒤의 안내 줄: 고친 뒤 이만큼 쉬면 확인할 것을 다시 센다 (ms) */
  const GAME_NOTICE_DELAY_MS = 600;

  /**
   * 새 판으로 바꾸기 전: 화면 입력을 막고, 편집 중인 입력을 넣고 자동 보존한다. 막은 뒤라 기다리는 동안
   * 새 입력이 생기지 않는다.
   * - 저장되면(또는 자동 보존은 실패했지만 지금 곡·편집 상태를 프로젝트 파일로 저장한 것이 확인됐으면) 새로고침하기로
   *   정한 것이다. 되돌리지 않고 새로고침까지 막은 채로 둔다. 새 판 전환이 오지 않아도 applyUpdate가 직접 새로고침한다
   *   (새로고침 뒤 새 판이 아직 기다리면 안내가 다시 뜬다). 막은 뒤에는 고칠 수 없으므로 잃는 입력이 없다.
   *   바꾸기는 한 번에 하나라(applyUpdate), 막고 푸는 것은 지금 하는 바꾸기만 한다.
   * - 아니면 막은 것을 풀고 거부해 새로고침을 멈춘다. 이때는 새 판 전환을 요청하지 않았다
   */
  async function beforeUpdate(): Promise<void> {
    lockForUpdate(true);
    const save = () =>
      new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("autosave timeout")), UPDATE_SAVE_WAIT_MS);
        flushAutosave().then(resolve, reject).finally(() => clearTimeout(timer));
      });
    try {
      // 막기 전에 친 글·누른 건반(아직 반영 대기 중)까지 넣는다
      midiKeys.flushPending();
      flushAllEditors();
      await save();
      // 저장을 기다리는 사이 반영된 것이 있으면 한 번 더 적는다
      flushAllEditors();
      if (autosaved.dirty(autosaveState())) await save();
    } catch (e) {
      flushAllEditors();
      if (!savedAsProject()) {
        lockForUpdate(false);
        throw e;
      }
    }
  }

  /** 설정을 바꾸고 다시 열기 전: 열기만 하고 고치지 않은 곡도 지난 작업에 남긴다 (평소 자동 보존은 고친 뒤에만 적는다) */
  async function beforeSettings(): Promise<void> {
    if (song && !savedAsProject() && !autosaved.pending && !autosaved.dirty(autosaveState())) autosaved.reset(undefined);
    await beforeUpdate();
  }

  /** 자동 보존이 계속 안 될 때: 묻고 나서 저장 없이 새 판으로 바꾼다 */
  async function reloadWithoutSaving() {
    if (pwa.applying) return;
    // 저장은 건너뛰지만 막기·직접 새로고침은 다른 바꾸기와 같다 (바꾸는 동안 친 것이 사라지지 않게)
    if (await ask({ title: t("ui.askReload"), body: t("ui.askReloadBody"), action: t("ui.askReloadAction"), danger: true }))
      void applyUpdate(() => {
        lockForUpdate(true);
      });
  }

  /**
   * 자동 보존이 비교하는 상태: 곡과 타브 튜닝·녹화 꾸미기(곡 밖 편집 상태). 튜닝·카포·꾸미기만 바꿔도 다시 적는다
   * (꾸미기 이미지는 고르기·빼기 때 바로 이 기기 저장소에 적히므로, 곡에 적힌 이름도 같이 따라가야 되살릴 때 어긋나지 않는다).
   * 트랙 고르기·보기 방식 같은 다른 화면 상태만 바뀐 것으로는 새 기록을 만들지 않는다
   */
  type AutosaveState = WorkAutosave<Song>;
  /** 녹화 꾸미기 값 (.mme 화면 상태, recordScene). 한 번도 만지지 않은 곡은 undefined. 나머지는 아래 "녹화 꾸미기" */
  let recordScene = $state.raw<RecordSceneFit | undefined>(undefined);
  const tabsKeyOf = (tuning: TuningName, fret: number, scene: RecordSceneFit | undefined) => editorStateKey({ tuning, capo: fret, ...(scene ? { recordScene: scene } : {}) });
  const tabsKey = $derived(tabsKeyOf(tuningName, capo, recordScene));
  function autosaveState(current: Song | undefined = history?.song, name: string = fileName): AutosaveState | undefined {
    return current ? { song: current, tabs: tabsKey, name, snapshots, recordTakes: takes.groups } : undefined;
  }

  // 작업 자동 보존: 곡을 열거나 새로 만들 때마다 새 작업 id. 고친 뒤에만 적는다.
  // 롤·타브 보기도 이 값이 바뀔 때(곡을 열 때만) 새로 만든다 (옛 곡의 커서·보던 자리가 남지 않게)
  let workId = $state(newWorkId());
  /**
   * 보기 세대 번호: 곡을 열 때마다 1씩 (같은 작업을 다시 되살려도). 롤·타브 보기를 새로 만들고({#key}),
   * 옛 보기가 늦게 알린 자리·커서를 버리는 데 쓴다. workId는 자동 보존·프로젝트 파일 기억에만 쓴다
   */
  let viewGen = $state(0);
  /** 이 작업으로 저장에 성공한 곡 (아직 안 적었으면 연 그대로의 곡). 이것과 같으면 적을 것이 없다.
   *  실행 취소로 연 그대로 돌아와도 이미 적은 기록이 있으면 그 기록을 지금 상태로 고쳐 적는다.
   *  저장이 실패하면 적지 않은 것으로 남아 다음 기회에 다시 적는다 */
  const autosaved = new AutosaveTracker<AutosaveState>(sameAutosave);
  let autosaveTimer: ReturnType<typeof setTimeout> | undefined;
  /** 보낸 순서대로 적고, 실패하면 거부로 알린다 (업데이트 새로고침이 저장 실패를 성공으로 보지 않게) */
  const autosaveQueue = new AutosaveQueue(autosaved);
  const autosaveClock = new AutosaveClock();
  /** 저장소에 기록이 있는 것을 아는 작업 (이 탭에서 적었거나 되살린 것) */
  const keptWorks = new Set<string>();
  let works = $state.raw<readonly WorkSummary[]>([]);
  let recoverOpen = $state(false);
  /** 탭 사이 잠금: 이 탭이 고치는 작업을 다른 탭이 같은 기록으로 이어 쓰지 않게 한다 */
  const workLocks = new WorkLocks();
  $effect(() => {
    void workLocks.claim(workId);
  });
  /** 되살리기 목록에서 다른 탭이 열고 있는 작업 */
  let worksElsewhere = $state.raw<ReadonlySet<string>>(new Set());
  /** 자동 보존이 잇달아 실패하는지. 문제가 있으면 상태줄에 "보존 안 됨"을 띄운다 */
  let saveHealth = $state.raw<SaveHealth>(SAVE_HEALTHY);

  async function refreshWorks() {
    const [list, elsewhere] = await Promise.all([listWorks(), workLocks.heldElsewhere()]);
    works = list;
    worksElsewhere = elsewhere;
  }

  /** 전체 백업 (Backup.svelte) */
  let backup = $state<ReturnType<typeof Backup> | undefined>(undefined);
  /** 압축 파일이면 악보로 열지 않고 백업에서 곡 열기 창을 연다 */
  function takeBackup(file: File): boolean {
    if (!backup || !/\.zip$/i.test(file.name)) return false;
    void backup.openFile(file);
    return true;
  }
  /** 백업에 담을 작업: 지금 연 곡은 화면의 곡으로 (아직 자동 보존되지 않은 편집도 들어가게) */
  async function backupSource(): Promise<BackupSource> {
    flushAllEditors();
    const now = autosaveState();
    const record = now && workRecord(now);
    const changed = autosaved.dirty(now) || autosaved.pending;
    await refreshWorks();
    // 자동 보존된 그대로면 그 시각을 적는다 (백업을 받은 시각 때문에 같은 작업이 더 새것으로 보이지 않게)
    const saved = changed ? undefined : works.find((w) => w.id === record?.id);
    return { current: record && saved ? { ...record, savedAt: saved.savedAt } : record, works, elsewhere: worksElsewhere };
  }
  /** 백업에서 꺼낸 곡을 프로젝트 파일 열기와 같은 길로 연다. 늘 새 작업이라 지난 작업은 고친 뒤에만 한 줄 는다 */
  async function openFromBackup(file: File): Promise<"opened" | "cancelled" | { problem: string }> {
    if (!(await askReplaceSong({ name: file.name }))) return "cancelled";
    const before = history;
    await openPicked(file);
    // 까닭(더 새 버전 파일 등)은 창에 가려 상태줄이 안 보이므로 창에도 보인다
    if (history === before) return { problem: error };
    recoverOpen = false;
    settings = undefined;
    // 처음 저장할 때 저장 폴더의 같은 이름 파일을 덮어쓰지 않게
    nameUnsure = true;
    return "opened";
  }

  /** 자동 보존 결과를 적어 두고, 적혔는지를 돌려준다. 공간이 꽉 찼으면 남은 공간을 다시 읽는다 */
  function noteAutosave(result: WorkSaveResult): boolean {
    saveHealth = noteSave(saveHealth, result);
    if (result === "quota") void checkSpace();
    // 새 판 바꾸기 때 실패했어도 지금 곡이 적혔으면 그 안내는 거둔다 (다시 누르면 바로 바뀐다)
    if (result === "saved") pwa.updateFailed = false;
    return result === "saved";
  }

  /** 상태줄 "보존 안 됨"에 올릴 안내. 곡이 없거나 문제가 없으면 undefined. 새 판 바꾸기 때 실패한 것도 함께 보인다 */
  const unsavedNote = $derived.by(() => {
    const trouble = saveTrouble(saveHealth) ?? (pwa.updateFailed ? "failed" : undefined);
    if (!song || !trouble) return undefined;
    if (trouble !== "quota") return t("ui.autosaveFailedHelp");
    const space = pwa.space ? ` (${t("ui.storageSpace", { used: formatBytes(pwa.space.usage), free: formatBytes(freeBytes(pwa.space)) })})` : "";
    return t("ui.autosaveQuotaHelp") + space;
  });

  /** "보존 안 됨"의 [다시 시도]: 편집기 입력까지 넣고 곧바로 적는다 */
  function retryAutosave() {
    flushAllEditors();
    flushAutosave().then(
      () => {
        // 적을 것이 남지 않았다 (방금 적었거나 이미 적혀 있다)
        saveHealth = SAVE_HEALTHY;
        pwa.updateFailed = false;
        flash(t("ui.autosaveRetried"));
      },
      () => flash(t("ui.autosaveRetryFailed")),
    );
  }
  // 지난번에 문서가 내려가며 급히 적어 둔 작업이 있으면 먼저 저장소로 옮기고 목록을 읽는다
  const worksReady = adoptStashedWorks().then(refreshWorks, refreshWorks);
  // 구글 로그인에 다녀왔으면 떠날 때의 곡을 다시 열고 하던 일을 잇는다
  const back = typeof location !== "undefined" ? driveReturn(location.search) : undefined;
  if (back) {
    // 새 로그인이다. 다른 탭도 앞 로그인의 출입증을 버리고 새로 받는다
    if (!back.error) driveLoginState.say("in");
    window.history.replaceState(window.history.state, "", withoutDriveReturn(location.href));
    void worksReady.then(async () => {
      if (back.workId) await restoreWork(back.workId);
      // 곡을 다시 열지 못했으면 저장할 것이 없다 (까닭은 상태줄에 있다)
      if (!DRIVE_ON) return;
      // 자동 이어 쓰기 상태에서 로그인했으면 창을 열지 않고 이어서 맞춘다
      if (back.mode === "sync") {
        if (back.error) error = t("ui.driveLoginFailed", { code: back.error });
        return;
      }
      if (back.mode === "open" || song) driveOpen = { mode: back.mode, loginError: back.error, afterLogin: !back.error };
    });
  }
  // 홈 화면에 설치해 쓰면 묻지 않고도 지속 공간을 주는 브라우저가 많다 (iPad 홈 화면 앱 등)
  if (typeof matchMedia !== "undefined" && matchMedia("(display-mode: standalone)").matches) void requestPersistentStorage();
  else void checkStorage();

  /**
   * 바뀐 곡을 자동 보존에 적는다. 돌려준 약속은 지금 곡이 적히면(또는 이미 진행 중인 그 저장이 성공하면) 풀리고,
   * 적지 못하면 거부된다
   */
  function flushAutosave(): Promise<void> {
    clearTimeout(autosaveTimer);
    autosaveTimer = undefined;
    autosaveClock.saving();
    return autosaveQueue.flush(autosaveState(), (state) => {
      stallLog.action("autosave");
      const record = workRecord(state);
      // 보낸 순서대로 적는다: 늦게 끝난 앞 저장이 뒤 저장을 덮지 않게
      return () => keepWork(record);
    });
  }

  async function keepWork(record: WorkRecord): Promise<boolean> {
    const ok = noteAutosave(await saveWork(record));
    if (ok) keptWorks.add(record.id);
    return ok;
  }

  /** 지금 곡이 저장소에 있게 한다. 고친 것이 있으면 적고, 열기만 해서 기록이 없는 곡은 "고치지 않음" 표시로 적는다 (고친 작업을 밀어내지 않게) */
  async function keepOpened(): Promise<void> {
    const work = workId;
    await flushAutosave();
    const now = autosaveState();
    if (!now || work !== workId || keptWorks.has(work)) return;
    // 기다리는 사이 고쳤으면 그 편집을 적는다
    if (autosaved.dirty(now) || autosaved.pending) return flushAutosave();
    const record: WorkRecord = { ...workRecord(now), untouched: true };
    await autosaveQueue.add(() => keepWork(record));
  }

  /** 자동 보존에 적을 기록 (지금 작업 id로) */
  function workRecord({ song: current, name, snapshots: list, recordTakes: groups }: AutosaveState): WorkRecord {
    return {
      id: workId,
      savedAt: Date.now(),
      fileName: name,
      title: current.meta.title,
      trackCount: current.tracks.length,
      noteCount: current.tracks.reduce((sum, tr) => sum + tr.notes.length, 0),
      project: writeProject(current, projectWriteOptions(editorState(), kept, APP_VERSION, (list ?? []) as readonly ProjectSnapshot[], (groups ?? []) as readonly RecordTakeGroup[])),
    };
  }

  /**
   * 문서가 내려가거나 가려질 때, 아직 적히지 않은 편집을 곧바로 끝나는 자리에 급히 적어 둔다.
   * 새로고침·탭 닫기에서는 자동 보존 저장(IndexedDB)이 시작도 못 하고 문서가 사라질 수 있다.
   * 저장이 끝나면 지워지고, 못 끝났으면 다음에 열 때 지난 작업으로 옮겨진다
   */
  function stashAutosave() {
    const now = autosaveState();
    if (!now || !(autosaved.dirty(now) || autosaved.pending)) return;
    try {
      stashWork(workRecord(now), undefined, snapshots.length > 0 || takes.groups.length > 0 ? () => workRecord({ ...now, snapshots: [], recordTakes: [] }) : undefined);
    } catch {
      // 기록을 만들지 못해도 아래 자동 보존은 그대로 한다
    }
  }

  $effect(() => {
    const now = autosaveState(song);
    untrack(() => {
      if (!autosaved.dirty(now)) return;
      if (driveAuto) {
        // MIDI 건반처럼 누름 신호 없이 들어온 음도 입력으로 친다
        touch.at = Date.now();
        driveAuto.edited(workId);
      }
      clearTimeout(autosaveTimer);
      // 쉬지 않고 고치는 동안에도 10초마다 적는다. 때가 됐으면 타이머를 거치지 않는다:
      // 느린 기기에서 편집이 밀리면 다음 편집이 타이머보다 먼저 와서 계속 미뤄진다
      const wait = autosaveClock.edited(Date.now());
      if (wait > 0) autosaveTimer = setTimeout(() => flushAutosave().catch(() => {}), wait);
      else flushAutosave().catch(() => {});
    });
  });

  // 탭을 숨기거나 닫을 때 바로 적는다 (모바일은 beforeunload가 잘 오지 않는다)
  $effect(() => {
    const onhide = () => {
      if (document.visibilityState !== "hidden") {
        // 돌아오면 다른 탭에서 열린 작업 표시를 다시 읽는다 (그사이 그 탭을 닫았을 수 있다)
        void workLocks.heldElsewhere().then((s) => (worksElsewhere = s));
        return;
      }
      // 편집기에 아직 반영 안 된 입력까지
      flushAllEditors();
      stashAutosave();
      flushAutosave().catch(() => {});
      // 아이패드·폰에서 앱을 나가면(홈으로, 다른 앱으로, 전원 버튼) 재생을 멈춘다. 그대로 두면 안 보이는 채로
      // 곡 끝까지 소리가 났다. PC는 다른 탭을 보며 들을 수 있게 둔다
      if (navigator.maxTouchPoints > 0) stop();
    };
    const onpagehide = () => {
      flushAllEditors();
      stashAutosave();
      flushAutosave().catch(() => {});
      stop();
    };
    document.addEventListener("visibilitychange", onhide);
    window.addEventListener("pagehide", onpagehide);
    return () => {
      document.removeEventListener("visibilitychange", onhide);
      window.removeEventListener("pagehide", onpagehide);
    };
  });

  // 큰 곡은 오선보를 만들기 전에 먼저 적는다. 여는 동안 메모리가 모자라 브라우저가 앱을 닫아도 곡이 남게.
  // 오선보가 나오는 길(보기 버튼, 편집기 위 칸, 오선보로 저장한 곡 열기)이 여러 갈래라, 그리는 자리 한 곳에서 막는다
  const staffWanted = $derived(!!song && (viewMode === "staff" || staffOn));
  const songIsBig = $derived(!!song && sizeOf(song).notes >= BIG_SONG_NOTES);
  /** 오선보를 그려도 되는 보기 세대. 오선보가 보이는 동안만 유지하고, 다시 열면 또 적는다 */
  let staffReady = $state(-1);
  const staffHeld = $derived(songIsBig && staffReady !== viewGen);
  /** 저장을 기다리는 동안 들고 있는, 오선보로 가지고 갈 선택한 음 */
  let staffCarry: readonly string[] = [];
  $effect(() => {
    const gen = viewGen;
    if (!staffWanted) {
      staffReady = -1;
      return;
    }
    let live = true;
    untrack(() => {
      if (staffReady === gen) return;
      if (!songIsBig) {
        staffReady = gen;
        return;
      }
      const wait = new Promise<void>((resolve) => setTimeout(resolve, STAFF_SAVE_WAIT_MS));
      // 적지 못해도 오선보는 연다 (까닭은 상태줄 "보존 안 됨"이 알린다)
      void Promise.race([keepOpened().catch(() => {}), wait]).then(() => {
        if (!live) return;
        const carry = staffCarry;
        staffCarry = [];
        staffReady = gen;
        if (carry.length === 0 || viewMode !== "staff") return;
        flushSync();
        selectNoteIds(carry);
      });
    });
    return () => {
      live = false;
    };
  });

  // 곡을 연 동안 "열고 있음"을 적어 두고 탭을 닫을 때 지운다. 다음에 열 때 남아 있으면 갑자기 닫힌 것이라 이어서 열지 묻는다
  $effect(() => {
    if (!song) return;
    const id = workId;
    const staff = staffWanted;
    // 문서가 내려갈 때는 pagehide 다음에 visibilitychange가 온다. 지운 표시를 그때 다시 적지 않는다
    let left = false;
    const mark = () => {
      if (!left) markOpenWork({ id, at: Date.now(), staff, hidden: document.visibilityState === "hidden" });
    };
    const leave = () => {
      left = true;
      clearOpenWork(id);
    };
    // 뒤로 가기로 되살아난 문서는 다시 적는다
    const back = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      left = false;
      mark();
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", back);
    return () => {
      document.removeEventListener("visibilitychange", mark);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", back);
      leave();
    };
  });
  /** 지난번에 갑자기 닫힌 곡. 시작 화면에서 이어서 열지 묻는다 */
  let resume = $state.raw<ResumeOffer<WorkSummary> | undefined>(undefined);
  // 다른 탭이 열고 있는 곡인지 알 수 없는 브라우저(Web Locks 없음)에서는 묻지 않는다. 두 탭이 같은 기록을 고치게 될 수 있다
  if (typeof navigator !== "undefined" && navigator.locks && !back)
    void worksReady.then(() => {
      if (!song) resume = resumeOffer(openWorksLeft(), works, worksElsewhere);
    });
  // 답을 받았거나 다른 곡을 열었으면 다시 묻지 않는다 (곡은 지난 작업에 그대로 있다)
  function dropResume() {
    for (const id of resume?.marks ?? []) if (id !== workId) clearOpenWork(id);
    resume = undefined;
  }
  $effect(() => {
    if (song) untrack(dropResume);
  });
  /** 오선보를 보던 큰 곡이 갑자기 닫혔으면 오선보를 끄고 연다. 같은 자리에서 또 닫히지 않게 */
  const resumeInRoll = $derived(!!resume && resume.open.staff && !resume.open.hidden && resume.work.noteCount >= BIG_SONG_NOTES);
  async function resumeWork() {
    const offer = resume;
    if (!offer) return;
    if (resumeInRoll && staffOn) toggleStaff();
    await restoreWork(offer.work.id, resumeInRoll ? "roll" : undefined);
  }

  /** 오류가 난 뒤 바로 적는다. 편집기 반영이 또 예외를 던져도 보존은 한다. 적었으면 true */
  async function saveAfterCrash(): Promise<boolean> {
    try {
      flushAllEditors();
    } catch {
      // 편집기 상태가 깨졌어도 이미 반영된 곡은 적는다
    }
    try {
      await flushAutosave();
      return true;
    } catch {
      return false;
    }
  }

  // 아무도 받지 않은 예외·거부: 최근 오류에 적고(진단 정보 복사에 담긴다) 곧바로 자동 보존한 뒤 알린다
  $effect(() =>
    watchUncaught(window, (item) => {
      void saveAfterCrash().then((saved) => {
        error = t("ui.withReason", { message: t(saved ? "ui.crashSaved" : "ui.crashNotSaved"), reason: item.message });
      });
    }),
  );

  // 화면이 멈춘 시간과 그때 곡 크기 (진단 정보 복사에 담긴다)
  $effect(() => {
    setSongSize(() => (history ? sizeOf(history.song) : undefined));
    return watchStalls();
  });

  /** 오류 경계(ViewGuard)가 받은 오류: 적고 바로 보존한다. 안내는 그 자리에 경계가 보인다 */
  function viewFailed(where: string): (e: unknown) => void {
    return (e) => {
      errorLog.note(`view:${where}`, e);
      if (where === viewMode) shownPlace = undefined;
      console.error(e);
      void saveAfterCrash();
    };
  }

  /** 창 자리 오류 경계의 [닫기]: 열린 창을 모두 닫는다 (어느 창이 깨졌는지 몰라도 닫히게) */
  function closeAllDialogs() {
    midi = undefined;
    transcribeOpen = undefined;
    loopInsert = undefined;
    paste = undefined;
    voicing = undefined;
    slide = undefined;
    grace = undefined;
    trill = undefined;
    gate = undefined;
    legato = undefined;
    bend = undefined;
    labDialog = undefined;
    loudnessOpen = false;
    stemOpen = false;
    memoEdit = undefined;
    memoPanelOpen = false;
    tempoListOpen = false;
    reverbDialog = undefined;
    arpeggio = undefined;
    madeRestoreOpen = undefined;
    volumeOpen = undefined;
    deleteBarsOpen = false;
    chordAttOpen = undefined;
    retuning = false;
    customTuning = false;
    transposing = undefined;
    showKeymap = false;
    settings = undefined;
    about = false;
    releaseNotes = undefined;
    recoverOpen = false;
    backup?.close();
    eventEdit = undefined;
    tempoChangeOpen = false;
    tempoRampOpen = false;
    fermataOpen = undefined;
    tempoSnapOpen = undefined;
    tempoLengthOpen = false;
    timeScaleOpen = false;
    instrumentKeyOpen = false;
    printOpen = false;
    tempoFitOpen = false;
    foldOpen = false;
    fastRunOpen = false;
    offgridOpen = false;
    loose = undefined;
    looseNotice = undefined;
    looseMuted = false;
    meterOpen = false;
    meterFixedAt = undefined;
    songInfoOpen = false;
    tupletOpen = false;
    addScoreOpen = false;
    optimizing = undefined;
    fitOpen = undefined;
    outputOpen = false;
    ensembleOpen = false;
    shareOpen = false;
    driveOpen = undefined;
    if (driveAuto) driveAuto.asking = false;
    closeShared();
  }

  /** 지난 작업을 연다. view: 적힌 보기 대신 이 보기로 연다 */
  async function restoreWork(id: string, view?: ViewMode) {
    const record = await loadWork(id);
    try {
      if (!record) throw new Error("gone");
      const result = projectFromObject(JSON.parse(record.project));
      // 다른 탭이 이 작업을 이어 쓰고 있으면 사본(새 작업)으로 연다. 같은 기록을 두 탭이 서로 덮어쓰지 않게
      const mine = await workLocks.claim(id);
      const saved = parseEditorState(result.editor, result.song);
      const state: EditorState = view ? { ...saved, viewMode: view } : saved;
      workOpening = true;
      openSong(result.song, record.fileName, undefined, { recorded: state });
      kept = keptFields(result);
      snapshots = result.snapshots;
      if (history) takes.load(result.recordTakes, history.song);
      // 되살린 작업을 이어 고치면 같은 기록을 덮어쓴다
      if (mine) {
        workId = id;
        keptWorks.add(id);
      }
      const work = workId;
      // 그 작업의 프로젝트 파일이 기억돼 있으면 다시 바로 쓴다 (처음 저장할 때 쓰기 허락을 다시 묻는다).
      // 자동 보존 기록의 이름과 저장할 때 적어 둔 이름이 어긋나면 어느 파일에도 덮어쓰지 않게 이름을 믿지 않는다.
      // 사본은 다른 탭이 쓰는 파일을 덮지 않게 파일을 기억하지 않고 처음 저장할 때 이름을 묻는다
      const stored = mine ? await recallProjectFile(id) : "unknown";
      const restored = stored === "unknown" ? { file: undefined, unsure: !!record.fileName } : restoreWorkFile(record.fileName, stored, (f) => f.name);
      if (workId === work) {
        projectFile = restored.file;
        nameUnsure = restored.unsure;
      }
      applyEditor(state);
      notices = [...result.diagnostics, ...fitNotices()];
      losses = undefined;
      recoverOpen = false;
      if (!mine) flash(t("ui.recoverAsCopy"));
    } catch {
      error = t("ui.recoverFailed");
      // 잠금을 잡은 뒤 실패했으면 지금 고치는 작업을 다시 맡는다
      void workLocks.claim(workId);
    } finally {
      workOpening = false;
    }
    void refreshWorks();
  }

  async function removeWork(id: string) {
    await forgetWork(id);
    keptWorks.delete(id);
    if (resume?.work.id === id) dropResume();
    rememberProjectFile(id, undefined).catch(() => {});
    // 그 곡을 올리던 중이었으면 끊고, 하던 일이 다시 적었을 수 있는 것까지 지운다
    driveAuto?.forget(id);
    const drop = () => Promise.all([dropDriveLink(id), driveRows.drop(id)]);
    void drop();
    void driveTurn(drop);
    void dropBackdrop(id);
    await refreshWorks();
  }

  /** 곡을 연다. file: 다시 쓸 수 있는 프로젝트 파일 (없으면 앞 곡의 파일을 버린다) */
  /**
   * 곡을 열 때 열려 있던 원곡·배경 영상을 둘지 정하는 근거. recorded: 새 곡(프로젝트·지난 작업)에 적힌 원곡·영상 맞춤값.
   * sameSource: 열린 원곡을 받아 적어 만든 곡이라 원곡·영상을 그대로 쓴다.
   * withReference: 새 곡과 함께 들어온 원곡 이름 (그 원곡만 두고 영상은 닫는다)
   */
  interface OpenMedia {
    readonly recorded?: Pick<EditorState, "reference" | "video"> | undefined;
    readonly sameSource?: boolean;
    readonly withReference?: string | undefined;
  }

  /** 파일의 곡을 화면에 올릴 모양으로 맞춘다. 드라이브에서 받은 곡도 이 모양으로 맞춰 견준다 */
  function asOpened(opened: Song): ReturnType<typeof linkCommentMemos> {
    // 트랙 색을 트랙마다 정해 두지 않은 예전 곡은 지금까지 보이던 색으로 한 번 맞춘다 (그 뒤로는 트랙을 옮겨도 그대로)
    const openedProfile = songProfile(opened);
    // 곡은 파일에 적힌 그대로 연다 (PC 곡도 틱 칸에 맞추지 않는다. 틱 모양은 글을 쓸 때 계산한다)
    const shownColors = keepShownColors(
      opened,
      scoreGroups(opened, (playerId) => maxChordsOf(openedProfile, opened.players.find((p) => p.id === playerId)?.instrument.canonical)),
    );
    // 주석과 작업 메모: 옮긴 트랙은 메모대로 글 속 주석을 맞추고, 실험실을 켰으면 아직 안 옮긴 트랙의 주석을 메모로 처음 한 번 옮긴다 (기록 밖)
    return linkCommentMemos(shownColors, { link: true });
  }

  function openSong(opened: Song, name: string, file?: FileSystemFileHandle, media: OpenMedia = {}) {
    stallLog.action("open");
    const linked = asOpened(opened);
    const next = linked.song;
    // 녹음 중이면 앞 곡에 넣고 끝낸다 (준비 중이면 취소). 남겨 두면 정지 감지가 새 곡에 넣는다
    endRecording();
    tapEntry.clearResult();
    repitchHere.stop();
    // 앞 곡에서 찍다 만 탭은 버린다. 남겨 두면 정지 감지가 새 곡 템포를 바꾼다
    clearTaps();
    tapResult = "";
    tapReview = undefined;
    // 영상 마디의 결과·파형 맞추기 제안도 앞 곡 것이라 버린다 (찾은 마디 시각은 영상 것이라 둔다)
    videoBarsResult = "";
    videoBarsReview = undefined;
    stop();
    error = "";
    notices = [];
    losses = undefined;
    offerUtf8 = false;
    // 앞 곡 편집기에 남은 입력과 자동 보존을 먼저 적고, 새 곡은 새 작업으로
    flushAllEditors();
    // 방금 들어간 입력은 고쳤다는 알림보다 새 곡이 먼저 열린다. 앞 곡에 올릴 것이 있다고 여기서 적는다
    if (autosaved.dirty(autosaveState())) driveAuto?.edited(workId);
    flushAutosave().catch(() => {});
    workId = newWorkId();
    projectSaved = undefined;
    nameUnsure = false;
    kept = {};
    // 곡 스냅샷은 곡(작업)마다 따로다
    snapshots = [];
    takes.clear();
    snapshotsWarned = false;
    setProjectFile(file, file ? name : undefined);
    savedFits = {};
    // 앞 곡의 원곡·배경 영상은 닫는다. 새 곡에 같은 파일의 맞춤값이 적혀 있으면 두고 applyEditor가 그 맞춤값을 씌운다.
    // 열린 원곡을 받아 적어 만든 곡이면 그대로 둔다
    const recordedReference = media.recorded?.reference ?? (media.withReference !== undefined ? { name: media.withReference } : undefined);
    if (!keepOpenMedia(reference?.name, recordedReference, media.sameSource)) closeReference();
    if (!keepOpenMedia(video ? videoName : undefined, media.recorded?.video, media.sameSource)) closeVideo();
    // 원곡 다듬기 목록은 앞 곡 것이라 비운다
    cutSession = undefined;
    // 받아 적은 구간을 넣을 트랙으로 고른 것도 앞 곡 것이다
    loopTargets = new Map();
    trackView = {};
    listenDb = {};
    listenGame = false;
    listenVoice = {};
    // 녹화 꾸미기 값·이미지도 앞 곡 것이라 버린다
    recordScene = undefined;
    dropSceneImage();
    // 새 곡은 기본 튜닝으로 시작한다. 프로젝트 파일이면 applyEditor가 적힌 튜닝으로 다시 잡는다
    tuningName = "standard";
    capo = 0;
    autosaved.reset(autosaveState(next, name));
    history = newHistory(next);
    gameNotice = undefined;
    sync(next);
    activeTrackId = next.tracks[0]?.id;
    fileName = name;
    flash("");
    // 앞 곡의 요약 알림과 v 없는 글 알림은 치운다
    dropSummary();
    if (volumeToast) dismissToast(volumeToast);
    volumeToast = undefined;
    dropKeyOffer();
    if (linked.failed.length) noteMemoLinkFailed(linked.failed);
    resetSongView();
    midiKeys.dropPending();
  }

  /**
   * 곡을 열 때 새 곡에 남으면 안 되는 상태는 여기에 더한다 (모든 곡 열기 길이 openSong을 지난다).
   * 보기 세대 번호를 올려 롤·타브 보기를 새로 만들고, 보기를 바꿀 때 이어 보던 자리·확대·타브 커서 기억,
   * 재생 위치·반복 구간, 고른 템포·마커와 열린 창, 옛 트랙 id를 가리키는 상태를 비운다 (목록은 songView.ts).
   * 보기 방향·편집기 수·화면 배치·음량·키맵처럼 곡과 상관없는 설정은 그대로 둔다
   */
  function resetSongView() {
    const fresh = freshSongView(viewGen);
    viewGen = fresh.viewGen;
    cursor = fresh.cursor;
    cursorExact = fresh.cursorExact;
    loop = fresh.loop;
    loopExact = undefined;
    loopStash = fresh.loopStash;
    pickedEvent = fresh.pickedEvent;
    eventEdit = fresh.eventEdit;
    memoEdit = fresh.memoEdit;
    reveal = fresh.reveal;
    laneExtra = fresh.laneExtra;
    paneScope = undefined;
    volumeSheet = undefined;
    extraChosen = [...fresh.extraChosen];
    extraStamps = [...fresh.extraStamps];
    arpeggio = fresh.arpeggio;
    slide = fresh.slide;
    grace = fresh.grace;
    trill = fresh.trill;
    gate = fresh.gate;
    legato = undefined;
    bend = fresh.bend;
    labDialog = fresh.labDialog;
    reverbDialog = fresh.reverbDialog;
    loudnessOpen = fresh.loudnessOpen;
    transposing = fresh.transposing;
    voicing = fresh.voicing;
    tempoChangeOpen = fresh.tempoChangeOpen;
    tempoRampOpen = fresh.tempoRampOpen;
    fermataOpen = fresh.fermataOpen;
    tempoSnapOpen = fresh.tempoSnapOpen;
    tempoLengthOpen = fresh.tempoLengthOpen;
    timeScaleOpen = fresh.timeScaleOpen;
    instrumentKeyOpen = fresh.instrumentKeyOpen;
    gameMoveOpen = fresh.gameMoveOpen;
    printOpen = fresh.printOpen;
    tempoFitOpen = fresh.tempoFitOpen;
    offgridOpen = fresh.offgridOpen;
    meterOpen = fresh.meterOpen;
    songInfoOpen = fresh.songInfoOpen;
    split = fresh.split;
    previewSplit = undefined;
    splitFixed = fresh.splitFixed;
    splitRan = false;
    fitOpen = fresh.fitOpen;
    compactNote = fresh.compactNote;
    exportCopied = fresh.exportCopied;
    Object.assign(viewMemory, emptyViewMemory());
    shownPlace = undefined;
    // 여러 트랙 복사본은 트랙 id로 제 트랙을 찾는다. 다른 곡도 트랙 id가 t1, t2…라 엉뚱한 트랙에 붙으므로 버린다
    // (한 트랙 복사본은 지금 고른 트랙에 붙으니 다른 곡으로 옮기는 데 그대로 쓴다)
    if (noteClipboard.clip?.trackIds) noteClipboard.clip = undefined;
  }

  /**
   * 지금 곡을 다른 곡으로 바꾸기 전에 묻는 한 가지 규칙: 새 악보, 악보 열기, MML@ 새 곡으로 열기, 끌어다 놓기,
   * 예제·템플릿이 모두 이것을 쓴다. 프로젝트로 저장한 뒤 고친 것이 없으면 묻지 않는다.
   * 앞 곡은 자동 보존에 남으므로 "사라진다"가 아니라 "지난 작업 되살리기에서 다시 연다"고 알린다.
   * name: 여는 파일 이름 (파일을 열 때), kind "new": 빈 새 악보
   */
  async function askReplaceSong(how: { name: string } | "new" | "song"): Promise<boolean> {
    if (!history?.canUndo || savedAsProject()) return true;
    const title = how === "new" ? t("ui.askNewSong") : how === "song" ? t("ui.askReplaceSong") : t("ui.askOpenFile", { name: how.name });
    return askSong({ title, body: t("ui.askReplaceBody"), action: how === "new" ? t("ui.askNewSongAction") : t("ui.askOpenAction") });
  }

  /** 빈 악보로 시작한다. 고친 내용이 있으면 먼저 묻는다 */
  async function startNewSong() {
    if (!(await askReplaceSong("new"))) return;
    openSong(newSong({ playerName: instrumentName("piano"), trackName: t("ui.newTrackName", { n: 1 }), profileId: newSongProfile().id }), "");
  }

  // 예제 곡 (examples): 앱에 딸린 .mme를 늘 이름 없는 새 곡으로 연다. 곡 안의 글 열쇠(lesson.*)는 지금 언어로 바꾸고,
  // 곡 버전 "완성본"도 함께 연다 (examples.ts)
  /** 예제를 연 곡 (그 곡의 실행 취소 기록과 함께: 다른 곡을 열면 기록이 바뀌어 예제가 아니게 된다) */
  let exampleOpen = $state.raw<{ id: ExampleId; history: unknown; model: Song | undefined } | undefined>(undefined);
  async function openExample(id: ExampleId, ask = true, view?: ViewMode) {
    if (ask && !(await askReplaceSong("song"))) return;
    try {
      const { song: opened, snapshots: kept } = localizeExample(await readExample(id), (key) => t(key as MessageKey));
      openSong(opened, "");
      snapshots = kept;
      exampleOpen = { id, history, model: kept.find((x) => x.id === "final")?.song };
      modelBandShut = false;
      // 기타 예제는 타브, 피아노 예제는 피아노롤로 연다 (따라 하기에서 고른 보기가 있으면 그 보기로)
      const shown = view ?? EXAMPLES.find((x) => x.id === id)?.view;
      if (shown) showView(shown);
      flash(t("ui.exampleOpened", { name: opened.meta.title, final: t("lesson.final") }));
    } catch {
      error = t("ui.exampleOpenFailed");
    }
  }
  /** 곡이 열려 있을 때 ? 메뉴로 띄운 "처음이라면" 창 */
  let firstStepsDialog = $state(false);
  function closeFirstSteps() {
    setFirstStepsClosed(true);
  }
  // ---- 기능 따라 하기 (흐름 튜토리얼, examples): 설계_흐름_튜토리얼.md ----
  // 사실 모음(guideFacts)을 읽기만 하는 $derived 하나로 모으고, 진행기(lib/guide/engine.ts)가 걸음을 넘긴다. 틀은 곡을 고치지 않는다
  let guide = $state.raw<GuideState>(loadGuideState());
  /** 걸음이 세는 명령의 실행 횟수 (이 세션) */
  let guideCounts = $state.raw<Readonly<Record<string, number>>>({});
  function guideCount(id: string) {
    guideCounts = { ...guideCounts, [id]: (guideCounts[id] ?? 0) + 1 };
  }
  let finderQuery = $state(0);
  let finderRuns = $state(0);
  let online = $state(typeof navigator === "undefined" ? true : navigator.onLine);
  $effect(() => {
    const on = () => (online = true);
    const off = () => (online = false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  });
  let viewportWidth = $state(typeof window === "undefined" ? 1440 : window.innerWidth);
  $effect(() => {
    const resize = () => (viewportWidth = window.innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  });
  /** 글쇠판이 있을 법한 기기: 마우스·트랙패드 포인터, 또는 이 세션에서 실제 키(수식 키 조합·화살표)를 받았을 때 (아이패드+키보드) */
  let guideKeyboard = $state(typeof matchMedia === "function" && matchMedia("(pointer: fine)").matches);
  /** 명령마다 **키로** 실행한 횟수 (이 세션, 주제가 떠 있을 때만). 기본 기능 써 보기의 걸음이 본다 */
  let guideKeyCounts = $state.raw<Readonly<Record<string, number>>>({});
  /**
   * 이 키 입력을 받을 명령 (설계_단축키_튜토리얼 4.1). 키 층 차례(입력 방식 → 보기 → 공통)대로 첫 명령 하나.
   * 보기 키가 할 일이 없으면 공통으로 넘어가는 경우(롤 ←→ 에 고른 음이 없음, 타브 Shift+↑↓ 에 고른 음이 있음)는 공통 명령
   */
  function guideKeyCommand(e: KeyboardEvent): CommandId | undefined {
    const key = keyName(e);
    if (!key) return undefined;
    const scopes: KeyScope[] = [];
    if (viewMode === "staff" && staff?.entering()) scopes.push("staffIn");
    if (viewMode === "staff" && staff?.repitching()) scopes.push("staffRe");
    if (repitchHere.on) scopes.push("staffRe");
    scopes.push(viewMode);
    const picked = (editor?.pickedIds().size ?? 0) > 0;
    for (const scope of scopes) {
      const c = scopedCommand(bindings, scope, key);
      if (!c) continue;
      if (scope === "roll" && !picked) continue;
      if (scope === "tab" && picked && (c === "tab.cursorUp" || c === "tab.cursorDown") && e.shiftKey) continue;
      return c;
    }
    return commandFor(bindings, key);
  }
  // 키는 창 맨 앞(capture)에서 보고, 처리가 끝난 뒤 그 키가 먹혔으면(preventDefault) 센다. 보기 안 키와 앱 키를 한 곳에서 센다
  $effect(() => {
    const capture = (e: KeyboardEvent) => {
      if (composing(e)) return;
      if (!guideKeyboard && (e.ctrlKey || e.metaKey || e.altKey || /^Arrow/.test(e.key))) guideKeyboard = true;
      if (!guideRun) return;
      const command = guideKeyCommand(e);
      if (!command) return;
      setTimeout(() => {
        if (e.defaultPrevented && viewAllows(viewMode, command)) guideKeyCounts = { ...guideKeyCounts, [command]: (guideKeyCounts[command] ?? 0) + 1 };
      }, 0);
    };
    window.addEventListener("keydown", capture, true);
    return () => window.removeEventListener("keydown", capture, true);
  });
  // 함수로 감싼다: 아래쪽에서 선언하는 상태(basicState, commandFindOpen)도 읽는다
  /** 모든 음 길이의 합 (정확한 분수). 곡이 바뀔 때만 다시 센다 */
  const guideLengthSum = $derived.by(() => {
    if (!song) return "0/1";
    let sum = rat(0);
    for (const tr of song.tracks) for (const x of tr.notes) sum = add(sum, x.dur);
    return `${sum.n}/${sum.d}`;
  });
  const guideFacts: GuideFacts = $derived.by(() => ({
    env: {
      webMidi: typeof navigator !== "undefined" && "requestMIDIAccess" in navigator,
      online,
      keyboard: guideKeyboard,
      width: viewportWidth < 600 ? "phone" : viewportWidth < 1024 ? "narrow" : "wide",
      beta: isBetaVersion(__MMLCE_BUILD__.version),
    },
    labsOn: labs.on,
    labs: labs.on ? LAB_FEATURES.map((f) => f.id) : [],
    song: {
      open: !!song,
      practice: undefined,
      example: exampleOpen && exampleOpen.history === history ? exampleOpen.id : undefined,
      techniques: song ? techniquesOf(song) : {},
      tracks: song?.tracks.length ?? 0,
      scores: song?.players.length ?? 0,
      notes: song?.tracks.reduce((n, tr) => n + tr.notes.length, 0) ?? 0,
      pitchSum: song?.tracks.reduce((n, tr) => tr.notes.reduce((m, x) => m + x.pitch, n), 0) ?? 0,
      lengthSum: guideLengthSum,
      volSum: song?.tracks.reduce((n, tr) => tr.notes.reduce((m, x) => m + x.vol, n), 0) ?? 0,
      checks: analysis?.song.length ?? 0,
      chordLimit: song ? recordLimitOf(song, activeTrackId) : maxChordsOf(profile, undefined),
      over: analysis?.tracks.filter((tr) => tr.diagnostics.some((d) => d.code === "char-limit")).length ?? 0,
    },
    midi: {
      connected: !!midiKeys.status,
      devices: midiKeys.status?.devices.length ?? 0,
      presses: midiKeys.presses,
      pedalSeen: midiKeys.pedalSeen,
      pedalCycles: midiKeys.pedalCycles,
    },
    record: { open: recordOpen, mode: recordPrefs.mode, overflow: recordPrefs.overflow, pedal: recordPrefs.pedal, takes: recordTakes, last: recordSummary },
    sound: { pack: packs.some((p) => !p.basic), basic: basicState === "on", basicGetting: basicState === "getting" },
    ui: {
      open: [
        ...(settings ? ["settings"] : []),
        ...(commandFindOpen ? ["finder"] : []),
        ...(outputOpen ? ["output"] : []),
        ...(fitOpen ? ["fit"] : []),
        ...(statusPanel === "checks" ? ["checks"] : []),
        ...(midi ? ["midiImport"] : []),
      ],
      commands: guideCounts,
      finder: { open: commandFindOpen, query: finderQuery, runs: finderRuns },
      view: viewMode,
      keys: guideKeyCounts,
      picked: pickedNotes().length,
      preset: keymap.preset,
      bound: boundIn(BASICS_COMMANDS, bindings, viewMode),
      newLength: String(noteLength),
      pen: penMode.on,
    },
  }));
  /** 걸음 줄에 떠 있는 주제·조각·진행 */
  const guideRun = $derived.by(() => {
    if (!guide.active) return undefined;
    const progress = guide.topics[guide.active];
    const topic = guideTopic(progress?.topic);
    const part = topic && progress ? partOf(topic, progress.part) : undefined;
    return topic && part && progress ? { topic, part, progress } : undefined;
  });
  function setGuide(next: GuideState) {
    guide = next;
    saveGuideState(next);
  }
  function putProgress(progress: GuideState["topics"][string], active = true) {
    const key = progressKey(progress.topic, progress.part);
    setGuide({ ...guide, topics: { ...guide.topics, [key]: progress }, ...(active ? { active: key } : {}) });
  }
  /** 따라 하기를 시작할 때: 새 곡으로 열지(true) 지금 곡에서 할지(false). Esc로 닫으면 시작하지 않는다(undefined) */
  function askGuideSong(title: string): Promise<boolean | undefined> {
    return ask({ title, body: t("guide.askSongBody"), action: t("guide.askSongNew"), other: t("guide.askSongKeep") });
  }
  /** 주제(의 조각)를 연다. 하던 것이 있으면 이어서, 끝낸 것이면 처음부터. 한 번에 하나만 연다 */
  async function openGuide(topicId: string, partId?: string, view?: ViewMode) {
    const topic = guideTopic(topicId);
    if (!topic) return;
    const part = (partId ? partOf(topic, partId) : undefined) ?? corePart(topic);
    const kept = guide.topics[progressKey(topic.id, part.id)];
    firstStepsDialog = false;
    // 곡을 바꾸는 주제는 처음 시작할 때 연습 곡을 새 이름 없는 곡으로 연다. 곡이 열려 있으면 묻고, 아니라면 지금 곡에서 한다
    const fresh = !kept || kept.finished;
    if (fresh && topic.practice) {
      const open = song ? await askGuideSong(t("guide.askPractice", { name: t(`lesson.${topic.practice}.practice` as MessageKey) })) : true;
      if (open === undefined) return;
      if (open) await openPractice(topic.practice);
    }
    // 예제 곡 따라 하기: 그 예제가 열려 있지 않으면 연다 (곡이 열려 있으면 한 번 묻는다)
    // 보기마다 연습 곡이 다른 주제(기본 기능 써 보기)는 고른 보기의 곡 (진행 중이면 지금 곡에서 이어 한다)
    const example = topic.exampleBy?.[view ?? viewMode] ?? topic.example;
    const keepSong = !!topic.exampleBy && !fresh && !!song;
    const wants = !!example && !keepSong && guideFacts.song.example !== example;
    const open = wants && song ? await askGuideSong(t("guide.askExample", { name: t(topic.title) })) : wants;
    if (open === undefined) return;
    if (example && open) await openExample(example, false, view);
    else if (example && view) showView(view);
    // 곡을 다 연 뒤에 기준(guideFacts)을 잡는다: 열기 전에 잡으면 곡의 음이 늘어난 것을 "해냈다"로 보고 걸음을 건너뛴다
    await tick();
    // 주제가 녹음 줄 설정을 바꾸면 닫거나 끝낼 때 처음 값으로 돌린다
    if (topic.restoreRecord && !guideRecordBefore) guideRecordBefore = { topic: topic.id, prefs: { ...recordPrefs } };
    putProgress(kept && !kept.finished ? guideCheck(part, kept, guideFacts) : startPart(topic.id, part, guideFacts));
  }
  /** 주제를 열 때의 녹음 줄 설정 (주제가 끝나거나 닫히면 돌려놓는다) */
  let guideRecordBefore: { topic: string; prefs: typeof recordPrefs } | undefined;
  $effect(() => {
    const run = guideRun;
    const before = guideRecordBefore;
    if (!before || (run && run.topic.id === before.topic && !run.progress.finished)) return;
    guideRecordBefore = undefined;
    untrack(() => {
      const changed = (Object.keys(before.prefs) as (keyof typeof recordPrefs)[]).some((k) => recordPrefs[k] !== before.prefs[k]);
      if (!changed) return;
      setRecordPref(before.prefs);
      flash(t("guide.recordRestored"));
    });
  });
  /**
   * MIDI 가져오기 연습: 예제 완성본을 앱이 MIDI로 바꿔 가져오기 창에 넣는다 (새 파일을 싣지 않는다).
   * 파일을 고른 것과 같은 가져오기 창이라 트랙·악기 고르기부터 똑같이 해 본다
   */
  async function openPracticeMidi(id: ExampleId) {
    if (picking) return;
    try {
      const read = await readExample(id);
      const final = read.snapshots.find((x) => x.name === "lesson.final")?.song ?? read.song;
      const { song: named } = localizeExample({ song: final, snapshots: [] }, (key) => t(key as MessageKey));
      const { smf } = songToSmfReport(named, 480, songProfile(named).volume.max, "gm", { canonicalOf: engine.canonicalOf });
      midi = { analysis: analyzeMidi(smf), name: `${named.meta.title}.mid` };
    } catch {
      error = t("ui.exampleOpenFailed");
    }
  }
  /** 녹음 연습 곡을 연다 (예제 완성본에서 선율을 비운 것) */
  async function openPractice(id: ExampleId) {
    if (!(await askReplaceSong("song"))) return;
    try {
      const { song: opened } = localizeExample(practiceOf(await readExample(id), id), (key) => t(key as MessageKey));
      openSong(opened, "");
      snapshots = [];
    } catch {
      error = t("ui.exampleOpenFailed");
    }
  }
  // 사실이 바뀔 때마다 지금 걸음의 할 일을 본다
  $effect(() => {
    const run = guideRun;
    const facts = guideFacts;
    if (!run) return;
    const checked = guideCheck(run.part, run.progress, facts);
    if (checked !== run.progress) putProgress(checked);
  });
  const guideStep = $derived(guideRun ? currentStep(guideRun.part, guideRun.progress, guideFacts) : undefined);
  // ---- 본보기 악보 띠 (modelBand, 설계_튜토리얼_예제곡 4.4): 예제 곡에서만 롤 아래에 완성본을 띄운다 ----
  /** 띠를 닫았는지 (예제를 새로 열면 다시 뜬다. 실험실 → 버전·템플릿 ▸ 본보기 악보 띠로 다시 연다) */
  let modelBandShut = $state(false);
  let viewportHeight = $state(typeof window === "undefined" ? 900 : window.innerHeight);
  $effect(() => {
    const resize = () => (viewportHeight = window.innerHeight);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  });
  /** 띠에 보일 본보기: 예제를 연 곡에서 하고 있을 때만 (다른 곡을 열면 없음) */
  const bandModel = $derived(song && exampleOpen && exampleOpen.history === history ? exampleOpen.model : undefined);
  const modelBandShown = $derived(!!bandModel && !modelBandShut && (viewMode === "roll" || viewMode === "tab"));
  /** 지금 걸음이 이 예제의 걸음이면 그 마디 */
  const bandStepBars = $derived(guideRun?.topic.example === exampleOpen?.id ? guideStep?.bars : undefined);
  const bandStepDone = $derived(!!guideRun && !!guideStep && isDone(guideRun.progress, guideStep));
  const guideStepDone = $derived(!!guideRun && isDone(guideRun.progress, guideStep));
  // 할 일이 확인되면 ✓를 잠깐 보이고 다음 걸음으로
  $effect(() => {
    const run = guideRun;
    const step = guideStep;
    if (!run || !step || !guideStepDone) return;
    const timer = setTimeout(() => {
      const now = guideRun;
      if (now && now.progress.step === step.id && isDone(now.progress, step)) putProgress(guideNextStep(now.part, now.progress, guideFacts));
    }, run.progress.already ? 1200 : 900);
    return () => clearTimeout(timer);
  });
  /** 걸음의 "대신 열기" (명령 id로 실행하므로 배치가 바뀌어도 된다) */
  const guideActions: Record<GuideActionId, () => void> = {
    "sound.settings": () => (settings = { section: "packs" }),
    "sound.getBasic": () => void getBasic(),
    "play.start": () => (song ? playOrOffer() : undefined),
    "example.odeToJoy": () => void openExample("odeToJoy"),
    "example.turkishMarch": () => void openExample("turkishMarch"),
    "example.dannyBoy": () => void openExample("dannyBoy"),
    "finder.open": openCommandFind,
    "labs.settings": () => (settings = { section: "labs" }),
    "midi.connect": () => (midiKeys.status ? undefined : void midiKeys.toggle()),
    "record.open": () => (recordOpen ? undefined : toggleRecord()),
    "record.start": () => void startRecord(),
    "edit.undo": undo,
    "practice.odeToJoy": () => void openPractice("odeToJoy"),
    "track.add": () => (song ? requestAddTrack() : undefined),
    "score.add": () => (song ? (addScoreOpen = true) : undefined),
    "export.open": openOutput,
    "checks.open": () => (statusPanel = "checks"),
    "fit.open": () => openFit("spread"),
    "practice.midiFile": () => void openPracticeMidi("odeToJoy"),
    "keymap.useV2": useKeymapV2,
    "keymap.open": () => (showKeymap = true),
    "basics.practice": () => void openExample(BASICS_TOPICS[0]!.exampleBy?.[viewMode] ?? "odeToJoy", true, viewMode),
  };
  /** 키 설정을 바이노트 단축키 v2로 (기본 기능 써 보기 첫 걸음). 쓰던 키 설정은 지우지 않고, 이름을 알려 되돌릴 수 있게 한다 */
  function useKeymapV2() {
    const mine = activeUser(keymapStore);
    const before = mine ? mine.name : t(`ui.preset.${keymapStore.active.id}` as MessageKey);
    setKeymap(selectKeymap(keymapStore, { kind: "builtin", id: "binote2" }));
    flash(t("guide.basics.switchedV2", { name: before }));
  }
  /** 걸음 글의 키 자리표 값 ({edit_selectAll} 등): 지금 키 설정과 보기에서. 키가 없으면 명령 이름 */
  const guideKeyParams = $derived(keyParams(COMMANDS, bindings, viewMode, applePlatform, (c) => `"${t(`cmd.${c}` as MessageKey)}"`));
  /** 예제 곡 첫 걸음의 펼친 글 끝 한 줄: 기본 기능 써 보기를 아직 끝내지 않았으면 (설계 6.2) */
  const guideTail = $derived.by(() => {
    const run = guideRun;
    // 터치용: 펜 모드면 손가락은 편집하지 않는다 (설계 5.3)
    if (run?.topic.id === BASICS_TOUCH_TOPIC.id && guideFacts.ui.pen) return t("guide.basicsTouch.penOn");
    if (!run?.topic.example || !guideStep || corePart(run.topic).steps[0]?.id !== guideStep.id) return undefined;
    return basicsDone ? undefined : t("guide.basics.firstHint");
  });
  /** 명령 찾기에서 찾을 이름 (그 이름이 실제 메뉴에 있는 것만) */
  const guideFinderNames: Partial<Record<GuideActionId, MessageKey>> = {
    "sound.settings": "ui.settings",
    "example.odeToJoy": "lesson.odeToJoy.title",
    "example.turkishMarch": "lesson.turkishMarch.title",
    "example.dannyBoy": "lesson.dannyBoy.title",
    "midi.connect": "ui.midiKeysConnect",
    "record.open": "ui.labMidiRecord",
  };
  /** 처음이라면 카드·창의 "기능 따라 하기" 목록 (rowsOf: 예제 곡 줄의 "따라 하기"도 같은 모양) */
  const rowsOf = (topics: typeof GUIDE_TOPICS) =>
    topics.map((topic) => ({
      id: topic.id,
      title: t(topic.title),
      about: t(topic.about),
      minutes: topic.minutes,
      status: topicStatus(topic, guide.topics[progressKey(topic.id, corePart(topic).id)], guideFacts),
      parts: topic.parts.filter((p) => !p.core).map((p) => {
        const pr = guide.topics[progressKey(topic.id, p.id)];
        return { id: p.id, title: t(p.title), ...(pr ? { state: pr.finished ? ("done" as const) : ("doing" as const) } : {}) };
      }),
    }));
  const guideTopicRows = $derived(rowsOf(GUIDE_TOPICS));
  const exampleTopicRows = $derived(rowsOf(EXAMPLE_TOPICS));
  /** 기본 기능 써 보기 줄: 이 기기에 맞는 것이 먼저 (둘째는 "터치로 하기"·"키보드로 하기" 단추) */
  const basicsTopicRows = $derived(rowsOf(guideKeyboard ? BASICS_TOPICS : [...BASICS_TOPICS].reverse()));
  const basicsDone = $derived(BASICS_TOPICS.some((topic) => guide.topics[progressKey(topic.id, corePart(topic).id)]?.finished));
  /** 튜토리얼 창 맨 위 "이어 하기": 걸음 줄에 떠 있거나 마지막에 연 주제가 끝나지 않았으면 */
  const guideResume = $derived.by(() => {
    const progress = guide.active ? guide.topics[guide.active] : undefined;
    const topic = guideTopic(progress?.topic);
    const part = topic && progress ? partOf(topic, progress.part) : undefined;
    if (!topic || !part || !progress || progress.finished) return undefined;
    const num = stepNumber(part, progress, guideFacts);
    const name = part.core ? t(topic.title) : `${t(topic.title)} · ${t(part.title)}`;
    return { topic: topic.id, part: part.id, label: `${name} (${num.at}/${num.of})` };
  });
  /**
   * 주제를 끝냈을 때 걸음 줄에 보일 "다음: …" (같은 묶음의 다음 줄. 저절로 넘어가지 않는다, 설계 13.2).
   * ① 소리 준비 → 기본 기능 써 보기 → 게임에 넣기, ② 예제 곡 차례, ③ 기능 주제 차례
   */
  const GUIDE_NEXT: Readonly<Record<string, string>> = { sound: "basics", basics: "game", basicsTouch: "game", odeToJoy: "turkishMarch", turkishMarch: "dannyBoy", finder: "midi", midi: "midiFile" };
  const guideNextTopic = $derived.by(() => {
    const run = guideRun;
    if (!run || !run.part.core || !run.progress.finished) return undefined;
    const id = run.topic.id === "sound" && !guideKeyboard ? BASICS_TOUCH_TOPIC.id : GUIDE_NEXT[run.topic.id];
    const next = guideTopic(id);
    return next && next.available(guideFacts) === true ? next : undefined;
  });

  /** ? 메뉴 → 처음이라면: 닫은 표시를 지우고, 곡이 열려 있으면 창으로 띄운다 (첫 화면이면 카드가 다시 보인다) */
  function reopenFirstSteps() {
    setFirstStepsClosed(false);
    // 창으로 띄운다 (시작 화면에는 카드 자리가 없고 튜토리얼 칸이 창을 연다)
    firstStepsDialog = true;
  }

  // 연주자·트랙 구성: 고른 트랙의 연주자를 기준으로 한다
  const activeTrack = $derived(song?.tracks.find((tr) => tr.id === activeTrackId));
  const activePlayer = $derived(song?.players.find((p) => p.id === song?.tracks.find((tr) => tr.id === activeTrackId)?.playerId));

  /**
   * 트랙 더하기: playerId가 없으면 고른 트랙의 악보(없으면 마지막 악보) 끝에, after를 주면 그 트랙 바로 아래에.
   * 들어갈 악보가 한도(GameProfile)만큼 찼으면 막지 않고 새 악보를 더할지 묻는다
   */
  function requestAddTrack(playerId?: string, after?: string) {
    if (!history) return;
    const s = history.song;
    const owner = playerId ?? activePlayer?.id ?? s.players[s.players.length - 1]?.id;
    if (!owner) return;
    const plan = addTrackPlan(s, groups, chordsOf, owner, after);
    if (plan.full) addTrackFull = plan;
    else addTrackAt(plan.playerId, plan.after);
  }

  /** 묻지 않고 더한다 (실행 취소 한 칸). 새 트랙을 고른다 */
  function addTrackAt(playerId: string, after?: string) {
    if (!history) return;
    const s = history.song;
    // 옆 트랙 이름 규칙을 따른다 ("연주자 1-2" 아래면 "연주자 1-3")
    const name = nextTrackName(s, playerId, after, (n) => t("ui.newTrackName", { n }));
    const next = commit(keepScoreTempo(addTrack(playerId, name, t("ui.addTrack"), after)));
    if (!next) return;
    activeTrackId = next.tracks.find((tr) => !s.tracks.some((o) => o.id === tr.id))?.id ?? activeTrackId;
  }

  /** 다 찬 악보 대신 같은 악기로 새 악보를 더한다 */
  function addScoreLike(playerId: string) {
    // 고른 사운드팩·번호까지 같은 악기로 (canonical만 넘기면 자동 팩으로 돌아간다)
    const instrument = song?.players.find((p) => p.id === playerId)?.instrument;
    if (instrument) addNewPlayer(instrument.canonical, instrument);
  }

  function addNewPlayer(canonical: string, instrument?: InstrumentRef) {
    if (!history) return;
    const s = history.song;
    const next = commit(addPlayer(canonical, freshScoreName(s, canonical), t("ui.newTrackName", { n: 1 }), t("ui.addPlayer"), instrument));
    if (!next) return;
    activeTrackId = next.tracks.find((tr) => !s.tracks.some((o) => o.id === tr.id))?.id ?? activeTrackId;
  }

  /** 바뀌는 게 있을 때만 실행한다 (제자리 옮기기가 실행 취소 기록에 빈 단계로 남지 않게) */
  function runIfChanged(command: Command, task?: AutoTask): Song | undefined {
    if (!history || command.apply(history.song) === history.song) return undefined;
    return commitBig(task, command);
  }

  /** 곡 정보 창의 [적용]: 트랙·악보 이름 바꾸기처럼 실행 취소 한 칸 (바뀐 칸이 없으면 기록하지 않는다) */
  function changeSongInfo(info: SongInfo) {
    runIfChanged(setSongInfo(info, t("ui.songInfoTitle")));
  }

  function deleteTrack(track: Track) {
    if (!history) return;
    const s = history.song;
    const index = s.tracks.findIndex((tr) => tr.id === track.id);
    const wasActive = activeTrackId === track.id;
    const next = commit(removeTrack(track.id, t("ui.removeTrack")));
    if (!next) return;
    // 고르던 트랙을 지우면 그 자리 이웃 트랙을 고른다 (sync가 첫 트랙으로 바꾸기 전 값으로 판단)
    if (wasActive) activeTrackId = next.tracks[Math.min(index, next.tracks.length - 1)]?.id;
    if (track.notes.length > 0) toastUndo(t("ui.toastTrackRemoved", { name: track.name }));
  }

  function appendPasted(pasted: Song) {
    if (!history) return openSong(pasted, "");
    const other = asThisGame(pasted);
    // 붙여 넣은 MML 글을 새 악보로 더한다: 글 그대로 출력되는 것은 새로 열기와 같아서 검사하지 않는다
    const next = commitBig("paste", appendSong(other), { unchecked: true });
    if (!next) return;
    activeTrackId = next.tracks[next.tracks.length - other.tracks.length]?.id ?? activeTrackId;
    split = undefined;
  }

  /**
   * 실험실 다른 곡 이어 붙이기 창. bar: 붙일 마디 처음 값 (마디 눈금에서 열었을 때), source: 처음 채울 원본 (MML@ 붙여넣기 창에서 넘겨받은 곡).
   * 영상 속도를 재는 동안에는 열지 않는다 (commit이 어차피 막는다)
   */
  let pasteAtOpen = $state.raw<{ bar?: number | undefined; source?: { song: Song; name: string } | undefined } | undefined>(undefined);
  function openPasteAt(bar?: number, source?: { song: Song; name: string }) {
    if (!history || !labs.on || !PASTE_AT_ON || picking) return;
    pasteAtOpen = { bar, source };
  }

  /** 롤 마디 번호 줄 메뉴 (실험실). 누른 마디와 화면 자리 */
  let barMenu = $state.raw<{ x: number; y: number; bar: number } | undefined>(undefined);
  function openBarMenu(time: number, x: number, y: number) {
    if (!song || !labs.on || !PASTE_AT_ON || picking) return;
    barMenu = { x, y, bar: barAt(song.timeSig, asRat(time)) };
  }

  /** 이어 붙일 원본 파일을 곡으로 읽는다 (지금 열기와 같은 읽기). 마비꼬 .mmi는 권장 설정으로 악보를 모은다 */
  async function readPasteSource(file: File): Promise<Song> {
    const result = await openScore(file);
    if (!result.editor && /\.mmi$/i.test(file.name)) return groupMmiPlayers(result.song, recommendedMmiGroups(result.song, mmiChordsOf(result.song)));
    return result.song;
  }

  function readPasteText(text: string): Song | undefined {
    if (!looksLikeMmlAt(text)) return undefined;
    const read = readMmlAt(text, { playerName: t("ui.pastePlayer"), profileId: newSongProfile().id });
    return read.song.tracks.length > 0 ? asThisGame(read.song) : undefined;
  }

  /** MML 글은 어느 게임의 글인지 적혀 있지 않아 적은 높이 그대로 넣는다: 게임 이름표만 열린 곡에 맞춘다 (원문은 자기 셈을 그대로 갖는다) */
  function asThisGame(read: Song): Song {
    return history ? songProfileChange(read, songProfile(history.song).id).song : read;
  }

  const PASTE_AT_PROBLEMS = {
    "bad-range": "ui.pasteAtBadRange",
    "no-notes": "ui.pasteAtNoNotes",
    "duplicate-target": "ui.pasteAtDuplicate",
    "missing-target": "ui.pasteAtMissing",
    "solo-score": "ui.pasteAtSolo",
    "length-lost": "ui.pasteAtLengthLost",
    range: "ui.rangeEdit",
    "check-failed": "ui.pasteAtCheckFailed",
  } as const;

  /** 이어 붙이기를 부른 기능: 자동 버전의 작업, 실행 취소에 보일 이름, 끝난 뒤 알림(없으면 이어 붙이기의 알림) */
  interface PasteAtHow {
    /** 없으면 자동 버전을 남기지 않는다 */
    readonly task?: AutoTask;
    readonly label: string;
    readonly done?: (count: number) => string;
    /** 넣은 뒤의 커서, 화면, 알림을 부른 쪽이 맡는다. notice: 원곡·배경 영상이 어긋난다는 알림 (없으면 빈 글) */
    readonly finish?: (notice: string) => void;
  }
  /**
   * 다른 곡을 이어 붙인다 (실행 취소 한 칸, 편집 검사를 지난다). 끼워 넣기는 마디 넣기처럼 원곡·배경 영상 위치를 함께 옮긴다.
   * 붙였으면 undefined, 못 붙였으면 창에 보일 까닭. how: 반복 구간에 넣기가 같은 길을 쓴다
   */
  async function applyPasteAt(source: Song, options: PasteAtOptions, how: PasteAtHow = { task: "pasteAt", label: t("ui.labPasteAt") }): Promise<string | undefined> {
    const before = history?.song;
    if (!before || picking) return t("ui.pasteAtCheckFailed");
    const result = planPasteAt(before, source, options);
    if (!result.ok) return t(PASTE_AT_PROBLEMS[result.problem]);
    const locked = lockedNames(changedTrackIds(before, result.song));
    if (locked && !(await askLocked(locked))) return "";
    const command = pasteSongAt(source, options, how.label, result.promise);
    const length = result.stats.length;
    const was = error;
    error = "";
    let done: boolean;
    let notice = "";
    if (options.mode === "insert") {
      const plan = insertPlan(before, options.at, length);
      notice = barEditOffNotice("insert", plan);
      done = commitBarEdit(command, plan, (list) => fixedAfterInsert(list, options.at, length), how.task && "pasteAt");
    } else {
      const next = commitBig(how.task, command);
      done = !!next && next !== before;
      // 덮어쓰기로 붙인 구간의 실제 길이(초)가 바뀌면 그 뒤가 원곡·배경 영상과 어긋난다
      const stop = add(options.at, length);
      if (done && next && (reference || savedFits.reference || videoTarget()) && Math.abs(tempoClock(next.tempo)(stop) - tempoClock(before.tempo)(stop)) > 0.0005)
        notice = t("ui.pasteAtReferenceOff", { bar: barAt(next.timeSig, stop) });
    }
    if (!done) return error || t("ui.pasteAtCheckFailed");
    if (!error) error = was;
    if (how.finish) {
      how.finish(notice);
      return undefined;
    }
    if (result.firstNewTrack) activeTrackId = result.firstNewTrack;
    setCursor(options.at);
    roll?.reveal(toFloat(options.at));
    staff?.revealPlace(options.at);
    flash(notice || (how.done?.(result.stats.incoming) ?? t("ui.pasteAtDone", { bar: barAt(history!.song.timeSig, options.at) })));
    return undefined;
  }

  /**
   * 구간 복제 (실험실 sectionCopy, beta.6): 이어 붙이기 엔진을 원본 = 지금 곡으로. 끼워 넣기라 마디 넣기처럼 원곡·배경 영상 위치를 함께 옮긴다
   */
  let sectionCopyOpen = $state<{ fromBar: number; toBar: number } | undefined>(undefined);
  /** 처음 구간: 반복 구간이 걸친 마디, 없으면 편집 커서 마디 (없으면 1) */
  function openSectionCopy(bars?: readonly [number, number]) {
    if (!song) return;
    if (bars) {
      sectionCopyOpen = { fromBar: bars[0], toBar: bars[1] };
      return;
    }
    const range = loopRat();
    if (range) {
      const [a, b] = barsOfRange(song.timeSig, range[0], range[1]);
      sectionCopyOpen = { fromBar: a, toBar: b };
      return;
    }
    const bar = barAt(song.timeSig, editCursor() ?? rat(0));
    sectionCopyOpen = { fromBar: bar, toBar: bar };
  }
  const songLastBar = $derived(song ? barAt(song.timeSig, scoreEnd(song.tracks, undefined, profile.length)) : 1);
  function previewSectionCopy(o: SectionCopyOptions): SectionCopyPreview {
    if (!history) return { ok: false, problem: t("ui.pasteAtCheckFailed") };
    const before = history.song;
    const r = planSectionCopy(before, o);
    if (!r.ok) return { ok: false, problem: r.problem === "bad-bars" || r.problem === "bad-times" ? t("ui.sectionCopyBadBars") : t(PASTE_AT_PROBLEMS[r.problem]) };
    let chars: SectionCopyPreview["chars"];
    try {
      const counts = (x: Song) => gameCharCounts(x, chordsOf, profile.maxChordsPerPlayer, widestLimit(profile));
      const was = counts(before);
      const now = counts(r.song);
      const limits = trackLimits(r.song, profile);
      chars = r.song.tracks.map((tr) => ({ id: tr.id, name: trackLabel(tr.id), before: was.get(tr.id) ?? 0, after: now.get(tr.id) ?? 0, limit: limits.get(tr.id) ?? widestLimit(profile) }));
    } catch {
      chars = undefined;
    }
    return { ok: true, incoming: r.stats.incoming, pushed: r.stats.pushed, split: r.stats.split, made: r.stats.made, meterDiffers: r.stats.meterDiffers, ...(chars ? { chars } : {}) };
  }
  async function applySectionCopy(o: SectionCopyOptions) {
    const before = history?.song;
    if (!before || picking) return;
    flushAllEditors();
    const r = planSectionCopy(before, o);
    if (!r.ok) {
      error = r.problem === "bad-bars" || r.problem === "bad-times" ? t("ui.sectionCopyBadBars") : t(PASTE_AT_PROBLEMS[r.problem]);
      return;
    }
    // 끼워 넣기는 모든 트랙을 민다: 잠근 트랙이 있으면 묻는다 (이어 붙이기와 같다)
    const locked = lockedNames(changedTrackIds(before, r.song));
    if (locked && !(await askLocked(locked))) return;
    const { at, total } = r.stats;
    const command = sectionCopyCommand(o, t("ui.sectionCopy"), r.promise, { at, total });
    const plan = insertPlan(before, at, total);
    const notice = barEditOffNotice("insert", plan);
    if (!commitBarEdit(command, plan, (list) => fixedAfterInsert(list, at, total))) return;
    setCursor(at);
    roll?.reveal(toFloat(at));
    staff?.revealPlace(at);
    flash(notice || t("ui.sectionCopyDone", { bar: barAt(history!.song.timeSig, at), times: o.times }));
  }

  /** 마커 목록 창 (markerList, beta.6): 띄운 채로 쓰는 창 */
  let markerListOpen = $state(false);
  const songEndAt = $derived(song ? scoreEnd(song.tracks, undefined, profile.length) : rat(0));
  /** 앞·뒤 구조 마커로 (재생 중이면 재생 자리에서 센다). 없으면 그대로 */
  function jumpMarker(way: "prev" | "next"): boolean {
    if (!song) return false;
    const from = playhead !== undefined ? asRat(playhead) : (editCursor() ?? rat(0));
    const list = structureMarkers(song.markers).sort((a, b) => cmp(a.at, b.at));
    const hit = way === "next" ? list.find((m) => cmp(m.at, from) > 0) : list.filter((m) => cmp(m.at, from) < 0).at(-1);
    if (!hit) {
      flash(t(way === "next" ? "ui.markerNone" : "ui.markerNonePrev"));
      return true;
    }
    jumpTo(hit.at);
    return true;
  }
  /** 마디 번호를 물어 그 마디 첫머리로 */
  async function goToBarPrompt() {
    if (!song) return;
    const here = barAt(song.timeSig, editCursor() ?? rat(0));
    const raw = await askText({
      title: t("ui.goToBar"),
      label: t("ui.goToBarLabel", { last: songLastBar }),
      initial: String(here),
      action: t("ui.goToBarAction"),
      numeric: true,
      check: (value) => (/^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) >= 1 ? undefined : t("ui.goToBarBad")),
    });
    if (raw === undefined || !song) return;
    const n = Number(raw);
    jumpTo(barBounds(song.timeSig, n)[0]);
  }

  /**
   * 이 자리에서 받은 MML@ 글로 붙여넣기 창을 열어도 되는지 (붙여넣기·글 끌어다 놓기가 함께 쓴다). 글을 치는 칸과 열린 창·메뉴 위는 아니다.
   * 버튼과 슬라이더에 초점이 남은 것은 막지 않는다: 시작 화면에서 창을 닫으면 초점이 버튼으로 돌아와 Ctrl+V가 아무 일도 안 하던 것을 막는다
   */
  function canTakeMmlText(target: EventTarget | null): boolean {
    if (picking) return false;
    if (showKeymap || paste || midi || settings || meterOpen || songInfoOpen || tupletOpen || eventEdit || addScoreOpen || addTrackFull || mmiExportOpen) return false;
    if (menuShown() || modalOpen(document.querySelectorAll("dialog[open]"))) return false;
    return !(target as HTMLElement | null)?.closest?.(PASTE_FIELDS);
  }

  /** 편집 칸 밖에서 MML@ 글을 붙여넣으면 붙여넣기 창을 연다 */
  function onPaste(event: ClipboardEvent) {
    if (!canTakeMmlText(event.target)) return;
    const text = event.clipboardData?.getData("text/plain") ?? "";
    if (!looksLikeMmlAt(text)) return;
    event.preventDefault();
    paste = { text };
  }

  async function onAddPack(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = "";
    error = "";
    await addPackFiles(files);
  }

  /** 사운드팩 파일을 올린다. 고르기 창·끌어다 놓기·공유가 함께 쓴다 */
  async function addPackFiles(files: readonly File[]) {
    // 올린 사운드팩·자동 보존이 브라우저 정리로 지워지지 않게 (사용자가 직접 고른 때에 묻는다)
    if (files.length > 0) void requestPersistentStorage();
    for (const file of files) {
      if (!hasExtension(file.name, PACK_FILES)) {
        error = t("ui.notPackFile", { name: file.name });
        continue;
      }
      // 사이트에서 따로 받은 기본 소리(BINOTE BASIC sf3·DLS)는 사용자 팩(앞 순위)으로 올리지 않고 앱의 기본 소리를 켠다 (늘 맨 끝)
      if (isBasicSoundBank(await file.arrayBuffer().catch(() => new ArrayBuffer(0)))) {
        flash(t("ui.basicSoundFileLoaded"));
        if (basicState !== "on" && basicState !== "getting") await setBasicOn(true);
        continue;
      }
      // 큰 사운드폰트: 올리는 것은 막지 않고 기기 권장 크기를 넘으면 알린다 (듣기 소리로 일반 사운드폰트를 올릴 사람이 늘어서)
      const limit = soundPackLimitNow();
      if (packTooBig(file.size, limit)) flash(t("ui.packTooBig", { name: file.name, size: megabytes(file.size), limit: megabytes(limit.warnBytes) }));
      loadingPack = file.name;
      try {
        // 같은 이름 팩을 다시 올리면 바꿔 끼운다 (저장소도 이름 하나에 한 벌이라 다음에 열 때와 같게)
        for (const old of engine.registry.list.filter((p) => p.label === file.name && !p.basic)) await engine.removePack(old.id);
        await engine.addPack(file);
        const name = file.name;
        void savePack(file).then((ok) => {
          const next = new Set(storedPacks);
          if (ok) next.add(name);
          else next.delete(name);
          storedPacks = next;
        });
      } catch {
        error = t("ui.openFailed", { name: file.name });
      }
    }
    loadingPack = "";
    packs = [...engine.registry.list];
  }

  /** 사운드팩을 한 칸 위(-1)나 아래(+1)로. 저장해 둔 순서도 함께 바꾼다 */
  function movePack(id: string, step: -1 | 1) {
    // 기본 소리는 늘 맨 끝이라 옮기지 않는다
    const list = engine.registry.list.filter((p) => !p.basic);
    const i = list.findIndex((p) => p.id === id);
    const j = i + step;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
    engine.setPackOrder(list.map((p) => p.id));
    packs = [...engine.registry.list];
    void savePackOrder(packs.filter((p) => !p.basic).map((p) => p.label));
  }

  async function removePack(id: string) {
    const label = packs.find((p) => p.id === id)?.label;
    await engine.removePack(id);
    packs = [...engine.registry.list];
    if (label && !packs.some((p) => p.label === label)) {
      void forgetPack(label);
      storedPacks = new Set([...storedPacks].filter((x) => x !== label));
    }
  }

  /** 이 브라우저에 저장된 사운드팩 이름 (저장에 성공한 것만 "기억함"으로 보인다) */
  let storedPacks = $state.raw<ReadonlySet<string>>(new Set());

  /** 지난번에 올린 사운드팩을 이 브라우저 저장소에서 다시 불러온다 */
  async function restorePacks() {
    const restored = new Set<string>();
    for (const stored of await loadPacks()) {
      // 예전에 기본 소리 파일을 사용자 팩으로 올려 저장해 두었으면 다시 올리지 않고 잊는다 (기본 소리는 따로 켠다)
      if (isBasicSoundBank(await stored.data.arrayBuffer())) {
        void forgetPack(stored.name);
        continue;
      }
      loadingPack = stored.name;
      restored.add(stored.name);
      try {
        await engine.addPack(new File([stored.data], stored.name));
      } catch {
        // 오디오를 못 켠 일시적 실패일 수 있어 저장한 것은 지우지 않는다 (올릴 때 한 번 읽힌 파일이다)
        error = t("ui.packRestoreFailed", { name: stored.name });
      }
    }
    loadingPack = "";
    packs = [...engine.registry.list];
    storedPacks = new Set([...restored].filter((name) => packs.some((p) => p.label === name)));
  }
  void restorePacks().then(restoreBasic);
  void loadSaveTarget();

  /**
   * 기본 소리 상태. none: 받은 적 없음, getting: 받는 중, on: 쓰는 중, off: 받았지만 끔,
   * lost: 켜 두었는데 저장한 것이 없어짐(브라우저 정리 등, 저절로 받지 않고 재생할 때 안내), failed: 받기 실패
   */
  let basicState = $state<"none" | "getting" | "on" | "off" | "lost" | "failed">("none");
  /** 이 브라우저에 저장했는지 (못 했으면 이번에만 쓴다) */
  let basicStored = $state(false);
  /** 사운드팩 없이 재생을 눌렀을 때 뜨는 안내 */
  let soundOffer = $state(false);
  const userPacks = $derived(packs.filter((p) => !p.basic));
  const basicPack = $derived(packs.find((p) => p.basic));

  /** 새 기본 소리를 먼저 올리고, 성공했을 때만 옛 판을 내린다 (올리기에 실패하면 쓰던 판이 그대로 남는다) */
  async function loadBasicPack(data: Blob): Promise<boolean> {
    const olds = engine.registry.list.filter((p) => p.basic).map((p) => p.id);
    try {
      await engine.addPack(new File([data], BASIC_SOUND_LABEL), { basic: true });
    } catch {
      packs = [...engine.registry.list];
      return false;
    }
    for (const id of olds) await engine.removePack(id);
    packs = [...engine.registry.list];
    return true;
  }

  /** 지난번에 켜 둔 기본 소리를 다시 올린다. 판이 바뀌었으면 옛 판을 쓰면서 새 판을 조용히 받아 바꾼다 */
  async function restoreBasic() {
    const pref = basicPref();
    if (!pref) return;
    const stored = await loadBasic();
    if (!stored) {
      // 저장한 것이 사라졌다: 폰 데이터를 아끼려고 저절로 받지 않고, 재생할 때 다시 받기를 권한다
      basicState = pref === "on" ? "lost" : "none";
      if (pref === "off") setBasicPref(undefined);
      return;
    }
    basicStored = true;
    if (pref === "off") {
      basicState = "off";
      return;
    }
    basicState = (await loadBasicPack(stored.data)) ? "on" : "failed";
    if (basicState === "on" && stored.version !== BASIC_SOUND_VERSION) void getBasic(true);
  }

  /** 기본 소리 요청 세대. 끄기·지우기가 올려, 그 전에 시작한 받기의 결과를 버린다 */
  let basicGen = 0;

  /**
   * 재생하려고 기본 소리를 받는 중이면 그때 연 작업의 id. 다 받으면 이어서 재생한다.
   * 그사이 정지를 눌렀거나 다른 곡을 열었으면 재생하지 않는다
   */
  let playAfterBasic = $state<string>();
  /** 다 받으면 이어서 재생하려고 기다리는 중. 이때도 정지(단추·Esc)로 그만둘 수 있다 */
  const playQueued = $derived(basicState === "getting" && playAfterBasic !== undefined && playAfterBasic === workId);
  /** 재생 안내에서 기본 소리 받기: 다 받으면 이어서 재생한다. 누른 그 순간에 오디오를 켜 둔다 (아이패드는 그때만 켤 수 있다) */
  function getBasicAndPlay() {
    engine.unlock();
    playAfterBasic = workId;
    void getBasic();
  }
  /**
   * 다 받은 뒤 이어서 재생. 오디오가 멈춰 있거나(화면을 잠갔다 옴 등) 창이 열려 있으면 하지 않는다:
   * 소리 없이 재생선만 가는 것보다 한 번 더 누르게 두는 편이 낫다
   */
  function playAfterGetting() {
    const work = playAfterBasic;
    playAfterBasic = undefined;
    if (!song || work !== workId || playback.playing || recordFlow.busy || tapEntry.busy || !engine.awake || modalOpen(document.querySelectorAll("dialog[open]"))) return;
    void play();
  }

  /** 기본 소리를 받아 올리고 저장한다. quiet: 새 판으로 바꾸기 (실패해도 알리지 않고 옛 판을 쓴다) */
  async function getBasic(quiet = false) {
    if (basicState === "getting") return;
    const gen = basicGen;
    const before = basicState;
    if (!quiet) basicState = "getting";
    let data: Blob;
    try {
      data = await downloadBasic();
    } catch {
      if (gen !== basicGen) return;
      if (!quiet) basicState = "failed";
      return;
    }
    // 받는 사이 끄거나 지웠으면 이 결과를 버린다 (다시 올리거나 저장하지 않는다)
    if (gen !== basicGen) return;
    // 읽기까지 성공해야 저장한다 (반쯤 받았거나 망가진 파일은 남기지 않는다)
    if (!(await loadBasicPack(data))) {
      if (gen !== basicGen) return;
      if (!quiet) basicState = "failed";
      else basicState = before;
      return;
    }
    if (gen !== basicGen) {
      // 올리는 사이 끄거나 지웠다: 방금 올린 판도 내린다
      for (const p of engine.registry.list.filter((x) => x.basic)) await engine.removePack(p.id);
      packs = [...engine.registry.list];
      return;
    }
    basicState = "on";
    soundOffer = false;
    setBasicPref("on");
    playAfterGetting();
    const stored = await saveBasic(data);
    if (gen !== basicGen) {
      // 저장하는 사이 지웠으면 방금 저장한 것도 지운다 (끄기만 했으면 저장은 남겨도 된다)
      // (basicState는 await 사이 지우기가 바꾼다. 타입 좁힘이 그걸 모르므로 넓혀 읽는다)
      if ((basicState as typeof basicState | "none") === "none") await forgetBasic();
      else basicStored = stored;
      return;
    }
    basicStored = stored;
    if (!basicStored && !quiet) error = t("ui.basicSoundNotStored");
  }

  /** 기본 소리 쓰기 켜기·끄기. 끄면 등록부에서 빼고 저장한 것은 남긴다 */
  async function setBasicOn(on: boolean) {
    if (!on) {
      basicGen++;
      for (const p of engine.registry.list.filter((x) => x.basic)) await engine.removePack(p.id);
      packs = [...engine.registry.list];
      basicState = "off";
      setBasicPref("off");
      return;
    }
    const stored = await loadBasic();
    if (stored && (await loadBasicPack(stored.data))) {
      basicState = "on";
      setBasicPref("on");
      if (stored.version !== BASIC_SOUND_VERSION) void getBasic(true);
    } else await getBasic();
  }

  /** 저장한 기본 소리 지우기 */
  async function removeBasic() {
    basicGen++;
    for (const p of engine.registry.list.filter((x) => x.basic)) await engine.removePack(p.id);
    packs = [...engine.registry.list];
    await forgetBasic();
    setBasicPref(undefined);
    basicStored = false;
    basicState = "none";
  }

  /** 재생: 소리가 하나도 없으면 재생하지 않고 기본 소리 받기·사운드팩 추가를 권한다 */
  function playOrOffer() {
    if (!song) return;
    // 외부 MIDI로 보내는 트랙이 있으면 앱 소리가 없어도 그대로 재생한다
    if (packs.length === 0 && !midiKey) {
      // 소리가 없어도 재생 단추를 누른 것은 튜토리얼 걸음으로 센다
      guideCount("play.start");
      soundOffer = true;
      dismissedSig = "";
      // 이미 받는 중이면(시작 화면·설정에서 받기) 다 받은 뒤 이어서 재생한다
      if (basicState === "getting") {
        engine.unlock();
        playAfterBasic = workId;
      }
      return;
    }
    void play();
  }

  /** 끄기·솔로는 듣는 방법이라 실행 취소 기록에 넣지 않는다 */
  function updateTrack(id: string, change: Partial<Pick<Track, "mute" | "solo">>) {
    if (!history) return;
    const current = history.song;
    sync(history.amend({ ...current, tracks: current.tracks.map((tr) => (tr.id === id ? { ...tr, ...change } : tr)) }));
    // 재생 중이면 바뀐 트랙 구성으로 처음부터 다시 재생한다 (이어 재생은 커서가 생기면)
    if (playing) void play();
  }

  /** 모든 트랙 끄기·켜기, 이 트랙만 켜기. 한 번에 바꾸고 재생 중이면 한 번만 다시 재생한다 */
  function updateAllTracks(how: ListenAll) {
    if (!history) return;
    const current = history.song;
    const tracks = listenAllTracks(current.tracks, how);
    if (tracks === current.tracks) return;
    sync(history.amend({ ...current, tracks: [...tracks] }));
    if (playing) void play();
  }

  // MIDI 건반 입력: 커서 자리에 격자 길이로 넣고 커서를 민다. 함께 누른 건반은 하나를 뗄 때 화음 하나로 넣는다
  const midiKeys = new MidiKeys({
    previewOn: (pitch, velocity) => {
      const track = song?.tracks.find((tr) => tr.id === activeTrackId);
      const inst = song && track ? trackInstrument(song, track) : { canonical: "piano" };
      engine.previewOn(inst.canonical, inst.program, pitch, velocity, profile, inst.packId, previewListenVoice(track?.id), track?.id).catch(() => {
        // 오디오를 못 켜도 악보 입력은 이어 간다
      });
    },
    previewOff: (pitch) => engine.previewOff(pitch),
    pitchOf: (key) => {
      const track = song?.tracks.find((tr) => tr.id === activeTrackId);
      return song && track ? playedKeyPitch(trackInstrument(song, track).canonical, key, profile) : key;
    },
    chord: (chord) => placeMidiChord(chord),
    unsupported: () => (error = t("ui.midiKeysUnsupported")),
    askVelocity: () => ask({ title: t("ui.askVelocity"), body: t("ui.askVelocityBody"), action: t("ui.askVelocityUse"), other: t("ui.askVelocityKeep") }),
    // 녹음 줄 "페달"이 무시면 녹음하는 동안은 페달로 소리를 잇지 않는다 (들리는 것과 들어가는 것이 같게)
    sustain: () => !(recordFlow.busy && recordPrefs.pedal === "ignore"),
  });
  // 화면이 사라질 때도 MIDI 연결·대기 입력·울리는 음을 정리한다
  $effect(() => () => midiKeys.stop());

  /** fromPad: 오선보 화면 건반 (세기가 없어 늘 앞 음 v) */
  function placeMidiChord(chord: { pitches: number[]; velocity: number }, fromPad = false) {
    // 오선보 탭의 높이만 다시 넣기: 새 음을 넣지 않고 바꿀 음의 높이만 (가장 높은 건반 하나)
    if (!picking && repitchTakesMidi(viewMode, !!staff?.repitching())) {
      staff?.repitchMidi(chord.pitches);
      return;
    }
    if (!picking && repitchHere.on) return repitchHere.midi(chord.pitches);
    const entering = viewMode === "staff" && !!staff?.entering();
    if (!history || !activeTrackId || !editable(activeTrackId) || picking || !viewTakesNoteInput(viewMode, entering)) return;
    const s = history.song;
    const active = s.tracks.find((tr) => tr.id === activeTrackId);
    if (!active) return;
    // 커서(타브 보기면 타브 커서)가 없으면 고른 트랙의 마지막 음 뒤
    const at = stepCursor() ?? notesEnd(active.notes);
    const dur = newNoteDur;
    const useVelocity = midiKeys.velocity && !fromPad;
    const limit = maxChordsOf(profile, s.players.find((p) => p.id === active.playerId)?.instrument.canonical);
    // 잠긴 트랙은 건너뛰고, 다음 트랙이 모자라면 악보 트랙 한도까지 트랙을 더한다
    const plan = placeChord(
      s,
      groups,
      activeTrackId,
      at,
      dur,
      chord,
      (notes, where, vel) => (useVelocity ? velocityToVolume(vel, profile) : previousVolume(notes, where)),
      limit,
      lockedIds,
    );
    if (plan.changes.length === 0 && plan.newTracks.length === 0) return;
    const command = setTracksNotesAddingTracks(
      active.playerId,
      plan.changes,
      plan.newTracks,
      (n) => t("ui.newTrackName", { n }),
      // 오선보 음 넣기 중이면 "음 넣기" 걸음으로 남긴다: 실행 취소·Backspace 때 오선보가 커서를 그 걸음 앞으로 되돌린다
      entering ? INPUT_LABEL : t("ui.midiKeysInput"),
      active.instrument,
    );
    const was = error;
    if (!commit(command)) return;
    moveStepCursor(add(at, dur));
    // 오선보 음 넣기: 방금 넣은 음 표시를 건반으로 넣은 음으로
    if (viewMode === "staff") staff?.markPlaced(at);
    // 이번 편집이 띄운 알림(원문이 지워져 옥타브를 옮겨 쓰는 음 등)은 지우지 않고 뒤에 붙인다
    if (plan.dropped > 0) error = [error !== was ? error : "", t("ui.midiChordFull", { limit, n: plan.dropped })].filter(Boolean).join(" · ");
  }

  /**
   * 오선보 음 넣기 Shift+A-G: base(방금 넣은 음)와 같은 시작·길이로 pitch를 같은 악보의 빈 트랙에 더한다.
   * 빈 트랙이 없으면 악보 트랙 한도까지 트랙을 더하고, 그래도 없으면 알리고 넣지 않는다. 넣은 음의 트랙·id
   */
  function stackChordNote(baseTrackId: string, base: Note, pitch: number): { trackId: string; id: string } | undefined {
    if (!history || picking || !editable(baseTrackId)) return undefined;
    const s = history.song;
    const owner = s.tracks.find((tr) => tr.id === baseTrackId);
    if (!owner) return undefined;
    const limit = maxChordsOf(profile, s.players.find((p) => p.id === owner.playerId)?.instrument.canonical);
    const plan = stackNote(s, groups, baseTrackId, base, pitch, previousVolume, limit, lockedIds);
    if (plan.kind === "dropped") {
      error = t("ui.midiChordFull", { limit, n: 1 });
      return undefined;
    }
    const label = STACK_LABEL;
    const command =
      plan.kind === "track"
        ? setTracksNotes([{ trackId: plan.trackId, notes: plan.notes }], label)
        : setTracksNotesAddingTracks(owner.playerId, [], [[plan.note]], (n) => t("ui.newTrackName", { n }), label, owner.instrument);
    const next = commit(command);
    if (!next) return undefined;
    // 넣은 음 찾기: 같은 트랙(새 트랙이면 더해진 트랙)에서 id, 없으면 같은 시작·높이
    const before = new Set(s.tracks.map((tr) => tr.id));
    const where = plan.kind === "track" ? next.tracks.filter((tr) => tr.id === plan.trackId) : next.tracks.filter((tr) => !before.has(tr.id));
    for (const tr of where) {
      const n = tr.notes.find((x) => x.id === plan.note.id) ?? tr.notes.find((x) => x.pitch === pitch && cmp(x.start, base.start) === 0);
      if (n) return { trackId: tr.id, id: n.id };
    }
    return undefined;
  }

  /** MIDI 건반 스텝 입력 자리: 자리 하나 (세 보기 같음). 없으면 undefined */
  function stepCursor(): Rat | undefined {
    return placeForCommand();
  }
  /** 스텝 입력 뒤 자리를 민다 (타브 커서도 따라간다) */
  function moveStepCursor(at: Rat) {
    setCursor(at);
  }

  /**
   * MIDI 건반 스텝 입력 키: 1~6 = 온음표~32분, 7 = 8분 셋잇단(l12), 8 = 16분 셋잇단(l24), 0 = 쉼표(커서를 새 음 길이만큼 민다).
   * 게임이 받지 않는 길이면 바꾸지 않고 알린다. 처리했으면 true
   */
  /** 스텝 입력 명령(step.*)을 받는다: 새 음 길이 또는 쉼표 */
  function midiStepKey(command: CommandId | undefined): boolean {
    const length = stepLengthOf(command);
    if (length === undefined) return false;
    if (length === "rest") {
      midiStepRest();
      return true;
    }
    if (!noteLengths.includes(length)) error = t("ui.midiStepLengthRefused", { n: length });
    else noteLength = length;
    return true;
  }
  /** 쉼표: 기다리던 화음을 먼저 넣고, 커서(없으면 고른 트랙 끝)를 새 음 길이만큼 민다 */
  function midiStepRest() {
    midiKeys.flushPending();
    const active = song?.tracks.find((tr) => tr.id === activeTrackId);
    if (!active) return;
    const at = stepCursor() ?? notesEnd(active.notes);
    moveStepCursor(add(at, newNoteDur));
  }

  /** 건반 녹음 묶음 (실험실 "건반 녹음 여러 번 해서 선택하기"). 스냅샷처럼 곡 밖 목록이고, 곡에는 고른 결과만 commit으로 들어간다 */
  const takes = new RecordTakes({
    history: () => history,
    commit: (command, replace) => commit(command, { replace }),
    deps: {
      scores: (s) => scoreGroups(s, (playerId) => maxChordsOf(profile, s.players.find((p) => p.id === playerId)?.instrument.canonical)),
      limit: (s, playerId) => maxChordsOf(profile, s.players.find((p) => p.id === playerId)?.instrument.canonical),
      volumeOf: (track, at, strength, velocity) => (velocity ? velocityToVolume(strength, profile) : previousVolume(track, at)),
      trackName: (n) => t("ui.newTrackName", { n }),
      get label() {
        return t(tapEntry.open ? "ui.tapEntry" : "ui.labMidiRecord");
      },
    },
    locked: () => lockedIds,
    tell: (text) => {
      if (labs.on) flash(text);
    },
    busy: () => recordFlow.busy || tapEntry.busy,
  });

  // MIDI 건반 녹음: 커서가 있는 마디부터 한 마디 예비박 뒤 재생하며 친 건반을 모아, 멈추면 격자에 맞춰 넣는다
  const RECORD_GRIDS = [8, 12, 16, 24, 32] as const;
  const RECORD_SPEEDS = [1, 0.75, 0.5] as const;
  const RECORD_KEY = "mmlce.midiRecord";
  const recordPrefs = $state(
    loadStored(RECORD_KEY, (raw) => {
      try {
        const v = raw ? (JSON.parse(raw) as { grid?: number; speed?: number; metronome?: boolean; mode?: string; addTracks?: boolean; overflow?: string; pedal?: string; punchMode?: string; loopRecord?: boolean; muteRange?: boolean }) : {};
        return {
          grid: RECORD_GRIDS.includes(v.grid as (typeof RECORD_GRIDS)[number]) ? (v.grid as number) : 16,
          speed: typeof v.speed === "number" && v.speed >= 0 && v.speed < RECORD_SPEEDS.length ? Math.floor(v.speed) : 0,
          metronome: v.metronome !== false,
          mode: (v.mode === "replace" ? "replace" : "overdub") as RecordMode,
          addTracks: v.addTracks !== false,
          overflow: (v.overflow === "spill" ? "spill" : "middle") as RecordOverflow,
          pedal: (v.pedal === "keep" || v.pedal === "ignore" ? v.pedal : "trim") as RecordPedal,
          // 구간만 녹음할 때의 값 (덧녹음·바꿔 녹음은 구간이 없을 때와 따로 기억한다)
          punchMode: (v.punchMode === "overdub" ? "overdub" : "replace") as RecordMode,
          loopRecord: v.loopRecord === true,
          muteRange: v.muteRange !== false,
        };
      } catch {
        return { grid: 16, speed: 0, metronome: true, mode: "overdub" as RecordMode, addTracks: true, overflow: "middle" as RecordOverflow, pedal: "trim" as RecordPedal, punchMode: "replace" as RecordMode, loopRecord: false, muteRange: true };
      }
    }),
  );
  function setRecordPref(change: Partial<typeof recordPrefs>) {
    Object.assign(recordPrefs, change);
    saveStored(RECORD_KEY, JSON.stringify(recordPrefs));
  }
  let recordOpen = $state(false);
  let recordResult = $state("");
  /** 끝난 녹음 수와 마지막 녹음 요약 (기능 따라 하기 MIDI 주제가 본다. 곡·설정에는 넣지 않는다) */
  let recordTakes = $state(0);
  let recordSummary = $state.raw<RecordSummary | undefined>(undefined);
  function noteTake(summary: Omit<RecordSummary, "mode">) {
    recordSummary = { ...summary, mode: recordPrefs.mode };
    recordTakes++;
  }
  const recorder = new MidiRecorder({ heardSeconds: () => engine.heardSeconds(), click: (at, accent) => engine.click(at, accent) });
  let recordStatus = $state<RecordStatus | undefined>(undefined);
  /** 마지막으로 미리 보인 녹음 모양과 그때의 곡·설정 (같으면 다시 나누지 않는다) */
  let recordLiveLast: { song: Song; target: RecordTarget; grid: number; mode: RecordMode; locked: ReadonlySet<string>; velocity: boolean; colors: typeof colors; notes: TakeNote[] } | undefined;
  recorder.onstatus = (status) => {
    recordStatus = status;
    if (!status) {
      punching = undefined;
      punchLive = undefined;
      recordLive = [];
      recordLiveLast = undefined;
    }
  };
  /**
   * 녹음할 트랙: 녹음 줄에서 고른 트랙들. 고른 트랙이 없거나 다른 악보 트랙만 있으면 지금 트랙과 그 뒤 트랙들 (recordTarget).
   * 보기 상태라 곡·기록에 넣지 않는다
   */
  let recordArmed = $state.raw<ReadonlySet<string> | undefined>(undefined);
  const recordLimitOf = (s: Song, trackId: string | undefined) => {
    const track = s.tracks.find((tr) => tr.id === trackId);
    return maxChordsOf(profile, s.players.find((p) => p.id === track?.playerId)?.instrument.canonical);
  };
  const recordTargetNow = $derived(song ? recordTarget(song, groups, activeTrackId, recordArmed, lockedIds, recordLimitOf(song, activeTrackId), recordPrefs.addTracks, recordPrefs.overflow === "spill") : undefined);
  /** 녹음 줄에 보일 트랙 단추: 고른 트랙이 든 악보의 트랙들 (악보 안 번호와 이름) */
  const recordTargets = $derived.by(() => {
    const target = recordTargetNow;
    if (!song || !target) return [];
    return target.groupTrackIds.map((id, k) => {
      const track = song!.tracks.find((tr) => tr.id === id);
      return { id, label: track?.name ? `${k + 1} ${track.name}` : String(k + 1), armed: target.trackIds.includes(id), locked: lockedIds.has(id) };
    });
  });
  /** 녹음 줄에서 트랙 하나를 녹음할 트랙에 넣거나 뺀다 (지금 정해진 트랙에서 시작) */
  function toggleRecordArm(trackId: string) {
    const target = recordTargetNow;
    if (!target || lockedIds.has(trackId)) return;
    const next = new Set(target.trackIds);
    if (next.has(trackId)) next.delete(trackId);
    else next.add(trackId);
    // 하나는 남긴다 (모두 빼면 저절로 정하는 트랙으로 돌아가 단추가 그대로 보여 헷갈린다)
    if (next.size > 0) recordArmed = next;
  }
  /** 녹음 중 친 음이 들어갈 모양 (치는 대로 롤·타브에 미리 보인다. 넣는 것과 같은 assignTake 결과라 보이는 대로 들어간다) */
  let recordLive = $state.raw<readonly RecordGhost[]>([]);
  /** 녹음 중인 녹음의 넣을 곳 (시작할 때 정한 것) */
  let recordTargetActive: RecordTarget | undefined;
  /** 모은 건반을 넣을 모양으로: 격자 맞추기 → 트랙 나누기. 미리 보기와 넣기가 같이 쓴다 */
  function assignRecord(s: Song, target: RecordTarget, take: { from: Rat; keys: TakeKey[] }) {
    const grid = rat(1, recordPrefs.grid);
    // 페달 무시: 손을 뗀 자리를 끝으로 (페달이 생기기 전과 같다)
    const notes = quantizeTake(recordPrefs.pedal === "ignore" ? withoutPedal(take.keys) : take.keys, grid, take.from);
    const useVelocity = midiKeys.velocity;
    // 녹음 중에 지워지거나 잠기거나 다른 악보로 옮긴 트랙에는 넣지 않는다
    const limitOf = (playerId: string) => maxChordsOf(profile, s.players.find((p) => p.id === playerId)?.instrument.canonical);
    const live = liveTarget(s, scoreGroups(s, limitOf), target, lockedIds, limitOf(target.playerId));
    const assign = assignTake(s, live, notes, grid, recordPrefs.mode, (track, where, vel) => (useVelocity ? velocityToVolume(vel, profile) : previousVolume(track, where)), recordPrefs.pedal);
    return { notes, assign };
  }
  /** 녹음할 곳: 보통 녹음이면 넣을 트랙, 구간 녹음이면 그 계획 (시작할 때 정해 끝까지 쓴다) */
  type RecordGoal = { readonly target: RecordTarget } | { readonly plan: PunchPlan };
  /** 구간만 녹음하는 중 (준비 중 포함) */
  let punching = $state.raw<{ readonly plan: PunchPlan; readonly preview: PunchPreview } | undefined>(undefined);
  /** 구간 녹음에서 지금 몇 번째 바퀴인지와 그 바퀴에 친 음 수 */
  let punchLive = $state.raw<{ readonly lap: number; readonly count: number } | undefined>(undefined);
  // 구간 끝까지 들리면 저절로 멈춘다
  recorder.onuntil = () => stop();
  recorder.onlive = () => {
    const live = recorder.live();
    if (punching && live && history) {
      const now = punching.preview.update(history.song, live, colors);
      if (recordLive !== now.ghosts) recordLive = now.ghosts;
      if (punchLive?.lap !== now.lap || punchLive.count !== now.count) punchLive = { lap: now.lap, count: now.count };
      return;
    }
    const target = recordTargetActive;
    if (!live || !target || !history) {
      recordLiveLast = undefined;
      recordLive = [];
      return;
    }
    // 누르고 있는 건반은 0.1초마다 길어지지만, 격자 칸이 바뀌지 않으면 모양이 같아 트랙 나누기·그리기를 건너뛴다
    const s = history.song;
    const notes = quantizeTake(live.keys, rat(1, recordPrefs.grid), live.from);
    const last = recordLiveLast;
    if (
      last &&
      last.song === s &&
      last.target === target &&
      last.grid === recordPrefs.grid &&
      last.mode === recordPrefs.mode &&
      last.locked === lockedIds &&
      last.velocity === midiKeys.velocity &&
      last.colors === colors &&
      sameTake(last.notes, notes)
    )
      return;
    recordLiveLast = { song: s, target, grid: recordPrefs.grid, mode: recordPrefs.mode, locked: lockedIds, velocity: midiKeys.velocity, colors, notes };
    recordLive = takeGhosts(assignRecord(s, target, live).assign, colors);
  };
  // 재생이 멈추는 그 순간의 자리로 누르고 있던 건반을 닫는다 (멈춘 뒤 고치는 effect는 늦다)
  engine.onStopping = (heard) => {
    recorder.cut(heard);
    tapEntry.cut(heard);
  };
  // 사운드팩이 없어도 녹음한다 (곡 소리 없이 메트로놈만). 넣을 트랙이 하나도 없으면(모두 잠김, 더할 수도 없음) 시작하지 않는다
  const canRecord = $derived(!!song && !!recordTargetNow && (recordTargetNow.trackIds.length > 0 || recordTargetNow.room > 0) && !picking);

  const recordFlow = new RecordFlow<History, RecordGoal>(recorder, {
    owner: () => history,
    open: () => recordOpen,
    play: async () => {
      const job = recordStart;
      if (!job) return undefined;
      const started = await playback.play(job.song, toFloat(job.from), undefined, job.rate, undefined, { record: job.run ?? true });
      return started && playback.playing ? playback.runs : undefined;
    },
    stop: () => stop(),
    capture: (on) => (midiKeys.capture = on ? { on: (p, v) => recorder.keyOn(p, v), off: (p) => recorder.keyOff(p), pedal: (down) => recorder.pedal(down) } : undefined),
    apply: (take, job) => applyRecord(take, job),
    lost: () => {
      punching = undefined;
      recordResult = t("ui.midiRecordLost");
    },
  });
  /** 시작할 녹음의 곡·자리·속도 (recordFlow.play가 쓴다) */
  let recordStart: { song: Song; from: Rat; rate: number; run?: RecordRun } | undefined;

  async function startRecord() {
    if (!viewTakesRecording(viewMode, labs.on)) return flash(t("ui.staffNoEdit"));
    const range = loopRat();
    if (labs.on && range) return startPunch(undefined, range);
    const target = recordTargetNow;
    if (!history || !target || !canRecord) return;
    midiKeys.flushPending();
    const s = history.song;
    const from = measureStart(s.timeSig, stepCursor() ?? ZERO);
    recordStart = { song: s, from, rate: RECORD_SPEEDS[recordPrefs.speed] ?? 1 };
    recordResult = "";
    recordTargetActive = target;
    await recordFlow.start({ target }, s, from, recordPrefs.metronome);
  }

  // ── 건반 녹음 여러 번 해서 선택하기 (실험실 recordTakes. 계산은 lib/record/) ──

  /** 반복 구간을 마디 줄까지 넓힌 녹음 구간과, 그 구간을 녹음할 곳 (다음 악보로 넘기기는 쓰지 않는다) */
  const punchRange = $derived.by(() => {
    const range = loop && labs.on ? loopRat() : undefined;
    return song && range ? barRange(song.timeSig, range) : undefined;
  });
  const punchTarget = $derived(song && punchRange ? recordTarget(song, groups, activeTrackId, recordArmed, lockedIds, recordLimitOf(song, activeTrackId), recordPrefs.addTracks, false) : undefined);
  /** 이 구간에 이미 있는 묶음: 있으면 그 묶음의 녹음 방식으로 이어 녹음한다 */
  const punchGroup = $derived(song && punchTarget && punchRange ? takes.find(song, punchTarget, punchRange) : undefined);

  /** 반복 구간만 녹음한다. again: 이 묶음에 녹음을 하나 더 (반복 구간이 그 안에 있으면 그 마디만, 아니면 묶음 전체) */
  async function startPunch(again: RecordTakeGroup | undefined, loopNow: readonly [Rat, Rat] | undefined) {
    if (!history || picking || recordFlow.busy || !viewTakesRecording(viewMode, labs.on)) return;
    midiKeys.flushPending();
    const owner = history;
    const s = history.song;
    const bars = loopNow && barRange(s.timeSig, loopNow);
    let group: RecordTakeGroup;
    let range: readonly [Rat, Rat];
    let repeat = recordPrefs.loopRecord && !!bars;
    if (again) {
      group = takes.current(s, again);
      const inside = !!bars && covers(group.range, bars);
      range = inside ? bars : group.range;
      repeat &&= inside;
    } else {
      const target = punchTarget;
      if (!bars || !target || (target.trackIds.length === 0 && target.room === 0)) return;
      range = bars;
      group = takes.groupFor(s, target, range, { grid: recordPrefs.grid, mode: recordPrefs.punchMode, pedal: recordPrefs.pedal, velocity: midiKeys.velocity });
    }
    if (!(await takes.confirmEdited(group)) || history !== owner || recordFlow.busy) return;
    const rate = RECORD_SPEEDS[recordPrefs.speed] ?? 1;
    const plan = planPunch(s, group, range, takes.deps, { repeat, mute: recordPrefs.muteRange, rate });
    recordResult = "";
    recordStart = { song: plan.song, from: plan.run.from, rate, run: plan.run };
    recordTargetActive = undefined;
    punching = { plan, preview: new PunchPreview(plan, takes.deps) };
    takes.begin(plan);
    if (!(await recordFlow.start({ plan }, plan.song, plan.run.from, recordPrefs.metronome, plan.span)) && !recordFlow.busy) punching = undefined;
  }

  /** 구간 녹음을 묶음에 넣고 결과를 녹음 줄에 적는다 */
  function applyPunch(plan: PunchPlan, take: TakeCapture) {
    const done = takes.finish(plan, take);
    if (done.kind !== "done") {
      recordResult = t(done.kind === "empty" ? "ui.midiRecordEmpty" : done.kind === "kept" ? "ui.recordTakesKept" : "ui.midiRecordLost");
      if (done.kind === "empty") noteTake({ notes: 0, chord: 0, dropped: 0, spilled: 0, pedaled: 0 });
      return;
    }
    const about = takeSummary(done.before, done.group, done.pick, done.chosen, takes.deps);
    noteTake(about);
    recordResult = takeText(about, takes.deps.limit(done.before, done.group.playerId), done.chosen.n);
  }

  /** 녹음 줄에 보일 묶음: 방금 녹음한 것, 커서·반복 구간이 든 것, 없으면 가장 늦게 쓴 것 */
  const takeGroup = $derived.by(() => {
    if (!labs.on || !song || !(recordOpen || tapEntry.open) || takes.groups.length === 0) return undefined;
    const group =
      takes.groups.find((g) => g.id === takes.focus) ??
      groupAt(takes.groups, loop, cursor) ??
      takes.groups.reduce((a, b) => (b.usedAt > a.usedAt ? b : a));
    return takes.current(song, group);
  });
  $effect(() => {
    void cursor;
    void loop;
    untrack(() => (takes.focus = undefined));
  });
  /** 번호에 마우스를 올린 녹음: 들어갈 모양을 흐리게 겹쳐 보인다 (세 보기 모두) */
  let takeHover = $state.raw<string | undefined>(undefined);
  const takeGhost = $derived.by<readonly RecordGhost[]>(() => {
    const group = takeGroup;
    if (!song || !group || takeHover === undefined || recordStatus || tapEntry.active || isPicked(group, group.pick, takeHover)) return [];
    return hoverGhosts(song, group, takeHover, takes.deps);
  });
  const recordBands = $derived.by<readonly RecordBand[]>(() => {
    const now = punching?.plan.range ?? tapEntry.punchRange;
    if (planShown) return planShown.bands;
    if (trimShown) return trimShown.bands;
    if (!labs.on || !song || !(recordOpen || tapEntry.open)) return [];
    const list = takes.groups
      .filter((g) => !now || !covers(g.range, now))
      .map((g) => recordBand(g.range, pickLabel(takes.current(song!, g), takes.state(song!, g).kind === "edited"), !now && g.id === takeGroup?.id))
      // 다른 악기로 같은 마디를 녹음하면 띠가 겹친다. 지금 쓰는 것을 맨 위에 그린다
      .sort((a, b) => Number(a.active) - Number(b.active));
    return now ? [...list, recordBand(now, "●", true)] : list;
  });
  /** 녹음 줄(건반 녹음·두드려 넣기)이 열려 있을 때의 녹음 명령. 할 일이 없으면 false */
  function takeCommand(command: CommandId): boolean {
    if (!recordOpen && !tapEntry.open) return false;
    if (command === "record.toggle") {
      if (tapEntry.open) tapEntry.toggle();
      else toggleRecording();
      return true;
    }
    const group = takeGroup;
    if (!group) return false;
    if (recordFlow.busy || tapEntry.busy) return true;
    if (command === "record.again") {
      if (tapEntry.open) void tapEntry.start(undefined, group);
      else if (midiKeys.status) void startPunch(group, loopRat());
      else flash(t("ui.midiRecordNotConnected"));
    } else if (command === "record.takePrev") void takes.step1(group, -1);
    else if (command === "record.takeNext") void takes.step1(group, 1);
    else if (command === "record.takeBase") void takes.choose(group, BASE);
    else if (command === "record.takesDone") takes.close(group);
    return true;
  }
  let takeBarsOpen = $state(false);
  $effect(() => {
    if (!takeGroup) takeBarsOpen = false;
  });

  /** 녹음을 지금 끝낸다 (준비 중이면 취소, 녹음 중이면 시작한 곡에 넣는다). 곡 바꾸기 전·줄 닫기·실험실 끄기가 부른다 */
  function endRecording() {
    recordFlow.end();
    tapEntry.end();
  }

  /** 모은 건반을 미리 보인 그대로 넣는다 (실행 취소 한 번). 곡을 바꾸는 길은 여기 commit 하나 */
  function applyRecord(take: TakeCapture, { target: goal }: RecordJob<History, RecordGoal>) {
    recordTargetActive = undefined;
    recordLive = [];
    if (!history) return;
    if ("plan" in goal) return applyPunch(goal.plan, take);
    const job = goal;
    const s = history.song;
    if (!s.players.some((p) => p.id === job.target.playerId) && !s.tracks.some((tr) => tr.playerId === job.target.playerId)) {
      recordResult = t("ui.midiRecordLost");
      return;
    }
    const { notes, assign } = assignRecord(s, job.target, take);
    if (notes.length === 0) {
      recordResult = t("ui.midiRecordEmpty");
      noteTake({ notes: 0, chord: 0, dropped: 0, spilled: 0, pedaled: 0 });
      return;
    }
    const first = assign.lanes.find((l) => l.trackId !== undefined);
    const instrument = s.tracks.find((tr) => tr.id === first?.trackId)?.instrument;
    const limit = recordLimitOf(s, first?.trackId ?? job.target.trackIds[0]);
    const dropped = assign.dropped.length;
    // 한 자리에 함께 친 가장 많은 음 수와 페달로 늘어난 음 수 (요약)
    const atStart = new Map<string, number>();
    for (const n of notes) {
      const key = `${n.start.n}/${n.start.d}`;
      atStart.set(key, (atStart.get(key) ?? 0) + 1);
    }
    const chord = Math.max(0, ...atStart.values());
    const pedaled = notes.filter((n) => n.hand !== undefined).length;
    const { changes, newTracks } = planChanges(assign, joinsPitches(profile));
    if (changes.length === 0 && newTracks.length === 0) {
      recordResult = assign.lanes.length === 0 ? t("ui.midiRecordLost") : t("ui.midiChordFull", { limit, n: dropped });
      noteTake({ notes: 0, chord, dropped, spilled: 0, pedaled: 0 });
      return;
    }
    const command = setTracksNotesAddingTracks(job.target.playerId, changes, newTracks, (n) => t("ui.newTrackName", { n }), t("ui.labMidiRecord"), instrument);
    const scoresOf = (song: Song) => {
      const limitOf = (playerId: string) => maxChordsOf(profile, song.players.find((p) => p.id === playerId)?.instrument.canonical);
      return scoreGroups(song, limitOf).filter((g) => g.playerId === job.target.playerId).length;
    };
    const scoresBefore = scoresOf(s);
    // 실험실: 받은 건반을 묶음으로 남겨 다시 치고 바꿔 선택할 수 있게 한다 (들어가는 음은 같다. 다음 악보로 넘긴 녹음은 남기지 않는다)
    const group = labs.on && !job.target.spill && assign.lanes.length > 0 ? plainGroup(s, job.target, take, notes, { grid: recordPrefs.grid, mode: recordPrefs.mode, pedal: recordPrefs.pedal, velocity: midiKeys.velocity }, lockedIds) : undefined;
    if (!(group ? takes.record(group.group, group.pick) : commit(command))) return;
    // 다음 악보로 넘겼으면 악보가 몇 개 늘었는지 알린다 (게임에서는 다른 연주자가 같이 쳐야 한다)
    const grown = history ? scoresOf(history.song) - scoresBefore : 0;
    noteTake({ notes: notes.length - dropped, chord, dropped, spilled: Math.max(0, grown), pedaled });
    recordResult =
      t("ui.midiRecordDone", { n: notes.length - dropped }) +
      (grown > 0 ? " · " + t("ui.midiRecordSpilled", { n: grown }) : "") +
      (dropped > 0 ? " · " + t("ui.midiChordFull", { limit, n: dropped }) : "") +
      (assign.trimmed > 0 ? " · " + t("ui.midiRecordPedalTrimmed", { n: assign.trimmed }) : "");
  }
  // 정지·다른 재생(자리 옮기기 등)이면 녹음을 끝내고 넣는다
  $effect(() => {
    const running = playing;
    const run = playback.runs;
    const status = recordStatus;
    if (status && (!running || run !== status.run)) untrack(() => recordFlow.finish());
  });
  /** 녹음 단축키: 녹음 중(준비 중 포함)이면 멈추고 넣기, 아니면 녹음 시작 (건반이 연결돼 있을 때) */
  function toggleRecording() {
    if (recordFlow.busy) return endRecording();
    if (midiKeys.status && (canRecord || (labs.on && loop))) void startRecord();
  }
  function toggleRecord() {
    if (recordOpen) return closeRecord();
    tapEntry.close();
    recordOpen = true;
    recordResult = "";
  }
  function closeRecord() {
    endRecording();
    recordOpen = false;
  }

  // ── 두드려 넣기 (실험실 tapEntry): 상태와 동작은 lib/tapEntryState.svelte.ts, 여기는 연결만 ──
  const tapEntry: TapEntry = new TapEntry({
    history: () => history,
    commit: (command) => commit(command),
    undo,
    profile: () => profile,
    clock: { heardSeconds: () => engine.heardSeconds(), click: (at, accent) => engine.click(at, accent) },
    play: async (s, from, rate, run) => {
      const started = await playback.play(s, toFloat(from), undefined, rate, undefined, { record: run });
      return started && playback.playing ? playback.runs : undefined;
    },
    stop: () => stop(),
    trackId: () => activeTrackId,
    locked: () => lockedIds,
    // 줄이 그리면서도 읽으므로 화면을 움직이지 않는 editCursor로 읽는다
    cursor: () => editCursor(),
    loop: () => (loop && labs.on ? loopRat() : undefined),
    blocked: () => !!picking,
    colors: () => colors,
    sound: rollPreview,
    reveal: (at, pitch) => roll?.reveal(toFloat(at), pitch),
    pick: (ids) => editor?.selectIds(ids),
    trimmed: (loss) => flash(overlapNotice(loss, t) ?? ""),
    notice: refuse,
    chars: (id) => sideChars.get(id),
    takes,
  });
  async function toggleTapEntry() {
    if (tapEntry.open) return tapEntry.close();
    // 한 번에 하나만: 건반 녹음 줄과 탭 템포 줄은 닫는다 (탭 템포에서 닫기를 그만두면 열지 않는다)
    if (recordOpen) closeRecord();
    if (tapOpen) await toggleTap();
    if (tapOpen) return;
    repitchHere.stop();
    tapEntry.show();
  }
  $effect(() => {
    const [running, runs] = [playing, playback.runs];
    untrack(() => tapEntry.watch(running, runs));
  });
  $effect(() => {
    if (!labs.on || !song) untrack(() => tapEntry.close());
  });
  /** 녹음 중에는 두드린 음, 넣은 뒤에는 있던 음과 겹쳐 넣지 않은 두드림(×) */
  const tapGhosts = $derived<readonly TapGhost[]>(tapEntry.active ? tapEntry.live : tapEntry.open && (tapEntry.result?.count === 0 || tapEntry.alive(song).length > 0) ? (tapEntry.result?.misses ?? []) : []);
  const tapUnfilled = $derived(tapEntry.unfilled(song));
  /** 녹음 중의 F·J. 보기나 단축키보다 먼저 받는다 (글 칸은 빼고) */
  function tapKey(event: KeyboardEvent) {
    if (!tapEntry.taking || !TAP_KEYS.has(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
    if ((event.target as HTMLElement | null)?.closest?.(TEXT_ONLY)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) tapEntry.down(event.code, event.timeStamp);
  }
  function tapKeyUp(event: KeyboardEvent) {
    if (tapEntry.taking && TAP_KEYS.has(event.code)) tapEntry.up(event.code, event.timeStamp);
  }
  /** 창이 초점을 잃으면 키를 뗀 것이 오지 않는다 */
  function tapBlur(event: FocusEvent) {
    if (event.target === window && tapEntry.taking) for (const code of TAP_KEYS) tapEntry.up(code, event.timeStamp);
  }

  // ── 높이만 다시 넣기: 피아노롤·타브 (실험실 tapEntry와 함께). 오선보는 StaffView가 같은 것을 스스로 갖는다 ──
  const activeNotes = $derived(song?.tracks.find((tr) => tr.id === activeTrackId)?.notes);
  const repitchHere: RepitchSession = new RepitchSession({
    track: () => song?.tracks.find((tr) => tr.id === activeTrackId),
    drawn: () => new Set(activeNotes?.map((n) => n.id)),
    cursor: () => cursor,
    fifthsAt: (note) => {
      const track = song?.tracks.find((tr) => tr.id === activeTrackId);
      return song && track ? inputKeyAt(song, track, measureStart(song.timeSig, note.start)) : undefined;
    },
    put: editNotes,
    preview: (pitch) => {
      rollPreview(pitch, true);
      setTimeout(() => rollPreview(pitch, false), 250);
    },
    select: (ids) => editor?.selectIds(ids),
    // 타브는 아래 effect가 커서를 옮긴다
    reveal: (note) => roll?.reveal(toFloat(note.start), note.pitch),
    filled: (ids) => tapEntry.filled(ids),
  });
  /** 두드림 판: 터치 기기는 늘, 마우스 기기는 켰을 때만. 높이를 채우는 동안은 자리를 비운다 */
  const tapPadShown = $derived(tapEntry.open && !!song && (coarsePointer || tapEntry.prefs.pad) && !repitchHere.on && !(viewMode === "staff" && staff?.repitching()));
  const repitchTarget = $derived(repitchHere.on ? repitchHere.targets(activeNotes) : undefined);
  /** 켜기·끄기. first가 없으면 선택한 음, 그것도 없으면 커서 자리 뒤의 첫 음부터 */
  function toggleRepitchHere(first?: Note) {
    if (repitchHere.on) return repitchHere.stop();
    const track = activeTrack;
    if (!song || !track || !editable(track.id)) return;
    if (playing) return refuse(t("ui.staffRepitchPlaying"));
    if (percussionTrack(song, track)) return refuse(t("ui.staffRepitchPercussion"));
    const from = repitchHere.start(first ?? editor?.selection().find((n) => track.notes.some((x) => x.id === n.id)));
    if (!from) return;
    editor?.selectIds([]);
    if (viewMode === "tab") tab?.repitchAt(from, true);
    else roll?.reveal(toFloat(from.start), from.pitch);
  }
  // 재생을 시작하거나 보기를 바꾸거나 실험실을 끄면 끝낸다
  $effect(() => {
    void viewMode;
    void [playing, labs.on];
    untrack(() => repitchHere.stop());
  });
  $effect(() => {
    void activeNotes;
    untrack(() => {
      if (!repitchHere.on || !song || !activeTrack) return;
      if (percussionTrack(song, activeTrack)) {
        repitchHere.stop();
        refuse(t("ui.staffRepitchPercussion"));
      } else repitchHere.follow();
    });
  });
  // 타브: 바꿀 음을 따라 커서를 옮긴다 (줄은 그대로)
  $effect(() => {
    const id = repitchHere.state?.target;
    if (viewMode !== "tab" || !id) return;
    untrack(() => {
      const note = activeNotes?.find((n) => n.id === id);
      if (note) tab?.repitchAt(note);
    });
  });
  /** 두드려 넣은 음의 높이 채우기: 아직 채우지 않은 첫 음부터 (세 보기 모두) */
  function fillTapped() {
    const result = tapEntry.result;
    const unfilled = tapEntry.unfilled(song);
    const notes = tapEntry.alive(song);
    const first = notes.find((n) => unfilled.has(n.id)) ?? notes[0];
    if (!result || !first) return;
    if (activeTrackId !== result.trackId) {
      activeTrackId = result.trackId;
      flushSync();
    }
    if (viewMode === "staff") staff?.repitchFrom(first.id);
    else {
      repitchHere.stop();
      toggleRepitchHere(first);
    }
  }
  /** 켜져 있는 동안의 글쇠 (피아노롤·타브). 받았으면 true */
  function repitchKeydown(event: KeyboardEvent): boolean {
    if (!repitchHere.on || (event.target as HTMLElement | null)?.closest?.(TEXT_INPUT)) return false;
    if (viewMode === "tab" && tab?.repitchKey(event)) return true;
    const done = () => {
      event.preventDefault();
      return true;
    };
    const command = scopeCommandOf(event, "staffRe");
    if (command === "staffRe.exit") {
      repitchHere.stop();
      return done();
    }
    const plain = !event.ctrlKey && !event.metaKey && !event.shiftKey;
    // 방금 바꾼 음을 반음: 피아노롤은 ↑↓, 타브는 ↑↓가 줄 바꾸기라 Alt+↑↓
    const up = viewMode === "tab" ? (event.altKey && plain ? { ArrowUp: 1, ArrowDown: -1 }[event.key] : undefined) : command === "staffRe.sharpen" ? 1 : command === "staffRe.flatten" ? -1 : undefined;
    if (up) {
      const picked = editor?.selection() ?? [];
      if (picked.length > 0 && picked.every((n) => n.pitch + up >= 0 && n.pitch + up <= 127) && editor?.editSelected((n) => ({ ...n, pitch: n.pitch + up }), "음 높이")) rollBlip(picked[0]!.pitch + up);
      return done();
    }
    if (event.altKey || !plain) return false;
    if (command === "staffRe.prev" || command === "staffRe.next") {
      repitchHere.move(command === "staffRe.next" ? 1 : -1);
      return done();
    }
    const letter = viewMode === "roll" ? /^Key([A-G])$/.exec(event.code)?.[1] : undefined;
    if (!letter) return false;
    repitchHere.letter(letter);
    return done();
  }
  /** 고른 음을 한 옥타브 옮긴다 (0~127을 넘는 음과, 가락과 함께 고른 드럼은 그대로) */
  function shiftOctave(semitones: number, label: string): boolean {
    if (!song || !editor) return false;
    const held = keptPitches(song, pickedNotes());
    return editor.editSelected((n) => (held.has(n.id) || n.pitch + semitones < 0 || n.pitch + semitones > 127 ? n : { ...n, pitch: n.pitch + semitones }), label);
  }
  function rollBlip(pitch: number) {
    rollPreview(pitch, true);
    setTimeout(() => rollPreview(pitch, false), 250);
  }
  /** 피아노롤 왼쪽 건반: 높이만 다시 넣기면 바꿀 음의 높이, 두드려 넣기 줄이 열려 있으면 넣을 높이 */
  function rollKey(pitch: number) {
    if (repitchHere.on) repitchHere.put(pitch, { preview: false });
    else if (tapEntry.open) tapEntry.choosePitch(pitch);
  }

  // 피아노롤에서 고른 음을 MML 글에서 보여 준다. 고른 트랙만 보는 중이 아니면 그 트랙이 보이게 고른다
  let reveal = $state<{ trackId: string; from: number; to: number; focus: boolean; nonce: number } | undefined>(undefined);
  /** 검사를 미루는 동안 고른 음. 검사한 뒤 글에서 보여 준다 (그사이 다른 트랙을 골랐거나 음이 사라졌으면 그만둔다) */
  let latePick: { readonly trackId: string; readonly noteId: string } | undefined;
  $effect(() => {
    void analyzed;
    if (analysisGate.held || !latePick) return;
    const { trackId, noteId } = latePick;
    latePick = undefined;
    untrack(() => {
      const note = trackId === activeTrackId ? song?.tracks.find((tr) => tr.id === trackId)?.notes.find((n) => n.id === noteId) : undefined;
      if (note) pickNote(trackId, note, false);
    });
  });
  function pickNote(trackId: string, note: Note, focus: boolean) {
    // 검사를 미루는 중이면 트랙만 바로 고르고, 글 자리는 검사할 때 보인다. 글로 가는 요청(두 번 누르기)은 지금 검사한다
    if (analysisGate.held && !focus) {
      activeTrackId = trackId;
      latePick = { trackId, noteId: note.id };
      return;
    }
    settleAnalysis();
    latePick = undefined;
    const track = song?.tracks.find((tr) => tr.id === trackId);
    if (!song || !track) return;
    const span = noteSpan(song, track, note);
    if (!span) return;
    activeTrackId = trackId;
    revealText(trackId, span[0], span[1], focus);
  }
  /** 새 배치에서 아래 칸이 접혔거나 목록 탭이면 펴고 MML 탭으로 돌린다 (숨은 편집기로 가는 요청 앞에) */
  function showEditors(): boolean {
    if (!shell2 || (!bottomFolded && bottomTab === "mml")) return false;
    if (lowShell) {
      bottomPeek = true;
      setShell({ bottomTab: "mml" });
    } else setShell({ bottomFolded: false, bottomTab: "mml" });
    return true;
  }
  /** showEditors를 하고 화면까지 바로 고친다: 찾기·바꾸기 칸처럼 곧바로 편집기에 초점을 주는 명령 앞에 */
  function showEditorsNow() {
    if (showEditors()) flushSync();
  }
  /**
   * MML 글의 [from, to)를 보여 준다. 글로 가는(focus) 요청이면 새 배치에서 아래 칸이 접혔거나 목록 탭이어도
   * 같은 갱신에서 펴고 MML 탭으로 돌린다 (숨은 편집기에 가면 글이 안 보인다. 세로 화면이 MML 쪽으로 도는 것과 같다)
   */
  function revealText(trackId: string, from: number, to: number, focus: boolean) {
    if (focus) showEditors();
    reveal = { trackId, from, to, focus, nonce: (reveal?.nonce ?? 0) + 1 };
  }

  /** MML 편집기 글 커서 (트랙과 글 자리). 상태줄 마디:박이 이것을 본다 */
  let textCursor = $state.raw<{ trackId: string; pos: number } | undefined>(undefined);
  /**
   * 편집기에서 글 커서를 옮기면: 재생 커서를 그 자리로(재생 중이면 재생을 흔들지 않는다), 음 글자 위면 롤에서 그 음을 고르고
   * 보이게 옮긴다. 롤 고르기는 고른 트랙 편집기에서만 (아래 편집기 트랙은 고른 트랙을 바꾸지 않는다)
   */
  function followTextCursor(trackId: string, pos: number) {
    textCursor = { trackId, pos };
    const track = song?.tracks.find((tr) => tr.id === trackId);
    if (!song || !track) return;
    const hit = textCursorAt(song, track, pos);
    if (!playing) setCursor(hit.at);
    if (trackId !== activeTrackId) return;
    if (viewMode === "tab") tab?.moveCursorTo(hit.at);
    if (hit.note) roll?.reveal(toFloat(hit.note.start), hit.note.pitch, hit.note.id);
  }
  const statusTextCursor = $derived.by(() => {
    const c = textCursor;
    if (!song || !c || (c.trackId !== activeTrackId && !extraTrackIds.includes(c.trackId))) return undefined;
    const track = song.tracks.find((tr) => tr.id === c.trackId);
    if (!track) return undefined;
    const { bar, beat } = barBeatAt(song.timeSig, textCursorAt(song, track, c.pos).at);
    return `${bar}:${Number.isInteger(beat) ? beat : beat.toFixed(2)}`;
  });

  /** 피아노롤 건반·음을 누르는 동안 고른 트랙 악기로 들려준다 (사운드팩이 없으면 간단한 소리) */
  function rollPreview(pitch: number, on: boolean) {
    if (!on) return engine.previewOff(pitch);
    const track = song?.tracks.find((tr) => tr.id === activeTrackId);
    const inst = song && track ? trackInstrument(song, track) : { canonical: "piano" };
    engine.previewOn(inst.canonical, inst.program, pitch, 100, profile, inst.packId, previewListenVoice(track?.id), track?.id).catch(() => {
      // 오디오를 못 켜도 편집은 이어 간다
    });
  }

  /**
   * 자리를 쓰는 앱 명령(템포·마커·박자·마디·아르페지오·스텝 입력)은 이것으로 자리를 읽는다 (자리 하나, lib/place.ts).
   * 타브 보기면 커서 칸을 먼저 화면에 보이게 한다 (타브의 편집 전 규칙과 같다). 자리가 없으면 undefined
   */
  function placeForCommand(): Rat | undefined {
    if (viewMode === "tab") tab?.revealCursor();
    return editCursor();
  }
  /** 타브가 알린 커서 자리를 앱의 자리로 (타브 칸 누르기·화살표·숫자 넣고 넘어가기·숫자판 닫기) */
  function placeFromTab(at: Rat | undefined) {
    if (at === undefined) {
      cursor = undefined;
      return;
    }
    const now = cursor === undefined ? undefined : editCursor();
    if (now === undefined || !eq(now, at)) setCursor(at);
  }
  // 박자: 자리가 든 마디부터, 자리가 없으면 곡 처음부터 바꾼다
  const meterPos = $derived(song ? placeBarStart(song.timeSig, cursorExactAt) : rat(0));
  const meterHere = $derived(song ? meterAt(song.timeSig, meterPos) : { at: rat(0), beats: 4, unit: 4 });
  /** 곡 처음 못갖춘마디 (없으면 undefined) */
  const pickupHere = $derived(song ? pickupOf(song.timeSig) : undefined);
  /**
   * 박자 바꾸기 창이 보여 주고 바꾸는 박자: 0번 마디(못갖춘마디)에 커서가 있으면 본 박자 (setMeter도 그 자리를 본 박자로 옮긴다).
   * atStart = 곡 처음 본 박자를 바꾸는지 (못갖춘마디 길이를 창에 적은 박자로 견준다)
   */
  const meterDialogInfo = $derived.by(() => {
    // 숫자판 박자 칸으로 열었으면 그 마디 (meterFixedAt), 아니면 커서 자리
    const pos = meterFixedAt ?? meterPos;
    const here = meterFixedAt && song ? meterAt(song.timeSig, meterFixedAt) : meterHere;
    const main = pickupHere?.main ?? (song ? meterAt(song.timeSig, rat(0)) : here);
    const inPickup = !!pickupHere && cmp(pos, pickupHere.main.at) < 0;
    const shown = inPickup ? main : here;
    const atStart = pickupHere ? cmp(pos, pickupHere.main.at) <= 0 : cmp(pos, rat(0)) === 0;
    const first = song?.timeSig.find((s) => s.pickup && cmp(s.at, rat(0)) === 0);
    // 창에 "N마디부터"로 보일 마디: 못갖춘마디 안이면 바뀌는 것은 본 박자가 시작하는 마디
    const fromBar = song ? barAt(song.timeSig, inPickup ? pickupHere!.main.at : pos) : 1;
    return { shown, main, atStart, fromBar, pickup: pickupHere && first ? { beats: first.beats, unit: first.unit } : undefined };
  });

  // 템포·마커·박자 넣기·고치기 창 (이벤트 줄, Alt+B·Alt+M)
  // 통째로만 바꾼다($state.raw): 속까지 반응형이면 at이 Proxy가 되어 템포·마커·조표에 실려 곡 안으로 들어간다
  let eventEdit = $state.raw<{ kind: EventKind; at: Rat; existing: boolean; id?: string; suggest?: boolean } | undefined>(undefined);
  function openEvent(request: { label?: EventLabel; kind: EventKind; at: Rat; work?: number | undefined }) {
    // 곡을 다시 연 뒤 옛 보기가 늦게 보낸 요청(길게 누르기 타이머 등)은 버린다 (onmemory와 같은 보기 세대 검사)
    if (!song || !fromCurrentView(request.work, viewGen)) return;
    const l = request.label;
    // 작업 메모 라벨은 메모 창으로 연다 (실험실이 꺼져 있어도 곡에 있는 메모는 고치고 지울 수 있다)
    if (l?.kind === "marker" && l.id && song.markers.some((m) => m.id === l.id && m.kind === "memo")) {
      openMemoEdit(l.id);
      return;
    }
    // 곡 처음 기본 템포(적지 않은 t120) 라벨은 새로 넣기로 연다 (지울 것이 없다)
    eventEdit = l ? { kind: l.kind, at: l.at, existing: !l.implicit, ...(l.id ? { id: l.id } : {}) } : { kind: request.kind, at: request.at, existing: false };
  }
  /** 새 배치 숫자판의 자리: 재생 중이면 재생 자리, 멈춰 있으면 편집 커서 (타브는 타브 커서), 없으면 곡 처음 */
  const numAt = $derived(playing && playhead !== undefined ? asRat(playhead) : placeOrStart(cursorExactAt));
  /** 숫자판의 템포·시간도 마디.박과 같은 자리(numAt)에서 잰다 (탭 보기에서 멈춰 있으면 탭 커서 자리). 재생 중 시간은 재생 시계 그대로 */
  const numTempo = $derived.by(() => {
    if (!song) return undefined;
    return bpmAt(song.tempo, toFloat(numAt));
  });
  const numClock = $derived(playing ? songSeconds : song ? positionToSeconds(song.tempo, numAt) : 0);
  /** 숫자판 템포·조 칸: 그 자리 템포·조표 창 (있으면 고치기) */
  function openTempoAt(at: Rat) {
    if (!song) return;
    eventEdit = { kind: "tempo", at, existing: song.tempo.some((e) => cmp(e.at, at) === 0) };
  }
  function openKeyAt(at: Rat) {
    if (!song) return;
    eventEdit = { kind: "key", at, existing: (song.keys ?? []).some((e) => cmp(e.at, at) === 0) };
  }
  /** 조표 제안 받기 (실험실 keySuggest): 곡 처음 조표 창을 추천 줄을 선택해 둔 채 연다 */
  function openKeySuggest() {
    if (!song || song.keys?.length) return;
    eventEdit = { kind: "key", at: rat(0), existing: false, suggest: true };
  }
  /** 편집 커서(타브 보기면 타브 커서 먼저, 없으면 곡 처음) 자리 템포·마커 창. 그 자리에 템포가 있으면 고치기 */
  function openEventAtCursor(kind: EventKind) {
    if (!song) return;
    const at = placeOrStart(placeForCommand());
    const existing = kind === "tempo" && song.tempo.some((e) => cmp(e.at, at) === 0);
    if (!showEvents) showEvents = true;
    eventEdit = { kind, at, existing };
  }
  const eventInfo = $derived.by(() => {
    if (!song || !eventEdit) return undefined;
    const e = eventEdit;
    const { bar, beat } = barBeatAt(song.timeSig, e.at);
    const tempoHere = bpmAt(song.tempo, e.at);
    // 0번 마디(못갖춘마디) 안이면 본 박자를 보인다: 고치면 setMeter가 본 박자표를 바꾼다 (박자 바꾸기 창과 같은 규칙)
    const pickup = pickupOf(song.timeSig);
    const meter = pickup && cmp(e.at, pickup.main.at) < 0 ? pickup.main : meterAt(song.timeSig, e.at);
    // 고치는 마커: 누른 마커 글자. 템포·박자 글자나 커서로 열었으면 그 자리 구조 마커 (같은 자리에 마커가 둘 생기지 않게. 작업 메모는 메모 창에서)
    const markerHere = (e.kind === "marker" && e.id ? song.markers.find((m) => m.id === e.id) : undefined) ?? structureMarkers(song.markers).find((m) => cmp(m.at, e.at) === 0);
    return {
      where: `${bar}:${Number.isInteger(beat) ? beat : beat.toFixed(2)}`,
      tempo: { bpm: tempoHere, here: song.tempo.some((x) => cmp(x.at, e.at) === 0) },
      meter: { beats: meter.beats, unit: meter.unit, here: song.timeSig.some((x) => cmp(x.at, e.at) === 0) },
      marker: { text: markerHere?.label ?? "", here: !!markerHere, cut: markerHere?.cut === true, pause: markerHere?.pause === true },
      keySig: { fifths: keyAt(song.keys, e.at), here: (song.keys ?? []).some((x) => cmp(x.at, e.at) === 0) },
      markerId: markerHere?.id,
      atStart: cmp(e.at, rat(0)) === 0,
    };
  });
  /** 템포·박자·마커·조표 창의 바뀐 것을 명령들로 (차례로 적용한다) */
  function eventCommands(song: Song, changes: EventChanges, at: Rat, markerId: string | undefined): Command[] {
    const commands: Command[] = [];
    if (changes.tempo === null) commands.push(removeTempoAt(at, t("ui.tempoDelete")));
    else if (changes.tempo !== undefined) commands.push(setTempoAt(at, changes.tempo, t("ui.tempoLabel")));
    if (changes.meter === null) commands.push(removeMeter(at, t("ui.meterDelete")));
    else if (changes.meter) commands.push(meterEditAt(song.timeSig, at, changes.meter.beats, changes.meter.unit, t("ui.meter")));
    if (changes.marker === null) {
      if (markerId) commands.push(removeMarker(markerId, t("ui.markerDelete")));
    } else if (changes.marker !== undefined || changes.cut !== undefined) {
      const text = changes.marker ?? song.markers.find((m) => m.id === markerId)?.label ?? "";
      commands.push(setMarker(markerId, at, text, t("ui.markerLabel"), changes.cut));
    }
    if (changes.pause !== undefined) commands.push(setMarkerPause(markerId, at, changes.pause, cutNames(), t("ui.bookTurn")));
    if (changes.key === null) commands.push(removeKeyAt(at, t("ui.keyDelete")));
    else if (changes.key !== undefined) commands.push(setKeyAt(at, changes.key, t("ui.keyLabel")));
    return commands;
  }
  /** 템포·박자·마커 창의 바뀐 것을 한꺼번에 (실행 취소 한 칸). 하나만 바뀌면 그 명령 이름 그대로 */
  function applyEvent(changes: EventChanges, fold = false) {
    const e = eventEdit;
    const info = eventInfo;
    if (!history || !song || !e || !info) return;
    if (fold) return applyEventFolded(changes, e.at);
    const commands = eventCommands(song, changes, e.at, info.markerId);
    if (commands.length === 1) commit(commands[0]!);
    else if (commands.length > 1) {
      // 박자 명령은 그 앞 박자 지도를 보고 만들었으므로, 차례로 적용한 결과를 한 명령으로 넣는다
      const next = commands.reduce((s, c) => c.apply(s), history.song);
      commit(replaceSong(t("ui.eventTogether"), next));
    }
  }
  /**
   * 실험실 범위 밖 템포를 길이로 풀기: 창의 바뀐 것을 넣은 곡에서 at에 흐르는 템포 조각을 음 길이로 풀어 실행 취소 한 칸으로 넣는다.
   * 못 풀면 곡을 바꾸지 않고 까닭을 알린다 (창의 [적용]으로 그 값 그대로 넣을 수 있다)
   */
  async function applyEventFolded(changes: EventChanges, at: Rat) {
    const before = history?.song;
    if (!before) return;
    const commands = eventCommands(before, changes, at, eventInfo?.markerId);
    const label = t("ui.tempoFoldLabel");
    const r = tryFold(() => {
      const next = commands.reduce((s, c) => c.apply(s), before);
      const piece = normalizeTempo(next.tempo).filter((x) => cmp(x.at, at) <= 0).at(-1)?.at ?? rat(0);
      return foldTempoRangeResult(next, profile.tempo, [piece]);
    });
    if (!r || r.failed.length > 0 || r.folded.length === 0) {
      const reason = r ? (r.failed.length > 0 ? foldFailedText(before, r, profile.tempo, profile.length.max, t) : t("ui.outputTempoConvertNothing")) : t("ui.rangeEdit");
      error = t("ui.tempoFoldNot", { reason });
      return;
    }
    const why = await commitFolded(before, r.song, label);
    if (why === undefined) flash(foldDoneText(before, r, t));
    else if (why) error = t("ui.tempoFoldNot", { reason: why });
  }
  // 작업 메모: 넣기·고치기 창(가운데 모달, 글 칸이 캔버스 옆에 붙지 않게)과 목록 패널(띄워 두기).
  // 메모는 마커(kind "memo")라 이벤트 줄에서 끌어 옮기고 고른 뒤 지우는 것은 마커와 같다
  let memoEdit = $state<{ id?: string; at: Rat; end?: Rat } | undefined>(undefined);
  let memoPanelOpen = $state(false);
  /** 작업 메모 넣기 창: 반복 구간이 있으면 그 범위 메모, 없으면 편집 커서(타브는 타브 커서) 자리 */
  function openMemoAdd(): boolean {
    if (!song) return false;
    const range = loopRat();
    const at = range?.[0] ?? placeOrStart(placeForCommand());
    // 메모 줄이 있으면 메모는 거기 보이므로 이벤트 줄을 켜지 않는다
    if (!showEvents && !memoRowShown) showEvents = true;
    memoEdit = range ? { at, end: range[1] } : { at };
    return true;
  }
  /** 인쇄 줄바꿈 (실험실 scorePrint): 자리 at이 든 마디에 넣거나 지운다. 세 보기 명령과 마디 메뉴, 인쇄 창이 같이 쓴다 */
  function putPrintBreak(at: Rat, kind: PrintBreak | undefined): boolean {
    if (!labs.on || !song || rollRecording) return false;
    const [from, to] = barBounds(song.timeSig, barAt(song.timeSig, at));
    const bar = barAt(song.timeSig, from);
    if (kind && cmp(from, rat(0)) <= 0) {
      refuse(t("ui.printBreakFirst"));
      return true;
    }
    const name = t(kind === "page" ? "ui.printBreakPage" : "ui.printBreakLine");
    const next = runIfChanged(setPrintBreak(from, to, kind, name, t(kind ? `cmd.event.${kind === "page" ? "printPage" : "printLine"}` : "cmd.event.printClear")));
    if (!kind && !next) refuse(t("ui.printBreakNone", { bar }));
    else flash(kind ? t("ui.printBreakAdded", { bar, name }) : t("ui.printBreakRemoved", { bar }));
    return true;
  }
  const PRINT_BREAK_KIND = { printLine: "line", printPage: "page", printClear: undefined } as const;
  type PrintBreakItem = keyof typeof PRINT_BREAK_KIND;
  const printBreakItem = (id: PrintBreakItem): MenuAction => ({ label: t(`cmd.event.${id}`), title: t("ui.printBreaksHelp"), hint: keyOf(`event.${id}`), disabled: !song || rollRecording, run: () => run(`event.${id}`) });
  /** 메모 줄 빈 곳을 두 번 누르거나(터치는 길게) 오른쪽 클릭: 그 자리에 메모 넣기 창 */
  function openMemoAt(at: Rat) {
    if (!song) return;
    memoEdit = { at };
  }
  // 실험실 메모 줄: 마디 번호 줄 위에 작업 메모만 보이는 줄 (실험실 메뉴, 처음 값 켬, 끄고 켠 것은 기억). 실험실을 끄면 지금처럼 이벤트 줄에
  const MEMO_ROW_KEY = "mmlce.memoRow";
  let memoRowPref = $state(loadStored(MEMO_ROW_KEY, (raw) => raw !== "0"));
  $effect(() => {
    saveStored(MEMO_ROW_KEY, memoRowPref ? "1" : "0");
  });
  const memoRowShown = $derived(memoRowPref);
  function openMemoEdit(id: string) {
    const m = song?.markers.find((x) => x.id === id && x.kind === "memo");
    const print = m && printBreakOf(m);
    if (m && print) {
      // 인쇄 줄바꿈은 글이 없다: 그 자리로 가고 지우는 곳을 알린다
      setCursor(m.at);
      flash(t("ui.printBreakHint", { bar: barAt(song!.timeSig, m.at), name: t(print === "page" ? "ui.printBreakPage" : "ui.printBreakLine") }));
      return;
    }
    if (m) memoEdit = { id, at: m.at, ...(m.end ? { end: m.end } : {}) };
  }
  const memoEditing = $derived(memoEdit?.id && song ? song.markers.find((m) => m.id === memoEdit?.id && m.kind === "memo") : undefined);
  function applyMemo(text: string, done: boolean) {
    const e = memoEdit;
    const m = memoEditing;
    // 막히면 창을 열어 둔다 (쓴 글을 잃지 않게)
    if (m && memoLocked(m.id)) return;
    memoEdit = undefined;
    if (!e) return;
    // 주석에서 온 트랙 메모: 글만 고친다 (글 속 주석은 기록의 다듬기가 메모대로 다시 적는다)
    if (m?.trackId !== undefined) {
      runIfChanged(setTrackMemoText(m.id, text, done, t("ui.memoEdit")));
      return;
    }
    // 고칠 때 자리는 지금 메모 자리 그대로 (창에서는 자리를 바꾸지 않는다)
    runIfChanged(setMemo(m?.id, { at: m?.at ?? e.at, end: m ? m.end : e.end, text, done }, t(m ? "ui.memoEdit" : "ui.memoAdd")));
  }
  /** 쓰는 중인(닫히지 않은) 주석이 있는 트랙의 주석 메모는 고치지 않고 알린다 */
  function memoLocked(id: string): boolean {
    if (!history || !commentMemoLocked(history.song, id)) return false;
    flash(t("ui.memoCommentOpen"));
    return true;
  }
  function removeMemo(id: string) {
    if (memoLocked(id)) return;
    memoEdit = undefined;
    runIfChanged(removeMarker(id, t("ui.memoRemove")));
  }
  function memoToMarker(id: string) {
    memoEdit = undefined;
    runIfChanged(setMarkerMemo(id, false, t("ui.memoToMarker")));
  }

  function moveEvent(label: EventLabel, to: Rat) {
    if (!history) return;
    if (label.kind === "tempo") runIfChanged(moveTempo(label.at, to, t("ui.tempoMove")));
    else if (label.kind === "marker" && label.id) {
      // 주석에서 온 트랙 메모는 끌어 옮기지 않는다 (자리는 글 속 주석 자리를 따른다. MML 칸에서 주석을 옮긴다)
      if (history.song.markers.some((m) => m.id === label.id && m.trackId !== undefined)) flash(t("ui.memoCommentNoMove"));
      else runIfChanged(moveMarker(label.id, to, t("ui.markerMove")));
    } else if (label.kind === "key") runIfChanged(moveKey(label.at, to, t("ui.keyMove")));
  }

  // 원곡에 템포 맞추기: 템포를 짐작하지 않고 사람이 정한 자리를 곡 템포로 옮긴다
  const fine = (time: number) => rat(Math.round(time * 3840), 3840);

  /** 파형 띠 마디선 끌기 방식: 앞에서부터(앞 템포 자리부터 이 마디선까지, 뒤는 밀린다) · 양옆 마디만. 기억한다 */
  const BAR_DRAG_KEY = "mmlce.barDragMode";
  let barDragMode = $state<BarDragMode>(loadStored(BAR_DRAG_KEY, (raw) => (raw === "pair" ? "pair" : "chain")));
  function setBarDragMode(mode: BarDragMode) {
    barDragMode = mode;
    saveStored(BAR_DRAG_KEY, mode);
  }
  /** 원곡 고정: 켜면 파형 띠를 끌어도 원곡이 움직이지 않고, 어긋남 칸·단추도 잠근다. 기억한다 */
  const REFERENCE_LOCK_KEY = "mmlce.referenceLock";
  let referenceLock = $state(loadStored(REFERENCE_LOCK_KEY, (raw) => raw === "1"));
  function setReferenceLock(on: boolean) {
    referenceLock = on;
    saveStored(REFERENCE_LOCK_KEY, on ? "1" : "0");
  }
  /** 파형 띠 끌기로 원곡 어긋남 바꾸기 (원곡 고정이면 없음: 누르면 그 자리로 가기만 한다) */
  const waveOffsetDrag = $derived(referenceLock ? undefined : (sec: number) => setReferenceOffset(Math.round(sec * 1000)));
  function barPlan(s: Song, bar: Rat, to: number) {
    const target = positionToSeconds(s.tempo, fine(to));
    return barDragMode === "pair" ? pairBarTempo(s.tempo, s.timeSig, bar, target) : alignBarTempo(s.tempo, bar, target);
  }

  /** 파형 띠에서 마디선 bar를 끌어 놓은 자리(to, 지금 템포로 잰 온음표)에 그 마디가 오게 템포를 바꾼다 */
  async function alignBar(bar: Rat, to: number) {
    if (!history) return;
    const s = history.song;
    const plan = barPlan(s, bar, to);
    if (!plan) return;
    const label = t(barDragMode === "pair" ? "ui.tempoAlignPair" : "ui.tempoAlign");
    // 실험실: 범위 밖 템포가 나오면 그 조각 음 길이를 2배(또는 반)로 바꿔 범위 안 템포로 넣는다. 못 풀면 지금처럼 그 값 그대로 넣고 알린다
    if (tempoFoldOn() && planOutOfRange(plan, profile.tempo)) {
      const r = tryFold(() => foldPlan(s, plan, profile.tempo));
      if (r && r.failed.length === 0 && r.folded.length > 0) {
        const why = await commitFolded(s, r.song, label);
        if (why === undefined) return flash(foldDoneText(s, r, t));
        if (why === "") return;
        flash(t("ui.tempoFoldNot", { reason: why }));
      } else flash(t("ui.tempoFoldNot", { reason: r ? foldFailedText(s, r, profile.tempo, profile.length.max, t) : t("ui.rangeEdit") }));
    }
    runIfChanged(setTempos(plan.set, plan.remove, label));
  }
  /** 마디선을 끄는 동안 보여 줄 템포: 양옆 마디만이면 두 마디, 앞에서부터면 앞 구간. 못 끄는 자리면 × */
  function barDragText(bar: number, to: number): string {
    const s = history?.song;
    if (!s) return "×";
    const at = rat(Math.round(bar * 3840), 3840);
    const target = positionToSeconds(s.tempo, fine(to));
    if (barDragMode === "pair") {
      const plan = pairBarTempo(s.tempo, s.timeSig, at, target);
      return plan ? `${bpmText(plan.bpms[0])} | ${bpmText(plan.bpms[1])}` : "×";
    }
    const plan = alignBarTempo(s.tempo, at, target);
    return plan ? bpmText(plan.set[0]?.bpm) : "×";
  }
  /** 끄는 동안 보일 템포. 실험실 범위 밖 템포 풀기를 켰고 범위 밖이면 풀어 넣을 값을 함께 (t300→t150) */
  function bpmText(bpm: number | undefined): string {
    if (bpm === undefined) return "t";
    const offer = tempoFoldOn() ? foldOffer(bpm, profile.tempo) : undefined;
    return offer?.to !== undefined ? `t${bpm}→t${offer.to}` : `t${bpm}`;
  }

  /**
   * 탭 템포: 재생 중 마디 첫 박마다 누른 곡 시각(초). 멈추면 마디마다 템포로 넣는다.
   * 한 번 재생하는 동안 찍은 것이 한 묶음이다. 그 재생에 쓴 템포 지도를 같이 둔다 (곡 시각 → 자리를 그 템포로 잰다).
   * anchor: 이어 찍기로 고른 마디 (첫 탭을 가장 가까운 마디 대신 이 자리로 잡는다)
   */
  type TapSession = { run: number; tempo: readonly TempoEvent[]; times: readonly number[]; anchor?: Rat | undefined };
  let tapOpen = $state(false);
  let tapSession = $state.raw<TapSession | undefined>(undefined);
  const tapCount = $derived(tapSession?.times.length ?? 0);
  let tapResult = $state("");
  /** 이어 찍기: 고른 마디와, 그보다 이른 탭(앞 마디 박)을 버릴 곡 시각. run은 그 재생 번호 */
  let tapAnchor = $state.raw<{ run: number; at: Rat; early: number } | undefined>(undefined);
  /** 이어 찍을 마디 번호 (넣은 뒤에는 마지막 탭 마디로) */
  let tapResumeBar = $state(1);
  /** 넣은 뒤 다시 볼 것: 간격이 튀는 자리, 파형 시작점 맞추기 제안 (누르기 전에는 고치지 않는다) */
  let tapReview = $state.raw<TapReview | undefined>(undefined);
  /** 탭 단위 (마디마다·박마다). 기억한다 */
  const TAP_UNIT_KEY = "mmlce.tapUnit";
  let tapUnit = $state<TapUnit>(loadStored(TAP_UNIT_KEY, (raw) => (raw === "beat" ? "beat" : "bar")));
  function setTapUnit(unit: TapUnit) {
    tapUnit = unit;
    clearTaps();
    saveStored(TAP_UNIT_KEY, unit);
  }
  /** 비슷한 탭 템포 합치기 세기 (0 끔 · 1 약하게 · 2 보통 · 3 강하게): 합쳐도 탭 자리가 이만큼(초) 안이면 합친다. 기억한다 */
  const TAP_SLACK = [0, 0.03, 0.06, 0.1] as const;
  const TAP_MERGE_KEY = "mmlce.tapMerge";
  let tapMerge = $state(loadStored(TAP_MERGE_KEY, (raw) => (raw !== null && [0, 1, 2, 3].includes(Number(raw)) ? Number(raw) : 2)));
  function setTapMerge(n: number) {
    tapMerge = n;
    saveStored(TAP_MERGE_KEY, String(n));
  }
  /** 튀는 탭 표시 기준 (앞뒤 간격과 다른 비율, 0 끔). 기억한다 */
  const TAP_FLAG = [0, 0.1, 0.2, 0.35] as const;
  const TAP_FLAG_KEY = "mmlce.tapFlag";
  let tapFlag = $state(loadStored(TAP_FLAG_KEY, (raw) => (raw !== null && [0, 1, 2, 3].includes(Number(raw)) ? Number(raw) : 2)));
  function setTapFlag(n: number) {
    tapFlag = n;
    saveStored(TAP_FLAG_KEY, String(n));
  }
  /** 파형 시작점 맞추기 창 (초, 0 끔 = 기본). 기억한다 */
  const TAP_SNAP = [0, 0.03, 0.06] as const;
  const TAP_SNAP_KEY = "mmlce.tapSnap";
  let tapSnap = $state(loadStored(TAP_SNAP_KEY, (raw) => (raw !== null && [0, 1, 2].includes(Number(raw)) ? Number(raw) : 0)));
  function setTapSnap(n: number) {
    tapSnap = n;
    saveStored(TAP_SNAP_KEY, String(n));
  }
  /**
   * 탭 재생 속도 (1 = 원래). 빠른 곡은 느리게 틀어 찍는다. 탭 줄이 열려 있을 때만 쓰고, 닫으면 일반 재생 속도(재생 단추 옆 메뉴)로 돌아간다.
   * 탭 시각은 곡 시간으로 재므로 찍은 간격은 따로 바꾸지 않아도 원래 빠르기의 템포가 된다. 기억한다
   */
  const TAP_SPEED = [1, 0.85, 0.75, 0.6, 0.5] as const;
  const TAP_SPEED_KEY = "mmlce.tapSpeed";
  let tapSpeed = $state(loadStored(TAP_SPEED_KEY, (raw) => (raw !== null && [0, 1, 2, 3, 4].includes(Number(raw)) ? Number(raw) : 0)));
  const playRate = $derived(tapOpen ? (TAP_SPEED[tapSpeed] ?? 1) : playPrefs.speed);
  function setTapSpeed(n: number) {
    tapSpeed = n;
    saveStored(TAP_SPEED_KEY, String(n));
    void respeed();
  }
  /** 일반 재생 속도 (재생 단추 옆 메뉴). 탭 줄이 열려 있으면 탭 줄 속도가 먼저다 */
  function changePlaySpeed(speed: number) {
    setPlaySpeed(speed);
    void respeed();
  }
  /**
   * 재생 중에 속도가 바뀌면(속도를 고르거나 탭 줄을 열고 닫으면) 찍은 것을 먼저 넣고 지금 자리부터 새 속도로 다시 재생한다.
   * 자리는 곡 시각(초)으로 잡아 두었다가 탭을 넣은 뒤의 템포 지도로 잰다 (원곡이 건너뛰지 않게). 반복 구간이면 그 안에서 이어 간다.
   * 아직 준비 중인 재생은 같은 요청을 새 속도로 다시 한다
   */
  async function respeed() {
    // 곡에 다 들어간 뒤에 속도와 자리를 읽는다 (잠근 트랙을 물으면 그동안에도 재생은 이어진다)
    if (tapSession && playback.now() !== undefined && playback.rate !== playRate) await finishTap();
    const rate = untrack(() => playRate);
    if (!playback.playing) {
      const p = playback.pending;
      if (p && p.rate !== rate) void playback.play(p.song, p.start, p.loop, rate, undefined, p.options);
      return;
    }
    const seconds = playback.now();
    if (playback.rate === rate || seconds === undefined) return;
    const s = history?.song;
    if (!s) return;
    void playback.play(s, secondsToWhole(s.tempo, seconds), loop, rate, seconds);
  }
  /** 탭 줄을 닫을 때 아직 넣지 않은 탭 (0 버리기 = 기본 · 1 물어보기 · 2 넣기). 잘못 찍었을 수도 있어 기본은 버린다. 기억한다 */
  const TAP_CLOSE_KEY = "mmlce.tapClose";
  let tapClose = $state(loadStored(TAP_CLOSE_KEY, (raw) => (raw !== null && [0, 1, 2].includes(Number(raw)) ? Number(raw) : 0)));
  function setTapClose(n: number) {
    tapClose = n;
    saveStored(TAP_CLOSE_KEY, String(n));
  }
  function clearTaps() {
    tapSession = undefined;
    tapAnchor = undefined;
  }
  function tap(): boolean {
    if (!tapOpen) return false;
    const now = playback.now();
    if (now === undefined) return true;
    let current = tapSession;
    // 자리를 옮겨 다시 재생했거나 반복 구간이 처음으로 돌아가면, 그때까지 찍은 것을 먼저 넣고 새로 찍는다
    if (current && (current.run !== playback.runs || now <= current.times.at(-1)!)) {
      void finishTap();
      current = undefined;
    }
    if (current) tapSession = { ...current, times: [...current.times, now] };
    else {
      const anchor = tapAnchor?.run === playback.runs ? tapAnchor : undefined;
      // 이어 찍기: 고른 마디보다 반 마디 넘게 이른 탭(앞 마디 박)은 세지 않는다
      if (anchor && now < anchor.early) return true;
      tapAnchor = undefined;
      tapSession = { run: playback.runs, tempo: playback.tempo, times: [now], anchor: anchor?.at };
    }
    tapResult = "";
    tapReview = undefined;
    return true;
  }
  /** 이어 찍기: 고른 마디 한 마디 앞부터 재생하고, 그 마디 첫 박을 첫 탭으로 잡는다. 앞에서 넣은 템포는 그대로 */
  async function resumeTap(bar: number) {
    if (!song || packs.length === 0 || !(bar >= 1)) return;
    if (tapSession) await finishTap();
    const s = history?.song;
    if (!s) return;
    const at = barStart(s.timeSig, bar);
    const from = previousBar(s.timeSig, at);
    tapResumeBar = Math.floor(bar);
    tapResult = "";
    tapReview = undefined;
    await playback.play(s, toFloat(from), undefined, playRate);
    if (!playback.playing) return;
    const atSeconds = positionToSeconds(s.tempo, at);
    tapAnchor = { run: playback.runs, at, early: atSeconds - (atSeconds - positionToSeconds(s.tempo, from)) / 2 };
  }
  /** 찍은 것을 곡에 넣는다. 이어서 바뀐 곡을 쓰는 곳(다시 재생하기 등)은 끝날 때까지 기다린다 */
  async function finishTap() {
    const s = history?.song;
    const session = tapSession;
    tapSession = undefined;
    if (!s || !session || session.times.length < 2) return;
    const list = session.times;
    const unit = tapUnit;
    const at = fine(secondsToWhole(session.tempo, list[0]!));
    const first = session.anchor ?? (unit === "bar" ? nearestBar(s.timeSig, at) : nearestBeat(s.timeSig, at));
    const last = await placeTaps(s, list, first, unit, t("ui.tapTempo"), (o) => {
      tapResult = o.result;
      tapReview = o.review;
    });
    if (last) tapResumeBar = barBeatAt(s.timeSig, last).bar;
  }
  type TapShow = (o: { result: string; review: TapReview | undefined }) => void;
  /**
   * 탭 시각(곡 초, 간격만 쓴다)을 first부터 마디·박마다 템포로 넣는다 (실행 취소 한 칸).
   * 결과 문구와 다시 볼 것(튀는 자리·파형 맞추기)은 show로 넘기고, 마지막 탭 자리를 돌려준다. 못 넣으면 undefined.
   * 잠근 트랙을 길이로 풀 때는 묻고 기다린다. 이어서 바뀐 곡을 쓰는 곳은 이 약속이 끝난 뒤에 곡을 읽는다
   */
  async function placeTaps(s: Song, list: readonly number[], first: Rat, unit: TapUnit, label: string, show: TapShow): Promise<Rat | undefined> {
    const slack = TAP_SLACK[tapMerge] ?? 0;
    // 게임 템포 범위 밖 마디는 끝값으로 넣고 그 자리만 알린다 (전에는 하나라도 있으면 통째로 넣지 않아 다시 찍어야 했다)
    const plan = tapTempos(s.tempo, s.timeSig, first, list, { slack, unit, range: profile.tempo });
    if (!plan) {
      show({ result: t("ui.tapFailed"), review: undefined });
      return undefined;
    }
    // 실험실: 범위 밖 마디는 끝값 대신 그 마디 음 길이를 2배(또는 반)로 바꿔 범위 안 템포로 넣는다 (못 풀면 지금처럼 끝값)
    const tap = tempoFoldOn() && (plan.clamped?.length ?? 0) > 0 ? await foldTaps(s, s, first, list, unit, slack, label) : undefined;
    // 묻는 동안 곡이 바뀌었으면(MIDI 건반 등) 끝값으로도 넣지 않는다: 계획이 옛 곡의 것이다
    if (!tap?.folded && history?.song !== s) {
      show({ result: t("ui.askSongMoved"), review: undefined });
      return undefined;
    }
    const folded = tap?.folded;
    const done = folded ? true : runIfChanged(setTempos(plan.set, plan.remove, label));
    // 길이로 풀었으면 뒤 자리가 밀린다: 알릴 자리는 바꾼 곡 자리로
    const move = folded ? folded.move : (at: Rat) => at;
    const now = folded ? (history?.song ?? s) : s;
    // 파형 맞추기 제안은 지금 곡에만 쓴다 (그 뒤 다른 편집·다른 곡이면 옛 탭 시각으로 템포를 덮지 않는다)
    const base = history?.song;
    const where = barBeatAt(s.timeSig, first);
    const result =
      (done
        ? t(unit === "bar" ? "ui.tapDone" : "ui.tapDoneBeats", { bar: where.bar, beat: where.beat, n: list.length - 1, undo: keyOf("edit.undo") ?? "" })
        : t("ui.tapSame")) + (folded ? " " + foldDoneText(s, folded, t) : clampedNote(plan) + (tap?.note ? " " + tap.note : ""));
    const marks = tapMarks(s.timeSig, first, list.length, unit);
    // 간격이 튀는 자리는 알려만 준다 (고치지 않는다). 범위 밖이라 끝값으로 넣은 자리를 앞에 둔다
    const flags = [
      ...(folded ? [] : clampedFlags(s, plan, unit)),
      ...offIntervals(list, marks, TAP_FLAG[tapFlag] ?? 0)
        .filter((i) => !plan.clamped?.some((c) => cmp(c.at, marks[i]!) === 0))
        .map((i) => {
          const at = move(marks[i]!);
          const w = barBeatAt(now.timeSig, at);
          return { at: toFloat(at), label: unit === "bar" ? t("ui.tapFlagBar", { bar: w.bar }) : t("ui.tapFlagBeat", { bar: w.bar, beat: w.beat }) };
        }),
    ];
    // 파형 시작점 맞추기: 악보에 그 박 첫 음이 있는 탭만, 맞출지 물어본다
    let snap: TapReview["snap"];
    const window = TAP_SNAP[tapSnap] ?? 0;
    if (window > 0 && reference && referencePeaks) {
      const peaks = referencePeaks;
      const offset = reference.offsetMs / 1000;
      const attacks = attackStarts(s.tracks.filter((tr) => !tr.mute));
      const r = snapTaps(list, marks, attacks, (time) => {
        const o = onsetNear(peaks, time + offset, window);
        return o === undefined ? undefined : o - offset;
      });
      if (r.moved.length > 0) {
        const ms = Math.round((r.moved.reduce((sum, m) => sum + Math.abs(m.shift), 0) / r.moved.length) * 1000);
        const offer = boundToSong(
          base,
          () => applySnap(s, first, r.times, slack, unit, r.moved.length, flags, show),
          () => show({ result: t("ui.tapSnapStale"), review: flags.length > 0 ? { flags } : undefined }),
        );
        snap = { count: r.moved.length, ms, apply: () => offer(history?.song) };
      } else snap = { count: 0, ms: 0, apply: () => {} };
    }
    show({ result, review: flags.length > 0 || snap ? { flags, snap } : undefined });
    return move(marks.at(-1)!);
  }
  /**
   * 실험실 범위 밖 템포를 길이로 풀기: 탭을 넣기 전 곡(base)에 끝값으로 막지 않은 탭 계획을 넣고 범위 밖 마디를 음 길이로 풀어,
   * 지금 곡(now) 위에 곡째 실행 취소 한 칸으로 넣는다. 넣었으면 folded. 못 풀었거나 넣지 못했으면 곡은 그대로이고
   * note에 까닭 (부르는 쪽이 끝값 계획으로 넣는다)
   */
  async function foldTaps(base: Song, now: Song, first: Rat, times: readonly number[], unit: TapUnit, slack: number, label: string): Promise<{ folded?: TempoFoldResult; note: string }> {
    const raw = tapTempos(base.tempo, base.timeSig, first, times, { slack, unit });
    const r = raw && tryFold(() => foldPlan(base, raw, profile.tempo));
    if (!r) return { note: t("ui.tempoFoldFallback", { reason: t("ui.rangeEdit") }) };
    if (r.failed.length > 0) return { note: t("ui.tempoFoldFallback", { reason: foldFailedText(base, r, profile.tempo, profile.length.max, t) }) };
    if (r.folded.length === 0) return { note: "" };
    const why = await commitFolded(now, r.song, label);
    if (why === undefined) return { folded: r, note: "" };
    return { note: why ? t("ui.tempoFoldFallback", { reason: why }) : "" };
  }
  /** 범위 밖이라 끝값으로 넣은 자리 안내 (없으면 빈 글) */
  function clampedNote(plan: TempoPlan): string {
    const n = plan.clamped?.length ?? 0;
    return n > 0 ? " " + t("ui.tapClamped", { n, min: profile.tempo.min, max: profile.tempo.max }) : "";
  }
  /** 범위 밖이라 끝값으로 넣은 자리로 가는 단추 (계산한 템포를 같이 보여 준다) */
  function clampedFlags(s: Song, plan: TempoPlan, unit: TapUnit): TapReview["flags"] {
    return (plan.clamped ?? []).map((c) => {
      const w = barBeatAt(s.timeSig, c.at);
      const where = unit === "bar" ? t("ui.tapFlagBar", { bar: w.bar }) : t("ui.tapFlagBeat", { bar: w.bar, beat: w.beat });
      return { at: toFloat(c.at), label: `${where} (t${c.bpm})` };
    });
  }
  /**
   * 파형 시작점에 맞춘 탭 시각으로 다시 넣는다 (실행 취소 한 칸). base는 탭을 넣기 전 곡.
   * 실험실 범위 밖 템포 풀기를 켰으면 base에서 다시 계산해 곡째 넣는다 (탭을 길이로 풀었으면 지금 곡은 자리가 달라 지금 곡에 다시 넣을 수 없다)
   */
  async function applySnap(base: Song, first: Rat, times: readonly number[], slack: number, unit: TapUnit, count: number, flags: TapReview["flags"], show: TapShow) {
    const s = history?.song;
    if (!s) return;
    const label = t("ui.tapSnapLabel");
    if (tempoFoldOn()) {
      const plan = tapTempos(base.tempo, base.timeSig, first, times, { slack, unit, range: profile.tempo });
      const tap = plan && (plan.clamped?.length ?? 0) > 0 ? await foldTaps(base, s, first, times, unit, slack, label) : undefined;
      // 묻는 동안 곡이 바뀌었으면 그만둔다: 옛 곡으로 만든 것을 곡째 넣으면 그사이 넣은 음이 사라진다
      const moved = () => show({ result: t("ui.askSongMoved"), review: undefined });
      if (!tap?.folded && history?.song !== s) return moved();
      let done = !!tap?.folded;
      if (plan && !tap?.folded) {
        const next = setTempos(plan.set, plan.remove).apply(base);
        done = next !== s && (await commitFolded(s, next, label)) === undefined;
        if (!done && history?.song !== s) return moved();
      }
      const tail = tap?.folded ? " " + foldDoneText(base, tap.folded, t) : (plan ? clampedNote(plan) : "") + (tap?.note ? " " + tap.note : "");
      // 탭을 넣은 뒤 알린 자리는 길이로 풀기 전후 자리가 달라질 수 있어 다시 보이지 않는다 (끝값 자리만)
      const all = plan && !tap?.folded ? clampedFlags(base, plan, unit) : [];
      show({ result: (done ? t("ui.tapSnapDone", { n: count, undo: keyOf("edit.undo") ?? "" }) : t("ui.tapSame")) + tail, review: all.length > 0 ? { flags: all } : undefined });
      return;
    }
    const plan = tapTempos(s.tempo, s.timeSig, first, times, { slack, unit, range: profile.tempo });
    const done = plan ? runIfChanged(setTempos(plan.set, plan.remove, label)) : false;
    const all = plan ? [...clampedFlags(s, plan, unit), ...flags.filter((f) => !plan.clamped?.some((c) => Math.abs(toFloat(c.at) - f.at) < 1e-9))] : flags;
    show({ result: (done ? t("ui.tapSnapDone", { n: count, undo: keyOf("edit.undo") ?? "" }) : t("ui.tapSame")) + (plan ? clampedNote(plan) : ""), review: all.length > 0 ? { flags: all } : undefined });
  }
  // 멈추면(끝까지 갔거나 정지·일시정지) 찍은 것을 넣는다
  $effect(() => {
    if (!playing && tapSession) untrack(() => void finishTap());
  });
  async function toggleTap() {
    tapEntry.close();
    // 닫을 때 넣지 않은 탭(2개 이상)은 설정대로 넣거나 버린다
    if (tapOpen && tapSession && tapSession.times.length >= 2 && tapClose !== 0) {
      const put = tapClose === 2 || (await ask({ title: t("ui.askTapClose", { n: tapSession.times.length }), body: t("ui.askTapCloseBody"), action: t("ui.askTapClosePut"), other: t("ui.askTapCloseDrop") }));
      // Esc: 닫지 않고 이어서 찍는다
      if (put === undefined) return;
      if (put) await finishTap();
    }
    tapOpen = !tapOpen;
    clearTaps();
    tapResult = "";
    tapReview = undefined;
    void respeed();
  }

  // 실험실 영상 마디 넘김: 배경 영상에서 마디 상자가 옮겨진 시각을 찾아 마디 단위 탭으로 넣는다
  let videoBarsOpen = $state(false);
  /** 찾는 중: 읽은 비율과 그만두기 */
  let videoBarsScan = $state.raw<{ share: number; abort: AbortController } | undefined>(undefined);
  /** 찾은 마디 시작 (영상 초)과 그 영상 */
  let videoBarsFound = $state.raw<{ url: string; times: readonly number[]; complete: boolean } | undefined>(undefined);
  let videoBarsFirst = $state(1);
  let videoBarsResult = $state("");
  let videoBarsReview = $state.raw<TapReview | undefined>(undefined);
  const VIDEO_BARS_SPEEDS = [1, 2] as const;
  const VIDEO_BARS_SPEED_KEY = "mmlce.videoBarsSpeed";
  let videoBarsSpeed = $state(loadStored(VIDEO_BARS_SPEED_KEY, (raw) => (raw === "1" ? 1 : 0)));
  function setVideoBarsSpeed(n: number) {
    videoBarsSpeed = n;
    saveStored(VIDEO_BARS_SPEED_KEY, String(n));
  }
  function toggleVideoBars() {
    if (videoBarsOpen) return closeVideoBars();
    videoBarsOpen = true;
    videoBarsResult = "";
    videoBarsReview = undefined;
  }
  function closeVideoBars() {
    videoBarsScan?.abort.abort();
    videoBarsScan = undefined;
    videoBarsOpen = false;
  }
  $effect(() => {
    if (!labs.on && videoBarsOpen) untrack(closeVideoBars);
  });
  // 배경 영상을 빼거나 바꾸면 찾던 것을 그만두고 찾은 것도 버린다
  $effect(() => {
    const url = video?.url;
    untrack(() => {
      if (videoBarsFound && videoBarsFound.url !== url) videoBarsFound = undefined;
      if (videoBarsScan && !url) {
        videoBarsScan.abort.abort();
        videoBarsScan = undefined;
      }
    });
  });
  async function startVideoBars() {
    if (!video || videoBarsScan) return;
    const url = video.url;
    const abort = new AbortController();
    videoBarsScan = { share: 0, abort };
    videoBarsFound = undefined;
    videoBarsResult = "";
    videoBarsReview = undefined;
    try {
      const r = await scanVideo(url, {
        rate: VIDEO_BARS_SPEEDS[videoBarsSpeed] ?? 1,
        signal: abort.signal,
        onprogress: (share) => {
          if (videoBarsScan?.abort === abort) videoBarsScan = { share, abort };
        },
      });
      if (videoBarsScan?.abort !== abort || video?.url !== url) return;
      const times = pickBarStarts(r.samples, r.pixels);
      videoBarsFound = { url, times, complete: r.complete };
      // 첫 마디 번호: 지금 템포와 영상 어긋남으로 첫 변화가 오는 가장 가까운 마디 (직접 고칠 수 있다)
      const s = history?.song;
      if (s && times.length > 0) videoBarsFirst = barBeatAt(s.timeSig, nearestBar(s.timeSig, fine(secondsToWhole(s.tempo, Math.max(0, times[0]! - video.offset))))).bar;
    } catch {
      if (videoBarsScan?.abort === abort) videoBarsResult = t("ui.videoBarsFailed");
    } finally {
      if (videoBarsScan?.abort === abort) videoBarsScan = undefined;
    }
  }
  function applyVideoBars(bar: number) {
    const s = history?.song;
    const found = videoBarsFound;
    if (!s || !video || !found || found.times.length < 2 || !(bar >= 1)) return;
    // 영상 초 → 곡 초 (간격만 쓰지만 파형 맞추기는 곡 초로 원곡을 찾는다)
    const offset = video.offset;
    void placeTaps(s, found.times.map((time) => time - offset), barStart(s.timeSig, Math.floor(bar)), "bar", t("ui.labVideoBars"), (o) => {
      videoBarsResult = o.result;
      videoBarsReview = o.review;
    });
  }

  /** 이벤트 줄에서 누른 라벨: 휠로 템포 바꾸기, Del로 지우기 */
  let pickedEvent = $state.raw<EventRef | undefined>(undefined);
  /** 잇달아 굴린 휠 템포는 실행 취소 한 칸으로 묶는다 */
  let tempoWheel: { at: Rat; after: Song; time: number } | undefined;
  function wheelTempo(at: Rat, step: number) {
    if (!history || picking) return;
    const merge = tempoWheel && cmp(tempoWheel.at, at) === 0 && tempoWheel.after === history.song && performance.now() - tempoWheel.time < 1500;
    const { min, max } = profile.tempo;
    const bpm = Math.min(max, Math.max(min, bpmAt(history.song.tempo, at) + step));
    if (bpm === bpmAt(history.song.tempo, at)) return;
    if (merge) history.undo();
    const next = commit(setTempoAt(at, bpm, t("ui.tempoLabel")));
    if (!next) return;
    tempoWheel = { at, after: next, time: performance.now() };
  }
  /** 템포 한꺼번에 지우기: 반복 구간이 있으면 그 안, 없으면 곡 처음 템포를 뺀 전부 (실행 취소 한 칸) */
  const tempoClearTargets = $derived.by(() => {
    if (!song) return [];
    return song.tempo
      .map((e) => e.at)
      .filter((at) => cmp(at, rat(0)) > 0 && (!loop || (toFloat(at) >= loop[0] - 1e-9 && toFloat(at) < loop[1] - 1e-9)));
  });
  /** 글에 곡 템포가 다 적혀 있지 않은 악보(연주자) 수. 게임은 악보마다 템포를 따로 읽는다 */
  const tempoMissing = $derived(song ? scoresMissingTempo(song).length : 0);
  function clearTempos() {
    if (tempoClearTargets.length === 0) return;
    runIfChanged(setTempos([], tempoClearTargets, t("ui.tempoClear")));
  }

  /**
   * 템포 한꺼번에 바꾸기: 곡 전체 · 선택 마디(반복 구간이 걸친 마디) · 반복 구간 그대로 · 적은 마디 (실행 취소 한 칸).
   * 고른 마디 밖 빠르기는 그대로다 (구간 처음에 바꾼 템포, 끝에 원래 템포)
   */
  let tempoChangeOpen = $state(false);
  /** 창에 보일 반복 구간: 걸친 마디, 마디선에 맞지 않으면 그 구간 마디:박 표시 */
  const tempoChangeLoop = $derived.by(() => {
    const s = song;
    const r = loopRat();
    if (!s || !r) return undefined;
    const [from, to] = r;
    const bars = barsOfRange(s.timeSig, from, to);
    const aligned = eq(measureStart(s.timeSig, from), from) && eq(measureStart(s.timeSig, to), to);
    const where = (at: Rat) => {
      const { bar, beat } = barBeatAt(s.timeSig, at);
      return `${bar}:${Number.isInteger(beat) ? beat : beat.toFixed(2)}`;
    };
    return { bars, range: aligned ? undefined : `${where(from)} ~ ${where(to)}` };
  });
  /** 고른 자리를 템포 구간 [from, to)로. 곡 끝 뒤 마디만 적었으면 빈 목록 */
  function tempoSpansOf(s: Song, target: TempoTarget): TempoSpan[] {
    if (target.kind === "all") return [[rat(0), undefined]];
    if (target.kind === "loop") {
      const r = loopRat();
      return r ? [[r[0], r[1]]] : [];
    }
    const bars = target.kind === "loopBars" ? (tempoChangeLoop ? [tempoChangeLoop.bars] : []) : target.bars;
    return barSpans(s, bars);
  }
  function tempoChangeBpms(target: TempoTarget): readonly number[] {
    const s = song;
    if (!s) return [];
    const spans = tempoSpansOf(s, target);
    // 실제로 고칠 지도 템포·원문 t와 같은 목록 (겹쳐 쓴 t도 범위 밖으로 센다)
    return spans.length === 0 ? [] : tempoChangeTargetsInSpans(s, spans);
  }
  async function changeAllTempos(change: TempoChange, keepTime: boolean, target: TempoTarget): Promise<string | undefined> {
    const before = history?.song;
    if (!before) return undefined;
    const spans = tempoSpansOf(before, target);
    if (spans.length === 0) return t("ui.tempoChangeNoBars");
    if (keepTime) return changeAllTemposKeepTime(change, spans);
    const failed = changeTemposInSpansResult(before, change, spans).failed;
    runIfChanged(changeTemposInSpans(change, spans, t("ui.tempoChange")), "tempo");
    // 경계 템포를 넣지 못한 악보는 원문을 그대로 두었으니 알려 준다
    if (failed.length > 0) {
      const reasons = [...new Set(failed.flatMap((f) => f.reasons))].map((r) => t(r === "n-note" ? "ui.tempoEdgeNNote" : "ui.tempoEdgeLength"));
      error = t("ui.tempoChangeFailed", { scores: failed.map((f) => f.score + 1).join(", "), reasons: reasons.join(", ") });
    }
    return undefined;
  }

  /**
   * 템포 한꺼번에 바꾸기 + 실제 시간 지키기: 템포 조각마다 음 길이·박자표를 같은 배율로 맞춘다 (실행 취소 한 칸).
   * 내보내기 창의 '실제 시간 지키며 바꾸기'(convertAdviceTempo)와 같은 검사를 지난다. 바꾸지 못하면 까닭을 돌려준다
   */
  async function changeAllTemposKeepTime(change: TempoChange, spans: readonly TempoSpan[]): Promise<string | undefined> {
    const before = history?.song;
    if (!before || picking) return undefined;
    let result: ReturnType<typeof changeTemposKeepTimeInSpansResult>;
    try {
      result = changeTemposKeepTimeInSpansResult(before, change, spans);
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      return t("ui.rangeEdit");
    }
    if (result.failed.length > 0) return tempoConvertFailedText(before, result.failed, profile.length.max, t);
    if (result.song === before) return undefined;
    const broken = brokenRewrittenTracks(before, result.song);
    if (broken.length > 0) return t("ui.outputTempoConvertBroken", { names: broken.join(", ") });
    const locked = lockedNames(changedTrackIds(before, result.song));
    if (locked && !(await askLocked(locked))) return "";
    const was = error;
    error = "";
    const next = commitBig("tempo", replaceSong(t("ui.tempoChange"), result.song, result.move));
    // 음 자리를 늘이거나 줄이므로 악보책 고정 자리는 풀고, 실행 취소하면 되돌린다
    if (next && next !== before) keepFixedAcross([]);
    if (next) {
      if (!error) error = was;
      return undefined;
    }
    return error || t("ui.rangeEdit");
  }

  /**
   * 실험실 범위 밖 템포를 길이로 풀기: 미리 계산한 곡(after)을 실행 취소 한 칸으로 넣는다. 템포 변환과 같은 검사를 지난다
   * (문법 오류 원문, 잠근 트랙 묻기, 편집 검사). 넣었으면 undefined, 못 넣었으면 까닭 (그만두면 빈 글).
   * after는 before로 만든 곡이라, 지금 곡이 before가 아니면 넣지 않는다 (그사이 한 편집이 사라진다).
   * 곡 시간을 늘이거나 줄였으면 moved로 자리 옮김을 넘긴다: 원문 주석 자리와 화면의 커서·반복 구간이 음을 따라간다
   */
  async function commitFolded(before: Song, after: Song, label: string, task?: Parameters<typeof commitBig>[0], moved?: { readonly move: (at: Rat) => Rat; readonly grid?: number | undefined }): Promise<string | undefined> {
    if (!history || picking) return t("ui.rangeEdit");
    if (history.song !== before) {
      flash(t("ui.askSongMoved"));
      return "";
    }
    const broken = brokenRewrittenTracks(before, after);
    if (broken.length > 0) return t("ui.outputTempoConvertBroken", { names: broken.join(", ") });
    const locked = lockedNames(changedTrackIds(before, after));
    if (locked && !(await askLocked(locked))) return "";
    const was = error;
    error = "";
    const next = commitBig(task, replaceSong(label, after, moved?.move));
    // 음 자리를 늘이거나 줄이므로 악보책 고정 자리는 풀고, 실행 취소하면 되돌린다
    if (next && next !== before) {
      keepFixedAcross([]);
      if (moved) moveSpotAcross(moved.move, moved.grid);
    }
    if (next) {
      if (!error) error = was;
      return undefined;
    }
    return error || t("ui.rangeEdit");
  }
  /** 범위 밖 템포를 길이로 푼다 (계산이 분수 범위를 넘으면 undefined) */
  function tryFold(compute: () => ReturnType<typeof foldPlan>): ReturnType<typeof foldPlan> | undefined {
    try {
      return compute();
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      return undefined;
    }
  }

  /**
   * 점점 느리게·빠르게 (곡 → 템포): 마디 줄로 고른 자리(반복 구간 그대로 · 선택 마디만 · 고른 음 구간 · 마디 적기, 박까지)에
   * 범위마다 계단 템포를 넣는다 (실행 취소 한 칸). 열려 있는 동안 고른 음이 바뀌어도 연 때의 고른 음 구간을 쓴다
   */
  let tempoRampOpen = $state(false);
  let tempoRampNotes = $state.raw<{ from: Rat; to: Rat; label: string } | undefined>(undefined);
  let tempoRampCursorBar = $state(1);
  /** 곡 자리를 마디:박으로 (창 표시) */
  function barBeatLabel(s: Song, at: Rat): string {
    const { bar, beat } = barBeatAt(s.timeSig, at);
    return `${bar}:${Number.isInteger(beat) ? beat : beat.toFixed(2)}`;
  }
  function openTempoRamp() {
    const s = song;
    if (!s) return;
    const span = notesRange(pickedNotes());
    if (span) {
      const [from, to] = span;
      tempoRampNotes = { from, to, label: `${barBeatLabel(s, from)} ~ ${barBeatLabel(s, to)}` };
    } else tempoRampNotes = undefined;
    tempoRampCursorBar = cursor === undefined ? 1 : barAt(s.timeSig, cursorExact !== undefined && toFloat(cursorExact) === cursor ? cursorExact : asRat(cursor));
    tempoRampOpen = true;
  }
  /** 고른 자리를 구간 목록으로. 없는 박이면 "invalid", 곡 끝 뒤뿐이면 "none" */
  function tempoRampSpans(s: Song, target: RampTarget): (readonly [Rat, Rat])[] | "invalid" | "none" {
    let spans: (readonly [Rat, Rat])[] | undefined;
    if (target.kind === "notes") spans = tempoRampNotes ? [[tempoRampNotes.from, tempoRampNotes.to]] : [];
    else if (target.kind === "loop") {
      const r = loopRat();
      spans = r ? [[r[0], r[1]]] : [];
    } else if (target.kind === "loopBars") spans = tempoChangeLoop ? barSpans(s, [tempoChangeLoop.bars]) : [];
    else spans = barBeatSpans(s, target.ranges);
    if (!spans) return "invalid";
    return spans.length === 0 ? "none" : spans;
  }
  function previewTempoRamp(ramp: TempoRamp, target: RampTarget): TempoRampPreview | "invalid" | "none" {
    const s = history?.song;
    if (!s) return "none";
    const spans = tempoRampSpans(s, target);
    if (typeof spans === "string") return spans;
    const r = rampTemposInSpansResult(s, ramp, spans, profile.tempo);
    const first = spans[0]!;
    return {
      steps: r.steps,
      replaced: r.replaced,
      rows: r.song === s ? [] : previewRows(s, r.song, profile),
      spans: r.spans.map((x) => ({ ...x, label: `${barBeatLabel(s, x.from)} ~ ${barBeatLabel(s, x.to)}` })),
      failed: r.failed,
      here: bpmAt(s.tempo, first[0]),
      back: bpmAt(s.tempo, first[1]),
      after: normalizeTempo(r.song.tempo),
    };
  }
  function applyTempoRamp(ramp: TempoRamp, target: RampTarget) {
    const before = history?.song;
    if (!before) return;
    const spans = tempoRampSpans(before, target);
    if (typeof spans === "string") return;
    const failed = rampTemposInSpansResult(before, ramp, spans, profile.tempo).failed;
    runIfChanged(rampTemposInSpans(ramp, spans, t("ui.tempoRamp"), profile.tempo));
    if (failed.length > 0) {
      const reasons = [...new Set(failed.flatMap((f) => f.reasons))].map((r) => t(r === "n-note" ? "ui.tempoEdgeNNote" : "ui.tempoEdgeLength"));
      error = t("ui.tempoRampFailed", { scores: failed.map((f) => f.score + 1).join(", "), reasons: reasons.join(", ") });
    }
  }

  /**
   * 늘임표·숨표 (실험실, 곡 → 템포 ▸): 고른 음의 첫 시작부터 마지막 끝까지, 고른 음이 없으면 지금 트랙에서 커서가 걸린 음.
   * 연 때의 구간을 쓴다 (열려 있는 동안 고른 음이 바뀌어도). 템포만 바꾸므로 실행 취소 한 칸이다
   */
  let fermataOpen = $state.raw<{ from: Rat; to: Rat; label: string; source: "notes" | "cursor" } | undefined>(undefined);
  /** 늘임표·숨표를 걸 구간 (없으면 undefined: 메뉴가 꺼진다) */
  function fermataTarget(): { from: Rat; to: Rat; source: "notes" | "cursor" } | undefined {
    if (!song) return undefined;
    const span = notesRange(pickedNotes());
    if (span) {
      const [from, to] = span;
      return { from, to, source: "notes" };
    }
    if (!activeTrackId || viewMode === "staff") return undefined;
    // 커서가 없으면 곡 처음 (마디 넣기·메모와 같다). 메뉴 줄(파생 값)에서도 부르므로 타브 커서를 화면에 옮기지 않는다
    const at = placeOrStart(cursorExactAt);
    const track = song.tracks.find((tr) => tr.id === activeTrackId);
    const note = track?.notes.find((n) => cmp(n.start, at) <= 0 && cmp(at, add(n.start, n.dur)) < 0);
    return note ? { from: note.start, to: add(note.start, note.dur), source: "cursor" } : undefined;
  }
  function openFermata() {
    const s = song;
    if (viewMode === "tab") placeForCommand();
    const target = fermataTarget();
    if (!s || !target) return;
    fermataOpen = { ...target, label: `${barBeatLabel(s, target.from)} ~ ${barBeatLabel(s, target.to)}` };
  }
  function stretchResult(s: Song, kind: StretchKind, value: number) {
    const target = fermataOpen!;
    return kind === "fermata" ? fermataResult(s, value, target.from, target.to, profile.tempo) : breathResult(s, value, target.from, target.to, { range: profile.tempo });
  }
  function previewFermata(kind: StretchKind, value: number): FermataPreview | undefined {
    const s = history?.song;
    if (!s || !fermataOpen) return undefined;
    const r = stretchResult(s, kind, value);
    const slice: Rat | undefined = "slice" in r ? (r.slice as Rat) : undefined;
    return {
      changes: r.changes,
      restore: r.restore,
      added: r.added,
      ratio: r.ratio,
      clamped: r.clamped,
      slice: slice ? (slice.n === 1 ? `l${slice.d}` : `${slice.n}/${slice.d}`) : undefined,
      failed: r.failed,
      rows: r.song === s ? [] : previewRows(s, r.song, profile),
      // 고른 음이 든 트랙 밖에서 그 구간에 울리는 음이 있으면 같이 느려진다고 알린다
      others: s.tracks.some(
        (tr) =>
          (fermataOpen!.source === "cursor" ? tr.id !== activeTrackId : !tr.notes.some((n) => pickedNotes().includes(n))) &&
          tr.notes.some((n) => cmp(add(n.start, n.dur), r.from) > 0 && cmp(n.start, r.to) < 0),
      ),
      changed: r.song !== s,
    };
  }
  function applyFermata(kind: StretchKind, value: number) {
    const before = history?.song;
    const target = fermataOpen;
    if (!before || !target) return;
    const failed = stretchResult(before, kind, value).failed;
    const label = t(kind === "fermata" ? "ui.fermataKind" : "ui.breathKind");
    runIfChanged(kind === "fermata" ? fermata(value, target.from, target.to, label, profile.tempo) : breath(value, target.from, target.to, label, { range: profile.tempo }));
    if (failed.length > 0) {
      const reasons = [...new Set(failed.flatMap((f) => f.reasons))].map((r) => t(r === "n-note" ? "ui.tempoEdgeNNote" : "ui.tempoEdgeLength"));
      error = t("ui.tempoRampFailed", { scores: failed.map((f) => f.score + 1).join(", "), reasons: reasons.join(", ") });
    }
  }

  /**
   * 곡 스냅샷 (실험실 → 버전·템플릿 ▸). 곡 밖 목록이라 실행 취소와 상관없고, .mme 파일과 자동 보존에 함께 적힌다.
   * 남기기·지우기·이름 바꾸기는 곡을 바꾸지 않고 "저장 안 됨" 표시만 켠다. 되살리기는 곡 전체 바꾸기 명령 하나(History, 실행 취소 한 칸)이고,
   * 그 직전 곡을 자동 판으로 남겨 파일을 닫아도 잃지 않는다. 큰 작업 직전에도 저절로 남는다 (commitBig)
   */
  let snapshots = $state.raw<readonly ProjectSnapshot[]>([]);
  let versionsOpen = $state(false);
  /** 이 곡에서 ".mme 말고는 버전이 안 들어갑니다"를 이미 알렸는지 (곡마다 한 번) */
  let snapshotsWarned = false;
  const snapshotDefaultName = () => new Date().toLocaleString();

  /** .mme가 아닌 형식으로 저장할 때 이름 붙인 버전이 있으면 (저절로 남은 것만 있으면 알리지 않는다) 곡마다 한 번 알리고, 바로 프로젝트로도 저장할 수 있게 한다 */
  function warnSnapshotsNotKept() {
    if (snapshotsWarned || !snapshots.some((s) => !s.auto)) return;
    snapshotsWarned = true;
    toast({ text: t("ui.versionsNotKept", { ext: PROJECT_EXTENSION }), action: t("ui.versionsNotKeptSave"), run: () => void saveProject() });
  }

  function saveSnapshot(raw: string) {
    if (!history) return;
    flushAllEditors();
    const r = addSnapshot(snapshots, history.song, { name: snapshotName(raw, snapshotDefaultName()) });
    if (!r.ok) {
      error = t("ui.versionFull", { max: SNAPSHOT_NAMED_MAX });
      return;
    }
    snapshots = r.list;
    flash(t("ui.versionSaved", { name: r.snapshot.name }));
  }

  async function restoreSnapshot(id: string) {
    if (!history || picking) return;
    const snap = snapshots.find((s) => s.id === id);
    if (!snap) return;
    flushAllEditors();
    const current = history.song;
    const gameNote = snap.song.meta.profileId !== current.meta.profileId ? " " + t("ui.versionRestoreGame", { game: t(`ui.profileName.${snap.song.meta.profileId}` as MessageKey) }) : "";
    const locked = lockedNames(current.tracks.map((tr) => tr.id));
    if (locked && !(await askLocked(locked))) return;
    // 녹음 중이면 먼저 끝내 녹음한 음을 곡에 넣는다. 자동 판은 그 뒤 곡으로 남긴다 (방금 녹음한 음이 자동 판에서 빠지지 않게)
    endRecording();
    if (!history) return;
    const now = history.song;
    // 되살리기 전 곡을 자동 판으로 (파일을 닫아 실행 취소가 사라져도 돌아갈 수 있게). 판 자신과 같은 곡이면 남기지 않는다
    const restore = t("ui.versionBeforeRestore", { name: snap.name });
    // restoreSong: 판의 주석·줄바꿈·메모를 그대로 되살린다 (지금 곡의 것을 섞지 않는다)
    // 판에 적힌 값 그대로 돌리는 것이라 굳음 검사를 건너뛴다 (편집 화면에서 값을 정한 것과 같다). 다른 검사는 그대로 돈다
    if (!commitBig({ restore }, retimed(restoreSong(t("ui.versionRestoreLabel", { name: snap.name }), restoredSong(snap.song, now))))) return;
    toastUndo(t("ui.versionRestored", { name: snap.name }) + gameNote);
  }

  async function removeSnapshotById(id: string) {
    const snap = snapshots.find((s) => s.id === id);
    if (!snap || !(await ask({ title: t("ui.askVersionRemove", { name: snap.name }), body: t("ui.askNoUndo"), action: t("ui.askRemove"), danger: true }))) return;
    snapshots = removeSnapshot(snapshots, id);
  }

  /** 저절로 남은 버전을 한꺼번에 지운다 (파일이 커졌을 때) */
  async function removeAutoSnapshots() {
    const n = snapshots.filter((s) => s.auto).length;
    if (n === 0 || !(await ask({ title: t("ui.askVersionsRemoveAuto", { n }), body: t("ui.askNoUndo"), action: t("ui.askRemove"), danger: true }))) return;
    snapshots = removeAutos(snapshots);
  }

  function renameSnapshotById(id: string, raw: string) {
    const snap = snapshots.find((s) => s.id === id);
    if (!snap) return;
    const name = snapshotName(raw, snap.name);
    if (name !== snap.name || snap.auto) snapshots = renameSnapshot(snapshots, id, name);
  }

  /**
   * 버전 2단계 (beta.6): 견주기·옛 판 들어 보기·롤에 겹쳐 보기·이 트랙만 가져오기·되돌리기 기록.
   * 들어 보기는 버전 창이 열린 동안만 돈다 (창이 모달이라 그동안 편집은 막힌다). 창을 닫으면 멈춘다
   */
  let versionListening = $state<string | undefined>(undefined);
  /** 롤에 옅게 겹쳐 보이는 판 id (지금 고르는 트랙과 같은 id 트랙의 옛 음) */
  let versionOverlay = $state<string | undefined>(undefined);
  /** 옛 판 소리를 준비하는 중 (아직 playing이 아니어도 듣는 중으로 둔다. 그래야 창을 닫을 때 준비 중인 요청도 멈춘다) */
  let versionPreparing = $state(false);
  /** 마지막 듣기 요청 번호 (앞 요청이 늦게 끝나도 뒤 요청의 준비 표시를 끄지 않게) */
  let versionAsk = 0;
  $effect(() => {
    // 듣던 재생이 끝나면(끝까지, 멈춤) 표시를 푼다. 준비 중에는 풀지 않는다
    if (versionListening !== undefined && !playing && !versionPreparing) versionListening = undefined;
  });
  $effect(() => {
    if (versionOverlay !== undefined && !snapshots.some((s) => s.id === versionOverlay)) versionOverlay = undefined;
  });
  const versionGhost = $derived.by<readonly GhostNote[]>(() => {
    if (versionOverlay === undefined || !activeTrackId) return [];
    const snap = snapshots.find((s) => s.id === versionOverlay);
    const track = snap?.song.tracks.find((tr) => tr.id === activeTrackId);
    return track ? track.notes.map((n) => ({ start: n.start, dur: n.dur, pitch: n.pitch, kind: "dropped" as const })) : [];
  });
  /** 버전 기록 목록 (곡이 바뀔 때마다 다시 읽는다) */
  const undoLabels = $derived(song && history ? history.undoLabels : []);
  const redoLabels = $derived(song && history ? history.redoLabels : []);

  function compareSnapshot(id: string): VersionDiff | undefined {
    const snap = snapshots.find((s) => s.id === id);
    if (!snap || !history) return undefined;
    return compareVersions(snap.song, history.song, (s) => gameCharCounts(s, chordsOf, profile.maxChordsPerPlayer, widestLimit(profile)));
  }

  async function listenSnapshot(id: string) {
    const snap = snapshots.find((s) => s.id === id);
    if (!snap || !history) return;
    flushAllEditors();
    // 옛 판 곡을 지금 듣기 상태(음소거·솔로)로. 곡은 바꾸지 않는다
    const target = restoredSong(snap.song, history.song);
    stop();
    versionListening = id;
    versionPreparing = true;
    const ask = ++versionAsk;
    // noClicks: 짧게 듣기처럼 "재생 중 고친 것 바로 듣기"가 따라가지 않는 재생으로 (안 그러면 지금 곡으로 바뀐다).
    // noReference: 지금 곡의 원곡은 옛 판과 맞지 않을 수 있어 틀지 않는다 (병합 칸 미리 듣기와 같음)
    const ok = await playback.play(target, cursor, loop, playRate, undefined, { noClicks: true, noReference: true });
    if (ask !== versionAsk) return;
    versionPreparing = false;
    if (!ok && versionListening === id) versionListening = undefined;
  }

  function stopSnapshotListen() {
    // 준비 중인 요청도 멈춘다 (stop이 준비 중인 재생을 거두어 play가 false를 돌려준다)
    if (versionListening !== undefined) stop();
    versionListening = undefined;
    versionPreparing = false;
    versionAsk++;
  }

  function closeVersions() {
    stopSnapshotListen();
    versionsOpen = false;
  }

  function overlaySnapshot(id: string) {
    const snap = snapshots.find((s) => s.id === id);
    if (!snap) return;
    stopSnapshotListen();
    versionOverlay = id;
    versionsOpen = false;
    flash(t("ui.versionOverlayOn", { name: snap.name }));
  }

  function goToVersionBar(trackId: string, bar: number) {
    if (!history) return;
    stopSnapshotListen();
    versionsOpen = false;
    if (history.song.tracks.some((tr) => tr.id === trackId)) activeTrackId = trackId;
    try {
      setCursor(barBounds(history.song.timeSig, bar)[0]);
    } catch {
      // 지금 곡에 없는 마디면 그대로 둔다
    }
  }

  function takeSnapshotTrack(id: string, trackId: string) {
    if (!history || picking) return;
    const snap = snapshots.find((s) => s.id === id);
    if (!snap) return;
    flushAllEditors();
    stopSnapshotListen();
    const now = history.song;
    const track = now.tracks.find((tr) => tr.id === trackId);
    if (!track) return;
    // 잠근 트랙은 가져오지 않는다 (editable이 알린다)
    if (!editable(trackId)) return;
    const plan = planTakeTrack(snap.song, now, trackId, t("ui.versionTakeLabel", { track: track.name, name: snap.name }));
    if (!plan.ok) {
      flash(t(plan.reason === "same" ? "ui.versionTakeSame" : "ui.versionTakeMissing"));
      return;
    }
    // 박자·템포가 다른 판이면 같은 분수 자리라도 마디가 달라질 수 있어 알림에 함께 적는다
    const differs = JSON.stringify(snap.song.timeSig) !== JSON.stringify(now.timeSig) || JSON.stringify(snap.song.tempo) !== JSON.stringify(now.tempo);
    // 판에 적힌 값을 그대로 가져오는 것이라 굳음 검사를 건너뛴다 (되살리기와 같다)
    if (!commit(retimed(plan.command))) return;
    const notes = [differs ? t("ui.versionTakeMeter") : "", plan.unmarked > 0 ? t("ui.versionTakeUnmarked", { n: plan.unmarked }) : ""].filter(Boolean).join(" ");
    toastUndo(t("ui.versionTaken", { track: track.name }) + (notes ? " " + notes : ""));
  }

  /** 되돌리기 기록에서 고른 시점으로: 실행 취소·다시 실행을 그만큼 되풀이한다 */
  function stepHistoryTo(steps: number) {
    if (!history || picking) return;
    stopSnapshotListen();
    for (let k = 0; k < Math.abs(steps); k++) {
      if (steps < 0 ? !history.canUndo : !history.canRedo) break;
      if (steps < 0) undo();
      else redo();
    }
  }

  /**
   * 템플릿 (실험실 → 버전·템플릿 ▸). 이 브라우저(localStorage)에 프로젝트 글로 남기고, 템플릿 파일(.mme + 템플릿 표시)로 내보내고 가져온다.
   * 템플릿에서 새 곡은 새 작업이라 실행 취소 기록과 얽히지 않는다. 트랙 템플릿 더하기는 트랙 더하기와 같은 명령 길(실행 취소 한 칸)이다
   */
  let templatesOpen = $state<TemplateKind | undefined>(undefined);
  let storedTemplates = $state.raw<readonly StoredTemplate[]>([]);
  const templateList = $derived.by((): Template[] => {
    if (!templatesOpen) return [];
    const mine = storedTemplates.flatMap((x) => readStoredTemplate(x) ?? []);
    const builtIns = builtInTemplates({
      profileId: newSongProfile().id,
      solo: t("ui.templateSolo"),
      ensemble: (n) => t("ui.templateEnsemble", { n }),
      playerName: (n) => t("ui.scoreN", { n }),
      trackName: t("ui.newTrackName", { n: 1 }),
    });
    return [...builtIns, ...mine];
  });
  function openTemplates(kind: TemplateKind) {
    storedTemplates = loadTemplates();
    templatesOpen = kind;
  }
  function putTemplates(next: readonly StoredTemplate[]): boolean {
    if (!storeTemplates(next)) {
      error = t("ui.templateStoreFailed");
      return false;
    }
    storedTemplates = next;
    return true;
  }
  function addStoredTemplate(kind: TemplateKind, name: string, tpl: Song): boolean {
    const list = loadTemplates();
    if (list.length >= TEMPLATE_MAX) {
      error = t("ui.templateFull", { max: TEMPLATE_MAX });
      return false;
    }
    const id = templateId(list);
    return putTemplates([...list, { id, kind, name, createdAt: Date.now(), project: templateText(kind, name, tpl, APP_VERSION) }]);
  }
  function saveSongTemplate(raw: string, markers: boolean) {
    if (!history) return;
    flushAllEditors();
    const name = snapshotName(raw, history.song.meta.title || fileName.replace(/\.[^.]+$/, "") || t("ui.templateUntitled"));
    if (addStoredTemplate("song", name, songTemplateOf(history.song, { markers }))) flash(t("ui.templateSaved", { name }));
  }
  function saveTrackTemplate(raw: string) {
    if (!history || !activeTrackId) return;
    const tpl = trackTemplateOf(history.song, activeTrackId);
    if (!tpl) return;
    const name = snapshotName(raw, tpl.tracks[0]?.name || t("ui.templateUntitled"));
    if (addStoredTemplate("track", name, tpl)) flash(t("ui.templateSaved", { name }));
  }
  async function useTemplate(id: string) {
    const tpl = templateList.find((x) => x.id === id);
    if (!tpl) return;
    if (tpl.kind === "song") {
      if (!(await askReplaceSong("song"))) return;
      templatesOpen = undefined;
      openSong(songFromTemplate(tpl.song), "");
      flash(t("ui.templateUsed", { name: tpl.name }));
      return;
    }
    if (!history || !activePlayer) return;
    const s = history.song;
    const r = addTrackFromTemplate(s, activePlayer.id, tpl.song, profile, t("ui.templateAddTrackLabel", { name: tpl.name }));
    if (!r) return;
    const next = commit(r.command);
    if (!next) return;
    activeTrackId = next.tracks.find((tr) => !s.tracks.some((o) => o.id === tr.id))?.id ?? activeTrackId;
    const added = t(r.instrumentSkipped ? "ui.templateAddedNoInstrument" : "ui.templateAdded", { name: tpl.name });
    // 템플릿에 적힌 게임과 지금 곡 게임이 다르면 악기와 한도가 다를 수 있다고 알린다
    if (tpl.song.meta.profileId !== s.meta.profileId) toastUndo(`${added} ${t("ui.templateOtherGame", { game: t(`ui.profileName.${tpl.song.meta.profileId}` as MessageKey) })}`);
    else flash(added);
  }
  function renameTemplate(id: string, raw: string) {
    const list = loadTemplates();
    const at = list.find((x) => x.id === id);
    if (!at) return;
    const name = snapshotName(raw, at.name);
    const tpl = readStoredTemplate(at);
    if (!tpl) return;
    putTemplates(list.map((x) => (x.id === id ? { ...x, name, project: templateText(x.kind, name, tpl.song, APP_VERSION) } : x)));
  }
  async function removeTemplate(id: string) {
    const list = loadTemplates();
    const at = list.find((x) => x.id === id);
    if (!at || !(await ask({ title: t("ui.askTemplateRemove", { name: at.name }), body: t("ui.askNoUndo"), action: t("ui.askRemove"), danger: true }))) return;
    putTemplates(loadTemplates().filter((x) => x.id !== id));
  }
  function exportTemplate(id: string) {
    const tpl = templateList.find((x) => x.id === id);
    if (!tpl) return;
    void store(new TextEncoder().encode(templateText(tpl.kind, tpl.name, tpl.song, APP_VERSION)), templateFileName(tpl.name, PROJECT_EXTENSION));
  }
  async function importTemplate(file: File) {
    try {
      const read = readProject(new TextDecoder().decode(new Uint8Array(await file.arrayBuffer())));
      // 템플릿 표시가 없는 보통 프로젝트도 받는다: 음을 빼고 곡 템플릿으로 (트랙 템플릿 표시면 그대로)
      const kind = read.template?.kind ?? "song";
      if (kind === "phrase") throw new Error("phrase file");
      const name = snapshotName(read.template?.name ?? "", file.name.replace(/\.[^.]+$/, ""));
      const tpl = kind === "song" ? songTemplateOf(read.song, { markers: true }) : read.song;
      if (kind === "track" && tpl.tracks.length !== 1) throw new Error("track template");
      if (addStoredTemplate(kind, name, tpl)) {
        templatesOpen = kind;
        flash(t("ui.templateImported", { name }));
      }
    } catch {
      error = t("ui.templateImportFailed", { name: file.name });
    }
  }

  /**
   * 템포 목록 창 (실험실, 곡 → 템포 ▸): 곡의 모든 템포를 표로 보고 고친다. 띄운 채로 쓰는 창이고, 고치는 것은 모두
   * 이미 있는 명령(setTempoAt · removeTempoAt · setTempos)으로 실행 취소 한 칸씩 넣는다
   */
  let tempoListOpen = $state(false);
  /** 오선보 템포 묶음 표시를 누르면: 커서를 묶음 처음으로 옮기고 템포 목록 창을 연다 (그 줄이 표시된다) */
  function openTempoListAt(at: Rat) {
    setCursor(at);
    tempoListOpen = true;
    raiseFloat("tempoList");
  }
  function removeListedTempos(ats: readonly Rat[]) {
    if (ats.length === 0) return;
    const done = runIfChanged(ats.length === 1 ? removeTempoAt(ats[0]!, t("ui.tempoClear")) : setTempos([], ats, t("ui.tempoClear")));
    // 곡 처음 템포를 지우면 기본 빠르기로 재생된다
    if (done && ats.some((at) => cmp(at, ZERO) === 0)) toastUndo(t("ui.toastTempoStart"));
  }
  function removeListedSame(ats: readonly Rat[] | undefined) {
    const s = history?.song;
    if (!s) return;
    const r = removeSameTemposResult(s, ats);
    runIfChanged(removeSameTempos(ats, t("ui.tempoListSameLabel")));
    if (r.kept.length > 0) flash(t("ui.tempoListSameKept", { removed: r.removed.length, kept: r.kept.length }));
  }

  /**
   * 1.1 템포 작업 도구: 음 시작을 원곡에 맞추기(snap)와 템포 정리(tidy). 마디 줄은 템포 한꺼번에 바꾸기 창과 같다.
   * 둘 다 곡 템포 지도만 바꾸며 setTempos 명령 하나로 넣는다 (실행 취소 한 칸). 미리보기와 적용이 같은 계산을 쓴다
   */
  let tempoSnapOpen = $state<"snap" | "tidy" | undefined>(undefined);
  function tempoSnapPlan(s: Song, kind: "snap" | "tidy", target: TempoTarget, settings: TempoSnapSettings) {
    const spans = tempoSpansOf(s, target);
    if (kind === "tidy") return { spans, plan: tidyTempos(s.tempo, s.tracks, spans, settings.tolerance, profile.tempo) };
    if (!reference || !referencePeaks) return undefined;
    const peaks = referencePeaks;
    const offset = reference.offsetMs / 1000;
    // 원곡 시각 = 곡 시각 + 원곡 어긋남 (탭의 파형 시작점 맞추기와 같다). 끈 트랙의 음은 보지 않는다
    const snap = snapTemposToOnsets(
      s.tempo,
      s.tracks.filter((tr) => !tr.mute),
      spans,
      (time) => {
        const o = onsetNear(peaks, time + offset, settings.window);
        return o === undefined ? undefined : o - offset;
      },
      // 실험실 범위 밖 템포 풀기: 범위로 빼지 않고 모두 맞춘 뒤 범위 밖 조각을 음 길이로 푼다 (foldSnap)
      settings.fold ? { slack: settings.tolerance } : { slack: settings.tolerance, range: profile.tempo },
    );
    return { spans, plan: snap.plan, snap };
  }
  /** 음 시작 맞추기를 길이로 풀어 넣을 곡. 못 풀면 failed (곡 그대로) */
  function foldSnap(s: Song, plan: TempoPlan) {
    return tryFold(() => foldPlan(s, plan, profile.tempo));
  }
  function previewTempoSnap(kind: "snap" | "tidy", target: TempoTarget, settings: TempoSnapSettings): TempoSnapPreview | undefined {
    const s = history?.song;
    if (!s) return undefined;
    const r = tempoSnapPlan(s, kind, target, settings);
    if (!r) return undefined;
    const where = (at: Rat) => {
      const { bar, beat } = barBeatAt(s.timeSig, at);
      return `${bar}:${Number.isInteger(beat) ? beat : beat.toFixed(2)}`;
    };
    const found = r.snap ? { found: r.snap.found, total: r.snap.total, ms: Math.round(r.snap.meanShift * 1000) } : undefined;
    if (kind === "snap" && settings.fold) {
      const fr = foldSnap(s, r.plan);
      const failed = !fr ? t("ui.rangeEdit") : fr.failed.length > 0 ? foldFailedText(s, fr, profile.tempo, profile.length.max, t) : undefined;
      const next = fr && !failed ? fr.song : s;
      const none = r.spans.length === 0 ? t("ui.tempoChangeNoBars") : r.snap?.found === 0 ? t("ui.tempoSnapNone") : failed ? t("ui.tempoFoldNot", { reason: failed }) : next === s ? t("ui.tapSame") : undefined;
      return {
        ...(none ? { none } : {}),
        tempos: { before: s.tempo.length, after: next.tempo.length },
        maxMs: fr && !failed ? Math.round(maxShiftMoved(s, next, fr.move) * 1000) : 0,
        rows: next === s ? [] : previewRows(s, next, profile),
        ...(found ? { found } : {}),
        folded: fr && !failed ? fr.folded.map((f) => ({ at: toFloat(f.at), label: `${where(f.at)} t${f.bpm}→t${f.to}` })) : [],
      };
    }
    const outOfRange = r.snap?.outOfRange.map((at) => ({ at: toFloat(at), label: where(at) }));
    const after = applyTempoPlan(s.tempo, r.plan);
    const changed = r.plan.set.length > 0 || r.plan.remove.length > 0;
    const none = r.spans.length === 0 ? t("ui.tempoChangeNoBars") : r.snap && r.snap.found === 0 ? t("ui.tempoSnapNone") : !changed ? t(kind === "snap" ? "ui.tapSame" : "ui.tempoTidyNone") : undefined;
    const next = changed ? setTempos(r.plan.set, r.plan.remove).apply(s) : s;
    return {
      ...(none ? { none } : {}),
      tempos: { before: s.tempo.length, after: after.length },
      maxMs: Math.round(maxOnsetShift(s.tracks, s.tempo, after) * 1000),
      rows: next === s ? [] : previewRows(s, next, profile),
      ...(found ? { found } : {}),
      ...(outOfRange && outOfRange.length > 0 ? { outOfRange } : {}),
    };
  }
  /** 창이 닫혀도 되면 true. 크게 벌어진 구간이면 넣기 전에 묻는다 (취소하면 창에 남는다) */
  async function applyTempoSnap(kind: "snap" | "tidy", target: TempoTarget, settings: TempoSnapSettings): Promise<boolean> {
    const s = history?.song;
    if (!s) return true;
    const r = tempoSnapPlan(s, kind, target, settings);
    if (!r) return true;
    const far = kind === "snap" ? tempoSnapFar(target, settings.window) : undefined;
    if (far) {
      const body = t("ui.tempoSnapFar", { bar: far.bar, gap: tempoGapText(far.most, t), ms: Math.round(settings.window * 1000) });
      if (!(await askSong({ title: t("ui.tempoSnapFarAsk"), body, action: t("ui.eventApply") }))) return false;
    }
    const task: AutoTask | undefined = target.kind !== "all" ? undefined : kind === "snap" ? "tempoSnap" : "tempoTidy";
    if (kind === "snap" && settings.fold) {
      const fr = foldSnap(s, r.plan);
      if (!fr || fr.failed.length > 0) return true;
      const why = await commitFolded(s, fr.song, t("ui.tempoSnap"), task);
      if (why === undefined && fr.folded.length > 0) flash(foldDoneText(s, fr, t));
      else if (why) error = why;
      return true;
    }
    const done = runIfChanged(setTempos(r.plan.set, r.plan.remove, t(kind === "snap" ? "ui.tempoSnap" : "ui.tempoTidy")), task);
    if (done && far) flash(t("ui.tempoSnapEnds", { before: s.tempo.length, after: done.tempo.length }));
    return true;
  }

  /** 원곡과 견줄 곡과 원곡 (음 시작 맞추기의 경고, 원곡에 템포 맞추기). 원곡 모양은 처음 쓸 때 만들므로 창의 단추·타이머에서만 부른다 */
  function fitSource(s: Song): FitSource | undefined {
    if (!reference || !referencePeaks) return undefined;
    referenceAlign ??= engine.referenceAlignFeatures();
    if (!referenceAlign) return undefined;
    const peaks = referencePeaks;
    const offset = reference.offsetMs / 1000;
    return {
      song: s,
      // 끈 트랙의 음은 보지 않는다 (음 시작 맞추기와 같다)
      tracks: s.tracks.filter((tr) => !tr.mute),
      reference: referenceAlign,
      offset,
      onset: (seconds, window) => {
        const o = onsetNear(peaks, seconds + offset, window);
        return o === undefined ? undefined : o - offset;
      },
    };
  }
  /** 마디마다 원곡과 벌어진 양. 곡·원곡·어긋남이 그대로면 다시 세지 않는다 */
  let driftCache: { song: Song; reference: AlignFeatures; offset: number; bars: BarDrift[] } | undefined;
  function songDrift(s: Song): readonly BarDrift[] {
    const source = fitSource(s);
    if (!source) return [];
    if (driftCache?.song !== s || driftCache.reference !== source.reference || driftCache.offset !== source.offset) driftCache = { song: s, reference: source.reference, offset: source.offset, bars: barDrifts(source) };
    return driftCache.bars;
  }
  /** 음 시작 맞추기가 찾는 창으로는 못 고칠 만큼 벌어진 구간인지. 어긋남 계산의 눈금 한 칸만큼은 봐준다 */
  function tempoSnapFar(target: TempoTarget, window: number) {
    const s = history?.song;
    const far = s && driftBeyond(songDrift(s), tempoSpansOf(s, target), window + HOP_SECONDS);
    if (!far) return undefined;
    const offset = offsetHint(s);
    return { ...far, ...(offset ? { offset } : {}) };
  }
  /** 처음 여러 마디가 고르게 벌어져 있으면, 템포보다 원곡 어긋남을 먼저 맞추라는 안내 */
  function offsetHint(s: Song): string | undefined {
    const off = offsetDrift(songDrift(s));
    if (off === undefined || !reference) return undefined;
    return t("ui.tempoFitOffset", { seconds: Math.abs(off).toFixed(2), ms: Math.round(reference.offsetMs + off * 1000) });
  }

  /**
   * 실험실 원곡에 템포 맞추기 (tempoFit.ts): 원곡 대조가 찾은 어긋남을 마디 템포로 바꿔 넣는다. 곡 템포 지도만 바꾸므로 세 보기에서 같다.
   * 창은 미리 보기에서 센 계획을 그대로 넣는다 (실행 취소 한 칸, 구간만 맞춰도 자동 버전을 남긴다)
   */
  let tempoFitOpen = $state(false);
  let tempoFitSong: Song | undefined;
  /** 창이 처음 고를 마디. 없으면 창이 반복 구간이나 템포 차이가 나기 시작하는 마디부터 고른다 */
  let tempoFitBars = $state.raw<BarRange | undefined>(undefined);
  function openTempoFit(bars?: BarRange) {
    tempoFitBars = bars;
    tempoFitOpen = true;
  }
  function previewTempoFit(target: TempoTarget, unit: FitUnit, snap: boolean): TempoFitPreview | undefined {
    const s = history?.song;
    if (!s) return undefined;
    tempoFitSong = s;
    const spans = tempoSpansOf(s, target);
    const empty = { tempos: { before: s.tempo.length, after: s.tempo.length }, most: 0, rows: [] };
    if (spans.length === 0) return { ...empty, none: t("ui.tempoChangeNoBars") };
    const source = fitSource(s);
    const view = source && tempoFitView(source, spans, unit, profile.tempo, snap);
    if (!view) return { ...empty, none: t("ui.tempoFitFailed") };
    // 곡 처음부터면 앞 마디가 없고, 첫 음 앞에서는 어긋남도 믿을 수 없어 알리지 않는다
    const start = spans.some(([from]) => cmp(from, rat(0)) > 0) && Math.abs(view.fit.startDrift) > FIT_START_SECONDS ? view.fit.startDrift : undefined;
    const offset = offsetHint(s);
    const next = setTempos(view.plan.set, view.plan.remove).apply(s);
    return {
      view,
      ...(next === s ? { none: t("ui.tempoFitNone") } : {}),
      tempos: { before: s.tempo.length, after: next.tempo.length },
      most: maxOnsetShift(s.tracks, s.tempo, next.tempo),
      rows: next === s ? [] : previewRows(s, next, profile),
      ...(offset ? { offset } : start !== undefined ? { start } : {}),
    };
  }
  /** 구간 첫 자리가 이만큼(초) 넘게 벌어져 있으면 더 앞에서 시작하라고 알린다 */
  const FIT_START_SECONDS = 0.3;
  function applyTempoFit({ view }: TempoFitPreview) {
    if (!view) return;
    if (history?.song !== tempoFitSong) return flash(t("ui.askSongMoved"));
    if (runIfChanged(setTempos(view.plan.set, view.plan.remove, t("ui.tempoFit")), "tempoFit")) flash(t("ui.tempoFitDone", { bars: view.bars.filter((b) => b.changed).length }));
  }

  /**
   * 실험실 1.1 템포를 음 길이로 바꾸기: 고른 구간의 템포를 고르게 펴고 음 자리·길이를 다시 쓴다 (실행 취소 한 칸).
   * 원곡 시작점으로 맞추기를 켜면 음 시작마다 원곡 소리 시작점을 찾아 그 시각을 지킨다 (음 시작에 템포 넣기와 같은 찾기)
   */
  let tempoLengthOpen = $state(false);
  function tempoLengthRun(s: Song, target: TempoTarget, settings: TempoLengthSettings) {
    const spans = tempoSpansOf(s, target);
    let found: { found: number; total: number } | undefined;
    let anchors: { at: Rat; seconds: number }[] | undefined;
    if (settings.snap && reference && referencePeaks) {
      const peaks = referencePeaks;
      const offset = reference.offsetMs / 1000;
      // 원곡 시각 = 곡 시각 + 원곡 어긋남. 끈 트랙의 음은 보지 않는다
      const r = respaceAnchors(
        s.tempo,
        s.tracks.filter((tr) => !tr.mute),
        spans,
        (time) => {
          const o = onsetNear(peaks, time + offset, settings.window);
          return o === undefined ? undefined : o - offset;
        },
      );
      anchors = r.anchors;
      found = { found: r.found, total: r.total };
    }
    const result = tempoToLengthsResult(s, spans, {
      unit: settings.unit,
      grid: settings.grid === "auto" ? "auto" : rat(1, settings.grid),
      tolerance: settings.tolerance,
      scale: settings.lockScale ? 1 : "auto",
      ...(anchors ? { anchors } : {}),
    });
    return { spans, result, found };
  }
  function previewTempoLength(target: TempoTarget, settings: TempoLengthSettings): TempoLengthPreview | undefined {
    const s = history?.song;
    if (!s) return undefined;
    let run: ReturnType<typeof tempoLengthRun>;
    try {
      run = tempoLengthRun(s, target, settings);
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      return { none: t("ui.rangeEdit"), tempos: { before: 0, after: 0 }, errorMs: 0, shiftMs: 0, collapsed: 0, merged: 0, mergedMade: 0, meters: [], spans: [], rows: [] };
    }
    const { spans, result: r, found } = run;
    const where = (sig: Song["timeSig"], at: Rat) => {
      const { bar, beat } = barBeatAt(sig, at);
      return `${bar}:${Number.isInteger(beat) ? beat : beat.toFixed(2)}`;
    };
    const none =
      spans.length === 0
        ? t("ui.tempoChangeNoBars")
        : r.failed.length > 0
          ? tempoConvertFailedText(s, r.failed, profile.length.max, t)
          : r.song === s
            ? t("ui.tempoLengthNone")
            : undefined;
    return {
      ...(none ? { none } : {}),
      tempos: { before: normalizeTempo(s.tempo).length, after: normalizeTempo(r.song.tempo).length },
      errorMs: Math.round(r.maxError * 1000),
      shiftMs: Math.round(r.maxShift * 1000),
      collapsed: r.collapsed,
      merged: r.merged,
      mergedMade: r.mergedMade,
      meters: r.meters.map((m) => `${barBeatAt(r.song.timeSig, m.at).bar}${t("ui.tempoLengthBar")} ${m.beats}/${m.unit}`),
      spans: r.spans.map((sp) => t("ui.tempoLengthSpanInfo", { at: where(s.timeSig, sp.from), scale: sp.scale, grid: `1/${sp.grid.d / sp.grid.n}`, bpm: sp.bpm })),
      rows: r.song === s ? [] : previewRows(s, r.song, profile),
      ...(found ? { found } : {}),
    };
  }
  async function applyTempoLength(target: TempoTarget, settings: TempoLengthSettings): Promise<string | undefined> {
    const before = history?.song;
    if (!before || picking) return undefined;
    let result: ReturnType<typeof tempoToLengthsResult>;
    try {
      result = tempoLengthRun(before, target, settings).result;
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      return t("ui.rangeEdit");
    }
    if (result.failed.length > 0) return tempoConvertFailedText(before, result.failed, profile.length.max, t);
    if (result.song === before) return t("ui.tempoLengthNone");
    const broken = brokenRewrittenTracks(before, result.song);
    if (broken.length > 0) return t("ui.outputTempoConvertBroken", { names: broken.join(", ") });
    const locked = lockedNames(changedTrackIds(before, result.song));
    if (locked && !(await askLocked(locked))) return "";
    const was = error;
    error = "";
    const next = commitBig(target.kind === "all" ? "tempoLength" : undefined, replaceSong(t("ui.tempoLength"), result.song));
    // 음 자리를 옮기므로 악보책 고정 자리는 풀고, 실행 취소하면 되돌린다
    if (next && next !== before) keepFixedAcross([]);
    if (next) {
      if (!error) error = was;
      return undefined;
    }
    return error || t("ui.rangeEdit");
  }
  /** 템포가 튀는 박 (창 아래 목록). 누르면 그 박을 반복 구간으로 잡는다 */
  const tempoLengthJumps = $derived.by(() => {
    const s = song;
    if (!s || !tempoLengthOpen) return [];
    return tempoJumps(s).map((j) => {
      const { bar, beat } = barBeatAt(s.timeSig, j.from);
      return { ...j, label: `${bar}:${Number.isInteger(beat) ? beat : beat.toFixed(2)}` };
    });
  });
  function jumpToTempoJump(index: number) {
    const j = tempoLengthJumps[index];
    if (!j) return;
    setLoop([toFloat(j.from), toFloat(j.to)]);
    loopExact = [j.from, j.to];
  }
  $effect(() => {
    if (!labs.on && tempoLengthOpen) tempoLengthOpen = false;
    if (!labs.on && timeScaleOpen) timeScaleOpen = false;
    if (!labs.on && instrumentKeyOpen) closeInstrumentKey();
    if (!labs.on && printOpen) printOpen = false;
    if (!labs.on && tempoFitOpen) tempoFitOpen = false;
  });

  /** 실험실 박자 두 배·반으로 바꾸기 (timeScaleView.ts). 음 길이와 템포를 함께 바꿔 들리는 빠르기는 그대로다. 세 보기에서 같다 */
  let timeScaleOpen = $state(false);
  function openTimeScale(): boolean {
    if (!labs.on || !song) return false;
    timeScaleOpen = true;
    return true;
  }
  /** 실험실 악보 인쇄 (PrintDialog.svelte). 곡은 바꾸지 않는다. 세 보기에서 같은 창이고 처음 값만 지금 보기를 따른다 */
  let printOpen = $state(false);
  function openPrint(): boolean {
    if (!labs.on || !song) return false;
    printOpen = true;
    return true;
  }
  function previewTimeScale(s: Song, factor: TimeScaleFactor, target: TempoTarget): TimeScaleView {
    return timeScaleView({ song: s, factor, spans: tempoSpansOf(s, target), profile, division, gridLimit, hasReference: !!reference, hasFixedCut: !labs.on && splitFixed.length > 0 }, t);
  }
  /** 창이 보인 그 계획을 그대로 넣는다. loose면 짧아지는 음을 게임 밖 길이로 남긴다 */
  async function applyTimeScale(view: TimeScaleView, loose: boolean): Promise<string | undefined> {
    const { before, plan } = view;
    if (!plan?.song || !plan.move || view.blocked || (view.short.length > 0 && !loose)) return view.blocked ?? "";
    const name = t(view.factor === "double" ? "ui.autoVersion.timeScaleDouble" : "ui.autoVersion.timeScaleHalf");
    const why = await commitFolded(before, plan.song, t("ui.timeScale"), { task: "timeScale", name }, { move: plan.move, grid: view.grid });
    if (why !== undefined) return why;
    const done = timeScaleDoneText(view, t);
    if (view.short.length > 0) {
      // 게임 밖 길이 알림은 이 알림 하나로 보인다
      looseNotice = undefined;
      toast({ text: done, action: t("ui.looseFix"), run: () => openLoose() });
    } else flash(done);
    const at = editCursor();
    if (at) seekTo(at);
    return undefined;
  }
  /** 짧아지는 음을 모두 고르고 첫 자리로. 쉼표만 있으면 자리만 옮긴다 */
  async function showTimeScaleShort(view: TimeScaleView) {
    const first = view.short.find((x) => x.kind === "n") ?? view.short[0];
    if (!first || history?.song !== view.before) return;
    activeTrackId = first.trackId;
    jumpTo(first.at);
    await tick();
    const ids = view.short.flatMap((x) => x.noteIds);
    if (ids.length === 0) return;
    const wide = wideEditor();
    if (wide) wide.selectIdsAcross(ids);
    else tab?.selectIds(ids);
  }

  function deletePicked(): boolean {
    const e = pickedEvent;
    if (!history || !e) return false;
    pickedEvent = undefined;
    if (e.kind === "tempo") runIfChanged(removeTempoAt(e.at, t("ui.tempoDelete")));
    else if (e.kind === "marker" && e.id) runIfChanged(removeMarker(e.id, t("ui.markerDelete")));
    else if (e.kind === "meter" && cmp(e.at, rat(0)) > 0) runIfChanged(removeMeter(e.at, t("ui.meterDelete")));
    else if (e.kind === "key") runIfChanged(removeKeyAt(e.at, t("ui.keyDelete")));
    return true;
  }

  /** 숫자판 박자 칸: 판에 보이는 자리가 든 마디의 박자를 연다 (재생 중에 눌러도 재생선 마디) */
  function openMeterAt(at: Rat) {
    if (!song) return;
    meterFixedAt = measureStart(song.timeSig, at);
    meterOpen = true;
  }

  /**
   * 박자 바꾸기 창의 [바꾸기]·도구줄 박자 칸: 박자와 못갖춘마디 가운데 바뀐 것만 넣는다. 둘 다 바뀌면 박자를 먼저 넣은 곡에
   * 못갖춘마디를 넣어 한 명령으로 (실행 취소 한 칸). pickup: undefined = 끄기, "keep" = 그대로 (도구줄은 못갖춘마디를 모른다).
   * undefined를 끄기로 쓰므로 기본값을 두지 않는다 (기본값이 있으면 넘긴 undefined도 기본값이 된다)
   */
  function changeMeter(beats: number, unit: number, pickup: PickupChoice | undefined | "keep") {
    if (!history || !song || !Number.isInteger(beats) || beats < 1 || beats > 32) return;
    // 박자를 바꿀 자리: meterPos와 같은 규칙이고, 타브 커서를 쓰면 그 칸을 먼저 보인다
    const pos = meterFixedAt ?? placeBarStart(song.timeSig, placeForCommand());
    const info = meterDialogInfo;
    const commands: Command[] = [];
    if (beats !== info.shown.beats || unit !== info.shown.unit) commands.push(setMeter(pos, beats, unit, t("ui.meter")));
    const before = info.pickup;
    const wanted = pickup === "keep" ? before : pickup;
    const pickupChanged = before?.beats !== wanted?.beats || before?.unit !== wanted?.unit;
    if (pickupChanged) commands.push(setPickup(wanted, t("ui.pickupLabel")));
    if (commands.length === 0) return;
    const next = commands.reduce((s, c) => c.apply(s), history.song);
    // 못갖춘마디를 켜거나 길이를 바꾸려 했는데 그 길이가 되지 않았으면 (그 길이 안에 박자 바뀜) 까닭을 알린다.
    // 이미 있던 못갖춘마디가 그대로 남은 경우도 있으므로 결과 길이를 바란 길이와 견준다
    const got = pickupOf(next.timeSig) ? next.timeSig.find((x) => x.pickup && cmp(x.at, rat(0)) === 0) : undefined;
    if (pickupChanged && wanted && (got?.beats !== wanted.beats || got.unit !== wanted.unit)) error = t("ui.pickupBlocked");
    if (next === history.song) return;
    commit(commands.length === 1 ? commands[0]! : replaceSong(t("ui.eventTogether"), next));
  }

  /**
   * 어긋난 길이 찾기 창 (3MLE·마비꼬식 r21·b19.·l27 같은 길이). 열려 있는 동안 곡이 바뀌면 다시 찾는다.
   * 3MLE·마비꼬·MML@ 글을 열거나 붙여 넣었을 때 그 글에 찾은 곳이 있으면 저절로 연다 (고치는 것은 사용자가 고른 것만)
   */
  let offgridOpen = $state(false);
  // 여는 곳이 여럿인 창: 이미 열려 다른 창 뒤에 있으면 앞으로 가져온다 (floatWindow.ts)
  function openOffgrid() {
    offgridOpen = true;
    raiseFloat("offgrid");
  }
  function openFoldReview() {
    statusPanel = undefined;
    foldOpen = true;
    raiseFloat("foldReview");
  }
  function openFastRun() {
    statusPanel = undefined;
    fastRunOpen = true;
    raiseFloat("fastRun");
  }
  const offgrid = $derived(offgridOpen && song ? findOffgrid(song) : []);
  function offerOffgrid(opened: Song) {
    if (findOffgrid(opened).length > 0) offgridOpen = true;
  }
  function goToOffgrid(fix: OffgridFix) {
    const track = song?.tracks.find((tr) => tr.id === fix.trackId);
    if (!track) return;
    // 고칠 자리가 음이면 그 음, 쉼표면 그 뒤 첫 음을 고른다
    const note = track.notes.find((n) => cmp(n.start, fix.at) === 0 && (fix.pitch === undefined || n.pitch === fix.pitch)) ?? track.notes.find((n) => cmp(n.start, fix.at) >= 0);
    if (note) return goToCheck(track, note);
    activeTrackId = track.id;
    setCursor(fix.at);
  }
  /** 짧게 듣기(누락음·접힘 고치기 창)를 끝에서 멈추는 타이머 */
  let offgridTimer: ReturnType<typeof setTimeout> | undefined;
  /**
   * from부터 to까지만 들려주고 멈춘다. 멈춤은 이 재생에만 건다 (그 사이 다른 재생을 시작하면 그 재생은 멈추지 않는다).
   * 곡 검사·고치기 창에서 듣는 것이라 듣기 소리를 쓰지 않고 늘 게임 악기 소리로
   */
  function listenExcerpt(target: Song, from: Rat, to: Rat) {
    clearTimeout(offgridTimer);
    offgridTimer = undefined;
    return playback.play(target, toFloat(from), undefined, 1, undefined, { noClicks: true, gameSound: true }).then((ok) => {
      if (!ok) return false;
      stopExcerptAt(target, from, to);
      return true;
    });
  }
  /** 지금 재생(from에 있다)을 to에서 멈추게 한다. 재생 속도만큼 늘이거나 줄여 센다. 앞서 건 멈춤은 버린다 */
  function stopExcerptAt(target: Song, from: Rat, to: Rat) {
    const seconds = (positionToSeconds(target.tempo, to) - positionToSeconds(target.tempo, from)) / playback.rate;
    const run = playback.runs;
    clearTimeout(offgridTimer);
    offgridTimer = setTimeout(() => {
      if (playback.runs === run) stop();
    }, Math.max(0, seconds) * 1000 + 150);
  }
  /**
   * 병합 칸 "들어 보기": 지금 곡이 아닌 곡(병합 전·후·빠지는 음만)을 들려준다. 곡·실행 취소·반복 구간·커서는 바꾸지 않는다.
   * 메트로놈·예비박·원곡 소리는 내지 않는다. range가 있으면 그 마디 구간만 되풀이하고(앱 반복 구간은 쓰지 않는다),
   * 없으면 커서 자리(from을 주면 거기)부터, 앱 반복 구간이 켜져 있으면 그 구간을 되풀이한다.
   * noLoop: 앱 반복 구간을 쓰지 않는다 (지금 곡과 상관없는 공유받은 곡).
   * ownSound: 트랙에 정한 듣기 소리로 (드럼 무늬 넣기).
   * keep: 미리 듣는 중이면 지금 들리던 자리에서 그 소리로 이어 간다 (단추 바꾸기)
   */
  let previewRun = $state<number | undefined>(undefined);
  /** 마지막으로 요청한 미리 듣기 곡. 아직 소리를 준비 중일 때(playback.pending이 이 곡) 창을 닫아도 그 요청을 멈추려고 둔다 */
  let previewPending: Song | undefined;
  const previewing = $derived(playback.playing && previewRun !== undefined && previewRun === playback.runs);
  /** 미리 듣기를 시작한 곳. 듣는 버튼은 자기가 시작한 재생일 때만 눌린 모습이다 (앞서 누른 자리 이름이 남아 있어도 다른 곳의 미리 듣기를 제 것으로 보지 않는다) */
  type PreviewOwner = "ensemble" | "turn" | "order" | "spans" | "phrase" | "drumLoop" | "drumAfter";
  let previewOwner = $state<PreviewOwner | undefined>(undefined);
  const previewingOf = $derived(previewing ? previewOwner : undefined);
  async function listenPreview(target: Song, opts: { from?: Rat | undefined; range?: readonly [Rat, Rat] | undefined; keep?: boolean; noLoop?: boolean; owner?: PreviewOwner; ownSound?: boolean }) {
    // MIDI 건반 녹음 중에는 듣지 않는다 (녹음을 끝내 버리므로)
    if (recordStatus || tapEntry.active) return false;
    clearTimeout(offgridTimer);
    offgridTimer = undefined;
    const seconds = opts.keep && previewing ? playback.now() : undefined;
    const range = opts.range ? ([toFloat(opts.range[0]), toFloat(opts.range[1])] as const) : opts.noLoop ? undefined : loop;
    const start = range ? undefined : seconds !== undefined ? secondsToWhole(target.tempo, seconds) : opts.from ? toFloat(opts.from) : cursor;
    previewRun = undefined;
    previewOwner = opts.owner;
    previewPending = target;
    // 글자 수 맞추기(내보내기 전 맞추기) 창의 미리 듣기는 늘 게임 악기 소리 (듣기 소리를 쓰지 않는다)
    const ok = await playback.play(target, start, range, playRate, range ? seconds : undefined, { noClicks: true, noReference: true, gameSound: !opts.ownSound });
    // 준비하는 사이 멈추거나 다른 재생을 시작했으면 playback.play가 false를 돌려주므로 previewRun을 되살리지 않는다
    if (ok) previewRun = playback.runs;
    return ok;
  }
  /** 1.1 mergeListen: 병합 칸이 알린 빠질 음, 끝이 줄어들 음, 바뀔 주법 묶음. 병합 칸이 열려 있는 동안 세 보기에 표시한다 */
  let mergeShown = $state.raw<MergeShown | undefined>(undefined);
  /** 실험실 fitTrim: 한 장으로 줄이기 칸이 알린, 세 보기에 표시할 것 (칸이 열려 있고 결과가 있을 때만) */
  let trimView = $state.raw<TrimMarks | undefined>(undefined);
  const trimShown = $derived(fitOpen?.tab === "trim" ? trimView : undefined);
  /** 실험실 fitPlan: 곡 전체 계획 칸이 알린 표시 */
  let planView = $state.raw<FitPlanMarks | undefined>(undefined);
  const planShown = $derived(fitOpen?.tab === "plan" ? planView : undefined);
  const mergeGhost = $derived<readonly GhostNote[]>(
    planShown ? planShown.ghosts :
    fitOpen?.tab === "merge"
      ? (mergeShown ? mergeGhosts(mergeShown) : [])
      : (trimShown?.ghosts ?? []).map((n) => ({ start: n.start, dur: n.dur, pitch: n.pitch, kind: "dropped", alert: true })),
  );
  /** 타브·오선보에 표시할 음 id: 빠질 음, 끝이 줄어들 음, 당겨질 음. 바뀌는 주법 묶음의 띠는 세 보기 모두 */
  const mergeMarks = $derived.by<MergeMarks | undefined>(() => {
    if (planShown) return planShown.marks;
    if (trimShown) return { dropped: trimShown.dropped, trimmed: trimShown.trimmed };
    return fitOpen?.tab === "merge" && mergeShown ? mergeMarksOf(mergeShown) : undefined;
  });
  /** 롤·타브에 겹쳐 보일 음: 녹음 중인 음, 병합 미리 보기, 버전 비교, 올려 본 녹음 */
  const viewGhosts = $derived(mergeGhost.length + versionGhost.length + takeGhost.length + tapGhosts.length > 0 ? [...recordLive, ...tapGhosts, ...mergeGhost, ...versionGhost, ...takeGhost] : recordLive);
  /** 병합 칸 미리 듣기를 멈춘다 (준비 중인 미리 듣기도 멈춘다. 다른 재생이면 그대로 둔다) */
  function stopPreview() {
    const preparing = previewPending !== undefined && playback.pending?.song === previewPending;
    if (previewing || preparing) stop();
    previewRun = undefined;
    previewPending = undefined;
  }

  /** 마지막으로 듣기를 누른 자리 (재생이 끝나거나 다른 재생을 시작하면 previewingOf가 풀린다) */
  let ensembleHeard = $state<string | undefined>(undefined);
  const ensembleListening = $derived(previewingOf === "ensemble" ? ensembleHeard : undefined);
  function listenEnsemble(key: string, trackIds: readonly string[] | undefined) {
    if (!song) return;
    if (ensembleListening === key) return stopPreview();
    ensembleHeard = key;
    void listenPreview(heardSong(song, trackIds), { owner: "ensemble" });
  }
  /** 연주 방법 선택의 자리 듣기: 아직 적용하지 않은 곡이라 그 방법의 곡으로 커서부터 듣는다 */
  function listenWay(way: BookWay, key: string, trackIds: readonly string[] | undefined) {
    if (ensembleListening === key) return stopPreview();
    ensembleHeard = key;
    void listenPreview(heardSong(way.plan.song, trackIds), { owner: "ensemble" });
  }
  /** 악보책 나누기 칸의 "넘어가는 자리 들어 보기": 게임에 넣을 두 권의 코드를 이어 그 자리 앞뒤를 듣는다. 듣는 동안 곡이 바뀌면 멈춘다 */
  let turnHeard = $state.raw<{ readonly song: Song; readonly index: number } | undefined>(undefined);
  const turning = $derived(previewingOf === "turn" ? turnHeard?.index : undefined);
  async function listenTurn(target: Song, result: SplitResult, index: number) {
    const same = turning === index;
    stopPreview();
    if (same || !song) return;
    const joined = joinBooks(target, result.parts[index]!, result.parts[index + 1]!, profile, chordsOf);
    turnHeard = { song, index };
    const ok = await listenPreview(joined.song, { from: joined.from, noLoop: true, owner: "turn" });
    if (ok) stopExcerptAt(joined.song, joined.from, joined.to);
    else turnHeard = undefined;
  }
  $effect(() => {
    if (turnHeard && song !== turnHeard.song) untrack(() => {
      if (previewing || playback.pending) stopPreview();
      turnHeard = undefined;
    });
  });
  /** 아직 열지 않은 공유받은 곡 듣기: 지금 곡의 자리·반복 구간과 상관없이 처음부터 */
  function listenShared(target: Song, key: string, trackIds: readonly string[] | undefined) {
    if (ensembleListening === key) return stopPreview();
    ensembleHeard = key;
    void listenPreview(heardSong(target, trackIds), { from: ZERO, noLoop: true, owner: "ensemble" });
  }
  /** 고친 자리 앞뒤 한 박씩을 원래대로 또는 고친 대로 들려준다 (곡 전체 트랙을 같이) */
  function listenOffgrid(fix: OffgridFix, fixed: boolean) {
    if (!song) return;
    const target = fixed ? fixOffgrid([fix]).apply(song) : song;
    const beat = rat(1, 4);
    const from = cmp(fix.at, beat) > 0 ? sub(fix.at, beat) : rat(0);
    const to = add(fix.at, add(sub(fix.landing, fix.start), beat));
    listenExcerpt(target, from, to);
  }
  async function applyOffgrid(fixes: readonly OffgridFix[]) {
    // 잠근 트랙이 끼면 묻고, 그래도 하겠다면 잠근 트랙까지 고친다 (조옮김·볼륨 일괄 조정과 같음)
    const locked = lockedNames(fixes.map((f) => f.trackId));
    if (locked && !(await askLocked(locked))) return;
    // 일부러 박자 칸으로 옮기는 편집 (격자 맞추기와 같이 굳음 검사를 건너뛴다)
    runIfChanged(retimed(fixOffgrid(fixes, t("ui.offgrid"))));
  }

  /**
   * 접힘 검토 창 (곡 메뉴, 곡 검사의 접힘 줄). 실측 음역 밖이라 게임이 접어 내는 음이 있는 구간마다
   * 구간째 옥타브를 옮기는 방법을 견준다. 열려 있는 동안 곡이 바뀌면 다시 본다
   */
  let foldOpen = $state(false);
  /** 곡 검사와 같은 악기 해석 (번호로만 아는 악기는 실제 악기로) */
  const foldInstrumentOf = $derived((track: Track) => {
    const ref = trackInstrument(song!, track);
    return canonicalOf(ref.canonical, ref.program, ref.packId) ?? ref.canonical;
  });
  const folds = $derived(foldOpen && song ? reviewFolds(song, profile, foldInstrumentOf) : []);
  function goToFold(phrase: FoldPhrase) {
    const track = song?.tracks.find((tr) => tr.id === phrase.trackId);
    const note = track?.notes.find((n) => n.id === phrase.noteIds[0]);
    if (track && note) goToCheck(track, note);
  }
  /** 구간과 앞뒤 한 박을 그대로 또는 옮긴 대로 들려준다 (곡 전체 트랙을 같이) */
  function listenFold(phrase: FoldPhrase, shift: number) {
    if (!song) return;
    const target = applyFoldShifts(song, [{ phrase, shift }])?.apply(song) ?? song;
    const beat = rat(1, 4);
    const from = cmp(phrase.start, beat) > 0 ? sub(phrase.start, beat) : rat(0);
    const to = add(phrase.end, beat);
    listenExcerpt(target, from, to);
  }
  async function applyFolds(picks: readonly { phrase: FoldPhrase; shift: number }[]) {
    if (!song) return;
    const locked = lockedNames(picks.filter((p) => p.shift !== 0).map((p) => p.phrase.trackId));
    if (locked && !(await askLocked(locked))) return;
    const command = applyFoldShifts(song, picks, t("ui.foldReview"));
    if (command) runIfChanged(command);
  }

  /**
   * 연주 누락음 고치기 창 (곡 → 검사, 곡 검사의 연주 누락음 줄, 곡 교정 창). 열려 있는 동안 곡이 바뀌면 다시 본다
   */
  let fastRunOpen = $state(false);
  /** 고치기 계획: 검사와 같은 실제 악기, 잠근 트랙의 음은 빼지 않는다 */
  function planVoice(s: Song, choice: VoiceFixChoice): VoiceFixPlan {
    return planVoiceFix(s, profile, { canonicalOf, locked: lockedIds, ...choice });
  }
  /** 주선율 먼저 시작 (틱밀기) 계획: 같은 실제 악기, 잠근 트랙은 밀지 않는다 */
  function planShift(s: Song, choice: VoiceShiftChoice): VoiceShiftPlan {
    return planVoiceShift(s, profile, { canonicalOf, locked: lockedIds, ...choice });
  }
  /** 세 보기에 보일 뺄 음과 끝을 줄일 음 (고치기 창이 열려 있는 동안) */
  let voiceEdits = $state.raw<VoiceEdits | undefined>(undefined);
  /** 연주 누락음 표시: 곡 검사가 찾은 자리 그대로 (세 보기가 같은 표를 그린다) */
  const voiceMarks = $derived(analysis ? voiceMarksOf(analysis.voice, profile, voiceEdits) : undefined);
  /** 고치기 창의 자리. 검사가 잠깐 미뤄져도 창은 지금 곡으로 센다 */
  const voicePlaces = $derived(fastRunOpen && song ? voiceDrops(song, profile, { canonicalOf }) : []);
  /** 자리로 가서 빠질 음(정할 수 없으면 후보 모두)을 고른다 */
  function goToVoice(place: VoicePlace) {
    const first = place.notes[0];
    const track = song?.tracks.find((tr) => tr.id === first?.trackId);
    const note = track?.notes.find((n) => n.id === first?.noteId);
    if (track && note) goToCheck(track, note, place.notes.map((n) => n.noteId));
  }
  /** 자리 앞뒤 2마디를 게임에서 나는 대로 (빠질 음을 빼고) 들려준다. 보통 재생은 바꾸지 않는다 */
  function listenVoicePlace(target: Song, place: VoicePlace) {
    const bar = barAt(target.timeSig, place.at);
    const from = Math.max(barAt(target.timeSig, ZERO), bar - 2);
    void listenExcerpt(songWithDrops(target, profile, { canonicalOf }), barBounds(target.timeSig, from)[0], barBounds(target.timeSig, bar + 2)[1]);
  }
  /** 자리마다 표시 마커를 넣는다 (음은 그대로, 실행 취소 한 칸). 전에 넣은 표시 마커는 모두 바꾸고, 같은 순간의 자리는 마커 하나로 모은다 */
  function voiceMarkers(places: readonly VoicePlace[]): { at: Rat; label: string }[] {
    const voices = profile.voiceLimit?.voices ?? 0;
    const marks: { at: Rat; label: string }[] = [];
    for (let i = 0; i < places.length; ) {
      const here = places.filter((p, k) => k >= i && cmp(p.at, places[i]!.at) === 0);
      const drop = here.filter((p) => p.level === "drop");
      const list = (drop.length > 0 ? drop : here).map((p) => `${instrumentName(p.instrument)} ${p.level === "drop" ? voices + p.count : voices}/${voices}`).join(", ");
      marks.push({ at: here[0]!.at, label: t(drop.length > 0 ? "ui.voiceMarkDropName" : "ui.voiceMarkNearName", { list }) });
      i += here.length;
    }
    return marks;
  }
  function markVoicePlaces(places: readonly VoicePlace[]) {
    const marks = voiceMarkers(places);
    if (runIfChanged(setCheckMarkers(marks, t("ui.fastRunFix")))) flash(marks.length > 0 ? t("ui.voiceMarkDone", { n: marks.length }) : t("ui.voiceMarkCleared"));
  }
  /** 연주 누락음 고치기 창에서 마지막으로 바꾼 뒤의 곡. 창을 닫으면 비운다 */
  let voiceAfter: Song | undefined;
  $effect(() => {
    if (!fastRunOpen) voiceAfter = undefined;
  });
  /** 연주 누락음 고치기 창의 작업을 넣는다. 창을 연 채 이어서 적용하면 처음 바꾸기 전 곡 하나만 버전으로 남긴다 */
  function commitVoice(command: Command): Song | undefined {
    const next = commitBig(voiceAfter && history?.song === voiceAfter ? undefined : "voiceFix", command);
    if (next) voiceAfter = next;
    return next;
  }
  /** 고치기 적용 (실행 취소 한 칸). mark면 남은 자리에 마커를 함께 넣는다. 계획이 이미 잠근 트랙을 뺐지만, 적용 직전에도 막는다 */
  function applyVoiceFix(plan: VoiceFixPlan, choice: VoiceFixChoice, mark: boolean, shift?: VoiceShiftPick): boolean {
    const faults = plan.faults ?? shift?.plan.faults;
    if (faults) flash(t("ui.planFault", { rules: faultRules(faults) }));
    if (!history || (plan.after === plan.before && !shift) || history.song !== plan.before || faults) return false;
    if (![...plan.removed, ...plan.cut].every((n) => editable(n.trackId)) || !shiftEditable(shift)) return false;
    const label = t("ui.fastRunFix");
    const marks = mark ? voiceMarkers(plan.open) : undefined;
    if (!commitVoice(voiceFixCommand(plan, (s) => planVoice(s, choice), label, (s) => {
      const moved = shift ? (s === shift.plan.before ? shift.plan : planShift(s, shift.choice)).after : s;
      return marks ? setCheckMarkers(marks, label).apply(moved) : moved;
    }))) return false;
    const left = plan.open.length;
    const done = plan.cut.length > 0 ? t("ui.voiceFixDoneCut", { n: plan.removed.length, cut: plan.cut.length, left }) : t("ui.voiceFixDone", { n: plan.removed.length, left });
    flash(shift ? `${done} ${shiftDone(shift)}` : done);
    return true;
  }
  const shiftEditable = (shift: VoiceShiftPick | undefined) => !shift || shift.plan.shifts.every((s) => s.trackIds.every((id) => editable(id)));
  const shiftDone = (shift: VoiceShiftPick) => t("ui.voiceShiftDone", { n: shift.plan.shifts.reduce((n, s) => n + s.noteIds.length, 0) });
  /** 음은 빼지 않고 주선율만 먼저 시작하게 민다 (실행 취소 한 칸) */
  function applyVoiceShift(shift: VoiceShiftPick): boolean {
    if (!history || history.song !== shift.plan.before || shift.plan.faults || shift.plan.shifts.length === 0 || !shiftEditable(shift)) return false;
    if (!commitVoice(voiceShiftCommand(shift.plan, (s) => planShift(s, shift.choice), t("ui.voiceShift")))) return false;
    flash(shiftDone(shift));
    return true;
  }
  /** 고치기 창의 한 옥타브 옮기기: 목록에 센 것과 같은 계산으로 옮긴다 (실행 취소 한 칸). 받아들일 수 없으면 없음 */
  function voiceOctaveSong(s: Song, shift: OctaveShift, options: Pick<OctaveOptions, "within" | "melody">): Song | undefined {
    return octaveSong(s, profile, shift, { canonicalOf, locked: lockedIds, ...options });
  }
  function applyVoiceOctave(shift: OctaveShift, options: Pick<OctaveOptions, "within" | "melody">): boolean {
    if (!history || !editable(shift.trackId)) return false;
    const before = history.song;
    const after = voiceOctaveSong(before, shift, options);
    if (!after || !commitVoice(octaveCommand(before, after, (s) => voiceOctaveSong(s, shift, options), t("ui.voiceOctave")))) return false;
    flash(t("ui.voiceOctaveDone", { name: trackLabel(shift.trackId), n: shift.notes }));
    return true;
  }

  /**
   * 곡 교정 창 (실험실 songFix). 곡 검사의 찾기·고치기를 범위째 모아 한 번에 건다 (song-fix.ts). 열려 있는 동안 곡이 바뀌면 다시 센다.
   * 실험실을 끄면 닫는다
   */
  let songFixOpen = $state(false);
  $effect(() => {
    if (!labs.on && songFixOpen) songFixOpen = false;
  });
  function openSongFix() {
    if (!song) return;
    statusPanel = undefined;
    songFixOpen = true;
    raiseFloat("songFix");
  }
  function goToSongFix(hit: SongFixHit) {
    const track = song?.tracks.find((tr) => tr.id === hit.trackId);
    if (!track) return;
    const note = (hit.noteId ? track.notes.find((n) => n.id === hit.noteId) : undefined) ?? track.notes.find((n) => cmp(n.start, hit.at) >= 0);
    if (note) return goToCheck(track, note);
    activeTrackId = track.id;
    setCursor(hit.at);
  }
  /** 고른 자리의 마디와 다음 마디를 들려준다 (곡 전체 트랙을 같이, 어긋난 길이 창과 같은 짧게 듣기) */
  function listenSongFix(target: Song, hit: SongFixHit) {
    const bar = barAt(target.timeSig, hit.at);
    listenExcerpt(target, barBounds(target.timeSig, bar)[0], barBounds(target.timeSig, bar + 1)[1]);
  }
  function applySongFix(plan: SongFixPlan, replan: (s: Song) => SongFixPlan) {
    if (!history || plan.after === plan.before) return;
    // 잠근 트랙은 계획이 이미 뺐지만, 적용 직전에도 막는다
    if (!changedTrackIds(plan.before, plan.after).every((id) => editable(id))) return;
    const before = [...plan.chars.before.values()].reduce((a, b) => a + b, 0);
    const after = [...plan.chars.after.values()].reduce((a, b) => a + b, 0);
    // 고친 곳: 곡을 바꾼(켠) 항목의 자리 수
    let n = 0;
    let prev = plan.before;
    for (const p of plan.passes) {
      if (p.song !== prev) n += p.hits.length;
      prev = p.song;
    }
    if (!commitBig("songFix", songFixCommand(plan, replan, t("ui.songFix")))) return;
    flash(t("ui.songFixDone", { n, before, after }));
  }

  /** 음 목록 (보기 메뉴): 고른 트랙의 음을 키보드·화면 낭독기로 찾아 고르는 길 */
  let noteListOpen = $state(false);

  /** 곡 검사 위치로: 그 트랙을 고르고, 롤을 그 음으로 옮기고, MML 글에서도 그 자리를 보여 준다 */
  function goToCheck(track: Track, note: Note, ids: readonly string[] = [note.id]) {
    activeTrackId = track.id;
    setCursor(note.start);
    roll?.reveal(toFloat(note.start), note.pitch, note.id);
    staff?.revealPlace(note.start);
    if (viewMode === "tab") {
      tab?.moveCursorTo(note.start);
      tab?.revealCursor();
    }
    pickNote(track.id, note, false);
    // 고른 트랙이 보기에 닿은 뒤 세 보기에서 같은 음을 고른다
    void tick().then(() => {
      if (viewMode === "tab") tab?.selectIds(ids);
      else if (ids.length === 1) (viewMode === "roll" ? roll : staff)?.selectIds(ids);
      else (viewMode === "roll" ? roll : staff)?.selectIdsAcross(ids);
    });
  }

  /**
   * 자리가 든 마디의 마디선에서 한 마디(그 마디 박자표 기준)를 넣거나 뺀다: 넣기는 그 마디 앞에 빈 마디, 빼기는 그 마디 통째.
   * 자리가 마디 가운데(음 가운데)여도 마디선에서 하므로 넣고 빼면 늘 원래대로 돌아온다 (1.1.0-beta.8. 전에는 자리 그대로 넣고 빼서,
   * 넣기는 걸친 음 뒤에 빈 자리가 생기고 빼기는 그 음을 잘라 둘이 어긋났다). 자리가 없으면 곡 처음 (⏮를 누른 뒤나 곡을 막 열었을 때).
   * 도구줄 단추·⋯ 메뉴·곡 메뉴·단축키가 모두 여기를 지난다
   */
  function editBar(kind: "insert" | "delete") {
    if (!history) return;
    const at = placeBarStart(history.song.timeSig, placeForCommand());
    // 뺄 때는 그 마디의 실제 길이만 (박자가 마디 중간에 바뀌면 짧은 마디다. 박자표 길이로 빼면 다음 마디 음까지 지워진다)
    const here = meterMap(history.song.timeSig).barAt(at);
    const bar = kind === "insert" ? meterGrid(here.sig).measure : sub(here.end, here.start);
    // 원곡·배경 영상보다 앞(또는 곡 처음)이면 그 위치도 함께 옮긴다.
    // 원곡·영상이 울리는 가운데를 넣거나 뺐으면 그 자리부터 어긋난다고 알린다
    const plan = kind === "insert" ? insertPlan(history.song, at, bar) : deletePlan(history.song, [[at, add(at, bar)]]);
    const command = kind === "insert" ? insertTime(at, bar, t("ui.insertBar")) : deleteTime(at, bar, t("ui.deleteBar"));
    const lost = kind === "delete" ? lostOpenMemos(history.song, command.apply(history.song)) : 0;
    const notice = [barEditOffNotice(kind, plan), lost > 0 ? t("ui.deleteBarsMemos", { count: lost }) : ""].filter(Boolean).join(" ");
    const moveFixed = (list: readonly Rat[]) => (kind === "insert" ? fixedAfterInsert(list, at, bar) : fixedAfterDelete(list, [[at, add(at, bar)]]));
    if (commitBarEdit(command, plan, moveFixed) && notice) flash(notice);
  }

  /** 고른 마디 지우기 창 (곡 메뉴). 볼륨 창처럼 반복 구간이나 적은 마디로 고르고, 모든 트랙에서 지운 뒤 뒤를 당긴다 */
  let deleteBarsOpen = $state(false);

  async function applyDeleteBars(bars: readonly BarRange[]) {
    const before = history?.song;
    if (!before || picking) return;
    const label = t("ui.deleteBars");
    const after = deleteBars(bars, label).apply(before);
    if (after === before) return;
    const locked = lockedNames(changedTrackIds(before, after));
    if (locked && !(await askLocked(locked))) return;
    const spans = barSpans(before, bars);
    commitBarEdit(replaceSong(label, after, deleteSpansTime(spans)), deletePlan(before, spans), (list) => fixedAfterDelete(list, spans));
  }

  /** 일시정지: 지금 재생 자리를 자리(커서)로 두고 멈춘다. 다시 재생하면 그 자리부터. 타브는 가장 가까운 칸에 맞춘다 (lib/place.ts) */
  function pause() {
    if (playhead !== undefined && !loop) {
      const at = pausePlace(viewMode, playhead, division);
      if (typeof at === "number") cursor = at;
      else setCursor(at);
    }
    stop();
  }

  // ── 곡 전체 미니맵 (SongMinimap.svelte). 보기와의 약속은 둘뿐이다: 보기가 보이는 구간을 알리고, 앱이 시킨 시간으로 옮긴다 ──
  let viewPaneWidth = $state(0);
  let viewPaneHeight = $state(0);

  // ---- 소리 지도: 타브·오선보 옆에 나란히 여는 피아노롤 ----
  const allTrackIds = $derived(new Set(song?.tracks.map((tr) => tr.id) ?? []));
  /** 나란히 연 피아노롤 (보기만): 타브·오선보가 보는 자리와 선택한 음을 따라간다 */
  let besideRoll: PianoRoll | undefined = $state(undefined);
  /** 넓으면 좌우로, 좁고 키가 크면(세워 둔 아이패드) 위아래로 놓는다. 폰처럼 둘 다 모자라면 나란히 두지 않고 피아노롤로 보낸다 */
  const besideWide = $derived(viewPaneWidth / remPx >= 56);
  const besideFits = $derived(besideWide || viewPaneHeight / remPx >= 30);
  const besideShown = $derived(soundMapShown && soundMapBeside && viewMode !== "roll" && besideFits);
  $effect(() => {
    const at = shownPlace?.start;
    if (besideRoll && at !== undefined && !playing) besideRoll.showTime(at);
  });
  $effect(() => {
    const ids = [...selectedIds];
    void activeTrackId;
    const beside = besideRoll;
    if (beside) untrack(() => beside.selectIds(ids));
  });

  // 화음 이름 줄 (실험실 chordRow, chordRow.svelte.ts): 세 보기가 같은 목록을 받아 그린다. 곡은 바꾸지 않는다
  const chordRow = createChordRow(() => song, () => viewGen);
  /** 화음 이름 줄 두께 어림 (px). 미니맵이 보기 칸 높이를 볼 때 뺀다 */
  const CHORD_ROW_PX = 20;
  /** 롤 녹화 중에는 녹화 판 크기가 바뀌지 않게 막는다 */
  function switchChordRow(): boolean {
    if (!labs.on || rollRecording) return false;
    setChordRow("on", !chordRowOn());
    return true;
  }
  /** 기호로 묶어 보기 (실험실 noteSymbols): 오선보와 타브에서 만든 음을 악보 기호로 그린다 */
  function switchNoteSymbols(): boolean {
    if (!labs.on || rollRecording) return false;
    setNoteSymbols(!noteSymbolsOn());
    return true;
  }
  /** 드럼보로 모아 보기 (실험실 drumStaff): 오선보에서 타악기 트랙을 한 단에 모은다 */
  function switchDrumStaff(): boolean {
    if (!labs.on || rollRecording) return false;
    setDrumStaff(!drumStaffOn());
    return true;
  }
  /** 드럼 소리 이름 보기 (실험실 drumNames): 드럼 트랙을 선택하면 피아노롤 건반에 소리 이름을 적는다 */
  function switchDrumNames(): boolean {
    if (!labs.on || rollRecording) return false;
    setDrumNames(!drumNamesOn());
    return true;
  }
  /** 조표에 맞는 임시표 (실험실 keyNames): 오선보에서 조 밖 음의 이름을 조표와 다음 음에 맞춘다 */
  function switchKeyNames(): boolean {
    if (!labs.on || rollRecording) return false;
    setKeyNames(!keyNamesOn());
    return true;
  }

  /** 오선보 다듬기 (실험실 staffPolish)의 명령 이름 (note.…, lab.…) */
  const NOTATION = ["nameNext", "namePrev", "nameAuto", "ottavaUp", "ottavaDown", "ottavaOff"] as const;
  const notationItem = (id: (typeof NOTATION)[number]): MenuAction => ({ label: t(`cmd.note.${id}`), title: t("ui.labStaffPolishHelp"), hint: keyOf(`note.${id}`), disabled: !song || pickedNotes().length === 0, run: () => run(`note.${id}`) });
  /** 도구 줄 ⋯의 "오선보 표기 ▸" (세 보기 같은 자리) */
  const notationMenu: MenuItem | undefined = $derived(
    labs.on && song
      ? {
          label: t("ui.menuNotation"),
          items: NOTATION.flatMap((id) => [
            ...(id === "ottavaUp" ? [{ separator: true } as const] : []),
            notationItem(id),
          ]).concat({ separator: true }, (["printLine", "printPage", "printClear"] as const).map(printBreakItem)),
        }
      : undefined,
  );
  /** 음에 적는 방법만 바꾼다 (임시표 이름, 옥타브 표시). 잠근 트랙이 끼면 통째로 하지 않는다. 다른 보기에서는 오선보에 보인다고 알린다 */
  function markNotes(plan: readonly NoteMarkChange[] | undefined, none: MessageKey, label: string, done: MessageKey, elsewhere: MessageKey): boolean {
    if (plan === undefined) {
      refuse(t(none));
      return true;
    }
    // 음은 그대로라 쓴 MML 원문을 지킨다 (editNotesMany는 원문을 버리고 다시 쓴다)
    if (plan.length > 0 && (!history || picking || !plan.every((c) => editable(c.trackId)) || commit(setNoteMarks(plan, label)) === undefined)) return true;
    flash(t(viewMode === "staff" ? done : elsewhere));
    return true;
  }
  function renameAccidentals(dir: 1 | -1 | 0): boolean {
    if (!labs.on || !song || rollRecording) return false;
    return markNotes(planRename(song, new Set(pickedNotes().map((n) => n.id)), dir, keyNamesOn()), "ui.nameNone", t("ui.nameChange"), "ui.nameChanged", "ui.nameChangedElsewhere");
  }
  function markOttava(mark: OttavaMark | undefined): boolean {
    if (!labs.on || !song || rollRecording) return false;
    const plan = planOttava(song, new Set(pickedNotes().map((n) => n.id)), mark, viewMode === "staff" ? staff?.shownStaff() : undefined);
    return mark
      ? markNotes(plan, "ui.ottavaNone", t(mark === "8va" ? "cmd.note.ottavaUp" : "cmd.note.ottavaDown"), "ui.ottavaAdded", "ui.ottavaAddedElsewhere")
      : markNotes(plan, "ui.ottavaNone", t("cmd.note.ottavaOff"), "ui.ottavaRemoved", "ui.ottavaRemoved");
  }
  /** 파트로 볼 때와 인쇄할 때의 설정 (실험실 scoreParts): 현악기를 한 단에 모으기, 소리 나는 높이로 적기 */
  function switchPartPref(which: PartPref): boolean {
    if (!labs.on || rollRecording) return false;
    setPartPref(which, !partPrefs[which]);
    return true;
  }

  /** 본보기 악보 띠가 떠 있으면 세로 자리가 모자라 숨긴다 */
  const minimapNow = $derived(minimapOn(viewportWidth / remPx) && !modelBandShown ? minimapShape((viewPaneHeight - (chordRow.view ? CHORD_ROW_PX : 0)) / remPx, viewPaneWidth / remPx, lowShell) : "hidden");
  function showTimeAt(start: number) {
    if (viewMode === "roll") roll?.showTime(start);
    else if (viewMode === "tab") tab?.showTime(start);
    else staff?.showTime(start);
  }
  /** 미니맵 위 휠. 오선보는 줄 단위라 제 스크롤을 그대로 굴린다 */
  function minimapWheel(delta: number, width: number) {
    if (viewMode === "staff") staff?.scrollBy(delta);
    else if (shownPlace && width > 0) showTimeAt(Math.max(0, shownPlace.start + (delta / width) * shownPlace.span));
  }
  /** 롤 녹화 중에는 녹화 판 크기가 바뀌지 않게 막는다 (옆 칸 여닫기와 같게) */
  function switchMinimap(): boolean {
    if (rollRecording) return false;
    toggleMinimap(viewportWidth / remPx);
    return true;
  }

  /** 롤 위 마디 번호 줄을 누르면 그 자리로 커서, 재생 중이면 거기서부터 이어 재생 */
  function seek(time: number) {
    cursor = time;
    if (playing) void play();
  }

  // 전체 음량 (기억)
  const MASTER_KEY = "mmlce.masterVolume";
  const initialMasterVolume = loadStored(MASTER_KEY, (raw) => {
    const v = raw === null ? NaN : Number(raw);
    return Number.isFinite(v) ? Math.min(MASTER_MAX, Math.max(0, v)) : 1;
  });
  let masterVolume = $state(initialMasterVolume);
  function setMasterVolume(v: number) {
    masterVolume = v;
    engine.setMasterVolume(v);
    saveStored(MASTER_KEY, String(v));
  }
  engine.setMasterVolume(initialMasterVolume);

  // 악기별 음량 (dB, 팩 이름#번호 → 값). 이 기기에만 기억하고 곡 파일에는 넣지 않는다
  const GAINS_KEY = "mmlce.instrumentGains";
  const initialGains = loadStored<InstrumentGains>(GAINS_KEY, (raw) => {
      try {
        const v: unknown = raw ? JSON.parse(raw) : {};
        if (!v || typeof v !== "object") return {};
        return Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === "number" && Number.isFinite(e[1])));
      } catch {
        return {};
      }
    });
  let instrumentGains = $state.raw<InstrumentGains>(initialGains);
  function setInstrumentGain(key: string, db: number) {
    const next = { ...instrumentGains };
    if (db === 0) delete next[key];
    else next[key] = db;
    instrumentGains = next;
    engine.setInstrumentGains(next);
    saveStored(GAINS_KEY, JSON.stringify(next));
  }
  engine.setInstrumentGains(initialGains);

  // 화면 싱크 보정(ms, 기억): 재생선이 소리보다 앞서거나 늦으면 맞춘다
  const SYNC_KEY = "mmlce.syncOffsetMs";
  const initialSyncOffset = loadStored(SYNC_KEY, (raw) => {
    const v = raw === null ? NaN : Number(raw);
    return Number.isFinite(v) ? Math.min(1000, Math.max(-1000, Math.round(v))) : 0;
  });
  let syncOffsetMs = $state(initialSyncOffset);
  engine.syncOffset = initialSyncOffset / 1000;
  function setSyncOffset(ms: number) {
    syncOffsetMs = Math.min(1000, Math.max(-1000, Math.round(ms)));
    engine.syncOffset = syncOffsetMs / 1000;
    saveStored(SYNC_KEY, String(syncOffsetMs));
  }

  // 트랙 패널: 롤 오른쪽(세로 화면은 아래)에 두고, 가운데 경계를 끌어 크기를 바꾼다 (기억)
  const SIDE_KEY = "mmlce.sideBySide";
  const PANE_KEY = "mmlce.paneWidth";
  const SHARE_KEY = "mmlce.rollShareV";
  const PANE_DEFAULT = 440;
  const PANE_MIN = 320;
  const ROLL_MIN = 480;
  const initialSide = loadStored(SIDE_KEY, (raw) => {
    const v = parseJson(raw) as { on?: unknown; share?: unknown } | undefined;
    return v && typeof v.on === "boolean" && typeof v.share === "number" ? { on: v.on, share: v.share } : { on: true, share: 55 };
  });
  let sideBySide = $state(initialSide.on);
  let paneWidth = $state(
    loadStored(PANE_KEY, (raw) => {
      const v = raw === null ? NaN : Number(raw);
      return Number.isFinite(v) ? Math.max(PANE_MIN, Math.round(v)) : PANE_DEFAULT;
    }),
  );
  // 세로 화면에서 롤이 차지하는 높이(%)
  let rollShareV = $state(
    loadStored(SHARE_KEY, (raw) => {
      const v = raw === null ? NaN : Number(raw);
      return Number.isFinite(v) && v >= ROLL_SHARE_MIN && v <= ROLL_SHARE_MAX ? Math.round(v) : 46;
    }),
  );
  // 패널 위치: 아래(3MLE식, 키보드용) / 옆(마우스·터치용). 세로 화면은 설정과 상관없이 위아래 분할
  const DOCK_KEY = "mmlce.paneDock";
  const EDITOR_KEY = "mmlce.editorHeight";
  const EDITOR_DEFAULT = 300;
  const EDITOR_MIN = 160;
  const ROLL_MIN_H = 240;
  let paneDock = $state<"right" | "bottom">(loadStored(DOCK_KEY, (raw) => (raw === "right" || raw === "bottom" ? raw : coarsePointer ? "right" : "bottom")));
  let editorHeight = $state(
    loadStored(EDITOR_KEY, (raw) => {
      const v = raw === null ? NaN : Number(raw);
      return Number.isFinite(v) ? Math.max(EDITOR_MIN, Math.round(v)) : EDITOR_DEFAULT;
    }),
  );
  /** 새 배치는 저장한 "패널 오른쪽"을 지우지 않고 무시한다: 편집기는 늘 롤 아래 */
  const dockNow = $derived<"right" | "bottom">(shell2 ? "bottom" : paneDock);
  const bottom = $derived(!portrait && dockNow === "bottom");
  function setDock(d: "right" | "bottom") {
    paneDock = d;
    saveStored(DOCK_KEY, d);
  }
  function toggleSideBySide() {
    sideBySide = !sideBySide;
    saveStored(SIDE_KEY, JSON.stringify({ on: sideBySide, share: initialSide.share }));
  }
  let dividerFrom: { x: number; y: number; width: number; share: number; eh: number; box: DOMRect; maxShare: number } | undefined;
  /** 세로 화면 아래 패널 (분할선 한도를 잴 때 쓴다) */
  let listPaneEl = $state<HTMLElement | undefined>(undefined);
  /** 세로 화면 롤 몫의 위 한도: 아래 패널이 트랙 띠 + 편집기 머리 + 글 두세 줄보다 작아지지 않게 (paneSplit.ts) */
  function rollShareLimit(box: DOMRect): number {
    return listPaneEl ? maxRollShare(box.height, paneMinHeight(listPaneEl)) : ROLL_SHARE_MAX;
  }
  function ondividerdown(e: PointerEvent) {
    const box = (e.currentTarget as HTMLElement).parentElement!.getBoundingClientRect();
    dividerFrom = { x: e.clientX, y: e.clientY, width: paneWidth, share: rollShareV, eh: editorHeight, box, maxShare: portrait ? rollShareLimit(box) : ROLL_SHARE_MAX };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function ondividermove(e: PointerEvent) {
    if (!dividerFrom) return;
    if (bottom) {
      // 아래 편집기: 위로 끌수록 커진다
      const max = Math.max(EDITOR_MIN, dividerFrom.box.height - ROLL_MIN_H - 10);
      editorHeight = Math.round(Math.min(max, Math.max(EDITOR_MIN, dividerFrom.eh - (e.clientY - dividerFrom.y))));
    } else if (portrait) {
      rollShareV = clampRollShare(dividerFrom.share + ((e.clientY - dividerFrom.y) / Math.max(1, dividerFrom.box.height)) * 100, dividerFrom.maxShare);
    } else {
      // 오른쪽 패널이므로 왼쪽으로 끌수록 넓어진다
      const max = Math.max(PANE_MIN, dividerFrom.box.width - ROLL_MIN - 10);
      paneWidth = Math.round(Math.min(max, Math.max(PANE_MIN, dividerFrom.width - (e.clientX - dividerFrom.x))));
    }
  }
  function ondividerup() {
    if (!dividerFrom) return;
    dividerFrom = undefined;
    saveStored(PANE_KEY, String(paneWidth));
    saveStored(SHARE_KEY, String(rollShareV));
    saveStored(EDITOR_KEY, String(editorHeight));
  }
  // 저장된 몫이 이 화면에서 아래 패널을 너무 작게 하면 불러올 때(세로 화면이 되거나 패널이 생길 때) 맞춘다
  const hasPane = $derived(!!analysis);
  $effect(() => {
    const pane = listPaneEl;
    if (!portrait || !pane || !hasPane) return;
    untrack(() => {
      const box = pane.parentElement?.getBoundingClientRect();
      if (!box) return;
      const max = rollShareLimit(box);
      if (rollShareV > max) rollShareV = max;
    });
  });
  function resetDivider() {
    editorHeight = EDITOR_DEFAULT;
    saveStored(EDITOR_KEY, String(editorHeight));
    paneWidth = PANE_DEFAULT;
    rollShareV = Math.min(46, portrait && listPaneEl?.parentElement ? rollShareLimit(listPaneEl.parentElement.getBoundingClientRect()) : ROLL_SHARE_MAX);
    saveStored(PANE_KEY, String(paneWidth));
    saveStored(SHARE_KEY, String(rollShareV));
  }

  // 이벤트 줄 (템포·박자·마커를 롤 위에 표시, 변속 확인용). 템포가 늘 보이게 처음엔 켜 두고, 끄고 켠 것은 기억한다
  const EVENTS_KEY = "mmlce.showEvents";
  let showEvents = $state(loadStored(EVENTS_KEY, (raw) => raw !== "0"));
  $effect(() => {
    saveStored(EVENTS_KEY, showEvents ? "1" : "0");
  });
  /** 피아노롤 도구: 넣기 / 고르기(상자) / 지우개 (터치·펜에서 음 지우기) */
  let rollTool = $state<RollTool>("pen");
  /** 단축키가 있는 피아노롤 도구 (울림 도구는 실험실이라 버튼만 있다) */
  type ToolCommand = "pen" | "select" | "eraser" | "split";
  const TOOL_COMMANDS: readonly ToolCommand[] = ["pen", "select", "eraser", "split"];
  /** 명령 찾기용: 피아노롤 도구 (다른 보기에서는 흐리게) */
  const toolMenu: MenuItem[] = $derived(
    TOOL_COMMANDS.map((tool) => ({ label: t(`cmd.tool.${tool}`), hint: toolKeyOf(tool), checked: viewMode === "roll" && rollTool === tool, disabled: viewMode !== "roll", run: () => void run(`tool.${tool}`) })),
  );
  // 고르기 도구 자물쇠: 풀면 고른 음을 끌어 한꺼번에 옮긴다 (기억, 기본 잠금)
  const SELECT_MOVE_KEY = "mmlce.selectMove";
  let selectMove = $state(loadStored(SELECT_MOVE_KEY, (raw) => raw === "1"));
  function setSelectMove(on: boolean) {
    selectMove = on;
    saveStored(SELECT_MOVE_KEY, on ? "1" : "0");
  }
  // 조표 맞춤 입력: 피아노롤에서 새로 찍고 옮기는 음을 곡의 조표에 맞춘다 (기억, 기본 끔)
  const KEY_LOCK_KEY = "mmlce.keyLock";
  let keyLock = $state(loadStored(KEY_LOCK_KEY, (raw) => raw === "1"));
  function setKeyLock(on: boolean) {
    keyLock = on;
    saveStored(KEY_LOCK_KEY, on ? "1" : "0");
  }
  // 도구줄 조표 칸: 박자 칸과 같은 자리(재생 커서)의 조표. 고치면 그 조표가 시작한 자리(없으면 곡 처음)의 값을 바꾼다
  const keyHere = $derived(song ? keyAt(song.keys, meterPos) : 0);
  function changeKeyHere(fifths: number) {
    if (!history || !song) return;
    runIfChanged(setKeyAt(keyStartAt(song.keys, meterPos), fifths, t("ui.keyLabel")));
  }
  /** 조표 맞춤 글 입력: 편집기 커서 앞 글로 곡 위치를 재어 그 자리 조표의 올림·내림 (트랙 원문 시작 자리를 더한다) */
  function typedKeyAccidental(trackId: string, before: string, letter: string): string {
    const track = song?.tracks.find((tr) => tr.id === trackId);
    const s = song;
    return s && track ? typedAccidental(before, letter, track.mml?.offset, (at) => inputKeyAt(s, track, at), profile.length) : "";
  }
  // 재생 중 피아노롤 건반에 불 켜기 (기억)
  const LIGHT_KEYS_KEY = "mmlce.lightKeys";
  // 기본은 켬 (끈 적이 있으면 "0"이 남는다)
  let lightKeys = $state(loadStored(LIGHT_KEYS_KEY, (raw) => raw !== "0"));
  function toggleLightKeys() {
    lightKeys = !lightKeys;
    saveStored(LIGHT_KEYS_KEY, lightKeys ? "1" : "0");
  }
  // 롤에서 다른 트랙 음을 누르면 그 트랙으로 바꾸기 (기억, 기본 켬)
  const PICK_BG_KEY = "mmlce.pickBackground";
  let pickBackground = $state(loadStored(PICK_BG_KEY, (raw) => raw !== "0"));
  function togglePickBackground() {
    pickBackground = !pickBackground;
    saveStored(PICK_BG_KEY, pickBackground ? "1" : "0");
  }
  // 편집기 여러 개: 트랙 패널 편집기를 위아래로 1~최대치(설정 → 화면, 기본 4)개. 위는 고른 트랙, 아래 칸은 Alt+클릭(또는 메뉴)으로
  // 고른 트랙. 편집기 수와 최대치를 이 브라우저에 기억한다 (예전 "편집기 둘 나란히" 켜짐은 처음 한 번 2개로 옮긴다)
  const EDITOR_COUNT_KEY = "mmlce.editorCount";
  const EDITOR_MAX_KEY = "mmlce.editorMax";
  const DUAL_KEY = "mmlce.dualEditor";
  /** 최대치를 고를 수 있는 끝: 한 악보 트랙 수 (게임 한도) */
  const editorLimit = $derived(profile.maxChordsPerPlayer);
  let editorMax = $state(untrack(() => loadStored(EDITOR_MAX_KEY, (raw) => parseEditorMax(raw, profile.maxChordsPerPlayer))));
  let editorCountStored = $state(
    untrack(() => loadStored(EDITOR_COUNT_KEY, (raw) => parseEditorCount(raw, raw === null ? loadStored(DUAL_KEY, (d) => d) : null, editorMax))),
  );
  saveStored(EDITOR_COUNT_KEY, String(untrack(() => editorCountStored)));
  /** 지금 편집기 수 (최대치·한 악보 트랙 수 안) */
  const editorCount = $derived(Math.max(1, Math.min(editorCountStored, editorMax, editorLimit)));
  function setEditorCount(n: number) {
    editorCountStored = Math.max(1, Math.min(n, editorMax, editorLimit));
    saveStored(EDITOR_COUNT_KEY, String(editorCountStored));
  }
  /** 설정 → 화면: 편집기 최대치. 지금 편집기 수보다 낮추면 편집기 수도 줄인다 */
  function setEditorMax(n: number) {
    editorMax = Math.max(2, Math.min(n, editorLimit));
    saveStored(EDITOR_MAX_KEY, String(editorMax));
    if (editorCountStored > editorMax) setEditorCount(editorMax);
  }
  /** 아래 칸마다 고른 트랙과 바뀐 차례 (Alt+클릭은 가장 오래 안 바꾼 칸을 바꾼다) */
  let extraChosen = $state.raw<(string | undefined)[]>([]);
  let extraStamps = $state.raw<(number | undefined)[]>([]);
  let extraTick = 0;
  /** 아래 칸들에 실제로 여는 트랙 (같은 트랙은 두 칸에 열지 않는다) */
  const extraTrackIds = $derived(song ? fillEditorTracks(song.tracks.map((tr) => tr.id), activeTrackId, extraChosen, editorCount) : []);
  function openSecond(trackId: string) {
    if (trackId === activeTrackId || extraTrackIds.includes(trackId)) return;
    if (editorCount <= 1) {
      setEditorCount(2);
      extraChosen = [trackId];
      extraStamps = [++extraTick];
      return;
    }
    const slot = oldestEditor(extraStamps, Math.max(1, extraTrackIds.length));
    extraChosen = extraTrackIds.map((id, k) => (k === slot ? trackId : id));
    extraStamps = extraTrackIds.map((_, k) => (k === slot ? ++extraTick : extraStamps[k]));
  }
  /** 아래 칸 하나 닫기: 그 칸만 빠지고 편집기 수가 하나 준다 (남은 칸 트랙은 그대로) */
  function closeExtra(index: number) {
    extraChosen = extraTrackIds.filter((_, k) => k !== index);
    extraStamps = extraTrackIds.map((_, k) => extraStamps[k]).filter((_, k) => k !== index);
    setEditorCount(editorCount - 1);
  }
  // 아래 칸에 연 트랙을 위에서 고르면 그 칸에 원래 위 트랙을 넣는다 (같은 트랙이 두 번 열리지 않게)
  let prevActive: string | undefined;
  let shownExtras: string[] = [];
  $effect(() => {
    const now = activeTrackId;
    untrack(() => {
      const swapped = swapIntoEditors(shownExtras, prevActive, now);
      if (swapped) {
        const slot = shownExtras.indexOf(now!);
        extraChosen = swapped;
        extraStamps = swapped.map((_, k) => (k === slot ? ++extraTick : extraStamps[k]));
      }
      prevActive = now;
    });
  });
  $effect(() => {
    shownExtras = extraTrackIds;
  });

  /** 새로 넣는 음의 v (피아노롤·타브 같이). undefined = 앞 음 v 이어받기 */
  let inputVolume = $state<number | undefined>(undefined);
  /** 피아노롤에서 고른 음들의 v (서로 다르면 null, 고른 음이 없으면 undefined) */
  /** 피아노롤에서 고른 음 (상태줄 음 정보) */
  const selectedNotes = $derived(editor?.selection() ?? []);
  // 실험실 소리 줄어듦: 고른 음 하나가 끝날 때 얼마나 작아졌는지 (상태줄)
  // 고른 음이 든 트랙 (타브는 여러 트랙에서 고르고 고른 트랙을 바꾸지 않으므로 그 음의 트랙 악기로 센다)
  const selectedTrack = $derived.by(() => {
    const picks = pickedNotes();
    if (!song || picks.length === 0) return activeTrack;
    const first = picks[0]!;
    const owner = song.tracks.find((tr) => tr.notes.includes(first)) ?? song.tracks.find((tr) => tr.notes.some((n) => n.id === first.id));
    return owner && picks.every((n) => owner.notes.includes(n) || owner.notes.some((x) => x.id === n.id)) ? owner : activeTrack;
  });
  const selectedEndDb = $derived(
    fadeOn() && song && selectedTrack && pickedNotes().length === 1 ? noteEndFadeDb(profile, song, selectedTrack, pickedNotes()[0]!, canonicalOf) : undefined,
  );
  const selectedIds = $derived(new Set(selectedNotes.map((n) => n.id)));
  /** 도구가 바꿀 음을 정하는 데 넘기는 것 (lib/picked.ts). 도구는 selectedNotes나 보기의 selection()을 직접 읽지 않고 아래 고른 음만 쓴다 */
  const pickInput = $derived.by((): PickedInput | undefined => {
    if (!song) return undefined;
    const across = wideEditor();
    return {
      view: viewMode,
      song,
      activeTrackId,
      selection: selectedNotes,
      wide: across?.selectingTracks() ? across.wideSelection() : [],
      place: cursorExactAt,
      // 타브는 보이는 트랙의 음만 골라진다
      shown: viewMode === "tab" ? undefined : viewMode === "staff" ? staffTracks : rollTracks,
      lineNote: viewMode === "tab" ? tab?.lineNote() : undefined,
    };
  });
  const NO_PICK: Picked = { from: "none", tracks: [], notes: [], hidden: 0 };
  /** 고른 음 전부 (여러 트랙 포함, 시작 순). 자리의 음으로 대신하지 않는다: 바로 하는 키와 창에서 범위를 고르는 도구 */
  const directPicks = $derived(pickInput ? pickedNow(pickInput, TOOL_RULES["edit.snapNotes"]) : NO_PICK);
  /** 길이 키: 타브는 고른 음이 없으면 커서 음 */
  const lengthPicks = $derived(pickInput ? pickedNow(pickInput, TOOL_RULES["edit.lengthSet"]) : NO_PICK);
  /** 주법·꾸밈 창: 고른 음이 없으면 자리의 음 */
  const techPicks = $derived(pickInput ? pickedNow(pickInput, TOOL_RULES["edit.slide"]) : NO_PICK);
  /** 아르페지오: 고른 음이 없으면 자리의 화음 */
  const chordPicks = $derived(pickInput ? pickedNow(pickInput, TOOL_RULES["edit.arpeggio"]) : NO_PICK);
  /** 비슷한 구간 찾기의 원본 */
  const spanPicks = $derived(pickInput ? pickedNow(pickInput, TOOL_RULES["lab.similarSpans"]) : NO_PICK);
  function pickedNotes(): readonly Note[] {
    return directPicks.notes;
  }
  /** 창을 열 수 있는지: 고른 음이 모두 보이지 않는 트랙에 있으면 열려고 할 때 까닭을 알린다 */
  const canTake = (picks: Picked) => picks.notes.length > 0 || picks.hidden > 0;
  /** 창을 열 때 쓸 음. 자리의 음으로 대신하면 그 음을 먼저 골라 무엇이 바뀔지 보이게 한다 */
  function takePicked(picks: Picked): Picked | undefined {
    if (picks.notes.length === 0) {
      if (picks.hidden > 0) refuse(t("ui.toolHiddenOnly"));
      return undefined;
    }
    if (picks.from === "place") {
      placeForCommand();
      selectNoteIds(picks.notes.map((n) => n.id));
    }
    return picks;
  }
  /** 다시 고치기 창의 대상 줄 (만들 때 고른 음) */
  function targetOfNotes(of: Song, notes: readonly Note[]): string[] {
    return targetLines(t, of.timeSig, soundPicks(of, pickedNow({ view: "roll", song: of, activeTrackId, selection: notes }, TOOL_RULES["edit.snapNotes"])));
  }
  /** 주법·꾸밈 창이 계산할 곡과 고른 음: 같은 높이를 &로 이은 조각은 한 음으로 (lib/soundPicks.ts). 다시 고치기면 원래 음으로 되돌린 곡에서 */
  const fusedOf = (target: { readonly picked: readonly Note[]; readonly redo?: MadeRedo }): FusedSounds => fuseSounds(target.redo?.base ?? song!, target.picked);
  /** 타브에서 열면 고른 음마다 보이는 줄·프렛 (이어 울려 숫자가 없는 음은 빠진다). 다른 보기면 undefined */
  function tabSpotsOf(notes: readonly Note[]): Map<string, { fret: number; string: number }> | undefined {
    if (viewMode !== "tab" || !tab) return undefined;
    const out = new Map<string, { fret: number; string: number }>();
    for (const n of notes) {
      const at = tab.positionOf(n.id);
      if (at) out.set(n.id, { fret: at.fret, string: at.string });
    }
    return out;
  }
  const stringsIn = (spots: ReadonlyMap<string, { string: number }>) => new Map([...spots].map(([id, at]) => [id, at.string] as const));
  /** 여러 트랙 고르기가 있는 편집기 (피아노롤·오선보). 타브는 원래 보이는 트랙을 모두 고른다 */
  function wideEditor() {
    return viewMode === "roll" ? roll : viewMode === "staff" ? staff : undefined;
  }
  /** 일괄 도구가 고른 음 범위를 다른 트랙까지 넓혀 쓰는지 (편집기 하나로는 바꿀 수 없다) */
  const pickingAcross = () => !!wideEditor()?.selectingTracks();

  // ── 고르기 범위 (lib/selectScope.ts, 1.1.0-beta.8) ──
  /**
   * 이 보기에 보이는 트랙 (범위 셈용). 롤·오선보 = 롤 레이어·눈 끈 트랙을 뺀 것 (오선보도 이 트랙들을 그린다), 타브 = 이 악보의 켜진 트랙
   */
  function scopeShown(): readonly ScopeTrack[] {
    if (!song || !activeTrackId) return [];
    // "이 악보"는 실제 악보 묶음(scoreGroups: 같은 연주자도 화음 한도마다 나뉜다)으로 센다 (Codex 지적)
    const scoreOf = new Map(groups.flatMap((g) => g.trackIds.map((id) => [id, g.number] as const)));
    const withScore = (list: readonly Track[]): ScopeTrack[] => list.map((tr) => ({ id: tr.id, playerId: tr.playerId, notes: tr.notes, score: scoreOf.get(tr.id) }));
    if (viewMode === "tab") {
      const score = scoreOf.get(activeTrackId);
      return withScore(song.tracks.filter((tr) => scoreOf.get(tr.id) === score && !tr.mute));
    }
    const shown = viewMode === "staff" ? staffTracks : rollTracks;
    const keep = shown ? new Set(shown) : undefined;
    return withScore(keep ? song.tracks.filter((tr) => keep.has(tr.id)) : song.tracks);
  }
  /** 그 단계를 고른다. 롤·오선보의 여러 트랙 단계는 이 보기에 보이는 트랙·실제 악보 묶음으로 센 음을 넘긴다 */
  function selectScopeLevel(level: ScopeLevel): boolean {
    if (!editor || !activeTrackId) return false;
    const across = wideEditor();
    if (level === "track" || !across) return editor.selectAll(level);
    across.selectIdsAcross([...scopeIds(scopeShown(), activeTrackId, level)]);
    return true;
  }
  /** Ctrl+A: 지금 고른 것이 그 단계 전부면 한 단계 넓힌다 (트랙 → 악보 → 보이는 모든 트랙). 타브는 악보에서 시작하고 끝난다 */
  function selectAllStep(): boolean {
    if (!editor || !song || !activeTrackId) return false;
    const next = nextLevel(viewMode, scopeShown(), activeTrackId, editor.pickedIds());
    if (next === "top") {
      flash(t("ui.selectTop"));
      return true;
    }
    return selectScopeLevel(next);
  }
  /** 편집 메뉴의 "이 악보 모두 고르기"·"보이는 트랙 모두 고르기" (단축키 없음). 타브는 악보만 */
  function selectLevel(level: "score" | "shown"): boolean {
    if (!editor || (viewMode === "tab" && level === "shown")) return false;
    return selectScopeLevel(level);
  }
  /** 상태줄의 고른 범위 글 ("고른 음 124개 · 지금 트랙" 등) */
  const scopeText = $derived.by(() => {
    if (!song || !activeTrackId || !editor) return undefined;
    const ids = wideEditor() ? new Set(pickedNotes().map((n) => n.id)) : editor.pickedIds();
    if (ids.size === 0) return undefined;
    const s = scopeOf(viewMode, scopeShown(), activeTrackId, ids);
    if (s.level === "track") return t("ui.pickScopeTrack", { n: s.notes });
    if (s.level === "score") return t("ui.pickScopeScore", { n: s.notes, k: s.tracks });
    if (s.level === "shown") return t("ui.pickScopeShown", { n: s.notes, k: s.tracks });
    return s.tracks > 1 ? t("ui.pickScopeTracks", { n: s.notes, k: s.tracks }) : t("ui.pickScopeNotes", { n: s.notes });
  });
  /**
   * 정보 칸에서 넣은 길이를 고른 음 모두에 적용한다. 늘린 음이 고르지 않은 다른 음을 자르거나 지우게 되면
   * 바꾼 뒤 그 수를 알리고 바로 되돌릴 수 있게 한다
   */
  function setSelectedLength(dur: Rat): boolean {
    // 오선보 탭도 입력 3-가부터 상태줄 길이 칸으로 고른 음 길이를 바꾼다
    if (!song || !lengthEditor) return false;
    // 여러 트랙을 함께 골랐으면 길이는 고른 모든 트랙 음에 쓰이므로 모든 트랙 음으로 센다
    const ids = new Set(pickedNotes().map((n) => n.id));
    const lost = overlapNotice(lengthLoss(song.tracks, ids, dur), t);
    const before = history?.song;
    lengthEditor.editSelected((n) => ({ ...n, dur }), t("ui.noteInfoLength"));
    // 잠김·고르기 중·편집 검사로 곡이 안 바뀌었으면 false: 길이 칸을 지금 길이로 되돌린다
    if (history?.song === before) return false;
    if (lost) toastUndo(lost);
    return true;
  }
  /** 고른 음 v를 모두 한 값으로 (도구 줄 "고른 음 v" 목록과 새 배치 살펴보기 칸 막대가 같이 쓴다. 세 보기, 되돌리기 한 칸) */
  function setSelectedVolume(vol: number) {
    editor?.editSelected((n) => (n.vol === vol ? n : { ...n, vol }), "음 볼륨");
  }
  /** 고른 소리(& 사슬은 첫 음, 여러 트랙 고르기 포함)의 v [가장 작은 값, 가장 큰 값]. 섞였으면 "v7-v9"로 보인다 */
  const selectedVolume = $derived.by((): readonly [number, number] | undefined => {
    if (pickedNotes().length === 0) return undefined;
    let span: [number, number] | undefined;
    for (const { notes, picked } of volumeTargets("selection")) {
      const s = volumeSpan(notes, picked, joinsPitches(profile));
      if (s) span = span ? [Math.min(span[0], s[0]), Math.max(span[1], s[1])] : [s[0], s[1]];
    }
    return span;
  });

  /** 단축키 표시 (메뉴 오른쪽) */
  function keyOf(command: CommandId): string | undefined {
    const k = shownKeys(keysIn(bindings, command, "common"), applePlatform)[0];
    return k === undefined ? undefined : keyLabel(k, applePlatform);
  }
  /** 피아노롤 도구의 키 (롤 범위) */
  function toolKeyOf(tool: ToolCommand): string | undefined {
    const k = keysIn(bindings, `tool.${tool}`, "roll")[0];
    return k === undefined ? undefined : keyLabel(k, applePlatform);
  }

  // 아르페지오: 고른 음(한 악보)의 화음을 펼치거나 깔면서 올라간다 (실행 취소 한 칸). 고른 음이 없으면 자리에서 시작하는 음(타브는 화음).
  // 타브는 화음 음이 줄마다 다른 트랙에 있어 같은 악보 여러 트랙 음을 함께 넘기고, 롤·오선보도 여러 트랙을 함께 골랐으면 같다
  // tab: 줄 순서를 따른다 (타브 보기에서 열었거나, 다시 고칠 때 타브에서 만든 기록). 보기를 바꿔도 기록의 기준을 지킨다
  let arpeggio = $state.raw<{ trackId: string; picked: readonly Note[]; target: readonly string[]; redo?: MadeRedo; initial?: ArpMade; tab?: boolean } | undefined>(undefined);
  function openArpeggio() {
    if (!song || !canArpeggio) return;
    // 창으로 만든 아르페지오를 골랐으면 그 아르페지오를 다시 고친다 (펼친 음을 또 펼치면 화음 칸이 없어 만들 것이 없다)
    if (madeArp) {
      reeditMade();
      return;
    }
    const trackId = oneScoreTrack(song, activeTrackId, chordPicks);
    if (trackId === "scores") {
      const ids = new Set(chordPicks.tracks.map((x) => x.trackId));
      refuse(t("ui.oneScoreTool", { n: new Set(song.tracks.filter((tr) => ids.has(tr.id)).map((tr) => tr.playerId)).size }));
      return;
    }
    const picks = takePicked(chordPicks);
    if (!picks || trackId === undefined) return;
    arpeggio = { trackId, picked: picks.notes, target: targetLines(t, song.timeSig, soundPicks(song, picks)), ...(viewMode === "tab" ? { tab: true } : {}) };
  }
  function applyArpeggio(result: ArpResult, made: ArpMade) {
    const target = arpeggio;
    const track = target && (target.redo?.base ?? history?.song)?.tracks.find((tr) => tr.id === target.trackId);
    if (!history || !track || staleMade(target.redo?.plan)) return;
    // 잠근 트랙을 바꾸는 결과는 넣지 않는다 (계산에서 이미 빼지만, 다른 편집 명령과 같게 적용 직전에도 막는다)
    if (!result.changes.every((c) => editable(c.trackId))) return;
    const out = unfuse(fusedOf(target), result);
    const command = setNotesAndAddTracks(track.playerId, out.changes, out.newTracks, (n) => t("ui.newTrackName", { n }), t("ui.arpeggio"));
    const next = commit(madeCommand(command, { tool: "arpeggio", options: target.tab ? { ...made, tab: true } : made, trackId: target.trackId, picked: target.picked.map((n) => n.id) }, redoBase(target.redo)));
    // 만든 음을 골라 두어 바로 되돌리거나 다시 고칠 수 있게
    const id = next?.made?.at(-1)?.id;
    if (next && id) selectNoteIds(next.tracks.flatMap((tr) => tr.notes.filter((n) => n.made === id).map((n) => n.id)));
  }

  // 슬라이드: 고른 음 사이를 반음씩 잇거나, 앞뒤에 미끄러져 들어가고 나가는 음을 붙인다 (실행 취소 한 칸).
  // 고른 음이 여러 트랙(화음)이면 줄마다 자기 트랙에서. 타브에서 열면 사이 음도 원래 음이 보이는 줄에 놓는다
  let slide = $state.raw<{ picked: readonly Note[]; target: readonly string[]; strings?: ReadonlyMap<string, number>; redo?: MadeRedo; initial?: SlideChoice; excluded?: readonly string[] } | undefined>(undefined);
  function openSlide() {
    const picks = song && takePicked(techPicks);
    if (!song || !picks) return;
    const sounds = soundPicks(song, picks);
    const spots = tabSpotsOf(sounds.notes);
    slide = { picked: picks.notes, target: targetLines(t, song.timeSig, sounds), ...(spots ? { strings: stringsIn(spots) } : {}) };
  }
  function applySlide(result: SlidesResult, choice: SlideChoice, excluded: readonly string[]) {
    const target = slide;
    if (!history || !target || result.changes.length === 0 || staleMade(target.redo?.plan)) return;
    // 잠근 트랙은 바꾸지 않는다 (계산·대화상자에서 이미 막지만, 아르페지오처럼 적용 직전에도 막는다)
    if (!result.changes.every((c) => editable(c.trackId))) return;
    const out = unfuse(fusedOf(target), result);
    const command = setTracksNotes(out.changes.map((c) => ({ trackId: c.trackId, notes: c.notes })), t("ui.slide"));
    // 고른 음은 뺀 트랙 음까지 모두 적어 둔다 (다시 고치기에서 그 줄을 다시 넣을 수 있게). 뺀 트랙은 설정에
    const options = { choice, strings: [...(target.strings ?? [])], excluded: [...excluded] };
    if (!commit(madeCommand(command, { tool: "slide", options, picked: target.picked.map((n) => n.id) }, redoBase(target.redo)))) return;
    // 만든 사슬 전체를 골라 바로 다시 고칠 수 있게
    selectNoteIds(out.chain);
  }
  // 곡 검사 "음색 경계를 넘는 &" → 모두 끊기 (실행 취소 한 칸. 잠근 트랙은 그대로)
  function breakTimbre() {
    if (!history) return;
    const fixed = breakTimbreTies(history.song, profile, (id) => instrumentIdOf(history!.song, id), lockedIds);
    if (fixed.count === 0) return;
    if (!commit(setTracksNotes(fixed.changes, t("ui.breakTimbreTies")))) return;
    // 남은 검사가 없으면 빈 검사 칸을 닫는다
    if ((analysis?.song.length ?? 0) === 0) statusPanel = undefined;
  }
  /** 트랙이 실제로 소리 내는 악기 (음역·샘플 길이·음색 경계를 재생·검사와 같게) */
  function instrumentIdOf(of: Song, trackId: string): string | undefined {
    const tr = of.tracks.find((x) => x.id === trackId);
    if (!tr) return undefined;
    const ref = trackInstrument(of, tr);
    return canonicalOf(ref.canonical, ref.program, ref.packId) ?? ref.canonical;
  }

  // 꾸밈음: 고른 음(본음) 앞에 짧은 음을 붙인다 (실행 취소 한 칸).
  // 타브에서 열면 본음 줄의 프렛 번호로 높이를 받고, 꾸밈음도 본음이 보이는 줄에 놓는다
  let grace = $state.raw<
    | {
        picked: readonly Note[];
        target: readonly string[];
        tab?: { fret: number; string: number; maxFret: number };
        strings?: ReadonlyMap<string, number>;
        /** 타브에서 열었으면 고른 음마다 보이는 프렛·줄 (창에서 줄을 빼면 기준 본음이 바뀐다) */
        tabOf?: ReadonlyMap<string, { fret: number; string: number; maxFret: number }>;
        redo?: MadeRedo;
        initial?: GraceChoice;
        excluded?: readonly string[];
      }
    | undefined
  >(undefined);
  /** 꾸밈음·트릴 창에 넘길 것. 타브면 음마다 보이는 줄·프렛과 기준 본음의 줄·프렛도 (창에서 줄을 빼면 창이 tabOf로 다시 고른다) */
  function ornamentPick() {
    const picks = song && takePicked(techPicks);
    if (!song || !picks) return undefined;
    // 줄·프렛은 소리의 첫 조각에만 보인다 (이어 울리는 조각에는 숫자가 없다)
    const sounds = soundPicks(song, picks);
    const target = targetLines(t, song.timeSig, sounds);
    const spots = tabSpotsOf(sounds.notes);
    if (!spots) return { picked: picks.notes, target };
    const tabOf = new Map([...spots].map(([id, at]) => [id, { ...at, maxFret: tuning.maxFret }] as const));
    // 기준 본음: 가장 먼저 시작하는 음 중 가장 높은 음 (화음이면 꾸밈음·트릴을 거는 음)
    const at = tabOf.get(mainNoteOf(sounds.notes)!.id);
    return { picked: picks.notes, target, strings: stringsIn(spots), tabOf, ...(at ? { tab: at } : {}) };
  }
  function openGrace() {
    grace = ornamentPick() ?? grace;
  }
  function applyGrace(result: GraceResult, choice: GraceChoice, lines: { excluded: readonly string[]; tab: { fret: number; string: number; maxFret: number } | undefined }) {
    const target = grace;
    if (!history || !target || result.changes.length === 0 || staleMade(target.redo?.plan)) return;
    // 잠근 트랙은 바꾸지 않는다 (계산에서 이미 건너뛰지만, 다른 편집 명령과 같게 적용 직전에도 막는다)
    if (!result.changes.every((c) => editable(c.trackId))) return;
    const out = unfuse(fusedOf(target), result);
    const command = setTracksNotes(out.changes.map((c) => ({ trackId: c.trackId, notes: c.notes })), t("ui.grace"));
    // 기준 본음 프렛은 창이 실제로 쓴 것(줄을 빼면 바뀐다), 고른 음은 뺀 줄 음까지 모두 (다시 고치기에서 다시 넣을 수 있게)
    const options = { choice, ...(lines.tab ? { tab: lines.tab } : {}), strings: [...(target.strings ?? [])], excluded: [...lines.excluded] };
    if (!commit(madeCommand(command, { tool: "grace", options, picked: target.picked.map((n) => n.id) }, redoBase(target.redo)))) return;
    selectNoteIds(out.ids);
  }

  // 트릴·트레몰로: 고른 음을 짧은 음 여러 개로 나눈다 (실행 취소 한 칸). 고르는 법은 꾸밈음과 같다.
  // 타브에서 열면 상대 음을 본음 줄의 프렛 번호로 받는다
  let trill = $state.raw<
    | {
        picked: readonly Note[];
        target: readonly string[];
        tab?: { fret: number; string: number; maxFret: number };
        strings?: ReadonlyMap<string, number>;
        /** 타브에서 열었으면 고른 음마다 보이는 프렛·줄 (창에서 줄을 빼면 기준 본음이 바뀐다) */
        tabOf?: ReadonlyMap<string, { fret: number; string: number; maxFret: number }>;
        redo?: MadeRedo;
        initial?: TrillChoice;
        excluded?: readonly string[];
      }
    | undefined
  >(undefined);
  function openTrill() {
    trill = ornamentPick() ?? trill;
  }
  function applyTrill(result: TrillResult, choice: TrillChoice, lines: { excluded: readonly string[]; tab: { fret: number; string: number; maxFret: number } | undefined }) {
    const target = trill;
    if (!history || !target || result.changes.length === 0 || staleMade(target.redo?.plan)) return;
    // 잠근 트랙은 바꾸지 않는다 (계산에서 이미 건너뛰지만, 다른 편집 명령과 같게 적용 직전에도 막는다)
    if (!result.changes.every((c) => editable(c.trackId))) return;
    const out = unfuse(fusedOf(target), result);
    const command = setTracksNotes(out.changes.map((c) => ({ trackId: c.trackId, notes: c.notes })), t("ui.trill"));
    // 기준 본음 프렛은 창이 실제로 쓴 것(줄을 빼면 바뀐다), 고른 음은 뺀 줄 음까지 모두 (다시 고치기에서 다시 넣을 수 있게)
    const options = { choice, ...(lines.tab ? { tab: lines.tab } : {}), strings: [...(target.strings ?? [])], excluded: [...lines.excluded] };
    if (!commit(madeCommand(command, { tool: "trill", options, picked: target.picked.map((n) => n.id) }, redoBase(target.redo)))) return;
    selectNoteIds(out.ids);
  }

  // 만든 것 되돌리기·다시 고치기: 아르페지오·꾸밈음·슬라이드·트릴 창으로 만든 음에 남긴 기록(Song.made, .mme에만 저장)으로
  // 원래 음을 돌려놓거나, 원래 음으로 되돌린 곡에서 그 창을 옛 설정으로 다시 연다 (적용하면 되돌리기와 새로 만들기가 실행 취소 한 칸)
  type MadeRedo = { readonly record: string; readonly plan: Extract<MadeRestore, { ok: true }>; readonly base: Song; readonly title: string };
  /** 기록을 볼 음: 고른 음, 없으면 자리의 음이나 자리에서 울리는 만든 음 */
  const madePick = $derived(song?.made && pickInput ? soundPieces(song, pickedMade(pickInput, TOOL_RULES["edit.madeRestore"]).notes) : []);
  const madeHere = $derived(song?.made ? madeOf(song, madePick.map((n) => n.id)) : []);
  /** 고른 음(없으면 자리의 음)이 창으로 만든 아르페지오 하나면 아르페지오 메뉴가 다시 고치기를 연다 */
  const madeArp = $derived(madeHere.length === 1 && madeHere[0]!.tool === "arpeggio");
  /** 고른 음의 기록이 모두 원곡에 길이 맞추기 한 번이 남긴 것이면 그 두 겹 */
  const madeFit = $derived.by(() => {
    const ids = song && madeHere[0] ? lengthFitRecords(song, madeHere[0].id) : [];
    return ids.length > 0 && madeHere.every((r) => ids.includes(r.id)) ? ids : undefined;
  });
  /** 아르페지오 메뉴. 만든 아르페지오를 골랐으면 다시 고치기 */
  const canArpeggio = $derived(!!song && (canTake(chordPicks) || madeArp));
  const canTech = $derived(!!song && canTake(techPicks));
  /** 다시 고치기면 적용할 때 먼저 옛 기록을 되돌린 곡에서 시작한다 */
  const redoBase = (redo: MadeRedo | undefined) => (redo ? (s: Song) => applyMadeRestore(s, redo.plan) : undefined);
  /** 계획을 세운 뒤(창을 연 사이 MIDI 건반 입력 등) 곡 음이 바뀌었으면 넣지 않고 알린다 */
  function staleMade(plan: Extract<MadeRestore, { ok: true }> | undefined): boolean {
    if (!plan || !history || sameNotes(history.song, plan.from)) return false;
    error = t("ui.madeStale");
    return true;
  }
  /** 이 음들을 고른다. 롤·오선보도 다른 트랙의 음까지 함께 (여러 트랙 고르기) */
  function selectNoteIds(ids: readonly string[]) {
    const across = wideEditor();
    if (across) across.selectIdsAcross(ids);
    else editor?.selectIds(ids);
  }
  /** 되돌리기 계획. 안 되면 까닭을 알리고 걸리는 음을 고른다 */
  function madePlan(ids: readonly string[]): Extract<MadeRestore, { ok: true }> | undefined {
    if (!history || ids.length === 0) return undefined;
    const plan = restoreMade(history.song, ids);
    if (!plan.ok) {
      const key = { occupied: "ui.madeBlockedOccupied", nested: "ui.madeBlockedNested", track: "ui.madeBlockedTrack", range: "ui.madeBlockedRange" } as const;
      error = t(key[plan.reason]);
      if (plan.blocking.length > 0) selectNoteIds(plan.blocking);
      return undefined;
    }
    if (plan.changes.some((c) => lockedIds.has(c.trackId)) || plan.removeTracks.some((id) => lockedIds.has(id))) {
      error = t("ui.madeLocked");
      return undefined;
    }
    return plan;
  }
  /** 아르페지오 되돌리기 창 (트랙을 골라 되돌린다). 꾸밈음·슬라이드는 창 없이 바로 */
  let madeRestoreOpen = $state.raw<{ records: readonly string[] } | undefined>(undefined);
  function restoreMadeHere() {
    if (!song) return;
    const ids = madeHere.map((r) => r.id);
    if (madeHere.some((r) => r.tool === "arpeggio") && madeTracks(song, ids).length > 1) {
      madeRestoreOpen = { records: ids };
      return;
    }
    const plan = madePlan(ids);
    if (plan) applyMadeRestorePlan(plan);
  }
  /** 다시 고치기 창의 "원래대로": 열 때 세운 계획으로 되돌린다. 아르페지오가 여러 트랙에 걸치면 트랙 고르는 창 */
  function restoreFromDialog(redo: MadeRedo | undefined, arp = false) {
    if (!redo || !song || staleMade(redo.plan)) return;
    if (arp && madeTracks(song, [redo.record]).length > 1) madeRestoreOpen = { records: [redo.record] };
    else applyMadeRestorePlan(redo.plan);
  }
  function applyMadeRestorePlan(plan: Extract<MadeRestore, { ok: true }>) {
    if (staleMade(plan) || !commit(restoreMadeCommand(plan, t("ui.madeRestore")))) return;
    selectNoteIds([...plan.ids.values()]);
    if (plan.edited > 0) toastUndo(t("ui.toastMadeEdited", { n: plan.edited }));
  }
  /** 다시 고치기 창 제목. 만든 뒤 손댄 음이 있으면 그 음도 원래 음에서 다시 만든다고 함께 적는다 */
  const reeditTitle = (tool: string, plan: Extract<MadeRestore, { ok: true }>) =>
    t("ui.madeReeditTitle", { tool }) + (plan.edited > 0 ? ` (${t("ui.madeReeditEdited", { n: plan.edited })})` : "");
  function reeditMade() {
    // 원곡에 길이 맞추기는 한 번에 기록 두 겹을 남긴다: 어느 쪽 음을 골라도 자기 창을 연다
    if (madeFit) {
      reeditLengthFit(madeFit);
      return;
    }
    const record = madeHere.length === 1 ? madeHere[0]! : undefined;
    // 화음 반주는 자기 창이 고른 음 없이 다시 연다 (세 보기 같은 길)
    if (record?.tool === "accomp") {
      reeditAccomp(record.id);
      return;
    }
    // 화음으로 시작의 멜로디 후보는 함께 넣은 반주와 같은 창에서 고친다
    if (record?.tool === "seed") {
      const start = song && startRecordOf(song, record);
      if (start) reeditAccomp(start.id);
      return;
    }
    // 화음 바꾸기는 바꾼 칸에서 같은 창을 다시 연다 (맨 위가 원래 화음)
    if (record?.tool === "reharm") {
      const first = song?.tracks.flatMap((tr) => tr.notes.filter((n) => n.made === record.id)).sort((a, b) => cmp(a.start, b.start))[0];
      if (first) openReharm(first.start);
      return;
    }
    const plan = record && madePlan([record.id]);
    if (!history || !record || !plan) return;
    const base = applyMadeRestore(history.song, plan);
    const id = (old: string) => plan.ids.get(old) ?? old;
    const byId = new Map(base.tracks.flatMap((tr) => tr.notes.map((n) => [n.id, n] as const)));
    const picked = record.picked.map((old) => byId.get(id(old))).filter((n): n is Note => n !== undefined);
    if (picked.length === 0) return;
    const tool = t(record.tool === "pedal" ? (parsePedalMade(record.options).tab ? "ui.labLetRing" : "ui.labPedal") : record.tool === "arpeggio" ? "ui.arpeggio" : record.tool === "grace" ? "ui.grace" : record.tool === "trill" ? "ui.trill" : record.tool === "gate" ? "ui.labGate" : record.tool === "bend" ? "ui.labBend" : record.tool === "legato" ? "ui.labLegato" : "ui.slide");
    const redo: MadeRedo = { record: record.id, plan, base, title: reeditTitle(tool, plan) };
    const target = targetOfNotes(base, picked);
    const stringsOf = (list: readonly (readonly [string, number])[]) => new Map(list.map(([old, string]) => [id(old), string] as const));
    if (record.tool === "arpeggio") {
      const trackId = record.trackId;
      if (!trackId || !base.tracks.some((tr) => tr.id === trackId)) return;
      const made = parseArpMade(record.options);
      arpeggio = { trackId, picked, target, redo, initial: made, ...(made.tab ? { tab: true } : {}) };
    } else if (record.tool === "grace") {
      const made = parseGraceMade(record.options);
      grace = { picked, target, redo, initial: made.choice, strings: stringsOf(made.strings), excluded: made.excluded, ...(made.tab ? { tab: made.tab } : {}) };
    } else if (record.tool === "pedal") {
      // 다시 고치기는 만들 때 고른 음과 구간으로만 (범위는 "고른 음"에 묶는다)
      const made = parsePedalMade(record.options);
      const span = pedalTarget(base, picked, made.range?.[0], made.range?.[1]);
      if (!span) return;
      pedal = { targets: { picked: span, bars: undefined, track: undefined, song: undefined }, tab: made.tab, redo, initial: { ...made.choice, scope: "picked" }, excluded: made.excluded, madeScope: made.choice.scope };
    } else if (record.tool === "gate") {
      gate = { picked, target, redo, initial: parseGateMade(record.options).choice };
    } else if (record.tool === "legato") {
      legato = { redo: { picked, target, redo, initial: parseLegatoMade(record.options) } };
    } else if (record.tool === "bend") {
      const made = parseBendMade(record.options);
      bend = { picked, target, redo, initial: made.choice, strings: stringsOf(made.strings), excluded: made.excluded };
    } else if (record.tool === "trill") {
      const made = parseTrillMade(record.options);
      trill = { picked, target, redo, initial: made.choice, strings: stringsOf(made.strings), excluded: made.excluded, ...(made.tab ? { tab: made.tab } : {}) };
    } else {
      const made = parseSlideMade(record.options);
      slide = { picked, target, redo, initial: made.choice, strings: stringsOf(made.strings), excluded: made.excluded };
    }
  }

  // 아르페지오로 알아보기: 기록 없는 아르페지오(전 판에서 만들었거나 .mml로 다시 연 곡)를 고른 음의 배치로 짐작해 만든 기록을 남긴다.
  // 고른 음만 본다 (보통 선율도 아르페지오와 모양이 같을 수 있어 곡을 저절로 훑지 않는다). 짐작한 화음을 보여 주고 물어본 뒤 넣는다 (실행 취소 한 칸)
  // 한 음만 골라도 된다: 못 찾으면 그 둘레(같은 악보에서 시간이 겹쳐 이어지는 음, 그 트랙에서 빈틈없이 이어진 음)로 넓혀 본다
  const canAdoptArp = $derived(!!song && canTake(chordPicks) && madeHere.length === 0);
  async function adoptArpeggio() {
    if (!history || !canAdoptArp) return;
    const picks = takePicked(chordPicks);
    if (!picks) return;
    const song0 = history.song;
    const used = new Set(song0.tracks.flatMap((tr) => tr.notes.map((n) => n.id)));
    let k = 0;
    const newId = () => {
      let id: string;
      do id = `ag${++k}`;
      while (used.has(id));
      used.add(id);
      return id;
    };
    const guess = guessArpeggioAround(song0, picks.notes, newId, lockedIds, scoreGroups(song0, chordsOf).map((g) => g.trackIds));
    if (!guess.ok) {
      error = t(guess.reason === "made" ? "ui.arpAdoptMade" : guess.reason === "score" ? "ui.arpAdoptScore" : "ui.arpAdoptNone");
      if (guess.blocking.length > 0) selectNoteIds(guess.blocking);
      return;
    }
    const made = arpMadeOfGuess(guess);
    const styleKey = { spread: "ui.arpStyleSpread", strum: "ui.arpStyleStrum", roll: "ui.arpStyleRoll" } as const;
    const orderKey = { up: "ui.arpOrderUp", down: "ui.arpOrderDown", updown: "ui.arpOrderUpDown", random: "ui.arpOrderRandom" } as const;
    const shown = guess.cells.slice(0, 4).map((c) => `${positionText(song0.timeSig, c.start)} ${c.pitches.map(pitchText).join("·")}`);
    const lines = [
      t("ui.arpAdoptConfirm", { cells: guess.cells.length, style: t(styleKey[guess.style]), order: t(orderKey[guess.order]), length: made.choice.length === "grid" ? "-" : made.choice.length }),
      ...shown,
      ...(guess.cells.length > shown.length ? ["…"] : []),
      ...(guess.dropped > 0 ? [t("ui.arpAdoptDropped", { n: guess.dropped })] : []),
      ...(guess.skipped > 0 ? [t("ui.arpAdoptSkipped", { n: guess.skipped })] : []),
      t("ui.arpAdoptAsk"),
    ];
    if (!(await askSong({ title: t("ui.askArpAdopt"), body: lines.join("\n"), action: t("ui.askArpAdoptAction") }))) return;
    const next = commit(adoptMadeCommand({ tool: "arpeggio", options: made, trackId: guess.trackId, picked: guess.picked }, guess.before, guess.after, t("ui.arpAdopt")));
    if (!next || next === song0) return;
    selectNoteIds(guess.after.flatMap((g) => g.notes.map((n) => n.id)));
    flash(t("ui.arpAdoptDone"));
  }

  // 실험실 (설정 → 실험실을 켰을 때만 메뉴가 보인다): 고른 음을 고스트 노트·하모닉스로 (실행 취소 한 칸).
  // 타브에서 열면 음이 놓인 줄·프렛을 넘겨 자연 하모닉스를 계산한다
  let labDialog = $state.raw<
    { kind: NoteLabId; picked: readonly Note[]; target: readonly string[]; positions?: ReadonlyMap<string, { string: number; fret: number; open: number }> } | undefined
  >(undefined);
  function openLab(kind: NoteLabId) {
    const picks = song && takePicked(techPicks);
    if (!song || !picks) return;
    // 줄·프렛은 소리의 첫 조각에만 보인다 (이어 울리는 조각에는 숫자가 없다)
    const sounds = soundPicks(song, picks);
    const target = targetLines(t, song.timeSig, sounds);
    const spots = tabSpotsOf(sounds.notes);
    if (!spots) {
      labDialog = { kind, picked: picks.notes, target };
      return;
    }
    const positions = new Map<string, { string: number; fret: number; open: number }>();
    for (const [id, at] of spots) {
      const open = tuning.strings[at.string - 1];
      if (open !== undefined) positions.set(id, { ...at, open: open + tuning.capo });
    }
    labDialog = { kind, picked: picks.notes, target, positions };
  }
  function applyLab(result: { readonly changes: LabResult["changes"]; readonly ids: readonly string[] }, label: string) {
    if (!history || result.changes.length === 0) return;
    if (!result.changes.every((c) => editable(c.trackId))) return;
    if (!commit(setTracksNotes(result.changes.map((c) => ({ trackId: c.trackId, notes: c.notes })), label))) return;
    selectNoteIds(result.ids);
  }
  // 짧게 끊기 (뮤트·게이트 흉내): 고른 음을 짧게 쓰고 남은 자리는 쉼표로. 만든 기록에 남아 되돌리기·다시 고치기가 된다
  let gate = $state.raw<{ picked: readonly Note[]; target: readonly string[]; redo?: MadeRedo; initial?: GateChoice } | undefined>(undefined);
  function openGate() {
    const picks = song && takePicked(techPicks);
    if (song && picks) gate = { picked: picks.notes, target: targetLines(t, song.timeSig, soundPicks(song, picks)) };
  }
  function applyGate(result: GateResult, choice: GateChoice) {
    const target = gate;
    if (!history || !target || result.changes.length === 0 || staleMade(target.redo?.plan)) return;
    if (!result.changes.every((c) => editable(c.trackId))) return;
    // 마지막 음을 끊어도 트랙(악보) 길이는 그대로 (남은 자리는 쉼표)
    // 약속: 트랙 끝·악보 길이가 줄지 않고 템포·박자·조표·메모는 그대로 (소리는 일부러 바꾸므로 보지 않는다)
    const out = unfuse(fusedOf(target), result);
    const command = withPromise(setTracksNotes(out.changes.map((c) => ({ trackId: c.trackId, notes: c.notes })), t("ui.labGate"), "hold"), {});
    if (!commit(madeCommand(command, { tool: "gate", options: { choice }, picked: target.picked.map((n) => n.id) }, redoBase(target.redo)))) return;
    selectNoteIds(out.ids);
  }
  /**
   * 다음 음까지 늘이기 (beta.6): 고른 음 끝을 다음 음 시작까지. 메뉴는 창(범위·메울 틈·들어 보기)을 열고,
   * 단축키는 창 없이 고른 음에 바로 하되 창에서 마지막에 고른 메울 틈을 쓴다. 결과는 상태줄에 알린다.
   * 만든 기록에 남아 "원래대로"와 "다시 고치기"가 된다 (실행 취소 한 칸). 트랙 끝·템포·박자·메모는 그대로 (다음 음까지만 늘이므로)
   */
  /** 다음 음까지 늘이기 범위의 음 (beta.7): 고른 음 / 지금 트랙 / 모든 트랙 / 반복 구간(고른 마디)에서 시작하는 모든 트랙 음. 쓸 수 없는 범위면 undefined */
  function legatoTargets(scope: LegatoScope): readonly Note[] | undefined {
    if (!song) return undefined;
    if (scope === "picked") {
      const picked = pickedNotes();
      return picked.length > 0 ? picked : undefined;
    }
    if (scope === "track") {
      const track = activeTrackId ? song.tracks.find((tr) => tr.id === activeTrackId) : undefined;
      return track && track.notes.length > 0 ? track.notes : undefined;
    }
    if (scope === "song") {
      const all = song.tracks.flatMap((tr) => tr.notes);
      return all.length > 0 ? all : undefined;
    }
    const range = loopRat();
    if (!range) return undefined;
    const inRange = song.tracks.flatMap((tr) => tr.notes.filter((n) => cmp(n.start, range[0]) >= 0 && cmp(n.start, range[1]) < 0));
    return inRange.length > 0 ? inRange : undefined;
  }
  const legatoPlan = (base: Song, picked: readonly Note[], scope: LegatoScope, gap: LegatoGap) =>
    planLegato(base, picked, { locked: lockedIds, canWrite: (d) => canWriteExactly(d, profile.length), maxGap: legatoMaxGap(gap), across: legatoAcross(scope) });
  /** 다음 음까지 늘이기 창. redo는 다시 고치기 (만들 때 고른 음에 묶인다) */
  let legato = $state.raw<{ from?: LegatoScope; redo?: { picked: readonly Note[]; target: readonly string[]; redo: MadeRedo; initial: LegatoMade } } | undefined>(undefined);
  /** 창이 계산할 곡과 음. 다시 고치기면 원래 음으로 되돌린 곡에서 */
  function legatoSource(scope: LegatoScope): { base: Song; picked: readonly Note[] } | undefined {
    const again = legato?.redo;
    if (again) return { base: again.redo.base, picked: again.picked };
    const picked = legatoTargets(scope);
    return song && picked && { base: song, picked };
  }
  function legatoResult(scope: LegatoScope, gap: LegatoGap): LegatoResult | undefined {
    const from = legatoSource(scope);
    return from && legatoPlan(from.base, from.picked, scope, gap);
  }
  function applyLegato(scope: LegatoScope, gap: LegatoGap) {
    const from = legatoSource(scope);
    const again = legato?.redo?.redo;
    if (!history || !from || staleMade(again?.plan)) return;
    const r = legatoPlan(from.base, from.picked, scope, gap);
    const { last, touching, unwritable, locked } = r.skipped;
    // 쉼표 없이 붙어 있어 건너뛴 음은 트랙·곡 범위에서 흔하므로 알림에서 빼지 않는다 (그대로 센다)
    const notes = [
      ...(r.skipped.gap > 0 ? [t("ui.legatoLeftGap", { n: r.skipped.gap, gap: t(gap === "8" ? "ui.legatoGap8" : "ui.legatoGap16") })] : []),
      ...(last + touching + unwritable + locked > 0 ? [t("ui.legatoSkipped", { last, touching, unwritable, locked })] : []),
    ];
    if (r.made === 0) {
      flash([t("ui.legatoNone"), ...notes].join(" · "));
      return;
    }
    const command = withPromise(setTracksNotes(r.changes.map((c) => ({ trackId: c.trackId, notes: c.notes })), t("ui.labLegato"), "hold"), {});
    if (!commitBig(scope === "song" ? "legato" : undefined, madeCommand(command, { tool: "legato", options: { gap, scope } satisfies LegatoMade, picked: from.picked.map((n) => n.id) }, redoBase(again)))) return;
    selectNoteIds(r.ids);
    flash([t("ui.legatoDone", { n: r.made }), ...notes].join(" · "));
  }
  /** 창의 듣기: 같은 구간을 원래대로 또는 이은 대로 (곡 전체 트랙을 같이). 범위가 길면 네 마디만 */
  function listenLegato(scope: LegatoScope, result: LegatoResult, after: boolean) {
    const from = legatoSource(scope);
    const range = from && legatoListenRange(from.base, from.picked, result.ids, cursorExactAt ?? rat(0));
    if (range) listenExcerpt(after ? withChanges(from.base, result.changes) : from.base, range[0], range[1]);
  }

  /**
   * 실험실 페달 넣기 (beta.9, 타브에서는 울리게 두기): 이미 있는 음에 나중에 서스테인을 건다 (악상기호 설계 4.8·7.1).
   * 범위는 다른 도구처럼 고른 음 / 고른 마디(반복 구간) / 이 트랙 / 곡 전체. 만든 기록(tool "pedal")에 남아 되돌리기·다시 고치기가 된다.
   * 늘인 음은 sampleDecay로 거의 들리지 않게 되는 자리에서 멈추고, 자리가 없으면 같은 악보의 빈 트랙으로 옮긴다 (음은 버리지 않는다)
   */
  let pedal = $state.raw<
    { targets: Readonly<Record<PedalScope, PedalTarget | undefined>>; tab: boolean; redo?: MadeRedo; initial?: PedalChoice; excluded?: readonly string[]; madeScope?: PedalScope } | undefined
  >(undefined);
  /** 이 자리가 마디 첫머리가 아니면 그 마디 끝 (페달은 마디 끝에서 뗀다) */
  function barEndOf(s: Song, at: Rat): Rat {
    const bounds = barBounds(s.timeSig, barAt(s.timeSig, at));
    return eq(bounds[0], at) ? at : bounds[1];
  }
  function pedalTarget(s: Song, notes: readonly Note[], from?: Rat, to?: Rat): PedalTarget | undefined {
    const span = notesRange(notes);
    if (!span) return undefined;
    const start = from ?? span[0];
    return { notes, range: [start, to ?? barEndOf(s, span[1])] };
  }
  function pedalTargets(s: Song): Record<PedalScope, PedalTarget | undefined> {
    const picked = pickedNotes();
    const loop = loopRat();
    const track = activeTrackId ? s.tracks.find((tr) => tr.id === activeTrackId) : undefined;
    const all = s.tracks.flatMap((tr) => tr.notes);
    const inLoop = loop ? all.filter((n) => cmp(n.start, loop[0]) >= 0 && cmp(n.start, loop[1]) < 0) : [];
    return {
      picked: pedalTarget(s, picked),
      bars: loop ? pedalTarget(s, inLoop, loop[0], loop[1]) : undefined,
      track: track ? pedalTarget(s, track.notes, ZERO) : undefined,
      song: pedalTarget(s, all, ZERO),
    };
  }
  function openPedal() {
    if (!song || !labs.on) return;
    const targets = pedalTargets(song);
    if (!PEDAL_SCOPES.some((sc) => targets[sc])) return;
    pedal = { targets, tab: viewMode === "tab" };
  }
  $effect(() => {
    if (!labs.on && pedal) pedal = undefined;
  });
  /** 이 음이 가장 클 때보다 FADE_DB만큼 작아지는 곡 위치 (가장 짧은 음 길이 단위로 내림). 소리 정보가 없으면 undefined */
  function pedalFadeEnd(s: Song, trackId: string, pitch: number, start: Rat): Rat | undefined {
    const sec = chainFadeEnd(profile, instrumentIdOf(s, trackId), [{ at: 0, pitch }], FADE_DB);
    if (!Number.isFinite(sec)) return undefined;
    const whole = secondsToWhole(s.tempo, positionToSeconds(s.tempo, start) + sec);
    if (!Number.isFinite(whole)) return undefined;
    const unit = shortestLength(profile.length);
    return mul(unit, rat(Math.floor(whole / toFloat(unit) + 1e-9)));
  }
  /** 창의 듣기: 다음 음까지 늘이기와 같은 구간 규칙 (범위가 길면 네 마디만) */
  function listenPedal(scope: PedalScope, result: PedalResult, after: boolean) {
    const base = pedal?.redo?.base ?? song;
    const notes = pedal?.targets[scope]?.notes;
    const range = base && notes && legatoListenRange(base, notes, result.ids, cursorExactAt ?? rat(0));
    if (range) listenExcerpt(after ? withChanges(base, result.changes) : base, range[0], range[1]);
  }
  function applyPedal(result: PedalResult, choice: PedalChoice, excluded: readonly string[], range: readonly [Rat, Rat]) {
    const target = pedal;
    if (!history || !target || result.changes.length === 0 || staleMade(target.redo?.plan)) return;
    if (!result.changes.every((c) => editable(c.trackId))) return;
    const label = t(target.tab ? "ui.labLetRing" : "ui.labPedal");
    // 약속: 트랙 끝·악보 길이가 줄지 않고 템포·박자·조표·메모는 그대로 (늘이기·빈 트랙으로 옮기기만 한다)
    const command = withPromise(setTracksNotes(result.changes.map((c) => ({ trackId: c.trackId, notes: c.notes })), label, "hold"), {});
    const text = (r: Rat) => `${r.n}/${r.d}`;
    const picked = target.targets[choice.scope]?.notes ?? [];
    // 다시 고치기 창은 "고른 음"에 묶여 있으므로, 처음 만들 때의 범위로 기록하고 자동 버전을 정한다
    const scope = target.madeScope ?? choice.scope;
    const options = { choice: { ...choice, scope }, excluded, range: [text(range[0]), text(range[1])], spans: pedalSpansText(result.spans), ...(target.tab ? { tab: true } : {}) };
    if (!commitBig(scope !== "song" ? undefined : target.tab ? "letRing" : "pedal", madeCommand(command, { tool: "pedal", options, picked: picked.map((n) => n.id) }, redoBase(target.redo)))) return;
    selectNoteIds(result.ids);
  }

  /**
   * 실험실 원곡에 길이 맞추기 (1.2.0, 설계_원곡에_길이_맞추기.md): 원곡을 다시 받아 적어 음 길이와 페달 구간만 가져와 지금 악보의 길이를 고친다.
   * 피아노롤·타브·오선보 모두 같은 입구(실험실 → 주법·꾸밈 ▸, 명령 찾기)와 같은 창이다. 만든 기록은 두 겹(lengthFit, 그 위에 pedal)이고
   * 어느 쪽을 골라도 다시 고치기는 이 창을 연다
   */
  let lengthFit = $state.raw<{ start: LengthFitStart; redo?: MadeRedo; initial?: LengthFitMade } | undefined>(undefined);
  function openLengthFit() {
    if (!song || !labs.on || picking) return;
    const picked = pickedNotes();
    const span = !loopRat() && notesRange(picked);
    const ids = new Set(picked.map((n) => n.id));
    const own = song.tracks.filter((tr) => tr.notes.some((n) => ids.has(n.id))).map((tr) => tr.id);
    lengthFit = { start: { bars: span ? barsOfRange(song.timeSig, span[0], span[1]) : undefined, tracks: own.length > 0 ? own : activeTrackId ? [activeTrackId] : [] } };
  }
  $effect(() => {
    if (!labs.on && lengthFit) lengthFit = undefined;
  });
  /** 다시 고치기: 두 겹을 모두 되돌린 곡에서 연다. 되돌린 음에도 받은 길이가 남아 있어 다시 받아 적지 않아도 된다 */
  function reeditLengthFit(records: readonly string[]) {
    const plan = madePlan(records);
    const record = song?.made?.find((r) => r.id === records.at(-1));
    if (!history || !plan || !record) return;
    const base = applyMadeRestore(history.song, plan);
    const made = parseLengthFitMade(record.options);
    const tracks = made.tracks.filter((id) => base.tracks.some((tr) => tr.id === id));
    const whole = made.range && notesRange(base.tracks.flatMap((tr) => tr.notes));
    const all = !made.range || (whole && cmp(made.range[0], ZERO) === 0 && cmp(made.range[1], whole[1]) >= 0);
    lengthFit = {
      start: { bars: all ? undefined : barsOfRange(base.timeSig, made.range![0], made.range![1]), tracks },
      redo: { record: record.id, plan, base, title: reeditTitle(t("ui.lengthFit"), plan) },
      initial: made,
    };
  }
  /** 이 구간의 원곡 템포 차이 (원곡에 템포 맞추기와 같은 계산) */
  function lengthFitDrift(s: Song, range: readonly [Rat, Rat]) {
    const bars = songDrift(s);
    if (bars.length === 0) return undefined;
    const far = driftBeyond(bars, [range], LENGTH_FIT.drift);
    const most = Math.abs(far?.most ?? driftBeyond(bars, [range], 0)?.most ?? 0);
    return { most, ...(far ? { far: far.bar } : {}) };
  }
  /** 들어 보기로 시작한 재생 번호와 준비 중인 곡 */
  let lengthFitRun = $state<number | undefined>(undefined);
  let lengthFitPending: Song | undefined;
  const lengthFitListening = $derived(playback.playing && lengthFitRun !== undefined && lengthFitRun === playback.runs);
  function stopLengthFit() {
    const preparing = lengthFitPending !== undefined && playback.pending?.song === lengthFitPending;
    lengthFitPending = undefined;
    if (lengthFitListening || preparing) stop();
    lengthFitRun = undefined;
    if (reference) engine.setReferenceVolume(reference.volume);
  }
  /** 들어 보기: 악보만(원곡 소리 없이) 또는 원곡만. 원곡 볼륨을 0으로 둔 곡이어도 원곡만 들을 때는 들리게 한다 */
  async function listenLengthFit(target: Song, range: readonly [Rat, Rat], at: Rat, only: boolean) {
    stopLengthFit();
    if (playback.playing) stop();
    if (only && reference && reference.volume <= 0) engine.setReferenceVolume(1);
    lengthFitPending = target;
    clearTimeout(offgridTimer);
    offgridTimer = undefined;
    const ok = await playback.play(target, toFloat(at), undefined, 1, undefined, { noClicks: true, noReference: !only, gameSound: true });
    if (!ok) return;
    stopExcerptAt(target, at, range[1]);
    lengthFitRun = playback.runs;
  }
  function applyLengthFit(result: LengthFitApply) {
    const target = lengthFit;
    if (!history || !target || staleMade(target.redo?.plan)) return;
    const changes = result.choice.pedal ? result.fit.pedal : result.fit.hand;
    if (!changes.changes.every((c) => editable(c.trackId))) return;
    const command = lengthFitCommand(
      { fit: result.fit, pedal: result.choice.pedal, keep: result.keep, options: lengthFitMade(result.choice, result.range, result.tracks), picked: result.picked },
      t("ui.lengthFit"),
      redoBase(target.redo),
    );
    if (!commitBig("lengthFit", command)) return;
    selectNoteIds(changes.ids);
    flash(t("ui.lengthFitDone", { count: result.count }));
  }

  /**
   * 실험실 화음 반주 넣기 (1.1.0-beta.10, 설계_화음_반주넣기.md): 멜로디를 보고 칸마다 화음을 골라 반주 트랙을 깐다.
   * 피아노롤·타브·오선보 모두 같은 입구(실험실 → 주법·꾸밈 ▸, 명령 찾기)와 같은 창이다: 멜로디 트랙과 범위만 고르고 음 자리를 화면에서 읽지 않는다.
   * 늘 새 트랙(같은 악보 끝 또는 새 악보)에만 넣고 만든 기록(tool "accomp")에 남아, 만든 반주 음을 고르고 다시 열면 다시 고치기가 된다
   */
  let accomp = $state.raw<{ targets: Readonly<Record<AccompScope, AccompTarget | undefined>>; trackId: string; redo?: MadeRedo; initial?: AccompMade } | undefined>(undefined);
  /** 고른 음이 화음 반주로 만든 음이면 그 기록 (세 보기 모두. 오선보도 여기서는 다시 고치기를 연다) */
  const accompMadeHere = $derived.by(() => {
    if (!song?.made || pickedNotes().length === 0) return undefined;
    // 화음으로 시작의 멜로디 후보를 골랐으면 함께 넣은 반주의 기록으로 본다
    const s = song;
    const records = new Set(madeOf(s, pickedNotes().map((n) => n.id)).map((r) => startRecordOf(s, r) ?? r));
    const [first] = records;
    return records.size === 1 && first?.tool === "accomp" ? first : undefined;
  });
  /** 같은 악보에 더할 수 있는 트랙 수: 멜로디가 든 악보가 그 연주자의 마지막 악보이고 자리가 남을 때만 */
  function accompRoom(s: Song, trackId: string): number {
    const track = s.tracks.find((tr) => tr.id === trackId);
    if (!track) return 0;
    const own = scoreGroups(s, chordsOf).filter((g) => g.playerId === track.playerId);
    const last = own[own.length - 1];
    if (!last || !last.trackIds.includes(trackId)) return 0;
    return Math.max(0, chordsOf(track.playerId) - last.trackIds.length);
  }
  function accompTargets(s: Song): Record<AccompScope, AccompTarget | undefined> {
    const picked = pickedNotes();
    const span = notesRange(picked);
    const loop = loopRat();
    const end = scoreEnd(s.tracks, undefined, profile.length);
    const barStart = (at: Rat) => barBounds(s.timeSig, barAt(s.timeSig, at))[0];
    return {
      picked: span ? { range: [barStart(span[0]), barEndOf(s, span[1])] } : undefined,
      bars: loop ? { range: loop } : undefined,
      song: cmp(end, ZERO) > 0 ? { range: [ZERO, end] } : undefined,
    };
  }
  function openAccomp() {
    if (!song || !labs.on) return;
    if (accompMadeHere) {
      reeditAccomp(accompMadeHere.id);
      return;
    }
    // 음이 하나도 없는 곡이면 화음부터 고르는 창으로 (화음으로 시작)
    if (!song.tracks.some((tr) => tr.notes.length > 0)) {
      void openChordStart();
      return;
    }
    const targets = accompTargets(song);
    if (!ACCOMP_SCOPES.some((sc) => targets[sc])) {
      flash(t("ui.accompNone"));
      return;
    }
    const first = pickedNotes()[0];
    const pickedTrack = first ? song.tracks.find((tr) => tr.notes.some((n) => n.id === first.id))?.id : undefined;
    const trackId = pickedTrack ?? (activeTrackId && song.tracks.some((tr) => tr.id === activeTrackId && tr.notes.length > 0) ? activeTrackId : song.tracks.find((tr) => tr.notes.length > 0)?.id);
    if (!trackId) {
      flash(t("ui.accompNone"));
      return;
    }
    accomp = { targets, trackId };
  }
  $effect(() => {
    if (!labs.on && accomp) accomp = undefined;
  });
  /** 화음 반주 다시 고치기: 옛 반주를 되돌린 곡에서 만들 때 고른 것으로 창을 연다 (세 보기 같은 길) */
  function reeditAccomp(recordId: string, plain = false) {
    const record = song?.made?.find((r) => r.id === recordId);
    // 화음으로 시작으로 만든 반주는 그 창으로 연다 (plain: 화음 반주 넣기 창으로)
    if (record && !plain && song && startRecordOf(song, record) && reeditChordStart(record)) return;
    const plan = record && madePlan([record.id]);
    if (!history || !record || !plan) return;
    const base = applyMadeRestore(history.song, plan);
    const made = parseAccompMade(record.options);
    const trackId = made.trackId && base.tracks.some((tr) => tr.id === made.trackId) ? made.trackId : record.trackId;
    if (!trackId || !base.tracks.some((tr) => tr.id === trackId)) return;
    const redo: MadeRedo = { record: record.id, plan, base, title: reeditTitle(t("ui.labAccomp"), plan) };
    const range = made.range;
    const targets = { picked: undefined, bars: undefined, song: undefined, ...(range ? { [made.choice.scope]: { range } } : {}) } as Record<AccompScope, AccompTarget | undefined>;
    accomp = { targets, trackId, redo, initial: made };
  }
  /**
   * 실험실 화음으로 시작 (1.1.5, 설계_화음으로_시작): 빈 곡에서 화음을 눌러 반주를 깔고 멜로디 후보를 골라 넣는다.
   * 피아노롤·타브·오선보 모두 같은 입구(시작 화면, 실험실 → 주법·꾸밈 ▸, 명령 찾기, 빈 곡의 화음 반주 넣기)와 같은 창이다.
   * 음이 있는 곡에서 열면 새 악보와 같이 묻고 새 곡으로 시작한다. 만든 멜로디나 반주를 고르고 열면 다시 고치기다
   */
  let chordStart = $state.raw<{ trackId: string; base: Song; bare: Song; redo?: MadeRedo; bareRedo?: Pick<MadeRedo, "plan">; reopen?: StartReopen } | undefined>(undefined);
  const canChordStart = $derived.by(() => labs.on && !rollRecording && !recordStatus && !tapEntry.active && !picking);
  async function openChordStart() {
    if (!canChordStart) return;
    if (accompMadeHere && song && startRecordOf(song, accompMadeHere)) {
      reeditAccomp(accompMadeHere.id);
      return;
    }
    // 음이 없고 템포·박자·조가 도중에 바뀌지 않는 곡이면 그 곡의 첫 트랙에 넣는다
    const empty = (s: Song) => s.tracks.length > 0 && s.tracks.every((tr) => tr.notes.length === 0) && [s.tempo, s.timeSig, s.keys ?? []].every((l) => l.length <= 1) && !lockedIds.has(s.tracks[0]!.id);
    if (!song || !empty(song)) {
      if (!(await askReplaceSong("new"))) return;
      openSong(newSong({ playerName: instrumentName("piano"), trackName: t("ui.newTrackName", { n: 1 }), profileId: newSongProfile().id }), "");
    }
    const first = song?.tracks[0];
    if (song && first) chordStart = { trackId: first.id, base: song, bare: song };
  }
  $effect(() => {
    if (!labs.on && chordStart) chordStart = undefined;
  });
  /** 화음으로 시작 다시 고치기. 이 창으로 되살릴 수 없는 기록이면 false (화음 반주 넣기 창으로 연다) */
  function reeditChordStart(record: MadeRecord): boolean {
    if (!history) return false;
    const now = history.song;
    const made = parseAccompMade(record.options);
    const trackId = made.trackId ?? record.trackId;
    if (!trackId || !now.tracks.some((tr) => tr.id === trackId)) return false;
    // 되돌릴 수 없는 까닭은 madePlan이 알린다. 그때는 화음 반주 넣기 창도 열 수 없다
    const plan = madePlan([record.id]);
    if (!plan) return true;
    const base = applyMadeRestore(now, plan);
    const reopen = reopenStart(now, record, made, { song: base, profile, trackId, room: accompRoom, canWrite: (d) => canWriteExactly(d, profile.length) });
    if (!reopen) return false;
    // 멜로디 후보까지 되돌린 곡. 되돌릴 수 없으면 반주만 되돌린 곡에서 멜로디 트랙의 음을 갈아 끼운다
    const both = reopen.seedId ? restoreMade(now, [record.id, reopen.seedId]) : undefined;
    const redo: MadeRedo = { record: record.id, plan, base, title: t("ui.chordStartReedit") };
    chordStart = { trackId, base, bare: both?.ok ? applyMadeRestore(now, both) : base, redo, ...(both?.ok ? { bareRedo: { plan: both } } : {}), reopen };
    return true;
  }
  function applyChordStart(result: { steps: readonly MadeStep[]; melody: "seed" | "none" | "keep"; tracks: number }) {
    const target = chordStart;
    if (!history || !target || staleMade(target.redo?.plan)) return;
    const plan = result.melody === "keep" ? target.redo?.plan : (target.bareRedo ?? target.redo)?.plan;
    if (!commit(madeCommands(t("ui.labChordStart"), result.steps, plan ? (s) => applyMadeRestore(s, plan) : undefined))) return;
    if (!target.redo) activeTrackId = target.trackId;
    flash(t(result.melody === "keep" ? "ui.chordStartDoneKeep" : result.melody === "seed" ? "ui.chordStartDone" : "ui.chordStartDoneEmpty", { n: result.tracks }));
  }
  /** 실험실 구간 순서 바꾸기 창. 창을 연 곡과 처음 상태를 들고 있다 */
  let sectionOrder = $state.raw<{ song: Song; start: OrderState } | undefined>(undefined);
  /** 이 곡을 열어 둔 동안 마지막 순서를 기억한다 (다른 곡을 열면 history가 바뀐다). 파일에는 남기지 않는다 */
  let sectionOrderKept: { history: typeof history; state: OrderState } | undefined;
  const canSectionOrder = $derived.by(() => !!song && !rollRecording && !recordStatus && !picking && song.tracks.some((tr) => tr.notes.length > 0));
  function openSectionOrder() {
    if (!labs.on || !song || !canSectionOrder) return;
    // MML 입력창에 남은 입력까지 넣은 곡으로 연다
    flushAllEditors();
    if (playback.playing) stop();
    sectionOrder = { song, start: reopenOrder(song, sectionOrderKept?.history === history ? sectionOrderKept?.state : undefined) };
  }
  $effect(() => {
    if (!labs.on && sectionOrder) sectionOrder = undefined;
  });
  /** 듣는 중인 것 (창의 버튼 이름). 연결 지점만 차례로 들을 때는 사이에 잠깐 멈춰도 듣는 중이다 */
  let orderHeard = $state<string | undefined>(undefined);
  let orderBetween = $state(false);
  let orderSong = $state.raw<Song | undefined>(undefined);
  const orderListening = $derived(orderHeard !== undefined && (previewingOf === "order" || orderBetween) ? orderHeard : undefined);
  let orderTurn = 0;
  function stopOrder() {
    orderTurn++;
    orderBetween = false;
    orderHeard = undefined;
    stopPreview();
  }
  async function listenOrder(what: OrderListen) {
    stopOrder();
    const turn = orderTurn;
    orderHeard = what.key;
    orderSong = what.song;
    if (!what.spans) return void listenPreview(what.song, { from: ZERO, noLoop: true, owner: "order" });
    orderBetween = true;
    for (const [from, to] of what.spans) {
      if (!(await listenPreview(what.song, { from, noLoop: true, owner: "order" })) || turn !== orderTurn) break;
      const run = playback.runs;
      const seconds = (positionToSeconds(what.song.tempo, to) - positionToSeconds(what.song.tempo, from)) / playRate;
      await new Promise((done) => setTimeout(done, seconds * 1000 + 150));
      // 그 사이 멈추거나 다른 재생을 시작했으면 다음 연결 지점으로 가지 않는다. 곡 끝에 닿아 저절로 멈춘 것은 이어 간다
      if (turn !== orderTurn || playback.runs !== run) break;
      if (playback.playing) stop();
    }
    if (turn === orderTurn) orderBetween = false;
  }
  async function openReordered(made: { song: Song; seconds: { before: number; after: number }; count: number }): Promise<boolean> {
    stopOrder();
    if (!(await askReplaceSong("song"))) return false;
    const title = t("ui.sectionOrderTitle", { title: made.song.meta.title || fileName.replace(/\.[^.]+$/, "") || t("ui.templateUntitled") });
    openSong({ ...made.song, meta: { ...made.song.meta, title } }, "");
    const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
    flash(t("ui.sectionOrderDone", { before: clock(made.seconds.before), after: clock(made.seconds.after), count: made.count }));
    return true;
  }
  /**
   * 비슷한 구간 찾기 (실험실 similarSpans). 패널(SimilarSpansPanel)이 원본·목록·계산을 들고, 여기는 세 보기에 넘길 표시와 명령 넣기만 잇는다
   */
  let similarSpans = $state.raw<SpanSource | undefined>(undefined);
  let spansShown = $state.raw<{ readonly marks: SpanMarks; readonly after: Song | undefined; readonly source: string; readonly place: string } | undefined>(undefined);
  let spansAfter = $state(false);
  let spansHeard = $state<string | undefined>(undefined);
  const spansListening = $derived(previewingOf === "spans" ? spansHeard : undefined);
  const spansOpen = $derived(!!similarSpans && !!song && labs.on);
  /** 세 보기가 그리는 곡: "옮긴 모습"이면 옮긴 곡 */
  const viewSong = $derived(spansShown?.after ?? song);
  const canSimilarSpans = $derived.by(() => canSectionOrder);
  const spanSourceNow = () => (song ? sourceFrom(song, { picked: spanPicks.notes, loop: loopRat(), cursor: editCursor(), activeTrackId }) : undefined);
  function openSimilarSpans() {
    if (!labs.on || !song || !canSimilarSpans) return;
    flushAllEditors();
    const source = spanSourceNow();
    if (!source) return;
    closePhraseBank();
    closeDrumPattern();
    spansAfter = false;
    // 이미 열려 있으면 지금 선택한 음으로 다시 연다
    similarSpans = source;
  }
  function closeSimilarSpans() {
    if (spansListening) stopPreview();
    similarSpans = undefined;
    spansShown = undefined;
    spansAfter = false;
  }
  $effect(() => {
    // 롤 녹화에는 표시가 찍히지 않게 닫는다
    if ((!labs.on || !song || rollRecording) && similarSpans) untrack(closeSimilarSpans);
  });
  /** 목록의 줄: 원본 트랙을 고르고 그곳으로 커서와 화면을 옮긴다 (세 보기 같게) */
  function showSpan(row: SpanRow, source: SpanSource) {
    if (!activeTrackId || !source.trackIds.includes(activeTrackId)) activeTrackId = source.trackIds[0];
    setCursor(row.at);
    // 타브는 커서가 옮겨지면 커서가 겨우 보이게만 따라간다. 그 뒤에 범위의 처음을 왼쪽 끝으로 맞춘다
    void tick().then(() => showTimeAt(toFloat(row.at)));
    if (viewMode !== "roll") return;
    const notes = [...row.diff.tracks.flatMap((x) => [...x.incoming, ...x.removed]), ...(song?.tracks.filter((x) => source.trackIds.includes(x.id)).flatMap((x) => x.notes.filter((n) => cmp(n.start, row.at) >= 0 && cmp(n.start, row.end) < 0)) ?? [])];
    if (notes[0]) roll?.reveal(toFloat(row.at), notes[0].pitch);
  }
  async function listenSpan(key: string, target: Song, from: Rat, to: Rat) {
    stopPreview();
    spansHeard = key;
    if (await listenPreview(target, { from, noLoop: true, owner: "spans" })) stopExcerptAt(target, from, to);
  }
  async function applySpans(source: SpanSource, places: readonly Rat[], volumes: boolean): Promise<boolean> {
    if (!history || picking) return false;
    spansAfter = false;
    spansShown = spansShown && { ...spansShown, after: undefined };
    flushAllEditors();
    const before = history.song;
    const plan = planCopyToSpans(before, source, places, volumes);
    if (plan.copied.length === 0) {
      refuse(t("ui.spansNotDone"));
      return false;
    }
    const locked = lockedNames(changedTrackIds(before, plan.song));
    if (locked && !(await askLocked(locked))) return false;
    if (!commit(copyToSpansCommand(source, plan.copied, volumes, t("ui.labSimilarSpans"), plan.promise))) return false;
    flash(t("ui.spansDone", { count: plan.copied.length }));
    return true;
  }
  /**
   * 악구 보관함 (실험실 phraseBank). 패널(PhrasePanel)이 목록, 넣을 곳, 계산을 들고, 여기는 커서와 세 보기의 표시(비슷한 구간 찾기와 같은 표시),
   * 듣기, 이어 붙이기 길로 넣기만 잇는다. 두 패널은 같은 자리를 쓰므로 하나를 열면 다른 하나를 닫는다
   */
  let phraseBankOn = $state(false);
  let phraseShown = $state.raw<{ readonly marks: SpanMarks; readonly text: string } | undefined>(undefined);
  let phraseFocus = $state<string | undefined>(undefined);
  let phraseHeard = $state<string | undefined>(undefined);
  /** 악구로 담기 창: 열 때 선택한 음 */
  let phraseSave = $state.raw<{ readonly song: Song; readonly ids: ReadonlySet<string> } | undefined>(undefined);
  const phraseListening = $derived(previewingOf === "phrase" ? phraseHeard : undefined);
  const phraseOpen = $derived(phraseBankOn && !!song && labs.on);
  const phrasePicks = $derived(pickInput ? pickedNow(pickInput, TOOL_RULES["lab.phraseSave"]) : NO_PICK);
  /**
   * 드럼 무늬 넣기 (실험실 drumPattern). 패널(DrumPatternPanel)이 칸과 계산을 들고, 여기는 커서와 트랙, 세 보기의 표시(악구 보관함과 같은 표시), 듣기,
   * 이어 붙이기 길로 넣기만 잇는다. 보기 아래에 뜨고, 비슷한 구간 찾기나 악구 보관함과는 한 번에 하나만 연다
   */
  let drumPatternOn = $state(false);
  let drumFolded = $state(false);
  let drumShown = $state.raw<{ readonly marks: SpanMarks; readonly text: string } | undefined>(undefined);
  /** 무늬 듣기가 지금 들려주는 곡 */
  let drumHeard = $state.raw<DrumLoop | undefined>(undefined);
  const drumOpen = $derived(drumPatternOn && !!song && labs.on);
  const drumLooping = $derived(previewingOf === "drumLoop");
  /** 폰: 좁거나 낮아서(가로로 든 폰) 보기 아래에 나눠 둘 수 없으면 화면 전체를 쓴다 */
  const drumSheet = $derived(drumOpen && (viewportWidth / remPx < 40 || viewportHeight / remPx < 32));
  /** 줄 이름: 드럼은 부위, 큰북·심벌즈처럼 소리가 하나인 악기는 악기 이름 (같은 악기의 악보가 더 있으면 번호를 붙인다) */
  function drumLaneName(_group: DrumGroup, id: string): string {
    if (!song || !songProfile(song).pitchlessInstruments.includes(id.split("#")[0]!)) return t(`drum.${id}` as MessageKey);
    const [canonical, k] = id.split("#");
    return `${instrumentName(canonical!)}${k ? ` ${k}` : ""}`;
  }
  function openDrumPattern() {
    if (!labs.on || !song) return;
    closeSimilarSpans();
    closePhraseBank();
    flushAllEditors();
    drumFolded = false;
    drumPatternOn = true;
  }
  /** 처음 표시할 때 피아노롤을 들어올 음의 높이로 옮긴다 (드럼은 음이 낮아 보이는 범위 밖이기 쉽다). 그 뒤로는 사용자가 옮긴 자리를 지킨다 */
  function showDrums(shown: typeof drumShown) {
    if (shown && !drumShown && viewMode === "roll") {
      const pitches = [...new Set(shown.marks.incoming.map((n) => n.pitch))].sort((a, b) => a - b);
      const pitch = pitches[Math.floor(pitches.length / 2)];
      // 표시 줄이 생기며 보기가 낮아진 뒤에 옮긴다
      if (pitch !== undefined) void tick().then(() => requestAnimationFrame(() => requestAnimationFrame(() => roll?.reveal(toFloat(shown.marks.from), pitch))));
    }
    drumShown = shown;
  }
  function stopDrums() {
    drumFollow.next = undefined;
    clearTimeout(drumFollow.timer);
    // 곡의 재생이나 다른 곳의 미리 듣기는 건드리지 않는다
    if (previewingOf === "drumLoop" || previewingOf === "drumAfter" || (previewPending !== undefined && playback.pending?.song === previewPending && (previewOwner === "drumLoop" || previewOwner === "drumAfter"))) stopPreview();
    drumHeard = undefined;
  }
  function closeDrumPattern() {
    stopDrums();
    drumPatternOn = false;
    drumShown = undefined;
  }
  $effect(() => {
    // 롤 녹화에는 표시가 찍히지 않게 닫는다
    if ((!labs.on || !song || rollRecording) && drumPatternOn) untrack(closeDrumPattern);
  });
  // 볼륨은 칸마다 정하므로, 패널이 떠 있는 동안 음량 레인을 접어 보기에 자리를 준다. 닫으면 열기 전 상태로 돌아온다
  $effect(() => (drumOpen ? untrack(holdVolumeLane) : undefined));
  /** 칸을 켤 때의 소리. 드럼은 짧게 눌러도 끝까지 울린다 */
  function soundDrum(trackId: string, pitch: number, vol: number) {
    if (recordStatus || tapEntry.active || drumLooping) return;
    const track = song?.tracks.find((tr) => tr.id === trackId);
    if (!song || !track) return;
    const inst = trackInstrument(song, track);
    engine.previewOn(inst.canonical, inst.program, pitch, velocityForVolume(profile, vol), profile, inst.packId, previewListenVoice(track.id), track.id).then(
      () => setTimeout(() => engine.previewOff(pitch), 150),
      () => {
        // 오디오를 못 켜도 편집은 이어 간다
      },
    );
  }
  async function loopDrums(loop: DrumLoop) {
    stopPreview();
    drumHeard = loop;
    await listenPreview(loop.song, { range: [ZERO, loop.to], noLoop: true, owner: "drumLoop", ownSound: true });
  }
  const drumFollow: { timer: ReturnType<typeof setTimeout> | undefined; busy: boolean; next: DrumLoop | undefined } = { timer: undefined, busy: false, next: undefined };
  /** 듣는 중에 칸을 바꾸면 멈추지 않고 갈아 끼운다. 길이나 빠르기가 바뀌었으면 들리던 자리부터 다시 재생한다. 잇달아 바꾸면 마지막 것만 */
  function followDrums(loop: DrumLoop) {
    drumFollow.next = loop;
    clearTimeout(drumFollow.timer);
    drumFollow.timer = setTimeout(() => void swapDrums(), 60);
  }
  async function swapDrums() {
    if (drumFollow.busy) return;
    drumFollow.busy = true;
    try {
      while (drumFollow.next && drumLooping && drumHeard) {
        const loop = drumFollow.next;
        const was = drumHeard;
        drumFollow.next = undefined;
        const same = cmp(was.to, loop.to) === 0 && was.song.tempo[0]!.bpm === loop.song.tempo[0]!.bpm;
        if (!same || (await playback.swap(loop.song)) === "restart") {
          if (!drumLooping) return;
          await listenPreview(loop.song, { range: [ZERO, loop.to], noLoop: true, keep: same, owner: "drumLoop", ownSound: true });
        }
        if (drumHeard === was) drumHeard = loop;
      }
    } finally {
      drumFollow.busy = false;
    }
  }
  async function listenDrumSong(target: Song, from: Rat, to: Rat) {
    stopPreview();
    if (await listenPreview(target, { from, noLoop: true, owner: "drumAfter", ownSound: true })) stopExcerptAt(target, from, to);
  }
  const sidePanel = $derived(spansOpen || phraseOpen);
  /** 폰: 패널이 아래 시트가 되고 아래 칸을 잠시 숨긴다 */
  const sideSheet = $derived(sidePanel && viewportWidth / remPx < 40);
  const shownMarks = $derived(drumOpen ? drumShown?.marks : phraseOpen ? phraseShown?.marks : spansShown?.marks);
  const tabOfPlayer = (playerId: string | undefined) => scoreTuningOf(song?.players.find((p) => p.id === playerId)?.tab) ?? { tuning: tuningName, capo };
  function openPhraseBank(focus?: string) {
    if (!labs.on || !song) return;
    closeSimilarSpans();
    closeDrumPattern();
    flushAllEditors();
    phraseShelf.reload();
    phraseFocus = focus;
    phraseBankOn = true;
  }
  function closePhraseBank() {
    if (phraseListening) stopPreview();
    phraseBankOn = false;
    phraseShown = undefined;
    phraseFocus = undefined;
  }
  function openPhraseSave() {
    if (!labs.on || !song) return;
    flushAllEditors();
    phraseShelf.reload();
    phraseSave = { song, ids: new Set(phrasePicks.notes.map((n) => n.id)) };
  }
  $effect(() => {
    // 롤 녹화에는 표시가 찍히지 않게 닫는다
    if ((!labs.on || !song || rollRecording) && phraseBankOn) untrack(closePhraseBank);
    if ((!labs.on || !song) && phraseSave) phraseSave = undefined;
  });
  async function listenPhrase(key: string, target: Song, from: Rat, to: Rat) {
    stopPreview();
    phraseHeard = key;
    if (await listenPreview(target, { from, noLoop: true, owner: "phrase" })) stopExcerptAt(target, from, to);
  }
  const PHRASE_PROBLEMS = { full: "ui.phraseFull", big: "ui.phraseBig" } as const;
  /** 보관함에 담는다. 담지 못했으면 까닭 */
  function keepPhrase(name: string, phrase: Song): StoredPhrase | string {
    let out: StoredPhrase | string = t("ui.phraseNoStore");
    const done = phraseShelf.change((now) => {
      const added = addPhrase(now, { name, song: phrase, now: Date.now(), app: APP_VERSION });
      out = added.ok ? added.item : t(PHRASE_PROBLEMS[added.problem]);
      return added.ok ? added.store : now;
    });
    return done || typeof out === "string" ? out : t("ui.phraseNoStore");
  }
  /** 악구 파일을 보관함에 더한다 */
  async function importPhrases(files: readonly File[]) {
    const problems: string[] = [];
    const added: StoredPhrase[] = [];
    for (const file of files) {
      const read = readPhraseFile(await file.text().catch(() => ""), file.name);
      if (read === "notPhrase") problems.push(t("ui.phraseNotFile", { name: file.name }));
      else if (read === "broken") problems.push(t("ui.phraseFileBroken", { name: file.name }));
      else {
        const kept = keepPhrase(read.name, read.song);
        if (typeof kept === "string") problems.push(kept);
        else added.push(kept);
      }
    }
    if (added.length > 0) flash(added.length === 1 ? t("ui.phraseSaved", { name: added[0]!.name }) : t("ui.phrasesAdded", { count: added.length }));
    error = [...new Set(problems)].join(" ");
    return added;
  }
  /** 악구 파일이면 보관함에 더할지 곡으로 열지 묻는다. 곡으로 열 것이 아니면 true */
  async function takePhraseFile(file: File): Promise<boolean> {
    if (!labs.on || !isProjectFileName(file.name)) return false;
    if (!looksLikePhrase(await file.text().catch(() => ""))) return false;
    const answer = await ask({ title: t("ui.phraseAsk"), body: file.name, action: t("ui.phraseToBank"), other: t("ui.phraseAsSong") });
    if (answer === false) return false;
    if (answer) {
      const added = await importPhrases([file]);
      if (added[0] && song) openPhraseBank(added[0].id);
    }
    return true;
  }
  /** 백업의 악구를 보관함에 합친다. 같은 악구는 고친 시각이 늦은 쪽 (설정 가져오기와 같은 규칙) */
  function addBackupPhrases(items: readonly StoredPhrase[]): string {
    let merged: ReturnType<typeof mergePhrases> | undefined;
    if (!phraseShelf.change((now) => (merged = mergePhrases(now, items)).store) || !merged) return t("ui.phraseNoStore");
    const count = merged.added.length + merged.replaced;
    return [
      count > 0 ? t("ui.phrasesAdded", { count }) : merged.deleted + merged.dropped.length === 0 ? t("ui.phrasesSame") : "",
      merged.deleted > 0 ? t("ui.phrasesDeletedHere", { count: merged.deleted }) : "",
      merged.dropped.length > 0 ? `${t("ui.phrasesDropped", { count: merged.dropped.length })}.` : "",
    ].filter(Boolean).join(" ");
  }
  /** 악구를 커서 자리에 넣는다 (실행 취소 한 칸). make: 입력창에 남은 입력을 넣은 뒤의 곡으로 다시 세운다 */
  async function insertPhrase(
    make: (target: Song) => PhrasePlan | undefined,
    texts: { readonly label: MessageKey; readonly done: MessageKey; readonly failed: MessageKey } = { label: "ui.labPhraseBank", done: "ui.phraseDone", failed: "ui.phraseNotDone" },
  ): Promise<boolean> {
    if (!history || picking) return false;
    flushAllEditors();
    const before = history.song;
    const plan = make(before);
    if (!plan?.ok) {
      refuse(t(texts.failed));
      return false;
    }
    let done = false;
    const problem = await applyPasteAt(plan.source, plan.options, {
      label: t(texts.label),
      finish: (notice) => {
        done = true;
        const now = history!.song;
        const old = new Set(before.tracks.flatMap((tr) => tr.notes.map((n) => n.id)));
        const into = new Set(plan.incoming.map((x) => x.trackId));
        const ids = now.tracks.flatMap((tr) => ((into.has(tr.id) || !before.tracks.some((x) => x.id === tr.id)) ? tr.notes.filter((n) => !old.has(n.id) && cmp(n.start, plan.from) >= 0 && cmp(n.start, plan.to) < 0).map((n) => n.id) : []));
        // 잇따라 넣기 쉽게 커서는 넣은 악구의 끝으로
        setCursor(plan.to);
        roll?.reveal(toFloat(plan.from));
        staff?.revealPlace(plan.from);
        void tick().then(() => selectNoteIds(ids));
        toastUndo(t(texts.done, { count: plan.stats.incoming }));
        if (notice) flash(notice);
      },
    });
    if (problem) refuse(problem);
    return done;
  }
  /** 화음 버튼 소리: 그 화음만 짧게. 듣는 중 표시(accompRun)는 켜지 않는다 */
  function soundChord(chord: AccompChord) {
    const like = chordStart?.base.tracks.find((tr) => tr.id === chordStart?.trackId);
    if (!chordStart || !like) return;
    const { mml: _mml, comments: _comments, ...rest } = like;
    const dur = rat(1, 2);
    const tones = chordTones(chord, Array.isArray(chord.tensions) ? (chord.tensions as readonly Tension[]) : []).map((x, i) => (i === 0 ? 48 : 60) + x.pc);
    const tracks: Track[] = tones.map((pitch, i) => ({ ...rest, id: `chord-${i}`, mute: false, solo: false, notes: [{ id: `chord-n${i}`, start: ZERO, dur, pitch, vol: 9, tie: "none" }] }));
    if (playback.playing) stop();
    void listenExcerpt({ ...chordStart.base, tempo: [{ at: ZERO, bpm: 100 }], tracks }, ZERO, dur);
  }
  /** 화음 반주 들어 보기로 시작한 재생 번호. 창에서 바꾼 것을 이 재생에만 이어 붙인다 */
  let accompRun = $state<number | undefined>(undefined);
  const accompListening = $derived(playback.playing && accompRun !== undefined && accompRun === playback.runs);
  let accompFollow: { timer: ReturnType<typeof setTimeout> | undefined; busy: boolean; next: (() => Promise<void>) | undefined } = { timer: undefined, busy: false, next: undefined };
  /** 마지막으로 요청한 반주 들어 보기 곡. 소리를 준비하는 사이 창을 닫거나 멈춰도 그 요청을 멈추려고 둔다 (previewPending과 같다) */
  let accompPending: Song | undefined;
  /** 지금 들려주는 구간. 창에서 넣을 범위를 바꾸면 멈출 자리도 바꾼다 */
  let accompRange: readonly [Rat, Rat] | undefined;
  function stopAccomp() {
    clearTimeout(accompFollow.timer);
    accompFollow = { timer: undefined, busy: false, next: undefined };
    const preparing = accompPending !== undefined && playback.pending?.song === accompPending;
    accompPending = undefined;
    if (accompListening || preparing) stop();
    accompRun = undefined;
  }
  /**
   * 들어 보는 중에 창에서 바꾸면 멈추지 않고 이어 간다. 트랙 수가 같으면 재생 엔진이 약 0.3초 뒤부터 새 음으로 갈아 끼우고,
   * 트랙 수가 달라졌으면 지금 들리던 자리부터 새 반주로 다시 재생한다. 범위를 바꾸면 새 범위의 끝에서 멈추고,
   * 들리던 자리가 새 범위 밖이면 새 범위의 처음부터 듣는다. 잇달아 바꾸면 마지막 것만 넣는다
   */
  function followAccomp(preview: Song, range: readonly [Rat, Rat]) {
    if (!accompListening) return;
    const run = accompFollow;
    const work = async () => {
      if (!accompListening) return;
      const heard = accompHeard(preview);
      const was = accompPending;
      const again = async (from: Rat) => {
        accompPending = heard;
        accompRange = range;
        await listenExcerpt(heard, from, range[1]);
        if (run === accompFollow && playback.playing) accompRun = playback.runs;
      };
      const moved = !accompRange || cmp(accompRange[0], range[0]) !== 0 || cmp(accompRange[1], range[1]) !== 0;
      // 들리던 자리는 들리던 곡의 템포로 센다. 템포나 박자가 바뀌었으면 갈아 끼우지 않고 그 자리부터 다시 재생한다 (화음으로 시작)
      const before = playback.playhead(was ?? heard);
      if (moved && before !== undefined && (before < toFloat(range[0]) || before >= toFloat(range[1]))) return again(range[0]);
      if (was && before !== undefined && (was.tempo.length !== heard.tempo.length || was.tempo.some((e, i) => cmp(e.at, heard.tempo[i]!.at) !== 0 || e.bpm !== heard.tempo[i]!.bpm))) return again(asRat(before));
      const result = await playback.swap(heard);
      if (run !== accompFollow || result === "idle" || !accompListening) return;
      const at = playback.playhead(heard);
      if (at === undefined || at >= toFloat(range[1])) return;
      if (result === "restart") return again(asRat(at));
      if (moved) stopExcerptAt(heard, asRat(at), range[1]);
      accompRange = range;
    };
    run.next = work;
    clearTimeout(run.timer);
    const step = async () => {
      if (run.busy || !run.next) return;
      const next = run.next;
      run.next = undefined;
      run.busy = true;
      try {
        await next();
      } finally {
        run.busy = false;
      }
      if (run === accompFollow && run.next) void step();
    };
    run.timer = setTimeout(() => void step(), 120);
  }
  function accompHeard(preview: Song): Song {
    // 들려주는 사본에서만: 새 반주 트랙은 곡의 솔로·음소거에 가려지지 않게 (솔로가 있으면 반주도 솔로로 함께 든다)
    const old = new Set((song?.tracks ?? []).map((tr) => tr.id));
    const anySolo = preview.tracks.some((tr) => tr.solo);
    return { ...preview, tracks: preview.tracks.map((tr) => (old.has(tr.id) ? tr : { ...tr, mute: false, solo: anySolo })) };
  }
  async function listenAccomp(preview: Song, range: readonly [Rat, Rat]) {
    stopAccomp();
    if (playback.playing) stop();
    const run = accompFollow;
    const heard = accompHeard(preview);
    accompPending = heard;
    accompRange = range;
    const ok = await listenExcerpt(heard, range[0], range[1]);
    if (ok && run === accompFollow) accompRun = playback.runs;
  }
  function applyAccomp(result: { command: Command; made: AccompMade; trackId: string; picked: readonly string[]; tracks: number }) {
    const target = accomp;
    if (!history || !target || staleMade(target.redo?.plan)) return;
    const options = accompMadeOptions(result.made);
    const before = history.song;
    const next = commit(madeCommand(result.command, { tool: "accomp", options, trackId: result.trackId, picked: result.picked }, redoBase(target.redo)));
    if (!next) return;
    const added = next.tracks.filter((tr) => !before.tracks.some((o) => o.id === tr.id));
    flash(t("ui.accompDone", { n: added.length || result.tracks }));
  }

  /**
   * 실험실 화음 바꾸기 (설계_화음_바꾸기.md): 한 칸의 화음을 다른 후보로 들어 보고 바꾼다. 멜로디는 바꾸지 않는다.
   * 세 보기 같은 길: 화음 이름 누르기, 이름 줄 오른쪽 클릭 메뉴, 실험실 → 주법·꾸밈 ▸, 명령 찾기. 메뉴로 열면 재생 위치의 칸이다
   */
  let reharm = $state.raw<{ at: Rat; anchor: { x: number; y: number } | undefined } | undefined>(undefined);
  const canReharm = $derived.by(() => !!song && labs.on && !rollRecording && !recordStatus && !tapEntry.active);
  function openReharm(at?: Rat, anchor?: { x: number; y: number }) {
    if (!song || !canReharm) return;
    if (!song.tracks.some((tr) => tr.notes.length > 0)) {
      flash(t("ui.reharmNoNotes"));
      return;
    }
    reharm = { at: at ?? asRat(playback.playhead(song) ?? cursor ?? 0), anchor };
  }
  const reharmLabel = (label: ChordLabel | undefined, x: number, y: number) => openReharm(label && asRat(label.at), { x, y });
  $effect(() => {
    chordPick.run = canReharm ? reharmLabel : undefined;
    if (!labs.on && reharm) reharm = undefined;
  });
  function applyReharm(outcome: ReharmOutcome, note: { bar: number; from: string; to: string }) {
    if (commit(outcome.command)) flash(t("ui.reharmDone", note));
  }

  /**
   * 실험실 고른 음만 듣기 (beta.6): 고른 음만 남긴 곡을 첫 음부터 마지막 음 끝까지 들려준다. 고른 음이 없으면 반복 구간 안의 지금 트랙 음.
   * 곡·실행 취소·트랙 M·S는 바꾸지 않는다 (들려주는 사본에서만 음소거·솔로를 풀어 고른 음이 들리게 한다)
   */
  const playPickedTargets = $derived.by((): readonly Note[] => {
    if (!song) return [];
    if (pickedNotes().length > 0) return pickedNotes();
    const range = loopRat();
    const track = activeTrackId ? song.tracks.find((tr) => tr.id === activeTrackId) : undefined;
    if (!range || !track) return [];
    return track.notes.filter((n) => cmp(n.start, range[1]) < 0 && cmp(add(n.start, n.dur), range[0]) > 0);
  });
  function playPicked() {
    if (!song || recordStatus || tapEntry.active) return;
    const picked = playPickedTargets;
    if (picked.length === 0) {
      flash(t("ui.playPickedNone"));
      return;
    }
    const ids = new Set(picked.map((n) => n.id));
    const played: Song = { ...song, tracks: song.tracks.map((tr) => ({ ...tr, mute: false, solo: false, notes: tr.notes.filter((n) => ids.has(n.id)) })) };
    const from = picked.reduce<Rat>((m, n) => (cmp(n.start, m) < 0 ? n.start : m), picked[0]!.start);
    const to = picked.reduce<Rat>((m, n) => (cmp(add(n.start, n.dur), m) > 0 ? add(n.start, n.dur) : m), add(picked[0]!.start, picked[0]!.dur));
    if (playback.playing) stop();
    listenExcerpt(played, from, to);
  }
  // 벤딩: 고른 음을 반음 걸음 & 사슬로. 만든 기록에 남아 되돌리기·다시 고치기가 되고 타브에 7b9로 보인다.
  // 타브에서 열면 새 음도 원래 음이 보이는 줄에 놓는다
  let bend = $state.raw<{ picked: readonly Note[]; target: readonly string[]; strings?: ReadonlyMap<string, number>; redo?: MadeRedo; initial?: BendChoice; excluded?: readonly string[] } | undefined>(undefined);
  function openBend() {
    const picks = song && takePicked(techPicks);
    if (!song || !picks) return;
    const sounds = soundPicks(song, picks);
    const spots = tabSpotsOf(sounds.notes);
    bend = { picked: picks.notes, target: targetLines(t, song.timeSig, sounds), ...(spots ? { strings: stringsIn(spots) } : {}) };
  }
  function applyBend(result: BendResult, choice: BendChoice, excluded: readonly string[]) {
    const target = bend;
    if (!history || !target || result.changes.length === 0 || staleMade(target.redo?.plan)) return;
    if (!result.changes.every((c) => editable(c.trackId))) return;
    const out = unfuse(fusedOf(target), result);
    const command = setTracksNotes(out.changes.map((c) => ({ trackId: c.trackId, notes: c.notes })), t("ui.labBend"));
    const options = { choice, strings: [...(target.strings ?? [])], excluded: [...excluded] };
    if (!commit(madeCommand(command, { tool: "bend", options, picked: target.picked.map((n) => n.id) }, redoBase(target.redo)))) return;
    selectNoteIds(out.chain);
  }
  /** 창의 계산 결과를 넣은 곡 (들어 보기용. 곡은 바꾸지 않는다) */
  function withChanges(base: Song, changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[]): Song {
    if (changes.length === 0) return base;
    const changed = new Map(changes.map((c) => [c.trackId, c.notes]));
    return { ...base, tracks: base.tracks.map((tr) => (changed.has(tr.id) ? { ...tr, notes: changed.get(tr.id)! } : tr)) };
  }
  /** 짧게 끊기 창의 듣기: 고른 음 구간 앞뒤 한 박씩을 원래대로 또는 끊은 대로 (곡 전체 트랙을 같이) */
  function listenGate(result: GateResult | undefined) {
    const target = gate;
    if (!song || !target || target.picked.length === 0) return;
    const base = target.redo?.base ?? song;
    const played = withChanges(base, result?.changes ?? []);
    const { picked } = fusedOf(target);
    const first = picked.reduce<Rat>((m, n) => (cmp(n.start, m) < 0 ? n.start : m), picked[0]!.start);
    const last = picked.reduce<Rat>((m, n) => (cmp(add(n.start, n.dur), m) > 0 ? add(n.start, n.dur) : m), add(picked[0]!.start, picked[0]!.dur));
    const beat = rat(1, 4);
    listenExcerpt(played, cmp(first, beat) > 0 ? sub(first, beat) : rat(0), add(last, beat));
  }
  // 실험실 울림: 울림 넣기 창(고른 음이나 지금 트랙에서 조건에 맞는 음)과 울림 찍기 (피아노롤 도구로 누른 자리, 타브·메뉴는 커서 자리부터)
  let reverbDialog = $state.raw<{ trackId: string; picked: readonly Note[] } | undefined>(undefined);
  function openReverb() {
    if (!song || !activeTrackId || !labs.on) return;
    reverbDialog = { trackId: activeTrackId, picked: pickedNotes() };
  }
  // 원곡 대조 셈여림 (보기만): 원곡 세기 요약은 처음 열 때 한 번 만들고 원곡을 바꾸면 버린다
  let loudnessOpen = $state(false);
  let referencePower = $state.raw<ReferencePower | undefined>(undefined);
  /** 템포 자동 맞추기에 쓰는 원곡 크로마·온셋. 세기 요약처럼 처음 열 때 한 번 만들고 원곡을 바꾸면 버린다 */
  let referenceAlign = $state.raw<AlignFeatures | undefined>(undefined);
  function openLoudness() {
    if (!song || !reference) return;
    referencePower ??= engine.referencePower();
    referenceAlign ??= engine.referenceAlignFeatures();
    if (referencePower) loudnessOpen = true;
    raiseFloat("loudness");
    // 셈여림은 모든 트랙을 함께 센다: 듣기 소리 트랙이 끼면 알린다
    if (loudnessOpen) warnVoiced(song.tracks.map((tr) => tr.id));
  }
  // 실험실 음량 레인 원곡 세기 안내선 (보기만): 원곡이 있으면 레인에 단추가 생기고, 켰을 때만 음 시작마다 원곡 세기를 잰다.
  // 세기 요약은 원곡마다 한 번 만든다 (파형 요약이 바뀌면 = 원곡을 바꾸면 다시)
  let guidePowerCache: { peaks: Peaks; power: ReferencePower | undefined } | undefined;
  function guidePower(peaks: Peaks): ReferencePower | undefined {
    if (guidePowerCache?.peaks !== peaks) guidePowerCache = { peaks, power: referencePower ?? engine.referencePower() };
    return guidePowerCache.power;
  }
  const noGuide: ReadonlyMap<string, number> = new Map();
  const loudnessGuide = $derived.by(() => {
    if (!labs.on || !song || !reference || !referencePeaks) return undefined;
    if (!volumeLane.guide) return () => noGuide;
    const peaks = referencePeaks;
    const power = guidePower(peaks);
    if (!power) return undefined;
    const prof = profile;
    const onsets = guideOnsets(song, power, peaks, reference.offsetMs / 1000, prof);
    return (range: readonly [number, number]) => fitGuide(onsets, prof, range).targets;
  });
  // 실험실 음원에서 받아 적기: 모든 기기는 브라우저 안 basic-pitch, 열쇠가 있으면(scriptorOn) PC는 Basic Scriptor(로컬 서버)도. 결과는 MIDI 불러오기 창으로
  // loopOnly: 받아 적을 곳을 반복 구간으로 고른 채 연다 (1.1.5). 구간만 받아 적은 결과는 새 곡이 아니라 loopInsert 창을 거쳐 지금 곡에 넣는다
  let transcribeOpen = $state.raw<{ readonly loopOnly: boolean } | undefined>(undefined);
  /** 폰·아이패드 (원곡 줄의 듣기와 보기 항목을 버튼 하나에 모은다) */
  const touchDevice = !pcEnvironmentNow();
  const pcEnvironment = $derived(scriptorOn() && pcEnvironmentNow());
  function openTranscribe(loopOnly = false) {
    // 영상 속도를 재는 중에는 곡을 바꾸는 입구를 닫는다 (받아 적기 결과는 새 곡을 연다)
    if (labs.on && !picking) transcribeOpen = { loopOnly };
  }
  $effect(() => {
    if (!labs.on && transcribeOpen) transcribeOpen = undefined;
  });
  /** 받아 적은 음을 놓을 시간 틀: 지금 곡의 템포·박자·조표와 원곡 어긋남 (재생과 같은 뜻: 원곡 시각 = 곡 시각 + 어긋남) */
  const transcribeTiming = $derived(song ? { tempo: song.tempo, timeSig: song.timeSig, keys: song.keys, offsetSeconds: (reference?.offsetMs ?? 0) / 1000 } : undefined);
  /** "반복 구간만 받아 적기"를 쓸 수 없는 까닭 (쓸 수 있으면 undefined) */
  const transcribeLoopBlocked = (): string | undefined =>
    !reference || loadingReference ? t("ui.loudnessNoReference") : !loopRat() ? t("ui.transcribeLoopNoLoop") : picking ? t("ui.importWhilePicking") : undefined;
  /** 구간을 사람이 읽는 글로: 마디선에 맞으면 마디 번호, 아니면 마디:박 */
  function spanLabel(s: Song, { from, to }: LoopSpan): string {
    const [a, b] = barsOfRange(s.timeSig, from, to);
    if (eq(measureStart(s.timeSig, from), from) && eq(measureStart(s.timeSig, to), to)) return t("ui.loopInsertBars", { bars: a === b ? `${a}` : `${a}-${b}` });
    const where = (at: Rat) => {
      const { bar, beat } = barBeatAt(s.timeSig, at);
      return `${bar}:${Number.isInteger(beat) ? beat : beat.toFixed(2)}`;
    };
    return `${where(from)}-${where(to)}`;
  }
  /** 받아 적은 구간을 넣을 트랙을 고르는 창 (이어 붙이기 창의 줄인 모양) */
  let loopInsert = $state.raw<{ readonly source: Song; readonly preset: LoopSpan & { readonly label: string; readonly targets: ReadonlyMap<string, PasteTarget> } } | undefined>(undefined);
  /** 이 곡에서 지난번에 고른 넣을 트랙 (이번 실행 동안만). 같은 구간을 다시 받아 적을 때 다시 고르지 않게 */
  let loopTargets: ReadonlyMap<string, PasteTarget> = new Map();
  async function applyLoopInsert(source: Song, options: PasteAtOptions): Promise<string | undefined> {
    const range = loopInsert?.preset.label ?? "";
    const why = await applyPasteAt(source, options, { task: "transcribeLoop", label: t("ui.transcribeLoop"), done: (count) => t("ui.loopInsertDone", { range, count }) });
    if (why === undefined) {
      const next = new Map(loopTargets);
      for (const [id, key] of sourceKeys(source)) next.set(key, options.map.get(id) ?? { kind: "skip" });
      loopTargets = next;
    }
    return why;
  }
  function stampReverb(trackId: string, noteId: string, at: Rat) {
    if (!song || !history || !labs.on) return;
    const used = new Set(song.tracks.flatMap((tr) => tr.notes.map((n) => n.id)));
    let k = 0;
    const newId = () => {
      let id: string;
      do id = `rv${++k}`;
      while (used.has(id));
      used.add(id);
      return id;
    };
    const r = planReverbStamp(song, trackId, noteId, at, stampTail(reverbPrefs.choice), profile, { locked: lockedIds, canWrite: (d) => canWriteExactly(d, profile.length), newId });
    if (r.changes.length === 0) {
      error = t("ui.labReverbStampNone");
      return;
    }
    applyLab(r, t("ui.labReverbStamp"));
  }
  /** 커서 자리 음에 울림 찍기 (타브 커서, 피아노롤은 재생 커서). 커서가 음 시작이면 끝에서부터 놓는다 */
  function stampReverbAtCursor() {
    if (!song || !activeTrackId) return;
    const at = placeForCommand();
    const track = song.tracks.find((tr) => tr.id === activeTrackId);
    const note = at && track?.notes.find((n) => cmp(n.start, at) <= 0 && cmp(at, add(n.start, n.dur)) < 0);
    if (!at || !note) {
      error = t("ui.labReverbStampNone");
      return;
    }
    stampReverb(activeTrackId, note.id, at);
  }
  $effect(() => {
    if (!labs.on && rollTool === "reverb") rollTool = "pen";
  });
  const tempoRampItem: MenuItem = $derived({
    label: t("ui.tempoRamp") + "…",
    title: t("ui.tempoRampHelp"),
    disabled: !song,
    run: openTempoRamp,
  });
  const tempoSnapItems: MenuAction[] = $derived([
    {
      label: t("ui.tempoSnap") + "…",
      title: reference ? t("ui.tempoSnapHelp") : t("ui.tempoSnapNoReference"),
      disabled: !song || !reference || !referencePeaks,
      run: () => (tempoSnapOpen = "snap"),
    },
    { label: t("ui.tempoTidy") + "…", title: t("ui.tempoTidyHelp"), disabled: !song, run: () => (tempoSnapOpen = "tidy") },
  ]);
  const tempoListItem: MenuItem = $derived({ label: t("ui.tempoList"), title: t("ui.labTempoListHelp"), checked: tempoListOpen, disabled: !song, run: () => (tempoListOpen = !tempoListOpen) });
  const fermataItem: MenuItem = $derived({
    label: t("ui.fermata") + "…",
    title: fermataTarget() ? t("ui.fermataHelp") : t("ui.fermataNoTarget"),
    disabled: !fermataTarget(),
    run: openFermata,
  });
  const tempoLengthItem: MenuItem = $derived({ label: t("ui.tempoLength") + "…", title: t("ui.tempoLengthHelp"), disabled: !song, run: () => (tempoLengthOpen = true) });
  // 연주 누락음 고치기 창 (실험실 → 고르기·고치기 ▸, 곡 검사 줄. 위험 자리가 없으면 창이 "없습니다"를 알린다)
  const fastRunItem: MenuItem = $derived({ label: t("ui.fastRunFix") + "…", title: t("ui.labNoteDropHelp"), disabled: !song, run: openFastRun });
  // 조건으로 음 고르기 (실험실 → 고르기·고치기 ▸)
  const pickNotesItem: MenuItem = $derived({ label: t("ui.pickNotes") + "…", title: t("ui.labPickNotesHelp"), disabled: !song, run: openPickNotes });
  // 고른 음을 격자에 맞추기 (실험실 → 고르기·고치기 ▸)
  // 오선보에서도 연다 (설계 "마디별 템포 받기와 격자 맞추기" 11장): 고른 음 목록은 세 보기 모두 같은 NoteEditor 약속에서 온다
  const snapItem: MenuItem = $derived({ label: t("ui.snapNotes") + "…", title: t("ui.labSnapNotesHelp"), disabled: !song || pickedNotes().length === 0, run: () => (snapOpen = true) });
  /** 잇단음 되살리기 창. offer면 게임을 바꾼 뒤 권하는 것 */
  let tupletRestore = $state<{ offer: boolean; scope?: "song" } | undefined>(undefined);
  /**
   * 실험실 게임 바꾸기: 곡의 게임 이름표만 바꾼다 (실행 취소 한 칸). 음·템포·원문은 그대로다 (원문은 자기 셈을 갖고,
   * 지금 게임 셈과 다른 원문은 곡에서 쓴 글을 보여 준다). 묻는 창 없이 바꾸고 바꾼 것을 알린다
   */
  function switchGame(profileId: string) {
    if (!song) return;
    const before = song;
    const from = songProfile(before);
    const preview = songProfileChange(song, profileId);
    if (preview.song === song) return;
    const command = setSongProfile(profileId, t("ui.labGameProfile"));
    const switched = commit(command);
    if (!switched) return;
    noteClipboard.switched(command, from.id, songProfile(switched).id);
    // 음을 고치지 않고 게임을 잇달아 바꾸면 처음 게임과 견준다: 음은 그 게임에서 들리던 그대로다
    const origin = gameNotice && gameNotice.to === from.id && gameNotice.tracks === before.tracks ? gameNotice.from : from.id;
    gameNotice = { from: origin, to: songProfile(preview.song).id, tracks: before.tracks, shut: false };
    gameNoticeChecks = checkGameNotice(preview.song, gameNotice);
    // 정확한 분수 게임으로 왔고 틱으로 나뉜 잇단음(PC 글로 읽은 곡)이 있으면 되살리기를 권한다
    if (restoreTuplets(preview.song, lockedIds).tracks.length > 0) tupletRestore = { offer: true, scope: "song" };
    // 확인할 것이 있으면 안내 줄이 알린다. 없으면 한 줄 알림이면 충분하다
    if (!gameNoticeShown) refuse(t("ui.profileChanged", { game: t(`ui.profileName.${profileId}` as MessageKey) }));
  }
  /**
   * 게임을 바꾼 순간의 안내 줄 (GameNotice). from은 음이 쓰인 게임, to는 지금 게임, tracks는 바꾼 순간의 트랙들(그대로면 음을 고치지 않은 것)이다.
   * 실행 취소로 게임이 돌아가거나 다른 곡을 열면 보이지 않는다. 닫아도(shut) from은 남겨, 다시 바꿀 때 처음 게임과 견준다
   */
  let gameNotice = $state.raw<{ readonly from: string; readonly to: string; readonly tracks: readonly Track[]; readonly shut: boolean } | undefined>(undefined);
  let gameNoticeChecks = $state.raw<GameChecks | undefined>(undefined);
  const checkGameNotice = (s: Song, n: { readonly from: string; readonly to: string }) => gameChecks(s, songProfile({ meta: { profileId: n.from } }), songProfile({ meta: { profileId: n.to } }), { canonicalOf });
  // 같은 게임 안에서 바꾼 것(노래 파트 제외)이나 처음 게임으로 돌아온 것은 새로 확인할 것이 없어 한 줄 알림만 한다
  const gameNoticeLive = $derived(!!gameNotice && !gameNotice.shut && !!song && gameChoiceOn() && songProfile(song).id === gameNotice.to && gameKind(gameNotice.from) !== gameKind(gameNotice.to));
  const gameNoticeShown = $derived(gameNoticeLive && !!gameNoticeChecks && gameCheckCount(gameNoticeChecks) > 0);
  // 고치는 동안 남은 것을 다시 센다. 글자 수까지 세므로 손을 멈춘 뒤에 센다
  $effect(() => {
    if (!gameNoticeLive || !song || !gameNotice) return;
    const [s, n] = [song, gameNotice];
    void canonicalOf;
    const timer = setTimeout(() => (gameNoticeChecks = checkGameNotice(s, n)), GAME_NOTICE_DELAY_MS);
    return () => clearTimeout(timer);
  });
  /** 다른 게임용으로 옮기기 창을 연다 (from = 음이 쓰인 게임, to = 옮길 게임). 옮기기 기능이 채우고, 없으면 안내 줄과 게임 메뉴에 버튼을 두지 않는다 */
  const openGameMove = $derived(gameChoiceOn() ? showGameMove : undefined);
  let gameMoveOpen = $state<{ readonly from: string; readonly to: string } | undefined>(undefined);
  function showGameMove(from: string, to: string) {
    if (!song) return;
    stopPreview();
    statusPanel = undefined;
    // 창은 지금 곡으로 세므로 편집기에 남은 입력을 먼저 넣는다
    flushAllEditors();
    gameMoveOpen = { from, to };
  }
  /** 메뉴와 곡 검사에서 여는 옮기기: 게임 바꾸기로 이름만 바꾼 곡이면 바꾸기 전 게임에서 지금 게임으로, 아니면 지금 게임에서 다른 게임으로 */
  function openGameMoveHere(toCurrent = false) {
    const now = profile.id;
    const other = Object.values(PROFILES).find((p) => gameKind(p.id) !== gameKind(now))!.id;
    const before = gameNotice?.to === now && gameKind(gameNotice.from) !== gameKind(now) ? gameNotice.from : undefined;
    if (before || toCurrent) openGameMove?.(before ?? other, now);
    else openGameMove?.(now, other);
  }
  const gameMoveOptions = $derived<GameMoveOptions>({
    nameOf: instrumentName,
    stringsOf: (tab) => tuningStrings(scoreTuningOf(tab) ?? { tuning: tuningName, capo }),
    tuningNamed: (strings) => Object.entries(TUNINGS).find(([, x]) => x.strings.length === strings.length && x.strings.every((s, k) => s === strings[k]))?.[0],
    checks: { canonicalOf, voiceDrop: true },
  });
  const gameMoveVersion = (from: GameProfile) => t("ui.gameMoveBefore", { game: gameShort(gameKind(from.id)) });
  /** 사본의 제목. 앞서 옮긴 사본을 다시 옮기면 게임 이름을 겹쳐 붙이지 않는다 */
  function gameMoveTitle(to: GameProfile): string {
    const title = song?.meta.title || fileName.replace(/\.[^.]+$/, "") || t("ui.recoverUntitled");
    const plain = GAME_KINDS.map((k) => ` (${gameName(k)})`).find((x) => title.endsWith(x) && title.length > x.length);
    return `${plain ? title.slice(0, -plain.length) : title} (${gameName(gameKind(to.id))})`;
  }
  /** 옮긴 곡을 넣는다. 사본이면 지금 곡은 지난 작업에 그대로 남고, 어느 쪽이든 옮기기 전 곡을 이름 붙인 버전으로 남긴다 */
  async function applyGameMove(plan: GameMovePlan, how: GameMoveHow): Promise<boolean> {
    const before = history?.song;
    if (!before || picking) return false;
    if (before !== plan.source) {
      flash(t("ui.askSongMoved"));
      return false;
    }
    const command = gameMove(plan, t("ui.gameMove"));
    const version = gameMoveVersion(plan.from);
    if (how === "copy") {
      // 이 곡을 바꿀 때와 같은 검사를 지난 곡만 사본으로 연다
      const trial = newHistory(before);
      const moved = trial.run(command);
      if (trial.refused || !plan.song) return false;
      // 원래 곡이 지난 작업에 남는다고 약속한다. 열고 고치지 않은 곡은 보통 적지 않으므로 여기서 꼭 적고, 적지 못하면 열지 않는다
      autosaved.reset(undefined);
      try {
        await flushAutosave();
      } catch {
        refuse(t("ui.gameMoveNotKept"));
        return false;
      }
      if (history?.song !== before) {
        flash(t("ui.askSongMoved"));
        return false;
      }
      const title = gameMoveTitle(plan.to);
      const editor = editorState();
      const fields = kept;
      openSong({ ...moved, meta: { ...moved.meta, title } }, "", undefined, { recorded: editor });
      kept = fields;
      applyEditor(editor);
      const saved = addSnapshot([], before, { name: version });
      if (saved.ok) snapshots = saved.list;
      flushAutosave().catch(() => {});
      flash(t("ui.gameMoveDoneCopy", { title }));
    } else {
      const locked = lockedNames(before.tracks.filter((tr) => plan.song?.tracks.find((x) => x.id === tr.id) !== tr).map((tr) => tr.id));
      if (locked && !(await askLocked(locked))) return false;
      const saved = addSnapshot(snapshots, before, { name: version });
      if (!saved.ok) {
        refuse(t("ui.versionFull", { max: SNAPSHOT_NAMED_MAX }));
        return false;
      }
      if (!commit(command)) return false;
      snapshots = saved.list;
      flushAutosave().catch(() => {});
      toastUndo(t("ui.gameMoveDone", { game: gameName(gameKind(plan.to.id)), version }));
    }
    // 음이 이제 새 게임용이다
    gameNotice = undefined;
    // 적는 높이가 한두 옥타브 바뀌므로 지금 트랙의 음이 보이게 맞춘다
    await tick();
    const track = song?.tracks.find((tr) => tr.id === activeTrackId) ?? song?.tracks[0];
    const at = cursorExact ?? ZERO;
    const note = track?.notes.find((n) => cmp(n.start, at) >= 0) ?? track?.notes[0];
    if (note) roll?.reveal(toFloat(note.start), note.pitch);
    return true;
  }

  /** 고른 음 길이 ×2·½ (첫 음 시작 기준으로 리듬 모양을 지킨다) */
  function scaleSelection(factor: Rat, label: string): boolean {
    if (!hasSelection()) return false;
    // 고르지 않은 음은 지우거나 줄이지 않는다: 그 음 앞까지만 늘리고, 늘릴 자리가 없으면 바꾸지 않는다 (타브는 트랙마다 같은 기준)
    if (lengthEditor?.scaleSelected(factor, label)) return true;
    refuse(t("ui.lengthNoRoom"));
    return false;
  }

  /** 고른 음이 있는지 (피아노롤·오선보 여러 트랙 고르기면 다른 트랙에서 함께 고른 음도) */
  const hasSelection = () => (editor?.selection().length ?? 0) > 0 || (wideEditor()?.wideSelection().length ?? 0) > 0;

  /** 키로 한 편집을 거절할 때: 같은 알림을 전에 닫았어도 누를 때마다 다시 띄운다 (닫은 뒤 키가 먹통처럼 보이지 않게) */
  function refuse(message: string) {
    error = message;
    dismissedSig = "";
  }

  /** 길이 키가 바꿀 음. 타브에서 커서 음으로 대신하면 그 칸을 화면에 보이고 cursorIds로 넘긴다 */
  function lengthTarget(): { notes: readonly Note[]; cursorIds?: readonly string[] | undefined } {
    const { from, notes } = lengthPicks;
    // 바꾸기 전에 커서 칸을 보이게 (고른 음도 커서 음도 없으면 새 음 길이만 바뀐다)
    if (viewMode === "tab" && from !== "selection") placeForCommand();
    return { notes, cursorIds: from === "place" ? notes.map((n) => n.id) : undefined };
  }
  /** 길이를 정확히 ×factor 하거나 아예 바꾸지 않는다 (점·셋잇단, 세 보기 같은 규칙) */
  function scaleExact(factor: Rat, label: string, cursorIds: readonly string[] | undefined): boolean {
    if (viewMode === "tab") return !!tab?.scaleSelected(factor, label, cursorIds, true);
    return !!(viewMode === "staff" ? staff : roll)?.scaleSelected(factor, label, true);
  }
  /**
   * `.` 키: 고른 음(타브는 고른 음이 없으면 커서 음)에 점을 붙이거나 뗀다 (길이 ×2와 같은 scaleNotesIn 규칙, 트랙마다).
   * 점은 정확히 붙이거나 아예 안 붙인다: 다음 음과 겹치면 다음 음 앞까지 어중간하게 늘리지 않고 알린다 (뒤 음은 밀거나 지우지 않는다).
   * 바꿀 음이 없으면 새 음 길이에. 한 토큰으로 쓸 수 없는 길이면 바꾸지 않고 알린다
   */
  function toggleDotLength(): boolean {
    if (!song) return false;
    // 여러 트랙 고르기면 다른 트랙 음도 같은 기준으로 (길이 ×2·½과 같다)
    const { notes, cursorIds } = lengthTarget();
    if (notes.length === 0) {
      // 새 음 길이: 고르기 목록에 있는 길이만 (목록 밖이면 바꾸지 않고 알린다)
      const next = toggleDot(noteLengthOf(noteLength, division), profile);
      const found = next && noteLengths.find((l) => l !== "grid" && cmp(noteLengthOf(l, division), next) === 0);
      if (found) noteLength = found;
      else refuse(t("ui.dotNoLength"));
      return true;
    }
    const factor = dotFactor(notes.map((n) => n.dur), profile);
    if (!factor) {
      refuse(t("ui.dotNoLength"));
      return true;
    }
    const label = t("ui.dotToggle");
    const done = scaleExact(factor, label, cursorIds);
    if (!done) refuse(t("ui.dotNoRoom"));
    // 바뀌었으면 앞서 거절한 점·길이 알림은 지난 일이라 지운다
    else if ([t("ui.dotNoRoom"), t("ui.dotNoLength"), t("ui.lengthNoRoom")].includes(error)) error = "";
    return true;
  }
  /**
   * `/` 키: 고른 음(타브는 고른 음이 없으면 커서 음)을 셋잇단으로 하거나 푼다. 점 키와 같은 길: 첫 음 기준 ×2/3·×3/2로
   * 시작 자리도 같이 움직이고(8분 셋 → 붙은 8분 셋잇단 한 묶음), 정확히 못 하면(다음 음 앞에서 잘려야 하면) 바꾸지 않고 알린다.
   * 바꿀 음이 없으면 새 음 길이를 8 ↔ 12처럼 바꾼다
   */
  function toggleTripletLength(): boolean {
    if (!song) return false;
    const { notes, cursorIds } = lengthTarget();
    if (notes.length === 0) {
      const next = toggleTriplet(noteLengthOf(noteLength, division), profile);
      const found = next && noteLengths.find((l) => l !== "grid" && cmp(noteLengthOf(l, division), next) === 0);
      if (found) noteLength = found;
      else refuse(t("ui.tripletNoLength"));
      return true;
    }
    const factor = tripletFactor(notes.map((n) => n.dur), profile);
    if (!factor) {
      refuse(t("ui.tripletNoLength"));
      return true;
    }
    const label = t("ui.tripletToggle");
    const done = scaleExact(factor, label, cursorIds);
    if (!done) refuse(t("ui.tripletNoRoom"));
    else if ([t("ui.tripletNoRoom"), t("ui.tripletNoLength")].includes(error)) error = "";
    return true;
  }

  // 고른 음 길이 맞추기 (실험실, beta.7): 고른 음(롤은 여러 트랙 고르기 포함, 타브는 없으면 커서 음)을 모두 한 길이로. 실행 취소 한 칸
  let lengthSetOpen = $state.raw<{ ids: ReadonlySet<string> } | undefined>(undefined);
  /** 길이 맞추기가 바꿀 음 id. 없으면 빈 목록 */
  function lengthSetTargets(): string[] {
    return song ? lengthTarget().notes.map((n) => n.id) : [];
  }
  function openLengthSet(): boolean {
    if (!song) return false;
    const ids = lengthSetTargets();
    if (ids.length === 0) {
      refuse(t("ui.lengthSetNone"));
      return true;
    }
    lengthSetOpen = { ids: new Set(ids) };
    return true;
  }
  function checkLengthSet(dur: Rat, mode: LengthSetMode): LengthSetResult | undefined {
    const target = lengthSetOpen;
    if (!song || !target) return undefined;
    return planLengthSet(song, target.ids, dur, { mode, locked: lockedIds, canWrite: (d) => canWriteExactly(d, gridLimit) });
  }
  function applyLengthSet(dur: Rat, mode: LengthSetMode) {
    const target = lengthSetOpen;
    if (!history || !target) return;
    const r = planLengthSet(history.song, target.ids, dur, { mode, locked: lockedIds, canWrite: (d) => canWriteExactly(d, gridLimit) });
    if (r.refused || r.made === 0 || !r.changes.every((c) => editable(c.trackId))) return;
    // 늘려도 다음 음 앞까지만이고 이어 놓기는 뒤 음을 넘지 않으므로 트랙 끝은 지금과 같다 (편집 화면에서 직접 정한 길이라 굳음 검사는 건너뛴다)
    if (!commit(retimed(setTracksNotes(r.changes, t("ui.lengthSet"))))) return;
    selectNoteIds(r.ids);
    const skipped = r.skipped.locked + r.skipped.slide + r.skipped.unwritable;
    flash(r.capped > 0 || skipped > 0 ? t("ui.lengthSetDoneCapped", { n: r.made, capped: r.capped, skipped }) : t("ui.lengthSetDone", { n: r.made }));
  }
  const lengthSetCurrent = $derived(song && lengthSetOpen ? commonSoundLength(song, lengthSetOpen.ids) : undefined);

  /** 고른 음이 없을 때: 새 음 길이를 ×2·½ (타브의 +/−와 같은 규칙. 격자면 격자 한 칸에서, 목록 밖이면 그대로) */
  function stepNewLength(factor: 2 | 0.5): boolean {
    const length = stepNoteLength(noteLengthOf(noteLength, division), factor, gridLimit, noteLengths);
    if (length) noteLength = length;
    return true;
  }

  // 조건으로 음 고르기 (실험실): 곡은 바꾸지 않고 조건에 맞는 음을 고른다. 고른 뒤 이미 있는 일괄 도구가 그 음에 작용한다
  let pickOpen = $state<{ scope: PickScope } | undefined>(undefined);
  function openPickNotes() {
    if (!song) return;
    pickOpen = { scope: pickedNotes().length > 0 ? "selection" : loop ? "loop" : activeTrackId ? "score" : "song" };
  }
  /** 타브는 보이는 트랙(지금 악보)의 음만 고를 수 있다 */
  const pickTracks = () => (song ? (viewMode === "tab" ? tabTracks() : song.tracks) : []);
  /** 범위 안 트랙마다 고를 수 있는 음. 잠근 트랙은 뺀다 */
  function pickCandidates(scope: PickScope) {
    const tracks = pickTracks();
    if (scope === "selection") {
      const ids = new Set(pickedNotes().map((n) => n.id));
      return candidatesOf(tracks, lockedIds, (tr) => new Set(tr.notes.filter((n) => ids.has(n.id)).map((n) => n.id)));
    }
    if (scope === "loop") {
      const range = loopRat();
      if (!range) return new Map();
      // 반복 구간 안에서 시작하는 음
      return candidatesOf(tracks, lockedIds, (tr) => new Set(tr.notes.filter((n) => cmp(n.start, range[0]) >= 0 && cmp(n.start, range[1]) < 0).map((n) => n.id)));
    }
    if (scope === "score") {
      const group = groups.find((g) => activeTrackId !== undefined && g.trackIds.includes(activeTrackId));
      return candidatesOf(tracks, lockedIds, (tr) => (group?.trackIds.includes(tr.id) ? "all" : undefined));
    }
    return candidatesOf(tracks, lockedIds);
  }
  function countPick(scope: PickScope, rule: PickRule): number {
    return song ? pickNotes(song, pickCandidates(scope), rule).length : 0;
  }
  function applyPick(scope: PickScope, rule: PickRule) {
    if (!song) return;
    const ids = pickNotes(song, pickCandidates(scope), rule);
    // 롤·오선보는 여러 트랙을 함께 고른다 (오선보는 그리는 트랙의 음만)
    const across = wideEditor();
    if (across) across.selectIdsAcross(ids);
    else editor?.selectIds(ids);
  }

  // 연주 시각 (실험실 beatGrid, 설계 6장): 지우기는 고른 음이나 곡 전체. 실행 취소 한 칸. 음 자리·소리는 그대로라 검사를 건너뛴다
  function clearPlayedNotes(picked: boolean) {
    if (!history || !song) return;
    const ids = picked ? new Set(pickedNotes().map((n) => n.id)) : undefined;
    const next = clearPlayed(history.song, ids);
    if (next === history.song) return;
    commit(replaceSong(t(picked ? "ui.clearPlayed" : "ui.clearPlayedAll"), next));
  }
  const PLAYED_TICKS_KEY = "mmlce.playedTicks";
  /** 롤에 연주 시각 눈금 보기 (기본 끔) */
  let playedTicks = $state(loadStored(PLAYED_TICKS_KEY, (raw) => raw === "1"));
  function togglePlayedTicks() {
    playedTicks = !playedTicks;
    saveStored(PLAYED_TICKS_KEY, playedTicks ? "1" : "0");
  }

  // 마디선 고치기 (실험실 beatGrid, 설계 8장): 박자표만 바꾼다 (음·템포·출력 그대로). 실행 취소 한 칸
  let barLinesOpen = $state.raw<{ bar?: number } | undefined>(undefined);
  function barLineResult(s: Song, op: BarLineOp): BarLineResult {
    if (op.kind === "merge") return mergeBarsResult(s, op.a, op.b);
    if (op.a < 1) return { refused: "pickup" };
    return shiftBarLineResult(s, op.a, op.b, mul(barBeat(s, op.a), rat(op.steps * 2, 2)), op.rebalance);
  }
  function checkBarLines(op: BarLineOp): BarLinePreview {
    if (!song) return { refused: "" };
    let r: BarLineResult;
    try {
      r = barLineResult(song, op);
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      return { refused: t("ui.barLinesRange") };
    }
    if (r.refused || !r.timeSig) return { refused: t(r.refused === "pickup" ? "ui.barLinesPickup" : r.refused === "length" ? "ui.barLinesLength" : r.refused === "meter" ? "ui.barLinesMeter" : "ui.barLinesRange") };
    // 바뀌는 마디의 박자표 (앞 몇 마디만)
    const sigs = r.timeSig as TimeSigEvent[];
    const bars: string[] = [];
    const stop = Math.min(op.b + 1, op.a + 7);
    for (let k = op.a; k <= stop; k++) {
      const [from, to] = barBounds(sigs, k);
      const sig = meterAt(sigs, from);
      const len = sub(to, from);
      const beats = mul(len, rat(sig.unit));
      bars.push(t("ui.barLinesBar", { bar: k, meter: beats.d === 1 ? `${beats.n}/${sig.unit}` : `${len.n}/${len.d}` }));
    }
    return { text: bars.join(" · ") + (op.b + 1 > stop ? " …" : "") };
  }
  function applyBarLines(op: BarLineOp) {
    if (!history || !song) return;
    const command = op.kind === "merge" ? mergeBars(op.a, op.b, t("ui.barLinesMerge")) : shiftBarLine(op.a, op.b, mul(barBeat(song, op.a), rat(op.steps * 2, 2)), op.rebalance, t("ui.barLinesShift"));
    commit(command);
  }

  // 고른 음을 격자에 맞추기 (실험실): 시작·길이·끝을 격자로, 세기·스윙. 실행 취소 한 칸
  let snapOpen = $state(false);
  function snapIds(): Set<string> {
    // 조건으로 음 고르기처럼 여러 트랙에서 함께 고른 음도 맞춘다 (다른 일괄 도구와 같은 "고른 음")
    return new Set(pickedNotes().map((n) => n.id));
  }
  function checkSnap(options: SnapOptions) {
    if (!song) return { changes: [], moved: 0, picked: 0, maxShiftMs: 0, pushed: 0, cut: 0, removed: 0, collided: 0, kept: 0, unwritable: false, outside: false };
    const plan = planSnap(song, snapIds(), options);
    // 넣으면 게임에 쓸 수 없는 길이(48분과 64분의 차 등)가 새로 생기는지: 편집 검사(guardEdit)와 같은 계산.
    // 게임 밖 길이를 허용하면(실험실) 막지 않고 알리기만 한다
    const after = plan.changes.length > 0 ? setTracksNotes(plan.changes).apply(song) : song;
    const bad = newUnwritableTrack(song, after, profile.length) !== undefined;
    return { ...plan, unwritable: bad && !labs.on, outside: bad && labs.on };
  }
  async function applyNoteSnap(options: SnapOptions) {
    if (!song) return;
    const plan = planSnap(song, snapIds(), options);
    if (plan.changes.length === 0) return;
    const locked = lockedNames(plan.changes.map((c) => c.trackId));
    if (locked && !(await askLocked(locked))) return;
    // 일부러 시간을 격자로 옮기는 편집이라 PC 곡의 굳음 검사를 건너뛴다 (틱 밖 값이 틱 자리로 가도 요청한 변경)
    commit(retimed(setTracksNotes(plan.changes, t("ui.snapNotes"))));
  }

  // 조옮김: 고른 음·트랙·악보·곡 전체를 반음 단위로 옮긴다
  let transposing = $state<{ scope: TransposeScope } | undefined>(undefined);

  /** 고른 음이 없을 때 조옮김·볼륨·조표 맞추기 창의 처음 범위: 그 보기의 첫 고르기 단계 (롤·오선보 트랙, 타브 악보) */
  function firstDialogScope(): TransposeScope {
    if (!activeTrackId) return "song";
    return firstLevel(viewMode) === "score" ? "score" : "track";
  }
  function openTranspose() {
    if (!song) return;
    const picked = pickedNotes().length;
    transposing = { scope: picked > 0 ? "selection" : firstDialogScope() };
  }

  /** 범위에 드는 트랙과 그 안에서 옮길 음 */
  /**
   * 조옮김할 트랙과 음. bars가 있으면(고른 음 범위는 빼고) 그 마디 안에서 시작하는 & 사슬만, 뒤 마디로 이어진 음까지 함께
   * (앞 마디에서 이어 들어온 사슬은 그대로 둔다. 사슬 가운데서 높이가 바뀌면 이어지지 않는다). 옮길 음이 없는 트랙은 뺀다
   */
  function transposeTargets(scope: TransposeScope, bars?: readonly BarRange[]): { track: Track; notes: readonly Note[] }[] {
    if (!song) return [];
    if (bars && scope !== "selection") {
      const timeSig = song.timeSig;
      return transposeTargets(scope)
        .map(({ track }) => {
          const ids = chainsInBars(track.notes, timeSig, bars);
          return { track, notes: track.notes.filter((n) => ids.has(n.id)) };
        })
        .filter((x) => x.notes.length > 0);
    }
    const active = song.tracks.find((tr) => tr.id === activeTrackId);
    // 고른 음: 피아노롤·타브 모두 (타브는 화음 여러 줄을 함께 고를 수 있어 트랙마다 나눈다)
    if (scope === "selection") {
      const ids = new Set(pickedNotes().map((n) => n.id));
      return song.tracks.map((track) => ({ track, notes: track.notes.filter((n) => ids.has(n.id)) })).filter((x) => x.notes.length > 0);
    }
    if (scope === "track") return active ? [{ track: active, notes: active.notes }] : [];
    // 이 악보: 화면에 보이는 악보 묶음 (한 연주자가 화음 한도로 여러 악보에 나뉠 수 있다)
    const group = groups.find((g) => activeTrackId !== undefined && g.trackIds.includes(activeTrackId));
    const tracks = scope === "score" ? song.tracks.filter((tr) => group?.trackIds.includes(tr.id)) : song.tracks;
    return tracks.map((track) => ({ track, notes: track.notes }));
  }
  /** transposeTargets에서 타악기 트랙을 뺀 것과 뺀 음 수. 드럼은 음마다 부위가 다르고 마비노기 심벌즈는 징 자리가 따로 있어 옮기면 다른 소리가 된다 (장조·단조 바꾸기와 같은 규칙) */
  function melodicTargets(scope: TransposeScope, bars?: readonly BarRange[]) {
    const all = transposeTargets(scope, bars);
    const fixed = (track: Track) => !!song && isFixedTrack(profile, song, track);
    return { targets: all.filter((x) => !fixed(x.track)), drums: all.filter((x) => fixed(x.track)).reduce((s, x) => s + x.notes.length, 0) };
  }
  /** 잠근 트랙 이름 (경고창에 쓴다) */
  function lockedNames(ids: Iterable<string>): string {
    return [...new Set(ids)].filter((id) => lockedIds.has(id)).map(trackLabel).join(", ");
  }

  function checkTranspose(scope: TransposeScope, semitones: number, bars?: readonly BarRange[]): TransposeCheck {
    let count = 0;
    let folded = 0;
    let invalid = false;
    const { targets, drums } = melodicTargets(scope, bars);
    for (const { track, notes } of targets) {
      count += notes.length;
      const moved = transposeNotes(notes, semitones);
      if (!moved) invalid = true;
      else if (song) {
        const range = trackSoundingRange(profile, song, track, canonicalOf);
        folded += moved.filter((n) => isOutOfRange(n.pitch, range)).length;
      }
    }
    return { count, invalid, folded, drums };
  }

  /** 범위를 고르는 도구의 자동 버전: 마디를 정하지 않고 곡 전체에 적용할 때만 남긴다 */
  const wholeSong = (scope: TransposeScope, where: unknown, task: AutoTask): AutoTask | undefined => (scope === "song" && !where ? task : undefined);

  async function applyTranspose(scope: TransposeScope, semitones: number, bars: readonly BarRange[] | undefined, withKeys: boolean) {
    if (!history) return;
    const label = t("ui.transpose");
    const { targets } = melodicTargets(scope, bars);
    if (targets.length === 0) return;
    // 잠근 트랙이 끼면 묻고, 그래도 하겠다면 잠근 트랙까지 바꾼다
    const locked = lockedNames(targets.map(({ track }) => track.id));
    if (locked && !(await askLocked(locked))) return;
    if (scope === "selection" && !locked && !pickingAcross()) {
      // 타브는 높이가 바뀌어 적어 둔 줄에서 못 치면 줄을 다시 고른다 (옥타브 올리기·내리기와 같은 길)
      // 타브는 한 악보의 여러 트랙을 함께 고르므로, 뺀 드럼·타악기 음은 여기서도 그대로 둔다
      const moving = new Set(targets.flatMap((x) => x.notes.map((n) => n.id)));
      editor?.editSelected((n) => (moving.has(n.id) ? { ...n, pitch: n.pitch + semitones } : n), label);
      return;
    }
    const changes = targets.flatMap(({ track, notes }) => {
      const picked = new Set(notes.map((n) => n.id));
      const moved = transposeNotes(notes, semitones);
      if (!moved) return [];
      if (scope !== "selection" && !bars) return [{ trackId: track.id, notes: moved }];
      const byId = new Map(moved.map((n) => [n.id, n]));
      return [{ trackId: track.id, notes: track.notes.map((n) => (picked.has(n.id) ? byId.get(n.id)! : n)) }];
    });
    if (changes.length === 0) return;
    // 곡 전체를 옮길 때는 조표도 함께 (실행 취소 한 칸). 마디를 정했으면 그 마디의 조표만 옮기고 뒤는 되돌린다
    const keys = withKeys && scope === "song" ? shiftKeys(song!, semitones, bars ? { bars, end: keyModeEnd(song!) } : undefined) : undefined;
    commitBig(wholeSong(scope, bars, "transpose"), keys ? setNotesAndKeys(changes, keys, label) : setTracksNotes(changes, label));
  }

  /** 실험실 악기와 조 비교 (instrumentKey). 곡 하나를 놓고 비교하는 창이라 세 보기에서 같다 */
  let instrumentKeyOpen = $state(false);
  /** 처음 보일 경우와 악보. put이 있으면 곡 전체 계획에서 연 것이라 곡 대신 계획에 넣는다 */
  let instrumentKeyStart = $state.raw<Partial<Parameters<FitPlanCompare["open"]>[0]>>({});
  function openInstrumentKey(start: typeof instrumentKeyStart = {}) {
    if (!labs.on || !song) return;
    stopPreview();
    instrumentKeyStart = start;
    instrumentKeyOpen = true;
  }
  function closeInstrumentKey() {
    stopPreview();
    instrumentKeyOpen = false;
  }
  /** 악기 목록에서 선택할 악보. 한 악보가 악기를 여럿 쓰면 악기마다 하나씩이다 */
  const instrumentKeySlots = $derived.by(() => {
    if (!instrumentKeyOpen || !song) return [];
    const list = instrumentSlots(song, profile);
    return list.map((slot) => {
      const name = t("ui.instrumentKeySlot", { name: instrumentName(slot.canonical), count: slot.trackIds.length });
      const score = groups.find((g) => g.trackIds.includes(slot.trackIds[0]!));
      return { slot, label: score && list.length > 1 ? `${t("ui.scoreN", { n: score.number })} · ${name}` : name };
    });
  });
  const instrumentKeyUsed = $derived(instrumentKeyOpen || fitOpen?.tab === "plan");
  const instrumentKeySounding = $derived(instrumentKeyUsed && song ? Object.fromEntries(song.tracks.map((tr) => [tr.id, trackSoundingInstrument(song!, tr, canonicalOf)])) : {});
  const caseOptions = (s: Song): CaseOptions => ({ nameOf: instrumentName, programFor, playable: stringPlayable(s.players, { tuning: tuningName, capo }) });
  const fitPlanCompare = $derived<FitPlanCompare>({
    sounding: instrumentKeySounding,
    tuning: { tuning: tuningName, capo },
    songFor: (c) => song && caseSong(song, profile, c, caseOptions(song)),
    open: openInstrumentKey,
  });
  function listenCase(c: InstrumentCase) {
    const target = song && caseSong(song, profile, c, caseOptions(song));
    if (target) void listenPreview(target, {});
  }
  /** 표에서 센 그 경우를 명령 하나로 넣는다. 조는 곡 전체가 함께 움직여야 해서 잠근 트랙이 있으면 한 번 묻는다 */
  async function applyInstrumentKey(c: InstrumentCase, stats: CaseStats): Promise<boolean> {
    const s = history?.song;
    if (!s) return false;
    stopPreview();
    const next = caseSong(s, profile, c, caseOptions(s));
    if (!next) return false;
    const names = lockedNames(s.tracks.filter((tr) => next.tracks.find((x) => x.id === tr.id)?.notes !== tr.notes).map((tr) => tr.id));
    if (names && !(await askLocked(names))) return false;
    if (!commitBig("instrumentKey", applyCase(profile, c, t("ui.instrumentKey"), caseOptions(s)))) return false;
    const chars = stats.chars.toLocaleString();
    toastUndo(stats.folded === undefined ? t("ui.instrumentKeyDoneUnknown", { chars }) : t("ui.instrumentKeyDone", { count: stats.folded, chars }));
    return true;
  }

  // 조표에 맞추기: 고른 음·고른 마디(트랙·악보·곡) 안의 조 밖 음만 그 자리 조표대로 맞춘다. 실행 취소 한 칸
  let keyFitOpen = $state<{ scope: TransposeScope } | undefined>(undefined);
  function openKeyFit() {
    if (!song) return;
    const picked = pickedNotes().length;
    keyFitOpen = { scope: picked > 0 ? "selection" : firstDialogScope() };
  }
  /** 범위에 드는 트랙과 그 안에서 맞출 음 id. 마디 범위는 그 마디 안에서 시작하는 음 (맞출 음이 없는 트랙은 뺀다) */
  function keyFitTargets(scope: TransposeScope, bars?: readonly BarRange[]): { track: Track; picked: ReadonlySet<string> }[] {
    if (!song) return [];
    const timeSig = song.timeSig;
    return melodicTargets(scope)
      .targets.map(({ track, notes }) => ({ track, picked: new Set((bars ? notes.filter((n) => inBars(bars, barAt(timeSig, n.start))) : notes).map((n) => n.id)) }))
      .filter((x) => x.picked.size > 0);
  }
  function checkKeyFit(scope: TransposeScope, bars?: readonly BarRange[]): KeyFitCheck {
    let count = 0;
    let changed = 0;
    for (const { track, picked } of keyFitTargets(scope, bars)) {
      count += picked.size;
      changed += fitNotesToKey(track.notes, song?.keys, picked).changed;
    }
    return { count, changed };
  }
  async function applyKeyFit(scope: TransposeScope, bars?: readonly BarRange[]) {
    if (!history) return;
    const keys = history.song.keys;
    const targets = keyFitTargets(scope, bars);
    const changes = targets.flatMap(({ track, picked }) => {
      const r = fitNotesToKey(track.notes, keys, picked);
      return r.changed > 0 ? [{ trackId: track.id, notes: r.notes }] : [];
    });
    if (changes.length === 0) return;
    const locked = lockedNames(changes.map((c) => c.trackId));
    if (locked && !(await askLocked(locked))) return;
    commitBig(wholeSong(scope, bars, "keyFit"), setTracksNotes(changes, t("ui.keyFit")));
  }

  // 장조·단조 바꾸기 (실험실): 으뜸음은 그대로 두고 장조 ↔ 같은 으뜸음 단조. 범위는 조옮김과 같고(타악기 트랙은 뺀다),
  // 곡 전체면 조표도 함께 바꿀 수 있다. 음과 조표가 실행 취소 한 칸. 바꾼 음은 고른 채로 둔다
  let keyModeOpen = $state<{ scope: TransposeScope } | undefined>(undefined);
  function openKeyMode() {
    if (!song) return;
    // 조성은 한 트랙만 바꾸면 다른 트랙과 부딪치므로 고른 음이 없으면 곡 전체가 기본이다
    keyModeOpen = { scope: pickedNotes().length > 0 ? "selection" : "song" };
  }
  function keyModeScope(scope: TransposeScope, bars: readonly BarRange[] | undefined) {
    return song ? keyModeTargets(profile, song, transposeTargets(scope, bars)) : { targets: [], percussion: 0 };
  }
  function keyModeSegmentsFor(scope: TransposeScope, bars: readonly BarRange[] | undefined): KeyModeSegment[] {
    return song ? keyModeSegments(song, keyModeScope(scope, bars).targets) : [];
  }
  function keyModePlan(scope: TransposeScope, bars: readonly BarRange[] | undefined, segments: readonly KeyModeSegment[], options: KeyModeOptions) {
    const { targets, percussion } = keyModeScope(scope, bars);
    const plan = planKeyMode(song!, targets, segments, options, scope === "song" ? { bars, end: keyModeEnd(song!) } : undefined);
    return { plan, percussion };
  }
  function checkKeyMode(scope: TransposeScope, bars: readonly BarRange[] | undefined, segments: readonly KeyModeSegment[], options: KeyModeOptions): KeyModeCheck {
    if (!song) return { count: 0, changed: 0, outOfScale: 0, unisons: 0, invalid: 0, percussion: 0, shares: [], folded: 0, timbre: 0, timbreKnown: false, tabMissing: 0, overLimit: [] };
    const { plan, percussion } = keyModePlan(scope, bars, segments, options);
    const warn = keyModeWarnings(profile, song, plan.after, plan.changedIds, canonicalOf);
    // 글자 수: 바꾼 곡을 게임 글로 다시 써 보고, 한도를 넘고 전보다 길어진 트랙만 알린다 (한도는 GameProfile)
    let overLimit: string[] = [];
    if (plan.changes.length > 0) {
      try {
        // 한도는 트랙이 붙는 게임 자리의 한도 (자리마다 한도가 다른 게임이 있다)
        const limits = trackLimits(plan.after, profile);
        const after = gameCharCounts(plan.after, chordsOf, profile.maxChordsPerPlayer, widestLimit(profile));
        const before = exportChars;
        overLimit = plan.changes
          .map((c) => c.trackId)
          .filter((id) => (after.get(id) ?? 0) > slotLimitOf(limits, id, profile) && (after.get(id) ?? 0) > (before?.get(id) ?? 0))
          .map(trackLabel);
      } catch {
        overLimit = [];
      }
    }
    return { count: plan.count, changed: plan.changedIds.length, outOfScale: plan.outOfScale, unisons: plan.unisons, invalid: plan.invalid, percussion, shares: plan.shares, ...warn, overLimit };
  }
  async function applyKeyMode(scope: TransposeScope, bars: readonly BarRange[] | undefined, segments: readonly KeyModeSegment[], options: KeyModeOptions) {
    if (!history || !song) return;
    const { plan } = keyModePlan(scope, bars, segments, options);
    if (plan.invalid > 0 || plan.changedIds.length === 0) return;
    const locked = lockedNames(plan.changes.map((c) => c.trackId));
    if (locked && !(await askLocked(locked))) return;
    // 타브는 줄 배정이 높이를 따라 다시 고른다 (고른 줄은 칠 수 있으면 지킨다). 칠 줄이 없는 음도 지우지 않는다
    if (!commitBig(wholeSong(scope, bars, "keyMode"), setNotesAndKeys(plan.changes, plan.keys, t("ui.keyMode")))) return;
    selectNoteIds(plan.changedIds);
  }

  // 볼륨 일괄 조정: 고른 음(피아노롤·타브)·트랙·악보·곡 전체의 v를 한 값으로 / ±N / 목표 dB로. 실행 취소 한 칸
  let volumeOpen = $state<{ scope: TransposeScope; vol: number; cell?: VolumeSpan; change?: VolumeChange } | undefined>(undefined);

  /**
   * 원곡 대조 셈여림의 한 칸(마디·반 마디)에서 제안대로 고치기: 볼륨 일괄 조정을 그 칸만·±제안으로 골라 연다.
   * 셈여림은 모든 트랙을 함께 세므로 처음 범위는 곡 전체 (멜로디만 고치려면 창에서 트랙을 고른다). 고치기는 창의 적용 한 번 = 실행 취소 한 칸
   */
  function openVolumeFor(cell: VolumeSpan, suggest: number, baseVol: number) {
    if (!song) return;
    volumeOpen = { scope: "song", vol: baseVol, cell, change: { kind: "shift", by: suggest } };
    warnVoiced(song.tracks.map((tr) => tr.id));
  }

  /**
   * 볼륨 일괄 조정 창 열기. 범위를 주지 않으면 고른 음, 없으면 첫 범위.
   * 트랙 메뉴에서는 그 트랙(악보)을 고른 트랙으로 삼고 범위 "이 트랙"·"이 악보", 방식 "올리고 내리기"로 연다 (셈여림을 지키게).
   * 고른 음의 v가 섞여 있어도 "올리고 내리기"로 시작한다 (한 값으로 맞추면 차이가 사라진다)
   */
  function openVolume(from?: { scope: "track" | "score"; trackId: string } | { scope: "song" }) {
    if (!song) return;
    if (from && from.scope !== "song") activeTrackId = from.trackId;
    const picked = from ? 0 : pickedNotes().length;
    const scope: TransposeScope = from ? from.scope : picked > 0 ? "selection" : firstDialogScope();
    // 처음 보이는 한 값: 범위 안 소리들의 가운데 v. 고른 음 없이 반복 구간이 있으면 창이 그 마디로 시작하므로 그 마디만 센다
    const loopBars = loop && pickedNotes().length === 0 ? barsOfRange(song.timeSig, ...loopRat()!) : undefined;
    const heads = volumeTargets(scope, loopBars && [loopBars]).flatMap(({ notes, picked }) => tieChains(notes, joinsPitches(profile)).filter((c) => !picked || picked.has(c[0]!.id)).map((c) => c[0]!.vol));
    heads.sort((a, b) => a - b);
    const mixed = heads.length > 0 && heads[0] !== heads[heads.length - 1];
    const shift = !!from || (scope === "selection" && mixed);
    volumeOpen = { scope, vol: heads[Math.floor(heads.length / 2)] ?? 10, ...(shift ? { change: { kind: "shift", by: 0 } as const } : {}) };
    warnVoiced(volumeTargets(scope).map(({ track }) => track.id));
  }

  /** 살펴보기 칸과 곡·악보 볼륨 창의 "볼륨 일괄 조정…". 악보면 편집하던 트랙이 그 악보에 있을 때 트랙을 바꾸지 않고, 고른 줄도 그대로 둔다 */
  function openVolumeOf(group: ReturnType<typeof scopeGroup>) {
    const kept = paneScope;
    const id = group && (activeTrackId && group.trackIds.includes(activeTrackId) ? activeTrackId : group.trackIds[0]);
    openVolume(id ? { scope: "score", trackId: id } : { scope: "song" });
    if (kept) paneScope = { scope: kept.scope, at: activeTrackId };
  }

  /** 마디 범위(또는 한 칸) 안에서 시작하는 소리만. 범위에 소리가 없는 트랙은 빼서 잠금 확인에도 끼지 않게 한다 */
  function volumeTargetsIn(tracks: readonly Track[], where: VolumeWhere): { track: Track; notes: readonly Note[]; picked: ReadonlySet<string> }[] {
    const timeSig = song?.timeSig ?? [];
    const heads = (notes: readonly Note[]) => (isVolumeSpan(where) ? headsInSpan(notes, where.start, where.end, joinsPitches(profile)) : headsInBars(notes, timeSig, where, joinsPitches(profile)));
    return tracks.map((track) => ({ track, notes: track.notes, picked: heads(track.notes) })).filter((x) => x.picked.size > 0);
  }

  /** 범위에 드는 트랙과 그 안에서 바꿀 음 id (없으면 트랙 전체) */
  function volumeTargets(scope: TransposeScope, bars?: VolumeWhere): { track: Track; notes: readonly Note[]; picked?: ReadonlySet<string> }[] {
    if (!song) return [];
    if (scope !== "selection" && !bars) return transposeTargets(scope).map(({ track }) => ({ track, notes: track.notes }));
    if (scope !== "selection") return volumeTargetsIn(transposeTargets(scope).map(({ track }) => track), bars!);
    // 타브는 한 연주자의 여러 트랙에서 고른다. 고른 음은 곡 트랙의 음 그대로라 객체로 찾는다
    const chosen = new Set(pickedNotes());
    return song.tracks
      .map((track) => ({ track, notes: track.notes, picked: new Set(track.notes.filter((n) => chosen.has(n)).map((n) => n.id)) }))
      .filter((x) => x.picked.size > 0);
  }

  /** 긴 음 맞추기는 트랙마다 템포·악기로 잃은 dB를 잰다 */
  function volumeChangeFor(track: Track, change: VolumeChange): VolumeChange {
    if (change.kind !== "held" || !song) return change;
    const of = song;
    return { ...change, lossDb: (chain) => heldLossDb(profile, of, track, chain, canonicalOf) };
  }

  function checkVolume(scope: TransposeScope, change: VolumeChange, bars?: VolumeWhere): VolumeCheck {
    let count = 0;
    let changed = 0;
    let clamped = 0;
    let limited = 0;
    let viaTie = 0;
    let before: [number, number] | undefined;
    let after: [number, number] | undefined;
    const widen = (a: [number, number] | undefined, b: readonly [number, number] | undefined): [number, number] | undefined =>
      !b ? a : !a ? [b[0], b[1]] : [Math.min(a[0], b[0]), Math.max(a[1], b[1])];
    const moved = new Map<string, readonly Note[]>();
    for (const { track, notes, picked } of volumeTargets(scope, bars)) {
      const r = changeVolumes(notes, volumeChangeFor(track, change), profile, picked);
      count += r.count;
      changed += r.changed;
      clamped += r.clamped;
      limited += r.limited;
      viaTie += r.viaTie;
      before = widen(before, volumeSpan(notes, picked, joinsPitches(profile)));
      after = widen(after, volumeSpan(r.notes, picked, joinsPitches(profile)));
      if (r.changed > 0) moved.set(track.id, r.notes);
    }
    // 세기 흩뜨리기는 음마다 v가 달라져 글자 수가 늘어나므로, 바뀌는 트랙의 게임 글자 수를 미리 센다
    let chars: VolumeCheck["chars"];
    if (change.kind === "scatter" && song && moved.size > 0) {
      try {
        const next: Song = { ...song, tracks: song.tracks.map((tr) => (moved.has(tr.id) ? { ...tr, notes: [...moved.get(tr.id)!] } : tr)) };
        const counts = (x: Song) => gameCharCounts(x, chordsOf, profile.maxChordsPerPlayer, widestLimit(profile));
        const was = counts(song);
        const now = counts(next);
        const limits = trackLimits(next, profile);
        let b = 0;
        let a = 0;
        let over = 0;
        for (const id of moved.keys()) {
          b += was.get(id) ?? 0;
          a += now.get(id) ?? 0;
          if ((now.get(id) ?? 0) > (limits.get(id) ?? widestLimit(profile))) over++;
        }
        chars = { before: b, after: a, over };
      } catch {
        chars = undefined;
      }
    }
    return { count, changed, clamped, limited, viaTie, before, after, ...(chars ? { chars } : {}) };
  }

  /** 실험실 원곡에 볼륨 맞추기 (원곡 대조 셈여림 창의 모두 맞추기). 실행 취소 한 칸. 잠근 트랙을 바꾸지 않겠다고 하면 false */
  async function applyVolumeFit(fit: VolumeFit): Promise<boolean> {
    const locked = lockedNames(fit.changes.map((c) => c.trackId));
    if (locked && !(await askLocked(locked))) return false;
    if (commitBig("volumeFit", setTracksNotes(fit.changes, t("ui.volumeFit")))) flash(t("ui.volumeFitDone", { n: fit.notes }));
    return true;
  }
  async function applyVolume(scope: TransposeScope, change: VolumeChange, bars?: VolumeWhere) {
    if (!history) return;
    const targets = volumeTargets(scope, bars);
    const locked = lockedNames(targets.map(({ track }) => track.id));
    if (locked && !(await askLocked(locked))) return;
    const changes = targets.flatMap(({ track, notes, picked }) => {
      const r = changeVolumes(notes, volumeChangeFor(track, change), profile, picked);
      return r.notes.some((n, i) => n !== notes[i]) ? [{ trackId: track.id, notes: r.notes }] : [];
    });
    if (changes.length > 0) commitBig(wholeSong(scope, bars, "volume"), setTracksNotes(changes, t("ui.volumeBulk")));
  }

  // 화음 감쇠: 같은 악보에서 함께 울리는 음 수(같이 시작·먼저 울리던·굴려 들어온 음)를 세어 고른 범위 음의 v를 낮춘다. 실행 취소 한 칸
  let chordAttOpen = $state<{ scope: TransposeScope; prefs: ChordAttPrefs } | undefined>(undefined);

  function openChordAtt() {
    if (!song) return;
    const picked = pickedNotes().length;
    const scope: TransposeScope = picked > 0 ? "selection" : activeTrackId ? "score" : "song";
    chordAttOpen = { scope, prefs: loadChordAttPrefs(profile.volume) };
  }

  /** 악보마다 감쇠한다. 세는 데는 그 악보의 모든 트랙을 쓰고, 바꾸는 것은 범위에 든 음만 */
  function planChordAtt(scope: TransposeScope, prefs: ChordAttPrefs, bars?: readonly BarRange[]) {
    const targets = volumeTargets(scope, bars);
    const options = attenuationOptions(prefs);
    const results: AttenuationResult[] = [];
    if (!song) return { targets, results };
    for (const g of groups) {
      const picked = new Map<string, ReadonlySet<string> | undefined>();
      for (const x of targets) if (g.trackIds.includes(x.track.id)) picked.set(x.track.id, x.picked);
      if (picked.size === 0) continue;
      const s = song;
      const tracks = s.tracks.filter((tr) => g.trackIds.includes(tr.id)).map((tr) => ({ ...tr, percussion: !followsKey(s, tr) }));
      results.push(attenuateChordVolumes(tracks, picked, options, profile));
    }
    return { targets, results };
  }

  function checkChordAtt(scope: TransposeScope, prefs: ChordAttPrefs, bars?: readonly BarRange[]): ChordAttCheck {
    const { results } = planChordAtt(scope, prefs, bars);
    const bySize = new Map<number, number>();
    let before: [number, number] | undefined;
    let after: [number, number] | undefined;
    const widen = (a: [number, number] | undefined, b: readonly [number, number] | undefined): [number, number] | undefined =>
      !b ? a : !a ? [b[0], b[1]] : [Math.min(a[0], b[0]), Math.max(a[1], b[1])];
    let count = 0;
    let changed = 0;
    let fromOverlap = 0;
    let floored = 0;
    let viaTie = 0;
    for (const r of results) {
      count += r.count;
      changed += r.changed;
      fromOverlap += r.fromOverlap;
      floored += r.floored;
      viaTie += r.viaTie;
      for (const [size, n] of r.bySize) bySize.set(size, (bySize.get(size) ?? 0) + n);
      before = widen(before, r.before);
      after = widen(after, r.after);
    }
    return { count, changed, bySize, fromOverlap, floored, viaTie, before, after };
  }

  async function applyChordAtt(scope: TransposeScope, prefs: ChordAttPrefs, bars?: readonly BarRange[]) {
    if (!history) return;
    saveChordAttPrefs(prefs);
    const { targets, results } = planChordAtt(scope, prefs, bars);
    const changes = results.flatMap((r) => [...r.tracks].map(([trackId, notes]) => ({ trackId, notes })));
    if (changes.length === 0) return;
    const locked = lockedNames(changes.map((c) => c.trackId).filter((id) => targets.some((x) => x.track.id === id)));
    if (locked && !(await askLocked(locked))) return;
    commitBig(wholeSong(scope, bars, "chordAtt"), setTracksNotes(changes, t("ui.chordAtt")));
  }

  // 타브 그대로 튜닝 바꾸기: 잘못 고른 튜닝으로 친 타브의 줄·프렛 숫자를 지키고 음 높이를 새 튜닝 것으로 바꾼다
  let retuning = $state(false);
  /** 도구 줄 오선보 도구 묶음: 고르기는 음 넣기·높이만 다시 넣기를 끈다 */
  function staffTool(kind: "select" | "entry" | "repitch" | "add" | "pad") {
    const view = staff;
    if (!view) return;
    if (kind === "select") {
      if (view.entering()) view.toggleEntry();
      if (view.repitching()) view.toggleRepitch();
    } else if (kind === "entry") view.toggleEntry();
    else if (kind === "repitch") view.toggleRepitch();
    else if (kind === "add") view.toggleAdd();
    else view.togglePad();
  }

  function openRetune() {
    retuning = true;
  }

  /** 타브에 보이는 트랙 (고른 트랙의 악보, 소리 켠 트랙. TabView와 같다) */
  function tabTracks(): Track[] {
    return song?.tracks.filter((tr) => tr.playerId === tabScore && !tr.mute) ?? [];
  }

  function tabTuningOf(to: ScoreTuning): TabTuning {
    return { ...STANDARD_TUNING, strings: tuningStrings(to), capo: to.capo };
  }

  // 튜닝 직접 입력: 줄마다 개방현 높이를 정한다 (보기만 바뀐다. 음 높이는 그대로)
  let customTuning = $state(false);

  function planRetune(to: ScoreTuning) {
    return retuneKeepingTab(tabTracks(), tuning, tabTuningOf(to));
  }

  function checkRetune(to: ScoreTuning): RetuneCheck {
    const { changes, moved, kept } = planRetune(to);
    let folded = 0;
    for (const { trackId, notes } of changes) {
      const track = song?.tracks.find((tr) => tr.id === trackId);
      if (!song || !track) continue;
      const before = new Map(track.notes.map((n) => [n.id, n.pitch]));
      const range = trackSoundingRange(profile, song, track, canonicalOf);
      folded += notes.filter((n) => before.get(n.id) !== n.pitch && isOutOfRange(n.pitch, range)).length;
    }
    return { moved, kept, folded };
  }

  async function applyRetune(to: ScoreTuning) {
    if (!history || tabScore === undefined) return;
    // 높이가 바뀌는 음이 없어도 튜닝은 바꾼다 (반음 옮김과 카포가 상쇄되면 숫자가 이미 그대로다)
    const { changes } = planRetune(to);
    const locked = lockedNames(changes.map((c) => c.trackId));
    if (locked && !(await askLocked(locked))) return;
    commit(retuneCommand(tabScore, to, changes, t("ui.retune")));
  }

  // 화음↔트랙 정리: 고른 음 옮기기 / 트랙 합치기 / 높이 순으로 다시 나누기. 지난번 방식을 기억한다
  let voicing = $state<{ selected: number } | undefined>(undefined);
  let voicePrefs = $state(loadStored(VOICE_STORAGE, parseVoicePrefs));

  function openVoice() {
    if (!song || !activeTrackId) return;
    const picked = viewMode === "roll" ? (roll?.selection().length ?? 0) : 0;
    voicing = { selected: picked };
  }

  /** 엔진에 넘길 트랙별 볼륨 (글로 비교해 곡을 고칠 때마다 다시 넣지 않게 한다). 실험실을 끄거나 게임처럼 듣기면 빈 글 */
  const listenKey = $derived.by(() => {
    if (listenGame || !song) return "";
    const ids = new Set(song.tracks.map((tr) => tr.id));
    const pairs = Object.entries(listenDb).filter(([id, db]) => ids.has(id) && db !== 0);
    return pairs.length > 0 ? JSON.stringify(pairs) : "";
  });
  $effect(() => {
    const pairs = listenKey ? (JSON.parse(listenKey) as [string, number][]) : [];
    playback.setListenDb(listenDbMap(Object.fromEntries(pairs), pairs.map(([id]) => id), false));
  });
  /**
   * 엔진에 넘길 듣기 소리 (글로 비교). 실험실을 끄거나 게임처럼 듣기면 빈 글. 지금 팩에서 찾지 못한 값은 빼서 게임 악기 소리로 들린다
   * (값은 지우지 않아 팩을 다시 올리면 돌아온다)
   */
  const voiceKey = $derived.by(() => {
    if (!song) return "";
    const map = listenVoiceMap(listenVoice, song.tracks.map((tr) => tr.id), packs, listenGame);
    return map.size > 0 ? JSON.stringify([...map]) : "";
  });
  $effect(() => {
    playback.setListenVoice(new Map(voiceKey ? (JSON.parse(voiceKey) as [string, ListenVoice][]) : []));
  });
  /** 듣기 소리로 들리는 트랙 id (상태줄 표시·트랙 표시·음량 도구 알림) */
  const voicedIds = $derived(new Set(voiceKey ? (JSON.parse(voiceKey) as [string, unknown][]).map(([id]) => id) : []));
  /** 이 트랙에 고른 듣기 소리 (실험실이 꺼져 있으면 없음. 게임처럼 듣기여도 고른 값은 보인다) */
  function voiceOf(trackId: string): TrackVoice | undefined {
    return listenVoice[trackId];
  }
  /** 건반·롤 미리듣기에 쓸 듣기 소리 (게임처럼 듣기면 없음) */
  function previewListenVoice(trackId: string | undefined): ListenVoice | undefined {
    return trackId !== undefined && voicedIds.has(trackId) ? packVoice(listenVoice[trackId]) : undefined;
  }
  /** 듣기 소리 고르기 (곡을 바꾸지 않아 실행 취소에 들지 않는다. 프로젝트 파일에는 남는다) */
  function setListenVoice(trackId: string, voice: TrackVoice | undefined) {
    listenVoice = withListenVoice(listenVoice, trackId, voice);
  }

  // ───── MIDI 출력 (실험실 midiOut, 설계_MIDI출력과_드럼키트_듣기.md 4장) ─────
  let midiOutOpen = $state(false);
  /** 쓰던 장치가 빠졌다 (알림 줄). 다시 연결되거나 닫으면 지운다 */
  let midiLost = $state(false);
  const heardCanonical = (s: Song, track: Track) => {
    const ref = trackInstrument(s, track);
    return canonicalOf(ref.canonical, ref.program, ref.packId) ?? ref.canonical;
  };
  /** 외부로 보내도록 정한 트랙의 채널. 장치 연결과 상관없이 정해 두어 창에 보인다. 끄기·솔로도 보지 않는다 (채널이 재생마다 바뀌지 않게) */
  const midiPlan = $derived.by(() => {
    if (!labs.on || !song) return undefined;
    const s = song;
    const list = midiVoices(listenVoice, s.tracks.map((tr) => tr.id)).map(([id, { out: _out, ...midi }]) => {
      const track = s.tracks.find((tr) => tr.id === id)!;
      return { id, playerId: track.playerId, percussion: gmDrumKey(heardCanonical(s, track), profile) !== undefined, voice: midi };
    });
    return list.length > 0 ? { list, ...allocateMidiChannels(list, midiOut.prefs.split) } : undefined;
  });
  /** 엔진에 넘길 채널 (글로 비교). 장치 이름도 넣어 장치를 바꾸면 새로 보낸다. 게임처럼 듣기거나 연결되지 않았으면 빈 글 */
  const midiKey = $derived(midiPlan && midiPlan.routes.size > 0 && midiOut.ready && !listenGame ? JSON.stringify([midiOut.prefs.port, [...midiPlan.routes]]) : "");
  $effect(() => {
    const routes = new Map(midiKey ? (JSON.parse(midiKey) as [string, [string, MidiRoute][]])[1] : []);
    untrack(() => playback.setMidiRoutes(routes, loop));
  });
  $effect(() => {
    void midiOut.bendRange();
    untrack(() => midiKey && playback.midiSettingsChanged(loop));
  });
  engine.setMidiLink(midiOut);
  midiOut.onrelease = () => engine.midiRelease();
  midiOut.onlost = () => (midiLost = !!midiPlan);
  $effect(() => {
    if (midiOut.ready) midiLost = false;
  });
  // 실험실을 끄면 장치도 놓고, 켜면 켜 두었던 것을 다시 잇는다
  $effect(() => {
    if (labs.on) untrack(() => void midiOut.resume());
    else untrack(() => midiOut.drop());
  });
  const midiScoreName = (trackId: string) => {
    const g = groups.find((x) => x.trackIds.includes(trackId));
    const player = song?.players.find((p) => p.id === g?.playerId)?.name ?? "";
    return `${t("ui.scoreN", { n: g?.number ?? 1 })} ${player}`.trim();
  };
  /** MIDI 출력 창의 트랙 줄: 같은 악보에서 같은 채널로 보내는 트랙끼리 */
  const midiRows = $derived.by((): MidiOutRow[] => {
    const rows = new Map<string, MidiOutRow>();
    for (const tr of midiPlan?.list ?? []) {
      const channel = midiPlan!.routes.get(tr.id)?.channel;
      const name = midiOut.prefs.split === "track" ? trackLabel(tr.id) : midiScoreName(tr.id);
      const key = `${name}/${channel}/${tr.voice.program}`;
      if (!rows.has(key)) rows.set(key, { key, name, color: colors.get(tr.id) ?? "", channel, percussion: tr.percussion, program: tr.voice.program, clash: channel !== undefined && midiPlan!.clash.has(channel) });
    }
    return [...rows.values()];
  });
  /** 악기와 소리 창의 외부 MIDI 칸. 악보에서 열었으면 그 악보의 모든 트랙에 건다 */
  function midiField(target: InstrumentTarget): MidiVoiceField | undefined {
    if (!labs.on || !song) return undefined;
    const s = song;
    const tracks = s.tracks.filter((tr) => (target.kind === "track" ? tr.id === target.id : tr.playerId === target.id));
    const first = tracks[0];
    if (!first) return undefined;
    const values = tracks.map((tr) => voiceOf(tr.id));
    const value = values.every(isMidiVoice) ? values.find(isMidiVoice) : undefined;
    const route = midiPlan?.routes.get(first.id);
    const canonical = heardCanonical(s, first);
    return {
      value,
      unsupported: midiOut.state === "unsupported",
      ready: midiOut.ready,
      port: midiOut.prefs.port,
      channel: route?.channel,
      overflow: !!midiPlan?.overflow.includes(first.id),
      percussion: gmDrumKey(canonical, profile) !== undefined,
      oneSound: tracks.some((tr) => gmDrumKeyOf(heardCanonical(s, tr)) !== undefined),
      gameLike: listenGame,
      score: target.kind === "score",
      onchange: (voice) => {
        for (const tr of tracks) if (voice || isMidiVoice(voiceOf(tr.id))) setListenVoice(tr.id, voice);
        // 처음 쓰는 사람은 장치를 고르는 창으로 이어 준다
        if (voice && !value && !midiOut.ready) midiOutOpen = true;
      },
      ontest: () => route && engine.midiTest(route, gmDrumKey(canonical, profile)?.(60) ?? 60),
      onsettings: () => (midiOutOpen = true),
    };
  }
  async function startMidiSync(): Promise<boolean> {
    if (playing) playback.stop();
    const first = midiPlan?.list.find((tr) => midiPlan.routes.has(tr.id));
    const route = first && midiPlan?.routes.get(first.id);
    return engine.startMidiSync(route ?? { channel: 1 }, first?.percussion ? 37 : 72);
  }
  /**
   * WAV·녹화를 시작하기 전: 외부 소리는 담기지 않고 게임 악기 소리로 담는다고 알린다. 계속하면 true.
   * 지금도 게임 악기 소리로 듣고 있으면(연결 안 됨, 게임처럼 듣기) 묻지 않는다
   */
  async function allowMidiFile(trackIds?: ReadonlySet<string>): Promise<boolean> {
    if (!midiKey || !midiPlan || midiOut.prefs.skipFileNote) return true;
    const heard = new Set(song ? audibleTrackIds(song) : []);
    const names = [...new Set([...midiPlan.routes.keys()].filter((id) => (trackIds ?? heard).has(id)).map(midiScoreName))];
    if (names.length === 0) return true;
    return (await ask({ title: t("ui.midiFileTitle"), body: t("ui.midiFileBody", { names: names.join(", ") }), action: t("ui.midiFileGo"), onskip: () => midiOut.save({ skipFileNote: true }) })) === true;
  }
  /**
   * 세기(v)를 귀로 맞추는 도구를 열 때: 듣기 소리를 쓰는 트랙이 끼면 한 번 알린다 (설계 4-5-2).
   * 일반 사운드폰트는 세기 곡선이 게임과 달라 그 트랙의 음량 균형은 게임과 다르다
   */
  function warnVoiced(trackIds: readonly string[]) {
    const names = trackIds.filter((id) => voicedIds.has(id)).map((id) => trackLabel(id));
    if (names.length > 0) flash(t("ui.listenVoiceVolumeWarn", { names: names.join(", ") }));
  }
  /** 새 배치 아래 칸에 믹서 탭이 펼쳐져 보이는지 */
  const mixerShown = $derived(shell2 && !bottomFolded && bottomTab === "mixer");
  function toggleMixerTab() {
    if (!shell2) return;
    if (mixerShown) setShell({ bottomTab: "mml" });
    else setBottom(false, "mixer");
  }
  /** 상태줄 "트랙별 볼륨 켬": 새 배치면 믹서 탭, 기본 배치면 띄운 패널 */
  function openListenMix() {
    if (shell2) setBottom(false, "mixer");
    else listenOpen = true;
  }
  const listenPending = $derived(isPending(profile, "borrowedMeasurements") ? t("ui.listenMixPending") : undefined);
  /**
   * v로 옮기기: 손잡이의 dB를 게임 음량 법칙으로 그 트랙 음의 v에 굳히고 손잡이를 0으로 (실행 취소 한 칸, 손잡이는 실행 취소로 돌아오지 않는다).
   * v는 16단계라 목표와 실제 차이, v 끝값에서 멈춘 소리 수를 먼저 보여 묻는다
   */
  async function moveListenToV(trackId: string) {
    if (!history) return;
    const db = listenDb[trackId];
    const track = history.song.tracks.find((tr) => tr.id === trackId);
    if (!db || !track) return;
    if (lockedIds.has(trackId)) {
      flash(t("ui.trackLockedFlash"));
      return;
    }
    const r = moveToV(track.notes, db, profile);
    warnVoiced([trackId]);
    const fmt = (d: number) => `${d > 0 ? "+" : d < 0 ? "−" : ""}${Math.abs(d).toFixed(1)} dB`;
    if (r.changed === 0) {
      flash(t("ui.listenMixMoveNone", { name: trackLabel(trackId) }));
      return;
    }
    const body = t("ui.askListenMoveBody", { target: fmt(r.target), actual: fmt(r.actual), changed: r.changed, count: r.count, clamped: r.clamped });
    if (!(await askSong({ title: t("ui.askListenMove", { name: trackLabel(trackId) }), body, action: t("ui.askListenMoveAction") }))) return;
    if (!commit(setTracksNotes([{ trackId, notes: r.notes }], t("ui.listenMixMove")))) return;
    listenDb = withListenDb(listenDb, trackId, 0);
    flash(t("ui.listenMixMoved", { name: trackLabel(trackId), actual: fmt(r.actual) }));
  }
  function trackLabel(id: string): string {
    const tr = song?.tracks.find((x) => x.id === id);
    const g = groups.find((x) => x.trackIds.includes(id));
    return g ? `${t("ui.scoreN", { n: g.number })} · ${tr?.name ?? id}` : (tr?.name ?? id);
  }

  /** 같은 악보의 트랙 (지금 트랙 포함, 순서대로) */
  function scoreTrackIds(): readonly string[] {
    return groups.find((g) => activeTrackId !== undefined && g.trackIds.includes(activeTrackId))?.trackIds ?? [];
  }

  /** 화음 정리가 건드리는 트랙 중 잠근 트랙 이름. 하나라도 있으면 정리하지 않는다 (한쪽만 빼면 음이 사라진다) */
  function voiceLockedNames(mode: VoiceMode, o: VoiceOptions): string {
    if (!activeTrackId) return "";
    if (mode === "voice") return lockedNames(scoreTrackIds());
    if (mode === "move") return lockedNames(o.target === "new" ? [activeTrackId] : [activeTrackId, o.target]);
    return lockedNames([activeTrackId, ...o.merge]);
  }

  function voicePlan(mode: VoiceMode, o: VoiceOptions) {
    if (!song || !activeTrackId) return undefined;
    if (mode === "voice") return planVoiceByPitch(song, scoreTrackIds(), o.order);
    if (mode === "move") {
      const ids = new Set((roll?.selection() ?? []).map((n) => n.id));
      if (ids.size === 0) return undefined;
      const player = activePlayer?.id;
      const n = song.tracks.filter((tr) => tr.playerId === player).length + 1;
      return planMoveNotes(song, activeTrackId, ids, o.target === "new" ? { newTrackName: t("ui.newTrackName", { n }) } : o.target);
    }
    return planMergeTracks(song, o.merge, activeTrackId);
  }

  function previewVoice(mode: VoiceMode, o: VoiceOptions): VoicePreview {
    const plan = voicePlan(mode, o);
    return plan ? { moved: plan.moved, blocked: plan.blocked } : { moved: 0, blocked: 0 };
  }

  function applyVoice(mode: VoiceMode, o: VoiceOptions) {
    const locked = voiceLockedNames(mode, o);
    if (locked) {
      error = t("ui.voiceLockedAlert", { names: locked });
      return;
    }
    const plan = voicePlan(mode, o);
    if (!history || !plan || plan.moved === 0) return;
    const label = t(mode === "move" ? "ui.voiceMoveLabel" : mode === "merge" ? "ui.voiceMergeLabel" : "ui.voiceByPitchLabel");
    if (!commit(applyPlan(plan, label))) return;
    voicePrefs = { mode, order: o.order };
    saveStored(VOICE_STORAGE, JSON.stringify(voicePrefs));
    flash(plan.blocked > 0 ? t("ui.voiceDoneBlocked", { moved: plan.moved, blocked: plan.blocked }) : t("ui.voiceDone", { moved: plan.moved }));
  }

  /**
   * 위 띠 메뉴 항목. 어느 메뉴·어느 하위 메뉴에 둘지는 lib/menuLayout.ts의 자리표가 정하고, 여기서는 자리마다 항목만 채운다.
   * undefined면 지금 보이지 않는 항목이다 (브라우저·게임 조건). 보기마다 막히는 항목은 숨기지 않고 disabled로 흐리게 둔다.
   * 자리마다 함수로 두어, 메뉴마다 자기 자리만 셈한다 (실험실을 끄면 실험실 항목은 셈하지 않는다)
   */
  const menuSlots: Record<MenuSlot, () => SlotFill> = {
    // 파일
    "file.new": () => ({ label: t("ui.newSong"), title: t("ui.newSongHelp"), run: startNewSong }),
    "file.open": () => ({ label: t("ui.openFile"), title: t("ui.openFileHelp"), hint: keyOf("file.open"), run: () => void openScoreFile() }),
    "file.paste": () => ({ label: t("ui.paste"), title: t("ui.pasteHint"), run: () => (paste = { text: "" }) }),
    "file.recover": () => ({ label: t("ui.recoverMenu"), title: t("ui.recoverMenuHelp"), run: () => void refreshWorks().then(() => (recoverOpen = true)) }),
    // 원곡·배경 영상 불러오기는 도구 막대 더 보기(⋯)와 같은 일을 한다 (배경 영상은 피아노롤에서만)
    "file.reference": () => ({ label: t("ui.referenceLoadMenu"), title: t("ui.referenceHelp"), disabled: !song || loadingReference, run: () => toolbar?.pickReference() }),
    "file.video": () => ({ label: t("ui.videoLoadMenu"), title: t("ui.videoLoadMenuHelp"), disabled: !song || viewMode !== "roll", run: () => toolbar?.pickVideo() }),
    "file.saveProject": () => ({ label: t("ui.saveProject", { ext: PROJECT_EXTENSION }), title: t("ui.saveProjectHelp"), hint: keyOf("file.saveProject"), disabled: !song, run: () => saveProject() }),
    // 다른 이름으로 저장: 저장 창을 띄울 수 있는 브라우저(PC 크롬·엣지)에서만
    "file.saveAs": () => (canAskSave ? { label: t("ui.saveProjectAs"), title: t("ui.saveProjectAsHelp"), hint: keyOf("file.saveProjectAs"), disabled: !song, run: () => saveProject(true) } : undefined),
    "file.save3mle": () => ({ label: t("ui.save3mle"), hint: keyOf("file.save3mle"), disabled: !song, run: () => save3mle() }),
    "file.saveMmi": () => ({ label: `${t("ui.saveMmi")}…`, hint: keyOf("file.saveMmi"), disabled: !song, run: saveMmi }),
    "file.saveMidi": () => ({ label: t("ui.saveMidi"), title: t("ui.saveMidiHelp"), disabled: !song, run: saveMidi }),
    "file.saveWav": () => ({ label: t("ui.saveWav"), title: packs.length === 0 ? t("ui.wavNeedPack") : t("ui.saveWavHelp"), disabled: !song || packs.length === 0 || wavProgress !== undefined || stems.busy, run: saveWav }),
    "file.output": () => ({ label: t("ui.outputMenu"), title: t("ui.outputMenuHelp"), hint: keyOf("file.exportMml"), disabled: !song, run: openOutput }),
    "tools.addPack": () => ({ label: t("ui.addPack"), run: () => packInput.click() }),
    "tools.midiKeys": () => ({ label: t("ui.midiKeysConnect"), title: t("ui.midiKeysHelp"), checked: !!midiKeys.status, run: () => void midiKeys.toggle() }),

    // 편집
    "edit.undo": () => ({ label: t("ui.undo"), hint: keyOf("edit.undo"), disabled: !canUndo, run: undo }),
    "edit.redo": () => ({ label: t("ui.redo"), hint: keyOf("edit.redo"), disabled: !canRedo, run: redo }),
    "edit.delete": () => ({ label: t("ui.deleteNotes"), hint: keyOf("note.delete"), disabled: !song || !viewAllows(viewMode, "note.delete"), run: () => run("note.delete") }),
    "edit.cut": () => ({ label: t("ui.cut"), hint: keyOf("edit.cut"), disabled: !song || !viewAllows(viewMode, "edit.cut"), run: () => run("edit.cut") }),
    "edit.copy": () => ({ label: t("ui.copy"), hint: keyOf("edit.copy"), disabled: !song || !viewAllows(viewMode, "edit.copy"), run: () => run("edit.copy") }),
    "edit.paste": () => ({ label: t("ui.pasteNotes"), title: t("ui.pasteNotesHelp"), hint: keyOf("edit.paste"), disabled: !song || !noteClipboard.clip || !viewAllows(viewMode, "edit.paste"), run: () => run("edit.paste") }),
    "edit.pasteInPlace": () => ({ label: t("ui.pasteInPlace"), title: t("ui.pasteInPlaceHelp"), hint: keyOf("edit.pasteInPlace"), disabled: !song || !noteClipboard.clip || !viewAllows(viewMode, "edit.pasteInPlace"), run: () => run("edit.pasteInPlace") }),
    "edit.duplicate": () => ({ label: t("ui.duplicateNotes"), title: t("ui.duplicateNotesHelp"), hint: keyOf("edit.duplicate"), disabled: !song || !viewAllows(viewMode, "edit.duplicate"), run: () => run("edit.duplicate") }),
    "edit.deleteTrack": () => {
      const track = song?.tracks.find((tr) => tr.id === activeTrackId);
      return { label: t("ui.removeTrack"), title: track ? t("ui.removeTrackHelp", { name: track.name }) : "", disabled: !track, run: () => track && deleteTrack(track) };
    },
    "edit.selectAll": () => ({ label: t("ui.selectAll"), title: t("ui.selectHelp"), hint: keyOf("edit.selectAll"), disabled: !song || !viewAllows(viewMode, "edit.selectAll"), run: () => run("edit.selectAll") }),
    "edit.selectScore": () => ({ label: t("cmd.edit.selectScore"), hint: keyOf("edit.selectScore"), disabled: !song, run: () => run("edit.selectScore") }),
    "edit.selectShown": () => ({ label: t("cmd.edit.selectShown"), hint: keyOf("edit.selectShown"), disabled: !song || viewMode === "tab", run: () => run("edit.selectShown") }),
    "edit.selectTracks": () => ({ label: t("ui.selectTracks"), title: t("ui.selectTracksHelp"), hint: keyOf("edit.selectTracks"), disabled: !song || viewMode === "tab" || !viewAllows(viewMode, "edit.selectTracks"), run: () => run("edit.selectTracks") }),
    "edit.selectBefore": () => ({ label: t("cmd.edit.selectBefore"), hint: keyOf("edit.selectBefore"), disabled: !song || !viewAllows(viewMode, "edit.selectBefore"), run: () => run("edit.selectBefore") }),
    "edit.selectAfter": () => ({ label: t("cmd.edit.selectAfter"), hint: keyOf("edit.selectAfter"), disabled: !song || !viewAllows(viewMode, "edit.selectAfter"), run: () => run("edit.selectAfter") }),
    "edit.pickBackground": () => ({ label: t("ui.pickBackground"), title: t("ui.pickBackgroundHelp"), checked: pickBackground, run: togglePickBackground }),
    "edit.lengthDouble": () => ({ label: t("ui.lengthDouble"), hint: keyOf("edit.lengthDouble"), disabled: !song || !viewAllows(viewMode, "edit.lengthDouble"), run: () => run("edit.lengthDouble") }),
    "edit.lengthHalf": () => ({ label: t("ui.lengthHalf"), hint: keyOf("edit.lengthHalf"), disabled: !song || !viewAllows(viewMode, "edit.lengthHalf"), run: () => run("edit.lengthHalf") }),
    "edit.dotToggle": () => ({ label: t("ui.dotToggle"), title: t("ui.dotToggleHelp"), hint: keyOf("edit.dotToggle"), disabled: !song || !viewAllows(viewMode, "edit.dotToggle"), run: () => run("edit.dotToggle") }),
    "edit.volumeUp": () => ({ label: t("cmd.note.volumeUp"), hint: keyOf("note.volumeUp"), disabled: !song || !viewAllows(viewMode, "note.volumeUp"), run: () => run("note.volumeUp") }),
    "edit.volumeDown": () => ({ label: t("cmd.note.volumeDown"), hint: keyOf("note.volumeDown"), disabled: !song || !viewAllows(viewMode, "note.volumeDown"), run: () => run("note.volumeDown") }),
    "edit.octaveUp": () => ({ label: t("cmd.note.octaveUp"), hint: keyOf("note.octaveUp"), disabled: !song || !viewAllows(viewMode, "note.octaveUp"), run: () => run("note.octaveUp") }),
    "edit.octaveDown": () => ({ label: t("cmd.note.octaveDown"), hint: keyOf("note.octaveDown"), disabled: !song || !viewAllows(viewMode, "note.octaveDown"), run: () => run("note.octaveDown") }),
    "edit.tie": () => ({ label: t("cmd.note.tie"), hint: keyOf("note.tie"), disabled: !song || !viewAllows(viewMode, "note.tie"), run: () => run("note.tie") }),
    "edit.split": () => ({ label: t("cmd.note.split"), hint: keyOf("note.split"), disabled: !song || cursor === undefined || !viewAllows(viewMode, "note.split"), run: () => run("note.split") }),
    "edit.glue": () => ({ label: t("cmd.note.glue"), hint: keyOf("note.glue"), disabled: !song || !viewAllows(viewMode, "note.glue"), run: () => run("note.glue") }),
    "edit.arpeggio": () => ({ label: t("ui.arpeggio") + "…", title: t("ui.arpeggioHelp"), disabled: !canArpeggio, run: openArpeggio }),
    "edit.slide": () => ({ label: t("ui.slide") + "…", title: t("ui.slideHelp"), disabled: !canTech, run: openSlide }),
    "edit.grace": () => ({ label: t("ui.grace") + "…", title: t("ui.graceHelp"), disabled: !canTech, run: openGrace }),
    "edit.trill": () => ({ label: t("ui.trill") + "…", title: t("ui.trillHelp"), disabled: !canTech, run: openTrill }),
    "edit.madeRestore": () => ({ label: t("ui.madeRestore"), title: madeHere.length > 0 ? t("ui.madeRestoreHelp") : t("ui.madeNone"), disabled: madeHere.length === 0, run: restoreMadeHere }),
    "edit.madeReedit": () => ({ label: t("ui.madeReedit") + "…", title: madeHere.length > 0 ? t("ui.madeReeditHelp") : t("ui.madeNone"), disabled: (madeHere.length !== 1 && !madeFit) || (madeHere[0]!.tool === "seed" && !(song && startRecordOf(song, madeHere[0]))), run: reeditMade }),
    "edit.arpAdopt": () => ({ label: t("ui.arpAdopt") + "…", title: t("ui.arpAdoptHelp"), disabled: !canAdoptArp, run: adoptArpeggio }),

    // 곡
    "song.info": () => ({ label: t("ui.songInfo"), title: t("ui.songInfoHelp"), disabled: !song, run: () => (songInfoOpen = true) }),
    "song.transpose": () => ({ label: t("ui.transpose") + "…", hint: keyOf("edit.transpose"), disabled: !song || !viewAllows(viewMode, "edit.transpose"), run: () => run("edit.transpose") }),
    "song.keyFit": () => ({ label: t("ui.keyFit") + "…", title: t("ui.keyFitHelp"), hint: keyOf("edit.keyFit"), disabled: !song || !viewAllows(viewMode, "edit.keyFit"), run: () => run("edit.keyFit") }),
    "song.volume": () => ({ label: t("ui.volumeBulk") + "…", title: t("ui.volumeBulkHelp"), hint: keyOf("edit.volume"), disabled: !song || !viewAllows(viewMode, "edit.volume"), run: () => run("edit.volume") }),
    "song.trackVolumeUp": () => ({ label: t("cmd.track.volumeUp"), title: t("ui.trackVolumeStepHelp"), hint: keyOf("track.volumeUp"), disabled: !song || !activeTrackId, run: () => run("track.volumeUp") }),
    "song.trackVolumeDown": () => ({ label: t("cmd.track.volumeDown"), title: t("ui.trackVolumeStepHelp"), hint: keyOf("track.volumeDown"), disabled: !song || !activeTrackId, run: () => run("track.volumeDown") }),
    "song.volumeSheet": () => ({ label: t("ui.volumeSheet") + "…", title: t("ui.volumeSheetHelp"), hint: keyOf("song.volumeSheet"), disabled: !song || song.tracks.length === 0, run: () => run("song.volumeSheet") }),
    "song.scoreVolumeUp": () => ({ label: t("cmd.score.volumeUp"), title: t("ui.scoreVolumeStepHelp"), hint: keyOf("score.volumeUp"), disabled: !shownGroup, run: () => run("score.volumeUp") }),
    "song.scoreVolumeDown": () => ({ label: t("cmd.score.volumeDown"), title: t("ui.scoreVolumeStepHelp"), hint: keyOf("score.volumeDown"), disabled: !shownGroup, run: () => run("score.volumeDown") }),
    "song.songVolumeUp": () => ({ label: t("cmd.song.volumeUp"), title: t("ui.songVolumeStepHelp"), hint: keyOf("song.volumeUp"), disabled: !song || song.tracks.length === 0, run: () => run("song.volumeUp") }),
    "song.songVolumeDown": () => ({ label: t("cmd.song.volumeDown"), title: t("ui.songVolumeStepHelp"), hint: keyOf("song.volumeDown"), disabled: !song || song.tracks.length === 0, run: () => run("song.volumeDown") }),
    "song.barsVolumeUp": () => ({ label: t("cmd.bars.volumeUp"), title: t("ui.barsVolumeStepHelp"), hint: keyOf("bars.volumeUp"), disabled: !barTarget || !selectedBars, run: () => run("bars.volumeUp") }),
    "song.barsVolumeDown": () => ({ label: t("cmd.bars.volumeDown"), title: t("ui.barsVolumeStepHelp"), hint: keyOf("bars.volumeDown"), disabled: !barTarget || !selectedBars, run: () => run("bars.volumeDown") }),
    "song.chordAtt": () => ({ label: t("ui.chordAtt") + "…", title: t("ui.chordAttHelp"), disabled: !song, run: openChordAtt }),
    "song.meter": () => ({
      label: t("ui.meterChange"),
      title: t("ui.meterHelp"),
      disabled: !song,
      run: () => {
        meterFixedAt = undefined;
        meterOpen = true;
      },
    }),
    "song.insertBar": () => ({ label: t("ui.insertBar"), title: t("ui.barHelp"), hint: keyOf("bar.insert"), disabled: !song, run: () => run("bar.insert") }),
    "song.deleteBar": () => ({ label: t("ui.deleteBar"), title: t("ui.barHelp"), hint: keyOf("bar.delete"), disabled: !song, run: () => run("bar.delete") }),
    "song.deleteBars": () => ({ label: t("ui.deleteBars") + "…", title: t("ui.deleteBarsMenuHelp"), disabled: !song, run: () => (deleteBarsOpen = true) }),
    "song.tapTempo": () => ({ label: t("ui.tapTempo"), title: t("ui.tapTempoHelp"), checked: tapOpen, disabled: !song, run: toggleTap }),
    "song.tempoClear": () => ({
      label: (loop ? t("ui.tempoClearLoop") : t("ui.tempoClearAll")) + ` (${tempoClearTargets.length})`,
      title: t("ui.tempoClearHelp"),
      disabled: tempoClearTargets.length === 0,
      run: clearTempos,
    }),
    "song.tempoChange": () => ({ label: t("ui.tempoChange") + "…", title: t("ui.tempoChangeHelp"), disabled: !song, run: () => (tempoChangeOpen = true) }),
    "song.tempoRamp": () => (tempoRampItem),
    "song.tempoFillScores": () => ({
      label: t("ui.tempoFillScores") + ` (${tempoMissing})`,
      title: t("ui.tempoFillScoresHelp"),
      disabled: tempoMissing === 0,
      run: () => runIfChanged(fillScoreTempo(t("ui.tempoFillScores"))),
    }),
    "song.addTrack": () => ({ label: t("ui.addTrackMenu"), title: t("ui.addTrackHelp"), disabled: !song || song.players.length === 0, run: () => requestAddTrack() }),
    "song.addScore": () => ({ label: t("ui.addScoreMenu"), title: t("ui.addPlayerHelp"), disabled: !song, run: () => (addScoreOpen = true) }),
    "song.voice": () => ({ label: t("ui.voiceMenu"), title: t("ui.voiceHelp"), disabled: !song || !activeTrackId, run: openVoice }),
    // 상태줄 "검사 N"과 같은 곡 검사 칸을 메뉴에서도 연다 (검사할 것이 없으면 칸이 비므로 막는다)
    "song.checks": () => ({
      label: t("ui.songChecks") + ` (${analysis?.song.length ?? 0})`,
      title: t("ui.statusChecksHelp"),
      disabled: !song || (analysis?.song.length ?? 0) === 0,
      run: () => (statusPanel = "checks"),
    }),
    "song.offgrid": () => ({ label: t("ui.offgrid") + "…", title: t("ui.offgridHelp"), disabled: !song, run: openOffgrid }),
    "song.foldReview": () => ({ label: t("ui.foldReview") + "…", title: t("ui.foldReviewHelp"), disabled: !song, run: openFoldReview }),
    "song.restoreTuplets": () => ({ label: t("ui.menuRestoreTuplets"), title: t("ui.restoreTupletsHelp"), disabled: !song || usesTicks(songProfile(song).length), run: () => (tupletRestore = { offer: false }) }),
    // 분산·병합·나누기는 글자 수 맞추기 창의 그 칸을 연다. MML 글 정리는 게임 글자 수를 바꾸지 않아 창 밖에 둔다
    "song.distribute": () => ({ label: t("ui.distribute") + "…", title: t("ui.distributeHelp"), disabled: !song, run: () => openFit("spread") }),
    "song.merge": () => ({ label: t("ui.merge") + "…", title: t("ui.mergeHelp"), disabled: !song, run: () => openFit("merge") }),
    "song.split": () => ({ label: t("ui.split") + "…", disabled: !song, run: () => openFit("split") }),
    "song.cutHere": () => (cutMarkerOn ? { label: t("ui.cutMarkerHere"), title: t("ui.cutMarkerHereHelp"), hint: keyOf("event.cutMarker"), disabled: !song, run: () => void toggleCutHere() } : undefined),
    "song.bookTurnHere": () => (cutMarkerOn ? { label: t("ui.bookTurnHere"), title: t("ui.bookTurnHereHelp"), disabled: !song, run: () => void toggleTurnHere() } : undefined),
    "song.compact": () => ({ label: t("ui.compact") + "…", title: t("ui.compactHelp"), disabled: !song, run: compact }),

    // 보기 (건반 불·트랙 색은 설정 창(재생·보기)에만 둔다. 단축키 표는 도움말 메뉴에 있다)
    "view.roll": () => ({ label: t("ui.pianoRoll"), checked: viewMode === "roll", run: () => showView("roll") }),
    "view.tab": () => ({ label: t("ui.tabView"), checked: viewMode === "tab", hint: keyOf("view.tab"), run: () => showView("tab") }),
    // 배치 (1.1.0-beta.12에 실험실에서 정식으로, 새 배치가 처음 값): 새 배치 · 이전 배치 고르기와 새 배치의 칸 여닫기 (칸 여닫기는 새 배치가 쓰이는 폭에서만)
    "view.layoutNew": () => ({ label: t("ui.layoutNew"), title: t("ui.layoutNewHelp"), checked: newLayout, run: () => setLayout("new") }),
    "view.layoutClassic": () => ({ label: t("ui.layoutClassic"), title: t("ui.layoutClassicHelp"), checked: !newLayout, run: () => setLayout("classic") }),
    "view.trackPane": () => ({ label: t("ui.trackPaneToggle"), hint: keyOf("view.trackPane"), checked: plan?.left === "dock" || plan?.left === "drawer", disabled: !shell2, run: () => togglePane("left") }),
    "view.inspector": () => ({ label: t("ui.inspectorToggle"), hint: keyOf("view.inspector"), checked: plan?.right === "dock" || plan?.right === "drawer", disabled: !shell2, run: () => togglePane("right") }),
    "view.bottomFold": () => ({ label: t("ui.bottomFold"), hint: keyOf("view.bottomFold"), checked: shell2 && bottomFolded, disabled: !shell2, run: toggleBottomFold }),
    "view.dockBottom": () => ({ label: t("ui.dockBottom"), title: shell2 ? t("ui.layoutNewOnly") : t("ui.dockHelp"), checked: dockNow === "bottom", disabled: shell2, run: () => setDock("bottom") }),
    "view.dockRight": () => ({ label: t("ui.dockRight"), title: shell2 ? t("ui.layoutNewOnly") : t("ui.dockHelp"), checked: dockNow === "right", disabled: shell2, run: () => setDock("right") }),
    "view.sideBySide": () => ({ label: t("ui.sideBySide"), title: t("ui.sideBySideHelp"), checked: !bottom && !portrait && sideBySide, disabled: bottom || portrait, run: toggleSideBySide }),
    "view.vertical": () => ({ label: t("ui.verticalRoll"), title: t("ui.verticalRollHelp"), checked: orientation === "vertical", hint: keyOf("view.orientation"), run: () => run("view.orientation") }),
    "view.editorCount": () => (Array.from({ length: Math.min(editorMax, editorLimit) }, (_, k) => ({
      label: t("ui.editorCount", { n: k + 1 }),
      title: t("ui.editorCountHelp"),
      checked: editorCount === k + 1,
      run: () => setEditorCount(k + 1),
    }))),
    "view.events": () => ({ label: t("ui.events"), title: t("ui.eventsHelp"), checked: showEvents, run: () => (showEvents = !showEvents) }),
    "view.splitPreview": () => ({ label: t("ui.splitPreview"), title: t("ui.splitPreviewHelp"), checked: splitPrefs.preview, run: () => setSplitPreview(!splitPrefs.preview) }),
    "view.pauseMark": () => ({ label: t("ui.pauseMark"), title: t("ui.pauseMarkHelp"), checked: pauseMark, run: togglePauseMark }),
    "view.followCursor": () => ({ label: t("ui.followCursor"), title: t("ui.followCursorHelp"), checked: followCursor, disabled: viewMode !== "tab", run: toggleFollowCursor }),
    // 새 배치에서는 음 목록이 아래 칸의 목록 탭이다: 켜면 목록 탭으로 펴고, 끄면 MML 탭으로 돌린다
    "view.noteList": () =>
      shell2
        ? {
            label: t("ui.noteList"),
            title: t("ui.noteListHelp"),
            checked: !bottomFolded && bottomTab === "list",
            run: () => (!bottomFolded && bottomTab === "list" ? setShell({ bottomTab: "mml" }) : setBottom(false, "list")),
          }
        : { label: t("ui.noteList"), title: t("ui.noteListHelp"), checked: noteListOpen, run: () => (noteListOpen = !noteListOpen) },
    "view.mmlPad": () => ({ label: t("ui.mmlPad"), title: t("ui.mmlPadHelp"), checked: mmlPad.enabled, run: () => (mmlPad.enabled = !mmlPad.enabled) }),
    "view.tabPad": () => ({ label: t("ui.tabPad"), title: t("ui.tabPadHelp"), checked: tabPadOn, disabled: viewMode !== "tab", run: toggleTabPad }),
    "view.language": () => (LOCALES.map((l) => ({ label: LOCALE_LABELS[l], checked: i18n.locale === l, run: () => setLocale(l) }))),

    // 실험실 (실험 기능은 이 메뉴에만 둔다. 정식으로 올릴 때 menuLayout.ts에서 그 종류의 정식 메뉴 묶음으로 옮긴다)
    "edit.ghost": () => ({ label: t("ui.labGhost") + "…", title: t("ui.labGhostHelp"), disabled: !canTech, run: () => openLab("ghost") }),
    "edit.harmonic": () => ({ label: t("ui.labHarmonic") + "…", title: t("ui.labHarmonicHelp"), disabled: !canTech, run: () => openLab("harmonic") }),
    "edit.gate": () => ({ label: t("ui.labGate") + "…", title: t("ui.labGateHelp"), disabled: !canTech, run: openGate }),
    "lab.similarSpans": () => ({ label: t("ui.labSimilarSpans") + "…", title: t("ui.labSimilarSpansHelp"), disabled: !canSimilarSpans, run: openSimilarSpans }),
    "lab.phraseSave": () => ({ label: t("ui.labPhraseSave") + "…", title: t("ui.labPhraseSaveHelp"), disabled: phrasePicks.notes.length === 0, run: openPhraseSave }),
    "lab.phraseBank": () => ({ label: t("ui.labPhraseBank") + "…", title: t("ui.labPhraseBankHelp"), disabled: !song, run: () => openPhraseBank() }),
    "lab.sectionOrder": () => ({ label: t("ui.labSectionOrder") + "…", title: t("ui.labSectionOrderHelp"), disabled: !canSectionOrder, run: openSectionOrder }),
    "lab.chordStart": () => ({ label: t("ui.labChordStart") + "…", title: t("ui.labChordStartHelp"), disabled: !canChordStart, run: () => void openChordStart() }),
    "lab.drumPattern": () => ({ label: t("ui.labDrumPattern") + "…", title: t("ui.labDrumPatternHelp"), disabled: !song, run: openDrumPattern }),
    "lab.accomp": () => ({ label: t(accompMadeHere ? "ui.accompReedit" : "ui.labAccomp") + "…", title: t("ui.labAccompHelp"), disabled: !song, run: openAccomp }),
    "lab.reharm": () => ({ label: t("ui.labReharm") + "…", title: t("ui.labReharmHelp"), disabled: !canReharm, run: () => openReharm() }),
    "lab.pedal": () => ({ label: t(viewMode === "tab" ? "ui.labLetRing" : "ui.labPedal") + "…", title: t("ui.labPedalHelp"), disabled: !song, run: openPedal }),
    // 열쇠가 없으면 원곡에서 길이를 받을 수 없다: 길이가 보관된 곡에서만 연다
    "lab.lengthFit": () => ({ label: t("ui.lengthFit") + "…", title: t(scriptorOn() ? "ui.labLengthFitHelpScriptor" : "ui.labLengthFitHelp"), disabled: !song || !song.tracks.some((tr) => (scriptorOn() ? tr.notes.length > 0 : tr.notes.some(heardOf))), run: openLengthFit }),
    "edit.legato": () => ({ label: t("ui.labLegato") + "…", title: t("ui.labLegatoHelp"), hint: keyOf("edit.legato"), disabled: !song, run: () => (legato = {}) }),
    "edit.lengthSet": () => ({ label: t("ui.lengthSet") + "…", title: t("ui.labLengthSetHelp"), hint: keyOf("edit.lengthSet"), disabled: !song || lengthPicks.notes.length === 0, run: () => void openLengthSet() }),
    "edit.tripletToggle": () => ({ label: t("ui.tripletToggle"), title: t("ui.tripletToggleHelp"), hint: keyOf("edit.tripletToggle"), disabled: !song, run: () => void toggleTripletLength() }),
    "edit.playPicked": () => ({ label: t("ui.labPlayPicked"), title: t("ui.labPlayPickedHelp"), hint: keyOf("play.picked"), disabled: playPickedTargets.length === 0, run: playPicked }),
    "edit.bend": () => ({ label: t("ui.labBend") + "…", title: t("ui.labBendHelp"), disabled: !canTech, run: openBend }),
    "lab.reverb": () => ({ label: t("ui.labReverb") + "…", title: t("ui.labReverbHelp"), disabled: !song || !activeTrackId, run: openReverb }),
    "lab.reverbStamp": () => ({ label: t("ui.labReverbStampCursor"), title: t("ui.labReverbStampCursorHelp"), disabled: !song || !activeTrackId, run: stampReverbAtCursor }),
    "view.tempoList": () => (tempoListItem),
    "song.fermata": () => (fermataItem),
    "song.tempoSnap": () => (tempoSnapItems[0]),
    "song.tempoTidy": () => (tempoSnapItems[1]),
    "lab.videoBars": () => ({ label: t("ui.labVideoBars"), title: t("ui.labVideoBarsHelp"), checked: videoBarsOpen, disabled: !song, run: toggleVideoBars }),
    "lab.tempoLength": () => (tempoLengthItem),
    // 글자 수 맞추기 창의 마지막 칸. 악보책을 한 권씩 넣는 게임(모바일)에서만
    "lab.fitPlan": () => (profile.scoreBook.perPart ? undefined : { label: t("ui.fitPlan") + "…", title: t("ui.fitPlanHelp"), disabled: !song, run: () => openFit("plan") }),
    "lab.fitTrim": () => (profile.scoreBook.perPart ? undefined : { label: t("ui.fitTrim") + "…", title: t("ui.fitTrimHelp"), disabled: !song, run: () => openFit("trim") }),
    "lab.print": () => ({ label: t("ui.printMenu"), title: t("ui.labPrintHelp"), hint: keyOf("file.print"), disabled: !song, run: () => void openPrint() }),
    "lab.timeScale": () => ({ label: t("ui.timeScale") + "…", title: t("ui.timeScaleHelp"), hint: keyOf("song.timeScale"), disabled: !song, run: () => void openTimeScale() }),
    "lab.tempoFit": () => ({ label: t("ui.tempoFit") + "…", title: reference ? t("ui.tempoFitHelp") : t("ui.tempoSnapNoReference"), disabled: !song || !reference || !referencePeaks, run: () => openTempoFit() }),
    "edit.pickNotes": () => (pickNotesItem),
    "edit.snapNotes": () => (snapItem),
    "lab.clearPlayed": () => ({ label: t("ui.clearPlayed"), title: t("ui.clearPlayedHelp"), disabled: !song || pickedNotes().every((n) => !playedOf(n)), run: () => clearPlayedNotes(true) }),
    "lab.clearPlayedAll": () => ({ label: t("ui.clearPlayedAll"), title: t("ui.clearPlayedHelp"), disabled: !song || playedCount(song) === 0, run: () => clearPlayedNotes(false) }),
    // 롤에서만 뜻이 있다 (타브·오선보는 칸·음표값으로 그려 몇 ms 어긋남을 그릴 자리가 없다. 설계 11장)
    "lab.playedTicks": () => ({ label: t("ui.playedTicks"), title: t("ui.playedTicksHelp"), checked: playedTicks, disabled: viewMode !== "roll", run: togglePlayedTicks }),
    // 악보마다 톤 (정식으로 올리면 곡 → 트랙·악보 ▸ 로 옮긴다)
    "song.paintScoreColors": () => ({ label: t("ui.paintScoreColors"), title: t("ui.paintScoreColorsHelp"), disabled: !song, run: () => commit(paintScoreColors(t("ui.paintScoreColors"))) }),
    "song.paintSixColors": () => ({ label: t("ui.paintSixColors"), title: t("ui.paintSixColorsHelp"), disabled: !song, run: () => commit(paintSixTrackColors(t("ui.paintSixColors"))) }),
    "song.keyMode": () => ({ label: t("ui.keyMode") + "…", title: t("ui.labKeyModeHelp"), disabled: !song, run: openKeyMode }),
    "song.fastRun": () => (fastRunItem),
    "lab.looseLength": () => ({ label: t("ui.looseLength") + "…", title: t("ui.looseLengthHelp"), disabled: !song || usesTicks(profile.length), run: () => openLoose() }),
    "lab.keySuggest": () => ({ label: t("ui.keySuggestCommand") + "…", title: t("ui.keySuggestCommandHelp"), disabled: !song || !!song.keys?.length, run: openKeySuggest }),
    "lab.songFix": () => ({ label: t("ui.songFix") + "…", title: t("ui.songFixHelp"), disabled: !song, run: openSongFix }),
    "tools.midiRecord": () => ({ label: t("ui.labMidiRecord"), title: t("ui.labMidiRecordHelp"), checked: recordOpen, disabled: !song, run: toggleRecord }),
    // 롤 녹화: 피아노롤·타브 보기에서만 (오선보는 범위 밖). 녹화할 수 없는 브라우저·아이패드에서는 숨긴다
    "tools.rollRecord": () => (canShowRollRecord() ? { label: t("ui.rollRecord") + "…", title: t("ui.labRollRecordHelp"), disabled: !song || (viewMode !== "roll" && viewMode !== "tab"), run: openRollRecord } : undefined),
    // 새 배치에서는 트랙별 볼륨이 아래 칸의 믹서 탭이다: 켜면 믹서 탭으로 펴고, 끄면 MML 탭으로 돌린다 (음 목록과 같은 규칙)
    "view.listenMix": () => ({ label: t("ui.listenMix"), title: t("ui.labListenMixHelp"), checked: shell2 ? mixerShown : listenOpen, disabled: !song, run: () => (shell2 ? toggleMixerTab() : (listenOpen = !listenOpen)) }),
    "view.mixerTab": () => ({ label: t("ui.bottomTabMixer"), title: t("ui.bottomTabMixerHelp"), checked: shell2 && mixerShown, disabled: !shell2 || !song, run: toggleMixerTab }),
    "tools.loudness": () => ({ label: t("ui.labLoudness") + "…", title: reference ? t("ui.labLoudnessHelp") : t("ui.loudnessNoReference"), disabled: !song || !reference, run: openLoudness }),
    // 다른 곡의 마디 구간을 이 곡의 고른 마디부터 붙인다
    "lab.pasteAt": () => (labs.on && PASTE_AT_ON ? { label: t("ui.pasteAtMenu"), title: t("ui.labPasteAtHelp"), disabled: !song || picking, run: () => openPasteAt() } : undefined),
    // 원곡 파일 여러 개에서 구간을 골라 .wav 하나로 구워 원곡으로 쓴다 (곡은 바꾸지 않는다)
    "lab.referenceCut": () => ({ label: t("ui.referenceCutMenu"), title: t("ui.labReferenceCutHelp"), disabled: !song || loadingReference, run: () => openReferenceCut() }),
    "lab.instrumentKey": () => ({ label: t("ui.instrumentKey") + "…", title: t("ui.instrumentKeyHelp"), disabled: !song, run: () => openInstrumentKey() }),
    "lab.ensemble": () => ({ label: t("ui.labEnsemble") + "…", title: t("ui.labEnsembleHelp"), disabled: !song, run: () => (ensembleOpen = true) }),
    "lab.duoPlay": duoItem,
    "lab.midiOut": () => (labs.on ? { label: t("ui.midiOut") + "…", title: t("ui.labMidiOutHelp"), checked: midiOut.ready, run: () => (midiOutOpen = true) } : undefined),
    "lab.tapEntry": () => ({ label: t("ui.tapEntry") + "…", title: t("ui.tapEntryHelp"), checked: tapEntry.open, disabled: !song, run: () => void toggleTapEntry() }),
    "lab.recordAgain": () => ({ label: t("ui.recordTakesAgain"), title: t("ui.recordTakesAgainHelp"), hint: keyOf("record.again"), disabled: !takeGroup || !(tapEntry.open || midiKeys.status), run: () => run("record.again") }),
    "lab.recordPrev": () => ({ label: t("ui.recordTakesPrev"), hint: keyOf("record.takePrev"), disabled: !takeGroup, run: () => run("record.takePrev") }),
    "lab.recordNext": () => ({ label: t("ui.recordTakesNext"), hint: keyOf("record.takeNext"), disabled: !takeGroup, run: () => run("record.takeNext") }),
    "lab.recordBase": () => ({ label: t("ui.recordTakesToBase"), hint: keyOf("record.takeBase"), disabled: !takeGroup, run: () => run("record.takeBase") }),
    "lab.recordBars": () => ({ label: t("ui.recordTakesByBar") + "…", title: t("ui.recordTakesByBarHelp"), disabled: !takeGroup, run: () => (takeBarsOpen = true) }),
    "lab.recordDone": () => ({ label: t("ui.recordTakesClose"), title: t("ui.recordTakesCloseHelp"), hint: keyOf("record.takesDone"), disabled: !takeGroup, run: () => run("record.takesDone") }),
    "lab.loopBars": () => ({ label: t("ui.loopBars"), title: t("ui.loopBarsHelp"), hint: keyOf("play.loopBars"), disabled: !song, run: () => run("play.loopBars") }),
    "lab.share": () => ({ label: t("ui.share") + "…", title: t("ui.shareHelp"), disabled: !song, run: openShare }),
    "file.driveSave": () => (DRIVE_ON ? { label: t("ui.driveSave"), title: t("ui.labDriveHelp"), disabled: !song, run: () => (driveOpen = { mode: "save" }) } : undefined),
    "file.driveOpen": () => (DRIVE_ON ? { label: t("ui.driveOpen") + "…", title: t("ui.labDriveHelp"), disabled: picking, run: () => (driveOpen = { mode: "open" }) } : undefined),
    "file.driveAuto": () => (driveAutoShown() ? { label: t("ui.labDriveAuto"), title: t("ui.driveAutoHelp"), checked: driveAutoPrefs.on, run: () => switchDriveAuto(!driveAutoPrefs.on) } : undefined),
    "file.driveSync": () => (driveAuto && driveAuto.state.at !== "none" ? { label: t("ui.driveSyncNow"), title: t("ui.labDriveAutoHelp"), run: () => driveAuto?.now() } : undefined),
    "file.saveStems": () => ({ label: t("ui.labStemWav") + "…", title: stemsBlocked() ?? t("ui.labStemWavHelp"), hint: keyOf("file.saveStems"), disabled: !song || stemsBlocked() !== undefined, run: () => void openStems() }),
    // 곡 스냅샷·템플릿 (정식으로 올리면 파일 메뉴로 옮긴다)
    "file.versionSave": () => ({ label: t("ui.versionSaveMenu") + "…", title: t("ui.labVersionsHelp"), disabled: !song, run: () => (versionsOpen = true) }),
    "file.versionOverlayOff": () =>
      versionOverlay !== undefined ? { label: t("ui.versionOverlayOff"), title: t("ui.versionOverlayHelp"), run: () => (versionOverlay = undefined) } : undefined,
    "song.sectionCopy": () => ({ label: t("ui.sectionCopy") + "…", title: t("ui.labSectionCopyHelp"), disabled: !song, run: () => openSectionCopy() }),
    "view.markerList": () => ({ label: t("ui.markerList"), title: t("ui.labMarkerListHelp"), checked: markerListOpen, disabled: !song, run: () => (markerListOpen = !markerListOpen) }),
    "song.goToBar": () => ({ label: t("ui.goToBar") + "…", title: t("ui.labMarkerListHelp"), hint: keyOf("play.goToBar"), disabled: !song, run: goToBarPrompt }),
    "view.modelBand": () => (exampleOpen?.model ? { label: t("ui.modelBand"), title: t("ui.modelBandHelp"), checked: modelBandShown, disabled: !bandModel, run: () => (modelBandShut = !modelBandShut) } : undefined),
    "file.versionList": () => ({ label: t("ui.versionsTitle") + (snapshots.length > 0 ? ` (${snapshots.length})` : "") + "…", title: t("ui.labVersionsHelp"), disabled: !song, run: () => (versionsOpen = true) }),
    "file.templateNew": () => ({ label: t("ui.templateNewMenu") + "…", title: t("ui.labTemplatesHelp"), disabled: picking, run: () => openTemplates("song") }),
    "file.templateTrack": () => ({ label: t("ui.templateTrackMenu") + "…", title: t("ui.labTemplatesHelp"), disabled: !song || picking, run: () => openTemplates("track") }),
    "file.musicXmlImport": () => ({ label: t("ui.musicXmlImport") + "…", title: t("ui.musicXmlImportHelp"), disabled: picking, run: () => musicXmlInput.click() }),
    "file.musicXmlExport": () => ({ label: t("ui.musicXmlExport"), title: t("ui.musicXmlExportHelp"), disabled: !song, run: () => saveMusicXml() }),
    "lab.barLines": () => ({ label: t("ui.barLines") + "…", title: t("ui.barLinesHelp"), disabled: !song, run: () => (barLinesOpen = {}) }),
    "lab.transcribe": () => ({ label: t("ui.labTranscribe") + "…", title: t(scriptorOn() ? "ui.labTranscribeHelpScriptor" : "ui.labTranscribeHelp"), disabled: picking, run: () => openTranscribe() }),
    // 원곡의 반복 구간만 받아 적어 지금 곡의 같은 자리에 넣는다. 오선보는 반복 구간을 그리지 않으므로 마디를 적으려면 위 창의 "받아 적을 곳"을 쓴다
    "lab.transcribeLoop": () => ({ label: t("ui.transcribeLoop") + "…", title: transcribeLoopBlocked() ?? t("ui.transcribeLoopHelp"), disabled: !song || transcribeLoopBlocked() !== undefined, run: () => openTranscribe(true) }),
    "view.staff": () => ({ label: t("ui.staffView"), title: t("ui.staffTabHelp"), checked: viewMode === "staff", run: () => showView("staff") }),
    "view.staffPane": () => ({ label: t("ui.labStaff"), title: t("ui.labStaffHelp"), checked: staffOn, disabled: !song || viewMode === "staff", run: toggleStaff }),
    "view.memoPanel": () => ({ label: t("ui.memoPanel"), title: t("ui.labMemoHelp"), checked: memoPanelOpen, disabled: !song, run: () => (memoPanelOpen = !memoPanelOpen) }),
    "song.memoAdd": () => ({ label: t("ui.memoAdd") + "…", title: t("ui.memoAddHelp"), hint: keyOf("event.memo"), disabled: !song, run: openMemoAdd }),
    "view.memoRow": () => ({ label: t("ui.memoRow"), title: t("ui.memoRowHelp"), checked: memoRowPref, run: () => (memoRowPref = !memoRowPref) }),
    // PC 마비노기 게임 바꾸기는 PC_GAME_ON일 때만 (베타 판에서만 보인다)
    "view.minimap": () => ({ label: t("ui.labMinimap"), title: t("ui.labMinimapHelp"), hint: keyOf("view.minimap"), checked: minimapOn(viewportWidth / remPx), disabled: rollRecording, run: switchMinimap }),
    "lab.chordRow": () => ({ label: t("ui.labChordRow"), title: t("ui.labChordRowHelp"), hint: keyOf("view.chordRow"), checked: chordRowOn(), disabled: rollRecording, run: switchChordRow }),
    "lab.noteSymbols": () => ({ label: t("ui.labNoteSymbols"), title: t("ui.labNoteSymbolsHelp"), hint: keyOf("view.noteSymbols"), checked: noteSymbolsOn(), disabled: rollRecording, run: switchNoteSymbols }),
    "lab.drumStaff": () => ({ label: t("ui.labDrumStaff"), title: t("ui.labDrumStaffHelp"), hint: keyOf("view.drumStaff"), checked: drumStaffOn(), disabled: rollRecording, run: switchDrumStaff }),
    "lab.drumNames": () => ({ label: t("ui.labDrumNames"), title: t("ui.labDrumNamesHelp"), hint: keyOf("view.drumNames"), checked: drumNamesOn(), disabled: rollRecording, run: switchDrumNames }),
    "lab.drumNamesShort": () => ({ label: t("ui.labDrumNamesShort"), title: t("ui.labDrumNamesShortHelp"), checked: drumNamesPref.short, disabled: rollRecording || !drumNamesOn(), run: () => setDrumNamesShort(!drumNamesPref.short) }),
    "lab.printLine": () => printBreakItem("printLine"),
    "lab.printPage": () => printBreakItem("printPage"),
    "lab.printClear": () => printBreakItem("printClear"),
    "lab.nameNext": () => notationItem("nameNext"),
    "lab.namePrev": () => notationItem("namePrev"),
    "lab.nameAuto": () => notationItem("nameAuto"),
    "lab.ottavaUp": () => notationItem("ottavaUp"),
    "lab.ottavaDown": () => notationItem("ottavaDown"),
    "lab.ottavaOff": () => notationItem("ottavaOff"),
    "lab.keyNames": () => ({ label: t("ui.labKeyNames"), title: t("ui.labKeyNamesHelp"), hint: keyOf("view.keyNames"), checked: keyNamesOn(), disabled: rollRecording, run: switchKeyNames }),
    "lab.oneStaff": () => ({ label: t("ui.partOneStaff"), title: t("ui.partOneStaffHelp"), hint: keyOf("view.oneStaff"), checked: partPrefs.oneStaff, disabled: rollRecording, run: () => switchPartPref("oneStaff") }),
    "lab.sounding": () => ({ label: t("ui.partSounding"), title: t("ui.partSoundingHelp"), hint: keyOf("view.sounding"), checked: partPrefs.sounding, disabled: rollRecording, run: () => switchPartPref("sounding") }),
    "lab.musicXmlSymbols": () => ({ label: t("ui.musicXmlSymbols"), title: t("ui.musicXmlSymbolsHelp"), disabled: !song, run: () => saveMusicXml(true) }),
    "lab.game": () => (PC_GAME_ON
      ? Object.values(PROFILES).map((p) => ({
          label: t(`ui.profileName.${p.id}` as MessageKey),
          title: t("ui.labGameProfileHelp"),
          checked: profile.id === p.id,
          disabled: !song || profile.id === p.id,
          run: () => switchGame(p.id),
        }))
      : undefined),
    "lab.gameMove": () => (PC_GAME_ON ? { label: t("ui.gameMove") + "…", title: t("ui.labGameMoveHelp"), disabled: !song, run: () => openGameMoveHere() } : undefined),
    "lab.importGame": () => (PC_GAME_ON
      ? Object.values(PROFILES).map((p) => ({
          label: t(`ui.profileName.${p.id}` as MessageKey),
          title: t("ui.menuImportGameHelp"),
          checked: newSongProfile().id === p.id,
          run: () => setImportGame(p.id),
        }))
      : undefined),
  };
  /** 하위 메뉴 줄 이름 (게임 묶음은 풀이를 같이 단다) */
  function menuGroupHead(group: MenuGroupId): { label: string; title?: string } {
    const label = t(GROUP_LABELS[group]);
    if (group === "lab.game") return { label, title: t("ui.labGameProfileHelp") };
    if (group === "lab.importGame") return { label, title: t("ui.menuImportGameHelp") };
    return { label };
  }
  const menuOf = (menu: keyof typeof MENU_LAYOUT): MenuItem[] => buildMenu(MENU_LAYOUT[menu], (slot) => menuSlots[slot](), menuGroupHead);
  const fileMenu: MenuItem[] = $derived(menuOf("file"));
  const editMenu: MenuItem[] = $derived(menuOf("edit"));
  const songMenu: MenuItem[] = $derived(menuOf("song"));
  const viewMenu: MenuItem[] = $derived(menuOf("view"));
  const toolsMenu: MenuItem[] = $derived(menuOf("tools"));
  const labsMenu: MenuItem[] = $derived(menuOf("labs"));

  /** 위 띠 ? 메뉴: 가이드북, 단축키, 이번 업데이트 내역, BiNote 정보 (업데이트 확인은 BiNote 정보 창에서) */
  const helpMenu: MenuItem[] = $derived([
    // 명령 찾기: 키보드가 없는 아이패드·폰에서도 찾을 수 있게 ? 메뉴 맨 위에도 둔다
    { label: t("ui.commandFind") + "…", hint: keyOf("view.commandFind"), run: openCommandFind },
    { separator: true },
    { label: t("ui.helpGuide"), hint: keyOf("help.guide"), run: () => window.open(guideUrl(i18n.locale), "_blank", "noopener") },
    // 처음이라면·예제 곡: 첫 화면 카드를 닫았거나 곡이 열려 있어도 여기서 다시 연다 (명령 찾기에도 나온다)
    { label: t("ui.firstStepsTitle") + "…", run: reopenFirstSteps },
    { label: t("ui.examplesMenu"), items: EXAMPLES.map((ex) => ({ label: t(ex.title), title: t(ex.about), run: () => void openExample(ex.id) })) },
    { label: t("ui.keymap") + "…", hint: keyOf("view.keymap"), run: () => (showKeymap = true) },
    { separator: true },
    { label: t("ui.currentNotes") + "…", run: () => (releaseNotes = "current") },
    { label: t("ui.aboutTitle") + "…", run: () => (about = true) },
  ]);


  /**
   * 커서(없으면 처음)부터 재생. 반복 구간이 있으면 그 시작부터 끝까지를 끊김 없이 되풀이한다.
   * 예비박을 켰으면 멈춰 있다가 시작할 때만 한 마디 세고 시작한다 (재생 중에 자리를 옮기면 바로 이어 간다)
   */
  async function play() {
    if (song) guideCount("play.start");
    if (song) await playback.play(song, cursor, loop, playRate, undefined, { countIn: playPrefs.countIn && !playback.playing });
  }
  // 실험실 원곡 음높이 지키기: 탭 템포 줄이 열려 있는 동안은 박 자리가 샘플 단위로 맞는 테이프 방식으로 쉰다
  const keepPitchOn = $derived(labs.on && playPrefs.keepPitch);
  $effect(() => engine.setReferenceTone(keepPitchOn && !tapOpen, pitchShift(labs.on && !tapOpen ? referencePitch : NO_PITCH)));
  engine.onstretchfail = () => flash(t("ui.keepPitchFailed"));
  /** 재생 버튼 옆 속도 표시. 원곡이 있고 음높이 지키기를 켰으면 원곡이 어떻게 들리는지도 적는다 (폰은 자리가 없어 속도만) */
  const speedText = $derived.by(() => {
    const speed = `${Math.round(playRate * 100)}%`;
    if (!keepPitchOn || !reference || folded.has("phone")) return speed;
    return t(tapOpen ? "ui.keepPitchTape" : "ui.keepPitchOn", { speed });
  });
  // 메트로놈 설정을 재생에 넣는다 (재생 중에 켜고 끄면 바로 듣는다)
  $effect(() => playback.setMetronome(playPrefs.metronome));
  /** 재생 단추 옆 메뉴: 메트로놈·예비박·재생 속도 */
  const playOptionsMenu: MenuItem[] = $derived([
    { label: t("ui.playMetronome"), title: t("ui.playMetronomeHelp"), hint: keyOf("play.metronome"), checked: playPrefs.metronome, run: () => setPlayMetronome(!playPrefs.metronome) },
    { label: t("ui.playCountIn"), title: t("ui.playCountInHelp"), checked: playPrefs.countIn, run: () => setPlayCountIn(!playPrefs.countIn) },
    {
      label: t("ui.playSpeed"),
      title: tapOpen ? t("ui.playSpeedTap") : t(keepPitchOn ? "ui.playSpeedHelpKeep" : "ui.playSpeedHelp"),
      disabled: tapOpen,
      items: PLAY_SPEEDS.map((v) => ({ label: `${Math.round(v * 100)}%`, checked: playPrefs.speed === v, run: () => changePlaySpeed(v) })),
    },
    ...(labs.on
      ? [{ label: t("ui.keepPitch"), note: tapOpen ? t("ui.keepPitchTap") : t("ui.keepPitchNote"), checked: playPrefs.keepPitch, run: () => setKeepPitch(!playPrefs.keepPitch) }]
      : []),
  ]);

  /** 접힌 위 메뉴 단추에 담는 맨 위 메뉴들 */
  const foldedTops = $derived([
    { label: t("ui.menuFile"), items: fileMenu, guide: "menu.file" },
    { label: t("ui.menuEdit"), items: editMenu, guide: "menu.edit" },
    { label: t("ui.menuSong"), items: songMenu, guide: "menu.song" },
    { label: t("ui.menuView"), items: viewMenu, guide: "menu.view" },
    { label: t("ui.menuTools"), items: toolsMenu, guide: "menu.tools" },
    ...(labs.on ? [{ label: t("ui.menuLabs"), items: labsMenu, guide: "menu.labs" }] : []),
    // 폰 폭: 재생 선택(메트로놈·예비박·속도). 1단계에서 옮겨 온 템포 표시·전체 음량은 위 띠 마크업에서 extra로 붙인다
    // 폰 폭은 위 띠에서 빠진 처음으로·반복 구간 켜기/끄기·반복 구간 긋기도 여기서 누른다 (1.0은 위 띠를 옆으로 밀어 눌렀다)
    ...(folded.has("phone") ? [{ label: t("ui.play"), items: playPhoneMenu(), guide: "menu.play" }] : []),
    { label: t("ui.helpTitle"), items: helpMenu },
  ]);
  const foldedTail: MenuItem[] = $derived([
    // 폰 폭: 위 띠에 자리가 없으면 MML로 내보내기 주 단추가 메뉴 안으로 들어온다
    ...(folded.has("phone") && !phoneExport ? [{ label: t("ui.outputMenu"), title: t("ui.exportMmlHelp"), hint: keyOf("file.exportMml"), disabled: !song, run: openOutput }] : []),
    { label: t("ui.settings") + "…", hint: keyOf("view.settings"), run: () => (settings = { section: "packs" }) },
  ]);

  // 명령 찾기 (commandFind, Ctrl+K): 지금 메뉴를 그대로 펼쳐 이름으로 찾는다 (commandFind.ts). 실행은 메뉴를 누른 것과 같은 함수
  let commandFindOpen = $state(false);
  function openCommandFind() {
    commandFindOpen = true;
  }
  /**
   * 다른 트랙 진하기 (설계_고른트랙_시인성 6장). 보기 ⋯ 메뉴는 지금 보기 값만 바꾸고, 맨 아래 "모든 보기에 같이…"는 설정 → 화면 그 자리를 연다.
   * 명령 찾기에는 지금 보기 셋 + 모든 보기 셋
   */
  function setOtherTone(tone: OtherTone, view?: ToneView) {
    setAppearance({ ...appearance, otherTracks: withOtherTone(appearance.otherTracks, tone, view) });
  }
  const otherTracksMenu: MenuSub = $derived({
    label: t("ui.otherTracks"),
    title: t("ui.otherTracksHelp"),
    items: [
      ...OTHER_TONES.map((tone) => ({ label: t(`ui.otherTracks.${tone}`), checked: appearance.otherTracks[viewMode] === tone, run: () => setOtherTone(tone, viewMode) })),
      { separator: true } as const,
      { label: t("ui.otherTracksAllViews") + "…", run: () => (settings = { section: "display", other: true }) },
    ],
  });
  /** 명령 찾기용: "다른 트랙 진하기 (모든 보기)" */
  const otherTracksAllMenu: MenuSub = $derived({
    label: t("ui.otherTracksAllViewsCmd"),
    items: OTHER_TONES.map((tone) => ({ label: t(`ui.otherTracks.${tone}`), checked: sharedOtherTone(appearance.otherTracks) === tone, run: () => setOtherTone(tone) })),
  });

  /** 명령 찾기용: "밝은 화면 바탕" 흰색·연회색·회색·짙은 회색 (설정 → 화면과 같은 값) */
  const lightBgMenu: MenuSub = $derived({
    label: t("ui.lightBg"),
    items: LIGHT_BACKGROUNDS.map((bg) => ({ label: t(`ui.lightBg.${bg}`), title: t("ui.lightBgHelp"), checked: appearance.lightBackground === bg, run: () => setAppearance({ ...appearance, lightBackground: bg }) })),
  });

  /** 명령 찾기용: 선택한 트랙의 "악기와 소리" 창 (메뉴 항목은 없고, 보이는 악기 버튼이 있으면 그 옆에 붙인다) */
  const instrumentCommand: MenuItem = $derived({
    label: t("ui.pickCommand"),
    title: t("ui.trackInstrumentHelp"),
    disabled: !activeTrackId,
    run: () => {
      if (!activeTrackId) return;
      const button = [...document.querySelectorAll(".bottom-head .inst-button, .editor-head .inst-button")].find((el) => el.getClientRects().length > 0);
      instrumentPick = { target: { kind: "track", id: activeTrackId }, anchor: button?.getBoundingClientRect() };
    },
  });

  /** 명령 찾기용: 설정 → 저장의 설정 파일 단추 (메뉴 항목은 없다) */
  const settingsFileMenu: MenuItem[] = $derived([
    { label: t("ui.settingsExport") + "…", title: t("ui.settingsExportIntro"), run: () => settingsFile?.openExport() },
    { label: t("ui.settingsImport") + "…", title: t("ui.settingsImportHelp"), run: () => settingsFile?.pickFile() },
    { label: t("ui.settingsReset") + "…", title: t("ui.settingsResetBody"), run: () => void settingsFile?.reset() },
    ...(hasSettingsBackup ? [{ label: t("ui.settingsRestore") + "…", title: t("ui.settingsRestoreBody"), run: () => void settingsFile?.restore() }] : []),
  ]);
  /** 명령 찾기용: 전체 백업 (메뉴 항목은 없다. 설정 → 저장과 지난 작업 목록 아래에도 있다) */
  const backupMenu: MenuItem[] = $derived([
    { label: t("ui.backupSaveCommand") + "…", title: t("ui.backupIntro"), run: () => void backup?.openSave() },
    { label: t("ui.backupOpen") + "…", title: t("ui.backupOpenHelp"), run: () => void backup?.openList() },
  ]);

  /** 명령 찾기용: 가로 롤의 건반 방향과 휠 방향 (설정 → 화면과 같은 값) */
  const rollHabitMenus: MenuSub[] = $derived([
    {
      label: t("ui.rollKeySide"),
      items: ROLL_HABITS.map((h) => ({ label: t(KEY_SIDE_LABEL[h]), title: t("ui.rollKeySideHelp"), checked: rollHabit.keys === h, run: () => setRollKeySide(h) })),
    },
    {
      label: t("ui.rollWheel"),
      items: ROLL_HABITS.map((h) => ({ label: t(WHEEL_LABEL[h]), title: t("ui.rollWheelHelp"), checked: rollHabit.wheel === h, run: () => setRollWheel(h) })),
    },
  ]);

  /** 명령 찾기용: 원곡 줄의 소리 지도 버튼 (원곡이 없으면 흐리게) */
  const soundMapMenu: MenuItem[] = $derived([{ label: t("ui.soundMap"), title: t("ui.soundMapHelp"), checked: soundMapOn && !!reference, disabled: !reference, run: toggleSoundMap }]);

  /** 명령 찾기 목록. 창이 열려 있을 때만 만든다 (메뉴가 바뀌면 열린 창 목록도 따라 바뀐다) */
  const commandEntries: CommandEntry[] = $derived.by(() => {
    if (!commandFindOpen) return [];
    return menuCommands(
      [
        { label: t("ui.menuFile"), items: fileMenu },
        { label: t("ui.menuEdit"), items: editMenu },
        { label: t("ui.menuSong"), items: songMenu },
        { label: t("ui.menuView"), items: viewMenu },
        { label: t("ui.menuTools"), items: toolsMenu },
        ...(labs.on ? [{ label: t("ui.menuLabs"), items: labsMenu }] : []),
        { label: t("ui.playOptions"), items: playOptionsMenu },
        ...(labs.on ? [{ label: t("ui.reference"), items: soundMapMenu }] : []),
        // ? 메뉴에서 명령 찾기 자신은 뺀다
        { label: t("ui.helpTitle"), items: helpMenu.filter((it) => !("run" in it) || it.run !== openCommandFind) },
        { label: "", items: foldedTail },
        { label: t("ui.settings"), items: settingsFileMenu },
        { label: "", items: [instrumentCommand] },
        { label: "", items: [...toolMenu, ...listenMenu, ...searchMenu] },
        ...(labs.on ? [{ label: "", items: [{ label: t("ui.staffRepitch"), title: t("ui.staffRepitchHelp"), hint: keyOf("staff.repitch"), disabled: !song, run: () => void run("staff.repitch") }] }] : []),
        { label: t("ui.settings"), items: backupMenu },
        { label: "", items: [otherTracksMenu, otherTracksAllMenu] },
        { label: "", items: [...(appearance.palette === "modern" ? [lightBgMenu] : []), ...rollHabitMenus] },
      ],
      { locale: i18n.locale, reason: song ? undefined : t("ui.commandFindNoSong") },
    );
  });
  function runCommandEntry(entry: CommandEntry) {
    // 먼저 닫고 바로 실행한다: 파일 고르기 창처럼 누른 그 이벤트 안에서만 열리는 것도 열리게
    commandFindOpen = false;
    finderRuns++;
    flushAllEditors();
    entry.run();
  }

  function stop() {
    playAfterBasic = undefined;
    playback.stop();
  }

  /**
   * 처음으로: 자리를 지우고 멈춘다 (다시 재생하면 곡 처음부터). 세 보기 모두 곡 처음을 보여 준다:
   * 커서가 없으면 마디 넣기·빼기가 곡 처음에서 하므로, 넣은 마디가 눈에 보이게
   */
  function toStart() {
    cursor = undefined;
    stop();
    roll?.reveal(0);
    staff?.revealPlace(rat(0));
    // 자리가 없으면 타브 커서 칸도 없다 (자리 하나). 화면만 곡 처음으로
    tab?.showSongStart();
  }

  /** 반복 구간 끄기·켜기. 끄면 구간을 기억해 두었다가 다시 켠다 */
  let loopStash = $state<readonly [number, number] | undefined>(undefined);
  /** 폰 폭 메뉴의 재생: 위 띠에서 빠진 재생 단추 + 재생 선택 */
  function playPhoneMenu(): MenuItem[] {
    return [
      { label: t("ui.toStart"), disabled: !song, run: toStart },
      { label: t("ui.loopToggle"), title: t("ui.loopToggleHelp"), hint: keyOf("play.loopToggle"), checked: !!loop, disabled: !loop && !loopStash, run: toggleLoop },
      { label: t("ui.loopDraw"), title: t("ui.loopDrawHelp"), checked: loopDraw, disabled: !song, run: () => (loopDraw = !loopDraw) },
      ...playOptionsMenu,
    ];
  }

  function toggleLoop() {
    if (loop) {
      loopStash = loop;
      loop = undefined;
    } else if (loopStash) {
      loop = loopStash;
    }
  }

  /** 명령 찾기용: 지금 트랙 음소거·솔로, 반복 구간 켜기·끄기 (버튼으로만 있고 메뉴에는 없다) */
  const listenMenu: MenuItem[] = $derived([
    { label: t("cmd.track.mute"), hint: keyOf("track.mute"), checked: !!activeTrack?.mute, disabled: !activeTrack, run: () => void run("track.mute") },
    { label: t("cmd.track.solo"), hint: keyOf("track.solo"), checked: !!activeTrack?.solo, disabled: !activeTrack, run: () => void run("track.solo") },
    { label: t("ui.loopToggle"), title: t("ui.loopToggleHelp"), hint: keyOf("play.loopToggle"), checked: !!loop, disabled: !loop && !loopStash, run: toggleLoop },
  ]);
  /** 명령 찾기용: MML 편집기의 찾기와 바꾸기 (메뉴에는 없다) */
  const searchMenu: MenuItem[] = $derived([
    { label: t("cmd.edit.find"), hint: keyOf("edit.find"), disabled: !song, run: () => void run("edit.find") },
    { label: t("cmd.edit.replace"), hint: keyOf("edit.replace"), disabled: !song, run: () => void run("edit.replace") },
  ]);

  /** 파일을 저장한다. 저장 창에서 고른 파일에 쓰지 못해 다운로드로 저장했으면 알린다 */
  async function store(bytes: SaveData, name: string, mime?: string): Promise<SavedFile> {
    // 이름 없는 새 악보는 폴더의 같은 이름 파일을 덮어쓰지 않고 새 이름을 고른다
    const fresh = !fileName || nameUnsure;
    const saved = await saveFile(bytes, name, { fresh, ...(mime ? { mime } : {}) });
    report(saved, name, fresh);
    return saved;
  }

  /** 저장 결과 알림: 다운로드로 물러남·다시 저장·새 이름 */
  function report(saved: SavedFile, name: string, fresh: boolean) {
    if (saved.outcome === "rescued") error = t("ui.saveRescued", { name });
    if (saved.outcome === "retry") error = t("ui.saveRetry");
    if (saved.outcome === "full") error = t("ui.saveFolderFull", { name });
    if (saved.name && renamedInFolder(saved, name, fresh)) flash(t("ui.saveNewName", { name: saved.name }));
  }

  /** 이름 없는 새 악보를 폴더에 저장하며 같은 이름을 피해 새 이름을 골랐는지 (저장 창에서 사용자가 고친 이름은 아니다) */
  function renamedInFolder(saved: SavedFile, name: string, fresh: boolean): boolean {
    return fresh && !saved.file && !!saved.name && saved.name !== name;
  }

  function baseName(): string {
    return saveBaseName(fileName);
  }

  function save3mle(encoding: "cp949" | "utf-8" = "cp949", asIs = false) {
    if (!song) return;
    const result = encode3mle(song, { encoding });
    if (!asIs && fileGate(result.diagnostics, undefined, ".mml", () => save3mle(encoding, true))) return;
    warnSnapshotsNotKept();
    void store(result.bytes, `${baseName()}.mml`);
    notices = result.diagnostics;
    losses = undefined;
    offerUtf8 = result.unencodable.length > 0;
  }

  async function saveWav() {
    if (!song || wavProgress !== undefined || stems.busy) return;
    if (!(await allowMidiFile()) || !song || wavProgress !== undefined || stems.busy) return;
    const name = `${baseName()}.wav`;
    // 사운드팩 바이트를 읽는 동안에도 작업 중으로 보여 다시 누르지 못하게 한다
    const token = ++wavToken;
    wavProgress = 0;
    wavReady = undefined;
    let prepared: Awaited<ReturnType<typeof engine.wavRequest>>;
    try {
      prepared = await engine.wavRequest($state.snapshot(song) as Song);
    } catch (e) {
      // 사운드팩 파일을 못 읽었다 등: 작업 중 표시를 풀고 까닭과 함께 알린다
      if (token !== wavToken) return;
      wavProgress = undefined;
      error = failedWith("wav", t("ui.wavFailed"), errorText(e));
      return;
    }
    // 준비하는 사이 취소했다
    if (token !== wavToken) return;
    if (!prepared) {
      wavProgress = undefined;
      error = t("ui.wavNeedPack");
      return;
    }
    error = "";
    const result = await wavRunner.run(prepared.request, (p) => {
      if (token === wavToken) wavProgress = p;
    });
    // 취소했으면 (wavToken이 바뀌었으면) 아무것도 하지 않는다
    if (token !== wavToken) return;
    wavProgress = undefined;
    if (!result) {
      error = failedWith("wav", t("ui.wavFailed"), wavRunner.lastError);
      return;
    }
    // 저장 창은 누른 직후에만 뜨고, 고른 파일을 먼저 비운다. 그래서 다 만든 뒤 저장 단추를 눌러 고르고 곧바로 쓴다
    if (asksSaveDialog()) wavReady = { bytes: new Uint8Array(result.wav), name };
    else void store(new Uint8Array(result.wav), name);
    const missing = [...new Set(prepared.unresolved.map((u) => instrumentLabel({ canonical: u.instrument, program: u.program })))];
    if (missing.length > 0) error = t("ui.wavUnresolved", { list: missing.join(", ") });
    // 듣기 소리로 그린 트랙이 있으면 알린다 (게임 소리와 다름)
    else if (prepared.voiced) flash(t("ui.listenVoiceWav"));
    // 기본 소리로 그린 트랙이 있으면 알린다 (게임 소리와 다름)
    else if (prepared.request.patches.some((p) => engine.registry.isBasic(p.packId))) flash(t("ui.basicSoundWav"));
  }
  /**
   * 원곡 다듬기 창의 "지금 곡 굽기" (1.1.0-beta.6, 설계 9-5): 지금 곡(소리 내는 트랙, 끄기·솔로 그대로)을 WAV 저장과 같은 길로 구워
   * 파일로 돌려준다. 저장하지 않는다. 구운 것은 그때의 사진이라 이름에 구운 시각을 붙인다. 트랙별 볼륨·듣기 소리는 넣지 않는다 (게임 층)
   */
  async function bakeSongForCut(): Promise<File | string> {
    if (!song) return t("ui.cutFailed");
    if (wavProgress !== undefined || stems.busy) return t("ui.cutBakeSongWavBusy");
    bakingSong = true;
    try {
      return await bakeSong(song);
    } finally {
      bakingSong = false;
    }
  }
  async function bakeSong(song: Song): Promise<File | string> {
    const token = ++wavToken;
    let prepared: Awaited<ReturnType<typeof engine.wavRequest>>;
    try {
      prepared = await engine.wavRequest($state.snapshot(song) as Song, { gameSound: true });
    } catch (e) {
      return `${t("ui.wavFailed")} ${errorText(e)}`;
    }
    if (token !== wavToken) return t("ui.cutFailed");
    if (!prepared) return t("ui.wavNeedPack");
    const result = await wavRunner.run(prepared.request, () => {});
    if (token !== wavToken) return t("ui.cutFailed");
    if (!result) return `${t("ui.wavFailed")} ${wavRunner.lastError ?? ""}`.trim();
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
    return new File([result.wav], `${baseName()}-${t("ui.cutBakedTag")}-${hhmm}.wav`, { type: "audio/wav", lastModified: now.getTime() });
  }
  /** 저장 창이 떠 있는 동안 저장 단추를 다시 누르지 못하게 한다 */
  let wavSaving = $state(false);
  function saveReadyWav() {
    const ready = wavReady;
    if (!ready || wavSaving) return;
    wavSaving = true;
    void store(ready.bytes, ready.name)
      .then(({ outcome }) => {
        // 저장 창을 닫았으면 다시 누를 수 있게 남겨 둔다
        if (outcome !== "cancelled" && outcome !== "retry" && outcome !== "full" && wavReady === ready) wavReady = undefined;
      })
      .finally(() => (wavSaving = false));
  }
  function cancelWav() {
    wavToken++;
    wavProgress = undefined;
    wavRunner.cancel();
  }

  // ---- 트랙별 WAV 저장: 창·트랙 메뉴·믹서 탭이 같은 길을 쓴다. 굽기와 저장 차례는 stemExport.svelte.ts ----
  /** 지금 할 수 없는 까닭 */
  function stemsBlocked(): string | undefined {
    if (packs.length === 0) return t("ui.wavNeedPack");
    return wavProgress !== undefined || bakingSong || stems.busy ? t("ui.stemBusy") : undefined;
  }
  function openStems(): boolean {
    if (!song || stemsBlocked() !== undefined) return false;
    stemOpen = true;
    return true;
  }
  function stemLabels(s: Song): StemLabels {
    return {
      base: baseName(),
      instrument: (id) => {
        const track = s.tracks.find((tr) => tr.id === id);
        return track ? instrumentLabel(trackInstrument(s, track)) : "";
      },
      score: (n) => t("ui.scoreN", { n }),
      mix: t("ui.stemFileMix"),
    };
  }
  /**
   * 굽기를 시작한다. 폴더를 고르지 않고 닫았으면 false.
   * 폴더를 쓸 수 없으면 압축 파일로 바꾸는데, 압축 파일로는 너무 크면(zipFits가 거짓) 굽지 않고 "folder"를 돌려준다
   */
  async function startStems(units: readonly StemUnit[], loudest: boolean, zipFits: boolean): Promise<boolean | "folder"> {
    if (!song || units.length === 0 || stemsBlocked() !== undefined) return false;
    if (!(await allowMidiFile(new Set(units.flatMap((u) => u.trackIds)))) || !song || stemsBlocked() !== undefined) return false;
    // 구울 것은 누른 이때 정한다 (폴더를 고르는 동안이나 굽는 동안 곡이 바뀌어도 그대로)
    const prepared = engine.prepareStems($state.snapshot(song) as Song, units.map((u) => u.trackIds));
    const folderName = t("ui.stemFileFolder", { name: safeNamePart(baseName(), 60) });
    const folder = units.length > 1 ? await makeFilesFolder(folderName) : undefined;
    if (folder === "cancelled" || stemsBlocked() !== undefined) return false;
    if (!folder && !zipFits) return "folder";
    error = "";
    stemReady = undefined;
    void stems.start({ prepared, names: units.map((u) => u.name), loudest, folder, zipName: `${folderName}.zip` });
    return true;
  }
  function stemTrackBlocked(trackId: string): string | undefined {
    if (!song || !song.tracks.find((tr) => tr.id === trackId)?.notes.length) return t("ui.stemEmpty");
    return stemsBlocked();
  }
  function saveStemTrack(trackId: string) {
    if (!song) return;
    const info = engine.stemTracks(song);
    if (!canStem(song, trackId, info)) {
      error = t("ui.stemNoSoundHelp");
      return;
    }
    if (stemTooBig(info.get(trackId)!.seconds, 1, false)) {
      error = t("ui.stemTooLong", { minutes: Math.floor(referenceCutLimits().resultSeconds / 60) });
      return;
    }
    void startStems(planStems(song, groups, { picked: new Set([trackId]), by: "track", mix: false }, stemLabels(song)), false, true);
  }
  function stemsEnded(end: StemEnd) {
    if (end.kind === "folder") flash(t("ui.stemSavedFolder", { folder: end.folder, count: end.count }));
    else if (end.kind === "file") {
      // 저장 창·공유 창은 누른 직후에만 뜬다 (WAV 저장과 같다)
      stemReady = end.file;
      if (!needsTapToSave()) saveReadyStems();
    } else {
      const kept = end.saved > 0 ? t("ui.stemKept", { count: end.saved }) : "";
      if (end.kind === "cancelled") flash(kept);
      else {
        const message = end.reason === "write" ? t("ui.stemWriteFailed") : failedWith("stem", t("ui.stemFailed"), end.reason);
        error = kept ? `${message} ${kept}` : message;
      }
    }
  }
  let stemSaving = $state(false);
  function saveReadyStems() {
    const ready = stemReady;
    if (!ready || stemSaving) return;
    stemSaving = true;
    void store(ready.data, ready.name, ready.mime)
      .then(({ outcome }) => {
        if (outcome !== "cancelled" && outcome !== "retry" && outcome !== "full" && stemReady === ready) stemReady = undefined;
      })
      .finally(() => (stemSaving = false));
  }

  // 롤 녹화: 지금 보는 피아노롤(또는 타브) 영역만 재생하면서 영상 파일로 찍는다 (rollRecord.ts).
  // PC Chrome/Edge 먼저. 아이패드·아이폰(WebKit)은 beta.9부터 시험으로 보인다: 720p까지, 10분까지 (touchRecordTrial)
  let rollRecordOpen = $state(false);
  let rollRecordPhase = $state.raw<RollRecordPhase>({ kind: "setup" });
  let rollRecordError = $state<string | undefined>(undefined);
  /** 다 찍은 파일 (저장 단추를 누를 때까지 메모리에만 둔다. 작업 저장에는 넣지 않는다) */
  let rollRecordFile: { blob: Blob; name: string } | undefined;
  /** 지금 녹화 (세대 번호로 늦게 끝난 앞 녹화를 버린다) */
  let rollRecordRun: { token: number; recorder: RollRecorder; audio: MediaStream | undefined; bars: readonly [number, number] | undefined; frame: number; note?: string; wake?: { release(): Promise<void> } } | undefined;
  let rollRecordToken = 0;
  /** 녹화 중인지 (타브 보기는 편집 표시를 빼고 그린다) */
  const rollRecording = $derived(rollRecordPhase.kind === "starting" || rollRecordPhase.kind === "recording");

  /**
   * 녹화 창 "마디 고르기"에 마지막으로 적은 마디 (이 작업에서, 앱을 연 동안만. 파일에는 저장하지 않는다).
   * 롤의 반복 구간과는 따로다: 여기 적은 마디로 반복 구간을 바꾸지 않는다
   */
  let rollRecordBarsMemo: { readonly work: string; readonly bars: readonly [number, number] } | undefined;
  /** 창을 열 때 정한 마디 칸 처음 값 */
  let rollRecordBarsStart = $state.raw<readonly [number, number]>([1, 1]);

  /** 마디 칸 처음 값: 같은 작업에서 적은 마디, 없으면 반복 구간 마디, 없으면 재생선(멈춰 있으면 커서) 마디부터 곡 끝 마디까지 */
  function rollRecordBarsDefault(s: Song): readonly [number, number] {
    const range = songBars(s);
    if (!range) return [1, 1];
    const clamp = (bar: number) => Math.min(range.max, Math.max(range.min, bar));
    const memo = rollRecordBarsMemo?.work === workId ? rollRecordBarsMemo.bars : undefined;
    if (memo) return [clamp(memo[0]), clamp(memo[1])];
    const fromLoop = loop ? recordSpan(s, loop)?.bars : undefined;
    if (fromLoop) return [clamp(fromLoop[0]), clamp(fromLoop[1])];
    const at = playhead ?? cursor ?? 0;
    return [clamp(barAt(s.timeSig, asRat(Math.max(0, at)))), range.max];
  }

  function openRollRecord() {
    if (!song || (viewMode !== "roll" && viewMode !== "tab")) return;
    rollRecordBarsStart = rollRecordBarsDefault(song);
    rollRecordPhase = { kind: "setup" };
    rollRecordError = undefined;
    rollRecordFile = undefined;
    rollRecordOpen = true;
    void loadSceneImage();
  }

  // 녹화 꾸미기 (recordScene.ts): 배경 이미지는 이 기기(backdropStore)에만, 곡의 화면 상태에는 이름과 손잡이 값만.
  // 새 곡의 처음 손잡이 값은 마지막에 쓴 값 (이 브라우저에 기억)
  const SCENE_KEY = "mmlce.rollRecord.scene";
  let sceneLastLook = $state.raw<SceneLook>(loadStored(SCENE_KEY, (raw) => parseSceneLook(parseJson(raw), DEFAULT_LOOK)));
  /** 푼 배경 이미지 (이 곡·이 작업 것) */
  let sceneImage = $state.raw<{ readonly name: string; readonly bitmap: ImageBitmap } | undefined>(undefined);
  let sceneBusy = $state(false);
  let sceneNote = $state<string | undefined>(undefined);
  /** 늦게 끝난 이미지 읽기를 버리는 번호 (곡을 바꾸거나 새로 고르면 늘어난다) */
  let sceneToken = 0;
  const sceneLook = $derived(recordScene ? parseSceneLook(recordScene) : sceneLastLook);

  function dropSceneImage() {
    sceneToken++;
    sceneImage?.bitmap.close();
    sceneImage = undefined;
    sceneBusy = false;
    sceneNote = undefined;
  }

  /**
   * 녹화 창을 열 때: 이 작업의 이미지(없으면 곡에 적힌 이름과 같은 이미지)를 이 기기에서 찾아 푼다.
   * 곡에 이름이 아직 안 적혔어도(꾸미기만 바꾸면 자동 보존이 다시 적지 않는다) 이 작업 id로 넣어 둔 이미지는 찾는다
   */
  async function loadSceneImage() {
    const name = recordScene?.name;
    if (sceneImage && (name === undefined || sceneImage.name === name)) return;
    const token = ++sceneToken;
    sceneBusy = true;
    const record = await getBackdrop(workId, name);
    const bitmap = record ? await createImageBitmap(record.blob).catch(() => undefined) : undefined;
    if (token !== sceneToken) return bitmap?.close();
    sceneBusy = false;
    if (!record || !bitmap) return;
    sceneImage = { name: record.name, bitmap };
    if (recordScene?.name !== record.name) recordScene = sceneFit(sceneLook, record.name);
  }

  const SCENE_PROBLEM: Record<BackdropProblem, "ui.sceneBadType" | "ui.sceneTooBig" | "ui.sceneTooManyPixels" | "ui.sceneDecodeFailed"> = {
    type: "ui.sceneBadType",
    bytes: "ui.sceneTooBig",
    pixels: "ui.sceneTooManyPixels",
    decode: "ui.sceneDecodeFailed",
  };

  /** 이미지를 고른다: 줄인 사본을 만들어 이 기기에 넣고 쓴다 (원본은 기억하지 않는다) */
  async function pickSceneImage(file: File) {
    if (rollRecording) return;
    const token = ++sceneToken;
    sceneBusy = true;
    sceneNote = undefined;
    const ready = await prepareBackdrop(file);
    if (token !== sceneToken) return;
    if ("problem" in ready) {
      sceneBusy = false;
      sceneNote = t(SCENE_PROBLEM[ready.problem]);
      return;
    }
    const bitmap = await createImageBitmap(ready.blob).catch(() => undefined);
    if (token !== sceneToken) return bitmap?.close();
    if (!bitmap) {
      sceneBusy = false;
      sceneNote = t("ui.sceneDecodeFailed");
      return;
    }
    sceneImage?.bitmap.close();
    sceneImage = { name: file.name, bitmap };
    sceneBusy = false;
    recordScene = sceneFit(sceneLook, file.name);
    const kept = await putBackdrop(workId, file.name, ready.blob);
    if (!kept && token === sceneToken) sceneNote = t("ui.sceneNotKept");
  }

  function clearSceneImage() {
    if (rollRecording) return;
    dropSceneImage();
    recordScene = sceneFit(sceneLook, undefined);
    void dropBackdrop(workId);
  }

  function setSceneLook(look: SceneLook) {
    recordScene = sceneFit(look, recordScene?.name);
    sceneLastLook = look;
    saveStored(SCENE_KEY, JSON.stringify(sceneFit(look, undefined)));
  }

  /**
   * 녹화에 쓸 꾸미기 (피아노롤): 고른 배경 이미지(배경 영상이 열려 있으면 공급자가 영상을 쓴다)와 시각화.
   * demo면 시각화는 소리 대신 정해 둔 높이 0.6 · 위치 73%로 멈춘 한 장 (미리 보기)
   */
  function sceneForRecord(demo = false): { image?: SceneImage; viz?: SceneVizInput } | undefined {
    if (viewMode !== "roll") return undefined;
    const look = sceneLook;
    const image: SceneImage | undefined = sceneImage ? { bitmap: sceneImage.bitmap, look } : undefined;
    const viz: SceneVizInput | undefined =
      look.viz === "off"
        ? undefined
        : { style: look.viz, strength: look.vizStrength, place: look.vizPlace, color: look.vizColor, opacity: look.vizOpacity, peak: () => engine.capturePeak(), ...(demo ? { demo: { level: 0.6, position: 0.73 } } : {}) };
    return image || viz ? { ...(image ? { image } : {}), ...(viz ? { viz } : {}) } : undefined;
  }

  /**
   * 꾸미기를 롤에도 보이기 (실험실, 처음 꺼짐): 편집 화면 피아노롤에 배경 이미지와 시각화를 깐다.
   * 시각화는 스피커로 가는 소리의 크기를 읽는다(engine.monitorPeak). 끄면 분석 노드도 끊는다
   */
  const rollStage = $derived.by<{ image?: SceneImage; viz?: SceneVizInput } | undefined>(() => {
    const look = sceneLook;
    if (viewMode !== "roll" || !look.onRoll) return undefined;
    const image: SceneImage | undefined = sceneImage ? { bitmap: sceneImage.bitmap, look } : undefined;
    const viz: SceneVizInput | undefined =
      look.viz === "off" ? undefined : { style: look.viz, strength: look.vizStrength, place: look.vizPlace, color: look.vizColor, opacity: look.vizOpacity, peak: () => engine.monitorPeak() };
    return image || viz ? { ...(image ? { image } : {}), ...(viz ? { viz } : {}) } : undefined;
  });
  $effect(() => {
    if (!rollStage?.viz) engine.stopMonitor();
  });
  // 롤에도 보이기를 켠 곡은 녹화 창을 열지 않아도 이 작업의 이미지를 찾아 푼다 (작업·곡에 적힌 이름이 바뀔 때만 다시 찾는다)
  $effect(() => {
    if (viewMode !== "roll" || !sceneLook.onRoll) return;
    void workId;
    void recordScene?.name;
    untrack(() => void loadSceneImage());
  });

  const rollRecordScene = $derived<RollRecordScene | undefined>(
    { look: sceneLook, image: sceneImage?.name, missing: sceneImage ? undefined : recordScene?.name, busy: sceneBusy, note: sceneNote },
  );

  /** 녹화 창 미리 보기 한 장: 고른 크기 비율로 긴 변 320, 재생선은 녹화 구간 처음, 움직임 없이 */
  function drawScenePreview(canvas: HTMLCanvasElement, sizeId: RollRecordSettings["size"], marks: RecordMarks) {
    const scene = sceneForRecord(true);
    if (!scene || !roll) return;
    const size = recordSize(sizeId);
    const k = 320 / Math.max(size.width, size.height);
    const width = Math.round(size.width * k);
    const height = Math.round(size.height * k);
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext("2d");
    if (!g) return;
    const span = song ? (recordSpan(song, loop) ?? recordSpan(song, undefined)) : undefined;
    roll.recordSource({ ...scene, marks }).draw(g, width, height, span?.from ?? 0, false, { progress: 0, cover: 0, clock: span?.fromSeconds ?? 0, position: 0.73 });
  }

  function rollRecordBarsText(from: number, to: number): string {
    return t("ui.rollRecordBars", { from, to });
  }

  async function startRollRecord(settings: RollRecordSettings) {
    if (!song || rollRecording || sceneBusy || !(await allowMidiFile())) return;
    const s = song;
    // 꾸미기 이미지를 준비하는 동안은 시작하지 않는다 (준비 전 상태로 공급자를 만들면 고른 이미지가 빠지거나 닫힌 그림을 쥔다)
    if (!s || rollRecording || sceneBusy) return;
    rollRecordError = undefined;
    const scene = sceneForRecord();
    const source = viewMode === "roll" ? roll?.recordSource({ ...scene, marks: settings.marks }) : viewMode === "tab" ? tab?.recordSource() : undefined;
    const span = settings.range === "bars" ? barsSpan(s, settings.bars) : recordSpan(s, settings.range === "loop" ? loop : undefined);
    if (settings.range === "bars") rollRecordBarsMemo = { work: workId, bars: settings.bars };
    const format = pickRecordFormat((m) => MediaRecorder.isTypeSupported(m));
    if (!source || !span || !format) {
      rollRecordError = !format ? t("ui.rollRecordUnsupported") : !span ? t("ui.rollRecordEmpty") : t("ui.rollRecordNoView");
      return;
    }
    // 아이패드·아이폰 시험 녹화는 10분까지 (영상 조각을 기기 메모리에 모은다)
    if (touchRecordTrial() && recordSeconds(span, settings.lead ? RECORD_LEAD : 0) > TOUCH_RECORD_MAX_SECONDS) {
      rollRecordError = t("ui.rollRecordTouchTooLong", { minutes: TOUCH_RECORD_MAX_SECONDS / 60 });
      return;
    }
    const token = ++rollRecordToken;
    rollRecordPhase = { kind: "starting" };
    // 듣기 소리로 들리는 트랙이 있으면 들리는 소리대로 녹화한다: 게임 소리와 다름을 알린다
    if (voicedIds.size > 0) flash(t("ui.listenVoiceRecord"));
    // 녹화는 늘 1배속, 반복 없이 구간을 한 번, 메트로놈 없이 (재생 설정은 건드리지 않는다)
    playback.stop();
    // 준비 동안도 화면은 녹화 구간 처음 (타브 복사가 첫 장에 편집 표시·다른 자리를 담지 않게)
    recordAt = span.fromSeconds;
    flushSync();
    let recorder: RollRecorder;
    let audio: MediaStream | undefined;
    try {
      // 시험 기록이 있으면 소리 크기도 적는다 (원곡 줄여 끄기 확인)
      audio = await engine.captureAudio(settings.reference, { analyse: !!scene?.viz || !!rollRecordTrace });
      // 그사이 그만두거나 새로 시작했으면 이 녹화가 받은 갈래만 끊는다
      if (token !== rollRecordToken) return audio && engine.releaseCapture(audio);
      recorder = new RollRecorder(recordSize(settings.size), format, source);
      // 꾸미기가 있으면 첫 장(앞머리)은 다 덮인 바탕에서 시작한다
      recorder.start(audio, span.from, scene ? { progress: 0, cover: scene.image ? 1 : 0, clock: span.fromSeconds, position: 0 } : undefined);
      // 재생 준비(소리 지점 준비·시계 확인, 몇 초 걸릴 수 있다) 동안은 멈춰 둔다. 첫 장만 들어가고 재생이 시작되면 잇는다
      recorder.pause();
    } catch (e) {
      if (token !== rollRecordToken) return audio && engine.releaseCapture(audio);
      engine.releaseCapture(audio);
      recordAt = undefined;
      rollRecordPhase = { kind: "setup" };
      rollRecordError = t("ui.rollRecordFailed", { reason: errorText(e) });
      return;
    }
    const run: NonNullable<typeof rollRecordRun> = { token, recorder, audio, bars: span.bars, frame: 0 };
    rollRecordRun = run;
    if (format.ext === "webm") run.note = t("ui.rollRecordWebm");
    // 화면이 꺼지지 않게 (지원하지 않으면 그냥 둔다)
    void (navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock
      ?.request("screen")
      .then((lock) => (rollRecordRun === run ? (run.wake = lock) : void lock.release().catch(() => {})))
      .catch(() => {});
    engine.oncapturelost = () => void finishRollRecord("audio");
    // 구간 끝 뒤 음은 재생 일정에 넣지 않는다 (미리 예약되어 녹화에 새어 들지 않게)
    // "앞에 1초 여유"는 재생 시작을 늦춰 둔다: 그동안 녹화 시계가 구간 처음보다 앞이라 첫 장면이 소리 없이 찍힌다 (recordPhase의 lead)
    const started = await playback.play(songUntil(s, span.end), span.from, undefined, 1, undefined, { noClicks: true, noMidi: true, ...(settings.lead ? { silentLead: RECORD_LEAD } : {}) });
    if (token !== rollRecordToken) return;
    if (!started || engine.captureSeconds() === undefined) {
      cancelRollRecord();
      rollRecordError = t("ui.rollRecordNoSound");
      return;
    }
    // 구간이 곡 가운데서 끝나면 녹음 쪽 원곡만 구간 끝까지 줄여 끈다 (듣는 소리·곡 자료는 그대로)
    if (fadesReference(s, span, settings.reference)) engine.fadeCaptureReference(span.toSeconds, RECORD_REFERENCE_FADE);
    recorder.resume();
    rollRecordPhase = { kind: "recording", progress: 0, bytes: 0 };
    // 녹화 시계 하나 (녹음 갈래를 지나는 소리의 곡 시각). 재생기와 무관하게 꼬리 끝까지 흐른다. 벽시계는 멈춤 감시에만 쓴다
    const stall = new StallWatch();
    const step = () => {
      if (rollRecordRun !== run) return;
      // 1) 시계 읽기
      const now = engine.captureSeconds();
      if (now === undefined) return void finishRollRecord("audio");
      if (stall.stalled(now, performance.now())) return void finishRollRecord("audio");
      const phase = recordPhase(now, span);
      if (phase.kind === "end") return void finishRollRecord("done");
      // 2) 화면 재생 위치를 녹화 시계 값으로 → 3) 화면 그리기를 마친 뒤 → 4) 녹화 캔버스에 (타브는 방금 그린 화면을 복사한다)
      recordAt = phase.seconds;
      flushSync();
      // 꾸미기의 다가가기·나타남·어두워짐도 같은 녹화 시계 값으로 센다
      const frame = scene ? { progress: phase.progress, cover: scene.image ? sceneCover(now, span) : 0, clock: now, position: bodyPosition(now, span) } : undefined;
      recorder.draw(phase.kind === "tail" ? span.to : secondsToWhole(s.tempo, phase.seconds), phase.kind === "tail", frame);
      rollRecordTrace?.push({ clock: now, phase: phase.kind, head: playhead, canvas: recorder.canvas, peak: engine.capturePeak() });
      rollRecordPhase = { kind: "recording", progress: phase.progress, bytes: recorder.bytes };
      run.frame = requestAnimationFrame(step);
    };
    run.frame = requestAnimationFrame(step);
  }

  /**
   * 시험용 녹화 기록 (e2e가 window.__rollRecordTrace에 배열을 넣어 두었을 때만): 프레임마다 시계 값·구간·화면 재생 위치·녹화 캔버스.
   * 보통은 undefined라 아무것도 하지 않는다
   */
  const rollRecordTrace = (globalThis as { __rollRecordTrace?: { clock: number; phase: string; head: number | undefined; canvas: HTMLCanvasElement; peak: number | null }[] }).__rollRecordTrace;

  /** 녹화를 끝내고 파일을 남긴다. reason: 다 찍음, 멈춤(그때까지), 탭 숨김·오디오 끊김(그때까지 + 까닭) */
  async function finishRollRecord(reason: "done" | "stop" | "hidden" | "audio") {
    const run = rollRecordRun;
    if (!run) return;
    rollRecordRun = undefined;
    cancelAnimationFrame(run.frame);
    engine.oncapturelost = undefined;
    recordAt = undefined;
    playback.stop();
    void run.wake?.release().catch(() => {});
    let blob: Blob | undefined;
    try {
      blob = await run.recorder.stop();
    } catch (e) {
      if (run.token === rollRecordToken) rollRecordError = t("ui.rollRecordFailed", { reason: errorText(e) });
    }
    // 끝내는 동안 버리고 새 녹화를 시작했을 수 있다: 이 녹화의 갈래만 끊는다
    if (run.audio) engine.releaseCapture(run.audio);
    if (run.token !== rollRecordToken) return;
    if (!blob || blob.size === 0 || !song) {
      rollRecordPhase = { kind: "setup" };
      rollRecordError ??= t("ui.rollRecordEmptyFile");
      return;
    }
    const name = recordFileName(baseName(), run.recorder.format.ext, run.bars, rollRecordBarsText);
    rollRecordFile = { blob, name };
    const why = reason === "hidden" ? t("ui.rollRecordHidden") : reason === "audio" ? t("ui.rollRecordAudioLost") : undefined;
    rollRecordPhase = { kind: "done", name, bytes: blob.size, note: [why, run.note].filter(Boolean).join(" ") || undefined, saving: false };
  }
  /** 녹화를 버린다 (그만두기·창 닫기) */
  function cancelRollRecord() {
    rollRecordToken++;
    const run = rollRecordRun;
    rollRecordRun = undefined;
    engine.oncapturelost = undefined;
    recordAt = undefined;
    if (run) {
      cancelAnimationFrame(run.frame);
      run.recorder.cancel();
      void run.wake?.release().catch(() => {});
      playback.stop();
    }
    if (!run) engine.releaseCapture();
    else if (run.audio) engine.releaseCapture(run.audio);
    rollRecordPhase = { kind: "setup" };
  }

  function closeRollRecord() {
    if (rollRecording) cancelRollRecord();
    rollRecordFile = undefined;
    rollRecordOpen = false;
  }

  async function saveRollRecord() {
    const file = rollRecordFile;
    const phase = rollRecordPhase;
    if (!file || phase.kind !== "done" || phase.saving) return;
    rollRecordPhase = { ...phase, saving: true };
    try {
      // 영상 Blob을 그대로 넘긴다: 바이트로 옮기며 기다리면 누른 지 오래되어 폰에서 저장 창·공유 창이 뜨지 않는다
      const saved = await store(file.blob, file.name, file.blob.type || undefined);
      // 저장 창 없이 다운로드로 저장했으면(폰 등) 어디로 갔는지 알린다
      if (saved.outcome === "downloaded") flash(t("ui.rollRecordDownloaded", { name: file.name }));
      // 저장 창을 닫았으면 다시 누를 수 있게 남긴다
      if (saved.outcome !== "cancelled" && saved.outcome !== "retry" && saved.outcome !== "full" && rollRecordFile === file) closeRollRecord();
    } finally {
      if (rollRecordPhase.kind === "done") rollRecordPhase = { ...rollRecordPhase, saving: false };
    }
  }

  // 녹화 중 탭을 숨기거나 창을 내리면 그림이 멈춘다: 그때까지를 남기고 알린다
  $effect(() => {
    const onvis = () => {
      if (document.visibilityState === "hidden" && rollRecordRun) void finishRollRecord("hidden");
    };
    document.addEventListener("visibilitychange", onvis);
    return () => document.removeEventListener("visibilitychange", onvis);
  });

  function saveMidi() {
    if (!song) return;
    // 번호로만 적힌 추가 팩 악기는 재생처럼 올린 팩에서 찾은 실제 악기의 GM 번호로 낸다
    warnSnapshotsNotKept();
    const { smf, losses: lost } = songToSmfReport(song, 480, profile.volume.max, "gm", { canonicalOf: engine.canonicalOf });
    void store(writeSmf(smf), `${baseName()}.mid`);
    // 그대로 옮기지 못한 것(접은 높이, 채널이 모자라 나누지 못한 겹침, 1틱으로 늘린 음)은 공통 손실 목록으로 자리와 함께 알린다
    notices = [];
    losses = lost.length > 0 ? { title: t("ui.lossMidiExport"), items: lost } : undefined;
    offerUtf8 = false;
  }

  function saveMmi() {
    if (!song) return;
    // 권장 설정으로 바로 저장하게 해 두었으면 창 없이 자동 묶기·모든 트랙으로
    if (mmiPrefs.exportQuick) writeMmiFile({});
    else mmiExportOpen = true;
  }

  function writeMmiFile(options: WriteMmiOptions, asIs = false) {
    if (!song) return;
    // 마비꼬 틱 셈으로 쓰기 (저장 창의 선택지, 이 브라우저에 기억). 곡은 바뀌지 않는다
    const result = writeMmi(song, { ...options, ticks: mmiPrefs.exportTicks });
    if (!asIs && fileGate(result.diagnostics, options.layout ? options.layout.flatMap((e) => (e.song === undefined ? e.parts : [...e.parts, e.song])) : options.trackIds, ".mmi", () => writeMmiFile(options, true))) return;
    warnSnapshotsNotKept();
    void store(new TextEncoder().encode(result.text), `${baseName()}.mmi`);
    notices = result.diagnostics;
    losses = undefined;
    offerUtf8 = false;
  }

  /**
   * 고른 음의 v를 음마다 delta만큼 (차이를 지킨다). Alt+↑/↓, Alt+휠(롤), 도구 줄·살펴보기 칸 −/+ 가 함께 쓰는 길 하나.
   * 볼륨 일괄 조정 창의 "올리고 내리기"와 같은 셈(changeVolumes shift): & 사슬은 첫 음부터 함께, 여러 트랙이어도 실행 취소 한 칸.
   * 끝(GameProfile.volume)은 음마다 따로 멈추고, 멈춘 음이 있으면 짧게 알린다. 잠근 트랙이 끼면 바꾸지 않고 알린다
   */
  function nudgeVolume(delta: number) {
    if (!history || !song || delta === 0) return;
    const targets = volumeTargets("selection");
    if (targets.length === 0 || !targets.every(({ track }) => editable(track.id))) return;
    const change: VolumeChange = { kind: "shift", by: delta };
    let clamped = 0;
    const changes = targets.flatMap(({ track, notes, picked }) => {
      const r = changeVolumes(notes, change, profile, picked);
      clamped += r.clamped;
      return r.notes.some((n, i) => n !== notes[i]) ? [{ trackId: track.id, notes: r.notes }] : [];
    });
    if (changes.length > 0) commit(setTracksNotes(changes, t("ui.volumeShift")));
    if (clamped > 0) {
      const { min, max } = profile.volume;
      flash(t(delta > 0 ? "ui.volumeShiftClampedUp" : "ui.volumeShiftClampedDown", { count: clamped, edge: delta > 0 ? max : min }));
    }
  }

  function volumeStepTracks(scope: VolumeStepScope, trackId: string): readonly Track[] {
    if (!song) return [];
    if (scope === "song") return song.tracks;
    const ids = scope === "score" ? (groups.find((g) => g.trackIds.includes(trackId))?.trackIds ?? [trackId]) : scope === "instrument" ? sameInstrumentIds(song, trackId) : scope === "together" ? (togetherIds ?? [trackId]) : [trackId];
    return song.tracks.filter((tr) => ids.includes(tr.id));
  }
  /** 마지막 끝값 알림. 상태줄에 떠 있는 동안 곡·악보 볼륨 창에도 보인다 */
  let volumeNote = $state("");
  const VOLUME_STEP_LABEL = { track: "ui.trackVolumeStep", score: "ui.scoreVolumeStep", instrument: "ui.instrumentVolumeStep", song: "ui.songVolumeStep", together: "ui.togetherVolumeStep" } as const;
  /**
   * 범위(트랙, 악보, 같은 악기, 곡 전체) 모든 음의 v를 ±by. 고른 음과 상관없고 고른 음을 풀지 않는다. 잠근 트랙이 끼면 바꾸지 않고 알린다.
   * bars가 있으면 그 마디에서 시작하는 소리만 (볼륨 일괄 조정의 "선택 마디만"과 같은 volumeTargetsIn)
   */
  function stepTrackVolume(scope: VolumeStepScope, trackId: string, by: number, bars?: BarRange): VolumeStepOutcome | undefined {
    const inBars = bars && volumeTargetsIn(volumeStepTracks(scope, trackId), [bars]);
    const tracks = inBars ? inBars.map((x) => x.track) : volumeStepTracks(scope, trackId);
    if (tracks.length === 0) return undefined;
    const locked = lockedNames(tracks.map((tr) => tr.id));
    if (locked) {
      flash(scope === "track" ? t("ui.trackLockedFlash") : t("ui.volumeStepLocked", { names: locked }));
      return undefined;
    }
    const { changes, clamped, edge } = planVolumeStep(tracks, by, profile, inBars && new Map(inBars.map((x) => [x.track.id, x.picked])));
    if (changes.length > 0 && !commit(setTracksNotes(changes, t(bars ? "ui.barsVolumeStep" : VOLUME_STEP_LABEL[scope])))) return undefined;
    if (clamped > 0) flash((volumeNote = t(by > 0 ? "ui.volumeShiftClampedUp" : "ui.volumeShiftClampedDown", { count: clamped, edge })));
    else if (compactNote === volumeNote) flash("");
    return { clamped, edge };
  }
  const volumeStepper: VolumeStepper = {
    tracks: volumeStepTracks,
    lockedNames: (scope, trackId) => lockedNames(volumeStepTracks(scope, trackId).map((tr) => tr.id)),
    quietest: () => quietestVolume(profile),
    span: (scope, trackId) => tracksVolumeSpan(volumeStepTracks(scope, trackId), joinsPitches(profile)),
    step: (scope, trackId, by) => stepTrackVolume(scope, trackId, by),
  };
  // 선택한 마디 = 반복 구간이 걸친 마디. 숫자 둘로 나눠 두어, 구간이 같은 마디 안에서만 바뀌면 다시 세지 않는다
  const loopFirstBar = $derived(song && loop ? barsOfRange(song.timeSig, ...loopRat()!)[0] : undefined);
  const loopLastBar = $derived(song && loop ? barsOfRange(song.timeSig, ...loopRat()!)[1] : undefined);
  const selectedBars = $derived<BarRange | undefined>(loopFirstBar === undefined || loopLastBar === undefined ? undefined : [loopFirstBar, loopLastBar]);
  /** 선택한 마디의 −/+. 화면에 있을 때만 세고, 재생 중에는 다시 세지 않는다 */
  const barVolumeStepper: BarVolumeStepper = {
    tracks: barStepTracks,
    lockedNames: (scope, trackId) => lockedNames(barStepTracks(scope, trackId).map((tr) => tr.id)),
    quietest: () => quietestVolume(profile),
    span: (scope, trackId) => barStepSounds(scope, trackId).span,
    count: (scope, trackId) => barStepSounds(scope, trackId).count,
    step: (scope, trackId, by) => (selectedBars ? stepTrackVolume(scope, trackId, by, selectedBars) : undefined),
  };
  function barStepSounds(scope: VolumeStepScope, trackId: string) {
    return tracksBarSounds(volumeStepTracks(scope, trackId), song?.timeSig ?? [], selectedBars ?? [0, -1], joinsPitches(profile));
  }
  function barStepTracks(scope: VolumeStepScope, trackId: string): readonly Track[] {
    const range = selectedBars;
    if (!song || !range) return [];
    const timeSig = song.timeSig;
    return volumeStepTracks(scope, trackId).filter((tr) => barSounds(tr.notes, timeSig, range, joinsPitches(profile)).count > 0);
  }
  /** 단축키·메뉴로 ±1: 범위 글이 화면에 없을 수 있어 바뀐 범위를 짧게 알린다 */
  function nudgeScopeVolume(scope: VolumeStepScope, trackId: string, name: string, by: number, stepper: VolumeStepper = volumeStepper) {
    const spanNow = () => stepper.span(scope, trackId);
    const before = spanNow();
    if (!stepper.lockedNames(scope, trackId) && (!before || before[1] < quietestVolume(profile))) {
      flash(t(scope === "track" && stepper === volumeStepper ? "ui.trackVolumeNone" : "ui.volumeStepNone"));
      return;
    }
    const r = stepper.step(scope, trackId, by);
    if (r && r.clamped === 0) flash(`${name}: ${volumeSpanText(before)} → ${volumeSpanText(spanNow())}`);
  }
  /** 악보 명령이 바꿀 악보: 왼쪽 목록에서 고른 악보, 없으면 편집 중인 트랙이 든 악보 */
  const shownGroup = $derived(scopeGroup(groups, paneScope?.scope) ?? groups.find((g) => activeTrackId !== undefined && g.trackIds.includes(activeTrackId)));
  /** 선택한 마디의 −/+ 가 바꿀 트랙: 왼쪽 목록에서 고른 곡 전체나 악보, 없으면 편집 중인 트랙 */
  const barTarget = $derived.by((): BarTarget | undefined => (shownScope ? barTargetOf(scopeGroup(groups, shownScope)) : activeTrackId ? trackTarget(activeTrackId) : undefined));
  /** 편집 중인 트랙, 함께 선택한 트랙이 있으면 그것까지 */
  function trackTarget(id: string): BarTarget {
    return togetherIds ? { scope: "together", trackId: id, name: t("ui.laneTracks", { n: togetherIds.length }) } : { scope: "track", trackId: id, name: trackLabel(id) };
  }
  function barTargetOf(group: ReturnType<typeof scopeGroup>): BarTarget | undefined {
    const trackId = group?.trackIds[0] ?? song?.tracks[0]?.id;
    return trackId === undefined ? undefined : group ? { scope: "score", trackId, name: t("ui.scoreN", { n: group.number }) } : { scope: "song", trackId, name: t("ui.scopeSong") };
  }

  function selectTrack(step: number) {
    if (!song || song.tracks.length === 0) return;
    const i = song.tracks.findIndex((tr) => tr.id === activeTrackId);
    const next = Math.min(song.tracks.length - 1, Math.max(0, i + step));
    activeTrackId = song.tracks[next]!.id;
  }

  /** 명령 실행. 할 일이 없었으면 false (키를 브라우저에 그대로 넘긴다). 주제가 떠 있으면 한 일을 센다 (키·메뉴·단추 모두, 걸음의 ui.commands) */
  function run(command: CommandId): boolean {
    stallLog.action(command);
    const ok = runCommand(command);
    if (ok && guideRun) guideCount(command);
    return ok;
  }
  function runCommand(command: CommandId): boolean {
    if (!speedPickAllows(speedStep, command)) return false;
    // 오선보(보기 전용)는 고른 음 편집·붙여넣기 등을 받지 않는다. 규칙은 viewRules 한 곳
    if (!viewAllows(viewMode, command)) {
      // 키는 먹는다 (Ctrl+A·Ctrl+D 등이 브라우저로 넘어가 화면 글을 고르거나 책갈피 창이 뜨지 않게)
      flash(t("ui.staffNoEdit"));
      return true;
    }
    if (command === "grid.double" || command === "grid.half") {
      // 더 바꿀 수 없으면(1/1의 ×2 등) 그대로 두고 키는 먹는다
      division = stepGrid(division, command === "grid.double" ? "double" : "half", gridLimit) ?? division;
      return true;
    }
    if (command.startsWith("grid.")) {
      // 게임이 받지 못하는 칸(모바일 곡의 1/128 등)은 고르지 않고 키만 먹는다
      const next = Number(command.slice(5));
      if (isGridDivision(next, gridLimit)) division = next;
      return true;
    }
    switch (command) {
      case "file.open":
        void openScoreFile();
        return true;
      case "file.save3mle":
        save3mle();
        return true;
      case "file.saveMmi":
        saveMmi();
        return true;
      case "file.saveProject":
        saveProject();
        return true;
      case "file.saveProjectAs":
        saveProject(true);
        return true;
      case "file.exportMml":
        // 곡이 없어도 키는 먹는다 (Ctrl+Shift+C가 브라우저의 요소 검사로 넘어가지 않게)
        openOutput();
        return true;
      // 실험실을 끄면 키를 그대로 넘긴다
      case "file.saveStems":
        return openStems();
      case "edit.undo":
        undo();
        return true;
      case "edit.redo":
        redo();
        return true;
      case "note.tie":
        return editor?.tieSelected() ?? false;
      case "note.split": {
        // 피아노롤·오선보는 편집 커서 자리, 타브는 타브 커서 자리에서 자른다
        if (viewMode === "tab") return tab?.splitAt() ?? false;
        const at = editCursor();
        return at !== undefined && (editor?.splitAt(at) ?? false);
      }
      case "tempo.tap":
        return tap();
      case "record.toggle":
      case "record.again":
      case "record.takePrev":
      case "record.takeNext":
      case "record.takeBase":
      case "record.takesDone":
        return takeCommand(command);
      case "play.loopBars":
        return loopBars();
      case "play.loopToggle":
        // 구간이 없으면 할 일이 없지만 키는 먹는다
        toggleLoop();
        return true;
      case "play.metronome":
        setPlayMetronome(!playPrefs.metronome);
        flash(t(playPrefs.metronome ? "ui.playMetronomeOn" : "ui.playMetronomeOff"));
        return true;
      case "track.mute":
      case "track.solo": {
        const track = song?.tracks.find((tr) => tr.id === activeTrackId);
        if (!track) return false;
        updateTrack(track.id, command === "track.mute" ? { mute: !track.mute } : { solo: !track.solo });
        return true;
      }
      case "tool.pen":
      case "tool.select":
      case "tool.eraser":
      case "tool.split":
        // 피아노롤에서만. 타브와 오선보는 도구 구성이 다르다
        if (viewMode !== "roll") return false;
        rollTool = command.slice(5) as ToolCommand;
        return true;
      case "event.memo":
        return openMemoAdd();
      case "event.printLine":
      case "event.printPage":
      case "event.printClear":
        return song ? putPrintBreak(placeOrStart(placeForCommand()), PRINT_BREAK_KIND[command.slice(6) as PrintBreakItem]) : false;
      case "bar.insert":
      case "bar.delete":
        // 커서가 없으면 곡 처음에서 (editBar)
        if (!song) return false;
        editBar(command === "bar.insert" ? "insert" : "delete");
        return true;
      case "event.tempo":
      case "event.marker":
        // 타브에서도 된다 (마커는 타브에 그리지 않고 피아노롤 이벤트 줄에서만 보인다)
        if (!song) return false;
        openEventAtCursor(command === "event.tempo" ? "tempo" : "marker");
        return true;
      case "event.cutMarker":
        return toggleCutHere();
      case "note.glue":
        return lengthEditor?.glueSelected() ?? false;
      case "staff.repitch":
        // 피아노롤·타브에서는 실험실을 켰을 때만 (끄면 키를 그대로 넘긴다)
        if (viewMode !== "staff" && labs.on && song) {
          toggleRepitchHere();
          return true;
        }
        if (viewMode !== "staff" || !staff) return false;
        staff.toggleRepitch();
        return true;
      case "staff.input":
        // 오선보 탭에서만: 음 넣기 켜기·끄기
        if (viewMode !== "staff" || !staff) return false;
        staff.toggleEntry();
        return true;
      case "note.delete":
        if (pickedEvent && viewMode === "roll" && showEvents) return deletePicked();
        if (wideEditor()?.deleteTracks(t("ui.deleteNotes"))) return true;
        return editor?.editSelected(() => null, "음 지우기") ?? false;
      case "note.octaveUp":
        return shiftOctave(12, "옥타브 올리기");
      case "note.octaveDown":
        return shiftOctave(-12, "옥타브 내리기");
      case "note.volumeUp":
        nudgeVolume(1);
        return true;
      case "note.volumeDown":
        nudgeVolume(-1);
        return true;
      case "play.toggle":
        if (playing) pause();
        else if (song) playOrOffer();
        return true;
      case "play.start":
        if (song) playOrOffer();
        return true;
      case "play.fromEditCursor":
        // 자리가 하나라 편집 커서가 곧 재생 자리다. 저장해 둔 단축키가 깨지지 않게 이름은 남기고 "재생"과 같은 일을 한다
        if (song) playOrOffer();
        return true;
      case "play.stop":
        if (!playing && !playQueued) return false;
        stop();
        return true;
      // ── 바이노트 단축키 v2 (기존 두 키 설정에서는 키 없이 명령만) ──
      case "edit.escape":
        return escapeLayer();
      case "place.left":
      case "place.right":
        return stepPlace(command === "place.right" ? 1 : -1);
      case "edit.extendLeft":
      case "edit.extendRight":
        return extendPlace(command === "edit.extendRight" ? 1 : -1);
      case "note.nudgeLeft":
      case "note.nudgeRight":
        return nudgeSelection(command === "note.nudgeRight" ? 1 : -1);
      case "note.selectPrev":
      case "note.selectNext":
        return selectNeighbor(command === "note.selectNext" ? 1 : -1);
      case "track.prev":
        selectTrack(-1);
        return true;
      case "track.next":
        selectTrack(1);
        return true;
      case "track.add":
        if (!song) return false;
        requestAddTrack();
        return true;
      case "track.rename": {
        // 지금 트랙 이름을 보이는 이름 칸에서 바로 고친다. 보이는 칸이 없으면(좁은 화면 등) 묻는 창으로
        const track = song?.tracks.find((tr) => tr.id === activeTrackId);
        if (!track) return false;
        void requestRename(track.id).then((claimed) => {
          if (claimed) return;
          void askText({ title: t("ui.renameTrack"), label: t("ui.renameTrackLabel"), initial: track.name, action: t("ui.askChange") }).then((name) => {
            if (name && name !== track.name) trackActions.renameTrack(track.id, name);
          });
        });
        return true;
      }
      case "score.add":
        if (!song) return false;
        addScoreOpen = true;
        return true;
      case "track.instrumentPrev":
      case "track.instrumentNext": {
        // 지금 트랙 악기를 메뉴 차례로 한 칸 (트랙 메뉴의 "트랙 악기"와 같은 명령, 실행 취소 한 칸). 장식품 악기는 건너뛴다
        if (!history || !activeTrackId || !editable(activeTrackId)) return !!activeTrackId;
        const track = history.song.tracks.find((tr) => tr.id === activeTrackId);
        const owner = track && history.song.players.find((p) => p.id === track.playerId);
        if (!track || !owner) return false;
        const next = stepInstrument(trackInstrument(history.song, track).canonical, command === "track.instrumentNext" ? 1 : -1, soloSplit.solo, soloSplit.solo(owner.instrument.canonical), instrumentsOf(profile));
        if (next === undefined) flash(t("ui.instrumentStepSolo"));
        else {
          runSoloSplit(keepScoreTempo(setTrackInstrument(track.id, next, t("ui.trackInstrument"), soloSplit, programFor)));
          flash(`${t("ui.trackInstrument")}: ${instrumentName(next)}`);
        }
        return true;
      }
      case "track.volumeUp":
      case "track.volumeDown":
        if (!song || !activeTrackId) return false;
        nudgeScopeVolume(trackTarget(activeTrackId).scope, activeTrackId, trackTarget(activeTrackId).name, command === "track.volumeUp" ? 1 : -1);
        return true;
      case "score.volumeUp":
      case "score.volumeDown":
        if (!shownGroup?.trackIds[0]) return false;
        nudgeScopeVolume("score", shownGroup.trackIds[0], t("ui.scoreN", { n: shownGroup.number }), command === "score.volumeUp" ? 1 : -1);
        return true;
      case "song.volumeUp":
      case "song.volumeDown":
        if (!song?.tracks[0]) return false;
        nudgeScopeVolume("song", song.tracks[0].id, t("ui.scopeSong"), command === "song.volumeUp" ? 1 : -1);
        return true;
      case "bars.volumeUp":
      case "bars.volumeDown":
        if (!barTarget || !selectedBars) return false;
        nudgeScopeVolume(barTarget.scope, barTarget.trackId, `${barTarget.name} · ${barsText(selectedBars)}`, command === "bars.volumeUp" ? 1 : -1, barVolumeStepper);
        return true;
      case "song.volumeSheet":
        if (!song?.tracks[0]) return false;
        openVolumeSheet(SONG_SCOPE);
        return true;
      case "track.moveUp":
      case "track.moveDown": {
        if (!activeTrackId) return false;
        runIfChanged(keepScoreTempo(shiftTrack(activeTrackId, command === "track.moveUp" ? -1 : 1, t("ui.moveTrack"))));
        return true;
      }
      case "view.tab":
        showView(toggledTabView(viewMode));
        return true;
      case "view.orientation":
        orientation = orientation === "horizontal" ? "vertical" : "horizontal";
        return true;
      case "view.keymap":
        showKeymap = true;
        return true;
      case "view.settings":
        settings = { section: "packs" };
        return true;
      case "help.guide":
        window.open(guideUrl(i18n.locale), "_blank", "noopener");
        return true;
      // 새 배치가 아니면 키를 그대로 넘긴다
      case "view.trackPane":
        return togglePane("left");
      case "view.inspector":
        return togglePane("right");
      case "view.bottomFold":
        return toggleBottomFold();
      // 실험실을 끄면 키를 그대로 넘긴다
      case "view.minimap":
        return switchMinimap();
      case "view.chordRow":
        return switchChordRow();
      case "file.print":
        return openPrint();
      case "song.timeScale":
        return openTimeScale();
      case "view.noteSymbols":
        return switchNoteSymbols();
      case "view.drumStaff":
        return switchDrumStaff();
      case "view.drumNames":
        return switchDrumNames();
      case "view.keyNames":
        return switchKeyNames();
      case "note.nameNext":
        return renameAccidentals(1);
      case "note.namePrev":
        return renameAccidentals(-1);
      case "note.nameAuto":
        return renameAccidentals(0);
      case "note.ottavaUp":
        return markOttava("8va");
      case "note.ottavaDown":
        return markOttava("8vb");
      case "note.ottavaOff":
        return markOttava(undefined);
      case "view.oneStaff":
        return switchPartPref("oneStaff");
      case "view.sounding":
        return switchPartPref("sounding");
      case "view.layerPart":
        if (!labs.on || viewMode === "tab") return false;
        setRollLayer(layerNow === "part" ? "score" : "part");
        return true;
      case "play.prevMarker":
      case "play.nextMarker":
        return jumpMarker(command === "play.prevMarker" ? "prev" : "next");
      case "play.goToBar":
        if (!song) return false;
        goToBarPrompt();
        return true;
      case "view.commandFind":
        commandFindOpen = true;
        return true;
      case "edit.selectAll":
        return selectAllStep();
      case "edit.selectScore":
        return selectLevel("score");
      case "edit.selectShown":
        return selectLevel("shown");
      case "edit.copy":
        return editor?.copySelection() ?? false;
      case "edit.cut":
        return editor?.cutSelection(t("ui.cut")) ?? false;
      case "edit.paste":
      case "edit.pasteInPlace": {
        // 제자리에 붙여넣기: 커서를 보지 않고 복사한 원래 마디·박에 (다른 트랙에 같은 자리로 파트를 옮길 때)
        const inPlace = command === "edit.pasteInPlace";
        const label = t(inPlace ? "ui.pasteInPlace" : "ui.pasteNotes");
        if (viewMode === "tab") {
          // 타브: 자리(없으면 복사한 원래 자리)에 트랙 나눔 그대로. 붙인 뒤 자리를 끝으로 옮겨 이어 붙이기 쉽게 한다 (롤과 같다)
          if (!noteClipboard.clip) return false;
          const before = history?.song;
          const end = inPlace ? tab?.pasteInPlace(label) : tab?.pasteAt(placeForCommand(), label);
          if (end !== undefined && history?.song !== before) {
            setCursor(end);
            notePastedOctaves();
          }
          return true;
        }
        // 여러 트랙에서 복사한 화음은 피아노롤·오선보의 트랙 하나에 겹쳐 붙일 수 없다 (음을 버리지 않게 붙이지 않는다)
        if (noteClipboard.clip && !noteClipboard.clip.trackIds && clipOverlaps(noteClipboard.clip)) {
          error = t("ui.pasteChordRoll");
          return true;
        }
        // 재생 커서가 있으면 그 자리, 없으면 복사한 원래 자리. 붙인 뒤 커서를 끝으로 옮겨 이어 붙이기 쉽게
        // 편집 커서는 분수로 써서 l7 같은 길이도 틈 없이 잇는다
        const before = history?.song;
        const end = (viewMode === "staff" ? staff : roll)?.pasteAt(inPlace ? undefined : editCursor(), label);
        // 붙이지 못했으면(검사가 거절, 잠근 트랙) 커서·고른 음을 옮기지 않는다 (붙여 보려 한 것은 처리한 것으로)
        if (end === undefined) return !!noteClipboard.clip;
        if (history?.song !== before) {
          setCursor(end);
          notePastedOctaves();
        }
        return true;
      }
      case "edit.duplicate":
        // 타브는 트랙 나눔(화음) 그대로, 롤은 고른 트랙에. 고른 음이 없어도 키는 먹는다 (Ctrl+D 책갈피 창을 띄우지 않게)
        if (!song) return false;
        lengthEditor?.duplicateSelection(t("ui.duplicateNotes"));
        return true;
      case "edit.selectTracks": {
        // 롤·오선보: 반복 구간(없으면 고른 음이 걸친 시간)에서 시작하는 모든 트랙 음 (오선보는 그리는 트랙만)
        const across = wideEditor();
        if (!across) return false;
        const span = loop ?? spanOf(across.selection());
        if (!span) {
          error = t("ui.selectTracksNoRange");
          return true;
        }
        if (!across.selectRange(span[0], span[1])) error = t("ui.selectTracksEmpty");
        return true;
      }
      case "edit.selectBefore":
      case "edit.selectAfter": {
        // 롤·오선보: 고른 트랙, 타브: 이 악보의 트랙에서 편집 커서(없으면 고른 첫 음 시작) 앞·뒤 음
        const beside = viewMode === "roll" ? roll : viewMode === "staff" ? staff : tab;
        if (!beside) return false;
        const at = editCursor() ?? beside.selection()[0]?.start;
        return at !== undefined && beside.selectBeside(at, command === "edit.selectBefore" ? "before" : "after");
      }
      case "play.toStart":
        if (!song) return false;
        jumpTo(rat(0));
        return true;
      case "play.toEnd":
        if (!song) return false;
        jumpTo(songEnd(song.tracks));
        return true;
      case "edit.legato":
        if (!song || pickedNotes().length === 0) return false;
        applyLegato("picked", loadStored(LEGATO_GAP_KEY, parseLegatoGap));
        return true;
      case "play.picked":
        if (playPickedTargets.length === 0) return false;
        playPicked();
        return true;
      case "play.prevBar":
      case "play.nextBar": {
        if (!song) return false;
        // 재생 중이면 재생 자리, 타브는 타브 커서, 아니면 편집 커서(없으면 곡 처음)에서 센다.
        // 옮긴 자리에서 다시 재생을 시작하는 동안(playback.pending)은 재생선이 아직 옛 자리라 옮긴 커서에서 센다
        const from = playhead !== undefined ? ((playback.pending ? editCursor() : undefined) ?? asRat(playhead)) : placeOrStart(placeForCommand());
        const tempo = song.tempo;
        // 재생 중에 마디 첫머리를 막 지난 자리(실제 시간 PREV_BAR_GRACE초 안)면 한 마디 더 앞으로: 거듭 눌러 계속 앞으로 가게
        const justPast = playhead !== undefined ? (bar: Rat) => (positionToSeconds(tempo, from) - positionToSeconds(tempo, bar)) / playRate < PREV_BAR_GRACE : undefined;
        jumpTo(command === "play.prevBar" ? prevBarStart(song.timeSig, from, justPast) : nextBarStart(song.timeSig, from));
        return true;
      }
      case "edit.lengthDouble":
        return hasSelection() ? scaleSelection(DOUBLE, t("ui.lengthDouble")) : stepNewLength(2);
      case "edit.lengthHalf":
        return hasSelection() ? scaleSelection(HALF, t("ui.lengthHalf")) : stepNewLength(0.5);
      case "edit.dotToggle":
        return toggleDotLength();
      case "edit.tripletToggle":
        return toggleTripletLength();
      case "edit.lengthSet":
        return openLengthSet();
      case "edit.transpose":
        openTranspose();
        return !!song;
      case "edit.volume":
        openVolume();
        return !!song;
      case "edit.keyFit":
        openKeyFit();
        return !!song;
      case "edit.keyLock":
        setKeyLock(!keyLock);
        return true;
      case "edit.find":
        showEditorsNow();
        return searchEditor("find", activeTrackId);
      case "edit.replace":
        showEditorsNow();
        return searchEditor("replace", activeTrackId);
      case "edit.findNext":
        showEditorsNow();
        return searchEditor("next", activeTrackId);
      case "edit.findPrev":
        showEditorsNow();
        return searchEditor("prev", activeTrackId);
    }
    return false;
  }

  const TEXT_INPUT = ".cm-editor, input, select, textarea, [contenteditable]";
  /** 붙여넣은 글을 스스로 받는 칸 (글을 받지 않는 슬라이더·체크 상자는 빼고) */
  const PASTE_FIELDS = ".cm-editor, input:not([type=range], [type=checkbox], [type=radio]), textarea, [contenteditable]";
  /** 방향키를 스스로 쓰는 곳 (여기에 초점이 있으면 방향키를 보기로 넘기지 않는다) */
  const ARROW_OWNERS = `${TEXT_INPUT}, [role=menu], [role=menubar], [role=listbox], [role=radiogroup], [role=slider], [role=tablist], [role=tree], [role=grid], dialog`;
  /** 글자를 치는 칸 (드롭다운은 빼고). 여기서는 Ctrl·Alt·F 키만 단축키로 본다 */
  const TEXT_ONLY = ".cm-editor, input, textarea, [contenteditable]";
  /**
   * 단추·드롭다운에 초점이 남았을 때 그 컨트롤이 스스로 쓰는 키인지. 단추는 Space·Enter·화살표(탭 줄 이동),
   * 드롭다운은 거기에 Shift+화살표·Alt+↑↓·F4(목록 열기)·Home·End·PageUp·PageDown과 글자·숫자(앞글자로 고르기)까지. 나머지 키(Delete, Shift+↑, 숫자 격자, 점 등)는
   * 단축키로 받는다: 도구 단추나 격자 드롭다운을 누른 뒤 Delete·Shift+↑가 아무 일도 안 하던 것을 막는다
   */
  function controlOwnsKey(select: boolean, key: string): boolean {
    if (/^(Space|Enter|Up|Down|Left|Right)$/.test(key)) return true;
    // 드롭다운은 Alt+↑↓·F4(목록 열고 닫기)도 제 키다: 단축키로 받으면 고른 음 볼륨이 바뀐다
    return select && (/^Shift\+(Up|Down|Left|Right)$/.test(key) || /^Alt\+(Up|Down)$/.test(key) || /^(Home|End|PageUp|PageDown|F4)$/.test(key) || /^(Shift\+)?([A-Z0-9]|Num\d)$/.test(key));
  }
  /** 메뉴(상단 메뉴, ⋯ 메뉴, 오른쪽 클릭 메뉴)가 열려 있는지. 메뉴는 열렸을 때만 문서에 있다 */
  const menuShown = () => document.querySelector("[role=menu]") !== null;
  // 글 입력 칸에서는 롤 음을 바꾸지 않는다 (Ctrl+A·C·X·V는 글 편집으로, Ctrl+[ ]는 그대로 둔다). 단추에 초점이 있을 때는 음 편집으로 받는다
  const TEXT_COMMANDS: ReadonlySet<CommandId> = new Set(["edit.selectAll", "edit.copy", "edit.cut", "edit.paste", "edit.pasteInPlace", "edit.lengthDouble", "edit.lengthHalf", "edit.dotToggle", "edit.tripletToggle", "edit.lengthSet"]);
  // 글 입력 칸에서는 편집기 자기 동작(Ctrl+D 다음 같은 글 고르기, Ctrl+←→ 낱말 건너뛰기)으로 둔다. 버튼에 초점이 있을 때는 단축키로 받는다
  const EDITOR_KEY_COMMANDS: ReadonlySet<CommandId> = new Set(["edit.duplicate", "play.prevBar", "play.nextBar", "play.prevMarker", "play.nextMarker"]);

  /**
   * Esc 한 겹씩 (바이노트 단축키 v2): 켜진 입력 방식 끄기 → 재생 멈춤 → 고르기 풀기 → 타브 숫자판 닫기.
   * 열린 창·메뉴·서랍은 이보다 먼저 닫힌다 (onKeydown). 할 일이 없으면 false
   */
  function escapeLayer(): boolean {
    if (viewMode === "staff" && staff?.entering()) {
      staff.toggleEntry();
      return true;
    }
    if (viewMode === "staff" && staff?.repitching()) {
      staff.toggleRepitch();
      return true;
    }
    if (repitchHere.on) {
      repitchHere.stop();
      return true;
    }
    if (playing || playQueued) {
      stop();
      return true;
    }
    extendFrom = undefined;
    if (viewMode === "roll" && roll?.escapeSelection()) return true;
    if (viewMode === "staff" && staff?.escapeSelection()) return true;
    if (viewMode === "tab" && tab && (tab.escapeSelection() || tab.escapePad())) return true;
    return false;
  }

  /** 편집 자리를 격자 한 칸 앞·뒤로 (v2 맨 ←→. 롤은 고른 음이 있으면 음을 옮긴다: 롤 범위 키가 초점 밖에서도 같게) */
  function stepPlace(dir: 1 | -1): boolean {
    if (!song) return false;
    if (viewMode === "roll" && roll?.nudgeSelected("time", dir)) return true;
    if (viewMode === "tab") {
      tab?.stepCursor(dir > 0 ? "right" : "left", false);
      return !!tab;
    }
    const step = rat(1, division);
    const from = editCursor() ?? rat(0);
    const next = dir > 0 ? add(from, step) : cmp(from, step) >= 0 ? sub(from, step) : rat(0);
    seekTo(next);
    return true;
  }

  /** 자리에서부터 고르기를 넓히는 기준 자리 (자리가 다른 길로 옮겨지면 새로 잡는다) */
  // picked: 넓히기가 고른 음 (Esc·클릭 등으로 고르기가 바뀌었으면 기준을 버리고 지금 자리에서 새로 시작한다, Codex 지적)
  let extendFrom: { anchor: Rat; at: Rat; picked: string } | undefined;
  const pickedKey = (ids: readonly string[]) => [...ids].sort().join(",");
  /**
   * 자리에서부터 고르기 넓히기·좁히기 (v2 Shift+←→). 타브는 타브 커서 그대로, 오선보는 앞·뒤 음을 더하고,
   * 피아노롤은 기준 자리와 편집 자리 사이에서 시작하는 지금 트랙의 음을 고른다 (타브와 같은 셈)
   */
  function extendPlace(dir: 1 | -1): boolean {
    if (!song) return false;
    if (viewMode === "tab") {
      tab?.stepCursor(dir > 0 ? "right" : "left", true);
      return !!tab;
    }
    if (viewMode === "staff") return !!staff?.extendSelection(dir);
    if (!roll) return false;
    const at = editCursor() ?? rat(0);
    const nowPicked = pickedKey(roll.selection().map((n) => n.id));
    const anchor = extendFrom && cmp(extendFrom.at, at) === 0 && extendFrom.picked === nowPicked ? extendFrom.anchor : at;
    const step = rat(1, division);
    const next = dir > 0 ? add(at, step) : cmp(at, step) >= 0 ? sub(at, step) : rat(0);
    seekTo(next);
    const [lo, hi] = cmp(anchor, next) <= 0 ? [anchor, next] : [next, anchor];
    const track = song.tracks.find((tr) => tr.id === activeTrackId);
    const ids = (track?.notes ?? []).filter((n) => cmp(n.start, lo) >= 0 && cmp(n.start, hi) < 0).map((n) => n.id);
    roll.selectIds(ids);
    extendFrom = { anchor, at: next, picked: pickedKey(ids) };
    return true;
  }

  /** 고른 음을 격자 한 칸 앞·뒤로 (v2 Alt+Shift+←→, 어느 보기에서나) */
  function nudgeSelection(dir: 1 | -1): boolean {
    if (viewMode === "roll") return !!roll?.nudgeSelected("time", dir);
    // 여러 트랙을 함께 골랐으면(오선보) 다른 트랙의 고른 음도 0 앞으로 가지 않는지 본다
    const picked = pickedNotes();
    if (!editor || picked.length === 0) return false;
    const step = rat(1, division);
    if (dir < 0 && picked.some((n) => cmp(n.start, step) < 0)) return true;
    return editor.editSelected((n) => ({ ...n, start: dir > 0 ? add(n.start, step) : sub(n.start, step) }), "음 옮기기");
  }

  /** 같은 트랙의 앞·뒤 음 고르기 (v2 Alt+, / Alt+., 어느 보기에서나. 고른 음이 없으면 편집 자리에서) */
  function selectNeighbor(dir: 1 | -1): boolean {
    if (!song) return false;
    if (viewMode === "staff") return !!staff?.selectBesideNote(dir);
    const track = song.tracks.find((tr) => tr.id === activeTrackId);
    if (!editor || !track) return false;
    const picked = editor.selection().filter((n) => track.notes.some((x) => x.id === n.id));
    const at = editCursor();
    const next = neighborNote(track.notes, picked, dir, new Set(track.notes.map((n) => n.id)), picked.length === 0 && at ? toFloat(at) : undefined);
    if (!next) return false;
    editor.selectIds([next.id]);
    if (viewMode === "tab") {
      tab?.moveCursorTo(next.start);
      tab?.revealCursor();
    } else seekTo(next.start);
    return true;
  }

  /** 영상 속도를 직접 재는 동안의 키: Esc는 재기를 그만두고, 저장 말고 묶인 키는 아무것도 하지 않는다 (브라우저에도 넘기지 않는다) */
  function pickingKey(event: KeyboardEvent) {
    if (composing(event)) return;
    const key = keyName(event);
    if (key === "Escape") {
      event.preventDefault();
      roll?.cancelSpeedPick();
      return;
    }
    // 글 입력 칸(영상 칸의 숫자 등)에서는 글 치기를 그대로 둔다. MML 편집기는 그동안 고칠 수 없다
    const target = event.target as HTMLElement | null;
    if (target?.closest?.(TEXT_INPUT) && !allowedWhileTyping(key ?? "")) return;
    const command = key ? commandFor(bindings, key) : undefined;
    if (!command) return;
    event.preventDefault();
    if (speedPickAllows(speedStep, command)) {
      flushAllEditors();
      run(command);
    }
  }

  function onKeydown(event: KeyboardEvent) {
    // 편집기가 이미 처리한 키(편집기 안 실행 취소 등)는 건드리지 않는다
    if (picking && !event.defaultPrevented) return pickingKey(event);
    if (event.defaultPrevented || composing(event)) return;
    // 위 목록에 없는 대화 상자라도 모달로 열려 있으면 뒤의 곡에 단축키를 보내지 않는다.
    // 셈여림처럼 모달 아닌 창은 뒤의 편집기를 그대로 쓰라고 띄운 것이므로 단축키도 그대로 받는다
    if (showKeymap || paste || midi || transposing || arpeggio || slide || grace || trill || gate || bend || labDialog || reverbDialog || voicing || settings || meterOpen || songInfoOpen || eventEdit || addScoreOpen || addTrackFull || mmiExportOpen || recoverOpen || outputOpen || optimizing || fitOpen || modalOpen(document.querySelectorAll("dialog[open]"))) {
      // 곡 저장·내보내기 단축키는 막더라도 브라우저의 "페이지 저장"(HTML)이나 요소 검사로 넘기지 않는다
      const blocked = keyName(event);
      if (blocked && /^file\.(save|exportMml)/.test(commandFor(bindings, blocked) ?? "")) event.preventDefault();
      return;
    }
    // 새 배치 서랍: 초점이 어디 있든(여는 단추, 편집기) Esc로 닫는다. 편집기가 먼저 쓴 Esc(찾기 닫기 등)는 위에서 걸렀다
    if (drawer && event.key === "Escape") {
      event.preventDefault();
      drawer = undefined;
      return;
    }
    const target = event.target as HTMLElement | null;
    // 오선보 음 넣기: 음 이름·숫자·+·화살표·Backspace·Esc를 단축키보다 먼저 받는다 (글 칸·창은 오선보가 거른다)
    if (viewMode === "staff" && staff?.inputKey(event)) return;
    // 높이만 다시 넣기 (피아노롤·타브): 음 이름·프렛·화살표를 단축키보다 먼저
    if (repitchKeydown(event)) return;
    // Alt+숫자: 고른 음 v를 바로 (피아노롤·타브·오선보 모두, 글 치는 곳 밖. 전에는 피아노롤에서만 됐다)
    // v0(뒤를 소리 없이 두는 데 쓴다)은 숫자 1 왼쪽 키: Alt+`
    // 도구 버튼이나 격자 드롭다운을 누른 뒤에도 받는다: Alt+숫자는 그 컨트롤이 쓰지 않는 키다
    if (event.altKey && !event.ctrlKey && !event.metaKey && /^((Digit|Numpad)\d|Backquote)$/.test(event.code) && !target?.closest?.(TEXT_ONLY)) {
      const v = event.code === "Backquote" ? (profile.volume.min <= 0 ? 0 : undefined) : volumeForDigit(Number(event.code.slice(-1)), event.shiftKey, profile.volume);
      // 고른 음이 없어도 브라우저(윈도우 Alt 메뉴 등)로 넘기지 않는다
      event.preventDefault();
      // 메뉴가 열려 있으면 뒤의 음을 바꾸지 않는다
      if (v !== undefined && !menuShown()) editor?.editSelected((n) => (n.vol === v ? n : { ...n, vol: v }), "음 볼륨");
      return;
    }
    // 방향키: 초점이 보기 밖(도구줄 단추 등)이어도 보고 있는 보기(롤·타브)가 받는다. 글 칸·목록·메뉴처럼 방향키를 스스로 쓰는 곳은 빼고
    // (보기 안에 초점이 있으면 보기가 먼저 받아 여기까지 오지 않는다)
    if (/^Arrow(Left|Right|Up|Down)$/.test(event.key) && !target?.closest?.(ARROW_OWNERS)) {
      if (viewMode === "roll" && roll?.arrowKey(event)) return;
      if (viewMode === "tab" && tab?.arrowKey(event)) return;
    }
    const key = keyName(event);
    if (!key) return;
    // 탭 템포: 버튼에 초점이 있어도 먹게 (글 치는 곳은 빼고). 누르고 있어 되풀이되는 키는 버린다
    if (tapOpen && commandFor(bindings, key) === "tempo.tap" && !target?.closest?.(TEXT_INPUT)) {
      event.preventDefault();
      if (!event.repeat) tap();
      return;
    }
    // MIDI 건반 녹음 줄이 열려 있으면 녹음 시작 / 멈추고 넣기 (탭 템포와 같이 버튼에 초점이 있어도 먹게)
    const recordKey = recordOpen || tapEntry.open ? commandFor(bindings, key) : undefined;
    if (recordKey?.startsWith("record.") && !target?.closest?.(TEXT_INPUT) && !modalOpen(document.querySelectorAll("dialog[open]"))) {
      if (event.repeat || takeCommand(recordKey)) {
        event.preventDefault();
        return;
      }
    }
    // MIDI 건반을 켜 두면 숫자 키는 새 음 길이, 0은 쉼표 (글 치는 곳은 빼고. 버튼에 초점이 있어도 먹게)
    if (midiKeys.status && !target?.closest?.(TEXT_INPUT) && midiStepKey(scopedCommand(bindings, "step", key))) {
      event.preventDefault();
      return;
    }
    const inText = !!target?.closest?.(TEXT_ONLY);
    if (inText && !allowedWhileTyping(key)) return;
    // 단추·드롭다운: 그 컨트롤이 쓰는 키만 넘기고 나머지는 단축키로 (도구 단추·격자 드롭다운을 누른 뒤에도 Delete가 먹게)
    const control = inText ? null : target?.closest?.("select, button");
    if (control && controlOwnsKey(control.tagName === "SELECT", key)) return;
    // 메뉴(위 띠 메뉴·⋯ 메뉴) 안 단추는 전처럼 Ctrl·Alt·F 키만 (메뉴를 연 채 친 글자가 곡을 바꾸지 않게)
    if (control?.closest(".menu, [role=menu]") && !allowedWhileTyping(key)) return;
    // 피아노롤 도구 키: 초점이 롤 안이든 도구 버튼이든 여기서 받는다 (롤은 자기가 쓰지 않는 키를 올려 보낸다).
    // 글 칸과 드롭다운은 위에서 걸렀고, 열린 메뉴와 창(모달이 아닌 창도)에서는 받지 않는다.
    // 높이만 다시 넣기의 음 이름 C·D·E는 repitchKeydown이 먼저 받는다
    const tool = viewMode === "roll" && !inText && !menuShown() && !target?.closest?.("dialog, [role=dialog]") ? scopedCommand(bindings, "roll", key) : undefined;
    if (tool?.startsWith("tool.")) {
      event.preventDefault();
      if (!event.repeat) run(tool);
      return;
    }
    const command = commandFor(bindings, key);
    if (!command) return;
    // 표에 묶인 키는 할 일이 없어도 브라우저의 뒤로·앞으로 가기·메뉴로 넘기지 않는다 (맥·아이패드 Cmd+[ ] ←→, 윈도우 Alt+←→·Alt+글자)
    const keep = () => {
      if (isLeakKey(key, inText, applePlatform)) event.preventDefault();
    };
    // 글 입력 칸에서만 글 편집으로 넘긴다. 단추(트랙 이름·보기 단추 등)를 누른 뒤에는 초점이 단추에 남으므로
    // 여기서 넘기면 Ctrl+A가 화면 글 전체를 고르고 Ctrl+C가 음 대신 화면 글을 복사한다
    if (TEXT_COMMANDS.has(command) && inText) return keep();
    if (EDITOR_KEY_COMMANDS.has(command) && inText) return keep();
    // 글 입력 칸에 초점이 있으면 음·이벤트·트랙을 바꾸는 단축키(Alt+S·G·B·M·L·P, Alt+↑↓ 등)는 넘기지 않는다. 저장·재생·실행 취소는 그대로
    if (inText && /^(note|event|track|staff)\.|^edit\.(transpose|volume|keyFit|keyLock)$/.test(command)) return keep();
    // 입력 직후 Ctrl+S 같은 단축키가 아직 반영 안 된 글을 놓치지 않게 먼저 반영한다
    flushAllEditors();
    if (run(command)) event.preventDefault();
    else keep();
  }

  // 상태줄 값
  const statusTrack = $derived.by(() => {
    if (!song || !activeTrack) return "";
    const group = groups.find((g) => g.trackIds.includes(activeTrack.id));
    const k = (group?.trackIds.indexOf(activeTrack.id) ?? 0) + 1;
    return t("ui.statusTrackValue", { score: group?.number ?? 1, name: `${k} ${activeTrack.name}` });
  });
  const statusPolyphony = $derived(
    song ? `${t("ui.polyphony")} ${soundingNow ?? "-"} · ${t("ui.polyphonyPeak", { count: peak.count, tracks: song.tracks.filter((tr) => !tr.mute).length })}` : "",
  );
  const statusChars = $derived.by(() => {
    const text = analysis?.tracks.find((a) => a.track.id === activeTrackId)?.text;
    return text === undefined ? undefined : { count: exportChars?.get(activeTrackId!) ?? text.length, limit: charLimitOf(activeTrackId!) };
  });
  /** 새 배치 왼쪽 트랙 목록의 글자 수·검사 수 (TrackPane과 같은 셈) */
  const sideChars = $derived(new Map((analysis?.tracks ?? []).map((a) => [a.track.id, exportChars?.get(a.track.id) ?? a.text.length])));
  const sideChecks = $derived(trackChecks(analysis?.tracks ?? []));
  /** 왼쪽 목록에서 고른 곡 전체나 악보. 고른 악보가 없어졌으면 고른 트랙으로 본다 */
  const shownScope = $derived(paneScope && (paneScope.scope.kind === "song" || scopeGroup(groups, paneScope.scope)) ? paneScope.scope : undefined);
  const pickScope = (scope: PaneScope) => (paneScope = { scope, at: activeTrackId });
  function openVolumeSheet(scope: PaneScope) {
    volumeSheet = scope;
    raiseFloat("volumeSheet");
  }
  /** 살펴보기 칸의 "악보1 · 2" */
  const activePlace = $derived.by(() => {
    if (!activeTrack) return "";
    const group = groups.find((g) => g.trackIds.includes(activeTrack.id));
    return `${t("ui.scoreN", { n: group?.number ?? 1 })} · ${(group?.trackIds.indexOf(activeTrack.id) ?? 0) + 1}`;
  });
  /** 트랙 목록 칸 머리의 + 메뉴 */
  const addMenu: MenuItem[] = $derived([
    { label: t("ui.addTrackMenu"), title: t("ui.addTrackHelp"), disabled: !song || song.players.length === 0, run: () => requestAddTrack() },
    { label: t("ui.addScoreMenu"), title: t("ui.addPlayerHelp"), disabled: !song, run: () => (addScoreOpen = true) },
  ]);
  const instrumentCount = $derived(userPacks.length > 0 ? userPacks.reduce((n, p) => n + p.instruments.length, 0) : (basicPack?.instruments.length ?? 0));
  /** 곡 검사 중 가장 무거운 단계 (상태줄 검사 단추 색) */
  const songCheckLevel = $derived(heaviestLevel(analysis?.song ?? []));

  // 저장 알림·오류는 상태줄 위 패널에 모은다. 닫으면 같은 내용은 다시 띄우지 않는다
  /** 사용자 팩이 있는데 기본 소리로 들리는 트랙의 악기 (재생 안내. 사용자 팩이 없으면 모두 기본 소리라 따로 적는다) */
  const basicPlayed = $derived.by(() => {
    void packs;
    if (!song || !basicPack || userPacks.length === 0) return [];
    return [...new Set(song.tracks.map((tr) => trackInstrument(song!, tr)).filter((ref) => engine.playsBasic(ref.canonical, ref.program, ref.packId)).map((ref) => instrumentLabel(ref)))];
  });
  const showSoundOffer = $derived(soundOffer && packs.length === 0);
  const hasMessages = $derived(!!error || midiLost || !!looseNotice || playback.unresolved.length > 0 || notices.length > 0 || !!losses || offerUtf8 || audioChanged || showSoundOffer || basicPlayed.length > 0);
  const messagesSig = $derived(
    JSON.stringify([error, midiLost, looseNotice?.message, playback.unresolved.map((u) => u.instrument), notices.map((d) => diag(d)), losses?.items.map((l) => [l.kind, l.count]), offerUtf8, audioChanged, showSoundOffer, basicState, basicPlayed]),
  );
  let dismissedSig = $state("");
  const showMessages = $derived(hasMessages && messagesSig !== dismissedSig);
  $effect(() => {
    if (!hasMessages) dismissedSig = "";
  });

  const ownInstrument = (track: Track) => (song ? trackInstrument(song, track).canonical : "piano");
  /** 듣기 소리 고르기 항목: 올린 팩마다 뱅크 0 프리셋 */
  const voiceGroups = $derived(listenVoiceGroups(packs));
  /** 트랙마다 다른 소리로 듣기 값 */
  const voiceField = $derived.by((): ListenVoiceFieldOf => {
    const groups = voiceGroups;
    const map = listenVoice;
    const gameLike = listenGame;
    return (trackId) => {
      const value = packVoice(map[trackId]);
      return { value, groups, state: value ? listenVoiceState(value, packs) : undefined, gameLike, onchange: (voice) => setListenVoice(trackId, voice) };
    };
  });
  // ───── 악기와 소리 창 (설계_악기와_소리_선택창): 악기 버튼, 트랙 메뉴, 명령 찾기가 모두 이 창 하나를 연다 ─────
  let instrumentPick = $state.raw<{ target: InstrumentTarget; anchor: PickAnchor | undefined } | undefined>(undefined);
  /** 트랙이면 트랙 악기(없으면 악보 악기), 악보면 악보 악기. 지운 트랙·악보면 undefined */
  function pickedRef(target: InstrumentTarget): InstrumentRef | undefined {
    if (!song) return undefined;
    if (target.kind === "score") return song.players.find((p) => p.id === target.id)?.instrument;
    const track = song.tracks.find((tr) => tr.id === target.id);
    return track && trackInstrument(song, track);
  }
  provideInstrumentPick({
    textOf: (target) => {
      const ref = pickedRef(target);
      if (!ref) return { name: "" };
      const name = instrumentLabel(ref);
      const voice = target.kind === "track" ? heardVoice(voiceField(target.id)) : undefined;
      // 외부 MIDI로 보내는 트랙과, 모든 트랙을 한 채널로 보내는 악보
      const out = target.kind === "track" ? [target.id] : (song?.tracks.filter((tr) => tr.playerId === target.id).map((tr) => tr.id) ?? []);
      if (midiPlan && out.length > 0 && out.every((id) => isMidiVoice(listenVoice[id]))) {
        const channels = [...new Set(out.map((id) => midiPlan.routes.get(id)?.channel))];
        const mark = channels.length === 1 && channels[0] !== undefined ? `↗ MIDI ${channels[0]}` : "↗ MIDI";
        return { name, tail: mark, shortTail: "↗" };
      }
      if (voice) return { name, tail: `♪ ${voice.name || String(voice.program).padStart(3, "0")}`, shortTail: "♪" };
      if (ref.packId === undefined) return { name };
      const pack = ref.packId === BASIC_SOUND_LABEL ? t("ui.basicSoundName") : shortPackName(ref.packId);
      return { name, tail: packs.some((p) => p.label === ref.packId) ? pack : `${pack} ${t("ui.trackPackMissing")}` };
    },
    canonicalOf: (target) => pickedRef(target)?.canonical ?? "piano",
    instruments: () => instrumentsOf(profile),
    choose: chooseInstrument,
    open: (target, anchor) => (instrumentPick = { target, anchor }),
  });
  function chooseInstrument(target: InstrumentTarget, canonical: string) {
    if (target.kind === "track") trackActions.trackInstrument(target.id, canonical);
    else trackActions.playerInstrument(target.id, canonical);
  }
  function choosePack(target: InstrumentTarget, pack: string | undefined) {
    if (target.kind === "track") commit(setTrackPack(target.id, pack, programFor, t("ui.trackPack")));
    else commit(setPlayerPack(target.id, pack, programFor, t("ui.trackPack")));
  }
  /** 창 머리의 자리 글: 트랙이면 "악보1 · 1 연주자 1-1", 악보면 "악보1 · 피아노" */
  function pickedPlace(target: InstrumentTarget): string {
    if (target.kind === "track") {
      const group = groups.find((g) => g.trackIds.includes(target.id));
      const name = song?.tracks.find((tr) => tr.id === target.id)?.name ?? "";
      return `${t("ui.scoreN", { n: group?.number ?? 1 })} · ${(group?.trackIds.indexOf(target.id) ?? 0) + 1} ${name}`;
    }
    const numbers = groups.filter((g) => g.playerId === target.id).map((g) => t("ui.scoreN", { n: g.number }));
    return `${numbers.join(", ")} · ${song?.players.find((p) => p.id === target.id)?.name ?? ""}`;
  }
  /** 창에 넘길 값. 지운 트랙·악보면 창을 닫는다 */
  const picked = $derived.by(() => {
    void packs;
    const ref = instrumentPick && pickedRef(instrumentPick.target);
    return instrumentPick && ref ? { ...instrumentPick, ref, pack: packState(ref, engine.registry) } : undefined;
  });
  /** 고른 팩에 맞춘 악기 번호 (마비꼬 팩 번호 부분). 고른 팩이 지금 없으면 번호를 그대로 둔다 */
  const programFor: ProgramForPack = (ref) => {
    if (ref.packId === undefined) return programForPack(ref, undefined);
    const pack = engine.registry.list.find((p) => p.label === ref.packId);
    return pack ? programForPack(ref, pack) : ref.program;
  };

  $effect(() => {
    if (instrumentPick && !picked) instrumentPick = undefined;
  });

  const trackActions: TrackActions = {
    select: (id) => {
      paneScope = undefined;
      activeTrackId = id;
    },
    renameTrack: (id, name) => commit(renameTrack(id, name, t("ui.rename"))),
    colorOf: (id) => colors.get(id) ?? song?.tracks.find((tr) => tr.id === id)?.color ?? "",
    isColorPinned: (id) => song?.tracks.find((tr) => tr.id === id)?.colorPinned === true,
    setColor: (id, color) => commit(setTrackColor(id, color, t("ui.trackColor"))),
    scoreTonesShown: () => true,
    scoreTone: (playerId) => (song ? scoreTone(song, playerId) : undefined),
    toneSwatches: (tone) => Array.from({ length: 6 }, (_, hue) => toneColor(tone, hue, paletteTheme, appearance.calm)),
    toneCount: SCORE_TONES,
    setScoreTone: (playerId, tone) => commit(setScoreTone(playerId, tone, t("ui.scoreToneMenu"))),
    paintScoreColors: () => commit(paintScoreColors(t("ui.paintScoreColors"))),
    paintSixColors: () => commit(paintSixTrackColors(t("ui.paintSixColors"))),
    renamePlayer: (id, name) => commit(renamePlayer(id, name, t("ui.rename"))),
    playerInstrument: (playerId, canonical) => {
      const player = history?.song.players.find((p) => p.id === playerId);
      if (!history || !player) return;
      const from = instrumentName(player.instrument.canonical);
      runSoloSplit(keepScoreTempo(setPlayerInstrument(playerId, canonical, { from, to: instrumentName(canonical) }, t("ui.instrument"), soloSplit, programFor)));
    },
    trackInstrument: (id, canonical) => runSoloSplit(keepScoreTempo(setTrackInstrument(id, canonical, t("ui.trackInstrument"), soloSplit, programFor))),
    listen: updateTrack,
    listenAll: updateAllTracks,
    canListenAll: (how) => !!song && canListenAll(song.tracks, how),
    viewOf: (id) => trackView[id] ?? {},
    view: (id, change) => (trackView = withTrackView(trackView, id, change)),
    remove: deleteTrack,
    canShift: (id, step) => {
      const s = history?.song;
      return !!s && shiftTrack(id, step).apply(s) !== s;
    },
    shift: (id, step) => runIfChanged(keepScoreTempo(shiftTrack(id, step, t("ui.moveTrack")))),
    move: (id, playerId, index) => {
      if (history && !trackMoveBlock(history.song, id, playerId, profile.maxChordsPerPlayer)) runIfChanged(keepScoreTempo(moveTrack(id, playerId, index, t("ui.moveTrack"))));
    },
    moveTargets: (id) => {
      const s = history?.song;
      const track = s?.tracks.find((tr) => tr.id === id);
      if (!s || !track) return [];
      return s.players
        .filter((p) => p.id !== track.playerId)
        .map((p) => ({
          playerId: p.id,
          label: t("ui.scoreTarget", { n: groups.find((g) => g.playerId === p.id)?.number ?? "-", name: p.name }),
          reason: trackMoveBlock(s, id, p.id, profile.maxChordsPerPlayer) === "full" ? t("ui.moveTrackFull", { limit: profile.maxChordsPerPlayer }) : undefined,
        }));
    },
    toNewScore: (id) => {
      const s = history?.song;
      const track = s?.tracks.find((tr) => tr.id === id);
      if (!s || !track) return;
      runIfChanged(keepScoreTempo(moveTrackToNewPlayer(id, newScoreName(s, track), t("ui.moveTrackToNew"))));
    },
    copyToNewScore: (id) => {
      const s = history?.song;
      const track = s?.tracks.find((tr) => tr.id === id);
      if (!s || !track) return;
      const next = runIfChanged(keepScoreTempo(duplicateTrackToNewPlayer(id, t("ui.duplicateTrackName", { name: track.name }), newScoreName(s, track), t("ui.copyTrackToNew"))));
      // 복제본(새 트랙)을 고른다
      const copy = next?.tracks.find((tr) => !s.tracks.some((o) => o.id === tr.id));
      if (copy) activeTrackId = copy.id;
      // 듣기 소리는 복제본도 따라간다
      if (copy) listenVoice = copyListenVoice(listenVoice, id, copy.id);
    },
    duplicate: (id) => {
      const s = history?.song;
      const track = s?.tracks.find((tr) => tr.id === id);
      if (!s || !track) return;
      // 악보가 다 찼으면 복제본이 다음 게임 악보로 넘어가므로 그대로 두되, 곡 검사가 알려 준다
      const next = runIfChanged(duplicateTrack(id, t("ui.duplicateTrackName", { name: track.name }), t("ui.duplicateTrack")));
      const copy = next?.tracks.find((tr) => !s.tracks.some((o) => o.id === tr.id));
      if (next) activeTrackId = next.tracks[next.tracks.findIndex((tr) => tr.id === id) + 1]?.id ?? activeTrackId;
      // 듣기 소리는 복제본도 따라간다
      if (copy) listenVoice = copyListenVoice(listenVoice, id, copy.id);
    },
    addTrack: requestAddTrack,
    addScore: () => (addScoreOpen = true),
    isMelody: (id) => melodyIds.has(id),
    // 끌 때는 "화음"으로 표시해 악보 첫 트랙 기본 멜로디에서도 빠지게 한다
    setMelody: (id, on) => runIfChanged(setTrackRole(id, on ? "melody" : "harmony", t("ui.melodyTrack"))),
    clefOf: (id) => {
      const tr = labs.on ? song?.tracks.find((x) => x.id === id) : undefined;
      return song && tr && staffKindOf(trackInstrument(song, tr).canonical) === "single" ? (tr.staffClef ?? "auto") : undefined;
    },
    setClef: (id, clef) => runIfChanged(setTrackClef(id, clef === "auto" ? undefined : clef, t("ui.trackClef"))),
    openVolume: (scope, trackId) => openVolume({ scope, trackId }),
    openVolumeSheet: (trackId) => {
      const g = groups.find((x) => x.trackIds.includes(trackId));
      openVolumeSheet((g && scoreScope(groups, g.number)) ?? SONG_SCOPE);
    },
    volumeStep: volumeStepper,
    isActive: (id) => id === activeTrackId,
    inLane: (id) => laneExtra.includes(id),
    toggleLane: (id) => {
      // 곡 전체나 악보를 보고 있었으면 함께 선택한 트랙을 보인다
      if (id !== activeTrackId) paneScope = undefined;
      toggleLaneTrack(id);
    },
    togetherCount: (id) => (togetherIds?.includes(id) ? togetherIds.length : 1),
    openSecond,
    get saveStem() {
      return { run: saveStemTrack, blocked: stemTrackBlocked };
    },
  };

  /** 트랙을 새 악보로 보낼 때 붙일 이름: "<트랙 악기> n" */
  function newScoreName(s: Song, track: Track): string {
    return freshScoreName(s, trackInstrument(s, track).canonical);
  }
  /** 새 악보 이름 "악기 n". 지우거나 이름을 바꿔 이미 있는 이름이면 번호를 올린다 */
  function freshScoreName(s: Song, canonical: string): string {
    const names = new Set(s.players.map((p) => p.name));
    let n = s.players.filter((p) => p.instrument.canonical === canonical).length + 1;
    while (names.has(t("ui.newPlayerName", { instrument: instrumentName(canonical), n }))) n++;
    return t("ui.newPlayerName", { instrument: instrumentName(canonical), n });
  }

  /** 패널 머리 ⋯ 메뉴: 곡 메뉴의 구성 항목과 같다 */
  const paneMenu: MenuItem[] = $derived([
    { label: t("ui.addTrackMenu"), title: t("ui.addTrackHelp"), disabled: !song || song.players.length === 0, run: () => requestAddTrack() },
    { label: t("ui.addScoreMenu"), title: t("ui.addPlayerHelp"), run: () => (addScoreOpen = true) },
    { separator: true },
    { label: t("ui.distribute") + "…", title: t("ui.distributeHelp"), run: () => openFit("spread") },
    { label: t("ui.merge") + "…", title: t("ui.mergeHelp"), run: () => openFit("merge") },
    { label: t("ui.split") + "…", run: () => openFit("split") },
    { label: t("ui.compact") + "…", title: t("ui.compactHelp"), run: compact },
    { label: t("ui.outputMenu"), title: t("ui.outputMenuHelp"), run: openOutput },
  ]);

  /**
   * 악기 바꾸기에서 게임에서 같은 악보에 둘 수 없는 트랙 악기(오르골·축음기 악보의 다른 악기, 오르골·축음기 트랙)를
   * 새 악보로 떼어 낼 때 쓴다
   */
  const soloSplit: SoloSplit = {
    solo: (canonical) => isSoloInstrument(profile, canonical),
    get limit() {
      return profile.maxChordsPerPlayer;
    },
    name: freshScoreName,
  };

  /** 악기 바꾸기를 실행하고, 트랙을 새 악보로 떼어 냈거나 원래 악보로 돌려보냈으면 몇 트랙인지 알린다 */
  function runSoloSplit(command: Command) {
    if (!history) return;
    const owners = new Map(history.song.tracks.map((tr) => [tr.id, tr.playerId]));
    const beforeSong = history.song;
    const before = new Set(beforeSong.players.map((p) => p.id));
    if (!commit(command)) return;
    const moved = history.song.tracks.filter((tr) => owners.has(tr.id) && owners.get(tr.id) !== tr.playerId);
    // 원래 있던 악보로 옮겼으면 떼어 냈던 트랙을 돌려보낸 것
    const back = moved.filter((tr) => before.has(tr.playerId)).length;
    // 보통 악기로 바꾼 악보인데 한도 때문에 돌아오지 못한 떼어 낸 악보가 있으면 함께 알린다
    const changed = history.song.players.filter((p) => {
      const was = beforeSong.players.find((q) => q.id === p.id);
      return was !== undefined && was.instrument.canonical !== p.instrument.canonical;
    });
    const blocked = changed.flatMap((p) => blockedSplitBack(history!.song, p.id, soloSplit));
    const notes: string[] = [];
    if (moved.length > back) notes.push(t("ui.soloSplitMoved", { n: moved.length - back }));
    else if (back > 0) notes.push(t("ui.soloMergedBack", { n: back }));
    if (blocked.length > 0) {
      const names = blocked.map((b) => history!.song.players.find((p) => p.id === b.playerId)?.name ?? b.playerId).join(", ");
      notes.push(t("ui.soloBackBlocked", { names, n: blocked.reduce((sum, b) => sum + b.tracks, 0), limit: profile.maxChordsPerPlayer }));
    }
    if (notes.length > 0) error = notes.join(" ");
  }

</script>

{#snippet barSelection(target: BarTarget | undefined)}
  {#if song && selectedBars && target}<BarSelection {song} bars={selectedBars} stepper={barVolumeStepper} {target} />{/if}
{/snippet}
{#snippet barsOfScope(group: ReturnType<typeof scopeGroup>)}{@render barSelection(barTargetOf(group))}{/snippet}
{#snippet paneBars()}{@render barSelection(barTarget)}{/snippet}

<svelte:window onkeydowncapture={tapKey} onkeyup={tapKeyUp} onblur={tapBlur} onkeydown={onKeydown} onpaste={onPaste} ondragenter={onDragEnter} ondragover={onDragOver} ondragleave={onDragLeave} ondropcapture={onDrop} />
<!-- 창 하나가 그리다 예외를 던져도 화면 전체가 멈추지 않게 창들을 오류 경계로 감싼다 -->
<ViewGuard floating onfail={viewFailed("dialog")} onclose={closeAllDialogs}>
{#if midi}
  <MidiDialog
    analysis={midi.analysis}
    name={midi.name}
    musicXml={midi.musicXml}
    musicXmlSource={midi.musicXmlSource}
    gp={midi.gp}
    profile={midi.insert ? profile : newSongProfile()}
    labsOn={labs.on}
    notices={midi.notices}
    insert={midi.insert}
    onimport={(next, extra, done) => {
      // 영상 속도를 재는 중에는 곡을 바꾸지 않는다 (편집과 같은 규칙)
      if (picking) {
        error = t("ui.importWhilePicking");
        return;
      }
      const insert = midi?.insert;
      if (insert && song) {
        loopInsert = { source: next, preset: { from: insert.from, to: insert.to, label: insert.label, targets: defaultTargets(song, next, profile, loopTargets) } };
        return;
      }
      const align = midi?.alignReference;
      const left = !!midi?.musicXml && !!history?.canUndo && !savedAsProject();
      // 열린 원곡을 받아 적은 곡이면 원곡·영상을 그대로 두고 견준다. MIDI·MusicXML 파일에서 가져온 곡은 다른 곡이라 닫는다.
      // 다만 그 파일과 함께 놓은 원곡은 새 곡 것이라 둔다
      openSong(importColors(next), importedName(midi?.name ?? "", PROJECT_EXTENSION), undefined, {
        sameSource: !!midi?.fromReference,
        // 구간 마커(BS:clip)의 원본이 이미 열린 원곡이면 그 원곡도 새 곡 것이라 둔다
        withReference: midi?.withReference ?? clipKeepsReference(midi?.analysis.clip, reference?.name),
      });
      // BS가 원본의 한 구간만 받아 적은 파일(BS:clip)이면 MIDI 0 = 원본의 start초라 원곡 어긋남을 그만큼 맞춘다.
      // 받아 적은 음을 지금 곡 템포에 옮겨 놓은 것(retimed)은 지금 곡 자리를 지키므로 건드리지 않는다
      const clip = midi?.analysis.clip;
      if (clip && (!midi?.fromReference || align)) applyClip(clip, !!midi?.fromReference);
      else if (align) setReferenceOffset(0);
      // 가져오지 않거나 바꾼 MIDI 이벤트 (곡을 연 뒤에 보여야 자리로 갈 수 있다)
      // 실험실 beatGrid: 허용 오차를 넘은 템포 자리와 박자가 바뀌는 마디도 같은 목록에 (자리로 가서 손본다)
      const lost = [...(midi?.analysis.losses ?? []), ...(extra ?? [])];
      if (lost.length > 0) losses = { title: t("ui.lossMidiImport"), items: lost };
      if (done) flash(done);
      else if (left) flash(t("ui.previousSongKept"));
      // MusicXML은 조표를 적힌 그대로 믿고 묻지 않는다
      if (!midi?.musicXml) offerKey();
      guideCount("midi.import");
    }}
    onclose={() => (midi = undefined)}
  />
{/if}
{#if transcribeOpen}
  <TranscribeDialog
    reference={referenceFile}
    timing={transcribeTiming}
    pc={pcEnvironment}
    referenceAudio={() => (loadingReference ? undefined : engine.referenceBuffer())}
    loop={song && loop && tempoChangeLoop ? { span: { from: loopRat()![0], to: loopRat()![1] }, ...tempoChangeLoop } : undefined}
    loopOnly={transcribeOpen.loopOnly}
    onresult={(analysis, name, info) => {
      if (picking) return;
      const insert = info.insert && song ? { insert: { ...info.insert, label: spanLabel(song, info.insert) } } : {};
      midi = { analysis, name, alignReference: info.fromReference && !info.retimed, fromReference: info.fromReference, notices: info.notices, ...insert };
    }}
    onclose={() => (transcribeOpen = undefined)}
  />
{/if}
{#if loopInsert && song}
  <PasteAtDialog
    {song}
    {profile}
    {fileName}
    accept=""
    initialSource={{ song: loopInsert.source, name: "" }}
    preset={loopInsert.preset}
    readFile={readPasteSource}
    readText={readPasteText}
    onapply={applyLoopInsert}
    onclose={() => (loopInsert = undefined)}
  />
{/if}
{#if paste}
  <PasteDialog
    initial={paste.text}
    choices={song ? pasteChoices(newSongProfile(), profile) : pasteChoices(newSongProfile())}
    canAppend={!!song}
    profileId={newSongProfile().id}
    limit={(slot) => charLimitAt(newSongProfile(), slot)}
    maxChords={newSongProfile().maxChordsPerPlayer}
    gapMs={newSongProfile().scoreBookGapMs}
    replaceTarget={song && activeTrackId && !lockedIds.has(activeTrackId) ? trackLabel(activeTrackId) : undefined}
    mayopen={() => askReplaceSong("song")}
    onopen={(next, noVolume) => {
      openSong(importColors(next), "");
      noteNoVolume(noVolume);
      noteSummary();
      offerOffgrid(next);
    }}
    onappend={(next, noVolume) => {
      const before = history?.song;
      appendPasted(next);
      if (history && history.song !== before) {
        noteNoVolume(appendedIds(next, noVolume, history.song));
        noteSummary();
      }
      offerOffgrid(next);
    }}
    onpasteat={song && labs.on && PASTE_AT_ON ? (next) => openPasteAt(undefined, { song: asThisGame(next), name: "MML@" }) : undefined}
    onreplace={(text) => {
      const before = history?.song;
      if (activeTrackId) editText(activeTrackId, text, "paste");
      if (activeTrackId && history && history.song !== before) noteNoVolume(replacedIds(history.song, activeTrackId, text));
    }}
    onclose={() => (paste = undefined)}
  />
{/if}

{#if voicing && song && activeTrackId}
  <VoiceDialog
    selected={voicing.selected}
    current={trackLabel(activeTrackId)}
    targets={song.tracks.filter((tr) => tr.id !== activeTrackId).map((tr) => ({ id: tr.id, label: trackLabel(tr.id) }))}
    siblings={scoreTrackIds().filter((id) => id !== activeTrackId).map((id) => ({ id, label: trackLabel(id) }))}
    initialMode={voicing.selected > 0 ? "move" : voicePrefs.mode}
    initialOrder={voicePrefs.order}
    preview={previewVoice}
    onapply={applyVoice}
    onclose={() => (voicing = undefined)}
  />
{/if}

{#if slide && song}
  {@const sl = slide}
  {@const f = fusedOf(sl)}
  <SlideDialog
    song={f.song}
    picked={f.picked}
    target={sl.target}
    initial={sl.initial}
    initialExcluded={sl.excluded}
    colors={trackColors(sl.redo?.base ?? song, scoreGroups(sl.redo?.base ?? song, chordsOf), colorScheme, paletteTheme)}
    title={sl.redo?.title}
    onrestore={sl.redo ? () => restoreFromDialog(sl.redo) : undefined}
    {profile}
    instrumentOf={(id) => (song ? instrumentIdOf(song, id) : undefined)}
    {...sl.strings ? { stringOf: (n: Note) => sl.strings?.get(n.id) } : {}}
    locked={lockedIds}
    onapply={applySlide}
    onclose={() => (slide = undefined)}
  />
{/if}
{#if grace && song}
  {@const g = grace}
  {@const f = fusedOf(g)}
  <GraceDialog
    song={f.song}
    picked={f.picked}
    target={g.target}
    initial={g.initial}
    title={g.redo?.title}
    onrestore={g.redo ? () => restoreFromDialog(g.redo) : undefined}
    {profile}
    locked={lockedIds}
    {...g.tab ? { tab: g.tab } : {}}
    tabOf={g.tabOf}
    initialExcluded={g.excluded}
    colors={trackColors(g.redo?.base ?? song, scoreGroups(g.redo?.base ?? song, chordsOf), colorScheme, paletteTheme)}
    stringOf={(n) => g.strings?.get(n.id)}
    instrumentOf={(id) => {
      const tr = song?.tracks.find((x) => x.id === id);
      if (!song || !tr) return undefined;
      const ref = trackInstrument(song, tr);
      return canonicalOf(ref.canonical, ref.program, ref.packId) ?? ref.canonical;
    }}
    onapply={applyGrace}
    onclose={() => (grace = undefined)}
  />
{/if}
{#if trill && song}
  {@const g = trill}
  {@const f = fusedOf(g)}
  <TrillDialog
    song={f.song}
    picked={f.picked}
    target={g.target}
    initial={g.initial}
    title={g.redo?.title}
    onrestore={g.redo ? () => restoreFromDialog(g.redo) : undefined}
    {profile}
    locked={lockedIds}
    {...g.tab ? { tab: g.tab } : {}}
    tabOf={g.tabOf}
    initialExcluded={g.excluded}
    colors={trackColors(g.redo?.base ?? song, scoreGroups(g.redo?.base ?? song, chordsOf), colorScheme, paletteTheme)}
    stringOf={(n) => g.strings?.get(n.id)}
    instrumentOf={(id) => (song ? instrumentIdOf(song, id) : undefined)}
    onapply={applyTrill}
    onclose={() => (trill = undefined)}
  />
{/if}
{#if labDialog && song}
  {@const d = labDialog}
  {@const f = fusedOf(d)}
  <LabNoteDialog
    kind={d.kind}
    song={f.song}
    picked={f.picked}
    target={d.target}
    {profile}
    locked={lockedIds}
    {...d.positions ? { positionOf: (n: Note) => d.positions?.get(n.id) } : {}}
    onapply={(result, label) => applyLab(unfuse(fusedOf(d), result), label)}
    onclose={() => (labDialog = undefined)}
  />
{/if}
{#if stemOpen && song}
  <StemExportDialog {song} {groups} {activeTrackId} info={engine.stemTracks(song)} labels={stemLabels(song)} onsave={startStems} onclose={() => (stemOpen = false)} />
{/if}
{#if referenceCutOpen && cutSession}
  <ReferenceCutDialog
    {engine}
    session={cutSession}
    limits={referenceCutLimits()}
    bars={cutBars}
    {themeKey}
    current={reference && referenceFile ? { file: referenceFile, duration: reference.duration, peaks: referencePeaks } : undefined}
    incoming={cutIncoming}
    onbaked={useBakedReference}
    onsave={saveBakedReference}
    onbakesong={bakeSongForCut}
    onclose={() => {
      referenceCutOpen = false;
      cutIncoming = [];
    }}
  />
{/if}
{#if rollRecordOpen && song && (viewMode === "roll" || viewMode === "tab")}
  {@const loopSpan = loop ? recordSpan(song, loop) : undefined}
  {@const wholeSpan = recordSpan(song, undefined)}
  {@const recordSong = song}
  <RollRecordDialog
    view={viewMode}
    loopText={loopSpan?.bars ? rollRecordBarsText(loopSpan.bars[0], loopSpan.bars[1]) : undefined}
    loopSeconds={loopSpan ? recordSeconds(loopSpan) : undefined}
    songSeconds={wholeSpan ? recordSeconds(wholeSpan) : 0}
    bars={songBars(song)}
    barsStart={rollRecordBarsStart}
    barsSeconds={(first, last) => {
      const span = barsSpan(recordSong, [first, last]);
      return span?.bars ? { seconds: recordSeconds(span), bars: span.bars } : undefined;
    }}
    barsText={rollRecordBarsText}
    hasReference={!!reference}
    referenceOn={!!reference && reference.volume > 0}
    hasVideo={!!video}
    phase={rollRecordPhase}
    error={rollRecordError}
    onstart={(settings) => void startRollRecord(settings)}
    onstop={() => void finishRollRecord("stop")}
    onsave={() => void saveRollRecord()}
    onclose={closeRollRecord}
    scene={rollRecordScene}
    onscenelook={setSceneLook}
    onscenepick={(file) => void pickSceneImage(file)}
    onsceneclear={clearSceneImage}
    preview={drawScenePreview}
    hasChords={!!chordRow.view}
  />
{/if}
{#if loudnessOpen && song && referencePower}
  <LoudnessCompareDialog
    {song}
    {profile}
    power={referencePower}
    align={referenceAlign}
    offsetMs={reference?.offsetMs ?? 0}
    {loop}
    now={nowAt}
    {playing}
    onseek={seekTo}
    onfix={openVolumeFor}
    onfitall={labs.on ? applyVolumeFit : undefined}
    onfittempo={labs.on ? (from, to) => openTempoFit([from, to ?? songDrift(song!).at(-1)?.bar ?? from]) : undefined}
    onclose={() => (loudnessOpen = false)}
  />
{/if}
{#if memoPanelOpen && song}
  <MemoPanel
    {song}
    now={nowAt}
    onseek={seekTo}
    ondone={(id, done) => memoLocked(id) || runIfChanged(setMemoDone(id, done, t("ui.memoDone")))}
    onedit={openMemoEdit}
    onadd={openMemoAdd}
    onmemo={(id) => runIfChanged(setMarkerMemo(id, true, t("ui.markerToMemo")))}
    onclose={() => (memoPanelOpen = false)}
    colors={trackColors(song, scoreGroups(song, chordsOf), colorScheme, paletteTheme, appearance.calm)}
  />
{/if}
{#if memoEdit && song}
  {@const m = memoEditing}
  <MemoEditDialog
    where={memoWhere(song.timeSig, m ?? memoEdit)}
    existing={m ? { text: memoText(m), done: !!m.done } : undefined}
    track={m?.trackId !== undefined ? (song.tracks.find((tr) => tr.id === m.trackId)?.name ?? "") : undefined}
    onapply={applyMemo}
    onremove={m ? () => removeMemo(m.id) : undefined}
    onmarker={m && m.trackId === undefined ? () => memoToMarker(m.id) : undefined}
    onclose={() => (memoEdit = undefined)}
  />
{/if}
{#if gate && song}
  {@const g = gate}
  {@const f = fusedOf(g)}
  <GateDialog
    song={f.song}
    picked={f.picked}
    target={g.target}
    initial={g.initial}
    title={g.redo?.title}
    onrestore={g.redo ? () => restoreFromDialog(g.redo) : undefined}
    {profile}
    locked={lockedIds}
    onlisten={listenGate}
    onapply={applyGate}
    onclose={() => (gate = undefined)}
  />
{/if}
{#if bend && song}
  {@const b = bend}
  {@const f = fusedOf(b)}
  <BendDialog
    song={f.song}
    picked={f.picked}
    target={b.target}
    initial={b.initial}
    initialExcluded={b.excluded}
    colors={trackColors(b.redo?.base ?? song, scoreGroups(b.redo?.base ?? song, chordsOf), colorScheme, paletteTheme)}
    title={b.redo?.title}
    onrestore={b.redo ? () => restoreFromDialog(b.redo) : undefined}
    {profile}
    instrumentOf={(id) => (song ? instrumentIdOf(song, id) : undefined)}
    {...b.strings ? { stringOf: (n: Note) => b.strings?.get(n.id) } : {}}
    locked={lockedIds}
    onapply={applyBend}
    onclose={() => (bend = undefined)}
  />
{/if}
{#if reverbDialog && song}
  {@const d = reverbDialog}
  <ReverbDialog {song} trackId={d.trackId} picked={d.picked} {profile} locked={lockedIds} onapply={applyLab} onclose={() => (reverbDialog = undefined)} />
{/if}
{#if arpeggio && song}
  {@const arpFused = fusedOf(arpeggio)}
  {@const arpSong = arpFused.song}
  {@const arpTrack = arpSong.tracks.find((tr) => tr.id === arpeggio?.trackId)}
  {#if arpTrack}
    <ArpeggioDialog
      song={arpSong}
      initial={arpeggio.initial}
      title={arpeggio.redo?.title}
      onrestore={arpeggio.redo ? () => restoreFromDialog(arpeggio?.redo, true) : undefined}
      trackId={arpTrack.id}
      picked={arpFused.picked}
      target={arpeggio.target}
      {division}
      lengthRange={profile.length}
      {tupletLength}
      range={trackSoundingRange(profile, arpSong, arpTrack, canonicalOf)}
      maxTracks={maxChordsOf(profile, song.players.find((p) => p.id === arpTrack.playerId)?.instrument.canonical)}
      locked={lockedIds}
      colorsFor={(s) => trackColors(s, scoreGroups(s, chordsOf), colorScheme, paletteTheme, appearance.calm)}
      tabStrings={arpeggio.tab ? tabStringsOf(arpSong.tracks.filter((tr) => tr.playerId === arpTrack.playerId && !tr.mute), tuning) : undefined}
      onapply={applyArpeggio}
      onclose={() => (arpeggio = undefined)}
    />
  {/if}
{/if}
{#if madeRestoreOpen && song}
  <MadeRestoreDialog
    {song}
    records={madeRestoreOpen.records}
    locked={lockedIds}
    colors={trackColors(song, scoreGroups(song, chordsOf), colorScheme, paletteTheme, appearance.calm)}
    onapply={applyMadeRestorePlan}
    onclose={() => (madeRestoreOpen = undefined)}
  />
{/if}
{#if keyFitOpen && song}
  <KeyFitDialog
    scopes={[
      ...(pickedNotes().length > 0 ? [{ id: "selection" as const, label: t("ui.scopeSelection", { count: pickedNotes().length }) }] : []),
      ...(activeTrackId ? [{ id: "track" as const, label: t("ui.scopeTrack") }, { id: "score" as const, label: t("ui.scopeScore") }] : []),
      { id: "song", label: t("ui.scopeSong") },
    ]}
    initialScope={keyFitOpen.scope}
    loopBars={loop ? barsOfRange(song.timeSig, ...loopRat()!) : undefined}
    check={checkKeyFit}
    onapply={applyKeyFit}
    onclose={() => (keyFitOpen = undefined)}
  />
{/if}
{#if keyModeOpen && song}
  <KeyModeDialog
    scopes={[
      ...(pickedNotes().length > 0 ? [{ id: "selection" as const, label: t("ui.scopeSelection", { count: pickedNotes().length }) }] : []),
      ...(activeTrackId ? [{ id: "track" as const, label: t("ui.scopeTrack") }, { id: "score" as const, label: t("ui.scopeScore") }] : []),
      { id: "song", label: t("ui.scopeSong") },
    ]}
    initialScope={keyModeOpen.scope}
    loopBars={loop ? barsOfRange(song.timeSig, ...loopRat()!) : undefined}
    segmentsFor={keyModeSegmentsFor}
    check={checkKeyMode}
    onapply={applyKeyMode}
    onclose={() => (keyModeOpen = undefined)}
  />
{/if}
{#if listenOpen && song && !shell2}
  <ListenMixPanel
    {song}
    values={listenDb}
    gameLike={listenGame}
    trackName={trackLabel}
    locked={lockedIds}
    pendingNote={listenPending}
    onchange={(id, db) => (listenDb = withListenDb(listenDb, id, db))}
    ongamelike={(on) => (listenGame = on)}
    onmove={moveListenToV}
    onclose={() => (listenOpen = false)}
    volumeStep={volumeStepper}
  />
{/if}
{#if volumeSheet && song && song.tracks.length > 0}
  <VolumeScopeSheet
    {song}
    {groups}
    scope={volumeSheet}
    {colors}
    trackName={trackLabel}
    volumeStep={volumeStepper}
    onscope={(scope) => (volumeSheet = scope)}
    onpicktrack={(id) => trackActions.select(id)}
    onbulk={() => volumeSheet && openVolumeOf(scopeGroup(groups, volumeSheet))}
    onclose={() => (volumeSheet = undefined)}
    notice={volumeNote && volumeNote === compactNote ? volumeNote : undefined}
    bars={selectedBars ? barsOfScope : undefined}
  />
{/if}
{#if volumeOpen}
  <VolumeDialog
    scopes={[
      ...(pickedNotes().length > 0 ? [{ id: "selection" as const, label: t("ui.scopeSelection", { count: pickedNotes().length }) }] : []),
      ...(activeTrackId ? [{ id: "track" as const, label: t("ui.scopeTrack") }, { id: "score" as const, label: t("ui.scopeScore") }] : []),
      { id: "song", label: t("ui.scopeSong") },
    ]}
    initialScope={volumeOpen.scope}
    initialVol={volumeOpen.vol}
    cell={volumeOpen.cell}
    initialChange={volumeOpen.change}
    loopBars={song && loop ? barsOfRange(song.timeSig, ...loopRat()!) : undefined}
    {profile}
    held={fadeOn()}
    scatter
    check={checkVolume}
    onapply={applyVolume}
    onclose={() => (volumeOpen = undefined)}
  />
{/if}
<VoiceTip />
<MenuTip />
<ChordRowPopups onaccomp={song && labs.on ? openAccomp : undefined} onreharm={canReharm ? reharmLabel : undefined} locked={rollRecording} />
{#if barMenu && song && labs.on && PASTE_AT_ON}
  {@const bar = barMenu.bar}
  <BarMenu
    x={barMenu.x}
    y={barMenu.y}
    title={t("ui.barMenuTitle", { bar })}
    items={[
      { label: t("ui.pasteAtHereMenu"), title: t("ui.labPasteAtHelp"), run: () => openPasteAt(bar) },
      { label: t("ui.barLines") + "…", title: t("ui.barLinesHelp"), run: () => (barLinesOpen = { bar }) },
      ...(rollRecording ? [] : (["printLine", "printPage", "printClear"] as const).map((id) => ({ label: t(`cmd.event.${id}`), title: t("ui.printBreaksHelp"), run: () => void putPrintBreak(barStart(song!.timeSig, bar), PRINT_BREAK_KIND[id]) }))),
      ...(rollRecording ? [] : [{ label: t(chordRowOn() ? "ui.chordRowHide" : "ui.chordRowShow"), title: t("ui.labChordRowHelp"), run: () => void switchChordRow() }]),
    ]}
    onclose={() => (barMenu = undefined)}
  />
{/if}
{#if pasteAtOpen && song && labs.on && PASTE_AT_ON}
  <PasteAtDialog
    {song}
    {profile}
    {fileName}
    accept={[...PROJECT_EXTENSIONS, ".mml", ".mmi", ".txt"].join(",")}
    initialBar={pasteAtOpen.bar}
    cursorBar={cursor !== undefined ? barAt(song.timeSig, editCursor()!) : undefined}
    initialSource={pasteAtOpen.source}
    readFile={readPasteSource}
    readText={readPasteText}
    onapply={applyPasteAt}
    onclose={() => (pasteAtOpen = undefined)}
  />
{/if}
{#if takeBarsOpen && takeGroup && song}
  <TakeBarsDialog
    group={takeGroup}
    edited={takes.state(song, takeGroup).kind === "edited"}
    {song}
    busy={recordFlow.busy || tapEntry.active}
    onchoose={(id) => void takes.choose(takeGroup!, id)}
    onbar={(bar, id) => void takes.chooseBar(takeGroup!, bar, id)}
    onclose={() => (takeBarsOpen = false)}
  />
{/if}
{#if deleteBarsOpen && song}
  <DeleteBarsDialog
    loopBars={loop ? barsOfRange(song.timeSig, ...loopRat()!) : undefined}
    check={(bars) => checkDeleteBars(song!, bars)}
    referencePlan={(bars) => deleteReferencePlan(song!, barSpans(song!, bars))}
    videoPlan={(bars) => deleteVideoPlan(song!, barSpans(song!, bars))}
    onapply={applyDeleteBars}
    onclose={() => (deleteBarsOpen = false)}
  />
{/if}
{#if chordAttOpen}
  <ChordAttenuationDialog
    scopes={[
      ...(pickedNotes().length > 0 ? [{ id: "selection" as const, label: t("ui.scopeSelection", { count: pickedNotes().length }) }] : []),
      ...(activeTrackId ? [{ id: "track" as const, label: t("ui.scopeTrack") }, { id: "score" as const, label: t("ui.scopeScore") }] : []),
      { id: "song", label: t("ui.scopeSong") },
    ]}
    initialScope={chordAttOpen.scope}
    initial={chordAttOpen.prefs}
    loopBars={song && loop ? barsOfRange(song.timeSig, ...loopRat()!) : undefined}
    {profile}
    check={checkChordAtt}
    onapply={applyChordAtt}
    onclose={() => (chordAttOpen = undefined)}
  />
{/if}
{#if retuning}
  <RetuneDialog current={scoreTuning} check={checkRetune} onapply={applyRetune} onclose={() => (retuning = false)} />
{/if}
{#if customTuning}
  <CustomTuningDialog initial={tuningStrings(scoreTuning)} onapply={(strings) => setScoreTuning({ tuning: CUSTOM_TUNING, strings })} onclose={() => (customTuning = false)} />
{/if}
{#if pickOpen && song}
  <PickNotesDialog
    scopes={[
      ...(pickedNotes().length > 0 ? [{ id: "selection" as const, label: t("ui.scopeSelection", { count: pickedNotes().length }) }] : []),
      ...(loop ? [{ id: "loop" as const, label: t("ui.pickScopeLoop") }] : []),
      ...(activeTrackId ? [{ id: "score" as const, label: t("ui.scopeScore") }] : []),
      ...(viewMode === "roll" ? [{ id: "song" as const, label: t("ui.scopeSong") }] : []),
    ]}
    initialScope={viewMode === "tab" && pickOpen.scope === "song" ? "score" : pickOpen.scope}
    volumeMax={profile.volume.max}
    count={countPick}
    onpick={applyPick}
    onclose={() => (pickOpen = undefined)}
  />
{/if}
{#if accomp && song}
  {@const ac = accomp}
  {@const base = ac.redo?.base ?? song}
  <AccompDialog
    song={base}
    {profile}
    targets={ac.targets}
    trackId={ac.trackId}
    room={(id) => accompRoom(base, id)}
    initial={ac.initial}
    title={ac.redo?.title}
    onrestore={ac.redo ? () => restoreFromDialog(ac.redo) : undefined}
    canWrite={(d) => canWriteExactly(d, profile.length)}
    {canonicalOf}
    listening={accompListening}
    onlisten={(preview, range) => void listenAccomp(preview, range)}
    onfollow={followAccomp}
    onstop={stopAccomp}
    onapply={applyAccomp}
    onclose={() => {
      stopAccomp();
      accomp = undefined;
    }}
  />
{/if}
{#if sectionOrder && song}
  {@const so = sectionOrder}
  <SectionOrderDialog
    song={so.song}
    start={so.start}
    hasReference={!!reference || !!video}
    listening={orderListening}
    playAt={previewingOf === "order" ? playback.playhead(orderSong) : undefined}
    onlisten={(what) => void listenOrder(what)}
    onstop={stopOrder}
    onshow={jumpTo}
    onopen={openReordered}
    onkeep={(state) => {
      // 새 곡으로 연 뒤에 닫히면 history가 새 곡 것이라 기억하지 않는다
      if (history?.song === so.song) sectionOrderKept = { history, state };
    }}
    onclose={() => {
      stopOrder();
      sectionOrder = undefined;
    }}
  />
{/if}
{#if chordStart && song}
  {@const cs = chordStart}
  <ChordStartDialog
    song={cs.base}
    bare={cs.bare}
    {profile}
    trackId={cs.trackId}
    room={accompRoom}
    canWrite={(d) => canWriteExactly(d, profile.length)}
    {canonicalOf}
    origin={cs.reopen?.origin ?? ZERO}
    reopen={cs.reopen}
    title={cs.redo?.title}
    melodyLocked={!!cs.redo && lockedIds.has(cs.trackId)}
    listening={accompListening}
    onlisten={(preview, range) => void listenAccomp(preview, range)}
    onfollow={followAccomp}
    onstop={stopAccomp}
    onchord={soundChord}
    onapply={applyChordStart}
    onrestore={cs.redo ? () => restoreFromDialog(cs.redo) : undefined}
    onaccomp={cs.redo ? () => reeditAccomp(cs.redo!.record, true) : undefined}
    onclose={() => {
      stopAccomp();
      chordStart = undefined;
    }}
  />
{/if}
{#if reharm && song}
  <ReharmPopup
    {song}
    {profile}
    at={reharm.at}
    anchor={reharm.anchor}
    locked={lockedIds}
    colors={trackColors(song, scoreGroups(song, chordsOf), colorScheme, paletteTheme)}
    room={accompRoom}
    canWrite={(d) => canWriteExactly(d, profile.length)}
    listening={accompListening}
    onlisten={(preview, range) => void listenAccomp(preview, range)}
    onstop={stopAccomp}
    onapply={applyReharm}
    onclose={() => {
      stopAccomp();
      reharm = undefined;
    }}
  />
{/if}
{#if pedal && song}
  {@const pd = pedal}
  {@const base = pd.redo?.base ?? song}
  <PedalDialog
    song={base}
    {profile}
    locked={lockedIds}
    targets={pd.targets}
    tab={pd.tab}
    initial={pd.initial}
    initialExcluded={pd.excluded}
    title={pd.redo?.title}
    onrestore={pd.redo ? () => restoreFromDialog(pd.redo) : undefined}
    colors={trackColors(base, scoreGroups(base, chordsOf), colorScheme, paletteTheme)}
    fadeEnd={(trackId, pitch, start) => pedalFadeEnd(base, trackId, pitch, start)}
    canWrite={(d) => canWriteExactly(d, profile.length)}
    strings={songTabStrings(base)}
    onlegato={pd.redo ? undefined : (from) => (legato = { from })}
    onlisten={listenPedal}
    onapply={applyPedal}
    onclose={() => (pedal = undefined)}
  />
{/if}
{#if lengthFit && song}
  {@const lf = lengthFit}
  {@const base = lf.redo?.base ?? song}
  {@const seats = profile.ensembleSeats}
  <LengthFitDialog
    song={base}
    {profile}
    locked={lockedIds}
    start={lf.start}
    loop={loop && tempoChangeLoop ? { span: { from: loopRat()![0], to: loopRat()![1] }, ...tempoChangeLoop } : undefined}
    initial={lf.initial}
    title={lf.redo?.title}
    onrestore={lf.redo ? () => restoreFromDialog(lf.redo) : undefined}
    reference={reference && !loadingReference ? { name: reference.name, audio: () => engine.referenceBuffer() } : undefined}
    timing={{ tempo: base.tempo, timeSig: base.timeSig, offsetSeconds: (reference?.offsetMs ?? 0) / 1000 }}
    pc={pcEnvironment}
    linked={scriptorOn()}
    drift={(range) => lengthFitDrift(base, range)}
    onfittempo={openTempoFit}
    canWrite={(d) => canWriteExactly(d, profile.length)}
    fadeEnd={(trackId, pitch, start) => pedalFadeEnd(base, trackId, pitch, start)}
    front={seats && base.tracks.length > seats.firstMax ? { count: seats.firstMax, tracks: new Set(scoreGroups(base, chordsOf).flatMap((g) => g.trackIds.slice(0, seats.firstMax))) } : undefined}
    autoVersion={autoVersionPrefs.on}
    listening={lengthFitListening}
    position={() => playback.playhead(lengthFitPending)}
    onlisten={(target, range, at, only) => void listenLengthFit(target, range, at, only)}
    onstop={stopLengthFit}
    onapply={applyLengthFit}
    onclose={() => {
      stopLengthFit();
      lengthFit = undefined;
    }}
  />
{/if}
{#if legato && song}
  {@const again = legato.redo}
  <LegatoDialog
    plan={legatoResult}
    initial={again?.initial}
    from={legato.from}
    title={again?.redo.title}
    target={again?.target}
    onrestore={again ? () => restoreFromDialog(again.redo) : undefined}
    onlisten={listenLegato}
    onapply={applyLegato}
    onclose={() => (legato = undefined)}
  />
{/if}
{#if lengthSetOpen && song}
  <LengthSetDialog
    count={lengthSetOpen.ids.size}
    limit={gridLimit}
    tuplet={tupletLength}
    current={lengthSetCurrent}
    check={checkLengthSet}
    onapply={applyLengthSet}
    onclose={() => (lengthSetOpen = undefined)}
  />
{/if}
{#if barLinesOpen && song}
  <BarLineDialog
    loopBars={loop ? barsOfRange(song.timeSig, ...loopRat()!) : undefined}
    initialBar={barLinesOpen.bar}
    lastBar={songLastBar}
    check={checkBarLines}
    onapply={applyBarLines}
    onclose={() => (barLinesOpen = undefined)}
  />
{/if}
{#if snapOpen && song}
  <SnapDialog
    picked={pickedNotes().length}
    played={pickedNotes().filter((n) => playedOf(n)).length}
    labsOn={labs.on}
    limit={profile.length}
    {gridLimit}
    check={checkSnap}
    onapply={applyNoteSnap}
    onclose={() => (snapOpen = false)}
  />
{/if}
{#if transposing}
  <TransposeDialog
    scopes={[
      ...(pickedNotes().length > 0 ? [{ id: "selection" as const, label: t("ui.scopeSelection", { count: pickedNotes().length }) }] : []),
      ...(activeTrackId ? [{ id: "track" as const, label: t("ui.scopeTrack") }, { id: "score" as const, label: t("ui.scopeScore") }] : []),
      { id: "song", label: t("ui.scopeSong") },
    ]}
    initialScope={transposing.scope}
    loopBars={song && loop ? barsOfRange(song.timeSig, ...loopRat()!) : undefined}
    hasKeys={(song?.keys?.length ?? 0) > 0}
    check={checkTranspose}
    onapply={applyTranspose}
    onclose={() => (transposing = undefined)}
  />
{/if}

{#if showKeymap}
  <KeymapDialog
    store={keymapStore}
    presetsOn
    appVersion={__MMLCE_BUILD__.version}
    onchange={setKeymap}
    onexport={(text, name) => void saveTextFile(text, name)}
    onclose={() => (showKeymap = false)}
  />
{/if}

{#if settings && settingsFile}
  <SettingsDialog
    {packs}
    {backup}
    oncleardrivebackups={() => void removeDriveBackups()}
    onhidescriptor={() => {
      hideScriptor();
      flash(t("ui.scriptorHidden"));
    }}
    stored={storedPacks}
    {loadingPack}
    basic={{ state: basicState, stored: basicStored }}
    ongetbasic={() => void getBasic()}
    onbasicon={(on: boolean) => void setBasicOn(on)}
    onremovebasic={() => void removeBasic()}
    onremovepack={removePack}
    onmovepack={movePack}
    onaddpack={() => packInput.click()}
    {masterVolume}
    onvolume={setMasterVolume}
    {instrumentGains}
    ongain={setInstrumentGain}
    {syncOffsetMs}
    onsync={setSyncOffset}
    tapEngine={engine}
    onsyncbegin={() => {
      // 눌러서 맞추기: 재는 동안 곡 재생·녹음은 멈춘다
      if (recordFlow.busy || tapEntry.busy) endRecording();
      stop();
    }}
    initialTapSync={settings.tapSync ?? false}
    onaudioreport={() => engine.audioReport()}
    onaudiorebuild={() => {
      audioChanged = false;
      return engine.rebuildNow();
    }}
    {lightKeys}
    onlightkeys={toggleLightKeys}
    {midiKeys}
    {colorScheme}
    {appearance}
    onappearance={setAppearance}
    oncolorscheme={setColorScheme}
    onkeymap={() => {
      settings = undefined;
      showKeymap = true;
    }}
    onabout={() => {
      settings = undefined;
      about = true;
    }}
    {editorMax}
    {editorLimit}
    oneditormax={setEditorMax}
    {settingsFile}
    initial={settings.section}
    initialOther={settings.other ?? false}
    onclose={() => (settings = undefined)}
  />
{/if}

{#if about}
  <AboutDialog
    {beforeUpdate}
    onreloadanyway={reloadWithoutSaving}
    onnotes={() => (releaseNotes = "waiting")}
    onclose={() => (about = false)}
  />
{/if}

{#if releaseNotes}
  <ReleaseNotesDialog
    version={releaseNotes === "current" ? __MMLCE_BUILD__.version : (pwa.newVersion ?? "")}
    current={releaseNotes === "current"}
    onclose={() => (releaseNotes = undefined)}
  />
{/if}

{#if recoverOpen}
  <RecoverDialog {works} elsewhere={worksElsewhere} {backup} onrestore={restoreWork} onforget={removeWork} onclose={() => (recoverOpen = false)} />
{/if}
{#if eventEdit && eventInfo}
  <EventDialog
    kind={eventEdit.kind}
    where={eventInfo.where}
    tempoRange={profile.tempo}
    tempo={eventInfo.tempo}
    meter={eventInfo.meter}
    marker={eventInfo.marker}
    cutName={cutMarkerOn ? t("ui.cutMarkerName") : undefined}
    keySig={eventInfo.keySig}
    suggest={keySuggestion()}
    suggestFirst={!!eventEdit.suggest}
    atStart={eventInfo.atStart}
    fold={tempoFoldOn() ? (bpm) => foldOffer(bpm, profile.tempo) : undefined}
    onapply={applyEvent}
    onclose={() => (eventEdit = undefined)}
  />
{/if}
{#if tempoChangeOpen && song}
  <TempoChangeDialog
    onscale={labs.on ? openTimeScale : undefined}
    loopBars={tempoChangeLoop?.bars}
    loopRange={tempoChangeLoop?.range}
    bpmsOf={tempoChangeBpms}
    tempoRange={profile.tempo}
    onapply={changeAllTempos}
    onclose={() => (tempoChangeOpen = false)}
  />
{/if}
{#if tempoRampOpen && song}
  <TempoRampDialog
    loopBars={tempoChangeLoop?.bars}
    loopRange={tempoChangeLoop?.range}
    notesRange={tempoRampNotes?.label}
    cursorBar={tempoRampCursorBar}
    tempoRange={profile.tempo}
    limit={widestLimit(profile)}
    splitPending={pendingItem(profile, "tieSplit")?.note}
    preview={previewTempoRamp}
    onapply={applyTempoRamp}
    onclose={() => (tempoRampOpen = false)}
  />
{/if}
{#if versionsOpen && song}
  {#snippet driveBackupList()}
    <DriveBackups fileId={async () => (await driveLinkOf(workId))?.fileId} onrestore={restoreDriveBackup} onopen={openDriveBackup} onremove={removeDriveBackup} />
  {/snippet}
  <VersionsDialog
    {snapshots}
    profileId={profile.id}
    profileName={(id) => t(`ui.profileName.${id}` as MessageKey)}
    defaultName={snapshotDefaultName()}
    onsave={saveSnapshot}
    onrestore={restoreSnapshot}
    onrename={renameSnapshotById}
    onremove={removeSnapshotById}
    onremoveautos={() => void removeAutoSnapshots()}
    autoOff={!autoVersionPrefs.on}
    onsettings={() => {
      closeVersions();
      settings = { section: "save" };
    }}
    onclose={closeVersions}
    compare={compareSnapshot}
    listening={versionListening}
    onlisten={(id) => void listenSnapshot(id)}
    onstoplisten={stopSnapshotListen}
    onoverlay={overlaySnapshot}
    ongo={goToVersionBar}
    ontake={takeSnapshotTrack}
    {undoLabels}
    {redoLabels}
    onstep={stepHistoryTo}
    extra={driveAutoShown() ? driveBackupList : undefined}
  />
{/if}
{#if templatesOpen}
  <TemplatesDialog
    kind={templatesOpen}
    templates={templateList}
    hasSong={!!song}
    playerName={activePlayer?.name}
    trackName={activeTrack?.name}
    onkind={(k) => (templatesOpen = k)}
    onuse={useTemplate}
    onsavesong={saveSongTemplate}
    onsavetrack={saveTrackTemplate}
    onrename={renameTemplate}
    onremove={removeTemplate}
    onexport={exportTemplate}
    onimport={(f) => void importTemplate(f)}
    onclose={() => (templatesOpen = undefined)}
  />
{/if}
{#if sectionCopyOpen && song}
  <SectionCopyDialog
    fromBar={sectionCopyOpen.fromBar}
    toBar={sectionCopyOpen.toBar}
    lastBar={songLastBar}
    hasMarkers={sectionMarkers(song.markers).length > 0}
    preview={previewSectionCopy}
    onapply={applySectionCopy}
    onclose={() => (sectionCopyOpen = undefined)}
  />
{/if}
{#if markerListOpen && song}
  <MarkerListPanel
    {song}
    now={nowAt}
    songEnd={songEndAt}
    onseek={jumpTo}
    onloop={(from, to) => {
      setLoop([toFloat(from), toFloat(to)]);
      loopExact = [from, to];
    }}
    oncopy={(a, b) => openSectionCopy([a, b])}
    oncut={cutMarkerOn ? (m, on) => runIfChanged(setMarkerCut(m.id, m.at, on, cutNames(), t("ui.labCutMarker"))) : undefined}
    onpause={cutMarkerOn ? (m, on) => runIfChanged(setMarkerPause(m.id, m.at, on, cutNames(), t("ui.bookTurn"))) : undefined}
    onremove={(m) => runIfChanged(removeMarker(m.id, t("ui.markerDelete")))}
    onorder={labs.on && canSectionOrder ? openSectionOrder : undefined}
    onclose={() => (markerListOpen = false)}
  />
{/if}
{#if tempoListOpen && song}
  <TempoListPanel
    {song}
    tempoRange={profile.tempo}
    loop={loopRat()}
    now={nowAt}
    missing={tempoMissing}
    onseek={jumpTo}
    onset={(at, bpm) => runIfChanged(setTempoAt(at, bpm, t("ui.tempoListEdit")))}
    onremove={removeListedTempos}
    onchange={(ats, change) => runIfChanged(changeTemposAt(ats, change, t("ui.tempoListEdit")))}
    onremovesame={removeListedSame}
    oninsert={() => openEventAtCursor("tempo")}
    onfill={() => runIfChanged(fillScoreTempo(t("ui.tempoFillScores")))}
    onclose={() => (tempoListOpen = false)}
  />
{/if}
{#if fermataOpen && song}
  <FermataDialog
    range={fermataOpen.label}
    source={fermataOpen.source}
    tempoRange={profile.tempo}
    limit={widestLimit(profile)}
    preview={previewFermata}
    onapply={applyFermata}
    onclose={() => (fermataOpen = undefined)}
  />
{/if}
{#if tempoSnapOpen && song}
  {@const kind = tempoSnapOpen}
  <TempoSnapDialog
    {kind}
    loopBars={tempoChangeLoop?.bars}
    loopRange={tempoChangeLoop?.range}
    limit={widestLimit(profile)}
    tempoRange={profile.tempo}
    preview={(target, settings) => previewTempoSnap(kind, target, settings)}
    onapply={(target, settings) => applyTempoSnap(kind, target, settings)}
    measure={kind === "snap" ? tempoSnapFar : undefined}
    onfit={labs.on
      ? () => {
          tempoSnapOpen = undefined;
          openTempoFit();
        }
      : undefined}
    canFold={tempoFoldOn()}
    onjump={seek}
    onclose={() => (tempoSnapOpen = undefined)}
  />
{/if}
{#if tempoFitOpen && song && labs.on}
  <TempoFitDialog
    bars={tempoFitBars}
    loopBars={tempoChangeLoop?.bars}
    loopRange={tempoChangeLoop?.range}
    limit={widestLimit(profile)}
    tempoRange={profile.tempo}
    firstBars={() => (history ? firstDriftBars(songDrift(history.song)) : undefined)}
    preview={previewTempoFit}
    onapply={applyTempoFit}
    onjump={seekTo}
    onclose={() => (tempoFitOpen = false)}
  />
{/if}
{#if instrumentKeyOpen && song && labs.on}
  <InstrumentKeyDialog
    {song}
    {profile}
    slots={instrumentKeySlots}
    initialCase={instrumentKeyStart.case}
    onput={instrumentKeyStart.put}
    initialSlot={instrumentKeyStart.slotKey ?? instrumentKeySlots.find((s) => activeTrackId !== undefined && s.slot.trackIds.includes(activeTrackId))?.slot.key}
    sounding={instrumentKeySounding}
    tuning={{ tuning: tuningName, capo }}
    locked={lockedIds}
    {trackLabel}
    hasReference={!!reference || !!video}
    listening={previewing}
    onlisten={listenCase}
    onstoplisten={stopPreview}
    onapply={applyInstrumentKey}
    onclose={closeInstrumentKey}
  />
{/if}
{#if gameMoveOpen && song && gameChoiceOn()}
  <GameMoveDialog
    {song}
    from={gameMoveOpen.from}
    to={gameMoveOpen.to}
    options={gameMoveOptions}
    copyTitle={gameMoveTitle}
    versionName={gameMoveVersion}
    {trackLabel}
    listening={previewing}
    onlisten={(target) => void listenPreview(target, {})}
    onstoplisten={stopPreview}
    onapply={applyGameMove}
    onclose={() => {
      stopPreview();
      gameMoveOpen = undefined;
    }}
  />
{/if}
{#if printOpen && song && labs.on}
  <PrintDialog
    {song}
    {profile}
    {groups}
    {parts}
    view={viewMode}
    partView={viewMode === "staff" && layerNow === "part"}
    shownIds={viewMode === "tab" ? tabTracks().map((tr) => tr.id) : (staffTracks ?? song.tracks.map((tr) => tr.id))}
    colors={trackColors(song, groups, colorScheme, "light", appearance.calm)}
    tuningOf={(playerId) => scoreTuningOf(song!.players.find((p) => p.id === playerId)?.tab) ?? { tuning: tuningName, capo }}
    oninfo={changeSongInfo}
    onbreak={(at, kind) => void putPrintBreak(at, kind)}
    onclearbreaks={() => void runIfChanged(clearPrintBreaks(t("ui.printBreakClear")))}
    onmusicxml={() => saveMusicXml()}
    onclose={() => (printOpen = false)}
  />
{/if}
{#if timeScaleOpen && song && labs.on}
  <TimeScaleDialog
    {song}
    loopBars={tempoChangeLoop?.bars}
    canLoose={labs.on}
    maxLength={profile.length.max}
    preview={(factor, target) => previewTimeScale(song!, factor, target)}
    onapply={applyTimeScale}
    onshow={(view) => void showTimeScaleShort(view)}
    onclose={() => (timeScaleOpen = false)}
  />
{/if}
{#if tempoLengthOpen && song && labs.on}
  <TempoLengthDialog
    loopBars={tempoChangeLoop?.bars}
    loopRange={tempoChangeLoop?.range}
    limit={widestLimit(profile)}
    hasReference={!!reference && !!referencePeaks}
    jumps={tempoLengthJumps}
    preview={previewTempoLength}
    onapply={applyTempoLength}
    onjump={jumpToTempoJump}
    onclose={() => (tempoLengthOpen = false)}
  />
{/if}
{#if fastRunOpen && song}
  <FastRunDialog
    {song}
    {profile}
    places={voicePlaces}
    locked={lockedIds}
    {canonicalOf}
    {colors}
    loopBars={loop ? barsOfRange(song.timeSig, ...loopRat()!) : undefined}
    loopRange={tempoChangeLoop?.range}
    loopSpan={loop ? loopRat() : undefined}
    plan={planVoice}
    ongo={goToVoice}
    onlisten={listenVoicePlace}
    onapply={applyVoiceFix}
    shift={planShift}
    onshift={applyVoiceShift}
    octave={(s, shift, options) => voiceOctaveSong(s, shift, options) ?? s}
    onoctave={applyVoiceOctave}
    onpreview={(edits) => (voiceEdits = edits)}
    onmark={markVoicePlaces}
    onclose={() => (fastRunOpen = false)}
  />
{/if}
{#if songFixOpen && song && labs.on}
  <SongFixDialog
    {song}
    {profile}
    locked={lockedIds}
    {canonicalOf}
    maxChords={chordsOf}
    loopBars={loop ? barsOfRange(song.timeSig, ...loopRat()!) : undefined}
    {colors}
    ongo={goToSongFix}
    onlisten={listenSongFix}
    onapply={applySongFix}
    onopen={(kind) => (kind === "offgrid" ? openOffgrid() : kind === "loose" ? openLoose() : kind === "fold" ? openFoldReview() : openFastRun())}
    onclose={() => (songFixOpen = false)}
  />
{/if}
{#if foldOpen && song}
  <FoldReviewDialog {song} {profile} phrases={folds} instrumentOf={foldInstrumentOf} ongo={goToFold} onlisten={listenFold} onapply={applyFolds} onclose={() => (foldOpen = false)} />
{/if}
{#if tupletRestore && song}
  <RestoreTupletsDialog
    {song}
    locked={lockedIds}
    offer={tupletRestore.offer}
    picked={new Set(pickedNotes().map((n) => n.id))}
    trackId={activeTrackId}
    scope={tupletRestore.scope}
    {trackLabel}
    onapply={(options) => runIfChanged(restoreTupletsSong(options, t("ui.menuRestoreTuplets").replace(/…$/, "")), options.notes || options.tracks ? undefined : "tuplets")}
    onloose={() => openLoose()}
    onclose={() => (tupletRestore = undefined)}
  />
{/if}
{#if loose && song}
  <LooseLengthDialog
    {song}
    trackIds={loose.trackIds}
    locked={lockedIds}
    resume={loose.resume}
    ongo={(trackId, spot) => void goToUnwritable({ trackId, ...spot })}
    onlisten={listenExcerpt}
    onfix={applyLoose}
    onresume={resumeExport}
    onopen={(kind) => (kind === "offgrid" ? openOffgrid() : (tupletRestore = { offer: false, scope: "song" }))}
    onclose={() => (loose = undefined)}
  />
{/if}
{#if offgridOpen && song}
  <OffgridDialog {song} fixes={offgrid} ongo={goToOffgrid} onlisten={listenOffgrid} onfix={applyOffgrid} onclose={() => (offgridOpen = false)} />
{/if}
{#if meterOpen}
  <MeterDialog
    beats={meterDialogInfo.shown.beats}
    unit={meterDialogInfo.shown.unit}
    mainBeats={meterDialogInfo.main.beats}
    mainUnit={meterDialogInfo.main.unit}
    pickup={meterDialogInfo.pickup}
    atStart={meterDialogInfo.atStart}
    fromBar={meterDialogInfo.fromBar}
    showPickup
    onapply={changeMeter}
    onclose={() => {
      meterOpen = false;
      meterFixedAt = undefined;
    }}
  />
{/if}
{#if tupletOpen}
  <TupletDialog tuplet={tupletPrefs.tuplet} limit={profile.length} onapply={applyTuplet} onclose={() => (tupletOpen = false)} />
{/if}

{#if songInfoOpen && song}
  <SongInfoDialog info={songInfoOf(song.meta)} onapply={changeSongInfo} onclose={() => (songInfoOpen = false)} />
{/if}
{#if addScoreOpen}
  <AddScoreDialog initial="piano" instruments={instrumentsOf(profile)} onadd={addNewPlayer} onclose={() => (addScoreOpen = false)} />
{/if}
{#if addTrackFull && addTrackFull.score !== undefined}
  {@const plan = addTrackFull}
  <AddTrackFullDialog
    score={plan.score ?? 0}
    limit={plan.limit}
    instrument={instrumentName(song?.players.find((p) => p.id === plan.playerId)?.instrument.canonical ?? "piano")}
    onnewscore={() => addScoreLike(plan.playerId)}
    onanyway={() => addTrackAt(plan.playerId, plan.after)}
    onclose={() => (addTrackFull = undefined)}
  />
{/if}
{#if mmiImport}
  {@const pending = mmiImport}
  <MmiImportDialog
    song={pending.song}
    chords={songProfile(pending.song).maxChordsPerPlayer}
    chordsOf={mmiChordsOf(pending.song)}
    onopen={(groups) => openMmi(groupMmiPlayers(pending.song, groups), pending.noVolume, pending.name, pending.handle)}
    onclose={() => (mmiImport = undefined)}
  />
{/if}
{#if mmiExportOpen && song}
  <MmiExportDialog {song} onsave={writeMmiFile} onclose={() => (mmiExportOpen = false)} />
{/if}
</ViewGuard>

<div class="app" class:shell2 bind:this={appEl} style:--left-col={plan?.left === "dock" ? `${shellPrefs.leftWidth / 16}rem` : "0px"} style:--right-col={plan?.right === "dock" ? `${shellPrefs.rightWidth / 16}rem` : "0px"}>
<header class="topbar" class:folded={folded.has("menus")} class:phone={folded.has("phone")} bind:this={topbarEl} data-fold={barFold} data-layout={barLayout}>
  {#if folded.has("brand")}
    <!-- 접힌 위 띠: BINOTE 이름 대신 앱 아이콘 -->
    <h1 class="brand-icon" class:gone={folded.has("brandIcon")}><img src="./icon.svg" alt="BINOTE" width="24" height="24" /></h1>
  {:else}
    <h1>BINOTE</h1>
  {/if}
  {#if folded.has("menus")}
    <Menu
      icon="menu"
      guide="menu.folded"
      title={t("ui.menuFolded")}
      tops={foldedTops.map((top) => (top.guide === "menu.play" ? { ...top, extra: playOptionsExtra } : top))}
      items={foldedTail}
    />
    {@render commandFindButton()}
  {:else}
    <Menu label={t("ui.menuFile")} items={fileMenu} guide="menu.file" bar />
    <Menu label={t("ui.menuEdit")} items={editMenu} guide="menu.edit" bar />
    <Menu label={t("ui.menuSong")} items={songMenu} guide="menu.song" bar />
    <Menu label={t("ui.menuView")} items={viewMenu} guide="menu.view" bar />
    <Menu label={t("ui.menuTools")} items={toolsMenu} guide="menu.tools" bar />
    {#if labs.on}<Menu label={t("ui.menuLabs")} items={labsMenu} guide="menu.labs" bar />{/if}
  {/if}
  <input type="file" accept={fileAccept(`${SCORE_FILES},.zip`)} onchange={onOpen} hidden bind:this={openInput} />
  <input type="file" accept={fileAccept(".musicxml,.mxl,.xml")} onchange={onMusicXmlPicked} hidden bind:this={musicXmlInput} />
  <input type="file" accept={fileAccept(PACK_FILES)} multiple onchange={onAddPack} hidden bind:this={packInput} />
  {#if !folded.has("undo")}
    {#if !folded.has("phone")}<span class="divider"></span>{/if}
    <button class="icon" data-guide="edit.undoButton" onclick={undo} disabled={!canUndo} title={t("ui.undo") + hint("edit.undo")} aria-label={t("ui.undo")}><Icon name="undo" /></button>
    <button class="icon" onclick={redo} disabled={!canRedo} title={t("ui.redo") + hint("edit.redo")} aria-label={t("ui.redo")}><Icon name="redo" /></button>
  {/if}
  {#if barSongName}<span class="song-name" title={barSongName}>{barSongName}</span>{/if}
  {#if gameChipAt === "bar"}{@render gameChip()}{/if}
  <span class="spacer"></span>
  <div class="playgroup">
    {#if !folded.has("phone")}
      <button class="icon" onclick={toStart} disabled={!song} title={t("ui.toStart")} aria-label={t("ui.toStart")}><Icon name="skip-back" fill /></button>
    {/if}
    <!-- 재생 단추는 채움을 내려놓았다 (주 동작 채움은 MML로 내보내기 하나). 재생 중일 때만 켜짐 표시 -->
    {#if playing}
      <button class="icon go on" onclick={pause} title={t("ui.pauseHelp")} aria-label={t("ui.pause")}><Icon name="pause" fill /></button>
    {:else}
      <button class="icon go" data-guide="play.start" onclick={playOrOffer} disabled={!song} title={t("ui.play") + hint("play.toggle")} aria-label={t("ui.play")}>
        <Icon name="play" fill />
      </button>
    {/if}
    <button class="icon" onclick={stop} disabled={!playing && !playQueued} title={t("ui.stop") + hint("play.stop")} aria-label={t("ui.stop")}><Icon name="stop" fill /></button>
    {#if !folded.has("phone")}
      <button class="icon" class:on={!!loop} onclick={toggleLoop} disabled={!loop && !loopStash} title={t("ui.loopToggleHelp") + hint("play.loopToggle")} aria-label={t("ui.loopToggle")}>
        <Icon name="repeat" />
      </button>
      <button class="icon" class:on={loopDraw} onclick={() => (loopDraw = !loopDraw)} disabled={!song} title={t("ui.loopDrawHelp")} aria-label={t("ui.loopDraw")} aria-pressed={loopDraw}>
        <Icon name="arrows-h" />
      </button>
      <!-- 새 배치: 템포 표시는 숫자판이 맡으므로 재생 선택 판에 늘 둔다. 전체 음량은 위 띠에 두고, 접힐 때만 판으로 -->
      <Menu icon="gauge" title={t("ui.playOptions")} items={playOptionsMenu} extra={shell2 || folded.has("volume") ? playOptionsExtra : undefined} />
    {/if}
    {#if playRate !== 1}<span class="clock" title={t("ui.playSpeed")}>{speedText}</span>{/if}
    {#if shell2 && song}
      {@render numberPanel(song)}
      <!-- 새 배치도 전체 음량은 숫자판 오른쪽에 늘 보인다 (좁아지면 템포 다음에 재생 선택 판으로 접힌다) -->
      {#if !folded.has("volume")}
        <span class="guide-wrap" data-guide="play.volume"><MasterVolume value={masterVolume} max={MASTER_MAX} title={t("ui.masterVolume")} onchange={setMasterVolume} /></span>
      {/if}
    {:else}
      <!-- 폰 폭은 지금 시간만 (곡 길이는 풍선에). 되돌리기·다시·음량 아이콘이 들어갈 자리를 만든다 -->
      <span class="clock" title={folded.has("phone") ? `${t("ui.clockHelp")} (${clock(totalSeconds)})` : t("ui.clockHelp")}>{clock(clockNow)}{#if !folded.has("phone")} / {clock(totalSeconds)}{/if}</span>
    {/if}
    {#if !shell2 && !folded.has("volume")}
      {#if tempoNow !== undefined}<span class="clock tempo" title={t("ui.tempoNowHelp")}>t{tempoNow}</span>{/if}
      <span class="guide-wrap" data-guide="play.volume"><MasterVolume value={masterVolume} max={MASTER_MAX} title={t("ui.masterVolume")} onchange={setMasterVolume} /></span>
    {/if}
    {#if folded.has("volume")}
      <!-- 좁은 위 띠·폰: 막대가 들어갈 자리가 없으면 음량 아이콘 하나로 줄이고, 누르면 막대가 바로 뜬다 (메뉴를 거치지 않는다) -->
      <span class="guide-wrap" data-guide="play.volume"><Menu icon="volume" title={t("ui.masterVolume")} align="right" items={[]} extra={volumeOnly} /></span>
    {/if}
  </div>
  <span class="spacer"></span>
  <!-- 위 띠가 넘쳐 옆으로 밀려도(좁은 화면·큰 화면 배율) 오른쪽 끝 묶음은 남는다. 메뉴를 접으면 도움말·설정은 메뉴 단추 안으로, 폰 폭은 자리가 없으면 내보내기도 -->
  {#if !folded.has("phone") || phoneExport}
    <div class="bar-end">
      {#if shell2 && song && !folded.has("viewSwitch")}{@render viewSwitch()}{/if}
      <!-- 주 동작 (공통 UI 규격: 화면에 채움 단추는 하나). 곡이 없으면 못 쓴다 -->
      <button class="primary export" disabled={!song} title={t("ui.exportMmlHelp") + hint("file.exportMml")} aria-label={t("ui.exportMml")} onclick={openOutput}>
        <Icon name="upload" size={16} />{#if !folded.has("exportText")}<span>{t("ui.exportMml")}</span>{/if}
      </button>
      {#if !folded.has("menus")}
        {@render commandFindButton()}
        <Menu icon="help" title={t("ui.helpTitle")} align="right" items={helpMenu} />
        <button class="icon" title={t("ui.settings") + hint("view.settings")} aria-label={t("ui.settings")} onclick={() => (settings = { section: "packs" })}><Icon name="settings" /></button>
      {/if}
    </div>
  {/if}
</header>

{#snippet gameChip()}
  <GameChip profileId={profile.id} items={gameChipItems} marked={gameNoticeShown} />
{/snippet}

{#snippet toolsLead()}
  {#if gameChipAt === "tools"}{@render gameChip()}<span class="sep"></span>{/if}
  {#if paneCanExpand}{@render paneExpandLeft()}{/if}
{/snippet}

{#snippet viewSwitch()}
  <!-- 새 배치: 보기 전환을 위 띠로 올린다 (고른 칸은 강조색이 아닌 고른 면). 접히면 도구 줄 맨 왼쪽(예전 자리)으로 -->
  <span class="seg view-switch" role="group" aria-label={t("ui.viewSwitch")}>
    <button class:on={viewMode === "roll"} aria-pressed={viewMode === "roll"} onclick={() => showView("roll")}>{t("ui.pianoRoll")}</button>
    <button class:on={viewMode === "tab"} aria-pressed={viewMode === "tab"} title={t("ui.tabView") + hint("view.tab")} onclick={() => showView("tab")}>{t("ui.tabView")}</button>
    <button class:on={viewMode === "staff"} aria-pressed={viewMode === "staff"} title={t("ui.staffTabHelp")} onclick={() => showView("staff")}>{t("ui.staffView")}</button>
  </span>
{/snippet}

{#snippet paneExpandLeft()}
  <!-- 새 배치: 접힌 트랙 목록 칸을 펴는 ›. 칸이 열리면 칸 머리의 ‹(접기)가 같은 가장자리에 온다 -->
  <button class="icon pane-toggle" title={t("ui.trackPaneExpand") + hint("view.trackPane")} aria-label={t("ui.trackPaneExpand")} aria-expanded="false" onclick={() => togglePane("left")}><Icon name="chevron-right" /></button>
  <span class="sep"></span>
{/snippet}

{#snippet paneExpandRight()}
  <!-- 새 배치: 접힌 살펴보기 칸을 펴는 ‹ (도구 줄 맨 끝). 칸이 열리면 칸 머리의 ›(접기)가 같은 가장자리에 온다 -->
  <button class="icon pane-toggle" title={t("ui.inspectorExpand") + hint("view.inspector")} aria-label={t("ui.inspectorExpand")} aria-expanded="false" onclick={() => togglePane("right")}><Icon name="chevron-left" /></button>
{/snippet}

{#snippet numberPanel(s: Song)}
  <!-- 새 배치 숫자판: 재생 중이면 재생 자리, 멈춰 있으면 편집 커서 자리 (없으면 곡 처음). 칸 폭은 글자 수로 고정해 재생 중에 흔들리지 않는다 -->
  <span class="num-panel">
    <span class="num-cell bar-beat" title={t("ui.numBarBeatHelp")}><span class="num-value">{barBeatCell(s.timeSig, numAt, division)}</span><span class="num-label">{t("ui.numBarBeat")}</span></span>
    <span class="num-cell time" title={t("ui.clockHelp")}><span class="num-value">{clock(numClock)}</span><span class="num-label">{t("ui.numTime")}</span></span>
    {#if !folded.has("tempo") && numTempo !== undefined}
      <button class="num-cell ev-tempo" title={t("ui.numTempoHelp")} onclick={() => openTempoAt(numAt)}><span class="num-value">{numTempo}</span><span class="num-label">{t("ui.numTempo")}</span></button>
    {/if}
    {#if !folded.has("meter")}
      {@const m = meterAt(s.timeSig, numAt)}
      <button class="num-cell ev-meter" title={t("ui.numMeterHelp")} onclick={() => openMeterAt(numAt)}><span class="num-value">{m.beats}/{m.unit}</span><span class="num-label">{t("ui.numMeter")}</span></button>
    {/if}
    {#if !folded.has("key")}
      <button class="num-cell ev-key" title={t("ui.numKeyHelp")} onclick={() => openKeyAt(numAt)}><span class="num-value">{keyOptionLabel(keyAt(s.keys, numAt))}</span><span class="num-label">{t("ui.numKey")}</span></button>
    {/if}
  </span>
{/snippet}

{#snippet commandFindButton()}
  <!-- 명령 찾기 (실험실): 키보드가 없는 기기에서도 열 수 있게 늘 보이는 단추 -->
  <button class="icon" data-guide="finder.button" title={t("ui.commandFind") + hint("view.commandFind")} aria-label={t("ui.commandFind")} aria-haspopup="dialog" onclick={openCommandFind}><Icon name="search" /></button>
{/snippet}

{#snippet guideBar()}
  {#if guideRun}
    {@const run = guideRun}
    {@const num = stepNumber(run.part, run.progress, guideFacts)}
    <GuideBar
      topic={run.topic}
      part={run.part}
      step={guideStep}
      at={num.at}
      of={num.of}
      done={guideStepDone}
      already={!!run.progress.already}
      finished={!!run.progress.finished}
      skipped={run.progress.skipped.length}
      need={guideStepDone ? undefined : brokenNeed(guideStep, guideFacts)}
      finderName={guideStep?.command && guideFinderNames[guideStep.command] ? t(guideFinderNames[guideStep.command]!) : undefined}
      more={run.part.core && run.progress.finished ? moreParts(run.topic, guideFacts) : []}
      frame={guide.frame}
      params={{ ...guideKeyParams, limit: guideFacts.song.chordLimit }}
      view={viewMode}
      tail={guideTail}
      nextName={guideNextTopic ? t(guideNextTopic.title) : undefined}
      onnexttopic={() => guideNextTopic && void openGuide(guideNextTopic.id)}
      keyHints={guideStep && guideFacts.env.keyboard ? guideKeys(guideStep, viewMode, bindings, applePlatform, (k, p) => t(k, p)) : []}
      onnext={() => putProgress(guideNextStep(run.part, run.progress, guideFacts))}
      onback={() => putProgress(guideBack(run.part, run.progress, guideFacts))}
      onaction={() => guideStep?.command && guideActions[guideStep.command]()}
      onneed={(id) => putProgress(guideGoTo(run.part, run.progress, id, guideFacts))}
      onneedaction={(command) => guideActions[command]()}
      onpart={(id) => void openGuide(run.topic.id, id)}
      onrestart={() => putProgress(startPart(run.topic.id, run.part, guideFacts))}
      onlist={() => (firstStepsDialog = true)}
      onframe={(on) => setGuide({ ...guide, frame: on })}
      onclose={() => setGuide({ topics: guide.topics, frame: guide.frame })}
    />
  {/if}
{/snippet}
{#if guideRun && guide.frame && (guideStep?.targetBy?.[viewMode] ?? guideStep?.target) && !guideStepDone}
  <GuideFrame target={(guideStep!.targetBy?.[viewMode] ?? guideStep!.target)!} />
{/if}

{#if firstStepsDialog}
  <FirstSteps dialog onexample={(id) => void openExample(id)} topics={guideTopicRows} examples={exampleTopicRows} basics={basicsTopicRows} {basicsDone} keyboard={guideKeyboard} resume={guideResume} onguide={(id, part, view) => void openGuide(id, part, view)} onkeymap={() => (showKeymap = true)} onclose={() => (firstStepsDialog = false)} />
{/if}
{#if picked}
  {@const target = picked.target}
  <InstrumentPicker
    anchor={picked.anchor}
    place={pickedPlace(target)}
    color={target.kind === "track" ? colors.get(target.id) : undefined}
    canonical={picked.ref.canonical}
    instrumentLabel={instrumentLabel(picked.ref)}
    instruments={instrumentsOf(profile)}
    pendingOf={(canonical) => isPending(profile, "newInstrumentValues", canonical)}
    pack={picked.pack}
    voice={target.kind === "track" ? voiceField(target.id) : undefined}
    midi={midiField(target)}
    basic={{ state: basicState, stored: basicStored }}
    oninstrument={(canonical) => chooseInstrument(target, canonical)}
    onpack={(pack) => choosePack(target, pack)}
    onaddpack={() => packInput.click()}
    ongetbasic={() => void setBasicOn(true)}
    onclose={() => (instrumentPick = undefined)}
  />
{/if}
{#if commandFindOpen}
  <CommandPalette
    entries={commandEntries}
    label={t("ui.commandFind")}
    placeholder={t("ui.commandFindPlaceholder")}
    empty={t("ui.commandFindEmpty")}
    onrun={runCommandEntry}
    onclose={() => (commandFindOpen = false)}
    onquery={(q) => (finderQuery = q.trim().length)}
    guide="finder"
  />
{/if}

{#snippet volumeOnly()}
  <label class="volume-pop" title={t("ui.masterVolume")}>
    <Icon name="volume" />
    <input type="range" use:rangeFill min="0" max={MASTER_MAX} step="0.05" value={masterVolume} aria-label={t("ui.masterVolume")} oninput={(e) => setMasterVolume(Number(e.currentTarget.value))} />
  </label>
{/snippet}

{#snippet playOptionsExtra()}
  <!-- 접힌 위 띠: 템포 표시와 전체 음량을 재생 선택 판에 -->
  <div class="play-extra">
    {#if tempoNow !== undefined}<span class="clock tempo" title={t("ui.tempoNowHelp")}>t{tempoNow}</span>{/if}
    {#if folded.has("volume")}
    <label title={t("ui.masterVolume")}>
      <Icon name="volume" />
      <input type="range" use:rangeFill min="0" max={MASTER_MAX} step="0.05" value={masterVolume} aria-label={t("ui.masterVolume")} oninput={(e) => setMasterVolume(Number(e.currentTarget.value))} />
    </label>
    {/if}
  </div>
{/snippet}

{#if song}
  <div class="toolzone">
    <Toolbar
      bind:this={toolbar}
      {otherTracksMenu}
      {notationMenu}
      lead={gameChipAt === "tools" || paneCanExpand ? toolsLead : undefined}
      trail={shell2 && plan && plan.right !== "dock" && plan.right !== "drawer" ? paneExpandRight : undefined}
      {viewMode}
      onview={showView}
      tabHint={hint("view.tab")}
      tool={rollTool}
      ontool={(next) => (rollTool = next)}
      {selectMove}
      onselectmove={setSelectMove}
      meter={meterDialogInfo.shown}
      onmeter={(beats, unit) => changeMeter(beats, unit, "keep")}
      {keyLock}
      onkeylock={setKeyLock}
      keyFifths={keyHere}
      onkeyfifths={changeKeyHere}
      keySuggest={keySuggestion}
      {division}
      {divisions}
      ondivision={(d) => (division = d)}
      ontuplet={() => (tupletOpen = true)}
      {noteLength}
      {noteLengths}
      onnotelength={(l) => (noteLength = l)}
      bind:inputVolume
      volumeMin={profile.volume.min}
      volumeMax={profile.volume.max}
      {selectedVolume}
      onselectedvolume={setSelectedVolume}
      onselectedvolumestep={nudgeVolume}
      toolKeys={{ pen: toolKeyOf("pen"), select: toolKeyOf("select"), eraser: toolKeyOf("eraser"), split: toolKeyOf("split") }}
      barKeys={{ insert: keyOf("bar.insert"), delete: keyOf("bar.delete") }}
      onbar={editBar}
      onfit={() => roll?.fitAll()}
      onzoom={(axis, factor) => roll?.zoom(axis, factor)}
      layer={layerNow}
      partLayer={labs.on}
      onlayer={setRollLayer}
      compact={narrow}
      tuningName={scoreTuning.tuning}
      strings={tuningStrings(scoreTuning)}
      customLabel={scoreTuning.tuning === CUSTOM_TUNING ? stringsLabel(tuningStrings(scoreTuning)) : undefined}
      ontuning={(name) => setScoreTuning({ tuning: name })}
      oncustomtuning={tabScore !== undefined ? () => (customTuning = true) : undefined}
      capo={scoreTuning.capo}
      oncapo={(c) => setScoreTuning({ capo: c })}
      onretune={tabScore !== undefined ? openRetune : undefined}
      {showEvents}
      ontoggleevents={() => (showEvents = !showEvents)}
      {orientation}
      ontoggleorientation={() => run("view.orientation")}
      dock={dockNow}
      canDock={!portrait && !shell2}
      newLayout={shell2}
      viewSwitch={!shell2 || folded.has("viewSwitch")}
      ondock={setDock}
      layoutChoice={newLayout ? "new" : "classic"}
      onlayout={setLayout}
      {sideBySide}
      canSide={!bottom && !portrait}
      ontoggleside={toggleSideBySide}
      {loadingReference}
      onreference={onReference}
      onvideo={onVideo}
      {tabSelecting}
      ontabselect={(on) => {
        if (on !== tabSelecting) tab?.toggleSelecting();
      }}
      {tabChord}
      ontabchord={(on) => (tabChord = on)}
      ontabtie={() => tab?.tie()}
      staffTools={viewMode === "staff" ? staffTools : undefined}
      onstafftool={staffTool}
      onstafftap={(tap) => staff?.setTap(tap)}
    />
    <!-- 따라 하기 걸음 줄: 녹음 줄·원곡 줄이 쌓이는 곳의 맨 위 -->
    {@render guideBar()}
    {#if reference}
      <ReferenceBar {reference} canVideo={canReferenceVideo} videoOpen={referenceVideoOpen} onvideo={() => (referenceVideoOpen = !referenceVideoOpen)} bind:showWave onoffset={setReferenceOffset} onvolume={setReferenceVolume} onremove={removeReference} {tapOpen} ontaptempo={toggleTap} {barDragMode} onbardrag={setBarDragMode} locked={referenceLock} onlock={setReferenceLock} saved={savedReference} oncut={referenceCutOn ? () => openReferenceCut() : undefined} pitch={labs.on ? referencePitch : undefined} onpitch={setReferencePitch} soundMap={labs.on ? { on: soundMapOn, progress: soundMapProgress, opacity: soundMapOpacity } : undefined} onsoundmap={toggleSoundMap} onmapopacity={setSoundMapOpacity} compact={labs.on && (touchDevice || folded.has("phone"))} />
    {:else if song && savedReference}
      <ReferenceSavedBar saved={savedReference} loading={loadingReference} onpick={() => toolbar?.pickReference()} />
    {/if}
    {#if videoBarsOpen}
      <VideoBarsBar
        hasVideo={!!video}
        scanning={videoBarsScan?.share}
        found={videoBarsFound && videoBarsFound.url === video?.url ? videoBarsFound : undefined}
        bind:first={videoBarsFirst}
        speed={videoBarsSpeed}
        speeds={VIDEO_BARS_SPEEDS}
        onspeed={setVideoBarsSpeed}
        result={videoBarsResult}
        review={videoBarsReview}
        onscan={startVideoBars}
        onstop={() => videoBarsScan?.abort.abort()}
        onapply={applyVideoBars}
        onjump={seek}
        onclose={closeVideoBars}
      />
    {/if}
    {#if recordOpen}
      <RecordBar
        recording={recordStatus ? (punchLive?.count ?? recordStatus.count) : undefined}
        lap={punching?.plan.span.loop ? (punchLive?.lap ?? 0) + 1 : undefined}
        canRecord={punchRange ? !picking && !!punchTarget && (punchTarget.trackIds.length > 0 || punchTarget.room > 0) : canRecord}
        punch={punchRange && song
          ? {
              bars: barLabel(song.timeSig, punchRange),
              loop: recordPrefs.loopRecord,
              onloop: (on) => setRecordPref({ loopRecord: on }),
              mute: recordPrefs.muteRange,
              onmute: (on) => setRecordPref({ muteRange: on }),
              modeFixed: !!punchGroup,
            }
          : undefined}
        silent={packs.length === 0}
        connected={!!midiKeys.status}
        grid={recordPrefs.grid}
        grids={RECORD_GRIDS}
        ongrid={(n) => setRecordPref({ grid: n })}
        speed={recordPrefs.speed}
        speeds={RECORD_SPEEDS}
        onspeed={(n) => setRecordPref({ speed: n })}
        metronome={recordPrefs.metronome}
        onmetronome={(on) => setRecordPref({ metronome: on })}
        targets={recordTargets}
        ontarget={toggleRecordArm}
        addTracks={recordPrefs.addTracks}
        canAdd={recordTargetNow?.canAdd ?? false}
        onaddtracks={(on) => setRecordPref({ addTracks: on })}
        overflow={recordPrefs.overflow}
        onoverflow={(overflow) => setRecordPref({ overflow })}
        mode={punchRange ? (punchGroup?.options.mode ?? recordPrefs.punchMode) : recordPrefs.mode}
        onmode={(mode) => setRecordPref(punchRange ? { punchMode: mode } : { mode })}
        pedal={recordPrefs.pedal}
        onpedal={(pedal) => setRecordPref({ pedal })}
        pedalDown={midiKeys.pedal}
        pedalInvert={midiKeys.pedalInvert}
        onpedalinvert={(invert) => midiKeys.setPedalInvert(invert)}
        result={recordResult}
        onrecord={() => void startRecord()}
        onstop={stop}
        onconnect={() => void midiKeys.toggle()}
        onclose={closeRecord}
      />
    {/if}
    {#if tapEntry.open && song}
      <TapEntryBar
        tap={tapEntry}
        {song}
        trackName={activeTrack?.name}
        touch={coarsePointer}
        bars={tapEntry.rangeOf(song) && barLabel(song.timeSig, tapEntry.rangeOf(song)!)}
        silent={packs.length === 0}
        recordKey={coarsePointer ? "" : (keyOf("record.toggle") ?? "")}
        chars={tapEntry.result ? sideChars.get(tapEntry.result.trackId) : undefined}
        limit={tapEntry.result ? charLimitOf(tapEntry.result.trackId) : undefined}
        onfill={fillTapped}
        onsync={() => (settings = { section: "playback", tapSync: true })}
        onclose={() => tapEntry.close()}
      />
    {/if}
    {#if repitchHere.state && viewMode !== "staff"}
      <RepitchRow view={viewMode} place={repitchHere.place(activeNotes)} note={repitchHere.state.note} onmove={(dir) => repitchHere.move(dir)} onclose={() => repitchHere.stop()} />
    {/if}
    {#if recordOpen || tapEntry.open}
      {#if takeGroup && song}
        <RecordTakesRow
          group={takeGroup}
          edited={takes.state(song, takeGroup).kind === "edited"}
          {song}
          deps={takes.deps}
          grids={RECORD_GRIDS}
          busy={!!recordStatus || !!punching || tapEntry.active}
          connected={tapEntry.open || !!midiKeys.status}
          again={keyOf("record.again")}
          onagain={() => run("record.again")}
          onchoose={(id) => void takes.choose(takeGroup!, id)}
          onhover={(id) => (takeHover = id)}
          onremove={(id) => void takes.remove(takeGroup!, id)}
          onbars={() => (takeBarsOpen = true)}
          ongrid={(n) => void takes.setGrid(takeGroup!, n)}
          ondone={() => run("record.takesDone")}
        />
      {/if}
    {/if}
    {#if tapOpen}
      <TapBar
        {playing}
        count={tapCount}
        key={keyOf("tempo.tap") ?? ""}
        result={tapResult}
        merge={tapMerge}
        unit={tapUnit}
        onunit={setTapUnit}
        onmerge={setTapMerge}
        ontap={tap}
        onfinish={() => (playing ? stop() : void finishTap())}
        onclear={clearTaps}
        resumeBar={tapResumeBar}
        resuming={playing && tapCount === 0 && tapAnchor?.run === playback.runs ? barBeatAt(song?.timeSig ?? [], tapAnchor.at).bar : undefined}
        canResume={!!song && packs.length > 0}
        onresume={resumeTap}
        flag={tapFlag}
        onflag={setTapFlag}
        snap={tapSnap}
        snapReady={!!reference && !!referencePeaks}
        onsnap={setTapSnap}
        speed={tapSpeed}
        speeds={TAP_SPEED}
        onspeed={setTapSpeed}
        close={tapClose}
        onclosemode={setTapClose}
        review={tapReview}
        onjump={seek}
        onclose={toggleTap}
        canVideo={canReferenceVideo}
        videoOpen={referenceVideoOpen}
        onvideo={() => (referenceVideoOpen = !referenceVideoOpen)}
      />
    {/if}
    {#if referenceVideoOpen && referenceFile && reference && canReferenceVideo}
      <ReferenceVideo file={referenceCutVideo ? undefined : referenceFile} cut={referenceCutVideo ? { plan: referenceCutVideo, files: cutVideoFiles } : undefined} onpick={(files) => void pickCutVideos(files)} clock={clockNow} {playing} rate={playback.rate} offsetMs={reference.offsetMs} onclose={() => (referenceVideoOpen = false)} />
    {/if}
    {#if viewMode === "roll" && video}
      <VideoBar
        bind:video
        bind:playing={videoPlay}
        onremove={removeVideo}
        onfitroll={() => roll?.fitVideo()}
        onmatchspeed={matchVideoSpeed}
        onpickspeed={() => {
          if (measuringSpeed) return;
          speedNote = "";
          roll?.startSpeedPick();
        }}
        onpickforward={() => roll?.speedPickForward()}
        onpickcancel={() => roll?.cancelSpeedPick()}
        {speedStep}
        {speedNote}
        measuring={measuringSpeed}
        tempoChanges={!!song && tempoChanges(song.tempo)}
      />
    {/if}
    {#if gameNoticeShown && gameNotice && gameNoticeChecks}
      {@const notice = gameNotice}
      <GameNotice
        to={notice.to}
        checks={gameNoticeChecks}
        compact={folded.has("phone")}
        onmove={openGameMove && (() => openGameMove?.(notice.from, notice.to))}
        onclose={() => (gameNotice = { ...notice, shut: true })}
      />
    {/if}
  </div>
{:else}
  <div class="toolzone">{#if guideRun}{@render guideBar()}{/if}</div>
{/if}

{#if shell2 && plan && song && analysis}
  {#if plan.left === "dock" || plan.left === "drawer"}
    <SidePane
      side="left"
      title={t("ui.tracks")}
      mode={plan.left}
      width={shellPrefs.leftWidth}
      onclose={() => togglePane("left")}
      closeTitle={t("ui.trackPaneCollapse") + hint("view.trackPane")}
      onresize={(w) => setShell({ leftWidth: clampPaneWidth("left", w) })}
      onreset={() => setShell({ leftWidth: LEFT_WIDTH.start })}
      titleEnd={gameChipAt === "side" ? gameChip : undefined}
    >
      {#snippet actions()}
        <!-- 트랙·악보 더하기: 목록이 길어 굴려도 늘 보이는 자리 -->
        <Menu icon="plus" title={t("ui.addMenuTitle")} align="right" items={addMenu} />
      {/snippet}
      <StructureList side {song} {groups} chars={sideChars} checks={sideChecks} {colors} {activeTrackId} charLimit={charLimitOf} trackInstrument={ownInstrument} actions={trackActions} {parts} scope={shownScope} onscope={pickScope} onvolume={plan.right === "dock" || plan.right === "drawer" ? undefined : openVolumeSheet} />
    </SidePane>
  {/if}
  {#if plan.right === "dock" || plan.right === "drawer"}
    <SidePane
      side="right"
      title={t("ui.inspectorTitle")}
      mode={plan.right}
      width={shellPrefs.rightWidth}
      onclose={() => togglePane("right")}
      closeTitle={t("ui.inspectorCollapse") + hint("view.inspector")}
      onresize={(w) => setShell({ rightWidth: clampPaneWidth("right", w) })}
      onreset={() => setShell({ rightWidth: RIGHT_WIDTH.start })}
    >
      {#if shownScope}
        {@const group = scopeGroup(groups, shownScope)}
        <InspectorScope
          {song}
          {groups}
          {group}
          summary={songSummary(song)}
          keyLabel={keyOptionLabel(keyAt(song.keys, rat(0)))}
          overTracks={song.tracks.filter((tr) => (sideChars.get(tr.id) ?? 0) > charLimitOf(tr.id))}
          chars={sideChars}
          {colors}
          trackName={trackLabel}
          volumeStep={volumeStepper}
          onrename={(id, name) => trackActions.renamePlayer(id, name)}
          onsonginfo={() => (songInfoOpen = true)}
          onensemble={labs.on ? () => (ensembleOpen = true) : undefined}
          onscope={pickScope}
          onpicktrack={(id) => trackActions.select(id)}
          onbulk={() => openVolumeOf(group)}
        />
      {/if}
      {#if !shownScope || selectedBars || pickedNotes().length > 0}
        <Inspector
          trackShown={!shownScope}
          track={activeTrack}
          place={activePlace}
          color={activeTrack ? (colors.get(activeTrack.id) ?? activeTrack.color) : undefined}
          polyphony={{ song: peak.count, tracks: song.tracks.filter((tr) => !tr.mute).length }}
          chars={statusChars}
          charsTrack={activeTrackId}
          checkCount={analysis.song.length}
          checkLevel={songCheckLevel}
          locked={!!activeTrack && lockedIds.has(activeTrack.id)}
          notes={pickedNotes()}
          volumeRange={selectedVolume}
          timeSig={song.timeSig}
          {division}
          volumeMin={profile.volume.min}
          volumeMax={profile.volume.max}
          onrename={(name) => activeTrack && trackActions.renameTrack(activeTrack.id, name)}
          onchecks={() => (statusPanel = "checks")}
          onvolume={setSelectedVolume}
          onvolumestep={nudgeVolume}
          volumeStep={volumeStepper}
          together={togetherIds ? { names: togetherIds.map(trackLabel), onclear: () => (laneExtra = []) } : undefined}
          bars={selectedBars ? paneBars : undefined}
        />
      {/if}
      <InspectorSong
        {song}
        diagnostics={analysis.song}
        tracks={analysis.tracks}
        {exportChars}
        memos
        {colors}
        ongo={goToCheck}
        ontextgo={(trackId, from, to) => {
          // 그 트랙 편집기가 열려 있지 않으면(고른 트랙도 아래 편집기도 아니면) 그 트랙을 골라 편집기를 연 뒤 글을 보인다
          if (trackId !== activeTrackId && !extraTrackIds.includes(trackId)) activeTrackId = trackId;
          revealText(trackId, from, to, true);
        }}
        onseek={seekTo}
        oneditmemo={openMemoEdit}
      />
    </SidePane>
  {/if}
{/if}

<main class="work" class:no-pane={!sideBySide && !portrait && !bottom} class:dock-bottom={bottom} class:bottom-folded={shell2 && bottomFolded} class:with-spans={sidePanel && !sideSheet} class:with-spans-sheet={sideSheet} class:with-drums={drumOpen && !(drumSheet && !drumFolded)} class:drums-low={bottom || portrait || drumSheet} class:drums-folded={drumSheet && drumFolded} class:empty={!song} style:--editor-h="{editorHeight}px" style:--pane-w="{paneWidth}px" style:--roll-n={rollShareV}>
  {#if !song}
    <div class="empty-start start-screen">
        <!-- 시작 화면(대문). 1.1.0에 실험실에서 정식으로 -->
        <StartScreen
          {works}
          elsewhere={worksElsewhere}
          resume={resume && { work: resume.work, inRoll: resumeInRoll, onopen: () => void resumeWork(), onclose: dropResume }}
          {backup}
          packCount={packs.length}
          {basicState}
          basicMB={basicSoundMB()}
          labs={labs.on}
          pc={pcEnvironmentNow()}
          scriptorOn={scriptorOn()}
          scriptorUrl={BASIC_SCRIPTOR_URL}
          beta={isBetaVersion(__MMLCE_BUILD__.version) ? { version: __MMLCE_BUILD__.version, build: __MMLCE_BUILD__.build } : undefined}
          game={gameChoiceOn() ? newSongProfile() : undefined}
          ongame={setImportGame}
          onnew={startNewSong}
          onchordstart={labs.on ? () => void openChordStart() : undefined}
          onopen={() => void openScoreFile()}
          onpaste={() => (paste = { text: "" })}
          ontranscribe={() => openTranscribe()}
          ongetbasic={() => void getBasic()}
          onaddpack={() => (settings = { section: "packs" })}
          onabout={() => (about = true)}
          onrestore={restoreWork}
          onforget={removeWork}
          ontutorial={() => (firstStepsDialog = true)}
        />
        <!-- 튜토리얼(예제 곡·기능 따라 하기)은 시작 단추 줄의 튜토리얼 칸으로 창을 띄운다 (EarlGreyPie 2026-12-08 1번 자리) -->
    </div>
  {:else}
    <div class="roll-pane" class:with-staff={staffShown} class:with-band={modelBandShown} class:with-beside={besideShown} class:beside-wide={besideShown && besideWide} class:with-minimap={minimapNow !== "hidden"} class:with-strip={(spansOpen && !!spansShown) || (phraseOpen && !!phraseShown) || (drumOpen && !!drumShown)} bind:clientWidth={viewPaneWidth} bind:clientHeight={viewPaneHeight}>
      {#if spansOpen && spansShown}
        <SimilarSpansStrip label={t("ui.labSimilarSpans")} text={t("ui.spansStrip", { source: spansShown.source, place: spansShown.place })} after={spansAfter} waiting={spansAfter && !spansShown.after} volumes={spansShown.marks.volumes.size > 0} onafter={(on) => {
          // 입력창에 남은 입력이 "옮긴 모습"을 보는 동안 늦게 들어오지 않게 먼저 넣는다
          if (on) flushAllEditors();
          spansAfter = on;
        }} />
      {/if}
      {#if drumOpen && drumShown}<SimilarSpansStrip label={t("ui.labDrumPattern")} text={drumShown.text} />{/if}
      {#if phraseOpen && phraseShown}<SimilarSpansStrip label={t("ui.labPhraseBank")} text={phraseShown.text} />{/if}
      {#if minimapNow !== "hidden"}
        <SongMinimap
          {song}
          songEnd={songEndAt}
          {colors}
          trackIds={rollTracks}
          {activeTrackId}
          place={shownPlace}
          {playhead}
          {cursor}
          {loop}
          {playing}
          thin={minimapNow === "thin"}
          toStart={viewMode === "staff"}
          onshow={showTimeAt}
          onseek={(time) => seek(toFloat(snapNearest(time, division)))}
          onplace={(at) => {
            setCursor(at);
            if (playing) void play();
          }}
          onwheelmove={minimapWheel}
        />
      {/if}
      {#if staffShown}
        <ViewGuard onfail={viewFailed("staff")} onclose={toggleStaff}>
        {#if staffHeld}
        <p class="staff-held pane" role="status">{t("ui.staffKeeping")}</p>
        {:else}
        <StaffView
          {canonicalOf}
          song={viewSong ?? song}
          {mergeMarks}
          {voiceMarks}
          spans={shownMarks}
          trackIds={staffTracks ?? song.tracks.map((tr) => tr.id)}
          {colors}
          volume={profile.volume}
          soundingOctave={profile.soundingOctave}
          {parts}
          {playhead}
          {cursor}
          {themeKey}
          highlight={selectedIds}
          chords={chordRow.view}
          books={rollBooks}
          onbook={(mark) => openFit("split", undefined, mark.at)}
          {deadCuts}
          onevent={openEvent}
          ontempo={openTempoListAt}
          onpick={pickFromStaff}
          onseek={seek}
          onclose={toggleStaff}
        />
        {/if}
        </ViewGuard>
      {/if}
      {#if soundMapShown && viewMode !== "roll" && !besideShown && !soundMapNoticeShut}
        <div class="map-notice" role="status">
          {#if besideFits}
            <span class="msg-warn msg-plain">{t("ui.soundMapElsewhere")}</span>
            <button class="small on" onclick={() => (soundMapBeside = true)}>{t("ui.soundMapBeside")}</button>
          {:else}
            <span class="msg-warn msg-plain">{t("ui.soundMapElsewhereSmall")}</span>
            <button class="small on" onclick={() => showView("roll")}>{t("ui.soundMapGoRoll")}</button>
          {/if}
          <button class="small" onclick={() => (soundMapNoticeShut = true)}>{t("ui.close")}</button>
        </div>
      {/if}
      {#if besideShown}
        <!-- 소리 지도를 보여 주는 피아노롤 (보기만): 모든 트랙을 잠근 채 띄워 여기서는 곡을 고치지 않는다 -->
        <section class="beside-roll" aria-label={t("ui.soundMapBesideTitle")}>
          <header>
            <span>{t("ui.soundMapBesideTitle")}</span>
            <button class="small" onclick={() => ((soundMapBeside = false), (soundMapNoticeShut = true))}>{t("ui.close")}</button>
          </header>
          {#key viewGen}
            <PianoRoll
              bind:this={besideRoll}
              {song}
              {activeTrackId}
              orientation="horizontal"
              {division}
              {playhead}
              onnotes={() => false}
              onselecttrack={(id) => (activeTrackId = id)}
              onpreview={rollPreview}
              {pitchRange}
              look={appearance.note}
              {themeKey}
              soundMap={soundMapLayer}
              {colors}
              {cursor}
              {loop}
              onseek={seek}
              tool="select"
              {canonicalOf}
              noLane
              memory={{ ...viewMemory, roll: undefined }}
              visibleTrackIds={rollTracks}
              locked={allTrackIds}
              pickOthers={false}
            />
          {/key}
        </section>
      {/if}
      <!-- 곡을 열 때마다(보기 세대 번호) 보기를 새로 만든다. 저장·실행 취소로는 번호가 바뀌지 않아 그대로다.
           롤·타브가 그리다 예외를 던지면 그 칸만 안내로 바꾼다 ([보기 다시 만들기]) -->
      <ViewGuard onfail={viewFailed(viewMode)}>
      {#key viewGen}
      {#if viewMode === "staff" && staffHeld}
        <p class="staff-held" role="status">{t("ui.staffKeeping")}</p>
      {:else if viewMode === "staff"}
        <!-- 오선보 보기 (실험실, 보기만): 편집 칸 전체. 음을 누르면 피아노롤로 가서 그 음을 고른다 -->
        <StaffView
          {canonicalOf}
          song={viewSong ?? song}
          {mergeMarks}
          {voiceMarks}
          spans={shownMarks}
          trackIds={staffTracks ?? song.tracks.map((tr) => tr.id)}
          {colors}
          volume={profile.volume}
          soundingOctave={profile.soundingOctave}
          {parts}
          {playhead}
          {cursor}
          {themeKey}
          full
          bands={recordBands}
          books={rollBooks}
          onbook={(mark) => openFit("split", undefined, mark.at)}
          {deadCuts}
          onevent={openEvent}
          loop={(recordOpen || tapEntry.open) && labs.on ? loop : undefined}
          ghosts={tapGhosts.length > 0 ? [...takeGhost, ...tapGhosts.filter((g) => g.kind !== "cleared")] : takeGhost}
          unfilled={tapUnfilled}
          onrepitched={(ids) => tapEntry.filled(ids)}
          bind:this={staff}
          {activeTrackId}
          onnotes={editNotes}
          onselecttrack={(id) => (activeTrackId = id)}
          oncursor={setCursor}
          {keyLock}
          onpreview={rollPreview}
          onnotice={refuse}
          cursorAt={cursor === undefined ? undefined : cursorExactAt}
          inputDur={newNoteDur}
          {division}
          onstepkey={midiStepKey}
          {noteLength}
          {noteLengths}
          padTriplets={fretPadPrefs.triplets}
          onnotelength={(l) => (noteLength = l)}
          ondot={() => run("edit.dotToggle")}
          onpadkey={(pitch) => {
            rollPreview(pitch, true);
            setTimeout(() => rollPreview(pitch, false), 250);
            placeMidiChord({ pitches: [pitch], velocity: 0 }, true);
          }}
          onundo={undo}
          onnotesmany={editNotesMany}
          onmissingtracks={() => (error = t("ui.pasteTracksMissing"))}
          onstack={stackChordNote}
          partView={layerNow === "part"}
          lockedTrack={activeTrackId !== undefined && lockedIds.has(activeTrackId)}
          writtenShift={(id) => {
            const tr = song?.tracks.find((x) => x.id === id);
            return song && tr ? trackWriting(song, tr, profile.soundingOctave, staffStyle({ sounding: layerNow === "part" })).shift : 0;
          }}
          ontrim={(loss, hidden) => {
            const text = overlapNotice(loss, t) ?? "";
            flash(hidden > 0 ? t("ui.staffLossHidden", { text, n: hidden }) : text);
          }}
          ontempo={openTempoListAt}
          onpick={pickFromStaff}
          onseek={seek}
          onclose={() => showView("roll")}
          ontools={(next) => (staffTools = next)}
          memory={viewMemory}
          work={viewGen}
          onmemory={(place, work) => rememberView(viewMemory, work, viewGen, { place })}
          chords={chordRow.view}
          onshown={(place, work) => {
            if (fromCurrentView(work, viewGen)) shownPlace = place;
          }}
        />
      {:else if viewMode === "roll"}
        <PianoRoll
          bind:this={roll}
          song={viewSong ?? song}
          spans={shownMarks}
          {loudnessGuide}
          playedTicks={labs.on && playedTicks}
          ghost={viewGhosts}
          unfilled={tapUnfilled}
          {repitchTarget}
          onrepitchaim={(id, note) => {
            if (id !== activeTrackId) activeTrackId = id;
            repitchHere.aim(id, song?.tracks.find((tr) => tr.id === id)?.notes ?? [], note);
          }}
          onkey={rollKey}
          bands={recordBands}
          techniqueBands={mergeMarks?.groups}
          {voiceMarks}
          {activeTrackId}
          {orientation}
          {division}
          noteDur={newNoteDur}
          {playhead}
          onnotes={editNotes}
          onnotesmany={editNotesMany}
          groupResize
          ongrouplocked={(n) => flash(t("ui.groupResizeLocked", { n }))}
          onmissingtracks={() => (error = t("ui.pasteTracksMissing"))}
          ontrim={(loss) => flash(overlapNotice(loss, t) ?? "")}
          onselecttrack={(id) => (activeTrackId = id)}
          onpicknote={pickNote}
          onpreview={rollPreview}
          bind:video
          bind:videoPlay
          bind:speedStep
          fitOnLoad={!!video && fitOnLoad === video.url}
          onvideoready={onVideoReady}
          onspeedpicked={(speed) => (speedNote = speed ? t("ui.videoSpeedDone", { speed: Math.round(speed) }) : t("ui.videoSpeedBad"))}
          {pitchRange}
          look={appearance.note}
          {themeKey}
          wave={waveStrip}
          soundMap={soundMapLayer}
          oncutpiece={referenceCutOn && referenceCutPlan ? openCutPiece : undefined}
          {colors}
          seconds={playing || recordAt !== undefined ? songSeconds : undefined}
          rate={playback.rate}
          {cursor}
          {loop}
          books={rollBooks}
          onbook={(mark) => openFit("split", undefined, mark.at)}
          {deadCuts}
          oncursor={(t) => (cursor = t)}
          onseek={seek}
          onbarmenu={labs.on && PASTE_AT_ON ? openBarMenu : undefined}
          {showEvents}
          stage={rollStage}
          memoRow={memoRowShown}
          chords={chordRow.view}
          onmemoadd={openMemoAt}
          onloop={setLoop}
          {loopDraw}
          tool={rollTool}
          onreverb={stampReverb}
          {selectMove}
          volume={inputVolume}
          onvolume={nudgeVolume}
          {lightKeys}
          {keyLock}
          {canonicalOf}
          memory={viewMemory}
          work={viewGen}
          onmemory={(place, zoom, work) => {
            if (rememberView(viewMemory, work, viewGen, { place, roll: zoom })) shownPlace = place;
          }}
          visibleTrackIds={rollTracks}
          locked={lockedIds}
          pickOthers={pickBackground}
          onevent={openEvent}
          oneventmove={moveEvent}
          onalignbar={alignBar}
          bardragtext={barDragText}
          onwaveoffset={waveOffsetDrag}
          {pickedEvent}
          onpickevent={(e) => (pickedEvent = e)}
          ontempowheel={wheelTempo}
          laneTrackIds={laneExtra}
          {melodyIds}
          onvolumes={editVolumes}
          onclearlane={() => (laneExtra = [])}
          onlanetoggle={toggleLaneTrack}
        />
      {:else}
        <TabView
          {canonicalOf}
          {mergeMarks}
          {voiceMarks}
          bind:selecting={tabSelecting}
          bind:padChord={tabChord}
          song={viewSong ?? song}
          spans={shownMarks}
          {loudnessGuide}
          ghost={viewGhosts}
          unfilled={tapUnfilled}
          {repitchTarget}
          onrepitchaim={(id, note) => {
            if (id !== activeTrackId) activeTrackId = id;
            repitchHere.aim(id, song?.tracks.find((tr) => tr.id === id)?.notes ?? [], note);
          }}
          onrepitch={(pitch, replace, stamp) => {
            const target = replace ?? repitchHere.state?.target;
            return repitchHere.put(pitch, { replace, stamp }) ? target : undefined;
          }}
          bands={recordBands}
          books={rollBooks}
          onbook={(mark) => openFit("split", undefined, mark.at)}
          {deadCuts}
          {themeKey}
          wave={waveStrip}
          oncutpiece={referenceCutOn && referenceCutPlan ? openCutPiece : undefined}
          onwaveoffset={waveOffsetDrag}
          octaveKey={(e) => {
            const c = commandFor(bindings, keyName(e) ?? "");
            return c === "note.octaveUp" || c === "note.octaveDown";
          }}
          {activeTrackId}
          {tuning}
          {playhead}
          {division}
          noteDur={newNoteDur}
          {noteLength}
          {noteLengths}
          {tupletLength}
          lengthLimit={gridLimit}
          onnotelength={(l) => (noteLength = l)}
          ontuplet={() => (tupletOpen = true)}
          bind:volume={inputVolume}
          volumeRange={profile.volume}
          {colors}
          locked={lockedIds}
          laneTrackIds={laneExtra}
          onlanetoggle={toggleLaneTrack}
          onclearlane={() => (laneExtra = [])}
          {melodyIds}
          onunplayable={(n) => (unplayable = n)}
          padByMouse={tabPadOn}
          {followCursor}
          playCursor={cursor}
          {loop}
          onseek={seek}
          onplaycursor={(at) => (cursor = at)}
          onloop={setLoop}
          {loopDraw}
          onevent={openEvent}
          memoRow={memoRowShown}
          chords={chordRow.view}
          oneventmove={moveEvent}
          onmemoadd={openMemoAt}
          place={cursorExactAt}
          oncursor={placeFromTab}
          onalign={(a) => (tabAlign = a)}
          memory={viewMemory}
          work={viewGen}
          onmemory={(place, tabZoom, work) => {
            if (rememberView(viewMemory, work, viewGen, { place, tab: tabZoom })) shownPlace = place;
          }}
          bind:this={tab}
          recording={rollRecording}
          onedit={(changes, label, digit) => {
            // 여러 트랙을 바꾸는 명령은 잠근 트랙이 하나라도 끼면 통째로 하지 않는다 (피아노롤과 같이 알리고 거절)
            if (!history || changes.length === 0 || !changes.every((c) => editable(c.trackId))) return;
            commitTabInput(setTracksNotes(changes, label), digit);
          }}
          onlayers={(changes, added, playerId, label) => {
            if (!history || !changes.every((c) => editable(c.trackId))) return false;
            return commit(pasteLayers(history.song, changes, added, playerId, label)) !== undefined;
          }}
          onpastefull={(limit) => (error = t("ui.tabPasteFull", { limit }))}
          onpastenotice={(info) =>
            flash(
              [
                info.avoidedLocked ? t("ui.tabPasteLocked") : "",
                info.moved > 0 ? t("ui.tabPasteMoved", { n: info.moved }) : "",
                info.added > 0 ? t("ui.tabPasteAdded", { n: info.added }) : "",
              ]
                .filter(Boolean)
                .join(" · "),
            )}
          onnotice={refuse}
          ondot={() => run("edit.dotToggle")}
          maxTracks={tabMaxTracks}
          onnewtrack={({ playerId, notes, instrument }, label, digit) => {
            if (!history) return;
            const n = history.song.tracks.filter((tr) => tr.playerId === playerId).length + 1;
            commitTabInput(addTrackWithNotes(playerId, t("ui.newTrackName", { n }), notes, label, instrument), digit);
          }}
          onfull={(limit) => (error = t("ui.tabChordFull", { limit }))}
          onpreview={(pitch) => {
            rollPreview(pitch, true);
            setTimeout(() => rollPreview(pitch, false), 300);
          }}
        />
      {/if}
      {/key}
      </ViewGuard>
      {#if modelBandShown && bandModel && song}
        <ViewGuard onfail={viewFailed("band")} onclose={() => (modelBandShut = true)}>
          <ModelBand
            model={bandModel}
            mine={song}
            stepBars={bandStepBars}
            cursorAt={cursor}
            playAt={playhead}
            width={viewportWidth}
            short={viewportHeight < 500 || viewportWidth < 600}
            tabOk={EXAMPLES.find((x) => x.id === exampleOpen?.id)?.view === "tab"}
            {colors}
            volume={profile.volume}
            soundingOctave={profile.soundingOctave}
            {themeKey}
            stepDone={bandStepDone}
            pointUnfold={!!guideRun && guide.frame && !!bandStepBars && !bandStepDone}
            onlisten={(which, from, to) => listenExcerpt(which === "model" ? bandModel : song!, from, to)}
            onpreview={(pitch) => {
              rollPreview(pitch, true);
              setTimeout(() => rollPreview(pitch, false), 300);
            }}
            onclose={() => (modelBandShut = true)}
          />
        </ViewGuard>
      {/if}
    </div>
    {#if similarSpans && spansOpen}
      {#key similarSpans}
        <SimilarSpansPanel
          {song}
          start={similarSpans}
          sheet={sideSheet}
          trackName={trackLabel}
          afterMode={spansAfter}
          listening={spansListening}
          pick={spanSourceNow}
          onshow={(shown) => (spansShown = shown)}
          onjump={showSpan}
          onlisten={(key, target, from, to) => void listenSpan(key, target, from, to)}
          onstop={stopPreview}
          onapply={applySpans}
          onclose={closeSimilarSpans}
        />
      {/key}
    {/if}
    {#if phraseOpen}
      <PhrasePanel
        {song}
        sheet={sideSheet}
        cursor={editCursor() ?? (playing || playhead === undefined ? ZERO : (asRat(playhead) ?? ZERO))}
        {activeTrackId}
        scoreFirst={viewMode === "roll" ? undefined : scoreTrackIds()[0]}
        locked={lockedIds}
        trackName={trackLabel}
        tabOf={tabOfPlayer}
        {canonicalOf}
        hasReference={!!(reference || savedFits.reference)}
        appVersion={APP_VERSION}
        focus={phraseFocus}
        listening={phraseListening}
        problemText={(problem) => t(PASTE_AT_PROBLEMS[problem])}
        onshow={(shown) => (phraseShown = shown)}
        onlisten={(key, target, from, to) => void listenPhrase(key, target, from, to)}
        onstop={stopPreview}
        oninsert={insertPhrase}
        onsave={openPhraseSave}
        onexport={(phrase) => void store(new TextEncoder().encode(phrase.project), phraseFileName(phrase.name, PROJECT_EXTENSION))}
        onfiles={(files) => void importPhrases(files)}
        onerror={(text) => (error = text)}
        onclose={closePhraseBank}
      />
    {/if}
    {#if drumOpen}
      <DrumPatternPanel
        {song}
        sheet={drumSheet}
        bind:folded={drumFolded}
        cursor={editCursor() ?? ZERO}
        {activeTrackId}
        locked={lockedIds}
        trackName={(id) => song?.tracks.find((x) => x.id === id)?.name ?? id}
        laneName={drumLaneName}
        listening={drumLooping ? "loop" : previewingOf === "drumAfter" ? "after" : undefined}
        playAt={drumLooping ? playback.playhead(drumHeard?.song) : undefined}
        problemText={(problem) => t(PASTE_AT_PROBLEMS[problem])}
        onshow={showDrums}
        onsound={soundDrum}
        onloop={(loop) => void loopDrums(loop)}
        onfollow={followDrums}
        onlisten={(target, from, to) => void listenDrumSong(target, from, to)}
        onstop={stopDrums}
        oninsert={(make) => insertPhrase(make, { label: "ui.labDrumPattern", done: "ui.drumDone", failed: "ui.drumNotDone" })}
        onpick={(id) => (activeTrackId = id)}
        onclose={closeDrumPattern}
      />
    {/if}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="pane-divider"
      class:h={portrait || bottom}
      title={bottom ? t("ui.editorDivider") : t("ui.sideDivider")}
      onpointerdown={ondividerdown}
      onpointermove={ondividermove}
      onpointerup={ondividerup}
      ondblclick={resetDivider}
    ></div>
    <div class="list-pane" bind:this={listPaneEl}>
      {#if analysis}
        <TrackPane
          {song}
          {groups}
          tracks={analysis.tracks}
          {colors}
          {activeTrackId}
          {fileName}
          charLimit={charLimitOf}
          {exportChars}
          dock={dockNow}
          {portrait}
          strip={!(shell2 && plan?.left === "dock")}
          bottomTabs={shell2 ? bottomTabs : undefined}
          bottomEnd={shell2 ? bottomFoldButton : undefined}
          game={gameChipAt === "pane" ? gameChip : undefined}
          hideEditors={shell2 && (bottomFolded || bottomTab !== "mml")}
          trackInstrument={ownInstrument}
          {parts}
          actions={trackActions}
          {reveal}
          playing={activeTrackId ? playingSpans.get(activeTrackId) : undefined}
          follow={true}
          moreItems={paneMenu}
          {extraTrackIds}
          playingOf={(id) => playingSpans.get(id)}
          oncloseextra={closeExtra}
          onedit={editText}
          onundo={undo}
          onredo={redo}
          hold={picking}
          ongodiag={(trackId, from, to) => revealText(trackId, from, to, true)}
          oncursor={followTextCursor}
          accidental={keyLock ? typedKeyAccidental : undefined}
          commentKeys
        >
          {#snippet top()}
            {#if shell2}
              {@render bottomBody()}
            {:else if noteListOpen && activeTrack && song}
              <div class="split-wrap">
                <NoteList
                  trackName={activeTrack.name}
                  notes={activeTrack.notes}
                  selected={selectedIds}
                  timeSig={song.timeSig}
                  onpick={(note) => goToCheck(activeTrack, note)}
                  onclose={() => (noteListOpen = false)}
                />
              </div>
            {/if}
          {/snippet}
        </TrackPane>
      {/if}
    </div>
  {/if}
  <!-- 오래 걸리는 일(악보책 나누기·WAV 저장)의 진행과 취소. 워커에서 돌아 그동안에도 편집할 수 있다 -->
  {#if splitProgress !== undefined || wavProgress !== undefined || wavReady || stems.busy || stemReady || stems.clipped}
    <div class="job-toast" role="status">
      {#if splitProgress !== undefined}
        <div class="job">
          <span>{t(SPLIT_STAGE[splitProgress.stage])} {Math.round(splitProgress.fraction * 100)}%</span>
          <span class="job-bar"><span style:width="{Math.round(splitProgress.fraction * 100)}%"></span></span>
          <button class="small" onclick={cancelSplit}>{t("ui.cancel")}</button>
        </div>
      {/if}
      {#if wavProgress !== undefined}
        <div class="job">
          <span>{t("ui.wavRendering")} {Math.round(wavProgress * 100)}%</span>
          <span class="job-bar"><span style:width="{Math.round(wavProgress * 100)}%"></span></span>
          <button class="small" onclick={cancelWav}>{t("ui.cancel")}</button>
        </div>
      {/if}
      {#if wavReady}
        <div class="job">
          <span>{t("ui.wavReady")}</span>
          <button class="small" disabled={wavSaving} onclick={saveReadyWav}>{t("ui.wavSave")}…</button>
          <button class="small" onclick={() => (wavReady = undefined)}>{t("ui.wavDiscard")}</button>
        </div>
      {/if}
      <StemJobRows
        {stems}
        ready={stemReady !== undefined}
        saving={stemSaving}
        blocked={wavProgress !== undefined || bakingSong}
        onsave={saveReadyStems}
        ondiscard={() => (stemReady = undefined)}
        onlower={() => {
          stemReady = undefined;
          void stems.lowerAll();
        }}
      />
    </div>
  {/if}
</main>
{#if tapPadShown}<TapPad tap={tapEntry} ready={!tapEntry.refusal(song)} />{/if}

<ViewGuard floating onfail={viewFailed("dialog")} onclose={closeAllDialogs}>
{#if optimizing}
  {@const o = optimizing}
  {@const kept = o.after === o.before}
  <OptimizePreview
    title={t("ui.previewCompactTitle")}
    summary={kept ? t(o.kept === "tempo" ? "ui.compactKeptTempo" : "ui.compactKept") : t("ui.previewCompactSummary")}
    rows={kept ? [] : previewRows(o.before, o.after, profile)}
    limit={widestLimit(profile)}
    blocked={kept}
    where={scoreLabel}
    onapply={applyOptimize}
    onclose={() => (optimizing = undefined)}
  />
{/if}
{#if fitOpen && song}
  <FitDialog
    {song}
    title={songTitle(song, fileName)}
    {profile}
    {colors}
    locked={lockedIds}
    {activeTrackId}
    chars={exportCount?.song === song ? exportCount.chars : undefined}
    {chordsOf}
    tab={fitOpen.tab}
    ontab={(tab, target) => {
      if (fitOpen && fitOpen.tab !== tab) stopPreview();
      if (fitOpen) fitOpen = { ...fitOpen, tab, target };
    }}
    mergeTarget={fitOpen.target}
    ways={labs.on ? bookWaysView : undefined}
    wayListening={ensembleListening}
    onfirstseat={(count) => {
      stopPreview();
      bookWaysView.firstSeat = count;
      void runSplit();
    }}
    onlistenway={listenWay}
    onapplyway={applyWay}
    spreadSource={fitOpen.source}
    where={scoreLabel}
    onseek={seekTo}
    onspot={(trackId, spot) => void goToUnwritable({ trackId, ...spot })}
    onfixlengths={(ids, back) => openLoose(ids, back ? { kind: "split" } : undefined)}
    onapply={(command, task, into) => {
      stopPreview();
      applyChordTool(command, task, into);
    }}
    listening={previewing}
    mergeLab
    listenAt={previewing ? playhead : undefined}
    ondropped={(shown) => (mergeShown = shown)}
    trimLab={labs.on}
    ontrimmarks={(marks) => (trimView = marks)}
    compare={fitPlanCompare}
    markvoices={(s, places) => setCheckMarkers(voiceMarkers(places), t("ui.fitPlan")).apply(s)}
    onplanmarks={(marks) => (planView = marks)}
    ontrack={(id) => (activeTrackId = id)}
    onlisten={listenPreview}
    onstoplisten={stopPreview}
    onclose={() => {
      stopPreview();
      planView = undefined;
      trimView = undefined;
      mergeShown = undefined;
      fitOpen = undefined;
      bookWaysView.reset();
      booksRunner.cancel();
      fewer = undefined;
    }}
    split={split && split.song === song ? split.plan : undefined}
    {splitProgress}
    splitError={splitFailed === song ? t("ui.splitFailed") : undefined}
    fewer={split && fewer?.song === split.song ? fewer.value : undefined}
    onfewer={applyFewer}
    spreadOn={splitPrefs.spread}
    thoroughOn={splitPrefs.thorough}
    onspread={(on) => {
      setSplitSpread(on);
      void runSplit();
    }}
    onthorough={(on) => {
      setSplitThorough(on);
      void runSplit();
    }}
    fixed={fixedCuts}
    cursor={editCursor()}
    onfix={fixCut}
    onunfixall={unfixAll}
    cutSaved={labs.on}
    showCut={fitOpen.showCut}
    onshowncut={() => fitOpen && (fitOpen = { ...fitOpen, showCut: undefined })}
    onmovecut={moveCut}
    onpausecut={cutMarkerOn ? pauseCut : undefined}
    onturn={(target, result, index) => void listenTurn(target, result, index)}
    {turning}
    against={!!reference || !!video}
    previewOn={splitPrefs.preview}
    onpreview={setSplitPreview}
    progressLabel={(p) => t(SPLIT_STAGE[p.stage])}
  />
{/if}
{#if ensembleOpen && ensembleValue && song}
  <EnsembleDialog
    {song}
    summary={ensembleValue}
    {profile}
    listening={ensembleListening}
    onlisten={listenEnsemble}
    onrole={assignRole}
    ontrack={(id) => (activeTrackId = id)}
    onfix={fixEnsemble}
    onexport={openOutput}
    onclose={() => {
      stopPreview();
      ensembleOpen = false;
    }}
  />
{/if}
{#if sharing && song}
  <ShareDialog
    {song}
    summary={sharing.summary}
    text={sharing.text}
    base={shareBase(location.href)}
    sendsFile={sendsByShare(PROJECT_EXTENSION)}
    testing={SHARE_TEST_ON && currentIsBeta()}
    onfile={() => saveProject()}
    onfix={(ids) => openLoose(ids)}
    onclose={() => (shareOpen = false)}
  />
{/if}
{#if midiOutOpen}
  <MidiOutDialog
    rows={midiRows}
    overflow={midiPlan?.overflow[0] ? midiScoreName(midiPlan.overflow[0]) : undefined}
    gameLike={listenGame}
    onsync={startMidiSync}
    onsyncstop={() => engine.stopMidiSync()}
    onpanic={() => (playback.stop(), engine.midiPanic())}
    onclose={() => (midiOutOpen = false)}
  />
{/if}
{#if driveOpen}
  <DriveDialog
    mode={driveOpen.mode}
    loginError={driveOpen.loginError}
    afterLogin={driveOpen.afterLogin}
    base={shareBase(location.href)}
    song={driveSong}
    onopen={openFromDriveFile}
    onleave={keepForLogin}
    onopened={driveOpened}
    onsaved={driveSaved}
    onflash={flash}
    onclose={() => (driveOpen = undefined)}
  />
{/if}
{#if driveAuto?.asking}
  <DriveConflictDialog
    conflict={driveAuto.conflict}
    onsettle={async (choice) => (await driveAuto?.settle(choice)) ?? false}
    onsavenew={async () => (await driveAuto?.saveGone()) ?? false}
    oncut={async () => (await driveAuto?.cut()) ?? false}
    onclose={() => driveAuto && (driveAuto.asking = false)}
  />
{/if}
{#if shared}
  {#key shared}
    {@const link = shared}
    <SharedSongDialog
      {link}
      summary={sharedValue}
      listening={ensembleListening}
      onlisten={listenShared}
      sound={packs.length === 0
        ? { label: basicState === "getting" ? t("ui.basicSoundGetting") : t("ui.basicSoundGet", { mb: basicSoundMB() }), busy: basicState === "getting", failed: basicState === "failed", get: () => void getBasic() }
        : undefined}
      apart={isTouchWebKit(navigator.userAgent, navigator.maxTouchPoints) && !installed}
      onopen={openSharedSong}
      onclose={() => closeShared(link)}
    />
  {/key}
{/if}
{#if output}
  <OutputPanel
    song={song!}
    title={songTitle(song!, fileName)}
    rows={output.rows}
    tempo={output.tempo}
    {profile}
    {chordsOf}
    copied={exportCopied}
    {colors}
    oncopied={(stamps) => {
      exportCopied = stamps;
      guideCount("export.copy");
    }}
    ontrack={(id) => (activeTrackId = id)}
    onseek={seekTo}
    onconvert={convertAdviceTempo}
    ondistribute={(source) => openFit("spread", source)}
    onsplit={() => openFit("split")}
    onchecks={() => (statusPanel = "checks")}
    onspot={(trackId, spot) => void goToUnwritable({ trackId, ...spot })}
    onfixlengths={(ids, pick) => openLoose(ids, { kind: "output", pick })}
    resume={outputResume}
    onduo={setDuo}
    duoLab={labs.on}
    onclose={() => {
      stopPreview();
      outputOpen = false;
      outputResume = undefined;
    }}
  >
    {#snippet ensemble(closeThen)}
      {#if ensembleValue && song}
        <EnsembleBand {song} summary={ensembleValue} {profile} listening={ensembleListening} onlisten={listenEnsemble} onrole={assignRole} ontrack={(id) => closeThen(() => (activeTrackId = id))} onshare={() => closeThen(openShare)} />
      {/if}
    {/snippet}
  </OutputPanel>
{/if}
</ViewGuard>

{#snippet messagesPanel()}
  <div class="msg-head">
    <strong>{t("ui.statusMessages")}</strong>
    <span class="spacer"></span>
    <button
      class="icon"
      title={t("ui.dismiss")}
      aria-label={t("ui.dismiss")}
      onclick={() => {
        // 소리 장치 알림은 닫으면 끝 (다음에 또 바뀌면 다시 뜬다)
        audioChanged = false;
        midiLost = false;
        dismissedSig = messagesSig;
      }}><Icon name="x" /></button
    >
  </div>
  {#if error && unwritablePlace?.message === error}
    <LooseNotice place={unwritablePlace} ongo={() => void goToUnwritable()} />
  {:else if error}<p class="msg-error">{error}</p>{/if}
  {#if midiLost}
    <p class="msg-error">{t("ui.midiOutLost")} <button class="small" onclick={() => (midiOutOpen = true)}>{t("ui.midiOutReconnect")}</button></p>
  {/if}
  {#if looseNotice}
    <LooseNotice
      place={looseNotice}
      ongo={() => void goToUnwritable(looseNotice)}
      onfix={() => openLoose()}
      onmute={() => {
        looseMuted = true;
        looseNotice = undefined;
      }}
    />
  {/if}
  {#if showSoundOffer}
    <p class="sound-offer">
      {t(basicState === "lost" ? "ui.basicSoundLost" : "ui.basicSoundOffer")}
      <button onclick={getBasicAndPlay} disabled={basicState === "getting"}>{basicState === "getting" ? t("ui.basicSoundGetting") : t("ui.basicSoundGet", { mb: basicSoundMB() })}</button>
      <button class="link" onclick={() => packInput.click()}>{t("ui.addPack")}</button>
      {#if basicState === "failed"}<span class="msg-error">{t("ui.basicSoundFailed")}</span>{/if}
    </p>
  {/if}
  {#if basicPlayed.length > 0}
    <p class="muted">{t("ui.basicSoundPlaying", { count: basicPlayed.length, list: basicPlayed.join(", ") })}</p>
  {/if}
  {#if playback.unresolved.length > 0}
    <p class="msg-warn">{t("ui.unresolved", { list: [...new Set(playback.unresolved.map((u) => instrumentLabel({ canonical: u.instrument, program: u.program })))].join(", ") })}</p>
  {/if}
  {#if notices.length > 0}
    <ul class="notices">
      {#each notices as d, i (i)}
        <li class="msg-row {levelClass(d.level)}"><span class="muted">{d.where}</span> {diag(d)}</li>
      {/each}
    </ul>
  {/if}
  {#if audioChanged}
    <p class="notice msg-warn">
      {t("ui.audioOutputChanged")}
      <button class="small" onclick={rebuildAfterChange}>{t("ui.audioRebuild")}</button>
    </p>
  {/if}
  {#if syncRecheckHint(labs.on, audioChanged, syncOffsetMs)}
    <!-- 실험실 눌러서 맞추기: 보정 값을 넣어 둔 채 출력이 바뀌면 그 값이 더는 맞지 않을 수 있다 -->
    <p class="notice msg-warn">
      {t("ui.syncRecheck", { value: syncOffsetMs > 0 ? `+${syncOffsetMs}` : String(syncOffsetMs) })}
      <button class="small" onclick={() => (settings = { section: "playback", tapSync: true })}>{t("ui.syncTap")}…</button>
    </p>
  {/if}
  {#if losses && song}
    <LossList title={losses.title} items={losses.items} timeSig={song.timeSig} ongo={jumpTo} />
  {/if}
  {#if offerUtf8}
    <p class="notice msg-info">
      {t("ui.cp949Hint")}
      <button class="small" onclick={() => save3mle("utf-8")}>{t("ui.saveUtf8")}</button>
    </p>
  {/if}
{/snippet}

{#snippet bottomTabs()}
  <!-- 새 배치 아래 칸 머리의 [MML | 목록 | 믹서] 탭. 선택한 트랙의 줄(TrackHead)이나 트랙 띠가 바로 오른쪽에 붙는다 (TrackPane) -->
  <span class="seg" role="tablist" aria-label={t("ui.bottomTabs")}>
    <button role="tab" class:on={bottomTab === "mml"} aria-selected={bottomTab === "mml"} onclick={() => setBottom(false, "mml")}>{t("ui.bottomTabMml")}</button>
    <button role="tab" class:on={bottomTab === "list"} aria-selected={bottomTab === "list"} onclick={() => setBottom(false, "list")}>{t("ui.bottomTabList")}</button>
    <button role="tab" class:on={bottomTab === "mixer"} aria-selected={bottomTab === "mixer"} title={t("ui.bottomTabMixerHelp")} onclick={() => setBottom(false, "mixer")}>{t("ui.bottomTabMixer")}</button>
  </span>
{/snippet}

{#snippet bottomFoldButton()}
  <button
    class="icon"
    title={(bottomFolded ? t("ui.bottomUnfold") : t("ui.bottomFold")) + hint("view.bottomFold")}
    aria-label={bottomFolded ? t("ui.bottomUnfold") : t("ui.bottomFold")}
    aria-expanded={!bottomFolded}
    onclick={toggleBottomFold}><Icon name={bottomFolded ? "chevron-up" : "chevron-down"} /></button
  >
{/snippet}

{#snippet bottomBody()}
  {#if bottomTab === "list" && !bottomFolded}
    <div class="bottom-list notes">
      {#if activeTrack && song}
        <NoteList
          trackName={activeTrack.name}
          notes={activeTrack.notes}
          selected={selectedIds}
          timeSig={song.timeSig}
          onpick={(note) => goToCheck(activeTrack, note)}
          fill
        />
      {:else}
        <p class="muted">{t("ui.listPickTrack")}</p>
      {/if}
    </div>
  {/if}
  {#if bottomTab === "mixer" && !bottomFolded && song}
    <div class="bottom-list">
      <MixerTab
        {song}
        values={listenDb}
        gameLike={listenGame}
        {activeTrackId}
        trackName={trackLabel}
        trackColor={(tr) => colors.get(tr.id) ?? tr.color}
        locked={lockedIds}
        pendingNote={listenPending}
        onchange={(id, db) => (listenDb = withListenDb(listenDb, id, db))}
        onresetall={() => (listenDb = {})}
        ongamelike={(on) => (listenGame = on)}
        onmove={moveListenToV}
        onlisten={updateTrack}
        onpick={(id) => trackActions.select(id)}
        volumeStep={volumeStepper}
        stems={{ open: openStems, blocked: stemsBlocked() }}
      />
    </div>
  {/if}
{/snippet}

{#snippet selectionInfo()}
  {#if song && activeTrack}
    <NoteInfo
      notes={pickedNotes()}
      volumeRange={selectedVolume}
      timeSig={song.timeSig}
      range={trackSoundingRange(profile, song, selectedTrack ?? activeTrack, canonicalOf)}
      endDb={selectedEndDb}
      onlength={setSelectedLength}
    />
  {/if}
{/snippet}

{#snippet checksPanel()}
  {#if analysis && song}<SongChecks
      {song}
      diagnostics={analysis.song}
      ongo={goToCheck}
      onbreaktimbre={breakTimbre}
      onfoldreview={openFoldReview}
      onfastrun={openFastRun}
      onloose={() => openLoose()}
      ontuplets={() => ((statusPanel = undefined), (tupletRestore = { offer: false, scope: "song" }))}
      onmove={openGameMove && (() => openGameMoveHere(true))}
      onsongfix={labs.on ? openSongFix : undefined}
    />{/if}
{/snippet}

{#snippet soundPanel()}
  <!-- 상태줄 "사운드팩 없음" 알약을 누르면 펼치는 두 줄 (설계_창배치_새로짜기 15-2). 받은 기본 소리가 있으면 켜기만 한다 -->
  <button
    disabled={basicState === "getting"}
    onclick={() => {
      statusPanel = undefined;
      void setBasicOn(true);
    }}><Icon name="download" size={14} />{basicState === "getting" ? t("ui.basicSoundGetting") : basicStored ? t("ui.basicSoundUse") : t("ui.basicSoundGet", { mb: basicSoundMB() })}</button
  >
  <button
    onclick={() => {
      statusPanel = undefined;
      packInput.click();
    }}><Icon name="plus" size={14} />{t("ui.addPack")}…</button
  >
  {#if basicState === "failed"}<p class="msg-error">{t("ui.basicSoundFailed")}</p>{/if}
  {#if basicState === "lost"}<p class="muted">{t("ui.basicSoundLost")}</p>{/if}
{/snippet}

{#snippet drivePanel()}
  {#if driveAuto}
    <DriveStatus
      state={driveAuto.state}
      onnow={() => {
        statusPanel = undefined;
        driveAuto?.now();
      }}
      onask={() => {
        statusPanel = undefined;
        driveAuto?.ask();
      }}
      onlogin={() => void driveLogin()}
      onbackups={() => {
        statusPanel = undefined;
        versionsOpen = true;
      }}
      onoff={() => switchDriveAuto(false)}
    />
  {/if}
{/snippet}

{#snippet helpPanel()}
  <HelpPopover
    {viewMode}
    onkeymap={() => {
      statusPanel = undefined;
      showKeymap = true;
    }}
  />
{/snippet}

{#if pwa.updateReady}
  <div class="update-bar" role="status">
    <span>{t(pwa.updateFailed ? "ui.updateSaveFailed" : "ui.updateReady")}</span>
    <button disabled={pwa.applying} onclick={() => applyUpdate(beforeUpdate)}>{t("ui.updateReload")}</button>
    {#if pwa.updateFailed}<button disabled={pwa.applying} onclick={reloadWithoutSaving}>{t("ui.updateReloadAnyway")}</button>{/if}
    <button onclick={() => (releaseNotes = "waiting")}>{t("ui.changelog")}</button>
    <button class="icon" title={t("ui.dismiss")} aria-label={t("ui.dismiss")} onclick={() => (pwa.updateReady = false)}><Icon name="x" /></button>
  </div>
{/if}
{#if draggingIn}
  <!-- 끄는 동안만 보인다. 눌림은 아래 화면이 그대로 받는다 -->
  <div class="drop-hint" aria-hidden="true"><span>{t("ui.dropHint")}</span></div>
{/if}
<StatusBar
  track={statusTrack}
  polyphony={statusPolyphony}
  chars={shell2 ? undefined : statusChars}
  textCursor={statusTextCursor}
  charsTrack={activeTrackId}
  unplayable={viewMode === "tab" ? unplayable : 0}
  onunplayable={() => tab?.nextUnplayable()}
  played={labs.on && song ? playedCount(song) : 0}
  checkCount={analysis?.song.length ?? 0}
  checkLevel={songCheckLevel}
  packCount={userPacks.length}
  basicOn={!!basicPack}
  listen={listenKey !== "" ? t("ui.listenMixBadge") : undefined}
  voice={voiceKey !== "" ? t("ui.listenVoiceBadge") : undefined}
  midi={midiPlan ? (midiOut.ready ? { text: `↗ ${t("ui.midiOut")} · ${midiOut.prefs.port ?? ""}`, alert: false } : { text: `↗ ${t("ui.midiOut")} (${t(midiOut.state === "unsupported" ? "ui.midiVoiceCannot" : "ui.midiOutOffShort")})`, alert: true }) : undefined}
  onmidi={() => (midiOutOpen = true)}
  onlisten={openListenMix}
  {instrumentCount}
  flash={compactNote}
  unsaved={unsavedNote}
  onretrysave={retryAutosave}
  onsaveproject={() => saveProject()}
  panel={statusPanel}
  onpanel={(p) => (statusPanel = p)}
  onpacks={() => (settings = { section: "packs" })}
  sound={soundPanel}
  soundBusy={basicState === "getting" ? t("ui.basicSoundGetting") : undefined}
  messages={showMessages ? messagesPanel : undefined}
  scope={scopeText}
  selection={pickedNotes().length > 0 ? selectionInfo : undefined}
  checks={checksPanel}
  help={helpPanel}
  drive={driveText !== undefined ? { text: driveText, alert: driveAuto?.state.at === "attention" || driveAuto?.state.at === "login" } : undefined}
  {drivePanel}
/>
<ToastHost />

<!-- 숨은 파일 입력란이 들어 있어 악보 열기 입력란보다 뒤에 둔다 -->
<SettingsFile
  bind:this={settingsFile}
  used={() => ({ "mmlce.keymaps": JSON.stringify(keymapStore), "mmlce.labs": labs.on ? "1" : "0", "mmlce.locale": i18n.locale })}
  onsave={(text, name) => void saveTextFile(text, name)}
  prepare={beforeSettings}
  unlock={() => lockForUpdate(false)}
  unsaved={!!song && !savedAsProject()}
  onsaveproject={() => saveProject()}
  onflash={flash}
/>
{#if phraseSave}
  <PhraseSaveDialog
    song={phraseSave.song}
    ids={phraseSave.ids}
    tab={tabOfPlayer(phraseSave.song.tracks.find((tr) => tr.notes.some((n) => phraseSave?.ids.has(n.id)))?.playerId)}
    listening={phraseListening === "save"}
    onlisten={(target, from, to) => void listenPhrase("save", target, from, to)}
    onstop={stopPreview}
    onsave={(name, phrase) => {
      const kept = keepPhrase(name, phrase);
      if (typeof kept === "string") return kept;
      flash(t("ui.phraseSaved", { name: kept.name }));
      if (phraseOpen) phraseFocus = kept.id;
      return undefined;
    }}
    onclose={() => (phraseSave = undefined)}
  />
{/if}
<Backup
  bind:this={backup}
  phrases={() => (labs.on ? loadPhrases().items : [])}
  onphrases={labs.on ? addBackupPhrases : undefined}
  source={backupSource}
  appVersion={__MMLCE_BUILD__.version}
  onsave={async (data, name) => {
    const saved = await saveFile(data, name, { fresh: true, mime: ZIP_MIME });
    report(saved, name, true);
    return saved.outcome !== "cancelled" && saved.outcome !== "retry" && saved.outcome !== "full";
  }}
  onopen={openFromBackup}
  onerror={(message) => (error = message)}
  onflash={flash}
/>
{#if asks.queue[0]}
  {#key asks.queue[0]}<AskDialog item={asks.queue[0]} />{/key}
{/if}
</div>
