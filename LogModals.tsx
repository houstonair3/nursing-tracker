import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './theme';
import {
  type Bottle,
  type Diaper,
  type DiaperType,
  type MilkType,
  DIAPER_LABELS,
  MILK_LABELS,
  formatDayLabel,
  newId,
  parseOunces,
} from './helpers';

// A row of buttons where one option is picked, like Wet / Dirty / Both
export function Choices<T extends string>(props: {
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  const keys = Object.keys(props.options) as T[];
  return (
    <View style={styles.choiceRow}>
      {keys.map((key) => (
        <Pressable
          key={key}
          onPress={() => props.onChange(key)}
          style={[styles.choice, props.value === key && styles.choiceActive]}
        >
          <Text style={styles.choiceLabel}>{props.options[key]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// The box around each form, with Cancel and Save at the bottom
export function Sheet(props: {
  visible: boolean;
  title: string;
  canSave: boolean;
  onSave: () => void;
  onClose: () => void;
  children: any;
}) {
  return (
    <Modal visible={props.visible} transparent animationType="fade" onRequestClose={props.onClose}>
      <View style={styles.backdrop}>
        {/* Scrolls if the keyboard would cover part of a longer form */}
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <View style={styles.card}>
            <Text style={styles.title}>{props.title}</Text>
            {props.children}
            <View style={styles.buttons}>
              <Pressable onPress={props.onClose} style={styles.button}>
                <Text style={styles.cancel}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={props.onSave}
                disabled={!props.canSave}
                style={[styles.button, styles.save, !props.canSave && styles.saveDisabled]}
              >
                <Text style={styles.saveLabel}>Save</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

export function NotesField(props: { value: string; onChange: (text: string) => void }) {
  return (
    <>
      <Text style={styles.label}>Notes</Text>
      <TextInput
        style={[styles.input, styles.notes]}
        value={props.value}
        onChangeText={props.onChange}
        multiline
        placeholder="Optional"
        placeholderTextColor={colors.textFaint}
      />
    </>
  );
}

const DAY = 24 * 60 * 60 * 1000;

// A day with arrows on each side, like  <  Thu, Dec 4  >. It can't go past today.
export function DateStepper(props: { value: number; onChange: (time: number) => void }) {
  const now = Date.now();
  const isToday = new Date(props.value).toDateString() === new Date(now).toDateString();
  const arrow = {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Pressable onPress={() => props.onChange(props.value - DAY)} hitSlop={8} style={arrow}>
        <Ionicons name="chevron-back" size={20} color={colors.text} />
      </Pressable>
      <Text style={{ color: colors.text, fontSize: 16, flex: 1, textAlign: 'center' }}>
        {isToday ? 'Today' : formatDayLabel(props.value, now)}
      </Text>
      <Pressable
        onPress={() => props.onChange(Math.min(now, props.value + DAY))}
        hitSlop={8}
        style={[arrow, isToday && { opacity: 0.3 }]}
      >
        <Ionicons name="chevron-forward" size={20} color={colors.text} />
      </Pressable>
    </View>
  );
}

type BottleModalProps = {
  visible: boolean;
  editing: Bottle | null; // null means a new bottle
  onSave: (bottle: Bottle) => void;
  onClose: () => void;
};

export function BottleModal({ visible, editing, onSave, onClose }: BottleModalProps) {
  const [ounces, setOunces] = useState('');
  const [milk, setMilk] = useState<MilkType>('breast');
  const [notes, setNotes] = useState('');

  // Each time the box opens, fill it in (or clear it for a new bottle)
  useEffect(() => {
    if (!visible) return;
    setOunces(editing ? String(editing.ounces) : '');
    setMilk(editing ? editing.milk : 'breast');
    setNotes(editing?.notes ?? '');
  }, [visible, editing]);

  const amount = parseOunces(ounces);

  function save() {
    if (amount === undefined) return;
    onSave({
      id: editing?.id ?? newId(),
      time: editing?.time ?? Date.now(),
      ounces: amount,
      milk,
      notes: notes.trim() || undefined,
    });
  }

  return (
    <Sheet
      visible={visible}
      title={editing ? 'Edit bottle' : 'Log a bottle'}
      canSave={amount !== undefined}
      onSave={save}
      onClose={onClose}
    >
      <Text style={styles.label}>Ounces</Text>
      <TextInput
        style={styles.input}
        value={ounces}
        onChangeText={setOunces}
        keyboardType="decimal-pad"
        placeholder="e.g. 3"
        placeholderTextColor={colors.textFaint}
      />
      <Text style={styles.label}>Milk</Text>
      <Choices options={MILK_LABELS} value={milk} onChange={setMilk} />
      <NotesField value={notes} onChange={setNotes} />
    </Sheet>
  );
}

type DiaperModalProps = {
  visible: boolean;
  editing: Diaper | null; // null means a new diaper
  onSave: (diaper: Diaper) => void;
  onClose: () => void;
};

export function DiaperModal({ visible, editing, onSave, onClose }: DiaperModalProps) {
  const [type, setType] = useState<DiaperType>('wet');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!visible) return;
    setType(editing ? editing.type : 'wet');
    setNotes(editing?.notes ?? '');
  }, [visible, editing]);

  function save() {
    onSave({
      id: editing?.id ?? newId(),
      time: editing?.time ?? Date.now(),
      type,
      notes: notes.trim() || undefined,
    });
  }

  return (
    <Sheet
      visible={visible}
      title={editing ? 'Edit diaper' : 'Log a diaper'}
      canSave
      onSave={save}
      onClose={onClose}
    >
      <Text style={styles.label}>Type</Text>
      <Choices options={DIAPER_LABELS} value={type} onChange={setType} />
      <NotesField value={notes} onChange={setNotes} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  scrollContent: { paddingHorizontal: 24, paddingTop: 100, paddingBottom: 40 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 20 },
  title: { color: colors.text, fontSize: 20, fontWeight: '600' },
  label: { color: colors.textSoft, fontSize: 14, marginTop: 16, marginBottom: 6 },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 16,
    borderRadius: 10,
    padding: 12,
  },
  notes: { height: 80, textAlignVertical: 'top' },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  choiceActive: { backgroundColor: colors.accent },
  choiceLabel: { color: colors.text, fontSize: 15 },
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
  saveDisabled: { opacity: 0.4 },
  saveLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
});

// The form styles, shared with HealthModals.tsx
export const formStyles = styles;
