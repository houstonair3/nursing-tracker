import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './theme';
import { type Settings, formatMinutes } from './helpers';

const DAY_MINUTES = 24 * 60;
const STEP = 30; // the - and + buttons move the time by half an hour

// A time with - and + buttons on each side, like  [-]  7:00 PM  [+]
function TimeStepper(props: {
  label: string;
  minutes: number;
  onChange: (minutes: number) => void;
}) {
  const move = (change: number) =>
    props.onChange((props.minutes + change + DAY_MINUTES) % DAY_MINUTES);
  return (
    <View style={styles.stepperRow}>
      <Text style={styles.stepperLabel}>{props.label}</Text>
      <View style={styles.stepper}>
        <Pressable onPress={() => move(-STEP)} hitSlop={8} style={styles.stepButton}>
          <Ionicons name="remove" size={20} color={colors.text} />
        </Pressable>
        <Text style={styles.stepTime}>{formatMinutes(props.minutes)}</Text>
        <Pressable onPress={() => move(STEP)} hitSlop={8} style={styles.stepButton}>
          <Ionicons name="add" size={20} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

type SettingsModalProps = {
  visible: boolean;
  settings: Settings;
  onSave: (settings: Settings) => void;
  onClose: () => void;
};

export default function SettingsModal({ visible, settings, onSave, onClose }: SettingsModalProps) {
  // The values being edited. They're only kept if Save is tapped.
  const [draft, setDraft] = useState(settings);

  useEffect(() => {
    if (visible) setDraft(settings);
  }, [visible, settings]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Settings</Text>

          <Text style={styles.section}>Night hours</Text>
          <Text style={styles.hint}>
            Feeds that start during these hours count as night feeds in History and the doctor
            summary.
          </Text>
          <TimeStepper
            label="Night starts"
            minutes={draft.nightStart}
            onChange={(nightStart) => setDraft({ ...draft, nightStart })}
          />
          <TimeStepper
            label="Night ends"
            minutes={draft.nightEnd}
            onChange={(nightEnd) => setDraft({ ...draft, nightEnd })}
          />

          <View style={styles.buttons}>
            <Pressable onPress={onClose} style={styles.button}>
              <Text style={styles.cancel}>Cancel</Text>
            </Pressable>
            <Pressable onPress={() => onSave(draft)} style={[styles.button, styles.save]}>
              <Text style={styles.saveLabel}>Save</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 24,
    paddingTop: 100,
  },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 20 },
  title: { color: colors.text, fontSize: 20, fontWeight: '600' },
  section: { color: colors.text, fontSize: 16, fontWeight: '600', marginTop: 18 },
  hint: { color: colors.textSoft, fontSize: 14, marginTop: 4, marginBottom: 8, lineHeight: 20 },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  stepperLabel: { color: colors.text, fontSize: 16 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTime: {
    color: colors.text,
    fontSize: 16,
    width: 84,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
    marginTop: 24,
  },
  button: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10 },
  cancel: { color: colors.textSoft, fontSize: 16 },
  save: { backgroundColor: colors.accent },
  saveLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
});
