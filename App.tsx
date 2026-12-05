import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from './theme';
import History from './History';
import Health from './Health';
import Stash from './Stash';
import SettingsModal from './Settings';
import DetailsFields from './DetailsFields';
import { BottleModal, DiaperModal } from './LogModals';
import {
  type Bottle,
  type Diaper,
  type MilkBag,
  type GrowthEntry,
  type VaccineEntry,
  type VisitRecord,
  type Dose,
  type Medicine,
  type Temperature,
  type Feed,
  type FeedKind,
  type Settings,
  type Side,
  DEFAULT_SETTINGS,
  PUMP_MODES,
  describeDurations,
  describeModes,
  endSide,
  formatAgo,
  formatClock,
  formatDate,
  formatDuration,
  formatTime,
  isPump,
  latestBy,
  migrateFeed,
  parseOunces,
  pickMessage,
  summarizeDay,
  upsertById,
  upsertMedicine,
  newId,
} from './helpers';

type Tab = 'feed' | 'history' | 'stash' | 'health';
// The steps of recording a feed
type Stage = 'idle' | 'feeding' | 'review';
// What is being timed: one side, both sides, or nothing (paused)
type Active = Side | 'both' | null;

// The feed being recorded right now
type CurrentFeed = {
  stage: Stage;
  kind: FeedKind; // nursing or pumping
  feedStart: number | null; // when the feed started
  leftMs: number; // time counted so far for each side, in milliseconds
  rightMs: number;
  totalMs: number; // length of the feed so far (both sides at once counts once)
  active: Active;
  segmentStart: number | null; // when the current stretch of timing started
  mode: string | null; // the selected pump mode
  modeMs: Record<string, number>; // time counted so far for each pump mode
  leftOunces: string; // what is typed on the summary screen
  rightOunces: string;
  notes: string;
  lastSide: Side | null; // the last single side that was timed
};

const EMPTY_FEED: CurrentFeed = {
  stage: 'idle',
  kind: 'nursing',
  feedStart: null,
  leftMs: 0,
  rightMs: 0,
  totalMs: 0,
  active: null,
  segmentStart: null,
  mode: null,
  modeMs: {},
  leftOunces: '',
  rightOunces: '',
  notes: '',
  lastSide: null,
};

const STORAGE_KEY = 'feeds';
const CURRENT_KEY = 'currentFeed';
const BOTTLES_KEY = 'bottles';
const DIAPERS_KEY = 'diapers';
const SETTINGS_KEY = 'settings';
const MEDICINES_KEY = 'medicines';
const DOSES_KEY = 'doses';
const TEMPS_KEY = 'temps';
const BAGS_KEY = 'milkBags';
const GROWTH_KEY = 'growth';
const VACCINES_KEY = 'vaccines';
const VISITS_KEY = 'visits';

export default function App() {
  // Becomes true once the saved data has been read from the phone
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<Tab>('feed');
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [bottles, setBottles] = useState<Bottle[]>([]);
  const [diapers, setDiapers] = useState<Diaper[]>([]);
  // Which quick-log box is open on the start screen
  const [logOpen, setLogOpen] = useState<'bottle' | 'diaper' | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [doses, setDoses] = useState<Dose[]>([]);
  const [temps, setTemps] = useState<Temperature[]>([]);
  const [bags, setBags] = useState<MilkBag[]>([]);
  const [growth, setGrowth] = useState<GrowthEntry[]>([]);
  const [vaccines, setVaccines] = useState<VaccineEntry[]>([]);
  // What mom noted for each well-child visit, by visit id
  const [visits, setVisits] = useState<Record<string, VisitRecord>>({});
  // The quote or tip on the start screen
  const [message, setMessage] = useState(pickMessage);
  const [current, setCurrent] = useState<CurrentFeed>(EMPTY_FEED);
  // The current time, refreshed every second while a timer is running
  const [now, setNow] = useState(Date.now());

  // When the app opens, load the saved feeds and any feed that was in progress
  useEffect(() => {
    async function load() {
      const savedFeeds = await AsyncStorage.getItem(STORAGE_KEY);
      if (savedFeeds) setFeeds(JSON.parse(savedFeeds).map(migrateFeed));
      const savedBottles = await AsyncStorage.getItem(BOTTLES_KEY);
      if (savedBottles) setBottles(JSON.parse(savedBottles));
      const savedDiapers = await AsyncStorage.getItem(DIAPERS_KEY);
      if (savedDiapers) setDiapers(JSON.parse(savedDiapers));
      const savedSettings = await AsyncStorage.getItem(SETTINGS_KEY);
      if (savedSettings) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(savedSettings) });
      const savedMedicines = await AsyncStorage.getItem(MEDICINES_KEY);
      if (savedMedicines) setMedicines(JSON.parse(savedMedicines));
      const savedDoses = await AsyncStorage.getItem(DOSES_KEY);
      if (savedDoses) setDoses(JSON.parse(savedDoses));
      const savedTemps = await AsyncStorage.getItem(TEMPS_KEY);
      if (savedTemps) setTemps(JSON.parse(savedTemps));
      const savedBags = await AsyncStorage.getItem(BAGS_KEY);
      if (savedBags) setBags(JSON.parse(savedBags));
      const savedGrowth = await AsyncStorage.getItem(GROWTH_KEY);
      if (savedGrowth) setGrowth(JSON.parse(savedGrowth));
      const savedVaccines = await AsyncStorage.getItem(VACCINES_KEY);
      if (savedVaccines) setVaccines(JSON.parse(savedVaccines));
      const savedVisits = await AsyncStorage.getItem(VISITS_KEY);
      if (savedVisits) setVisits(JSON.parse(savedVisits));

      const savedCurrent = await AsyncStorage.getItem(CURRENT_KEY);
      if (savedCurrent) {
        setCurrent({ ...EMPTY_FEED, ...JSON.parse(savedCurrent) });
        setNow(Date.now());
      }
      setLoaded(true);
    }
    load();
  }, []);

  // Save the feed in progress every time it changes, so it survives the app closing
  useEffect(() => {
    if (!loaded) return;
    if (current.stage === 'idle') AsyncStorage.removeItem(CURRENT_KEY);
    else AsyncStorage.setItem(CURRENT_KEY, JSON.stringify(current));
  }, [loaded, current]);

  // Keep the clock fresh: every second while a timer runs, otherwise every
  // 30 seconds so "2h 15m ago" on the start screen stays up to date
  useEffect(() => {
    const delay = current.active === null ? 30000 : 1000;
    const interval = setInterval(() => setNow(Date.now()), delay);
    return () => clearInterval(interval);
  }, [current.active]);

  // Updates the feeds on screen and saves them on the phone
  function saveFeeds(next: Feed[]) {
    setFeeds(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  function saveBottles(next: Bottle[]) {
    setBottles(next);
    AsyncStorage.setItem(BOTTLES_KEY, JSON.stringify(next));
  }

  function saveSettings(next: Settings) {
    setSettings(next);
    AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  }

  function saveDiapers(next: Diaper[]) {
    setDiapers(next);
    AsyncStorage.setItem(DIAPERS_KEY, JSON.stringify(next));
  }

  // Adds a bottle, or replaces it if one with the same id already exists
  function upsertBottle(bottle: Bottle) {
    const exists = bottles.some((item) => item.id === bottle.id);
    saveBottles(
      exists
        ? bottles.map((item) => (item.id === bottle.id ? bottle : item))
        : [...bottles, bottle],
    );
  }

  function upsertDiaper(diaper: Diaper) {
    const exists = diapers.some((item) => item.id === diaper.id);
    saveDiapers(
      exists
        ? diapers.map((item) => (item.id === diaper.id ? diaper : item))
        : [...diapers, diaper],
    );
  }

  function saveMedicines(next: Medicine[]) {
    setMedicines(next);
    AsyncStorage.setItem(MEDICINES_KEY, JSON.stringify(next));
  }

  function saveDoses(next: Dose[]) {
    setDoses(next);
    AsyncStorage.setItem(DOSES_KEY, JSON.stringify(next));
  }

  function saveGrowth(next: GrowthEntry[]) {
    setGrowth(next);
    AsyncStorage.setItem(GROWTH_KEY, JSON.stringify(next));
  }

  function saveVaccines(next: VaccineEntry[]) {
    setVaccines(next);
    AsyncStorage.setItem(VACCINES_KEY, JSON.stringify(next));
  }

  function saveVisits(next: Record<string, VisitRecord>) {
    setVisits(next);
    AsyncStorage.setItem(VISITS_KEY, JSON.stringify(next));
  }

  function saveBags(next: MilkBag[]) {
    setBags(next);
    AsyncStorage.setItem(BAGS_KEY, JSON.stringify(next));
  }

  // Saves several changed bags at once (used by the thaw planner)
  function updateBags(changed: MilkBag[]) {
    saveBags(changed.reduce((list, bag) => upsertById(list, bag), bags));
  }

  function saveTemps(next: Temperature[]) {
    setTemps(next);
    AsyncStorage.setItem(TEMPS_KEY, JSON.stringify(next));
  }

  // Saves a dose and remembers its medicine (with the hours between doses)
  function upsertDose(dose: Dose, medicine: Medicine) {
    saveDoses(upsertById(doses, dose));
    saveMedicines(upsertMedicine(medicines, medicine));
  }

  // Changes some details of the feed in progress
  function update(changes: Partial<CurrentFeed>) {
    setCurrent({ ...current, ...changes });
  }

  // Works out the new totals after adding the time since the last change
  function countRunningTime(at: number): Partial<CurrentFeed> {
    if (current.active === null || current.segmentStart === null) return {};
    const segment = at - current.segmentStart;
    const mode = current.mode;
    return {
      leftMs: current.leftMs + (current.active !== 'right' ? segment : 0),
      rightMs: current.rightMs + (current.active !== 'left' ? segment : 0),
      totalMs: current.totalMs + segment,
      modeMs: mode
        ? { ...current.modeMs, [mode]: (current.modeMs[mode] ?? 0) + segment }
        : current.modeMs,
    };
  }

  function startFeed(kind: FeedKind) {
    update({ stage: 'feeding', kind, feedStart: Date.now() });
  }

  // Left, Right or Both was tapped
  function handleTimerPress(pressed: Side | 'both') {
    const at = Date.now();
    // Tapping what is already running pauses it
    const pausing = current.active === pressed;
    update({
      ...countRunningTime(at),
      active: pausing ? null : pressed,
      segmentStart: pausing ? null : at,
      // Remember the last single side used, for the "Start on" hint next time
      lastSide: pausing ? current.lastSide : pressed === 'both' ? null : pressed,
    });
    setNow(at);
  }

  function handleModePress(pressed: string) {
    const at = Date.now();
    update({
      ...countRunningTime(at),
      segmentStart: current.active !== null ? at : null,
      // Tapping the selected mode turns it off
      mode: current.mode === pressed ? null : pressed,
    });
    setNow(at);
  }

  function finishFeed() {
    update({
      ...countRunningTime(Date.now()),
      active: null,
      segmentStart: null,
      stage: 'review',
    });
  }

  // Clears everything so the next feed starts fresh
  function resetFeed() {
    setCurrent(EMPTY_FEED);
    setMessage(pickMessage());
  }

  function saveCurrentFeed() {
    if (current.feedStart === null) return;
    const feed: Feed = {
      id: String(current.feedStart),
      startTime: current.feedStart,
      leftDuration: current.leftMs,
      rightDuration: current.rightMs,
      totalDuration: current.totalMs,
      leftOunces: parseOunces(current.leftOunces),
      rightOunces: parseOunces(current.rightOunces),
      notes: current.notes.trim() || undefined,
      modeDurations: Object.keys(current.modeMs).length > 0 ? current.modeMs : undefined,
      lastSide: current.lastSide ?? undefined,
      kind: current.kind,
    };
    saveFeeds([...feeds, feed]);
    resetFeed();

    // After pumping, offer to add the milk to the stash
    const ounces = (feed.leftOunces ?? 0) + (feed.rightOunces ?? 0);
    if (feed.kind === 'pump' && ounces > 0) {
      const store = (status: 'fridge' | 'freezer') =>
        saveBags([
          ...bags,
          {
            id: newId(),
            pumpedAt: feed.startTime,
            ounces: Math.round(ounces * 100) / 100,
            status,
            frozenAt: status === 'freezer' ? Date.now() : undefined,
          },
        ]);
      Alert.alert(
        'Add to your milk stash?',
        `${Math.round(ounces * 100) / 100} oz from this session`,
        [
          { text: 'Fridge', onPress: () => store('fridge') },
          { text: 'Freezer', onPress: () => store('freezer') },
          { text: 'Not now', style: 'cancel' },
        ],
      );
    }
  }

  function confirmDiscard() {
    Alert.alert('Discard this feed?', 'It will not be saved.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: resetFeed },
    ]);
  }

  function deleteFeed(id: string) {
    saveFeeds(feeds.filter((feed) => feed.id !== id));
  }

  // Replaces a saved feed with an edited version (same id)
  function updateFeed(updated: Feed) {
    saveFeeds(feeds.map((feed) => (feed.id === updated.id ? updated : feed)));
  }

  // Show a blank screen for the instant it takes to read the saved data
  if (!loaded) return <View style={styles.container} />;

  // Times to show, including the stretch that is still running
  const { active, stage } = current;
  const running =
    active !== null && current.segmentStart !== null ? Math.max(0, now - current.segmentStart) : 0;
  const leftShown = current.leftMs + (active === 'left' || active === 'both' ? running : 0);
  const rightShown = current.rightMs + (active === 'right' || active === 'both' ? running : 0);
  const totalShown = current.totalMs + running;

  // The line above the timer
  const pumping = current.kind === 'pump';
  const verb = pumping ? 'Pumping' : 'Feeding';
  let status = 'Tap a side to start';
  if (active === 'both') status = `${verb} on both sides`;
  else if (active) status = `${verb} on the ${active} side`;
  else if (current.totalMs > 0) status = 'Paused';
  // The most recent nursing feed and bottle. The latest of the two is the last feeding.
  const lastNursing = latestBy(
    feeds.filter((feed) => !isPump(feed)),
    (feed) => feed.startTime,
  );
  const lastBottle = latestBy(bottles, (bottle) => bottle.time);
  const nursingTime = lastNursing?.startTime ?? 0;
  const bottleTime = lastBottle?.time ?? 0;
  const lastFeedTime = Math.max(nursingTime, bottleTime);
  const lastWasBottle = lastBottle !== null && bottleTime > nursingTime;
  const lastFeedText =
    lastFeedTime > 0
      ? `${formatDate(lastFeedTime)} at ${formatClock(lastFeedTime)}${lastWasBottle ? ' (bottle)' : ''}`
      : 'No feeds yet';
  // The side to start on next: the one the last nursing feed ended on
  const startSide = lastNursing ? endSide(lastNursing) : undefined;
  // Today's totals
  const today = summarizeDay(feeds, bottles, diapers, new Date(now), settings);
  const isTip = message.startsWith('Tip: ');
  const modeSummary = describeModes(current.modeMs);

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <View style={styles.screen}>
        {tab === 'feed' && stage === 'idle' && (
          <View style={styles.centered}>
            <Pressable
              onPress={() => setSettingsOpen(true)}
              style={styles.settingsButton}
              hitSlop={12}
            >
              <Ionicons name="settings-outline" size={24} color={colors.textSoft} />
            </Pressable>

            <View style={styles.lastFeed}>
              <Text style={styles.lastFeedLabel}>Last feeding:</Text>
              <Text style={styles.lastFeedTime}>{lastFeedText}</Text>
              {lastFeedTime > 0 && (
                <Text style={styles.lastFeedAgo}>{formatAgo(now - lastFeedTime)}</Text>
              )}
              {startSide && (
                <View style={styles.startSide}>
                  <Ionicons name="swap-horizontal" size={16} color={colors.moon} />
                  <Text style={styles.startSideText}>
                    Start on the {startSide} side (last feed ended there)
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.todayRow}>
              <Stat label="Feeds today" value={String(today.feedCount)} />
              <Stat
                label="Nursing today"
                value={today.nursingMs > 0 ? formatDuration(today.nursingMs) : '–'}
              />
              <Stat label="Ounces fed" value={today.fedOunces > 0 ? `${today.fedOunces}` : '–'} />
            </View>

            <View style={styles.messageCard}>
              <Ionicons
                name={isTip ? 'bulb-outline' : 'heart-outline'}
                size={22}
                color={colors.moon}
              />
              <Text style={styles.message}>{isTip ? message.slice(5) : message}</Text>
            </View>

            <View style={styles.actionGrid}>
              <View style={styles.actionRow}>
                <ActionTile
                  label="Nurse"
                  icon={
                    <MaterialCommunityIcons name="mother-nurse" size={30} color={colors.moon} />
                  }
                  onPress={() => startFeed('nursing')}
                />
                <ActionTile
                  label="Pump"
                  icon={<Ionicons name="water-outline" size={30} color={colors.moon} />}
                  onPress={() => startFeed('pump')}
                />
              </View>
              <View style={styles.actionRow}>
                <ActionTile
                  label="Bottle"
                  icon={
                    <MaterialCommunityIcons
                      name="baby-bottle-outline"
                      size={30}
                      color={colors.moon}
                    />
                  }
                  onPress={() => setLogOpen('bottle')}
                />
                <ActionTile
                  label="Diaper"
                  icon={
                    <MaterialCommunityIcons
                      name="human-baby-changing-table"
                      size={30}
                      color={colors.moon}
                    />
                  }
                  onPress={() => setLogOpen('diaper')}
                />
              </View>
            </View>
          </View>
        )}

        {tab === 'feed' && stage === 'feeding' && (
          <View style={styles.centered}>
            <Text style={styles.status}>{status}</Text>
            <Text style={styles.timer}>{formatTime(totalShown)}</Text>

            <View style={styles.buttonRow}>
              <SideButton
                label="Left"
                time={formatTime(leftShown)}
                active={active === 'left' || active === 'both'}
                onPress={() => handleTimerPress('left')}
              />
              <SideButton
                label="Right"
                time={formatTime(rightShown)}
                active={active === 'right' || active === 'both'}
                onPress={() => handleTimerPress('right')}
              />
            </View>

            {pumping && (
              <Pressable
                onPress={() => handleTimerPress('both')}
                style={[styles.chip, styles.bothChip, active === 'both' && styles.chipActive]}
              >
                <Text style={styles.chipLabel}>
                  {active === 'both' ? 'Both sides · tap to pause' : 'Both sides at once'}
                </Text>
              </Pressable>
            )}

            {pumping && <Text style={styles.modeTitle}>Pump mode (optional)</Text>}
            {pumping && (
              <View style={styles.modeRow}>
                {PUMP_MODES.map((name) => {
                  const time = (current.modeMs[name] ?? 0) + (current.mode === name ? running : 0);
                  return (
                    <Pressable
                      key={name}
                      onPress={() => handleModePress(name)}
                      style={[styles.chip, current.mode === name && styles.chipActive]}
                    >
                      <Text style={styles.chipLabel}>
                        {name} · {formatTime(time)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <Pressable onPress={finishFeed} style={styles.finishButton}>
              <Ionicons name="checkmark" size={20} color={colors.accent} />
              <Text style={styles.finishLabel}>{pumping ? 'Finish pumping' : 'Finish feed'}</Text>
            </Pressable>
          </View>
        )}

        {tab === 'feed' && stage === 'review' && (
          <ScrollView
            contentContainerStyle={styles.review}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
          >
            <Text style={styles.reviewTitle}>{pumping ? 'Pumping summary' : 'Feed summary'}</Text>
            <View style={styles.reviewCard}>
              <Text style={styles.reviewMain}>
                Started at {formatClock(current.feedStart ?? Date.now())} ·{' '}
                {formatDuration(current.totalMs)} total
              </Text>
              <Text style={styles.reviewLine}>
                {describeDurations(current.leftMs, current.rightMs)}
              </Text>
              {modeSummary !== '' && <Text style={styles.reviewLine}>{modeSummary}</Text>}
            </View>

            <DetailsFields
              leftOunces={current.leftOunces}
              rightOunces={current.rightOunces}
              notes={current.notes}
              onChangeLeft={(text) => update({ leftOunces: text })}
              onChangeRight={(text) => update({ rightOunces: text })}
              onChangeNotes={(text) => update({ notes: text })}
            />

            <Pressable onPress={saveCurrentFeed} style={styles.primaryButton}>
              <Text style={styles.primaryLabel}>{pumping ? 'Save pumping' : 'Save feed'}</Text>
            </Pressable>

            <View style={styles.reviewLinks}>
              <Pressable onPress={() => update({ stage: 'feeding' })} hitSlop={12}>
                <Text style={styles.linkText}>Back to timer</Text>
              </Pressable>
              <Pressable onPress={confirmDiscard} hitSlop={12}>
                <Text style={styles.linkDanger}>Discard</Text>
              </Pressable>
            </View>
          </ScrollView>
        )}

        {tab === 'history' && (
          <History
            feeds={feeds}
            bottles={bottles}
            diapers={diapers}
            onDeleteFeed={deleteFeed}
            onUpdateFeed={updateFeed}
            onSaveBottle={upsertBottle}
            onDeleteBottle={(id) => saveBottles(bottles.filter((item) => item.id !== id))}
            onSaveDiaper={upsertDiaper}
            onDeleteDiaper={(id) => saveDiapers(diapers.filter((item) => item.id !== id))}
            medicines={medicines}
            doses={doses}
            temps={temps}
            onSaveDose={upsertDose}
            onDeleteDose={(id) => saveDoses(doses.filter((item) => item.id !== id))}
            onSaveTemp={(temp) => saveTemps(upsertById(temps, temp))}
            onDeleteTemp={(id) => saveTemps(temps.filter((item) => item.id !== id))}
            settings={settings}
            backupData={{
              feeds,
              bottles,
              diapers,
              medicines,
              doses,
              temps,
              bags,
              growth,
              vaccines,
              visits,
              settings,
            }}
            onRestore={(data) => {
              saveFeeds(data.feeds);
              saveBottles(data.bottles);
              saveDiapers(data.diapers);
              saveMedicines(data.medicines);
              saveDoses(data.doses);
              saveTemps(data.temps);
              saveBags(data.bags);
              saveGrowth(data.growth);
              saveVaccines(data.vaccines);
              saveVisits(data.visits);
              saveSettings(data.settings);
            }}
          />
        )}

        {tab === 'stash' && (
          <Stash
            bags={bags}
            bottles={bottles}
            now={now}
            onSaveBag={(bag) => saveBags(upsertById(bags, bag))}
            onSaveBags={updateBags}
            onDeleteBag={(id) => saveBags(bags.filter((item) => item.id !== id))}
          />
        )}

        {tab === 'health' && (
          <Health
            medicines={medicines}
            doses={doses}
            temps={temps}
            now={now}
            onSaveDose={upsertDose}
            onSaveTemp={(temp) => saveTemps(upsertById(temps, temp))}
            growth={growth}
            vaccines={vaccines}
            onSaveGrowth={(entry) => saveGrowth(upsertById(growth, entry))}
            onDeleteGrowth={(id) => saveGrowth(growth.filter((item) => item.id !== id))}
            onSaveVaccine={(entry) => saveVaccines(upsertById(vaccines, entry))}
            onDeleteVaccine={(id) => saveVaccines(vaccines.filter((item) => item.id !== id))}
            visits={visits}
            onSaveVisit={(id, record) => saveVisits({ ...visits, [id]: record })}
            settings={settings}
            onSaveSettings={saveSettings}
          />
        )}
      </View>

      <View style={styles.tabBar}>
        <Pressable onPress={() => setTab('feed')} style={styles.tabButton}>
          <Ionicons
            name="add-circle-outline"
            size={24}
            color={tab === 'feed' ? colors.accent : colors.textSoft}
          />
          <Text style={[styles.tabLabel, tab === 'feed' && styles.tabLabelActive]}>Track</Text>
        </Pressable>
        <Pressable onPress={() => setTab('history')} style={styles.tabButton}>
          <Ionicons
            name="calendar-outline"
            size={24}
            color={tab === 'history' ? colors.accent : colors.textSoft}
          />
          <Text style={[styles.tabLabel, tab === 'history' && styles.tabLabelActive]}>History</Text>
        </Pressable>
        <Pressable onPress={() => setTab('stash')} style={styles.tabButton}>
          <Ionicons
            name="snow-outline"
            size={24}
            color={tab === 'stash' ? colors.accent : colors.textSoft}
          />
          <Text style={[styles.tabLabel, tab === 'stash' && styles.tabLabelActive]}>Stash</Text>
        </Pressable>
        <Pressable onPress={() => setTab('health')} style={styles.tabButton}>
          <Ionicons
            name="medkit-outline"
            size={24}
            color={tab === 'health' ? colors.accent : colors.textSoft}
          />
          <Text style={[styles.tabLabel, tab === 'health' && styles.tabLabelActive]}>Health</Text>
        </Pressable>
      </View>

      <SettingsModal
        visible={settingsOpen}
        settings={settings}
        onSave={(next) => {
          saveSettings(next);
          setSettingsOpen(false);
        }}
        onClose={() => setSettingsOpen(false)}
      />
      <BottleModal
        visible={logOpen === 'bottle'}
        editing={null}
        onSave={(bottle) => {
          upsertBottle(bottle);
          setLogOpen(null);
        }}
        onClose={() => setLogOpen(null)}
      />
      <DiaperModal
        visible={logOpen === 'diaper'}
        editing={null}
        onSave={(diaper) => {
          upsertDiaper(diaper);
          setLogOpen(null);
        }}
        onClose={() => setLogOpen(null)}
      />
    </View>
  );
}

// One of the four Nurse / Pump / Bottle / Diaper buttons on the start screen
function ActionTile(props: { label: string; icon: any; onPress: () => void }) {
  return (
    <Pressable onPress={props.onPress} style={styles.actionTile}>
      {props.icon}
      <Text style={styles.actionLabel}>{props.label}</Text>
    </Pressable>
  );
}

// One small box in the "today" row on the start screen
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

type SideButtonProps = {
  label: string;
  time: string;
  active: boolean;
  onPress: () => void;
};

function SideButton({ label, time, active, onPress }: SideButtonProps) {
  return (
    <Pressable onPress={onPress} style={[styles.sideButton, active && styles.sideButtonActive]}>
      <Text style={styles.sideLabel}>{label}</Text>
      <Text style={styles.sideTime}>{time}</Text>
      <Text style={styles.sideHint}>{active ? 'Running' : 'Tap to start'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  screen: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  settingsButton: { position: 'absolute', top: 60, right: 24 },

  // Start screen
  lastFeed: { alignItems: 'center', marginBottom: 24 },
  lastFeedLabel: { color: colors.textSoft, fontSize: 15 },
  lastFeedTime: { color: colors.text, fontSize: 22, fontWeight: '600', marginTop: 4 },
  lastFeedAgo: { color: colors.textSoft, fontSize: 15, marginTop: 2 },
  startSide: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  startSideText: { color: colors.moon, fontSize: 14 },
  todayRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    gap: 10,
    marginHorizontal: 28,
    marginBottom: 16,
  },
  stat: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  statValue: { color: colors.text, fontSize: 18, fontWeight: '600' },
  statLabel: { color: colors.textFaint, fontSize: 12, marginTop: 2 },
  messageCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    marginHorizontal: 28,
    marginBottom: 24,
    alignSelf: 'stretch',
  },
  message: { flex: 1, color: colors.text, fontSize: 16, lineHeight: 23 },
  actionGrid: { alignSelf: 'stretch', marginHorizontal: 28, gap: 12 },
  actionRow: { flexDirection: 'row', gap: 12 },
  actionTile: {
    flex: 1,
    height: 100,
    backgroundColor: colors.surface,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionLabel: { color: colors.text, fontSize: 18, fontWeight: '600' },

  // Timer screen
  status: { color: colors.textSoft, fontSize: 18, marginBottom: 8 },
  timer: {
    color: colors.text,
    fontSize: 72,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
    marginBottom: 24,
  },
  buttonRow: { flexDirection: 'row', gap: 20 },
  sideButton: {
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideButtonActive: { backgroundColor: colors.accent },
  sideLabel: { color: colors.text, fontSize: 24, fontWeight: '600' },
  sideTime: { color: colors.text, fontSize: 17, fontVariant: ['tabular-nums'], marginTop: 2 },
  sideHint: { color: colors.text, fontSize: 12, marginTop: 4, opacity: 0.8 },
  chip: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  chipActive: { backgroundColor: colors.accent },
  chipLabel: { color: colors.text, fontSize: 15, fontVariant: ['tabular-nums'] },
  bothChip: { marginTop: 16 },
  modeTitle: { color: colors.textSoft, fontSize: 14, marginTop: 24, marginBottom: 10 },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  finishButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 28,
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  finishLabel: { color: colors.accent, fontSize: 18, fontWeight: '600' },

  // Summary screen
  review: { paddingHorizontal: 24, paddingTop: 64, paddingBottom: 24 },
  reviewTitle: { color: colors.text, fontSize: 26, fontWeight: '600', marginBottom: 12 },
  reviewCard: { backgroundColor: colors.card, borderRadius: 16, padding: 16 },
  reviewMain: { color: colors.text, fontSize: 16 },
  reviewLine: { color: colors.textSoft, fontSize: 15, marginTop: 4 },
  primaryButton: {
    backgroundColor: colors.accent,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 24,
  },
  primaryLabel: { color: colors.text, fontSize: 18, fontWeight: '600' },
  reviewLinks: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20 },
  linkText: { color: colors.textSoft, fontSize: 16 },
  linkDanger: { color: colors.accent, fontSize: 16 },

  // Tab bar
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    paddingTop: 10,
    paddingBottom: 28,
  },
  tabButton: { flex: 1, alignItems: 'center', gap: 2 },
  tabLabel: { color: colors.textSoft, fontSize: 13 },
  tabLabelActive: { color: colors.accent, fontWeight: '600' },
});
