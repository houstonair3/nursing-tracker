import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Side = 'left' | 'right';
type Tab = 'timer' | 'history';

// One saved feed
type Feed = {
  id: string;
  side: Side;
  startTime: number; // when the feed started (a timestamp in milliseconds)
  duration: number; // how long it lasted, in milliseconds
};

const STORAGE_KEY = 'feeds';
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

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

export default function App() {
  // Which screen is showing
  const [tab, setTab] = useState<Tab>('timer');
  // All saved feeds
  const [feeds, setFeeds] = useState<Feed[]>([]);
  // Which side is being timed right now (null means no feed in progress)
  const [activeSide, setActiveSide] = useState<Side | null>(null);
  // When the current feed started
  const [startTime, setStartTime] = useState<number | null>(null);
  // How long the feed has lasted, in milliseconds
  const [elapsed, setElapsed] = useState(0);

  // Load the saved feeds when the app opens
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((saved) => {
      if (saved) setFeeds(JSON.parse(saved));
    });
  }, []);

  // While a feed is running, update the elapsed time every second
  useEffect(() => {
    if (activeSide === null || startTime === null) return;
    const interval = setInterval(() => {
      setElapsed(Date.now() - startTime);
    }, 1000);
    return () => clearInterval(interval);
  }, [activeSide, startTime]);

  // Updates the feeds on screen and saves them on the phone
  function saveFeeds(next: Feed[]) {
    setFeeds(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  function handlePress(side: Side) {
    const now = Date.now();

    // If a feed is running, save it (this happens on stop and on switching sides)
    if (activeSide !== null && startTime !== null) {
      const finished: Feed = {
        id: String(startTime),
        side: activeSide,
        startTime,
        duration: now - startTime,
      };
      saveFeeds([...feeds, finished]);
    }

    if (activeSide === side) {
      // Tapped the running side: stop the feed
      setElapsed(now - (startTime ?? now));
      setActiveSide(null);
    } else {
      // Start a feed on this side (or switch sides)
      setActiveSide(side);
      setStartTime(now);
      setElapsed(0);
    }
  }

  function deleteFeed(id: string) {
    saveFeeds(feeds.filter((feed) => feed.id !== id));
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <View style={styles.screen}>
        {tab === 'timer' ? (
          <View style={styles.timerScreen}>
            <Text style={styles.status}>
              {activeSide ? `Feeding on the ${activeSide} side` : 'Tap a side to start'}
            </Text>

            <Text style={styles.timer}>{formatTime(elapsed)}</Text>

            <View style={styles.buttonRow}>
              <SideButton
                label="Left"
                active={activeSide === 'left'}
                onPress={() => handlePress('left')}
              />
              <SideButton
                label="Right"
                active={activeSide === 'right'}
                onPress={() => handlePress('right')}
              />
            </View>
          </View>
        ) : (
          <History feeds={feeds} onDelete={deleteFeed} />
        )}
      </View>

      <View style={styles.tabBar}>
        <TabButton label="Timer" active={tab === 'timer'} onPress={() => setTab('timer')} />
        <TabButton label="History" active={tab === 'history'} onPress={() => setTab('history')} />
      </View>
    </View>
  );
}

type HistoryProps = {
  feeds: Feed[];
  onDelete: (id: string) => void;
};

function History({ feeds, onDelete }: HistoryProps) {
  const today = new Date();
  // The month being shown (stored as the first day of that month)
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  // The day whose feeds are listed below the calendar
  const [selected, setSelected] = useState(today);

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
  const totalMs = dayFeeds.reduce((sum, feed) => sum + feed.duration, 0);

  function changeMonth(step: number) {
    setMonth(new Date(year, monthIndex + step, 1));
  }

  function confirmDelete(feed: Feed) {
    Alert.alert(
      'Delete this feed?',
      `${formatClock(feed.startTime)}, ${feed.side} side, ${formatDuration(feed.duration)}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(feed.id) },
      ]
    );
  }

  return (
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
      <Text style={styles.daySummary}>
        {dayFeeds.length === 0
          ? 'No feeds on this day'
          : `${dayFeeds.length} ${dayFeeds.length === 1 ? 'feed' : 'feeds'} · ${formatDuration(totalMs)} total`}
      </Text>

      {dayFeeds.map((feed) => (
        <View key={feed.id} style={styles.feedRow}>
          <Text style={styles.feedTime}>{formatClock(feed.startTime)}</Text>
          <Text style={styles.feedSide}>{feed.side === 'left' ? 'Left' : 'Right'}</Text>
          <Text style={styles.feedDuration}>{formatDuration(feed.duration)}</Text>
          <Pressable onPress={() => confirmDelete(feed)} hitSlop={12}>
            <Text style={styles.feedDelete}>✕</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

type SideButtonProps = {
  label: string;
  active: boolean;
  onPress: () => void;
};

function SideButton({ label, active, onPress }: SideButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.button, active && styles.buttonActive]}
    >
      <Text style={styles.buttonLabel}>{label}</Text>
      <Text style={styles.buttonHint}>{active ? 'Tap to stop' : 'Tap to start'}</Text>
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

  // Timer screen
  timerScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: {
    color: '#b8b5d1',
    fontSize: 20,
    marginBottom: 12,
  },
  timer: {
    color: '#ffffff',
    fontSize: 80,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
    marginBottom: 48,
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
  buttonHint: {
    color: '#e4e2f2',
    fontSize: 13,
    marginTop: 4,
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
    marginBottom: 12,
  },
  feedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#2b2a44',
  },
  feedTime: {
    color: '#ffffff',
    fontSize: 16,
    width: 90,
  },
  feedSide: {
    color: '#ffffff',
    fontSize: 16,
    flex: 1,
  },
  feedDuration: {
    color: '#b8b5d1',
    fontSize: 16,
    marginRight: 16,
  },
  feedDelete: {
    color: '#e07a9b',
    fontSize: 18,
    paddingHorizontal: 4,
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