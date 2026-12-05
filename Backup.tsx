import { useState } from 'react';
import { Alert, Modal, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './theme';
import {
  type Bottle,
  type Diaper,
  type Dose,
  type Feed,
  type Medicine,
  type GrowthEntry,
  type MilkBag,
  type Settings,
  type Temperature,
  type VaccineEntry,
  type VisitRecord,
  DEFAULT_SETTINGS,
  migrateFeed,
  upsertMedicine,
} from './helpers';

// Everything the app stores, in one bundle
export type AppData = {
  feeds: Feed[];
  bottles: Bottle[];
  diapers: Diaper[];
  medicines: Medicine[];
  doses: Dose[];
  temps: Temperature[];
  bags: MilkBag[];
  growth: GrowthEntry[];
  vaccines: VaccineEntry[];
  visits: Record<string, VisitRecord>;
  settings: Settings;
};

// How many entries are in the data (medicines are a list of names, so not counted)
function countEntries(data: AppData) {
  return (
    data.feeds.length +
    data.bottles.length +
    data.diapers.length +
    data.doses.length +
    data.temps.length +
    data.bags.length +
    data.growth.length +
    data.vaccines.length
  );
}

// Marks the text as one of this app's backups
const BACKUP_TAG = 'nursing-tracker-backup';

// Turns all the data into text that can be saved anywhere (Notes, Mail, Files)
function makeBackup(data: AppData) {
  return JSON.stringify({ app: BACKUP_TAG, version: 1, exportedAt: Date.now(), ...data });
}

// Reads backup text. Returns null if it isn't a backup from this app.
function readBackup(text: string): AppData | null {
  try {
    const parsed = JSON.parse(text.trim());
    if (parsed?.app !== BACKUP_TAG) return null;
    return {
      feeds: Array.isArray(parsed.feeds) ? parsed.feeds.map(migrateFeed) : [],
      bottles: Array.isArray(parsed.bottles) ? parsed.bottles : [],
      diapers: Array.isArray(parsed.diapers) ? parsed.diapers : [],
      // Backups made before the Health tab don't have these, so they start empty
      medicines: Array.isArray(parsed.medicines) ? parsed.medicines : [],
      doses: Array.isArray(parsed.doses) ? parsed.doses : [],
      temps: Array.isArray(parsed.temps) ? parsed.temps : [],
      bags: Array.isArray(parsed.bags) ? parsed.bags : [],
      growth: Array.isArray(parsed.growth) ? parsed.growth : [],
      vaccines: Array.isArray(parsed.vaccines) ? parsed.vaccines : [],
      visits: parsed.visits && typeof parsed.visits === 'object' ? parsed.visits : {},
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return null;
  }
}

// Adds the incoming items, skipping any that are already on the phone (same id)
function mergeById<T extends { id: string }>(current: T[], incoming: T[]) {
  const existing = new Set(current.map((item) => item.id));
  return [...current, ...incoming.filter((item) => !existing.has(item.id))];
}

type BackupSectionProps = {
  data: AppData;
  onRestore: (data: AppData) => void;
};

// The "Back up" and "Restore" buttons at the bottom of History
export default function BackupSection({ data, onRestore }: BackupSectionProps) {
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [pasted, setPasted] = useState('');

  function backUp() {
    const count = countEntries(data);
    Alert.alert(
      'Back up your data',
      `This copies all ${count} entries as text. Save it somewhere safe, like Notes or an email to yourself.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          onPress: () => Share.share({ message: makeBackup(data) }).catch(() => {}),
        },
      ],
    );
  }

  function openRestore() {
    setPasted('');
    setRestoreOpen(true);
  }

  function restore() {
    const backup = readBackup(pasted);
    if (backup === null) {
      Alert.alert(
        "That doesn't look like a backup",
        'Paste the whole backup text, from the first { to the last }.',
      );
      return;
    }

    const count = countEntries(backup);
    const finish = (restored: AppData) => {
      onRestore(restored);
      setRestoreOpen(false);
      Alert.alert('Restored', `${count} entries from the backup were loaded.`);
    };

    Alert.alert('Restore backup', `The backup has ${count} entries. How should they be added?`, [
      {
        text: 'Add to what’s here',
        onPress: () =>
          finish({
            feeds: mergeById(data.feeds, backup.feeds),
            bottles: mergeById(data.bottles, backup.bottles),
            diapers: mergeById(data.diapers, backup.diapers),
            // Keep the phone's medicine settings, and add any medicines it doesn't have yet
            medicines: backup.medicines.reduce(
              (list, medicine) =>
                list.some((item) => item.name.toLowerCase() === medicine.name.toLowerCase())
                  ? list
                  : upsertMedicine(list, medicine),
              data.medicines,
            ),
            doses: mergeById(data.doses, backup.doses),
            temps: mergeById(data.temps, backup.temps),
            bags: mergeById(data.bags, backup.bags),
            growth: mergeById(data.growth, backup.growth),
            vaccines: mergeById(data.vaccines, backup.vaccines),
            // Visit notes on this phone win; add any the phone doesn't have
            visits: { ...backup.visits, ...data.visits },
            // Keep this phone's settings, but fill in the birthday and name if they're missing
            settings: {
              ...data.settings,
              birthday: data.settings.birthday ?? backup.settings.birthday,
              babyName: data.settings.babyName ?? backup.settings.babyName,
            },
          }),
      },
      {
        text: 'Replace everything',
        style: 'destructive',
        onPress: () => finish(backup),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  return (
    <>
      <View style={styles.row}>
        <Pressable onPress={backUp} style={styles.link} hitSlop={8}>
          <Ionicons name="cloud-upload-outline" size={18} color={colors.textSoft} />
          <Text style={styles.linkText}>Back up data</Text>
        </Pressable>
        <Pressable onPress={openRestore} style={styles.link} hitSlop={8}>
          <Ionicons name="cloud-download-outline" size={18} color={colors.textSoft} />
          <Text style={styles.linkText}>Restore</Text>
        </Pressable>
      </View>

      <Modal
        visible={restoreOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setRestoreOpen(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.title}>Restore from a backup</Text>
            <Text style={styles.hint}>
              Copy the backup text from where you saved it, then paste it here.
            </Text>
            <TextInput
              style={styles.input}
              value={pasted}
              onChangeText={setPasted}
              multiline
              placeholder="Paste backup here"
              placeholderTextColor={colors.textFaint}
              autoCorrect={false}
              autoCapitalize="none"
            />
            <View style={styles.buttons}>
              <Pressable onPress={() => setRestoreOpen(false)} style={styles.button}>
                <Text style={styles.cancel}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={restore}
                disabled={pasted.trim() === ''}
                style={[styles.button, styles.save, pasted.trim() === '' && styles.disabled]}
              >
                <Text style={styles.saveLabel}>Restore</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 28, marginTop: 32 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkText: { color: colors.textSoft, fontSize: 15 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 24,
    paddingTop: 100,
  },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 20 },
  title: { color: colors.text, fontSize: 20, fontWeight: '600' },
  hint: { color: colors.textSoft, fontSize: 14, marginTop: 6 },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 13,
    borderRadius: 10,
    padding: 12,
    marginTop: 14,
    height: 140,
    textAlignVertical: 'top',
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
    marginTop: 20,
  },
  button: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10 },
  cancel: { color: colors.textSoft, fontSize: 16 },
  save: { backgroundColor: colors.accent },
  disabled: { opacity: 0.4 },
  saveLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
});
