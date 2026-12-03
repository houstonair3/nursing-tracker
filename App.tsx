import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

type Side = 'left' | 'right';

// Turns milliseconds into a "05:32" style string
function formatTime(ms: number) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function App() {
  // Which side is being timed right now (null means no feed in progress)
  const [activeSide, setActiveSide] = useState<Side | null>(null);
  // When the current feed started
  const [startTime, setStartTime] = useState<number | null>(null);
  // How long the feed has lasted, in milliseconds
  const [elapsed, setElapsed] = useState(0);

  // While a feed is running, update the elapsed time every second
  useEffect(() => {
    if (activeSide === null || startTime === null) return;
    const interval = setInterval(() => {
      setElapsed(Date.now() - startTime);
    }, 1000);
    return () => clearInterval(interval);
  }, [activeSide, startTime]);

  function handlePress(side: Side) {
    if (activeSide === side) {
      // Tapped the running side: stop the feed
      setElapsed(Date.now() - (startTime ?? Date.now()));
      setActiveSide(null);
    } else {
      // Start a feed on this side (or switch sides)
      setActiveSide(side);
      setStartTime(Date.now());
      setElapsed(0);
    }
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1c1b2e',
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
});