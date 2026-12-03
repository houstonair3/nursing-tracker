import { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Side = 'left' | 'right';
type Tab = 'feed' | 'history';
// The steps of recording a feed
type Stage = 'idle' | 'feeding' | 'review';

// One saved feed, which can include both sides
type Feed = {
  id: string;
  startTime: number; // when the feed started (a timestamp in milliseconds)
  leftDuration: number; // time on the left side, in milliseconds
  rightDuration: number; // time on the right side, in milliseconds
  leftOunces?: number;
  rightOunces?: number;
  notes?: string;
  modeDurations?: Record<string, number>; // time in each pump mode, in milliseconds
};

const STORAGE_KEY = 'feeds';
const CURRENT_KEY = 'currentFeed';

// The pump modes offered on the timer screen. Add or rename modes here.
const PUMP_MODES = ['Letdown', 'Expression'];

// The quotes and tips shown on the start screen. Add, remove or reword them here.
const MESSAGES = [
  'You are exactly the mom your baby needs.',
  'Every drop counts.',
  "You're doing better than you think.",
  'One feed at a time. You’ve got this.',
  'Hard nights don’t last. Your love does.',
  'Fed, held, and loved. That’s what matters.',
  'Tip: Drink a glass of water each time you sit down to feed.',
  'Tip: Keep a snack within reach. Making milk is hungry work.',
  'Tip: Drop your shoulders and take a slow breath before you start.',
  'Tip: Skin-to-skin time with baby can help your milk let down.',
  'Tip: When pumping, looking at a photo of your baby can help with letdown.',
  'Tip: Try starting on the side you finished on last time.',
  'Tip: If feeding hurts the whole way through, a lactation consultant can help.',
];

function pickMessage() {
  return MESSAGES[Math.floor(Math.random() * MESSAGES.length)];
}

// Turns milliseconds into a "05:32" style string
function formatTime(ms: number) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

// Turns milliseconds into "45 sec", "14 min" or "1h 42m"
function formatDuration(ms: number) {
  if (ms < 60000) return `${Math.floor(ms / 1000)} sec`;
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

// Turns a timestamp into "2:15 AM"
function formatClock(timestamp: number) {
  const date = new Date(timestamp);
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
}

// A label like "2025-2-12" used to group feeds by day
function dayKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

// Builds "Left 14 min · Right 10 min", skipping a side with no time
function describeDurations(left: number, right: number) {
  const parts: string[] = [];
  if (left > 0) parts.push(`Left ${formatDuration(left)}`);
  if (right > 0) parts.push(`Right ${formatDuration(right)}`);
  return parts.length > 0 ? parts.join(' · ') : 'No time recorded';
}

// Builds "Left 2.5 oz · Right 3 oz", or an empty string if no ounces were entered
function describeOunces(left?: number, right?: number) {
  const parts: string[] = [];
  if (left !== undefined) parts.push(`Left ${left} oz`);
  if (right !== undefined) parts.push(`Right ${right} oz`);
  return parts.join(' · ');
}

// Builds "Letdown 2 min · Expression 15 min", or an empty string if no mode was used
function describeModes(durations?: Record<string, number>) {
  if (!durations) return '';
  return Object.keys(durations)
    .filter((name) => durations[name] >= 1000)
    .map((name) => `${name} ${formatDuration(durations[name])}`)
    .join(' · ');
}

// Turns typed text into a number (some keyboards type a comma instead of a decimal point)
function parseOunces(text: string) {
  const amount = parseFloat(text.replace(',', '.'));
  return Number.isNaN(amount) ? undefined : amount;
}

// Feeds saved by the earliest version had one side each. This converts them to the new shape.
function migrateFeed(old: any): Feed {
  if (old.leftDuration !== undefined) return old;
  const isLeft = old.side === 'left';
  return {
    id: old.id,
    startTime: old.startTime,
    leftDuration: isLeft ? old.duration : 0,
    rightDuration: isLeft ? 0 : old.duration,
    leftOunces: isLeft ? old.ounces : undefined,
    rightOunces: isLeft ? undefined : old.ounces,
    notes: old.notes,
  };
}

export default function App() {
  // Becomes true once the saved data has been read from the phone
  const [loaded, setLoaded] = useState(false);
  // Which screen is showing
  const [tab, setTab] = useState<Tab>('feed');
  // All saved feeds
  const [feeds, setFeeds] = useState<Feed[]>([]);
  // The quote or tip on the start screen
  const [message, setMessage] = useState(pickMessage);

  // Which step of recording a feed we are on
  const [stage, setStage] = useState<Stage>('idle');
  // When the current feed started
  const [feedStart, setFeedStart] = useState<number | null>(null);
  // Time already counted for each side, in milliseconds
  const [leftMs, setLeftMs] = useState(0);
  const [rightMs, setRightMs] = useState(0);
  // Which side is running right now (null means paused)
  const [activeSide, setActiveSide] = useState<Side | null>(null);
  // When the current stretch of timing started
  const [segmentStart, setSegmentStart] = useState<number | null>(null);
  // The selected pump mode (null means none)
  const [mode, setMode] = useState<string | null>(null);
  // Time already counted for each pump mode, in milliseconds
  const [modeMs, setModeMs] = useState<Record<string, number>>({});
  // The current time, refreshed every second while a side is running
  const [now, setNow] = useState(Date.now());

  // What is typed on the summary screen
  const [leftOuncesText, setLeftOuncesText] = useState('');
  const [rightOuncesText, setRightOuncesText] = useState('');
  const [notesText, setNotesText] = useState('');

  // When the app opens, load the saved feeds and any feed that was in progress
  useEffect(() => {
    async function load() {
      const savedFeeds = await AsyncStorage.getItem(STORAGE_KEY);
      if (savedFeeds) setFeeds(JSON.parse(savedFeeds).map(migrateFeed));

      const savedCurrent = await AsyncStorage.getItem(CURRENT_KEY);
      if (savedCurrent) {
        const current = JSON.parse(savedCurrent);
        setStage(current.stage);
        setFeedStart(current.feedStart);
        setLeftMs(current.leftMs);
        setRightMs(current.rightMs);
        setActiveSide(current.activeSide);
        setSegmentStart(current.segmentStart);
        setMode(current.mode);
        setModeMs(current.modeMs);
        setLeftOuncesText(current.leftOuncesText);
        setRightOuncesText(current.rightOuncesText);
        setNotesText(current.notesText);
        setNow(Date.now());
      }
      setLoaded(true);
    }
    load();
  }, []);

  // Save the feed in progress every time it changes, so it survives the app closing
  useEffect(() => {
    if (!loaded) return;
    if (stage === 'idle') {
      AsyncStorage.removeItem(CURRENT_KEY);
    } else {
      AsyncStorage.setItem(
        CURRENT_KEY,
        JSON.stringify({
          stage,
          feedStart,
          leftMs,
          rightMs,
          activeSide,
          segmentStart,
          mode,
          modeMs,
          leftOuncesText,
          rightOuncesText,
          notesText,
        })
      );
    }
  }, [
    loaded, stage, feedStart, leftMs, rightMs, activeSide, segmentStart,
    mode, modeMs, leftOuncesText, rightOuncesText, notesText,
  ]);

  // While a side is running, refresh the clock every second
  useEffect(() => {
    if (activeSide === null) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activeSide]);

  // Updates the feeds on screen and saves them on the phone
  function saveFeeds(next: Feed[]) {
    setFeeds(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  // A side's total so far, including the part that is still running
  function sideTotal(side: Side) {
    const counted = side === 'left' ? leftMs : rightMs;
    if (activeSide !== side || segmentStart === null) return counted;
    return counted + Math.max(0, now - segmentStart);
  }

  // A pump mode's total so far, including the part that is still running
  function modeTotal(name: string) {
    const counted = modeMs[name] ?? 0;
    if (mode !== name || activeSide === null || segmentStart === null) return counted;
    return counted + Math.max(0, now - segmentStart);
  }

  // Adds the time since the last change to the running side and the selected pump mode
  function countRunningTime(at: number) {
    if (activeSide === null || segmentStart === null) return;
    const segment = at - segmentStart;
    if (activeSide === 'left') setLeftMs(leftMs + segment);
    else setRightMs(rightMs + segment);
    if (mode !== null) {
      setModeMs({ ...modeMs, [mode]: (modeMs[mode] ?? 0) + segment });
    }
  }

  function startFeed() {
    setFeedStart(Date.now());
    setStage('feeding');
  }

  function handleSidePress(side: Side) {
    const at = Date.now();
    countRunningTime(at);

    if (activeSide === side) {
      // Tapped the running side: pause
      setActiveSide(null);
      setSegmentStart(null);
    } else {
      // Start this side (or switch to it)
      setActiveSide(side);
      setSegmentStart(at);
      setNow(at);
    }
  }

  function handleModePress(pressed: string) {
    const at = Date.now();
    countRunningTime(at);

    // If a side is running, start a new stretch of timing from this moment
    if (activeSide !== null) {
      setSegmentStart(at);
      setNow(at);
    }
    // Tapping the selected mode turns it off
    setMode(mode === pressed ? null : pressed);
  }

  function finishFeed() {
    countRunningTime(Date.now());
    setActiveSide(null);
    setSegmentStart(null);
    setStage('review');
  }

  // Clears everything so the next feed starts fresh
  function resetFeed() {
    setStage('idle');
    setFeedStart(null);
    setLeftMs(0);
    setRightMs(0);
    setActiveSide(null);
    setSegmentStart(null);
    setMode(null);
    setModeMs({});
    setLeftOuncesText('');
    setRightOuncesText('');
    setNotesText('');
    setMessage(pickMessage());
  }

  function saveCurrentFeed() {
    if (feedStart === null) return;
    const feed: Feed = {
      id: String(feedStart),
      startTime: feedStart,
      leftDuration: leftMs,
      rightDuration: rightMs,
      leftOunces: parseOunces(leftOuncesText),
      rightOunces: parseOunces(rightOuncesText),
      notes: notesText.trim() || undefined,
      modeDurations: Object.keys(modeMs).length > 0 ? modeMs : undefined,
    };
    saveFeeds([...feeds, feed]);
    resetFeed();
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

  // The line above the timer
  let status = 'Tap a side to start';
  if (activeSide) status = `Feeding on the ${activeSide} side`;
  else if (leftMs + rightMs > 0) status = 'Paused';

  const modeSummary = describeModes(modeMs);

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <View style={styles.screen}>
        {tab === 'feed' && stage === 'idle' && (
          <View style={styles.centered}>
            <Text style={styles.message}>{message}</Text>
            <Pressable onPress={startFeed} style={styles.startButton}>
              <Text style={styles.startLabel}>Start feed</Text>
            </Pressable>
          </View>
        )}

        {tab === 'feed' && stage === 'feeding' && (
          <View style={styles.centered}>
            <Text style={styles.status}>{status}</Text>
            <Text style={styles.timer}>{formatTime(sideTotal('left') + sideTotal('right'))}</Text>

            <View style={styles.buttonRow}>
              <SideButton
                label="Left"
                time={formatTime(sideTotal('left'))}
                active={activeSide === 'left'}
                onPress={() => handleSidePress('left')}
              />
              <SideButton
                label="Right"
                time={formatTime(sideTotal('right'))}
                active={activeSide === 'right'}
                onPress={() => handleSidePress('right')}
              />
            </View>

            <Text style={styles.modeTitle}>Pump mode (optional)</Text>
            <View style={styles.modeRow}>
              {PUMP_MODES.map((name) => (
                <Pressable
                  key={name}
                  onPress={() => handleModePress(name)}
                  style={[styles.modeChip, mode === name && styles.modeChipActive]}
                >
                  <Text style={styles.modeLabel}>
                    {name} · {formatTime(modeTotal(name))}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Pressable onPress={finishFeed} style={styles.finishButton}>
              <Text style={styles.finishLabel}>Finish feed</Text>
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
            <Text style={styles.reviewTitle}>Feed summary</Text>
            <Text style={styles.reviewLine}>
              Started at {formatClock(feedStart ?? Date.now())} · {formatDuration(leftMs + rightMs)} total
            </Text>
            <Text style={styles.reviewLine}>{describeDurations(leftMs, rightMs)}</Text>
            {modeSummary !== '' && <Text style={styles.reviewLine}>{modeSummary}</Text>}

            <DetailsFields
              leftOunces={leftOuncesText}
              rightOunces={rightOuncesText}
              notes={notesText}
              onChangeLeft={setLeftOuncesText}
              onChangeRight={setRightOuncesText}
              onChangeNotes={setNotesText}
            />

            <Pressable onPress={saveCurrentFeed} style={styles.primaryButton}>
              <Text style={styles.primaryLabel}>Save feed</Text>
            </Pressable>

            <View style={styles.reviewLinks}>
              <Pressable onPress={() => setStage('feeding')} hitSlop={12}>
                <Text style={styles.linkText}>Back to timer</Text>
              </Pressable>
              <Pressable onPress={confirmDiscard} hitSlop={12}>
                <Text style={styles.linkDanger}>Discard</Text>
              </Pressable>
            </View>
          </ScrollView>
        )}

        {tab === 'history' && (
          <History feeds={feeds} onDelete={deleteFeed} onUpdate={updateFeed} />
        )}
      </View>

      <View style={styles.tabBar}>
        <TabButton label="Feed" active={tab === 'feed'} onPress={() => setTab('feed')} />
        <TabButton label="History" active={tab === 'history'} onPress={() => setTab('history')} />
      </View>
    </View>
  );
}

type HistoryProps = {
  feeds: Feed[];
  onDelete: (id: string) => void;
  onUpdate: (feed: Feed) => void;
};

function History({ feeds, onDelete, onUpdate }: HistoryProps) {
  const today = new Date();
  // The month being shown (stored as the first day of that month)
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  // The day whose feeds are listed below the calendar
  const [selected, setSelected] = useState(today);
  // The feed being edited (null means the edit box is closed)
  const [editing, setEditing] = useState<Feed | null>(null);
  // What is typed in the edit box
  const [editLeft, setEditLeft] = useState('');
  const [editRight, setEditRight] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Count the feeds on each day
  const counts: Record<string, number> = {};
  for (const feed of feeds) {
    const key = dayKey(new Date(feed.startTime));
    counts[key] = (counts[key] ?? 0) + 1;
  }

  // Build the calendar grid: blank cells before the 1st, then one cell per day
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < month.getDay(); i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);

  // The feeds for the selected day, earliest first
  const selectedKey = dayKey(selected);
  const dayFeeds = feeds
    .filter((feed) => dayKey(new Date(feed.startTime)) === selectedKey)
    .sort((a, b) => a.startTime - b.startTime);
  const totalMs = dayFeeds.reduce(
    (sum, feed) => sum + feed.leftDuration + feed.rightDuration,
    0
  );
  const totalOunces =
    Math.round(
      dayFeeds.reduce(
        (sum, feed) => sum + (feed.leftOunces ?? 0) + (feed.rightOunces ?? 0),
        0
      ) * 100
    ) / 100;

  // The line under the day title, like "6 feeds · 1h 42m total · 12.5 oz"
  let summary = 'No feeds on this day';
  if (dayFeeds.length > 0) {
    summary = `${dayFeeds.length} ${dayFeeds.length === 1 ? 'feed' : 'feeds'} · ${formatDuration(totalMs)} total`;
    if (totalOunces > 0) summary += ` · ${totalOunces} oz`;
  }

  function changeMonth(step: number) {
    setMonth(new Date(year, monthIndex + step, 1));
  }

  function confirmDelete(feed: Feed) {
    Alert.alert(
      'Delete this feed?',
      `${formatClock(feed.startTime)}, ${describeDurations(feed.leftDuration, feed.rightDuration)}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(feed.id) },
      ]
    );
  }

  // Opens the edit box, filled in with what the feed already has
  function openEditor(feed: Feed) {
    setEditing(feed);
    setEditLeft(feed.leftOunces !== undefined ? String(feed.leftOunces) : '');
    setEditRight(feed.rightOunces !== undefined ? String(feed.rightOunces) : '');
    setEditNotes(feed.notes ?? '');
  }

  function saveEdit() {
    if (editing === null) return;
    onUpdate({
      ...editing,
      leftOunces: parseOunces(editLeft),
      rightOunces: parseOunces(editRight),
      notes: editNotes.trim() || undefined,
    });
    setEditing(null);
  }

  return (
    <>
      <ScrollView contentContainerStyle={styles.history}>
        <View style={styles.monthRow}>
          <Pressable onPress={() => changeMonth(-1)} hitSlop={16}>
            <Text style={styles.monthArrow}>‹</Text>
          </Pressable>
          <Text style={styles.monthTitle}>
            {MONTHS[monthIndex]} {year}
          </Text>
          <Pressable onPress={() => changeMonth(1)} hitSlop={16}>
            <Text style={styles.monthArrow}>›</Text>
          </Pressable>
        </View>

        <View style={styles.grid}>
          {WEEKDAYS_SHORT.map((name) => (
            <Text key={name} style={styles.weekday}>
              {name}
            </Text>
          ))}

          {cells.map((day, index) => {
            if (day === null) return <View key={index} style={styles.cell} />;
            const date = new Date(year, monthIndex, day);
            const key = dayKey(date);
            return (
              <Pressable
                key={index}
                style={[styles.cell, key === selectedKey && styles.cellSelected]}
                onPress={() => setSelected(date)}
              >
                <Text style={styles.dayNumber}>{day}</Text>
                <Text style={styles.dayCount}>{counts[key] ?? ''}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.divider} />

        <Text style={styles.dayTitle}>
          {WEEKDAYS[selected.getDay()]}, {MONTHS[selected.getMonth()]} {selected.getDate()}
        </Text>
        <Text style={styles.daySummary}>{summary}</Text>
        {dayFeeds.length > 0 && (
          <Text style={styles.dayHint}>Tap a feed to edit its ounces or notes</Text>
        )}

        {dayFeeds.map((feed) => {
          const ounces = describeOunces(feed.leftOunces, feed.rightOunces);
          const modes = describeModes(feed.modeDurations);
          return (
            <Pressable key={feed.id} style={styles.feedRow} onPress={() => openEditor(feed)}>
              <Text style={styles.feedTime}>{formatClock(feed.startTime)}</Text>
              <View style={styles.feedBody}>
                <Text style={styles.feedMain}>
                  {describeDurations(feed.leftDuration, feed.rightDuration)}
                </Text>
                {modes !== '' && <Text style={styles.feedDetail}>{modes}</Text>}
                {ounces !== '' && <Text style={styles.feedDetail}>{ounces}</Text>}
                {feed.notes ? <Text style={styles.feedDetail}>{feed.notes}</Text> : null}
              </View>
              <Pressable onPress={() => confirmDelete(feed)} hitSlop={12}>
                <Text style={styles.feedDelete}>✕</Text>
              </Pressable>
            </Pressable>
          );
        })}
      </ScrollView>

      <Modal
        visible={editing !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditing(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {editing && (
              <Text style={styles.modalTitle}>
                {formatClock(editing.startTime)} ·{' '}
                {describeDurations(editing.leftDuration, editing.rightDuration)}
              </Text>
            )}

            <DetailsFields
              leftOunces={editLeft}
              rightOunces={editRight}
              notes={editNotes}
              onChangeLeft={setEditLeft}
              onChangeRight={setEditRight}
              onChangeNotes={setEditNotes}
            />

            <View style={styles.modalButtons}>
              <Pressable onPress={() => setEditing(null)} style={styles.modalButton}>
                <Text style={styles.linkText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={saveEdit} style={[styles.modalButton, styles.modalSave]}>
                <Text style={styles.modalSaveLabel}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

// The ounces and notes fields, used on the summary screen and in the History edit box
type DetailsFieldsProps = {
  leftOunces: string;
  rightOunces: string;
  notes: string;
  onChangeLeft: (text: string) => void;
  onChangeRight: (text: string) => void;
  onChangeNotes: (text: string) => void;
};

function DetailsFields(props: DetailsFieldsProps) {
  return (
    <>
      <View style={styles.ouncesRow}>
        <View style={styles.ouncesField}>
          <Text style={styles.inputLabel}>Left ounces</Text>
          <TextInput
            style={styles.input}
            value={props.leftOunces}
            onChangeText={props.onChangeLeft}
            keyboardType="decimal-pad"
            placeholder="e.g. 2.5"
            placeholderTextColor="#8f8cab"
          />
        </View>
        <View style={styles.ouncesField}>
          <Text style={styles.inputLabel}>Right ounces</Text>
          <TextInput
            style={styles.input}
            value={props.rightOunces}
            onChangeText={props.onChangeRight}
            keyboardType="decimal-pad"
            placeholder="e.g. 2.5"
            placeholderTextColor="#8f8cab"
          />
        </View>
      </View>

      <Text style={styles.inputLabel}>Notes</Text>
      <TextInput
        style={[styles.input, styles.inputNotes]}
        value={props.notes}
        onChangeText={props.onChangeNotes}
        multiline
        placeholder="Anything worth remembering"
        placeholderTextColor="#8f8cab"
      />
    </>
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
    <Pressable
      onPress={onPress}
      style={[styles.button, active && styles.buttonActive]}
    >
      <Text style={styles.buttonLabel}>{label}</Text>
      <Text style={styles.buttonTime}>{time}</Text>
      <Text style={styles.buttonHint}>{active ? 'Tap to pause' : 'Tap to start'}</Text>
    </Pressable>
  );
}

type TabButtonProps = {
  label: string;
  active: boolean;
  onPress: () => void;
};

function TabButton({ label, active, onPress }: TabButtonProps) {
  return (
    <Pressable onPress={onPress} style={styles.tabButton}>
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1c1b2e',
  },
  screen: {
    flex: 1,
  },

  // Feed screen: start and timer
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    color: '#e4e2f2',
    fontSize: 20,
    lineHeight: 28,
    textAlign: 'center',
    paddingHorizontal: 32,
    marginBottom: 24,
  },
  status: {
    color: '#b8b5d1',
    fontSize: 20,
    marginBottom: 12,
  },
  startButton: {
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: '#e07a9b',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  startLabel: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '600',
  },
  timer: {
    color: '#ffffff',
    fontSize: 80,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
    marginBottom: 32,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 24,
  },
  button: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#3a3857',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonActive: {
    backgroundColor: '#e07a9b',
  },
  buttonLabel: {
    color: '#ffffff',
    fontSize: 26,
    fontWeight: '600',
  },
  buttonTime: {
    color: '#ffffff',
    fontSize: 18,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  buttonHint: {
    color: '#e4e2f2',
    fontSize: 13,
    marginTop: 4,
  },
  modeTitle: {
    color: '#b8b5d1',
    fontSize: 14,
    marginTop: 28,
    marginBottom: 10,
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  modeChip: {
    backgroundColor: '#3a3857',
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  modeChipActive: {
    backgroundColor: '#e07a9b',
  },
  modeLabel: {
    color: '#ffffff',
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  finishButton: {
    marginTop: 32,
    paddingVertical: 14,
    paddingHorizontal: 36,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#e07a9b',
  },
  finishLabel: {
    color: '#e07a9b',
    fontSize: 18,
    fontWeight: '600',
  },

  // Feed screen: summary
  review: {
    paddingHorizontal: 24,
    paddingTop: 64,
    paddingBottom: 24,
  },
  reviewTitle: {
    color: '#ffffff',
    fontSize: 26,
    fontWeight: '600',
    marginBottom: 8,
  },
  reviewLine: {
    color: '#b8b5d1',
    fontSize: 16,
    marginTop: 2,
  },
  primaryButton: {
    backgroundColor: '#e07a9b',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 24,
  },
  primaryLabel: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },
  reviewLinks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  linkText: {
    color: '#b8b5d1',
    fontSize: 16,
  },
  linkDanger: {
    color: '#e07a9b',
    fontSize: 16,
  },

  // Ounces and notes fields
  ouncesRow: {
    flexDirection: 'row',
    gap: 12,
  },
  ouncesField: {
    flex: 1,
  },
  inputLabel: {
    color: '#b8b5d1',
    fontSize: 14,
    marginTop: 16,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#3a3857',
    color: '#ffffff',
    fontSize: 16,
    borderRadius: 10,
    padding: 12,
  },
  inputNotes: {
    height: 90,
    textAlignVertical: 'top',
  },

  // History screen
  history: {
    paddingHorizontal: 16,
    paddingTop: 64,
    paddingBottom: 24,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  monthTitle: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '600',
  },
  monthArrow: {
    color: '#e07a9b',
    fontSize: 36,
    paddingHorizontal: 8,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  weekday: {
    width: '14.28%',
    textAlign: 'center',
    color: '#b8b5d1',
    fontSize: 13,
    marginBottom: 6,
  },
  cell: {
    width: '14.28%',
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  cellSelected: {
    backgroundColor: '#3a3857',
  },
  dayNumber: {
    color: '#ffffff',
    fontSize: 16,
  },
  dayCount: {
    color: '#e07a9b',
    fontSize: 12,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    backgroundColor: '#3a3857',
    marginVertical: 16,
  },
  dayTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },
  daySummary: {
    color: '#b8b5d1',
    fontSize: 15,
    marginTop: 4,
  },
  dayHint: {
    color: '#8f8cab',
    fontSize: 13,
    marginTop: 4,
    marginBottom: 8,
  },
  feedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#2b2a44',
  },
 feedTime: {
    color: '#ffffff',
    fontSize: 16,
    width: 90,
  },
  feedBody: {
    flex: 1,
    marginRight: 12,
  },
  feedMain: {
    color: '#ffffff',
    fontSize: 16,
  },
  feedDetail: {
    color: '#b8b5d1',
    fontSize: 14,
    marginTop: 4,
  },
  feedDelete: {
    color: '#e07a9b',
    fontSize: 18,
    paddingHorizontal: 4,
  },

  // History edit box
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 24,
    paddingTop: 100,
  },
  modalCard: {
    backgroundColor: '#2b2a44',
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
    marginTop: 20,
  },
  modalButton: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
  },
  modalSave: {
    backgroundColor: '#e07a9b',
  },
  modalSaveLabel: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },

  // Tab bar
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#3a3857',
    paddingTop: 14,
    paddingBottom: 30,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
  },
  tabLabel: {
    color: '#b8b5d1',
    fontSize: 16,
  },
  tabLabelActive: {
    color: '#e07a9b',
    fontWeight: '600',
  },
});