import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

type Side = 'left' | 'right';

// Turns a number of seconds into text like "05:09"
function formatTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function App() {
  // Which side is being timed right now (null means the timer is stopped)
  const [activeSide, setActiveSide] = useState<Side | null>(null);
  // The clock time when the current feed started
  const [startTime, setStartTime] = useState<number | null>(null);
  // The current clock time, refreshed every second while the timer runs
  const [now, setNow] = useState(Date.now());

  // While a side is active, update "now" once per second
  useEffect(() => {
    if (activeSide === null) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activeSide]);

  const elapsedSeconds =
    startTime === null ? 0 : Math.max(0, Math.floor((now - startTime) / 1000));

  function handlePress(side: Side) {
    const currentTime = Date.now();
    setNow(currentTime);
    if (activeSide === side) {
      // Tapped the running side: stop the timer
      setActiveSide(null);
    } else {
      // Start (or switch to) this side
      setStartTime(currentTime);
      setActiveSide(side);
    }
  }

  return (
    <View style={styles.container}>
      <StatusBar style="auto" />
      <Text style={styles.title}>Nursing Tracker</Text>
      <Text style={styles.status}>
        {activeSide ? `Feeding on the ${activeSide} side` : 'Tap a side to start'}
      </Text>
      <Text style={styles.timer}>{formatTime(elapsedSeconds)}</Text>

      <View style={styles.buttonRow}>
        <Pressable
          style={[styles.button, activeSide === 'left' && styles.buttonActive]}
          onPress={() => handlePress('left')}
        >
          <Text style={styles.buttonText}>{activeSide === 'left' ? 'Stop' : 'Left'}</Text>
        </Pressable>
        <Pressable
          style={[styles.button, activeSide === 'right' && styles.buttonActive]}
          onPress={() => handlePress('right')}
        >
          <Text style={styles.buttonText}>{activeSide === 'right' ? 'Stop' : 'Right'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fdf6f0',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '600',
    color: '#4a3f55',
    marginBottom: 8,
  },
  status: {
    fontSize: 18,
    color: '#7a6f85',
    marginBottom: 24,
  },
  timer: {
    fontSize: 72,
    fontWeight: '200',
    color: '#4a3f55',
    marginBottom: 48,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 16,
  },
  button: {
    flex: 1,
    paddingVertical: 40,
    borderRadius: 24,
    backgroundColor: '#b8a9c9',
    alignItems: 'center',
  },
  buttonActive: {
    backgroundColor: '#e07a5f',
  },
  buttonText: {
    fontSize: 24,
    fontWeight: '600',
    color: '#ffffff',
  },
});